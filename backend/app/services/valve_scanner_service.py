import base64
import io
import json
import os
import re
import time
import uuid
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple

try:
    import onnxruntime  # Load ONNX Runtime before WinRT/winocr initializes COM on Windows
except ImportError:
    onnxruntime = None

try:
    import cv2
except ImportError:
    cv2 = None  # type: ignore
import numpy as np
from PIL import Image, ImageOps
from sqlalchemy.orm import Session, joinedload

from backend.app.config import settings
from backend.app.models.certificate import Certificate
from backend.app.models.job import ReclamationJob
from backend.app.models.technical import ValvePhoto
from backend.app.services.llm_gateway import resolve_runtime_config, vision_json
from backend.app.services.ocr_service import extract_text_from_image_async
from backend.app.services.vision_service import analyze_valve_photo

try:
    from rapidocr_onnxruntime import RapidOCR  # type: ignore
except ImportError:
    RapidOCR = None


_RAPID_OCR_INSTANCE = None
_RAPID_OCR_ERROR: Optional[str] = None


def _get_rapid_ocr():
    """Lazy-load RapidOCR PP-OCRv4 ONNX engine once per worker process."""
    global _RAPID_OCR_INSTANCE, _RAPID_OCR_ERROR
    if _RAPID_OCR_INSTANCE is not None:
        return _RAPID_OCR_INSTANCE, None
    if RapidOCR is None:
        return None, "rapidocr_onnxruntime is not installed in backend venv"
    try:
        _RAPID_OCR_INSTANCE = RapidOCR()
        return _RAPID_OCR_INSTANCE, None
    except Exception as exc:
        _RAPID_OCR_ERROR = str(exc)
        return None, _RAPID_OCR_ERROR


SUPPORTED_VALVE_TYPES = [
    "Gate Valve",
    "Globe Valve",
    "Ball Valve",
    "Butterfly Valve",
    "Check Valve",
    "Control / Safety Valve",
    "Other / Specialized Valve",
]

KNOWN_VALVE_BRANDS = [
    "Kitamura", "Kitz", "Velan", "Cameron", "Crane", "Vogt", "Bonney Forge",
    "Flowserve", "Fisher", "Masoneilan", "Emerson", "Spirax Sarco", "Samson",
    "Neway", "L&T", "Audco", "Goodwin", "Armstrong", "Leslie", "Nibco",
    "Powell", "Walworth", "Worcester", "Jamesbury", "Vanessa", "Adams",
    "KOSO", "Metso", "Neles", "Dresser", "Consolidated", "Crosby",
    "Grove", "Orbit", "Edward", "Nordstrom", "Serck Audco", "Keystone",
]

FIELD_DEFINITIONS = [
    ("manufacturer", "Manufacturer"),
    ("brand", "Brand / Series"),
    ("model_number", "Model / Figure No."),
    ("serial_number", "Serial Number"),
    ("valve_tag_id", "Valve Tag / Ident ID"),
    ("valve_type", "Valve Type"),
    ("nominal_size", "Nominal Size (NPS / DN)"),
    ("pressure_class", "Pressure Class / Rating"),
    ("material_markings", "Body / Trim Material"),
    ("connection_type", "End Connection Type"),
    ("notification_no", "Notification / WO No."),
    ("working_pressure_temp", "Rated Press / Temp"),
    ("other_markings", "Other Stamped Markings"),
]


def _encode_bgr_data_url(bgr: np.ndarray, quality: int = 86) -> str:
    ok, buf = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return f"data:image/jpeg;base64,{base64.b64encode(buf.tobytes()).decode('utf-8')}"


def _decode_image_cv2(image_bytes: bytes) -> Tuple[np.ndarray, Tuple[int, int]]:
    """Decode raw uploaded bytes using EXIF orientation, returning capped BGR ndarray and original WxH."""
    pil_img = Image.open(io.BytesIO(image_bytes))
    try:
        pil_img = ImageOps.exif_transpose(pil_img)
    except Exception:
        pass
    pil_img = pil_img.convert("RGB")
    orig_w, orig_h = pil_img.size
    max_edge = max(orig_w, orig_h)
    if max_edge > 1440:
        scale = 1440.0 / float(max_edge)
        pil_img = pil_img.resize(
            (max(1, int(orig_w * scale)), max(1, int(orig_h * scale))),
            Image.Resampling.LANCZOS,
        )
    rgb = np.asarray(pil_img, dtype=np.uint8)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    return bgr, (orig_w, orig_h)


def assess_image_quality(bgr: np.ndarray) -> Dict[str, Any]:
    """Compute OpenCV blur/sharpness, illumination, glare, and contrast quality telemetry."""
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness_mean = float(np.mean(gray))
    contrast_std = float(np.std(gray))
    glare_pct = float(np.mean(gray >= 248) * 100.0)
    dark_pct = float(np.mean(gray <= 20) * 100.0)

    warnings: List[str] = []
    if lap_var < 35.0:
        warnings.append("Image appears blurry (low edge sharpness). Hold camera steady or refocus on nameplate.")
    if brightness_mean < 45.0 or dark_pct > 55.0:
        warnings.append("Low lighting detected. Turn on workshop torch / improve ambient lighting.")
    if glare_pct > 18.0:
        warnings.append("Strong metallic glare detected. Tilt camera slightly to avoid flash reflection.")
    if contrast_std < 20.0:
        warnings.append("Very low image contrast; engraved text may require manual verification.")

    if lap_var >= 110.0 and not warnings:
        verdict = "GOOD"
    elif lap_var >= 45.0 and len(warnings) <= 1:
        verdict = "FAIR"
    else:
        verdict = "POOR"

    return {
        "verdict": verdict,
        "sharpness_laplacian": round(lap_var, 1),
        "brightness_mean": round(brightness_mean, 1),
        "contrast_std": round(contrast_std, 1),
        "glare_pct": round(glare_pct, 1),
        "resolution": f"{bgr.shape[1]}x{bgr.shape[0]}",
        "warnings": warnings,
    }


