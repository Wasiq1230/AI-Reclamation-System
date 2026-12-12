import json
import re
from datetime import datetime, date, timedelta
from typing import Dict, Any, Optional, List, AsyncIterator
from sqlalchemy.orm import Session, joinedload

from backend.app.models.job import ReclamationJob
from backend.app.models.user import User
from backend.app.models.organization import Plant, Department
from backend.app.models.technical import PressureTest
from backend.app.models.automation import AlertNotification
from backend.app.services.standards_engine import (
    parse_nps_inches,
    parse_pressure_class,
    get_api598_standards,
)
from backend.app.services.llm_gateway import (
    chat_completion,
    stream_chat_completion,
    resolve_runtime_config,
    _parse_json_lenient,
    LLMNotConfiguredError,
    LLMProviderError,
)

CRITICAL_DAMAGE_KEYWORDS = [
    ("crack", 12, "Structural body/bonnet crack indicator"),
    ("fracture", 12, "Structural fracture indicator"),
    ("blow", 10, "Blow-by / severe containment leak"),
    ("trip", 10, "Plant trip / safety shutdown risk"),
    ("emergency", 10, "Emergency plant requirement"),
    ("shutdown", 9, "Unit turnaround / shutdown criticality"),
    ("turnaround", 8, "Plant turnaround schedule impact"),
    ("seized", 7, "Valve stem/disc seized requiring mechanical extraction"),
    ("galling", 6, "Metal galling on trim/stem threads"),
    ("erosion", 6, "High-velocity fluid seat erosion"),
    ("pitting", 5, "Corrosive seat/cavity pitting"),
    ("leaking", 4, "Active process leakage"),
    ("passing", 4, "Internal seat passing"),
    ("corroded", 4, "Surface/internal corrosion"),
]


