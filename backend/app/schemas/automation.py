from datetime import datetime, date
from typing import Optional, List, Dict, Any
from pydantic import BaseModel


class PriorityPreviewRequest(BaseModel):
    source: str = "PLANT_1"
    plant_id: Optional[int] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    valve_description: str = ""
    valve_type: Optional[str] = "Gate"
    size: Optional[str] = '4"'
    pressure_rating: Optional[str] = "300#"
    valve_quantity: int = 1
    valve_material: Optional[str] = "WCB Carbon Steel"
    process_service_details: Optional[str] = None
    required_completion_date: Optional[date] = None
    wall_thickness_nominal_mm: Optional[float] = None
    wall_thickness_measured_mm: Optional[float] = None
    wall_thickness_loss_pct: Optional[float] = None
    seat_pitting_depth_mm: Optional[float] = None
    stem_runout_mm: Optional[float] = None
    leakage_severity: Optional[str] = "NONE"
    operating_temp_c: Optional[float] = None
    operating_pressure_psi: Optional[float] = None
    reported_problem: Optional[str] = None
    observed_damage: Optional[str] = None
    general_remarks: Optional[str] = None
    use_llm: bool = False


class VoiceIntakeRequest(BaseModel):
    transcript: str
    use_llm: bool = True


class CopilotTurn(BaseModel):
    role: str  # user | assistant
    content: str


class CopilotQueryRequest(BaseModel):
    question: str
    session_id: Optional[int] = None
    history: List[CopilotTurn] = []
    use_llm: bool = True


class AIConfigUpdate(BaseModel):
    provider: str = "gemini"
    model_name: str = "gemini-3.5-flash"
    api_key: Optional[str] = None  # Omit or pass empty string to keep existing saved key
    base_url: Optional[str] = None
    temperature: float = 0.2
    timeout_seconds: float = 25.0
    max_retries: int = 2
    is_enabled: bool = True
    clear_api_key: bool = False


class AITestRequest(BaseModel):
    provider: Optional[str] = None
    model_name: Optional[str] = None
    api_key: Optional[str] = None
    base_url: Optional[str] = None


class CopilotMessageOut(BaseModel):
    id: int
    role: str
    content: str
    provider_used: Optional[str] = None
    model_used: Optional[str] = None
    tokens_used: Optional[int] = None
    latency_ms: Optional[int] = None
    referenced_job_ids: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class CopilotSessionOut(BaseModel):
    id: int
    title: str
    created_at: datetime
    updated_at: datetime
    messages: List[CopilotMessageOut] = []

    class Config:
        from_attributes = True


class AlertNotificationOut(BaseModel):
    id: int
    job_id: Optional[int] = None
    tracking_id: Optional[str] = None
    alert_type: str
    severity: str
    title: str
    message: str
    delivery_channel: str
    delivery_status: str
    is_acknowledged: bool
    acknowledged_by_id: Optional[int] = None
    acknowledged_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True
