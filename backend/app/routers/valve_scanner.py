import base64
import json
import os
import time
from datetime import date, datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.database import get_db
from backend.app.models.certificate import Certificate
from backend.app.models.job import ReclamationJob, StatusHistory
from backend.app.models.organization import Department, ExternalCustomer, Plant
from backend.app.models.technical import ValvePhoto
from backend.app.models.user import User
from backend.app.schemas.valve_scanner import (
    ScanGenerateCertificateRequest,
    ScanRegisterJobRequest,
    ScanVerifyRemapRequest,
)
from backend.app.services.ai_engine import apply_ai_to_job
from backend.app.services.audit_service import record_audit_log
from backend.app.services.auth import get_current_user, require_roles
from backend.app.services.certificate_pdf import generate_ffc_certificate_pdf
from backend.app.services.id_generator import generate_next_sequence_id
from backend.app.services.valve_scanner_service import (
    _save_scan_artifact,
    compare_valve_evidence_images,
    list_recent_scans,
    load_scan_artifact,
    map_to_existing_certificate_template,
    run_live_valve_scan,
)
from backend.app.services.vision_service import analyze_valve_photo

router = APIRouter(prefix="/valve-scanner", tags=["AI Live Valve Scanner"])

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def _validate_image_upload(file: UploadFile, content: bytes) -> str:
    clean_name = os.path.basename(file.filename or "valve_scan.jpg")
    ext = os.path.splitext(clean_name)[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported valve image format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_IMAGE_EXTENSIONS))}",
        )
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded valve image is empty.")
    if len(content) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail="Valve image exceeds maximum permitted upload size (15MB).",
        )
    return clean_name