def evaluate_job_intelligence(
    data: Dict[str, Any],
    db: Optional[Session] = None,
    use_llm: bool = False,
) -> Dict[str, Any]:
    """
    Hybrid AI & Engineering Triage Engine:
    Computes reproducible Engineering Risk Score (0-100), Priority Tier, Recommended Operations,
    Turnaround Hours, ASME/API Hydro-Test Targets, Reclaim vs. Scrap ROI, and Spare Parts.
    When an LLM provider is configured and use_llm=True, runs real LLM mechanical risk review
    over measurements + free-text findings to generate context-specific engineering reasoning.
    """
    score = 0.0
    factors: List[str] = []

    dept_name = (data.get("department_name") or "").strip()
    if not dept_name and db and data.get("department_id"):
        d_obj = db.query(Department).filter(Department.id == data["department_id"]).first()
        if d_obj:
            dept_name = d_obj.name

    combined_text = " ".join(
        str(data.get(k) or "")
        for k in [
            "valve_description",
            "process_service_details",
            "additional_technical_desc",
            "general_remarks",
            "reported_problem",
            "observed_damage",
            "initial_condition",
        ]
    ).lower()
    service_blob = f"{dept_name} {data.get('process_service_details') or ''} {data.get('valve_description') or ''}".lower()

    # 1. Process Fluid & Plant Criticality (0-24 pts)
    if any(k in service_blob for k in ["ammonia", "carbamate", "syngas", "synthesis", "h2s", "acid", "hydrogen", "hp steam", "high pressure steam"]):
        score += 24
        factors.append("Hazardous/High-Risk Service (+24)")
    elif any(k in service_blob for k in ["urea", "boiler", "steam", "natural gas", "fuel gas", "reformer"]):
        score += 18
        factors.append("Core Process Unit Service (+18)")
    elif any(k in service_blob for k in ["machinery", "compressor", "turbine", "oil", "process"]):
        score += 12
        factors.append("Rotating Equipment / Process Line (+12)")
    else:
        score += 6
        factors.append("General Utility / Offsite Service (+6)")

    # 2. Valve Type Safety Role (0-16 pts)
    vtype = (data.get("valve_type") or "Gate").lower()
    if any(k in vtype for k in ["safety", "relief", "psv", "prv", "bdv", "esd"]) or "psv" in combined_text or "safety" in combined_text:
        score += 16
        factors.append("Safety / Relief / ESD Valve (+16)")
    elif "control" in vtype or "control" in combined_text:
        score += 13
        factors.append("Process Control Valve (+13)")
    elif "check" in vtype:
        score += 10
        factors.append("Check / Non-Return Valve (+10)")
    elif any(k in vtype for k in ["gate", "globe"]):
        score += 8
        factors.append("Isolation Gate/Globe Valve (+8)")
    else:
        score += 6
        factors.append("Standard Quarter-Turn / Plug Valve (+6)")

    # 3. Pressure Class & Nominal Size Load (0-18 pts)
    ansi_class = parse_pressure_class(data.get("pressure_rating"))
    nps = parse_nps_inches(data.get("size"))

    if ansi_class >= 1500:
        score += 13
        factors.append(f"Extreme Pressure {ansi_class}# (+13)")
    elif ansi_class >= 900:
        score += 10
        factors.append(f"Very High Pressure {ansi_class}# (+10)")
    elif ansi_class >= 600:
        score += 8
        factors.append(f"High Pressure {ansi_class}# (+8)")
    elif ansi_class >= 300:
        score += 5
        factors.append(f"Medium Pressure {ansi_class}# (+5)")
    else:
        score += 2

    if nps >= 10.0:
        score += 5
        factors.append(f'Large Bore {nps:g}" (+5)')
    elif nps >= 6.0:
        score += 3
        factors.append(f'Medium Bore {nps:g}" (+3)')
    elif nps >= 3.0:
        score += 2

    # 4. Industrial Dimensional Measurements (0-32+ pts)
    nom_wt = data.get("wall_thickness_nominal_mm")
    meas_wt = data.get("wall_thickness_measured_mm")
    wt_loss_pct = data.get("wall_thickness_loss_pct")

    if nom_wt and meas_wt and float(nom_wt) > 0:
        wt_loss_pct = round(max(0.0, ((float(nom_wt) - float(meas_wt)) / float(nom_wt)) * 100.0), 2)
    elif wt_loss_pct is not None:
        wt_loss_pct = round(max(0.0, float(wt_loss_pct)), 2)

    structural_condemn = False
    condemn_reasons: List[str] = []

    if wt_loss_pct is not None:
        if wt_loss_pct >= 25.0:
            score += 16
            structural_condemn = True
            condemn_reasons.append(
                f"Critical body wall thinning ({wt_loss_pct:.1f}% loss >= 25% ASME structural safety threshold)"
            )
            factors.append(f"Critical Wall Loss {wt_loss_pct:.1f}% (+16)")
        elif wt_loss_pct >= 15.0:
            score += 11
            factors.append(f"Significant Wall Loss {wt_loss_pct:.1f}% (+11)")
        elif wt_loss_pct >= 8.0:
            score += 6
            factors.append(f"Moderate Wall Loss {wt_loss_pct:.1f}% (+6)")

    pitting = data.get("seat_pitting_depth_mm")
    if pitting is not None and float(pitting) > 0:
        p_val = float(pitting)
        if p_val >= 2.0:
            score += 12
            factors.append(f"Severe Seat Pitting {p_val:.2f}mm (+12)")
        elif p_val >= 1.2:
            score += 8
            factors.append(f"Deep Seat Pitting {p_val:.2f}mm (+8)")
        elif p_val >= 0.4:
            score += 4
            factors.append(f"Minor Seat Pitting {p_val:.2f}mm (+4)")

    runout = data.get("stem_runout_mm")
    if runout is not None and float(runout) > 0:
        r_val = float(runout)
        if r_val >= 1.0:
            score += 7
            factors.append(f"Severe Stem Runout {r_val:.2f}mm (+7)")
        elif r_val >= 0.35:
            score += 4
            factors.append(f"Stem Bend/Runout {r_val:.2f}mm (+4)")

    leak = (data.get("leakage_severity") or "NONE").upper()
    leak_pts = {"BLOW_BY": 14, "JETTING": 11, "PASSING": 6, "WEEPING": 3, "NONE": 0}.get(leak, 0)
    if leak_pts > 0:
        score += leak_pts
        factors.append(f"{leak.replace('_', ' ').title()} Leakage (+{leak_pts})")

    if any(k in service_blob for k in ["ammonia", "carbamate", "syngas", "h2s", "hydrogen"]) and (
        leak in ("JETTING", "BLOW_BY") or any(k in vtype for k in ["safety", "relief", "psv", "esd"])
    ):
        score += 7
        factors.append("Compound Process Safety Escalation (+7)")

    op_temp = data.get("operating_temp_c")
    if op_temp is not None and (float(op_temp) >= 350 or float(op_temp) <= -20):
        score += 4
        factors.append(f"Extreme Service Temp {float(op_temp):g}C (+4)")

    kw_pts = 0
    for kw, pts, _label in CRITICAL_DAMAGE_KEYWORDS:
        if kw in combined_text:
            kw_pts += pts
            if kw in ("crack", "fracture"):
                structural_condemn = True
                condemn_reasons.append(f"Detected '{kw}' defect keyword in inspection/receipt description")
            if kw_pts >= 12:
                break
    if kw_pts > 0:
        kw_bonus = min(12, kw_pts)
        score += kw_bonus
        factors.append(f"Damage NLP Indicators (+{kw_bonus})")

    # 5. Turnaround Deadline Urgency (0-12 pts)
    req_date = data.get("required_completion_date")
    if isinstance(req_date, str) and req_date.strip():
        try:
            req_date = date.fromisoformat(req_date[:10])
        except Exception:
            req_date = None
    if isinstance(req_date, datetime):
        req_date = req_date.date()

    if isinstance(req_date, date):
        days_left = (req_date - date.today()).days
        if days_left <= 0:
            score += 12
            factors.append("Overdue / Due Today (+12)")
        elif days_left <= 2:
            score += 10
            factors.append(f"Urgent {days_left}d Deadline (+10)")
        elif days_left <= 5:
            score += 7
            factors.append(f"Near-Term {days_left}d Window (+7)")
        elif days_left <= 14:
            score += 3

    # 6. Recommended Operations & Estimated Hours
    rec_ops: List[str] = []
    est_hours = 3.0 + (nps * 0.8) + (ansi_class / 300.0) * 1.5
    qty = max(1, int(data.get("valve_quantity") or 1))

    if (pitting is not None and float(pitting) >= 1.2) or "pitting" in combined_text or "erosion" in combined_text:
        rec_ops.extend(["Stelliting Hardfacing", "Body / Seat Machining", "Precision Lapping"])
        est_hours += 5.5
    elif (pitting is not None and float(pitting) > 0) or leak in ("PASSING", "JETTING", "BLOW_BY") or "passing" in combined_text:
        rec_ops.extend(["Seat reclamation", "Precision Lapping"])
        est_hours += 3.0

    if (runout is not None and float(runout) >= 0.3) or "stem" in combined_text or "seized" in combined_text:
        rec_ops.append("Stem Polish / Built-up")
        est_hours += 2.5

    if leak in ("WEEPING", "JETTING", "BLOW_BY") or "gland" in combined_text or "packing" in combined_text or not rec_ops:
        rec_ops.extend(["Gland Packing Replacement", "Bonnet Gasket Fabrication / Replacement"])
        est_hours += 1.5

    if ansi_class >= 600 and any(k in vtype for k in ["gate", "globe", "safety", "check"]):
        if "Back-seat Machining" not in rec_ops:
            rec_ops.append("Back-seat Machining")

    rec_ops.append("API 598 Hydrostatic Pressure Test")
    dedup_ops = []
    for o in rec_ops:
        if o not in dedup_ops:
            dedup_ops.append(o)

    est_hours = round(est_hours * (1.0 + (qty - 1) * 0.65), 1)

    # 7. Spare Parts Prediction & Reclaim vs. Scrap Financial ROI (PKR)
    mat_str = (data.get("valve_material") or "WCB Carbon Steel").upper()
    alloy_mult = 1.85 if any(k in mat_str for k in ["SS", "316", "CF8", "MONEL", "INCONEL", "DUPLEX"]) else (1.4 if "WC" in mat_str or "ALLOY" in mat_str else 1.0)
    size_label = f'{nps:g}"'
    class_label = f"{ansi_class}#"

    new_valve_cost = round((38000.0 * (nps ** 1.28) * ((ansi_class / 150.0) ** 0.58) * alloy_mult) * qty, 0)
    labor_cost = est_hours * 4200.0
    parts_cost = 0.0
    recommended_parts: List[Dict[str, Any]] = []

    if "Gland Packing Replacement" in dedup_ops:
        gp_cost = round(3500.0 * max(1.0, nps * 0.45) * qty, 0)
        parts_cost += gp_cost
        recommended_parts.append({
            "part_name": f"Braided Graphite Gland Packing Set ({size_label} {class_label})",
            "description": "High-temp flexible graphite ring set for stem sealing",
            "warehouse_code": f"GP-{int(nps*10)}-{ansi_class}",
            "quantity": float(qty),
            "unit": "SET",
            "status": "REPLACED",
            "estimated_cost_pkr": gp_cost,
        })

    if "Bonnet Gasket Fabrication / Replacement" in dedup_ops:
        bg_cost = round(4200.0 * max(1.0, nps * 0.5) * alloy_mult * qty, 0)
        parts_cost += bg_cost
        recommended_parts.append({
            "part_name": f"Spiral Wound Bonnet Gasket SS316/Graphite ({size_label} {class_label})",
            "description": "ASME B16.20 spiral wound gasket with inner/outer ring",
            "warehouse_code": f"BG-{int(nps*10)}-{ansi_class}",
            "quantity": float(qty),
            "unit": "EA",
            "status": "REPLACED",
            "estimated_cost_pkr": bg_cost,
        })

    if "Stelliting Hardfacing" in dedup_ops:
        st_cost = round(14500.0 * max(1.0, nps * 0.6) * qty, 0)
        parts_cost += st_cost
        recommended_parts.append({
            "part_name": "Stellite-6 Hardfacing Electrode & Lapping Compound",
            "description": "Cobalt-chromium alloy overlay for eroded seating faces",
            "warehouse_code": "STL-6-ROD",
            "quantity": round(max(1.0, nps * 0.5) * qty, 1),
            "unit": "KG",
            "status": "REPLACED",
            "estimated_cost_pkr": st_cost,
        })

    if wt_loss_pct is not None and wt_loss_pct >= 10.0:
        stud_cost = round(6800.0 * max(1.0, nps * 0.55) * qty, 0)
        parts_cost += stud_cost
        recommended_parts.append({
            "part_name": f"ASTM A193 B7 Studs & A194 2H Nuts ({size_label} {class_label})",
            "description": "High-tensile bonnet bolting kit replacement",
            "warehouse_code": f"BLT-B7-{ansi_class}",
            "quantity": float(8 * qty),
            "unit": "EA",
            "status": "REPLACED",
            "estimated_cost_pkr": stud_cost,
        })

    est_repair_cost = round(labor_cost + parts_cost, 0)
    cost_ratio = est_repair_cost / max(1.0, new_valve_cost)
    if cost_ratio > 0.65:
        structural_condemn = True
        condemn_reasons.append(
            f"Economically unviable: Est. overhaul PKR {est_repair_cost:,.0f} is {cost_ratio*100:.0f}% of new valve cost PKR {new_valve_cost:,.0f} (>65% threshold)"
        )

    condemn_reason_str = " | ".join(condemn_reasons) if condemn_reasons else None
    savings_pkr = round(max(0.0, new_valve_cost - est_repair_cost), 0)
    standards = get_api598_standards(data.get("size"), data.get("pressure_rating"), data.get("valve_material"), data.get("valve_type"))

    final_score = round(min(100.0, max(5.0, score)), 1)
    llm_error_note = None
    ai_engine_used = "FFC Engineering Risk Matrix (No Live LLM Key)"
    reasoning = (
        f"Engineering Score {final_score}/100: "
        + " • ".join(factors[:5])
        + (f" | CONDEMN FLAG: {condemn_reason_str}" if structural_condemn else f" | Est. Savings PKR {savings_pkr:,.0f}")
    )

    # 8. Real LLM Clinical/Metallurgical Review when configured
    cfg = resolve_runtime_config(db)
    if use_llm and cfg.get("is_configured"):
        try:
            llm_prompt = (
                "Analyze this FFC Goth Machhi fertilizer plant valve overhaul intake and refine risk reasoning.\n"
                f"Valve: {data.get('valve_description')} | Type: {data.get('valve_type')} | Size: {size_label} | Class: {class_label} | Material: {data.get('valve_material')}\n"
                f"Unit/Service: {dept_name} / {data.get('process_service_details')}\n"
                f"Measurements: Wall Loss={wt_loss_pct}%, Seat Pitting={pitting}mm, Stem Runout={runout}mm, Leak={leak}, Temp={op_temp}C\n"
                f"Notes/Problems: {data.get('reported_problem') or ''} | {data.get('observed_damage') or ''} | {data.get('general_remarks') or ''}\n"
                f"Baseline Engineering Score: {final_score}/100 | Factors: {factors}\n"
                'Return STRICT JSON: {"risk_delta": -8 to +10 integer based on subtle hidden hazards in notes, '
                '"engineering_reasoning": "2-3 authoritative technical sentences citing measurements & ASME/API risk", '
                '"additional_operations": ["optional specific machining/NDT steps"]}'
            )
            llm_res = chat_completion(
                messages=[{"role": "user", "content": llm_prompt}],
                system_prompt="You are a Chief Mechanical & Reliability Engineer for a high-pressure fertilizer plant (ASME B16.34 / API 598).",
                db=db,
                json_mode=True,
                temperature=0.15,
                max_tokens=1500,
            )
            parsed = _parse_json_lenient(llm_res["text"])
            delta = max(-8.0, min(10.0, float(parsed.get("risk_delta", 0))))
            if delta != 0:
                final_score = round(min(100.0, max(5.0, final_score + delta)), 1)
                factors.append(f"LLM Hazard Review ({delta:+.0f})")
            if parsed.get("engineering_reasoning"):
                reasoning = str(parsed["engineering_reasoning"]).strip()
            for extra_op in parsed.get("additional_operations") or []:
                if extra_op and extra_op not in dedup_ops:
                    dedup_ops.insert(0, str(extra_op))
            ai_engine_used = f"{llm_res['provider'].upper()} ({llm_res['model']}) + Engineering Risk Matrix"
        except (LLMNotConfiguredError, LLMProviderError, Exception) as exc:
            llm_error_note = str(exc)

    if final_score >= 82.0:
        rec_priority = "EMERGENCY"
    elif final_score >= 65.0:
        rec_priority = "URGENT"
    elif final_score >= 45.0:
        rec_priority = "HIGH"
    elif final_score >= 25.0:
        rec_priority = "NORMAL"
    else:
        rec_priority = "LOW"

    return {
        "ai_priority_score": final_score,
        "recommended_priority": rec_priority,
        "ai_priority_reasoning": reasoning,
        "score_factors": factors,
        "wall_thickness_loss_pct": wt_loss_pct,
        "recommended_operations": dedup_ops,
        "ai_estimated_hours": est_hours,
        "ai_condemn_recommended": structural_condemn,
        "ai_condemn_reason": condemn_reason_str,
        "ai_estimated_repair_cost": est_repair_cost,
        "ai_new_valve_cost": new_valve_cost,
        "estimated_savings_pkr": savings_pkr,
        "recommended_parts": recommended_parts,
        "standards": standards,
        "ai_engine_used": ai_engine_used,
        "llm_active": cfg.get("is_configured", False) and llm_error_note is None and use_llm,
        "llm_warning": llm_error_note,
    }


