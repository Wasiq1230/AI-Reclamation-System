from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from backend.app.database import get_db
from backend.app.models.job import ReclamationJob
from backend.app.models.technical import InspectionRecord, WorkEntry, MaterialPart, PressureTest
from backend.app.models.user import User
from backend.app.schemas.technical import (
    InspectionCreate, InspectionOut,
    WorkEntryCreate, WorkEntryOut,
    MaterialPartCreate, MaterialPartOut,
    PressureTestCreate, PressureTestOut
)
from backend.app.services.auth import get_current_user, require_roles
from backend.app.services.audit_service import record_audit_log
from backend.app.services.standards_engine import evaluate_pressure_test
from backend.app.services.ai_engine import apply_ai_to_job
from backend.app.services.alert_service import create_and_dispatch_alert

router = APIRouter(prefix="/jobs/{job_id}", tags=["Technical Operations & Testing"])

# ----------------- Inspections -----------------
@router.post("/inspections", response_model=InspectionOut)
def add_inspection(
    job_id: int,
    insp_in: InspectionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "fab_shop", "inspector", "technician"]))
):
    job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    inspection = InspectionRecord(
        job_id=job_id,
        inspector_id=insp_in.inspector_id or current_user.id,
        inspector_name=insp_in.inspector_name or current_user.full_name,
        **insp_in.model_dump(exclude={"inspector_id", "inspector_name"})
    )
    db.add(inspection)
    db.flush()

    # Sync inspection measurements to parent job & trigger AI Priority Re-Evaluation
    if insp_in.wall_thickness_measured_mm is not None:
        job.wall_thickness_measured_mm = insp_in.wall_thickness_measured_mm
    if insp_in.seat_pitting_depth_mm is not None:
        job.seat_pitting_depth_mm = insp_in.seat_pitting_depth_mm
    if insp_in.stem_runout_mm is not None:
        job.stem_runout_mm = insp_in.stem_runout_mm
    if insp_in.leakage_severity:
        job.leakage_severity = insp_in.leakage_severity

    ai_eval = apply_ai_to_job(job, db=db, respect_manual_priority=not bool(job.auto_priority_enabled), use_llm=True)
    inspection.ai_severity_score = ai_eval["ai_priority_score"]

    if job.priority == "EMERGENCY":
        create_and_dispatch_alert(
            db,
            alert_type="EMERGENCY_TRIAGE",
            severity="CRITICAL",
            title=f"Inspection Escalated Job to EMERGENCY: {job.tracking_id}",
            message=f"Measurements updated AI score to {job.ai_priority_score}/100. {job.ai_priority_reasoning}",
            job_id=job.id,
            tracking_id=job.tracking_id,
        )
    if job.ai_condemn_recommended:
        create_and_dispatch_alert(
            db,
            alert_type="CONDEMN_WARNING",
            severity="HIGH",
            title=f"Inspection Triggered Condemn Flag: {job.tracking_id}",
            message=job.ai_condemn_reason or "Measured wall thinning or repair cost exceeded safe/economic limits.",
            job_id=job.id,
            tracking_id=job.tracking_id,
        )

    record_audit_log(db, current_user, "CREATE", "InspectionRecord", str(inspection.id), {"type": inspection.inspection_type, "ai_score": ai_eval["ai_priority_score"]})
    db.commit()
    db.refresh(inspection)
    return inspection

# ----------------- Work Entries -----------------
@router.post("/work-entries", response_model=WorkEntryOut)
def add_work_entry(
    job_id: int,
    work_in: WorkEntryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "technician", "fab_shop"]))
):
    job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    entry = WorkEntry(
        job_id=job_id,
        technician_id=work_in.technician_id or current_user.id,
        technician_name=work_in.technician_name or current_user.full_name,
        **work_in.model_dump(exclude={"technician_id", "technician_name"})
    )
    db.add(entry)
    db.flush()
    record_audit_log(db, current_user, "CREATE", "WorkEntry", str(entry.id), {"operation": entry.operation_type})
    db.commit()
    db.refresh(entry)
    return entry

# ----------------- Materials & Parts -----------------
@router.post("/materials", response_model=MaterialPartOut)
def add_material_part(
    job_id: int,
    mat_in: MaterialPartCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "technician", "fab_shop"]))
):
    job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    part = MaterialPart(job_id=job_id, **mat_in.model_dump())
    db.add(part)
    db.flush()
    record_audit_log(db, current_user, "CREATE", "MaterialPart", str(part.id), {"part_name": part.part_name, "w_code": part.warehouse_code})
    db.commit()
    db.refresh(part)
    return part

# ----------------- Pressure Tests -----------------
@router.post("/tests", response_model=PressureTestOut)
def record_pressure_test(
    job_id: int,
    test_in: PressureTestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "inspector", "technician"]))
):
    job = db.query(ReclamationJob).filter(ReclamationJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # Run ASME B16.34 & API 598 Automated Compliance Evaluation
    eval_res = evaluate_pressure_test(
        size=job.size,
        pressure_rating=job.pressure_rating,
        valve_material=job.valve_material,
        valve_type=job.valve_type,
        test_category=test_in.test_category,
        test_method=test_in.test_method,
        test_pressure=test_in.test_pressure,
        pressure_unit=test_in.pressure_unit,
        test_duration_minutes=test_in.test_duration_minutes,
        measured_pressure_drop_psi=test_in.measured_pressure_drop_psi,
        submitted_result=test_in.actual_result,
    )

    test_payload = test_in.model_dump(
        exclude={"inspector_id", "inspector_name", "required_standard_pressure", "required_min_duration_minutes", "compliance_status", "compliance_notes"}
    )
    test_payload["actual_result"] = eval_res["computed_result"]

    test_rec = PressureTest(
        job_id=job_id,
        inspector_id=test_in.inspector_id or current_user.id,
        inspector_name=test_in.inspector_name or current_user.full_name,
        required_standard_pressure=eval_res["required_standard_pressure"],
        required_min_duration_minutes=eval_res["required_min_duration_minutes"],
        compliance_status=eval_res["compliance_status"],
        compliance_notes=eval_res["compliance_notes"],
        **test_payload
    )
    db.add(test_rec)
    db.flush()

    if test_rec.actual_result == "FAIL":
        create_and_dispatch_alert(
            db,
            alert_type="HYDRO_TEST_FAIL",
            severity="CRITICAL",
            title=f"Hydro/Pressure Test FAILED ({test_rec.test_category}): {job.tracking_id}",
            message=f"{eval_res['compliance_notes']} — QF-003 Certificate issuance locked until re-test passes.",
            job_id=job.id,
            tracking_id=job.tracking_id,
            deduplicate_open=False,
        )

    record_audit_log(
        db, current_user, "CREATE", "PressureTest", str(test_rec.id),
        {
            "category": test_rec.test_category,
            "pressure": test_rec.test_pressure,
            "result": test_rec.actual_result,
            "compliance": test_rec.compliance_status,
        }
    )
    db.commit()
    db.refresh(test_rec)
    return test_rec
