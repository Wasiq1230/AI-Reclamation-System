import json
import os
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from backend.app.config import settings
from backend.app.database import get_db
from backend.app.models.job import ReclamationJob
from backend.app.models.technical import MaterialPart, PressureTest, ValvePhoto
from backend.app.models.user import User
from backend.app.models.automation import (
    AlertNotification,
    SystemAIConfig,
    CopilotSession,
    CopilotMessage,
)
from backend.app.schemas.automation import (
    PriorityPreviewRequest,
    VoiceIntakeRequest,
    CopilotQueryRequest,
    CopilotSessionOut,
    AIConfigUpdate,
    AITestRequest,
    AlertNotificationOut,
)
from backend.app.services.auth import get_current_user, require_roles
from backend.app.services.audit_service import record_audit_log
from backend.app.services.standards_engine import get_api598_standards
from backend.app.services.llm_gateway import (
    resolve_runtime_config,
    get_public_ai_config,
    encrypt_api_key,
    test_llm_connection,
    LLMNotConfiguredError,
    LLMProviderError,
)
from backend.app.services.ai_engine import (
    evaluate_job_intelligence,
    apply_ai_to_job,
    recommend_technician,
    parse_voice_or_text_intake,
    answer_shop_copilot,
    stream_shop_copilot,
)
from backend.app.services.vision_service import analyze_valve_photo

router = APIRouter(prefix="/automation", tags=["AI Automation & Shop Intelligence"])