def apply_ai_to_job(
    job: ReclamationJob,
    db: Session,
    respect_manual_priority: bool = True,
    use_llm: bool = False,
) -> Dict[str, Any]:
    latest_insp = job.inspections[-1] if job.inspections else None
    dept_name = job.department.name if job.department else ""

    payload = {
        "department_id": job.department_id,
        "department_name": dept_name,
        "valve_description": job.valve_description,
        "valve_type": job.valve_type,
        "size": job.size,
        "pressure_rating": job.pressure_rating,
        "valve_quantity": job.valve_quantity,
        "valve_material": job.valve_material,
        "process_service_details": job.process_service_details,
        "additional_technical_desc": job.additional_technical_desc,
        "general_remarks": job.general_remarks,
        "required_completion_date": job.required_completion_date,
        "wall_thickness_nominal_mm": job.wall_thickness_nominal_mm,
        "wall_thickness_measured_mm": job.wall_thickness_measured_mm,
        "wall_thickness_loss_pct": job.wall_thickness_loss_pct,
        "seat_pitting_depth_mm": job.seat_pitting_depth_mm,
        "stem_runout_mm": job.stem_runout_mm,
        "leakage_severity": job.leakage_severity,
        "operating_temp_c": job.operating_temp_c,
        "operating_pressure_psi": job.operating_pressure_psi,
        "reported_problem": latest_insp.reported_problem if latest_insp else "",
        "observed_damage": latest_insp.observed_damage if latest_insp else "",
        "initial_condition": latest_insp.initial_condition if latest_insp else "",
    }

    result = evaluate_job_intelligence(payload, db=db, use_llm=use_llm)

    job.ai_priority_score = result["ai_priority_score"]
    job.ai_priority_reasoning = result["ai_priority_reasoning"]
    job.ai_recommended_operations = json.dumps(result["recommended_operations"])
    job.ai_estimated_hours = result["ai_estimated_hours"]
    job.ai_condemn_recommended = result["ai_condemn_recommended"]
    job.ai_condemn_reason = result["ai_condemn_reason"]
    job.ai_estimated_repair_cost = result["ai_estimated_repair_cost"]
    job.ai_new_valve_cost = result["ai_new_valve_cost"]
    if result["wall_thickness_loss_pct"] is not None:
        job.wall_thickness_loss_pct = result["wall_thickness_loss_pct"]
    job.ai_last_evaluated_at = datetime.utcnow()

    if (not respect_manual_priority) or (job.priority or "").upper() == "AUTO":
        job.priority = result["recommended_priority"]

    return result