@router.post("/analyze")
async def analyze_live_valve(
    file: UploadFile = File(...),
    job_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Scan a live-captured or uploaded valve image:
    1. OpenCV quality check, contour boundary detection & nameplate ROI preprocessing
    2. RapidOCR ONNX + WinOCR + Vision LLM extraction (strict non-hallucination provenance)
    3. Existing ReclamationJob matching & comparison
    4. Exact Form QF-003-05-307 certificate field mapping & missing-field audit
    """
    content = await file.read()
    clean_name = _validate_image_upload(file, content)

    try:
        res = await run_live_valve_scan(
            image_bytes=content,
            content_type=file.content_type or "image/jpeg",
            user_name=current_user.full_name,
            user_id=current_user.id,
            db=db,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Could not process valve image with computer vision pipeline: {exc}",
        )

    if job_id is not None:
        job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
        if not job:
            raise HTTPException(status_code=404, detail=f"Target reclamation job #{job_id} not found.")
        res["database_matching"]["selected_job_id"] = job.id
        res["database_matching"]["match_status"] = "USER_LINKED_JOB"
        res["certificate_mapping"] = map_to_existing_certificate_template(
            db, res["extracted_fields"], selected_job_id=job.id
        )
        _save_scan_artifact(res["scan_id"], res)

    res["file_name"] = clean_name
    record_audit_log(
        db,
        current_user,
        "VALVE_SCAN_ANALYZE",
        "ValveScanner",
        res["scan_id"],
        {
            "file": clean_name,
            "valve_present": res["opencv_detection"]["valve_present"],
            "classification": res["classification"]["predicted_type"],
            "match_status": res["database_matching"]["match_status"],
            "selected_job_id": res["database_matching"]["selected_job_id"],
        },
    )
    db.commit()
    return res


@router.post("/verify-remap")
def verify_and_remap_scan(
    req: ScanVerifyRemapRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Re-evaluate database matching and existing Form QF-003-05-307 certificate mapping
    after the user selects a candidate job or verifies/completes extracted fields.
    """
    scan_data = load_scan_artifact(req.scan_id)
    if not scan_data:
        raise HTTPException(status_code=404, detail=f"Scan record '{req.scan_id}' not found.")

    if req.selected_job_id is not None:
        job = db.query(ReclamationJob).filter(ReclamationJob.id == req.selected_job_id).first()
        if not job:
            raise HTTPException(status_code=404, detail=f"Reclamation job #{req.selected_job_id} not found.")
        scan_data["database_matching"]["selected_job_id"] = job.id
        scan_data["database_matching"]["match_status"] = "USER_SELECTED_MATCH"
    else:
        job = None

    # Record verified field values with explicit USER_VERIFIED provenance
    for item in scan_data.get("extracted_fields", []):
        fkey = item.get("field")
        if fkey in req.verified_fields:
            raw_v = str(req.verified_fields[fkey] or "").strip()
            if raw_v:
                item["value"] = raw_v
                item["source"] = "User Verified"
                item["confidence"] = 1.0
                item["verification_status"] = "USER_VERIFIED"
                item["evidence_note"] = f"Verified by {current_user.full_name}"

    mapping = map_to_existing_certificate_template(
        db,
        scan_data.get("extracted_fields", []),
        selected_job_id=scan_data["database_matching"].get("selected_job_id"),
        verified_overrides=req.verified_fields,
    )
    scan_data["certificate_mapping"] = mapping
    scan_data["verified_at"] = datetime.utcnow().isoformat()
    scan_data["verified_by"] = current_user.full_name
    _save_scan_artifact(req.scan_id, scan_data)

    return {
        "scan_id": req.scan_id,
        "selected_job_id": scan_data["database_matching"].get("selected_job_id"),
        "match_status": scan_data["database_matching"].get("match_status"),
        "extracted_fields": scan_data["extracted_fields"],
        "certificate_mapping": mapping,
    }


def _attach_scan_image_to_job_photos(
    db: Session,
    scan_data: Dict[str, Any],
    job: ReclamationJob,
    current_user: User,
    stage: str = "BEFORE",
    notes: Optional[str] = None,
) -> Optional[ValvePhoto]:
    raw_path = scan_data.get("raw_image_path")
    if not raw_path or not os.path.exists(raw_path):
        return None
    with open(raw_path, "rb") as f:
        img_bytes = f.read()
    ts = int(time.time() * 1000)
    safe_stage = stage.upper() if stage.upper() in ("BEFORE", "AFTER") else "BEFORE"
    filename = f"{job.tracking_id}_{safe_stage}_{ts}_scan_{scan_data['scan_id']}.jpg"
    dest_path = os.path.join(settings.PHOTOS_DIR, filename)
    with open(dest_path, "wb") as f:
        f.write(img_bytes)

    b64_url = f"data:image/jpeg;base64,{base64.b64encode(img_bytes).decode('utf-8')}"
    cv_res = {"ai_analysis_json": None, "ai_severity_score": None, "ai_detected_defects": None}
    try:
        cv_res = analyze_valve_photo(
            image_bytes=img_bytes,
            stage=safe_stage,
            content_type="image/jpeg",
            valve_description=job.valve_description or "",
            db=db,
        )
    except Exception:
        pass

    photo = ValvePhoto(
        job_id=job.id,
        stage=safe_stage,
        title=f"AI Scanner {safe_stage.title()} Capture ({scan_data['scan_id']})",
        work_description=notes or f"Captured via AI Live Valve Scanner ({scan_data.get('classification', {}).get('predicted_type', 'Valve')}).",
        performed_by_id=current_user.id,
        performed_by_name=current_user.full_name,
        department_id=job.department_id,
        department_name=job.department.name if job.department else "Fabrication Shop",
        file_name=filename,
        file_path=dest_path,
        file_size=len(img_bytes),
        content_type="image/jpeg",
        image_data_url=b64_url,
        ai_analysis_json=cv_res.get("ai_analysis_json"),
        ai_severity_score=cv_res.get("ai_severity_score"),
        ai_detected_defects=cv_res.get("ai_detected_defects"),
        taken_at=datetime.utcnow(),
        uploaded_by_id=current_user.id,
    )
    db.add(photo)
    db.flush()
    return photo


@router.post("/register-job")
def register_job_from_scan(
    req: ScanRegisterJobRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop"])),
):
    """Create a real ReclamationJob when no matching DB record exists for a scanned valve."""
    scan_data = load_scan_artifact(req.scan_id)
    if not scan_data:
        raise HTTPException(status_code=404, detail=f"Scan record '{req.scan_id}' not found.")

    source_up = (req.source or "PLANT_1").upper()
    if source_up in ("PLANT_1", "PLANT_2"):
        if not req.plant_id or not req.department_id:
            raise HTTPException(status_code=400, detail="Plant and Department are required for Plant 1 / Plant 2 jobs.")
        dept = db.query(Department).filter(
            Department.id == req.department_id,
            Department.plant_id == req.plant_id,
            Department.is_active == True,
        ).first()
        if not dept:
            raise HTTPException(status_code=400, detail="Invalid Plant / Department association.")
        plant = db.query(Plant).filter(Plant.id == req.plant_id).first()
        if not plant or plant.code != source_up:
            raise HTTPException(status_code=400, detail=f"Plant must match job source {source_up}.")
    elif source_up == "EXTERNAL":
        if not req.external_customer_id:
            raise HTTPException(status_code=400, detail="External Customer is required for EXTERNAL jobs.")
        cust = db.query(ExternalCustomer).filter(
            ExternalCustomer.id == req.external_customer_id,
            ExternalCustomer.is_active == True,
        ).first()
        if not cust:
            raise HTTPException(status_code=400, detail="External customer not found or inactive.")
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported job source '{req.source}'.")

    tracking_id = generate_next_sequence_id(db)
    new_job = ReclamationJob(
        tracking_id=tracking_id,
        source=source_up,
        plant_id=req.plant_id if source_up != "EXTERNAL" else None,
        department_id=req.department_id if source_up != "EXTERNAL" else None,
        external_customer_id=req.external_customer_id if source_up == "EXTERNAL" else None,
        notification_no=req.notification_no or None,
        work_order_ref=req.work_order_ref or None,
        valve_description=req.valve_description.strip(),
        valve_type=req.valve_type or None,
        manufacturer=req.manufacturer or None,
        model=req.model or None,
        valve_serial_no=req.valve_serial_no or None,
        valve_tag_no=req.valve_tag_no or None,
        size=req.size or None,
        pressure_rating=req.pressure_rating or None,
        valve_material=req.valve_material or None,
        process_service_details=req.process_service_details or None,
        general_remarks=req.general_remarks or f"Registered via AI Live Valve Scanner ({req.scan_id})",
        priority=req.priority or "NORMAL",
        status="RECEIVED",
        created_by_id=current_user.id,
    )
    db.add(new_job)
    db.flush()
    apply_ai_to_job(new_job, db=db, respect_manual_priority=True, use_llm=False)

    db.add(StatusHistory(
        job_id=new_job.id,
        previous_status="NEW",
        new_status="RECEIVED",
        changed_by_id=current_user.id,
        reason=f"Registered from AI Live Valve Scanner ({req.scan_id})",
    ))

    attached_photo_id = None
    if req.save_scan_as_before_photo:
        photo = _attach_scan_image_to_job_photos(db, scan_data, new_job, current_user, stage="BEFORE")
        if photo:
            attached_photo_id = photo.id

    record_audit_log(
        db,
        current_user,
        "SCAN_REGISTER_JOB",
        "ReclamationJob",
        str(new_job.id),
        {"tracking_id": tracking_id, "scan_id": req.scan_id},
    )
    db.commit()
    db.refresh(new_job)

    scan_data["database_matching"]["selected_job_id"] = new_job.id
    scan_data["database_matching"]["match_status"] = "NEWLY_REGISTERED_FROM_SCAN"
    cert_mapping = map_to_existing_certificate_template(
        db, scan_data.get("extracted_fields", []), selected_job_id=new_job.id
    )
    scan_data["certificate_mapping"] = cert_mapping
    _save_scan_artifact(req.scan_id, scan_data)

    return {
        "success": True,
        "job_id": new_job.id,
        "tracking_id": new_job.tracking_id,
        "attached_photo_id": attached_photo_id,
        "certificate_mapping": cert_mapping,
    }


@router.post("/generate-certificate")
def generate_certificate_from_scan(
    req: ScanGenerateCertificateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop", "inspector"])),
):
    """
    Auto-fill and persist an official FFC Form QF-003-05-307 Certificate using the exact existing
    Certificate workflow & PDF template without modifying existing layout or validation gates.
    """
    action = (req.action or "SAVE_DRAFT").upper()
    if action not in ("SAVE_DRAFT", "SUBMIT_REVIEW", "APPROVE", "ISSUE"):
        raise HTTPException(status_code=400, detail=f"Unsupported action '{action}'.")
    if action in ("APPROVE", "ISSUE") and current_user.role not in ("admin", "inspector"):
        raise HTTPException(
            status_code=403,
            detail="Only Quality Inspector or Admin roles are authorized to Approve or Issue official certificates.",
        )

    scan_data = load_scan_artifact(req.scan_id)
    if not scan_data:
        raise HTTPException(status_code=404, detail=f"Scan record '{req.scan_id}' not found.")

    job = db.query(ReclamationJob).filter(ReclamationJob.id == req.job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail=f"Reclamation job #{req.job_id} not found.")

    # Compute verified baseline mapping merged with user-completed form values
    mapping = map_to_existing_certificate_template(
        db,
        scan_data.get("extracted_fields", []),
        selected_job_id=job.id,
        verified_overrides=req.certificate_fields,
    )
    cf = mapping["certificate_fields"]

    # Validate required identification fields strictly (never fabricate missing values)
    for req_key, req_label in [
        ("identification_no", "Identification No."),
        ("area", "Area (Plant / Department)"),
        ("valve_description", "Valve Description"),
    ]:
        if not str(cf.get(req_key) or "").strip():
            raise HTTPException(
                status_code=400,
                detail=f"Cannot generate QF-003 certificate: required field '{req_label}' is missing or unverified.",
            )

    # Preserve QA Safety Lock if issuing with any FAILED hydro/pneumatic test
    if action == "ISSUE" and job.tests:
        failed_tests = [
            t for t in job.tests
            if (t.actual_result or "").upper() == "FAIL" or (t.compliance_status or "").upper() == "NON_COMPLIANT_FAIL"
        ]
        if failed_tests:
            cats = ", ".join(f"{t.test_category} ({t.test_pressure} {t.pressure_unit})" for t in failed_tests)
            raise HTTPException(
                status_code=400,
                detail=f"QA Safety Lock: Cannot issue QF-003 certificate while pressure test(s) FAILED ASME/API validation: {cats}. Save as Draft instead.",
            )

    try:
        cert_date_val = date.fromisoformat(str(cf.get("certificate_date") or date.today()))
    except Exception:
        cert_date_val = date.today()

    cert_number = generate_next_sequence_id(db, prefix=settings.DEFAULT_CERT_PREFIX)
    cert = Certificate(
        certificate_number=cert_number,
        job_id=job.id,
        identification_no=str(cf["identification_no"]).strip(),
        certificate_date=cert_date_val,
        area=str(cf["area"]).strip(),
        notification_no=str(cf.get("notification_no") or "").strip() or None,
        valve_description=str(cf["valve_description"]).strip(),
        body_seat_stellited=bool(cf.get("body_seat_stellited")),
        body_seat_machined=bool(cf.get("body_seat_machined")),
        body_seat_lapped=bool(cf.get("body_seat_lapped")),
        gate_disc_plug_stellited=bool(cf.get("gate_disc_plug_stellited")),
        gate_disc_plug_machined=bool(cf.get("gate_disc_plug_machined")),
        gate_disc_plug_lapped=bool(cf.get("gate_disc_plug_lapped")),
        back_seat_bushing_stellited=bool(cf.get("back_seat_bushing_stellited")),
        back_seat_bushing_machined=bool(cf.get("back_seat_bushing_machined")),
        back_seat_bushing_lapped=bool(cf.get("back_seat_bushing_lapped")),
        back_seat_stem_stellited=bool(cf.get("back_seat_stem_stellited")),
        back_seat_stem_machined=bool(cf.get("back_seat_stem_machined")),
        back_seat_stem_lapped=bool(cf.get("back_seat_stem_lapped")),
        stem_built_up=bool(cf.get("stem_built_up")),
        stem_machined=bool(cf.get("stem_machined")),
        stem_polish=bool(cf.get("stem_polish")),
        gland_packing_warehouse_code=cf.get("gland_packing_warehouse_code") or None,
        gland_packing_specification=cf.get("gland_packing_specification") or None,
        gland_packing_comp_rpr=bool(cf.get("gland_packing_comp_rpr")),
        gland_packing_partl_rpr=bool(cf.get("gland_packing_partl_rpr")),
        bonnet_gasket_warehouse_code=cf.get("bonnet_gasket_warehouse_code") or None,
        bonnet_gasket_specification=cf.get("bonnet_gasket_specification") or None,
        bonnet_gasket_new=bool(cf.get("bonnet_gasket_new")),
        bonnet_gasket_old=bool(cf.get("bonnet_gasket_old")),
        bonnet_gasket_shop_fab=bool(cf.get("bonnet_gasket_shop_fab")),
        seat_test_us_hyd=bool(cf.get("seat_test_us_hyd")),
        seat_test_us_pneumatic=bool(cf.get("seat_test_us_pneumatic")),
        seat_test_us_pressure=cf.get("seat_test_us_pressure") or None,
        seat_test_us_result=cf.get("seat_test_us_result") or None,
        seat_test_ds_hyd=bool(cf.get("seat_test_ds_hyd")),
        seat_test_ds_pneumatic=bool(cf.get("seat_test_ds_pneumatic")),
        seat_test_ds_pressure=cf.get("seat_test_ds_pressure") or None,
        seat_test_ds_result=cf.get("seat_test_ds_result") or None,
        body_test_hyd=bool(cf.get("body_test_hyd")),
        body_test_pneumatic=bool(cf.get("body_test_pneumatic")),
        body_test_pressure=cf.get("body_test_pressure") or None,
        body_test_result=cf.get("body_test_result") or None,
        ends_distance=bool(cf.get("ends_distance")),
        ends_built_up=bool(cf.get("ends_built_up")),
        ends_machined=bool(cf.get("ends_machined")),
        reclaimed_by_name=cf.get("reclaimed_by_name") or None,
        reclaimed_by_pno=cf.get("reclaimed_by_pno") or None,
        checked_by_name=cf.get("checked_by_name") or None,
        checked_by_pno=cf.get("checked_by_pno") or None,
        witness_comments=cf.get("witness_comments") or None,
        special_note=cf.get("special_note") or None,
        status="DRAFT",
        revision_number=0,
        created_by_id=current_user.id,
    )

    if action == "SUBMIT_REVIEW":
        cert.status = "AWAITING_REVIEW"
    elif action == "APPROVE":
        cert.status = "APPROVED"
        cert.approved_by_id = current_user.id
        cert.approved_at = datetime.utcnow()
    elif action == "ISSUE":
        cert.status = "ISSUED"
        cert.approved_by_id = current_user.id
        cert.approved_at = datetime.utcnow()
        cert.issued_by_id = current_user.id
        cert.issued_at = datetime.utcnow()

    db.add(cert)
    db.flush()

    if action == "ISSUE":
        filename = f"{cert.certificate_number}_Rev{cert.revision_number}.pdf"
        pdf_full_path = os.path.join(settings.CERTIFICATES_DIR, filename)
        pdf_data = {c.name: getattr(cert, c.name) for c in Certificate.__table__.columns}
        pdf_data["certificate_date"] = str(cert.certificate_date)
        generate_ffc_certificate_pdf(pdf_data, output_path=pdf_full_path)
        cert.pdf_path = pdf_full_path
        if job.status not in ("COMPLETED", "CERTIFICATE_ISSUED", "READY_FOR_DELIVERY", "DELIVERED"):
            prev_st = job.status
            job.status = "CERTIFICATE_ISSUED"
            db.add(StatusHistory(
                job_id=job.id,
                previous_status=prev_st,
                new_status="CERTIFICATE_ISSUED",
                changed_by_id=current_user.id,
                reason=f"Official Certificate {cert.certificate_number} issued from AI Valve Scanner",
            ))

    attached_photo_id = None
    if req.save_evidence_photo:
        photo = _attach_scan_image_to_job_photos(
            db, scan_data, job, current_user, stage=req.photo_stage, notes=req.evidence_notes
        )
        if photo:
            attached_photo_id = photo.id

    record_audit_log(
        db,
        current_user,
        "SCAN_GENERATE_CERTIFICATE",
        "Certificate",
        str(cert.id),
        {
            "scan_id": req.scan_id,
            "job_id": job.id,
            "certificate_number": cert.certificate_number,
            "action": action,
            "status": cert.status,
        },
    )
    db.commit()
    db.refresh(cert)

    scan_data["linked_certificate_id"] = cert.id
    scan_data["linked_certificate_number"] = cert.certificate_number
    _save_scan_artifact(req.scan_id, scan_data)

    return {
        "success": True,
        "certificate_id": cert.id,
        "certificate_number": cert.certificate_number,
        "status": cert.status,
        "job_id": job.id,
        "tracking_id": job.tracking_id,
        "attached_photo_id": attached_photo_id,
        "editor_url": f"/certificates/editor/{cert.id}",
        "pdf_url": f"/api/certificates/{cert.id}/pdf",
    }


@router.post("/attach-photo")
def attach_scan_to_job_photo(
    scan_id: str = Form(...),
    job_id: int = Form(...),
    stage: str = Form("BEFORE"),
    notes: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop", "technician", "inspector"])),
):
    """Attach the captured valve scan photo directly to a job's Before/After ValvePhoto archive."""
    scan_data = load_scan_artifact(scan_id)
    if not scan_data:
        raise HTTPException(status_code=404, detail=f"Scan record '{scan_id}' not found.")
    job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail=f"Reclamation job #{job_id} not found.")

    photo = _attach_scan_image_to_job_photos(db, scan_data, job, current_user, stage=stage, notes=notes)
    if not photo:
        raise HTTPException(status_code=400, detail="Original captured image file for this scan could not be loaded.")

    record_audit_log(
        db,
        current_user,
        "SCAN_ATTACH_PHOTO",
        "ValvePhoto",
        str(photo.id),
        {"scan_id": scan_id, "job_id": job_id, "stage": photo.stage},
    )
    db.commit()
    db.refresh(photo)
    return {"success": True, "photo_id": photo.id, "job_id": job_id, "stage": photo.stage}


