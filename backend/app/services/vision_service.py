import io
import json
from typing import Dict, Any, Optional, List
import numpy as np
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from backend.app.services.llm_gateway import vision_json, resolve_runtime_config


def _call_multimodal_vision_surface(
    image_bytes: bytes,
    mime_type: str,
    stage: str,
    valve_desc: str,
    db: Optional[Session] = None,
) -> Optional[Dict[str, Any]]:
    """Call configured Vision LLM (Gemini / OpenAI / OpenRouter) via unified gateway."""
    cfg = resolve_runtime_config(db)
    if not cfg.get("is_configured"):
        return None
    try:
        prompt = (
            f"You are a senior mechanical QA/QC inspector analyzing an industrial valve {stage} photo "
            f"for FFC Fabrication Shop. Valve context: {valve_desc}.\n"
            "Return STRICT JSON only (no markdown fences) with keys:\n"
            "{\n"
            '  "surface_condition": "Good|Fair|Corroded|Severely Pitted|Needs Stelliting",\n'
            '  "detected_defects": ["list of visible defects or clean finish"],\n'
            '  "recommended_operations": ["Seat reclamation", "Body / Seat Machining", "Precision Lapping", "Stelliting Hardfacing", "Stem Polish / Built-up"],\n'
            '  "severity_score": 0-100,\n'
            '  "inspector_summary": "2 concise engineering sentences"\n'
            "}"
        )
        res = vision_json(image_bytes=image_bytes, mime_type=mime_type, prompt=prompt, db=db)
        data = res.get("data") or {}
        data["_vision_model"] = f"{res['provider'].upper()} ({res['model']})"
        return data
    except Exception as exc:
        return {"_vision_error": str(exc)}