def recommend_technician(db: Session, required_operations: Optional[List[str]] = None) -> Dict[str, Any]:
    candidates = db.query(User).filter(User.is_active == True, User.role.in_(["technician", "fab_shop"])).all()
    if not candidates:
        candidates = db.query(User).filter(User.is_active == True).all()

    open_statuses = [
        "RECEIVED", "REGISTERED", "INSPECTION_IN_PROGRESS", "AWAITING_APPROVAL_PARTS",
        "RECLAMATION_IN_PROGRESS", "TESTING_QUALITY_INSPECTION", "REWORK_REQUIRED",
    ]
    ranked = []
    for u in candidates:
        active_jobs = (
            db.query(ReclamationJob)
            .filter(
                ReclamationJob.assigned_technician_id == u.id,
                ReclamationJob.is_archived == False,
                ReclamationJob.status.in_(open_statuses),
            )
            .all()
        )
        total_hrs = sum(float(j.ai_estimated_hours or 6.0) for j in active_jobs)
        role_bonus = -1.5 if u.role == "technician" else 0.0
        load_index = round((len(active_jobs) * 8.0) + total_hrs + role_bonus, 1)
        ranked.append({
            "technician_id": u.id,
            "full_name": u.full_name,
            "p_number": u.p_number,
            "role": u.role,
            "active_jobs_count": len(active_jobs),
            "active_estimated_hours": round(total_hrs, 1),
            "load_index": load_index,
        })

    ranked.sort(key=lambda x: (x["load_index"], x["active_jobs_count"], x["technician_id"]))
    return {"recommended": ranked[0] if ranked else None, "candidates": ranked}