@router.post("/compare-evidence")
async def compare_before_after_evidence(
    before_photo_id: Optional[int] = Form(None),
    after_photo_id: Optional[int] = Form(None),
    before_file: Optional[UploadFile] = File(None),
    after_file: Optional[UploadFile] = File(None),
    valve_description: str = Form(""),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Run OpenCV Before-vs-After visual restoration comparison using saved photos or new captures."""
    before_bytes: Optional[bytes] = None
    after_bytes: Optional[bytes] = None

    if before_file is not None:
        b = await before_file.read()
        _validate_image_upload(before_file, b)
        before_bytes = b
    elif before_photo_id is not None:
        bp = db.query(ValvePhoto).filter(ValvePhoto.id == before_photo_id).first()
        if not bp or not os.path.exists(bp.file_path):
            raise HTTPException(status_code=404, detail=f"BEFORE photo #{before_photo_id} not found.")
        with open(bp.file_path, "rb") as f:
            before_bytes = f.read()

    if after_file is not None:
        a = await after_file.read()
        _validate_image_upload(after_file, a)
        after_bytes = a
    elif after_photo_id is not None:
        ap = db.query(ValvePhoto).filter(ValvePhoto.id == after_photo_id).first()
        if not ap or not os.path.exists(ap.file_path):
            raise HTTPException(status_code=404, detail=f"AFTER photo #{after_photo_id} not found.")
        with open(ap.file_path, "rb") as f:
            after_bytes = f.read()

    if not before_bytes or not after_bytes:
        raise HTTPException(
            status_code=400,
            detail="Provide both a BEFORE and AFTER valve photograph (via file upload or existing photo ID).",
        )

    return compare_valve_evidence_images(before_bytes, after_bytes, valve_description=valve_description, db=db)


@router.get("/history")
def get_scan_history(
    limit: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
):
    """List recent AI Valve Scanner analyses persisted in scan storage."""
    return {"items": list_recent_scans(limit=limit)}


@router.get("/scans/{scan_id}")
def get_scan_detail(
    scan_id: str,
    current_user: User = Depends(get_current_user),
):
    """Retrieve complete stored provenance record for a previous scan."""
    data = load_scan_artifact(scan_id)
    if not data:
        raise HTTPException(status_code=404, detail=f"Scan '{scan_id}' not found.")
    return data