@router.get("/status")
def get_automation_status(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Transparently report active built-in deterministic engines AND live LLM configuration state."""
    llm_cfg = resolve_runtime_config(db)
    smtp_configured = bool(
        settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD and settings.ALERT_RECIPIENT_EMAILS
    )
    webhook_configured = bool(settings.ALERT_WEBHOOK_URL)

    return {
        "llm_ready": llm_cfg.get("is_configured", False),
        "active_llm": {
            "provider": llm_cfg["provider"],
            "model": llm_cfg["model_name"],
            "configured": llm_cfg["is_configured"],
            "source": llm_cfg["source"],
        },
        "built_in_engines": {
            "measurement_priority_engine": {
                "status": "ACTIVE",
                "description": "Engineering risk scoring & auto-queue sorting from dimensional measurements",
            },
            "asme_api598_standards_engine": {
                "status": "ACTIVE",
                "description": "ASME B16.34 CWP & API 598 hydrostatic/pneumatic shell & seat compliance calculator",
            },
            "cv_surface_inspector": {
                "status": "ACTIVE",
                "description": "NumPy/PIL oxidation, pitting cluster & lapping uniformity analyzer",
            },
            "technician_load_balancer": {
                "status": "ACTIVE",
                "description": "Real-time active workload & estimated hour balancing across shop staff",
            },
            "reclaim_vs_scrap_roi": {
                "status": "ACTIVE",
                "description": "65% cost-threshold + 25% wall-thinning condemn gate & spare parts predictor",
            },
        },
        "external_integrations": {
            "live_llm_and_vision": {
                "configured": llm_cfg["is_configured"],
                "provider": llm_cfg["provider"],
                "model": llm_cfg["model_name"],
                "env_var": "GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY / System Settings",
                "fallback_behavior": (
                    "Connected to real LLM for Copilot, Voice NLP, Vision Audit & Risk Review"
                    if llm_cfg["is_configured"]
                    else "NOT CONFIGURED — Copilot requires an API key (Gemini, Groq, OpenAI, OpenRouter or local Ollama)"
                ),
            },
            "smtp_email_alerts": {
                "configured": smtp_configured,
                "env_vars": ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "ALERT_RECIPIENT_EMAILS"],
                "fallback_behavior": "Persisting live alerts to In-App Notification Center",
            },
            "webhook_alerts": {
                "configured": webhook_configured,
                "env_var": "ALERT_WEBHOOK_URL",
                "fallback_behavior": "Persisting live alerts to In-App Notification Center",
            },
        },
    }


@router.get("/ai-config")
def get_ai_provider_config(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch masked server-side LLM provider configuration and supported presets."""
    return get_public_ai_config(db)


@router.put("/ai-config")
def update_ai_provider_config(
    cfg_in: AIConfigUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    """Save and encrypt server-side AI Provider credentials & model settings (admin only)."""
    row = db.query(SystemAIConfig).order_by(SystemAIConfig.id.asc()).first()
    if not row:
        row = SystemAIConfig()
        db.add(row)

    row.provider = cfg_in.provider.strip().lower()
    row.model_name = cfg_in.model_name.strip()
    row.base_url = cfg_in.base_url.strip() if cfg_in.base_url else None
    row.temperature = max(0.0, min(1.5, float(cfg_in.temperature)))
    row.timeout_seconds = max(5.0, min(120.0, float(cfg_in.timeout_seconds)))
    row.max_retries = max(0, min(5, int(cfg_in.max_retries)))
    row.is_enabled = bool(cfg_in.is_enabled)
    row.updated_by_id = current_user.id
    row.updated_at = datetime.utcnow()

    if cfg_in.clear_api_key:
        row.api_key_encrypted = None
    elif cfg_in.api_key and cfg_in.api_key.strip() and "..." not in cfg_in.api_key:
        row.api_key_encrypted = encrypt_api_key(cfg_in.api_key.strip())

    record_audit_log(
        db,
        current_user,
        "UPDATE_AI_CONFIG",
        "SystemAIConfig",
        "1",
        {"provider": row.provider, "model": row.model_name, "enabled": row.is_enabled},
    )
    db.commit()
    return {"success": True, "config": get_public_ai_config(db)}


@router.post("/ai-config/test")
def test_ai_provider_connection(
    test_in: Optional[AITestRequest] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    """Test real upstream LLM connectivity and return actual model response + latency."""
    override = test_in.model_dump(exclude_none=True) if test_in else None
    try:
        return test_llm_connection(db, override_payload=override)
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except LLMProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.get("/standards-preview")
def preview_asme_api_standards(
    size: Optional[str] = Query('4"'),
    pressure_rating: Optional[str] = Query("300#"),
    valve_material: Optional[str] = Query("WCB Carbon Steel"),
    valve_type: Optional[str] = Query("Gate"),
    current_user: User = Depends(get_current_user),
):
    return get_api598_standards(size, pressure_rating, valve_material, valve_type)


@router.post("/preview-priority")
def preview_priority_and_roi(
    req: PriorityPreviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    evaluation = evaluate_job_intelligence(req.model_dump(), db=db, use_llm=req.use_llm)
    tech_rec = recommend_technician(db, evaluation["recommended_operations"])
    evaluation["technician_recommendation"] = tech_rec
    return evaluation


@router.post("/reprioritize-all")
def reprioritize_all_active_jobs(
    force_override_priority: bool = Query(False),
    auto_assign_unassigned: bool = Query(False),
    use_llm: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop", "inspector", "technician"])),
):
    jobs = (
        db.query(ReclamationJob)
        .options(
            joinedload(ReclamationJob.department),
            joinedload(ReclamationJob.inspections),
        )
        .filter(ReclamationJob.is_archived == False)
        .all()
    )

    updated_count = 0
    assigned_count = 0
    emergency_count = 0
    condemn_count = 0
    llm_used_count = 0

    for j in jobs:
        res = apply_ai_to_job(
            j,
            db=db,
            respect_manual_priority=not force_override_priority,
            use_llm=use_llm,
        )
        updated_count += 1
        if res.get("llm_active"):
            llm_used_count += 1
        if res["recommended_priority"] == "EMERGENCY":
            emergency_count += 1
        if res["ai_condemn_recommended"]:
            condemn_count += 1

        if auto_assign_unassigned and not j.assigned_technician_id and j.status not in ("DELIVERED", "CANCELLED"):
            tech_rec = recommend_technician(db, res["recommended_operations"])
            if tech_rec.get("recommended"):
                j.assigned_technician_id = tech_rec["recommended"]["technician_id"]
                assigned_count += 1

    record_audit_log(
        db,
        current_user,
        "AI_REPRIORITIZE",
        "ReclamationJob",
        "BATCH",
        {
            "updated": updated_count,
            "auto_assigned": assigned_count,
            "llm_reviewed": llm_used_count,
        },
    )
    db.commit()

    return {
        "success": True,
        "evaluated_jobs": updated_count,
        "auto_assigned_jobs": assigned_count,
        "llm_reviewed_jobs": llm_used_count,
        "emergency_jobs": emergency_count,
        "condemn_flagged_jobs": condemn_count,
        "message": f"Re-evaluated {updated_count} jobs ({llm_used_count} with LLM review) and re-arranged AI Priority Queue.",
    }


@router.post("/jobs/{job_id}/auto-assign")
def auto_assign_optimal_technician(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop", "inspector", "technician"])),
):
    job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Reclamation job not found")

    ops = []
    if job.ai_recommended_operations:
        try:
            ops = json.loads(job.ai_recommended_operations)
        except Exception:
            ops = []

    rec = recommend_technician(db, ops)
    best = rec.get("recommended")
    if not best:
        raise HTTPException(status_code=400, detail="No active technicians available for assignment")

    job.assigned_technician_id = best["technician_id"]
    job.updated_at = datetime.utcnow()
    record_audit_log(
        db,
        current_user,
        "AI_AUTO_ASSIGN",
        "ReclamationJob",
        str(job.id),
        {"assigned_to": best["full_name"], "load_index": best["load_index"]},
    )
    db.commit()

    return {
        "success": True,
        "job_id": job.id,
        "tracking_id": job.tracking_id,
        "assigned_technician": best,
        "all_candidates": rec["candidates"],
        "message": f"AI assigned {best['full_name']} (Active Load: {best['active_jobs_count']} jobs / {best['active_estimated_hours']} hrs)",
    }


@router.post("/jobs/{job_id}/auto-parts")
def auto_predict_and_add_spare_parts(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop", "technician", "inspector"])),
):
    job = (
        db.query(ReclamationJob)
        .options(
            joinedload(ReclamationJob.department),
            joinedload(ReclamationJob.inspections),
            joinedload(ReclamationJob.materials),
        )
        .filter(ReclamationJob.id == job_id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="Reclamation job not found")

    ai_res = apply_ai_to_job(job, db=db, respect_manual_priority=True, use_llm=False)
    existing_codes = {(m.warehouse_code or "").upper() for m in job.materials if m.warehouse_code}
    existing_names = {m.part_name.lower() for m in job.materials}

    added_parts = []
    for p in ai_res.get("recommended_parts", []):
        wcode = (p.get("warehouse_code") or "").upper()
        pname = p["part_name"]
        if (wcode and wcode in existing_codes) or pname.lower() in existing_names:
            continue
        mat = MaterialPart(
            job_id=job.id,
            part_name=pname,
            description=p.get("description"),
            warehouse_code=p.get("warehouse_code"),
            quantity=p.get("quantity", 1.0),
            unit=p.get("unit", "EA"),
            status=p.get("status", "REPLACED"),
            remarks=f"AI Predicted Spare Part (Est. PKR {p.get('estimated_cost_pkr', 0):,.0f})",
        )
        db.add(mat)
        added_parts.append(pname)

    record_audit_log(
        db,
        current_user,
        "AI_AUTO_PARTS",
        "ReclamationJob",
        str(job.id),
        {"added_parts_count": len(added_parts), "parts": added_parts},
    )
    db.commit()

    return {
        "success": True,
        "added_count": len(added_parts),
        "added_parts": added_parts,
        "recommended_parts": ai_res.get("recommended_parts", []),
        "message": (
            f"Added {len(added_parts)} predicted spare part(s) to job {job.tracking_id}."
            if added_parts
            else "All AI-predicted spare parts are already logged on this job."
        ),
    }


@router.post("/parse-voice-intake")
def parse_voice_intake(
    req: VoiceIntakeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not req.transcript or not req.transcript.strip():
        raise HTTPException(status_code=400, detail="Voice transcript cannot be empty")
    return parse_voice_or_text_intake(req.transcript, db=db, use_llm=req.use_llm)


# ----------------- Multi-Turn Copilot Sessions & Streaming -----------------

def _load_or_create_copilot_session(
    db: Session,
    user: User,
    session_id: Optional[int],
    initial_question: str,
) -> CopilotSession:
    if session_id:
        sess = (
            db.query(CopilotSession)
            .options(joinedload(CopilotSession.messages))
            .filter(CopilotSession.id == session_id, CopilotSession.user_id == user.id)
            .first()
        )
        if not sess:
            raise HTTPException(status_code=404, detail="Copilot session not found")
        return sess

    title = (initial_question.strip()[:70] + "...") if len(initial_question.strip()) > 70 else initial_question.strip()
    sess = CopilotSession(user_id=user.id, title=title or "Shop Copilot Session")
    db.add(sess)
    db.flush()
    return sess


@router.get("/copilot/sessions", response_model=List[CopilotSessionOut])
def list_copilot_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(CopilotSession)
        .options(joinedload(CopilotSession.messages))
        .filter(CopilotSession.user_id == current_user.id)
        .order_by(CopilotSession.updated_at.desc())
        .limit(20)
        .all()
    )


@router.get("/copilot/sessions/{session_id}", response_model=CopilotSessionOut)
def get_copilot_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess = (
        db.query(CopilotSession)
        .options(joinedload(CopilotSession.messages))
        .filter(CopilotSession.id == session_id, CopilotSession.user_id == current_user.id)
        .first()
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Copilot session not found")
    return sess


@router.delete("/copilot/sessions/{session_id}")
def delete_copilot_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess = db.query(CopilotSession).filter(CopilotSession.id == session_id, CopilotSession.user_id == current_user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Copilot session not found")
    db.delete(sess)
    db.commit()
    return {"success": True}


@router.post("/copilot")
def query_shop_copilot(
    req: CopilotQueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Multi-turn LLM Shop Floor Copilot grounded in live SQL dossiers."""
    q = (req.question or "").strip()
    if not q:
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    session = _load_or_create_copilot_session(db, current_user, req.session_id, q)
    db_history = [{"role": m.role, "content": m.content} for m in (session.messages or [])]
    combined_history = db_history if db_history else [{"role": t.role, "content": t.content} for t in req.history]

    try:
        res = answer_shop_copilot(q, db=db, history=combined_history, use_llm=req.use_llm)
    except LLMNotConfiguredError as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "LLM_NOT_CONFIGURED",
                "message": str(exc),
            },
        )
    except LLMProviderError as exc:
        status_code = 429 if exc.status_code == 429 else 502
        raise HTTPException(
            status_code=status_code,
            detail={
                "code": "LLM_PROVIDER_ERROR",
                "message": str(exc),
            },
        )

    # Persist user turn and assistant turn to conversation memory
    user_msg = CopilotMessage(session_id=session.id, role="user", content=q)
    ref_ids = json.dumps([j["id"] for j in res.get("highlighted_jobs", [])])
    asst_msg = CopilotMessage(
        session_id=session.id,
        role="assistant",
        content=res["answer"],
        provider_used=res.get("provider"),
        model_used=res.get("model"),
        tokens_used=res.get("tokens_used"),
        latency_ms=res.get("latency_ms"),
        referenced_job_ids=ref_ids,
    )
    session.updated_at = datetime.utcnow()
    db.add(user_msg)
    db.add(asst_msg)
    db.commit()

    res["session_id"] = session.id
    return res


@router.post("/copilot/stream")
async def stream_shop_copilot_sse(
    req: CopilotQueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Real SSE token-streaming endpoint for multi-turn Shop Floor Copilot."""
    q = (req.question or "").strip()
    if not q:
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    llm_cfg = resolve_runtime_config(db)
    if not llm_cfg.get("is_configured"):
        raise HTTPException(
            status_code=503,
            detail={
                "code": "LLM_NOT_CONFIGURED",
                "message": "No live LLM API key is configured. Add Gemini, Groq, OpenAI, OpenRouter, or Ollama in System Settings.",
            },
        )

    session = _load_or_create_copilot_session(db, current_user, req.session_id, q)
    db_history = [{"role": m.role, "content": m.content} for m in (session.messages or [])]
    combined_history = db_history if db_history else [{"role": t.role, "content": t.content} for t in req.history]
    db.commit()

    async def event_generator():
        accumulated = []
        highlighted = []
        provider_used = llm_cfg["provider"]
        model_used = llm_cfg["model_name"]
        latency_ms = None

        try:
            async for evt in stream_shop_copilot(q, db=db, history=combined_history):
                if evt["type"] == "meta":
                    highlighted = evt.get("highlighted_jobs") or []
                    yield f"data: {json.dumps({'type': 'meta', 'session_id': session.id, 'highlighted_jobs': highlighted, 'metrics_snapshot': evt.get('metrics_snapshot')})}\n\n"
                elif evt["type"] == "delta":
                    accumulated.append(evt["text"])
                    yield f"data: {json.dumps({'type': 'delta', 'text': evt['text']})}\n\n"
                elif evt["type"] == "done":
                    provider_used = evt.get("provider", provider_used)
                    model_used = evt.get("model", model_used)
                    latency_ms = evt.get("latency_ms")

            full_text = "".join(accumulated).strip()
            if full_text:
                sess_obj = db.query(CopilotSession).filter(CopilotSession.id == session.id).first()
                if sess_obj:
                    db.add(CopilotMessage(session_id=session.id, role="user", content=q))
                    db.add(CopilotMessage(
                        session_id=session.id,
                        role="assistant",
                        content=full_text,
                        provider_used=provider_used,
                        model_used=model_used,
                        latency_ms=latency_ms,
                        referenced_job_ids=json.dumps([j["id"] for j in highlighted]),
                    ))
                    sess_obj.updated_at = datetime.utcnow()
                    db.commit()

            yield f"data: {json.dumps({'type': 'done', 'session_id': session.id, 'provider': provider_used, 'model': model_used, 'engine': f'{provider_used.upper()} · {model_used}', 'latency_ms': latency_ms})}\n\n"
        except (LLMNotConfiguredError, LLMProviderError, Exception) as exc:
            yield f"data: {json.dumps({'type': 'error', 'message': str(exc)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/analytics")
def get_automation_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    jobs = (
        db.query(ReclamationJob)
        .options(
            joinedload(ReclamationJob.plant),
            joinedload(ReclamationJob.department),
            joinedload(ReclamationJob.assigned_technician),
        )
        .filter(ReclamationJob.is_archived == False)
        .all()
    )

    priority_counts = {"EMERGENCY": 0, "URGENT": 0, "HIGH": 0, "NORMAL": 0, "LOW": 0}
    condemn_jobs = []
    total_repair_est = 0.0
    total_new_est = 0.0
    avg_scores = []

    for j in jobs:
        p = (j.priority or "NORMAL").upper()
        if p in priority_counts:
            priority_counts[p] += 1
        avg_scores.append(float(j.ai_priority_score or 35.0))
        if j.ai_condemn_recommended:
            condemn_jobs.append({
                "id": j.id,
                "tracking_id": j.tracking_id,
                "valve_description": j.valve_description,
                "ai_condemn_reason": j.ai_condemn_reason,
                "ai_estimated_repair_cost": j.ai_estimated_repair_cost,
                "ai_new_valve_cost": j.ai_new_valve_cost,
            })
        else:
            total_repair_est += float(j.ai_estimated_repair_cost or 0.0)
            total_new_est += float(j.ai_new_valve_cost or 0.0)

    tests = db.query(PressureTest).all()
    total_tests = len(tests)
    passed_tests = sum(1 for t in tests if (t.actual_result or "").upper() == "PASS")
    failed_tests = sum(1 for t in tests if (t.actual_result or "").upper() == "FAIL")

    tech_load = recommend_technician(db)
    unacknowledged_alerts = db.query(AlertNotification).filter(AlertNotification.is_acknowledged == False).count()

    return {
        "total_jobs_evaluated": len(jobs),
        "average_priority_score": round(sum(avg_scores) / len(avg_scores), 1) if avg_scores else 0.0,
        "priority_distribution": priority_counts,
        "condemn_flagged_count": len(condemn_jobs),
        "condemn_candidates": condemn_jobs[:10],
        "financial_roi": {
            "estimated_total_repair_cost_pkr": round(total_repair_est, 0),
            "estimated_total_new_cost_pkr": round(total_new_est, 0),
            "projected_net_savings_pkr": round(max(0.0, total_new_est - total_repair_est), 0),
        },
        "hydro_compliance": {
            "total_tests": total_tests,
            "passed": passed_tests,
            "failed": failed_tests,
            "pass_rate_pct": round((passed_tests / total_tests) * 100.0, 1) if total_tests > 0 else 100.0,
        },
        "technician_workload": tech_load.get("candidates", []),
        "unacknowledged_alerts": unacknowledged_alerts,
    }


@router.get("/alerts", response_model=List[AlertNotificationOut])
def list_alerts(
    unacknowledged_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(AlertNotification)
    if unacknowledged_only:
        q = q.filter(AlertNotification.is_acknowledged == False)
    return q.order_by(AlertNotification.created_at.desc()).limit(limit).all()


@router.post("/alerts/{alert_id}/acknowledge", response_model=AlertNotificationOut)
def acknowledge_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    alert = db.query(AlertNotification).filter(AlertNotification.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_acknowledged = True
    alert.acknowledged_by_id = current_user.id
    alert.acknowledged_at = datetime.utcnow()
    db.commit()
    db.refresh(alert)
    return alert


@router.post("/alerts/acknowledge-all")
def acknowledge_all_alerts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    open_alerts = db.query(AlertNotification).filter(AlertNotification.is_acknowledged == False).all()
    now = datetime.utcnow()
    for a in open_alerts:
        a.is_acknowledged = True
        a.acknowledged_by_id = current_user.id
        a.acknowledged_at = now
    db.commit()
    return {"success": True, "acknowledged_count": len(open_alerts)}


@router.post("/photos/{photo_id}/analyze")
def analyze_existing_valve_photo(
    photo_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    photo = db.query(ValvePhoto).filter(ValvePhoto.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Valve photo not found")

    image_bytes = None
    if photo.file_path and os.path.exists(photo.file_path):
        with open(photo.file_path, "rb") as f:
            image_bytes = f.read()
    elif photo.image_data_url and "," in photo.image_data_url:
        import base64
        image_bytes = base64.b64decode(photo.image_data_url.split(",", 1)[1])

    if not image_bytes:
        raise HTTPException(status_code=404, detail="Photo image bytes unavailable on storage")

    prior_before = None
    if photo.stage == "AFTER":
        prev_photo = (
            db.query(ValvePhoto)
            .filter(ValvePhoto.job_id == photo.job_id, ValvePhoto.stage == "BEFORE", ValvePhoto.ai_analysis_json.isnot(None))
            .order_by(ValvePhoto.created_at.desc())
            .first()
        )
        if prev_photo and prev_photo.ai_analysis_json:
            try:
                prior_before = json.loads(prev_photo.ai_analysis_json)
            except Exception:
                prior_before = None

    valve_desc = photo.job.valve_description if photo.job else ""
    cv_out = analyze_valve_photo(
        image_bytes=image_bytes,
        stage=photo.stage,
        content_type=photo.content_type,
        valve_description=valve_desc,
        prior_before_analysis=prior_before,
        db=db,
    )

    photo.ai_analysis_json = cv_out["ai_analysis_json"]
    photo.ai_severity_score = cv_out["ai_severity_score"]
    photo.ai_detected_defects = cv_out["ai_detected_defects"]
    db.commit()

    return {
        "success": True,
        "photo_id": photo.id,
        "ai_severity_score": photo.ai_severity_score,
        "ai_detected_defects": photo.ai_detected_defects,
        "analysis": cv_out["analysis"],
    }