def parse_voice_or_text_intake(transcript: str, db: Session, use_llm: bool = True) -> Dict[str, Any]:
    """
    Parse Urdu / Roman-Urdu / English shop-floor voice transcript into structured ReclamationJob fields.
    Uses the real multi-provider LLM when configured, with deterministic NLP fallback clearly labeled.
    """
    text = (transcript or "").strip()
    low = text.lower()

    extracted: Dict[str, Any] = {
        "source": "PLANT_1",
        "plant_id": None,
        "department_id": None,
        "department_name": None,
        "valve_type": "Gate",
        "size": '4"',
        "pressure_rating": "300#",
        "valve_material": "WCB Carbon Steel",
        "valve_description": "",
        "process_service_details": "",
        "seat_pitting_depth_mm": None,
        "wall_thickness_nominal_mm": None,
        "wall_thickness_measured_mm": None,
        "stem_runout_mm": None,
        "leakage_severity": "NONE",
        "required_completion_date": None,
        "reported_problem": text,
        "clarification_needed": None,
        "parser_engine": "Local Regex NLP (No LLM Key Configured)",
    }

    cfg = resolve_runtime_config(db)
    llm_used = False
    if use_llm and cfg.get("is_configured") and text:
        prompt = (
            "Extract structured valve overhaul intake JSON from this Urdu, Roman-Urdu, or English shop floor note.\n"
            f'Transcript: "{text}"\n'
            f"Today's date is {date.today().isoformat()}.\n"
            "Return STRICT JSON ONLY:\n"
            "{\n"
            '  "source": "PLANT_1|PLANT_2|EXTERNAL",\n'
            '  "department_hint": "Ammonia|Urea|Utilities|Machinery|Bagging",\n'
            '  "valve_type": "Gate|Globe|Check|Ball|Butterfly|Plug|Control|Safety",\n'
            '  "size": "e.g. 6\\"",\n'
            '  "pressure_rating": "e.g. 600#",\n'
            '  "valve_material": "e.g. WCB Carbon Steel or SS316 / CF8M",\n'
            '  "valve_description": "Clean English engineering valve description",\n'
            '  "process_service_details": "fluid/service line",\n'
            '  "seat_pitting_depth_mm": number or null,\n'
            '  "wall_thickness_nominal_mm": number or null,\n'
            '  "wall_thickness_measured_mm": number or null,\n'
            '  "stem_runout_mm": number or null,\n'
            '  "leakage_severity": "NONE|WEEPING|PASSING|JETTING|BLOW_BY",\n'
            '  "days_to_deadline": integer or null,\n'
            '  "reported_problem": "concise technical problem summary",\n'
            '  "clarification_needed": "short question if transcript was very ambiguous, else null"\n'
            "}"
        )
        try:
            llm_res = chat_completion(
                messages=[{"role": "user", "content": prompt}],
                system_prompt="You are an industrial maintenance intake parser fluent in English, Urdu, and Roman-Urdu fertilizer plant terminology.",
                db=db,
                json_mode=True,
                temperature=0.1,
                max_tokens=1500,
            )
            llm_data = _parse_json_lenient(llm_res["text"])
            for k in [
                "source", "valve_type", "size", "pressure_rating", "valve_material",
                "valve_description", "process_service_details", "seat_pitting_depth_mm",
                "wall_thickness_nominal_mm", "wall_thickness_measured_mm",
                "stem_runout_mm", "leakage_severity", "reported_problem", "clarification_needed",
            ]:
                if llm_data.get(k) not in (None, ""):
                    extracted[k] = llm_data[k]
            if llm_data.get("days_to_deadline") is not None:
                extracted["required_completion_date"] = (
                    date.today() + timedelta(days=int(llm_data["days_to_deadline"]))
                ).isoformat()
            if llm_data.get("department_hint"):
                extracted["department_name"] = llm_data["department_hint"]
            extracted["parser_engine"] = f"{llm_res['provider'].upper()} ({llm_res['model']})"
            llm_used = True
        except Exception as exc:
            extracted["llm_warning"] = str(exc)
            extracted["parser_engine"] = f"Local Fallback ({str(exc)[:100]})"

    # Deterministic plant/department DB resolution & fallback regex extraction
    if not llm_used:
        if "plant 2" in low or "plant-2" in low or "plant two" in low or "p2" in low:
            extracted["source"] = "PLANT_2"
        elif "external" in low or "bahir" in low or "third party" in low:
            extracted["source"] = "EXTERNAL"

        for kw, vt in [
            ("safety", "Safety"), ("relief", "Safety"), ("psv", "Safety"),
            ("control", "Control"), ("globe", "Globe"), ("check", "Check"),
            ("ball", "Ball"), ("butterfly", "Butterfly"), ("plug", "Plug"), ("gate", "Gate"),
        ]:
            if kw in low:
                extracted["valve_type"] = vt
                break

        m_size = re.search(r'(\d+(?:\.\d+)?)\s*(?:"|inch(?:es)?|inchi)\b', low)
        if m_size:
            extracted["size"] = f'{m_size.group(1)}"'

        m_cls = re.search(r"\b(150|300|400|600|900|1500|2500)\s*(?:#|lb|lbs|pound|class)?\b", low)
        if m_cls:
            extracted["pressure_rating"] = f"{m_cls.group(1)}#"

        if any(k in low for k in ["ss316", "ss 316", "stainless", "cf8m"]):
            extracted["valve_material"] = "SS316 / CF8M"
        elif "alloy" in low or "wc6" in low:
            extracted["valve_material"] = "ASTM A217 WC6 Alloy"

        m_pit = re.search(r"(?:pit|pitting|seat|depth|ghara|cut)[^\d]{0,18}(\d+(?:\.\d+)?)\s*mm", low)
        if m_pit:
            extracted["seat_pitting_depth_mm"] = float(m_pit.group(1))

        m_wt_pair = re.search(r"nominal\s*(\d+(?:\.\d+)?)\s*mm.*?measured\s*(\d+(?:\.\d+)?)\s*mm", low)
        if m_wt_pair:
            extracted["wall_thickness_nominal_mm"] = float(m_wt_pair.group(1))
            extracted["wall_thickness_measured_mm"] = float(m_wt_pair.group(2))
        else:
            m_wt = re.search(r"(?:wall|thickness|mota)[^\d]{0,18}(\d+(?:\.\d+)?)\s*mm", low)
            if m_wt:
                extracted["wall_thickness_measured_mm"] = float(m_wt.group(1))

        m_stem = re.search(r"(?:stem|runout|bend|terha)[^\d]{0,18}(\d+(?:\.\d+)?)\s*mm", low)
        if m_stem:
            extracted["stem_runout_mm"] = float(m_stem.group(1))

        if any(k in low for k in ["blow", "blast", "fawara", "severe leak"]):
            extracted["leakage_severity"] = "BLOW_BY"
        elif any(k in low for k in ["jet", "jetting", "tez leak"]):
            extracted["leakage_severity"] = "JETTING"
        elif any(k in low for k in ["passing", "pass ho"]):
            extracted["leakage_severity"] = "PASSING"
        elif any(k in low for k in ["weep", "halka leak", "drop", "leak"]):
            extracted["leakage_severity"] = "WEEPING"

        if "aaj" in low or "today" in low or "abhi" in low or "urgent" in low:
            extracted["required_completion_date"] = date.today().isoformat()
        elif "kal" in low or "tomorrow" in low:
            extracted["required_completion_date"] = (date.today() + timedelta(days=1)).isoformat()
        else:
            m_days = re.search(r"(\d+)\s*(?:din|day|days)", low)
            if m_days:
                extracted["required_completion_date"] = (date.today() + timedelta(days=int(m_days.group(1)))).isoformat()

    plants = db.query(Plant).filter(Plant.is_active == True).all()
    target_plant = next((p for p in plants if p.code == extracted["source"]), plants[0] if plants else None)
    if target_plant and extracted["source"] != "EXTERNAL":
        extracted["plant_id"] = target_plant.id
        depts = db.query(Department).filter(Department.plant_id == target_plant.id, Department.is_active == True).all()
        dept_match = None
        for d in depts:
            if d.name.lower() in low or (extracted.get("department_name") and extracted["department_name"].lower() in d.name.lower()):
                dept_match = d
                break
        if not dept_match and depts:
            dept_match = depts[0]
        if dept_match:
            extracted["department_id"] = dept_match.id
            extracted["department_name"] = dept_match.name

    if not extracted["process_service_details"]:
        if "ammonia" in low:
            extracted["process_service_details"] = "Liquid/Gas Ammonia Line"
        elif "urea" in low:
            extracted["process_service_details"] = "Urea Process Service"
        elif "steam" in low:
            extracted["process_service_details"] = "High-Pressure Steam"
        elif "water" in low:
            extracted["process_service_details"] = "Cooling / Utility Water"

    if not extracted["valve_description"]:
        dept_part = f"{extracted['department_name']} " if extracted.get("department_name") else ""
        extracted["valve_description"] = f"{dept_part}{extracted['size']} {extracted['pressure_rating']} {extracted['valve_type']} Valve".strip()

    ai_preview = evaluate_job_intelligence(extracted, db=db, use_llm=False)
    return {"extracted": extracted, "ai_preview": ai_preview}


