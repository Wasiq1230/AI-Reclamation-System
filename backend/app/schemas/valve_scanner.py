from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ExtractedFieldEvidence(BaseModel):
    field: str
    label: str
    value: Optional[str] = None
    source: str = "None"
    confidence: float = 0.0
    verification_status: str = "MISSING"  # VERIFIED_OCR | VERIFIED_VISION | VERIFIED_DB | USER_VERIFIED | REQUIRES_VERIFICATION | MISSING
    evidence_note: Optional[str] = None


class ScanVerifyRemapRequest(BaseModel):
    scan_id: str
    selected_job_id: Optional[int] = None
    verified_fields: Dict[str, Any] = Field(default_factory=dict)


class ScanRegisterJobRequest(BaseModel):
    scan_id: str
    source: str = "PLANT_1"
    plant_id: Optional[int] = None
    department_id: Optional[int] = None
    external_customer_id: Optional[int] = None
    notification_no: Optional[str] = None
    work_order_ref: Optional[str] = None
    valve_description: str
    valve_type: Optional[str] = None
    manufacturer: Optional[str] = None
    model: Optional[str] = None
    valve_serial_no: Optional[str] = None
    valve_tag_no: Optional[str] = None
    size: Optional[str] = None
    pressure_rating: Optional[str] = None
    valve_material: Optional[str] = None
    process_service_details: Optional[str] = None
    general_remarks: Optional[str] = None
    priority: str = "NORMAL"
    save_scan_as_before_photo: bool = True


class ScanGenerateCertificateRequest(BaseModel):
    scan_id: str
    job_id: int
    action: str = "SAVE_DRAFT"  # SAVE_DRAFT | SUBMIT_REVIEW | APPROVE | ISSUE
    certificate_fields: Dict[str, Any] = Field(default_factory=dict)
    save_evidence_photo: bool = True
    photo_stage: str = "BEFORE"
    evidence_notes: Optional[str] = None