def preprocess_and_detect_valve_cv2(bgr: np.ndarray) -> Dict[str, Any]:
    """
    Perform real OpenCV processing:
    - LAB CLAHE + bilateral filtering (enhanced full image)
    - Foreground valve body separation & largest contour detection
    - Text-region / nameplate candidate box detection via morphological gradient
    - Annotated diagnostic overlay + best nameplate ROI crop
    """
    if cv2 is None:
        raise RuntimeError("OpenCV (cv2) is not available in this server runtime.")
    h, w = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

    # 1. LAB CLAHE contrast enhancement + edge-preserving bilateral denoise
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.4, tileGridSize=(8, 8))
    l_enh = clahe.apply(l_ch)
    enhanced_bgr = cv2.cvtColor(cv2.merge((l_enh, a_ch, b_ch)), cv2.COLOR_LAB2BGR)
    enhanced_bgr = cv2.bilateralFilter(enhanced_bgr, d=5, sigmaColor=40, sigmaSpace=40)

    # 2. Foreground valve presence & boundary detection
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    v_med = float(np.median(blurred))
    lower_c = int(max(15, 0.66 * v_med))
    upper_c = int(min(255, max(60, 1.33 * v_med)))
    edges = cv2.Canny(blurred, lower_c, upper_c)
    edge_density = float(np.mean(edges > 0))

    kernel_fg = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    closed_edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel_fg, iterations=2)
    contours, _ = cv2.findContours(closed_edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    valve_bbox = None
    best_contour = None
    best_area_ratio = 0.0
    solidity = 0.0
    circularity = 0.0

    img_area = float(h * w)
    valid_contours = []
    for cnt in contours:
        area = cv2.contourArea(cnt)
        ratio = area / img_area if img_area > 0 else 0.0
        if 0.04 <= ratio <= 0.96:
            valid_contours.append((area, cnt))

    if valid_contours:
        valid_contours.sort(key=lambda x: x[0], reverse=True)
        best_area, best_contour = valid_contours[0]
        x, y, bw, bh = cv2.boundingRect(best_contour)
        valve_bbox = [int(x), int(y), int(bw), int(bh)]
        best_area_ratio = best_area / img_area
        hull = cv2.convexHull(best_contour)
        hull_area = cv2.contourArea(hull)
        solidity = float(best_area / hull_area) if hull_area > 0 else 0.0
        perim = cv2.arcLength(best_contour, True)
        circularity = float((4.0 * np.pi * best_area) / (perim * perim)) if perim > 0 else 0.0

    # Detect circular flange / handwheel / port geometry via HoughCircles
    hough_count = 0
    try:
        min_dim = max(40, min(h, w))
        circles = cv2.HoughCircles(
            blurred,
            cv2.HOUGH_GRADIENT,
            dp=1.2,
            minDist=max(24, min_dim // 6),
            param1=100,
            param2=42,
            minRadius=max(12, min_dim // 16),
            maxRadius=max(40, min_dim // 2),
        )
        if circles is not None:
            hough_count = int(len(circles[0]))
    except Exception:
        hough_count = 0

    valve_present = bool(valve_bbox is not None and edge_density >= 0.008)

    # 3. Morphological nameplate / stamped text ROI detection
    grad_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    morph_grad = cv2.morphologyEx(l_enh, cv2.MORPH_GRADIENT, grad_kernel)
    _, bw_bin = cv2.threshold(morph_grad, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    connect_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (19, 3))
    connected = cv2.morphologyEx(bw_bin, cv2.MORPH_CLOSE, connect_kernel)

    t_contours, _ = cv2.findContours(connected, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    text_boxes: List[Tuple[int, int, int, int, float]] = []
    for tc in t_contours:
        tx, ty, tw, th = cv2.boundingRect(tc)
        if tw >= max(28, int(w * 0.04)) and th >= 10 and th <= int(h * 0.45):
            ar = tw / float(th)
            if 1.1 <= ar <= 16.0:
                fill = cv2.contourArea(tc) / float(tw * th)
                if fill >= 0.25:
                    text_boxes.append((int(tx), int(ty), int(tw), int(th), float(tw * th)))

    # Keep top dense regions sorted by area
    text_boxes.sort(key=lambda b: b[4], reverse=True)
    kept_boxes = [(tx, ty, tw, th) for tx, ty, tw, th, _ in text_boxes[:12]]

    # Build primary nameplate ROI crop by clustering kept text boxes or taking central textured zone
    nameplate_crop_bgr = None
    nameplate_bbox = None
    if kept_boxes:
        top_boxes = kept_boxes[:6]
        x1 = max(0, min(b[0] for b in top_boxes) - 16)
        y1 = max(0, min(b[1] for b in top_boxes) - 16)
        x2 = min(w, max(b[0] + b[2] for b in top_boxes) + 16)
        y2 = min(h, max(b[1] + b[3] for b in top_boxes) + 16)
        if (x2 - x1) >= 48 and (y2 - y1) >= 24:
            nameplate_bbox = [int(x1), int(y1), int(x2 - x1), int(y2 - y1)]
            crop = enhanced_bgr[y1:y2, x1:x2]
            # Upscale small metal nameplate crops + sharpen for OCR legibility
            if max(crop.shape[:2]) < 700:
                crop = cv2.resize(crop, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
            gauss = cv2.GaussianBlur(crop, (0, 0), 2.0)
            nameplate_crop_bgr = cv2.addWeighted(crop, 1.45, gauss, -0.45, 0)

    # 4. Draw clean OpenCV diagnostic overlay
    overlay = bgr.copy()
    if best_contour is not None and valve_bbox is not None:
        cv2.drawContours(overlay, [best_contour], -1, (16, 185, 129), 2)
        vx, vy, vw, vh = valve_bbox
        cv2.rectangle(overlay, (vx, vy), (vx + vw, vy + vh), (16, 185, 129), 2)
        cv2.putText(
            overlay,
            f"VALVE CONTOUR ({best_area_ratio * 100:.0f}% frame)",
            (vx + 6, max(20, vy + 20)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (16, 185, 129),
            2,
        )

    for (tx, ty, tw, th) in kept_boxes[:8]:
        cv2.rectangle(overlay, (tx, ty), (tx + tw, ty + th), (0, 165, 255), 1)

    if nameplate_bbox is not None:
        nx, ny, nw, nh = nameplate_bbox
        cv2.rectangle(overlay, (nx, ny), (nx + nw, ny + nh), (14, 165, 233), 2)
        cv2.putText(
            overlay,
            "TEXT/NAMEPLATE ROI",
            (nx + 4, max(18, ny - 6)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (14, 165, 233),
            2,
        )

    # 5. Honest structural geometry heuristic (explicitly non-authoritative)
    aspect_ratio = (valve_bbox[2] / float(valve_bbox[3])) if (valve_bbox and valve_bbox[3] > 0) else 1.0
    structural_hint = "Indeterminate Geometry"
    if hough_count >= 2 and 0.7 <= aspect_ratio <= 1.35:
        structural_hint = "Circular Flange / Disc-Symmetry Pattern (e.g., Butterfly, Check, or Flange Face)"
    elif aspect_ratio < 0.85:
        structural_hint = "Tall Vertical Assembly Pattern (consistent with Rising-Stem Gate or Globe)"
    elif aspect_ratio > 1.35:
        structural_hint = "Horizontal In-Line Body Pattern (consistent with Ball, Check, or Side-Actuated Valve)"

    return {
        "valve_present": valve_present,
        "valve_bbox": valve_bbox,
        "coverage_pct": round(best_area_ratio * 100.0, 1),
        "solidity": round(solidity, 3),
        "circularity": round(circularity, 3),
        "aspect_ratio": round(aspect_ratio, 2),
        "edge_density": round(edge_density, 4),
        "hough_circles_detected": hough_count,
        "text_regions_detected": len(kept_boxes),
        "nameplate_bbox": nameplate_bbox,
        "structural_geometry_hint": structural_hint,
        "enhanced_bgr": enhanced_bgr,
        "nameplate_crop_bgr": nameplate_crop_bgr,
        "overlay_data_url": _encode_bgr_data_url(overlay),
        "enhanced_data_url": _encode_bgr_data_url(enhanced_bgr),
        "nameplate_crop_data_url": _encode_bgr_data_url(nameplate_crop_bgr) if nameplate_crop_bgr is not None else None,
    }


def _run_rapidocr_pass(engine, img_bgr: np.ndarray) -> List[Dict[str, Any]]:
    if engine is None or img_bgr is None:
        return []
    try:
        result, _ = engine(img_bgr)
        if not result:
            return []
        items = []
        for row in result:
            if not row or len(row) < 3:
                continue
            box, text, conf = row[0], str(row[1] or "").strip(), float(row[2] or 0.0)
            if text:
                items.append({"text": text, "confidence": round(conf, 3), "box": box})
        return items
    except Exception:
        return []


async def _run_multimodal_valve_vision(
    image_bytes: bytes,
    content_type: str,
    db: Optional[Session],
) -> Dict[str, Any]:
    """
    Invoke active trained Vision LLM (e.g., Groq qwen3.8-27b / Gemini Vision / OpenAI Vision)
    with strict anti-hallucination constraints.
    """
    cfg = resolve_runtime_config(db)
    if not cfg.get("is_configured"):
        return {
            "active": False,
            "error": "No Vision LLM API key configured; running local OpenCV + OCR extraction only.",
        }

    prompt = (
        "You are an industrial valve inspection and nameplate transcription engineer at FFC Fabrication Shop.\n"
        "Inspect this valve photograph carefully.\n"
        "CRITICAL ACCURACY RULES:\n"
        "- Classify valve_type ONLY into one of: Gate Valve, Globe Valve, Ball Valve, Butterfly Valve, Check Valve, Control / Safety Valve, Other / Specialized Valve, or UNCERTAIN.\n"
        "- If you cannot clearly see the distinguishing body/bonnet/stem/disc geometry, set valve_type to 'UNCERTAIN' and type_confidence <= 0.4.\n"
        "- NEVER invent, guess, or assume manufacturer, brand, model_number, serial_number, tag_id, size, pressure_class, material_markings, or connection_type unless visibly stamped/written or clearly shown.\n"
        "- Report null for any field not clearly visible in the image.\n"
        "- For observable_surface_notes, report ONLY visible external appearance (corrosion, paint, flange face scratches). NEVER claim hydrostatic tightness or internal mechanical soundness.\n"
        "Return STRICT JSON ONLY:\n"
        "{\n"
        '  "valve_present": true,\n'
        '  "valve_type": "Gate Valve|Globe Valve|Ball Valve|Butterfly Valve|Check Valve|Control / Safety Valve|Other / Specialized Valve|UNCERTAIN",\n'
        '  "type_confidence": 0.0,\n'
        '  "type_visual_evidence": "short reason based only on visible parts",\n'
        '  "manufacturer": null,\n'
        '  "brand": null,\n'
        '  "model_number": null,\n'
        '  "serial_number": null,\n'
        '  "valve_tag_id": null,\n'
        '  "nominal_size": null,\n'
        '  "pressure_class": null,\n'
        '  "material_markings": null,\n'
        '  "connection_type": null,\n'
        '  "working_pressure_temp": null,\n'
        '  "other_markings": null,\n'
        '  "raw_nameplate_text": "",\n'
        '  "observable_surface_notes": ""\n'
        "}"
    )
    try:
        res = vision_json(image_bytes=image_bytes, mime_type=content_type or "image/jpeg", prompt=prompt, db=db)
        data = res.get("data") or {}
        if not isinstance(data, dict):
            data = {}
        return {
            "active": True,
            "provider": res.get("provider"),
            "model": res.get("model"),
            "data": data,
            "error": None,
        }
    except Exception as exc:
        return {
            "active": False,
            "error": str(exc),
            "data": {},
        }


def _normalize_clean(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() in {"null", "none", "n/a", "na", "unknown", "uncertain", "-", "—"}:
        return None
    return s


def _regex_extract_valve_fields(text: str) -> Dict[str, Tuple[str, float]]:
    """Deterministic industrial regex extraction over combined OCR lines. Returns {field: (value, confidence)}."""
    found: Dict[str, Tuple[str, float]] = {}
    if not text or not text.strip():
        return found

    clean = re.sub(r"[\r\t]+", " ", text)
    up = clean.upper()

    # 1. Manufacturer / Brand
    for b in KNOWN_VALVE_BRANDS:
        if re.search(rf"\b{re.escape(b.upper())}\b", up):
            found["manufacturer"] = (b, 0.90)
            break
    if "manufacturer" not in found:
        m_mfg = re.search(r"\b(?:MFG|MFR|MAKE|MANUFACTURER)\b\s*[:.\-#]?\s*([A-Z0-9&\-\s]{2,28})", up)
        if m_mfg:
            cand = m_mfg.group(1).strip(" .:-")
            if len(cand) >= 2:
                found["manufacturer"] = (cand.title(), 0.78)

    # 2. Model / Figure number
    m_mod = re.search(r"\b(?:MODEL|MOD|FIG\.?|FIGURE|CAT\.?|SERIES)\b\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9\-/\.]{1,22})", up)
    if m_mod:
        found["model_number"] = (m_mod.group(1).strip(), 0.85)

    # 3. Serial number
    m_ser = re.search(r"\b(?:S/N|SN|SER\.?\s*NO\.?|SERIAL\s*(?:NO\.?|NUMBER)?)\b\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9\-/]{2,24})", up)
    if m_ser:
        found["serial_number"] = (m_ser.group(1).strip(), 0.88)

    # 4. Valve Tag / Ident ID
    m_tag = re.search(r"\b(?:TAG\s*(?:NO\.?)?|ITEM\s*NO\.?|IDENT(?:IFICATION)?\s*(?:NO\.?)?)\b\s*[:.\-#]?\s*([A-Z0-9][A-Z0-9\-/]{2,22})", up)
    if m_tag:
        found["valve_tag_id"] = (m_tag.group(1).strip(), 0.88)
    else:
        isa_tags = re.findall(r"\b([A-Z]{2,4}-\d{3,5}[A-Z]?)\b", up)
        valid_tags = [t for t in isa_tags if not t.startswith(("QF-", "DN-", "PN-", "ASME", "ASTM", "API-"))]
        if valid_tags:
            found["valve_tag_id"] = (valid_tags[0], 0.82)

    # 5. Notification number / WO
    m_notif = re.search(r"\b(?:NOTIF(?:ICATION)?|WO|WORK\s*ORDER)\b\s*(?:NO\.?|#)?\s*[:.\-]?\s*([A-Z0-9\-]{5,18})", up)
    if m_notif:
        found["notification_no"] = (m_notif.group(1).strip(), 0.85)

    # 6. Valve Type keyword on nameplate/body
    type_map = [
        (r"\bGATE\s*VALVE\b|\bWEDGE\s*GATE\b|\bGATE\b", "Gate Valve"),
        (r"\bGLOBE\s*VALVE\b|\bGLOBE\b", "Globe Valve"),
        (r"\bBALL\s*VALVE\b|\bTRUNNION\s*BALL\b|\bFLOATING\s*BALL\b", "Ball Valve"),
        (r"\bBUTTERFLY\b", "Butterfly Valve"),
        (r"\bCHECK\s*VALVE\b|\bSWING\s*CHECK\b|\bNRV\b|\bNON[-\s]?RETURN\b", "Check Valve"),
        (r"\bSAFETY\b|\bRELIEF\b|\bPSV\b|\bCONTROL\s*VALVE\b", "Control / Safety Valve"),
    ]
    for pat, label in type_map:
        if re.search(pat, up):
            found["valve_type"] = (label, 0.86)
            break

    # 7. Nominal Size
    m_in = re.search(r'\b(?:SIZE|NPS)?\s*[:.\-]?\s*(\d+(?:\.\d+|/\d+)?)\s*(?:"|INCH|INCHES|IN\b)', up)
    m_dn = re.search(r"\b(DN\s*\d{2,4})\b", up)
    if m_in:
        found["nominal_size"] = (f'{m_in.group(1)}"', 0.88)
    elif m_dn:
        found["nominal_size"] = (re.sub(r"\s+", " ", m_dn.group(1)), 0.86)

    # 8. Pressure Class / Rating
    m_cls = re.search(r"\b(?:CLASS|CL|RATING|ANSI)?\s*[:.\-]?\s*(150|300|600|800|900|1500|2500)\s*(?:#|LB|LBS|CLASS)?\b", up)
    m_pn = re.search(r"\b(PN\s*(?:10|16|25|40|63|100|160|250|400))\b", up)
    if m_cls and any(tok in up[max(0, m_cls.start() - 10):min(len(up), m_cls.end() + 8)] for tok in ["CLASS", "CL", "#", "LB", "ANSI", "RATING", "X"]):
        found["pressure_class"] = (f"{m_cls.group(1)}#", 0.87)
    elif m_pn:
        found["pressure_class"] = (re.sub(r"\s+", "", m_pn.group(1)), 0.85)

    # 9. Body / Trim Material Markings
    mat_hits = []
    for pat, label in [
        (r"\b(?:ASTM\s*)?A216\s*WCB\b|\bWCB\b", "ASTM A216 WCB"),
        (r"\bWC6\b", "ASTM A217 WC6"),
        (r"\bWC9\b", "ASTM A217 WC9"),
        (r"\bLCB\b", "ASTM A352 LCB"),
        (r"\bCF8M\b|\bSS\s*316\b|\bAISI\s*316\b", "SS316 / CF8M"),
        (r"\bCF8\b|\bSS\s*304\b", "SS304 / CF8"),
        (r"\bCF3M\b|\b316L\b", "SS316L / CF3M"),
        (r"\bA105\b", "ASTM A105"),
        (r"\bSTELLITE\b", "Stellite Hardfacing"),
        (r"\bMONEL\b", "Monel Alloy"),
        (r"\bINCONEL\b", "Inconel Alloy"),
    ]:
        if re.search(pat, up):
            mat_hits.append(label)
    if mat_hits:
        found["material_markings"] = (", ".join(dict.fromkeys(mat_hits)), 0.86)

    # 10. End Connection Type
    for pat, label in [
        (r"\bRTJ\b", "Ring Type Joint (RTJ) Flanged"),
        (r"\bRF\b|\bFLANGED\b|\bFLANGE\b|\bFF\b", "Flanged (RF/FF)"),
        (r"\bBUTT\s*WELD\b|\bBW\b", "Butt Weld (BW)"),
        (r"\bSOCKET\s*WELD\b|\bSW\b", "Socket Weld (SW)"),
        (r"\bNPT\b|\bTHREADED\b|\bSCRD\b", "Threaded (NPT)"),
        (r"\bWAFER\b", "Wafer"),
        (r"\bLUG\b", "Lug"),
    ]:
        if re.search(pat, up):
            found["connection_type"] = (label, 0.83)
            break

    return found


def build_extracted_fields_matrix(
    ocr_regex: Dict[str, Tuple[str, float]],
    ocr_engine_label: str,
    vision_res: Dict[str, Any],
    cv_geo: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Build strict provenance records for every required valve identification field."""
    vdata = vision_res.get("data") if vision_res.get("active") else {}
    vmodel = vision_res.get("model") or "Vision LLM"
    records: List[Dict[str, Any]] = []

    for field_key, label in FIELD_DEFINITIONS:
        ocr_hit = ocr_regex.get(field_key)
        vis_val = _normalize_clean(vdata.get(field_key)) if isinstance(vdata, dict) else None

        val = None
        source = "None"
        conf = 0.0
        status = "MISSING"
        note = "Not detected cleanly in scan — manual entry or DB match required."

        if ocr_hit and ocr_hit[0]:
            val, conf = ocr_hit
            source = ocr_engine_label
            status = "VERIFIED_OCR" if conf >= 0.80 else "REQUIRES_VERIFICATION"
            note = "Extracted from OCR text on nameplate / valve body."
            # Cross-confirm with Vision LLM if available
            if vis_val and vis_val.lower() in val.lower():
                conf = min(0.97, round((conf + 0.92) / 2.0, 2))
                source = f"{ocr_engine_label} + {vmodel}"
        elif vis_val:
            val = vis_val
            if field_key == "valve_type":
                tconf = float(vdata.get("type_confidence") or 0.65)
                conf = round(max(0.1, min(0.95, tconf)), 2)
                note = vdata.get("type_visual_evidence") or "Identified visually by Multimodal Vision model."
            else:
                conf = 0.72
                note = f"Visually read from nameplate/body by {vmodel}; verify before official issuance."
            source = f"Vision AI ({vmodel})"
            status = "VERIFIED_VISION" if conf >= 0.78 else "REQUIRES_VERIFICATION"
        elif field_key == "valve_type":
            # Never claim contour heuristics confidently classify valve types
            val = None
            conf = 0.35
            source = "OpenCV Contour Geometry (Non-authoritative)"
            status = "REQUIRES_VERIFICATION"
            note = (
                f"Structural hint: {cv_geo.get('structural_geometry_hint')}. "
                "OpenCV geometry alone cannot confirm valve category; select type or enable Vision AI."
            )

        records.append({
            "field": field_key,
            "label": label,
            "value": val,
            "source": source,
            "confidence": round(float(conf), 2),
            "verification_status": status,
            "evidence_note": note,
        })
    return records


def _norm_token(val: Optional[str]) -> str:
    return re.sub(r"[^A-Z0-9]", "", (val or "").upper())


def match_valve_database_records(
    db: Session,
    fields_list: List[Dict[str, Any]],
    raw_ocr_text: str = "",
) -> Dict[str, Any]:
    """Search existing ReclamationJob records without overwriting verified DB information."""
    fmap = {item["field"]: item.get("value") for item in fields_list}
    s_serial = _norm_token(fmap.get("serial_number"))
    s_tag = _norm_token(fmap.get("valve_tag_id"))
    s_notif = _norm_token(fmap.get("notification_no"))
    s_model = _norm_token(fmap.get("model_number"))
    s_mfg = (fmap.get("manufacturer") or "").strip().lower()
    s_vtype = (fmap.get("valve_type") or "").strip().lower().replace(" valve", "")
    s_size = _norm_token(fmap.get("nominal_size"))
    s_class = _norm_token(fmap.get("pressure_class"))
    ocr_up = (raw_ocr_text or "").upper()

    jobs = (
        db.query(ReclamationJob)
        .options(
            joinedload(ReclamationJob.plant),
            joinedload(ReclamationJob.department),
            joinedload(ReclamationJob.external_customer),
            joinedload(ReclamationJob.work_entries),
            joinedload(ReclamationJob.inspections),
            joinedload(ReclamationJob.materials),
            joinedload(ReclamationJob.tests),
            joinedload(ReclamationJob.certificates),
            joinedload(ReclamationJob.photos),
        )
        .filter(ReclamationJob.is_archived == False)
        .order_by(ReclamationJob.id.desc())
        .all()
    )

    candidates: List[Dict[str, Any]] = []
    for job in jobs:
        score = 0
        reasons: List[str] = []

        j_track = _norm_token(job.tracking_id)
        j_serial = _norm_token(job.valve_serial_no)
        j_tag = _norm_token(job.valve_tag_no)
        j_notif = _norm_token(job.notification_no)
        j_wo = _norm_token(job.work_order_ref)
        j_model = _norm_token(job.model)
        j_mfg = (job.manufacturer or "").strip().lower()
        j_vtype = (job.valve_type or "").strip().lower().replace(" valve", "")
        j_size = _norm_token(job.size)
        j_class = _norm_token(job.pressure_rating)

        if job.tracking_id and job.tracking_id.upper() in ocr_up:
            score += 75
            reasons.append(f"Tracking ID {job.tracking_id} detected in scan")
        if s_serial and j_serial:
            if s_serial == j_serial:
                score += 65
                reasons.append(f"Exact Serial No match ({job.valve_serial_no})")
            elif s_serial in j_serial or j_serial in s_serial:
                score += 40
                reasons.append(f"Partial Serial No match ({job.valve_serial_no})")
        if s_tag and j_tag:
            if s_tag == j_tag:
                score += 60
                reasons.append(f"Exact Tag No match ({job.valve_tag_no})")
            elif s_tag in j_tag or j_tag in s_tag:
                score += 35
                reasons.append(f"Partial Tag match ({job.valve_tag_no})")
        elif s_tag and j_serial and s_tag == j_serial:
            score += 45
            reasons.append(f"Scanned ID matches DB Serial ({job.valve_serial_no})")
        if s_notif and j_notif and s_notif == j_notif:
            score += 55
            reasons.append(f"Notification No match ({job.notification_no})")
        if s_notif and j_wo and s_notif == j_wo:
            score += 45
            reasons.append(f"Work Order Ref match ({job.work_order_ref})")
        if s_model and j_model and (s_model == j_model or s_model in j_model):
            score += 30
            reasons.append(f"Model match ({job.model})")
        if s_mfg and j_mfg and (s_mfg in j_mfg or j_mfg in s_mfg):
            score += 20
            reasons.append(f"Manufacturer match ({job.manufacturer})")
        if s_vtype and j_vtype and s_vtype in j_vtype:
            score += 12
            reasons.append(f"Valve Type match ({job.valve_type})")
        if s_size and j_size and s_size == j_size:
            score += 10
            reasons.append(f"Size match ({job.size})")
        if s_class and j_class and s_class == j_class:
            score += 10
            reasons.append(f"Class match ({job.pressure_rating})")

        if score < 22:
            continue

        # Identify explicit discrepancies between verified DB data and scanned extraction
        discrepancies: List[str] = []
        if s_serial and j_serial and s_serial != j_serial:
            discrepancies.append(f"Serial mismatch: Scan='{fmap.get('serial_number')}' vs DB='{job.valve_serial_no}' (DB preserved)")
        if s_size and j_size and s_size != j_size:
            discrepancies.append(f"Size difference: Scan='{fmap.get('nominal_size')}' vs DB='{job.size}' (DB preserved)")
        if s_class and j_class and s_class != j_class:
            discrepancies.append(f"Pressure class difference: Scan='{fmap.get('pressure_class')}' vs DB='{job.pressure_rating}' (DB preserved)")

        area_str = (
            f"{job.plant.name} — {job.department.name}"
            if job.plant and job.department
            else (
                f"{job.external_customer.customer_name} ({job.external_customer.plant_facility_name or 'External'})"
                if job.external_customer
                else job.source
            )
        )
        latest_cert = (
            sorted(job.certificates, key=lambda c: (c.revision_number or 0, c.id), reverse=True)[0]
            if job.certificates
            else None
        )

        candidates.append({
            "job_id": job.id,
            "tracking_id": job.tracking_id,
            "valve_description": job.valve_description,
            "valve_serial_no": job.valve_serial_no,
            "valve_tag_no": job.valve_tag_no,
            "notification_no": job.notification_no,
            "work_order_ref": job.work_order_ref,
            "manufacturer": job.manufacturer,
            "model": job.model,
            "valve_type": job.valve_type,
            "size": job.size,
            "pressure_rating": job.pressure_rating,
            "valve_material": job.valve_material,
            "source": job.source,
            "area": area_str,
            "status": job.status,
            "priority": job.priority,
            "match_score": min(100, score),
            "match_reasons": reasons,
            "discrepancies": discrepancies,
            "work_entries_count": len(job.work_entries or []),
            "inspections_count": len(job.inspections or []),
            "tests_count": len(job.tests or []),
            "photos_count": len(job.photos or []),
            "existing_certificate_id": latest_cert.id if latest_cert else None,
            "existing_certificate_number": latest_cert.certificate_number if latest_cert else None,
            "existing_certificate_status": latest_cert.status if latest_cert else None,
        })

    candidates.sort(key=lambda c: c["match_score"], reverse=True)
    top_candidates = candidates[:8]

    if not top_candidates:
        match_status = "NO_MATCH"
        selected_job_id = None
    elif len(top_candidates) == 1 and top_candidates[0]["match_score"] >= 50:
        match_status = "EXACT_SINGLE_MATCH"
        selected_job_id = top_candidates[0]["job_id"]
    elif top_candidates[0]["match_score"] >= 60 and (
        len(top_candidates) == 1 or (top_candidates[0]["match_score"] - top_candidates[1]["match_score"]) >= 25
    ):
        match_status = "CONFIDENT_MATCH"
        selected_job_id = top_candidates[0]["job_id"]
    else:
        match_status = "MULTIPLE_CANDIDATES"
        selected_job_id = None

    return {
        "match_status": match_status,
        "selected_job_id": selected_job_id,
        "matches": top_candidates,
    }


def map_to_existing_certificate_template(
    db: Session,
    extracted_fields: List[Dict[str, Any]],
    selected_job_id: Optional[int] = None,
    verified_overrides: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Map verified database records and credible OCR/Vision fields onto the exact existing
    FFC Form QF-003-05-307 (ANNEXURE-III) Certificate schema without fabricating missing data.
    """
    overrides = verified_overrides or {}
    fmap = {item["field"]: item for item in extracted_fields}

    job: Optional[ReclamationJob] = None
    if selected_job_id:
        job = (
            db.query(ReclamationJob)
            .options(
                joinedload(ReclamationJob.plant),
                joinedload(ReclamationJob.department),
                joinedload(ReclamationJob.external_customer),
                joinedload(ReclamationJob.work_entries),
                joinedload(ReclamationJob.inspections),
                joinedload(ReclamationJob.materials),
                joinedload(ReclamationJob.tests),
                joinedload(ReclamationJob.certificates),
            )
            .filter(ReclamationJob.id == selected_job_id)
            .first()
        )

    cert_fields: Dict[str, Any] = {
        "identification_no": "",
        "certificate_date": str(date.today()),
        "area": "",
        "notification_no": "",
        "valve_description": "",
        "body_seat_stellited": False,
        "body_seat_machined": False,
        "body_seat_lapped": False,
        "gate_disc_plug_stellited": False,
        "gate_disc_plug_machined": False,
        "gate_disc_plug_lapped": False,
        "back_seat_bushing_stellited": False,
        "back_seat_bushing_machined": False,
        "back_seat_bushing_lapped": False,
        "back_seat_stem_stellited": False,
        "back_seat_stem_machined": False,
        "back_seat_stem_lapped": False,
        "stem_built_up": False,
        "stem_machined": False,
        "stem_polish": False,
        "gland_packing_warehouse_code": "",
        "gland_packing_specification": "",
        "gland_packing_comp_rpr": False,
        "gland_packing_partl_rpr": False,
        "bonnet_gasket_warehouse_code": "",
        "bonnet_gasket_specification": "",
        "bonnet_gasket_new": False,
        "bonnet_gasket_old": False,
        "bonnet_gasket_shop_fab": False,
        "seat_test_us_hyd": False,
        "seat_test_us_pneumatic": False,
        "seat_test_us_pressure": "",
        "seat_test_us_result": "",
        "seat_test_ds_hyd": False,
        "seat_test_ds_pneumatic": False,
        "seat_test_ds_pressure": "",
        "seat_test_ds_result": "",
        "body_test_hyd": False,
        "body_test_pneumatic": False,
        "body_test_pressure": "",
        "body_test_result": "",
        "ends_distance": False,
        "ends_built_up": False,
        "ends_machined": False,
        "reclaimed_by_name": "",
        "reclaimed_by_pno": "",
        "checked_by_name": "",
        "checked_by_pno": "",
        "witness_comments": "",
        "special_note": "",
    }
    field_audit: List[Dict[str, Any]] = []
    asme_safety_block: Optional[str] = None
    existing_certificate_info: Optional[Dict[str, Any]] = None

    def pick_scan_val(key: str) -> Tuple[Optional[str], str, float]:
        item = fmap.get(key) or {}
        if key in overrides and _normalize_clean(overrides[key]):
            return _normalize_clean(overrides[key]), "User Verified", 1.0
        val = _normalize_clean(item.get("value"))
        if val and item.get("verification_status") in ("VERIFIED_OCR", "VERIFIED_VISION", "VERIFIED_DB"):
            return val, item.get("source") or "Scan", float(item.get("confidence") or 0.8)
        return None, "None", 0.0

    # Priority 1: Populate from Verified Database Job when matched/selected
    if job:
        area_str = (
            f"{job.plant.name} — {job.department.name}"
            if job.plant and job.department
            else (
                f"{job.external_customer.customer_name} ({job.external_customer.plant_facility_name or 'External'})"
                if job.external_customer
                else job.source
            )
        )
        ident_val = job.valve_tag_no or job.valve_serial_no or job.tracking_id
        desc_parts = [job.valve_description]
        spec_tail = " ".join(x for x in [job.size, job.pressure_rating] if x)
        if spec_tail and spec_tail not in job.valve_description:
            desc_parts.append(f"({spec_tail})")
        cert_fields["identification_no"] = ident_val
        cert_fields["area"] = area_str
        cert_fields["notification_no"] = job.notification_no or ""
        cert_fields["valve_description"] = " ".join(desc_parts).strip()

        if job.assigned_technician:
            cert_fields["reclaimed_by_name"] = job.assigned_technician.full_name or ""
            cert_fields["reclaimed_by_pno"] = job.assigned_technician.p_number or ""

        # If job already has a prior certificate, read non-empty technical statuses cleanly
        if job.certificates:
            latest_cert = sorted(job.certificates, key=lambda c: (c.revision_number or 0, c.id), reverse=True)[0]
            existing_certificate_info = {
                "id": latest_cert.id,
                "certificate_number": latest_cert.certificate_number,
                "status": latest_cert.status,
                "revision_number": latest_cert.revision_number,
            }
            for k in list(cert_fields.keys()):
                if k in ("certificate_date",):
                    continue
                db_cval = getattr(latest_cert, k, None)
                if isinstance(db_cval, bool) and db_cval:
                    cert_fields[k] = True
                elif isinstance(db_cval, str) and db_cval.strip() and not cert_fields[k]:
                    cert_fields[k] = db_cval

        # Map actual WorkEntries into sections 01-05 & 09 ONLY from real DB work entries
        work_blob = " ".join(f"{w.operation_type} {w.operation_categories or ''} {w.details}" for w in (job.work_entries or [])).lower()
        if "body seat" in work_blob:
            if "stellit" in work_blob:
                cert_fields["body_seat_stellited"] = True
            if "machin" in work_blob:
                cert_fields["body_seat_machined"] = True
            if "lap" in work_blob:
                cert_fields["body_seat_lapped"] = True
        if any(k in work_blob for k in ["gate", "disc", "plug"]):
            if "stellit" in work_blob:
                cert_fields["gate_disc_plug_stellited"] = True
            if "machin" in work_blob:
                cert_fields["gate_disc_plug_machined"] = True
            if "lap" in work_blob:
                cert_fields["gate_disc_plug_lapped"] = True
        if "stem" in work_blob:
            if "built" in work_blob:
                cert_fields["stem_built_up"] = True
            if "machin" in work_blob:
                cert_fields["stem_machined"] = True
            if "polish" in work_blob:
                cert_fields["stem_polish"] = True

        # Map actual MaterialPart records into sections 06 & 07
        for mat in job.materials or []:
            pname = (mat.part_name or "").lower()
            if "packing" in pname:
                if mat.warehouse_code and not cert_fields["gland_packing_warehouse_code"]:
                    cert_fields["gland_packing_warehouse_code"] = mat.warehouse_code
                if mat.description and not cert_fields["gland_packing_specification"]:
                    cert_fields["gland_packing_specification"] = mat.description
            elif "gasket" in pname:
                if mat.warehouse_code and not cert_fields["bonnet_gasket_warehouse_code"]:
                    cert_fields["bonnet_gasket_warehouse_code"] = mat.warehouse_code
                if mat.description and not cert_fields["bonnet_gasket_specification"]:
                    cert_fields["bonnet_gasket_specification"] = mat.description
                if mat.status == "REPLACED":
                    cert_fields["bonnet_gasket_new"] = True
                elif mat.status == "SHOP_FABRICATED":
                    cert_fields["bonnet_gasket_shop_fab"] = True

        # Map actual PressureTest records into section 08 (and mirror QA lock!)
        failed = []
        for t in job.tests or []:
            cat = (t.test_category or "").upper()
            p_str = f"{t.test_pressure} {t.pressure_unit}"
            if cat == "SEAT_TEST_US":
                cert_fields["seat_test_us_hyd"] = (t.test_method == "HYDRAULIC")
                cert_fields["seat_test_us_pneumatic"] = (t.test_method == "PNEUMATIC")
                cert_fields["seat_test_us_pressure"] = p_str
                cert_fields["seat_test_us_result"] = t.actual_result
            elif cat == "SEAT_TEST_DS":
                cert_fields["seat_test_ds_hyd"] = (t.test_method == "HYDRAULIC")
                cert_fields["seat_test_ds_pneumatic"] = (t.test_method == "PNEUMATIC")
                cert_fields["seat_test_ds_pressure"] = p_str
                cert_fields["seat_test_ds_result"] = t.actual_result
            elif cat == "BODY_TEST":
                cert_fields["body_test_hyd"] = (t.test_method == "HYDRAULIC")
                cert_fields["body_test_pneumatic"] = (t.test_method == "PNEUMATIC")
                cert_fields["body_test_pressure"] = p_str
                cert_fields["body_test_result"] = t.actual_result
            if (t.actual_result or "").upper() == "FAIL" or (t.compliance_status or "").upper() == "NON_COMPLIANT_FAIL":
                failed.append(f"{t.test_category} ({p_str})")
            if t.inspector_name and not cert_fields["checked_by_name"]:
                cert_fields["checked_by_name"] = t.inspector_name
        if failed:
            asme_safety_block = f"QA Safety Lock: Hydro/pneumatic test FAILED ({', '.join(failed)}). Certificate cannot be officially issued until re-test passes."

        if job.inspections and not cert_fields["witness_comments"]:
            latest_insp = job.inspections[-1]
            if latest_insp.findings:
                cert_fields["witness_comments"] = latest_insp.findings[:200]
    else:
        # Unmatched valve: map ONLY verified/credible scan identity fields; NEVER fabricate work or test results!
        s_tag, _, _ = pick_scan_val("valve_tag_id")
        s_ser, _, _ = pick_scan_val("serial_number")
        s_not, _, _ = pick_scan_val("notification_no")
        s_type, _, _ = pick_scan_val("valve_type")
        s_size, _, _ = pick_scan_val("nominal_size")
        s_cls, _, _ = pick_scan_val("pressure_class")
        s_mat, _, _ = pick_scan_val("material_markings")
        s_mfg, _, _ = pick_scan_val("manufacturer")

        cert_fields["identification_no"] = s_tag or s_ser or ""
        cert_fields["notification_no"] = s_not or ""
        desc_tokens = [x for x in [s_size, s_cls, s_type, s_mat, f"Mfg: {s_mfg}" if s_mfg else None] if x]
        cert_fields["valve_description"] = " ".join(desc_tokens).strip()

    # Apply explicit user verified overrides last
    for k, v in overrides.items():
        if k in cert_fields and v is not None:
            cert_fields[k] = v

    # Compute missing required & verification checklist
    required_checks = [
        ("identification_no", "Identification No. / Valve Tag", "Header"),
        ("area", "Area (Plant & Department)", "Header"),
        ("valve_description", "Valve Description", "Header"),
        ("certificate_date", "Certificate Date", "Header"),
    ]
    missing_required: List[str] = []
    missing_operational: List[str] = []

    for key, label, sec in required_checks:
        val = str(cert_fields.get(key) or "").strip()
        src = "User Verified" if overrides.get(key) else ("Database (Verified)" if job and val else ("Scan Extraction" if val else "Missing"))
        st = "POPULATED" if val else "MISSING"
        if not val:
            missing_required.append(label)
        field_audit.append({"field": key, "label": label, "section": sec, "value": val or None, "source": src, "status": st, "required": True})

    # Verify whether at least one pressure test is logged (required before issuing formal QF-003)
    has_any_test = any(bool(str(cert_fields.get(k) or "").strip()) for k in ("seat_test_us_result", "seat_test_ds_result", "body_test_result"))
    if not has_any_test:
        missing_operational.append("Section 08: Pressure Testing results (requires actual hydro/pneumatic test)")
    if not str(cert_fields.get("reclaimed_by_name") or "").strip():
        missing_operational.append("Reclaimed By technician name & P.No.")
    if not str(cert_fields.get("checked_by_name") or "").strip():
        missing_operational.append("Checked By inspector name & P.No.")

    has_reclamation_op = any(
        bool(cert_fields.get(k))
        for k in (
            "body_seat_stellited", "body_seat_machined", "body_seat_lapped",
            "gate_disc_plug_stellited", "gate_disc_plug_machined", "gate_disc_plug_lapped",
            "back_seat_bushing_stellited", "back_seat_bushing_machined", "back_seat_bushing_lapped",
            "back_seat_stem_stellited", "back_seat_stem_machined", "back_seat_stem_lapped",
            "stem_built_up", "stem_machined", "stem_polish",
            "gland_packing_comp_rpr", "gland_packing_partl_rpr",
            "bonnet_gasket_new", "bonnet_gasket_old", "bonnet_gasket_shop_fab",
            "ends_distance", "ends_built_up", "ends_machined",
        )
    )
    if not has_reclamation_op:
        missing_operational.append("Sections 01–09: Reclamation Operations / Material checkboxes (verify shop work executed)")

    return {
        "certificate_fields": cert_fields,
        "field_audit": field_audit,
        "missing_required_fields": missing_required,
        "missing_operational_fields": missing_operational,
        "ready_for_draft": len(missing_required) == 0 and job is not None,
        "ready_for_issue": len(missing_required) == 0 and has_any_test and asme_safety_block is None and job is not None,
        "asme_safety_block": asme_safety_block,
        "existing_certificate": existing_certificate_info,
    }


def _save_scan_artifact(scan_id: str, payload: Dict[str, Any], image_bytes: Optional[bytes] = None) -> str:
    os.makedirs(settings.SCANS_DIR, exist_ok=True)
    img_dir = os.path.join(settings.SCANS_DIR, "images")
    os.makedirs(img_dir, exist_ok=True)
    if image_bytes:
        img_path = os.path.join(img_dir, f"{scan_id}_raw.jpg")
        with open(img_path, "wb") as f:
            f.write(image_bytes)
        payload["raw_image_path"] = img_path
    json_path = os.path.join(settings.SCANS_DIR, f"{scan_id}.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, default=str)
    return json_path


def load_scan_artifact(scan_id: str) -> Optional[Dict[str, Any]]:
    safe_id = re.sub(r"[^a-zA-Z0-9_\-]", "", scan_id or "")
    if not safe_id:
        return None
    json_path = os.path.join(settings.SCANS_DIR, f"{safe_id}.json")
    if not os.path.exists(json_path):
        return None
    with open(json_path, "r", encoding="utf-8") as f:
        return json.load(f)


def list_recent_scans(limit: int = 20) -> List[Dict[str, Any]]:
    os.makedirs(settings.SCANS_DIR, exist_ok=True)
    files = [
        os.path.join(settings.SCANS_DIR, fn)
        for fn in os.listdir(settings.SCANS_DIR)
        if fn.endswith(".json")
    ]
    files.sort(key=os.path.getmtime, reverse=True)
    items = []
    for p in files[:limit]:
        try:
            with open(p, "r", encoding="utf-8") as f:
                data = json.load(f)
            items.append({
                "scan_id": data.get("scan_id"),
                "scanned_at": data.get("scanned_at"),
                "scanned_by": data.get("scanned_by"),
                "classification": data.get("classification", {}),
                "match_status": data.get("database_matching", {}).get("match_status"),
                "selected_job_id": data.get("database_matching", {}).get("selected_job_id"),
                "linked_certificate_id": data.get("linked_certificate_id"),
                "image_quality": data.get("image_quality", {}),
            })
        except Exception:
            continue
    return items


async def run_live_valve_scan(
    image_bytes: bytes,
    content_type: str,
    user_name: str,
    user_id: int,
    db: Session,
) -> Dict[str, Any]:
    """Full pipeline: OpenCV Quality & Boundary/ROI -> Multi-pass OCR + Vision -> DB Match -> QF-003 Mapping."""
    t_start = time.perf_counter()
    scan_id = f"SCAN-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6].upper()}"

    bgr, (orig_w, orig_h) = _decode_image_cv2(image_bytes)
    quality = assess_image_quality(bgr)
    cv_geo = preprocess_and_detect_valve_cv2(bgr)

    # Multi-pass OCR: RapidOCR ONNX (if installed) + Windows WinOCR + Vision LLM
    rapid_engine, rapid_err = _get_rapid_ocr()
    rapid_lines: List[Dict[str, Any]] = []
    if rapid_engine is not None:
        rapid_lines.extend(_run_rapidocr_pass(rapid_engine, bgr))
        if len(rapid_lines) < 3:
            rapid_lines.extend(_run_rapidocr_pass(rapid_engine, cv_geo["enhanced_bgr"]))
        if cv_geo["nameplate_crop_bgr"] is not None:
            rapid_lines.extend(_run_rapidocr_pass(rapid_engine, cv_geo["nameplate_crop_bgr"]))

    # Deduplicate OCR text lines cleanly while retaining highest confidence
    seen_lines: Dict[str, float] = {}
    for item in rapid_lines:
        txt = item["text"]
        seen_lines[txt] = max(seen_lines.get(txt, 0.0), float(item["confidence"]))

    win_text = ""
    try:
        win_text = await extract_text_from_image_async(image_bytes)
    except Exception:
        win_text = ""

    vision_res = await _run_multimodal_valve_vision(image_bytes, content_type, db)
    vis_raw = _normalize_clean((vision_res.get("data") or {}).get("raw_nameplate_text")) or ""

    combined_ocr_text = "\n".join(
        p for p in ["\n".join(seen_lines.keys()), win_text.strip(), vis_raw] if p
    ).strip()

    ocr_engine_used = (
        "RapidOCR (PP-OCR ONNX)"
        if seen_lines
        else ("Windows OCR" if win_text.strip() else "Vision LLM" if vis_raw else "OpenCV ROI Only")
    )

    ocr_regex = _regex_extract_valve_fields(combined_ocr_text)
    extracted_fields = build_extracted_fields_matrix(ocr_regex, ocr_engine_used, vision_res, cv_geo)

    # Classification object summarizing exact source & honesty state
    vtype_rec = next((r for r in extracted_fields if r["field"] == "valve_type"), None)
    vdata = vision_res.get("data") or {}
    classification = {
        "predicted_type": (vtype_rec or {}).get("value") or "UNCERTAIN — REQUIRES VERIFICATION",
        "confidence": (vtype_rec or {}).get("confidence", 0.0),
        "source": (vtype_rec or {}).get("source", "None"),
        "verification_status": (vtype_rec or {}).get("verification_status", "REQUIRES_VERIFICATION"),
        "structural_geometry_hint": cv_geo["structural_geometry_hint"],
        "visual_evidence": vdata.get("type_visual_evidence") or (vtype_rec or {}).get("evidence_note"),
        "surface_notes": vdata.get("observable_surface_notes"),
        "supported_categories": SUPPORTED_VALVE_TYPES,
    }

    db_matching = match_valve_database_records(db, extracted_fields, combined_ocr_text)
    selected_job_id = db_matching.get("selected_job_id")
    cert_mapping = map_to_existing_certificate_template(db, extracted_fields, selected_job_id=selected_job_id)

    warnings: List[str] = list(quality.get("warnings") or [])
    if not cv_geo["valve_present"]:
        warnings.append("OpenCV could not isolate a clear valve body contour — confirm framing or capture closer.")
    if vision_res.get("error"):
        warnings.append(f"Vision classification fallback active ({vision_res['error']})")
    if rapid_err and not win_text.strip():
        warnings.append(f"Local OCR notice: {rapid_err}")

    elapsed_ms = int((time.perf_counter() - t_start) * 1000)
    response_payload: Dict[str, Any] = {
        "scan_id": scan_id,
        "scanned_at": datetime.utcnow().isoformat(),
        "scanned_by": user_name,
        "scanned_by_id": user_id,
        "processing_ms": elapsed_ms,
        "original_resolution": f"{orig_w}x{orig_h}",
        "image_quality": quality,
        "opencv_detection": {
            "valve_present": cv_geo["valve_present"],
            "valve_bbox": cv_geo["valve_bbox"],
            "coverage_pct": cv_geo["coverage_pct"],
            "solidity": cv_geo["solidity"],
            "circularity": cv_geo["circularity"],
            "aspect_ratio": cv_geo["aspect_ratio"],
            "hough_circles_detected": cv_geo["hough_circles_detected"],
            "text_regions_detected": cv_geo["text_regions_detected"],
            "nameplate_bbox": cv_geo["nameplate_bbox"],
            "structural_geometry_hint": cv_geo["structural_geometry_hint"],
        },
        "classification": classification,
        "ocr_telemetry": {
            "primary_ocr_engine": ocr_engine_used,
            "rapidocr_lines": len(seen_lines),
            "winocr_chars": len(win_text.strip()),
            "vision_active": bool(vision_res.get("active")),
            "vision_model": vision_res.get("model"),
            "vision_error": vision_res.get("error"),
        },
        "raw_ocr_text": combined_ocr_text,
        "extracted_fields": extracted_fields,
        "evidence_images": {
            "overlay_data_url": cv_geo["overlay_data_url"],
            "enhanced_data_url": cv_geo["enhanced_data_url"],
            "nameplate_crop_data_url": cv_geo["nameplate_crop_data_url"],
        },
        "database_matching": db_matching,
        "certificate_mapping": cert_mapping,
        "warnings": warnings,
        "linked_certificate_id": cert_mapping.get("existing_certificate", {}).get("id") if cert_mapping.get("existing_certificate") else None,
    }

    _save_scan_artifact(scan_id, response_payload, image_bytes=image_bytes)
    return response_payload


def compare_valve_evidence_images(
    before_bytes: bytes,
    after_bytes: bytes,
    valve_description: str = "",
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    """
    Compare Before-Reclamation and After-Reclamation valve photos via OpenCV structural diff
    plus surface rust/pitting/smoothness deltas. Reports visible changes ONLY.
    """
    before_cv = analyze_valve_photo(before_bytes, stage="BEFORE", valve_description=valve_description, db=db)
    before_stats = json.loads(before_cv["ai_analysis_json"])
    after_cv = analyze_valve_photo(
        after_bytes,
        stage="AFTER",
        valve_description=valve_description,
        prior_before_analysis=before_stats,
        db=db,
    )
    after_stats = json.loads(after_cv["ai_analysis_json"])

    b_bgr, _ = _decode_image_cv2(before_bytes)
    a_bgr, _ = _decode_image_cv2(after_bytes)
    target_w = min(b_bgr.shape[1], a_bgr.shape[1], 640)
    target_h = min(b_bgr.shape[0], a_bgr.shape[0], 480)
    b_res = cv2.resize(b_bgr, (target_w, target_h))
    a_res = cv2.resize(a_bgr, (target_w, target_h))

    diff = cv2.absdiff(cv2.GaussianBlur(b_res, (5, 5), 0), cv2.GaussianBlur(a_res, (5, 5), 0))
    diff_gray = cv2.cvtColor(diff, cv2.COLOR_BGR2GRAY)
    changed_pixel_pct = round(float(np.mean(diff_gray > 28) * 100.0), 1)
    heatmap = cv2.applyColorMap(diff_gray, cv2.COLORMAP_JET)
    blended = cv2.addWeighted(a_res, 0.62, heatmap, 0.38, 0)

    return {
        "before": before_stats,
        "after": after_stats,
        "restoration_delta": after_stats.get("restoration_comparison") or {},
        "opencv_changed_surface_pct": changed_pixel_pct,
        "diff_heatmap_data_url": _encode_bgr_data_url(blended),
        "safety_disclaimer": (
            "Visual surface comparison reflects external optical changes only (oxidation, pitting index, texture uniformity). "
            "Mechanical integrity, seat tightness, and ASME/API compliance MUST be verified through physical hydrostatic/pneumatic testing."
        ),
    }