def _compact_dict(d: Dict[str, Any]) -> Dict[str, Any]:
    return {k: v for k, v in d.items() if v not in (None, "", [], {})}


def _serialize_job_dossier(j: ReclamationJob) -> Dict[str, Any]:
    """Build compact engineering dossier including inspections, tests, work entries, materials, photos & financials."""
    std = get_api598_standards(j.size, j.pressure_rating, j.valve_material, j.valve_type)
    measurements = _compact_dict({
        "wt_nom_mm": j.wall_thickness_nominal_mm,
        "wt_meas_mm": j.wall_thickness_measured_mm,
        "wt_loss_pct": j.wall_thickness_loss_pct,
        "pitting_mm": j.seat_pitting_depth_mm,
        "runout_mm": j.stem_runout_mm,
        "leak": j.leakage_severity if j.leakage_severity != "NONE" else None,
        "temp_c": j.operating_temp_c,
        "press_psi": j.operating_pressure_psi,
    })
    dossier: Dict[str, Any] = {
        "id": j.id,
        "tracking_id": j.tracking_id,
        "desc": j.valve_description,
        "type": j.valve_type,
        "size": j.size,
        "rating": j.pressure_rating,
        "mat": j.valve_material,
        "qty": j.valve_quantity,
        "unit": f"{j.plant.name if j.plant else 'Ext'}/{j.department.name if j.department else (j.external_customer.customer_name if j.external_customer else 'N/A')}",
        "tag": j.valve_tag_no,
        "status": j.status,
        "priority": j.priority,
        "score": j.ai_priority_score,
        "tech": j.assigned_technician.full_name if j.assigned_technician else "Unassigned",
        "due": str(j.required_completion_date) if j.required_completion_date else None,
        "measurements": measurements,
        "roi": _compact_dict({
            "condemn": j.ai_condemn_recommended or None,
            "condemn_reason": j.ai_condemn_reason,
            "repair_pkr": j.ai_estimated_repair_cost,
            "new_pkr": j.ai_new_valve_cost,
            "hrs": j.ai_estimated_hours,
        }),
        "asme_b16_34_hydro_targets": {
            "required_body_shell_psi": std["required_body_shell_psi"],
            "required_seat_hydro_psi": std["required_seat_hydro_psi"],
            "seat_pneumatic_psi": std["required_seat_pneumatic_psi"],
            "min_hold_minutes": std["required_min_duration_minutes"],
        },
    }
    if j.inspections:
        dossier["inspections"] = [
            _compact_dict({"type": i.inspection_type, "problem": i.reported_problem, "damage": i.observed_damage})
            for i in j.inspections[-2:]
        ]
    if j.work_entries:
        dossier["work"] = [
            _compact_dict({"op": w.operation_type, "hrs": w.hours_spent, "details": w.details})
            for w in j.work_entries[-3:]
        ]
    if j.materials:
        dossier["materials"] = [
            {"part": m.part_name, "qty": m.quantity, "unit": m.unit, "status": m.status}
            for m in j.materials[:6]
        ]
    if j.tests:
        dossier["tests"] = [
            {"cat": t.test_category, "press": f"{t.test_pressure} {t.pressure_unit}", "res": t.actual_result, "comp": t.compliance_status}
            for t in j.tests[-4:]
        ]
    if j.photos:
        dossier["photos_cv"] = [
            {"stage": p.stage, "score": p.ai_severity_score, "defects": p.ai_detected_defects}
            for p in j.photos[-4:]
        ]
    if j.certificates:
        dossier["certs"] = [
            {"no": c.certificate_number, "rev": c.revision_number, "status": c.status}
            for c in j.certificates[-3:]
        ]
    return _compact_dict(dossier)