def analyze_valve_photo(
    image_bytes: bytes,
    stage: str = "BEFORE",
    content_type: str = "image/jpeg",
    valve_description: str = "",
    prior_before_analysis: Optional[Dict[str, Any]] = None,
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    """
    Perform genuine pixel-level Computer Vision analysis using PIL + NumPy:
    - Oxide / rust spectrum pixel ratio
    - Dark cavity / pitting cluster density
    - Edge roughness & lapping smoothness score (gradient variance)
    - Before vs. After quantitative restoration improvement (if BEFORE analysis exists)
    - Plus Gemini Vision multimodal surface inspection when GEMINI_API_KEY is configured.
    """
    img = Image.open(io.BytesIO(image_bytes))
    try:
        img = ImageOps.exif_transpose(img)
    except Exception:
        pass
    img = img.convert("RGB")

    # Resize to normalized inspection grid while preserving aspect ratio
    img.thumbnail((512, 512))
    arr = np.asarray(img, dtype=np.float32)

    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]
    brightness = 0.299 * r + 0.587 * g + 0.114 * b

    # 1. Rust / Oxidation Spectrum Mask (iron oxide warm reddish-brown hues vs metallic grey)
    rust_mask = (r > g * 1.18) & (r > b * 1.35) & (r > 55) & (brightness < 210)
    rust_coverage_pct = round(float(np.mean(rust_mask) * 100.0), 2)

    # 2. Dark Pitting / Cavity Cluster Ratio (localized deep low-luminance spots relative to local brightness)
    local_mean = float(np.mean(brightness))
    dark_threshold = max(25.0, local_mean * 0.48)
    pit_mask = brightness < dark_threshold
    pitting_density_pct = round(float(np.mean(pit_mask) * 100.0), 2)

    # 3. Surface Roughness / Lapping Uniformity via 2D Finite Difference Gradient
    gx = np.abs(np.diff(brightness, axis=1))
    gy = np.abs(np.diff(brightness, axis=0))
    mean_gradient = float((np.mean(gx) + np.mean(gy)) / 2.0)
    # Smooth machined/lapped metal has lower local micro-noise; heavy corrosion/rough scale spikes gradient
    smoothness_score = round(max(5.0, min(98.0, 100.0 - (mean_gradient * 2.1))), 1)

    # 4. Metallic Luminance & Contrast Metrics
    contrast_std = round(float(np.std(brightness)), 1)

    # Composite CV Defect Severity (0 = pristine lapped finish, 100 = severe corrosion & pitting)
    stage_up = (stage or "BEFORE").upper()
    raw_defect_score = min(
        98.0,
        max(
            6.0,
            (rust_coverage_pct * 1.6)
            + (pitting_density_pct * 0.85)
            + ((100.0 - smoothness_score) * 0.35),
        ),
    )
    cv_severity_score = round(raw_defect_score, 1)

    detected_defects: List[str] = []
    recommended_ops: List[str] = []

    if rust_coverage_pct >= 12.0:
        detected_defects.append(f"Heavy surface oxidation/rust ({rust_coverage_pct:.1f}% area)")
        recommended_ops.extend(["Body / Seat Machining", "Stem Polish / Built-up"])
    elif rust_coverage_pct >= 4.0:
        detected_defects.append(f"Moderate oxide scaling ({rust_coverage_pct:.1f}% area)")
        recommended_ops.append("Precision Lapping")

    if pitting_density_pct >= 18.0:
        detected_defects.append(f"Localized pitting/cavity clusters ({pitting_density_pct:.1f}% dark-pit index)")
        recommended_ops.extend(["Stelliting Hardfacing", "Seat reclamation"])
    elif pitting_density_pct >= 9.0:
        detected_defects.append(f"Minor surface pitting/erosion ({pitting_density_pct:.1f}% dark-pit index)")
        recommended_ops.append("Seat reclamation")

    if smoothness_score < 58.0:
        detected_defects.append(f"Rough sealing/body texture (Uniformity {smoothness_score}/100)")
        recommended_ops.append("Precision Lapping")

    if not detected_defects:
        detected_defects.append(
            f"Clean machined/metallic surface profile (Uniformity {smoothness_score}/100, Rust {rust_coverage_pct:.1f}%)"
        )

    # Deduplicate recommended operations
    unique_ops = []
    for op in recommended_ops:
        if op not in unique_ops:
            unique_ops.append(op)

    # 5. Before vs After Quantitative Restoration Delta
    restoration_comparison = None
    if stage_up == "AFTER" and prior_before_analysis:
        prev_rust = float(prior_before_analysis.get("rust_coverage_pct", 0.0))
        prev_smooth = float(prior_before_analysis.get("smoothness_score", 50.0))
        prev_sev = float(prior_before_analysis.get("cv_severity_score", 50.0))

        rust_reduction = round(prev_rust - rust_coverage_pct, 2)
        smooth_gain = round(smoothness_score - prev_smooth, 1)
        severity_drop = round(prev_sev - cv_severity_score, 1)

        if severity_drop >= 10 or (rust_reduction >= 3.0 and smooth_gain >= 3.0):
            qa_verdict = "VERIFIED_RESTORATION_IMPROVED"
        elif cv_severity_score <= 35.0:
            qa_verdict = "CLEAN_MACHINED_FINISH"
        else:
            qa_verdict = "REVIEW_RECOMMENDED"

        restoration_comparison = {
            "before_severity_score": prev_sev,
            "after_severity_score": cv_severity_score,
            "severity_reduction_pts": severity_drop,
            "rust_reduction_pct": rust_reduction,
            "smoothness_gain_pts": smooth_gain,
            "qa_visual_verdict": qa_verdict,
        }

    # 6. Optional Multimodal Vision Inspection via Configured LLM
    gemini_result = _call_multimodal_vision_surface(image_bytes, content_type, stage_up, valve_description, db=db)
    vision_warning = gemini_result.get("_vision_error") if isinstance(gemini_result, dict) else None
    if gemini_result and not vision_warning:
        final_severity = round(
            (cv_severity_score * 0.4) + (float(gemini_result.get("severity_score", cv_severity_score)) * 0.6),
            1,
        )
        g_defects = gemini_result.get("detected_defects") or []
        for gd in g_defects:
            if gd and gd not in detected_defects:
                detected_defects.insert(0, gd)
        for go in gemini_result.get("recommended_operations") or []:
            if go and go not in unique_ops:
                unique_ops.append(go)
        vision_engine = f"NumPy/PIL Surface CV + {gemini_result.get('_vision_model', 'Multimodal Vision')}"
        ai_summary = gemini_result.get("inspector_summary", "")
    else:
        final_severity = cv_severity_score
        vision_engine = "NumPy/PIL Surface CV Engine (Local Real-Time Analysis)"
        if stage_up == "AFTER" and restoration_comparison:
            ai_summary = (
                f"AFTER-reclamation CV audit: Surface uniformity {smoothness_score}/100 "
                f"(+{restoration_comparison['smoothness_gain_pts']} pts vs BEFORE), "
                f"oxide ratio {rust_coverage_pct:.1f}% ({restoration_comparison['qa_visual_verdict']})."
            )
        else:
            ai_summary = (
                f"{stage_up} CV surface scan: {rust_coverage_pct:.1f}% oxidation ratio, "
                f"{pitting_density_pct:.1f}% pitting density, texture uniformity {smoothness_score}/100."
            )

    analysis_payload = {
        "engine": vision_engine,
        "gemini_vision_active": bool(gemini_result and not vision_warning),
        "vision_warning": vision_warning,
        "stage": stage_up,
        "cv_severity_score": final_severity,
        "rust_coverage_pct": rust_coverage_pct,
        "pitting_density_pct": pitting_density_pct,
        "smoothness_score": smoothness_score,
        "contrast_std": contrast_std,
        "detected_defects": detected_defects,
        "recommended_operations": unique_ops,
        "restoration_comparison": restoration_comparison,
        "summary": ai_summary,
    }

    return {
        "ai_analysis_json": json.dumps(analysis_payload),
        "ai_severity_score": final_severity,
        "ai_detected_defects": "; ".join(detected_defects),
        "analysis": analysis_payload,
    }