def build_shop_context_for_query(
    question: str,
    history: List[Dict[str, str]],
    db: Session,
) -> Dict[str, Any]:
    """
    Deep Context Retriever:
    Inspects both the current question AND conversation history to pull exact DB records,
    child operations, hydro tests, and live aggregates for grounded LLM reasoning.
    """
    active_jobs = (
        db.query(ReclamationJob)
        .options(
            joinedload(ReclamationJob.plant),
            joinedload(ReclamationJob.department),
            joinedload(ReclamationJob.external_customer),
            joinedload(ReclamationJob.assigned_technician),
            joinedload(ReclamationJob.inspections),
            joinedload(ReclamationJob.work_entries),
            joinedload(ReclamationJob.materials),
            joinedload(ReclamationJob.tests),
            joinedload(ReclamationJob.photos),
            joinedload(ReclamationJob.certificates),
        )
        .filter(ReclamationJob.is_archived == False)
        .order_by(ReclamationJob.ai_priority_score.desc(), ReclamationJob.id.desc())
        .all()
    )

    open_statuses = {
        "RECEIVED", "REGISTERED", "INSPECTION_IN_PROGRESS", "AWAITING_APPROVAL_PARTS",
        "RECLAMATION_IN_PROGRESS", "TESTING_QUALITY_INSPECTION", "REWORK_REQUIRED", "ON_HOLD"
    }
    open_jobs = [j for j in active_jobs if j.status in open_statuses]
    critical_jobs = [j for j in open_jobs if (j.ai_priority_score or 0) >= 65 or j.priority in ("EMERGENCY", "URGENT")]
    condemn_jobs = [j for j in active_jobs if j.ai_condemn_recommended]
    failed_tests = db.query(PressureTest).filter(PressureTest.actual_result == "FAIL").all()
    open_alerts = db.query(AlertNotification).filter(AlertNotification.is_acknowledged == False).order_by(AlertNotification.created_at.desc()).limit(10).all()

    total_repair_est = sum(float(j.ai_estimated_repair_cost or 0) for j in active_jobs if not j.ai_condemn_recommended)
    total_new_est = sum(float(j.ai_new_valve_cost or 0) for j in active_jobs if not j.ai_condemn_recommended)
    total_reclaim_savings = max(0.0, total_new_est - total_repair_est)

    tech_load = recommend_technician(db)

    # Scan current question + prior turns so follow-up questions keep exact referenced valves in scope
    # Normalize Unicode hyphens/dashes (e.g. non-breaking hyphen \u2011) so LLM-formatted IDs still match DB tracking IDs
    raw_blob = " ".join([question] + [str(m.get("content") or "") for m in history[-6:]]).upper()
    search_blob = re.sub(r"[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]", "-", raw_blob)
    referenced_jobs: List[ReclamationJob] = []
    seen_ids = set()

    for j in active_jobs:
        tokens = [
            (j.tracking_id or "").upper(),
            (j.notification_no or "").upper(),
            (j.valve_tag_no or "").upper(),
            (j.valve_serial_no or "").upper(),
        ]
        if any(t and len(t) >= 3 and t in search_blob for t in tokens):
            referenced_jobs.append(j)
            seen_ids.add(j.id)

    # Also match department/plant/status mentioned in latest question
    q_low = question.lower()
    for j in active_jobs:
        if j.id in seen_ids:
            continue
        if (
            (j.department and j.department.name.lower() in q_low)
            or (j.plant and j.plant.name.lower() in q_low)
            or (j.valve_type and j.valve_type.lower() in q_low)
            or (j.status and j.status.lower().replace("_", " ") in q_low)
        ):
            referenced_jobs.append(j)
            seen_ids.add(j.id)

    # Always include top active queue & condemn jobs in detailed dossiers up to 3 unreferenced valves
    # (explicitly referenced valves from conversation/question are always kept)
    for j in (critical_jobs + condemn_jobs + open_jobs + active_jobs):
        if len(referenced_jobs) >= 3:
            break
        if j.id not in seen_ids:
            referenced_jobs.append(j)
            seen_ids.add(j.id)

    # Compact summary of ALL jobs (up to 12) so Copilot knows the shop register within free-trial token limits
    register_index = [
        {
            "rank": idx + 1,
            "tid": j.tracking_id,
            "desc": (j.valve_description or "")[:45],
            "spec": f"{j.size or '?'} {j.pressure_rating or '?'}",
            "status": j.status,
            "prio": j.priority,
            "score": j.ai_priority_score,
            "tech": j.assigned_technician.full_name if j.assigned_technician else "Unassigned",
        }
        for idx, j in enumerate(active_jobs[:12])
    ]

    detailed_dossiers = [_serialize_job_dossier(j) for j in referenced_jobs]

    snapshot = {
        "facility": "FFC Central Fabrication Shop, Goth Machhi",
        "today": date.today().isoformat(),
        "shop_totals": {
            "total": len(active_jobs),
            "open": len(open_jobs),
            "critical": len(critical_jobs),
            "condemn": len(condemn_jobs),
            "failed_tests": len(failed_tests),
            "alerts": len(open_alerts),
            "repair_pkr": round(total_repair_est, 0),
            "new_pkr": round(total_new_est, 0),
            "net_savings_pkr": round(total_reclaim_savings, 0),
        },
        "alerts": [
            {"type": a.alert_type, "tid": a.tracking_id, "title": a.title}
            for a in open_alerts[:3]
        ],
        "tech_load": [
            {"name": c["full_name"], "jobs": c["active_jobs_count"], "hrs": c["active_estimated_hours"]}
            for c in (tech_load.get("candidates") or [])[:5]
        ],
        "register_index": register_index,
        "detailed_valve_dossiers": detailed_dossiers,
    }

    highlighted_cards = [
        {
            "id": j.id,
            "tracking_id": j.tracking_id,
            "valve_description": j.valve_description,
            "priority": j.priority,
            "ai_priority_score": j.ai_priority_score,
            "status": j.status,
            "department": f"{j.plant.name if j.plant else 'Ext'} / {j.department.name if j.department else 'Client'}",
            "ai_condemn_recommended": j.ai_condemn_recommended,
            "ai_priority_reasoning": j.ai_priority_reasoning,
        }
        for j in referenced_jobs[:6]
    ]

    return {
        "snapshot": snapshot,
        "highlighted_cards": highlighted_cards,
        "metrics_snapshot": {
            "open_shop_queue": len(open_jobs),
            "critical_count": len(critical_jobs),
            "condemn_count": len(condemn_jobs),
            "failed_tests_count": len(failed_tests),
            "estimated_savings_pkr": round(total_reclaim_savings, 0),
        },
    }


def build_copilot_system_prompt(snapshot: Dict[str, Any]) -> str:
    return (
        "You are the FFC Fabrication Shop Chief AI Reliability Engineer & Operations Copilot at Fauji Fertilizer Company (Goth Machhi).\n"
        "You have direct read access to the live workshop database snapshot attached below.\n\n"
        "STRICT OPERATING PRINCIPLES:\n"
        "1. Be genuinely helpful, sharp, direct, and technical — like a senior mechanical & QA/QC engineer talking to plant staff.\n"
        "2. Ground EVERY database claim (valve IDs, scores, measurements, hydro pressures, PKR savings, technician names, statuses) strictly in the LIVE SHOP DATA below. NEVER invent tracking IDs, measurements, or test results.\n"
        "3. Maintain full conversational awareness across turns: handle follow-up questions ('what about its hydro test?', 'why is it ranked #1?', 'compare the top two') naturally without repeating already-stated summaries.\n"
        "4. If the user asks a general ASME B16.34 / API 598 / valve metallurgy engineering question, answer rigorously using real mechanical engineering knowledge and connect it back to relevant shop valves when helpful.\n"
        "5. If a question is ambiguous or missing details (e.g., asking about 'that valve' when multiple apply), concisely state what you found and ask a specific clarifying question.\n"
        "6. Keep answers crisp, high-signal, and concise (bullets/tables where helpful, under ~220 words unless full plan requested), citing exact tracking IDs.\n\n"
        f"LIVE SHOP DATABASE CONTEXT (JSON):\n{json.dumps(snapshot, default=str, separators=(',', ':'))}"
    )


def answer_shop_copilot(
    question: str,
    db: Session,
    history: Optional[List[Dict[str, str]]] = None,
    use_llm: bool = True,
) -> Dict[str, Any]:
    """
    Real multi-turn LLM Shop Floor Copilot grounded in live SQL dossiers.
    Never returns fake hardcoded templates when an LLM is unconfigured or errors out.
    """
    hist = history or []
    ctx = build_shop_context_for_query(question, hist, db)
    sys_prompt = build_copilot_system_prompt(ctx["snapshot"])

    messages = [{"role": m["role"], "content": m["content"]} for m in hist[-6:]]
    messages.append({"role": "user", "content": question})

    llm_res = chat_completion(
        messages=messages,
        system_prompt=sys_prompt,
        db=db,
        temperature=0.25,
        max_tokens=900,
    )

    return {
        "answer": llm_res["text"],
        "engine": f"{llm_res['provider'].upper()} · {llm_res['model']}",
        "provider": llm_res["provider"],
        "model": llm_res["model"],
        "tokens_used": llm_res.get("tokens_used"),
        "latency_ms": llm_res.get("latency_ms"),
        "metrics_snapshot": ctx["metrics_snapshot"],
        "highlighted_jobs": ctx["highlighted_cards"],
    }


async def stream_shop_copilot(
    question: str,
    db: Session,
    history: Optional[List[Dict[str, str]]] = None,
) -> AsyncIterator[Dict[str, Any]]:
    """Async generator yielding context metadata, real streamed LLM tokens, and completion stats."""
    hist = history or []
    ctx = build_shop_context_for_query(question, hist, db)
    sys_prompt = build_copilot_system_prompt(ctx["snapshot"])

    messages = [{"role": m["role"], "content": m["content"]} for m in hist[-8:]]
    messages.append({"role": "user", "content": question})

    yield {
        "type": "meta",
        "metrics_snapshot": ctx["metrics_snapshot"],
        "highlighted_jobs": ctx["highlighted_cards"],
    }

    async for event in stream_chat_completion(
        messages=messages,
        system_prompt=sys_prompt,
        db=db,
        temperature=0.25,
        max_tokens=1200,
    ):
        yield event
