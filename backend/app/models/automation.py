from datetime import datetime
from sqlalchemy import Column, Integer, Float, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from backend.app.database import Base


class AlertNotification(Base):
    """Persistent operational & safety alert triggered by AI triage, condemn gates, or hydro-test failures."""
    __tablename__ = "alert_notifications"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("reclamation_jobs.id", ondelete="CASCADE"), nullable=True, index=True)
    tracking_id = Column(String(50), nullable=True, index=True)
    alert_type = Column(String(50), nullable=False, index=True)  # EMERGENCY_TRIAGE, CONDEMN_WARNING, HYDRO_TEST_FAIL, PARTS_SHORTAGE
    severity = Column(String(20), default="HIGH", nullable=False)  # CRITICAL, HIGH, WARNING, INFO
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    delivery_channel = Column(String(50), default="IN_APP", nullable=False)  # IN_APP, SMTP_EMAIL, WEBHOOK
    delivery_status = Column(String(60), default="TRIGGERED_IN_APP", nullable=False)
    is_acknowledged = Column(Boolean, default=False, nullable=False, index=True)
    acknowledged_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    job = relationship("ReclamationJob", back_populates="alerts")
    acknowledged_by = relationship("User", foreign_keys=[acknowledged_by_id])


class SystemAIConfig(Base):
    """Persistent, encrypted server-side LLM & Vision provider configuration."""
    __tablename__ = "system_ai_config"

    id = Column(Integer, primary_key=True, index=True)
    provider = Column(String(40), default="gemini", nullable=False)  # gemini, groq, openai, openrouter, ollama, custom
    model_name = Column(String(120), default="gemini-3.5-flash", nullable=False)
    api_key_encrypted = Column(Text, nullable=True)
    base_url = Column(String(255), nullable=True)
    temperature = Column(Float, default=0.2, nullable=False)
    timeout_seconds = Column(Float, default=25.0, nullable=False)
    max_retries = Column(Integer, default=2, nullable=False)
    is_enabled = Column(Boolean, default=True, nullable=False)
    updated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class CopilotSession(Base):
    """Multi-turn conversation session for FFC Shop Floor AI Copilot."""
    __tablename__ = "copilot_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), default="New Engineering Session", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False, index=True)

    messages = relationship(
        "CopilotMessage",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="CopilotMessage.id.asc()",
    )


class CopilotMessage(Base):
    """Individual message turn persisted for context-aware follow-up reasoning."""
    __tablename__ = "copilot_messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("copilot_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user, assistant
    content = Column(Text, nullable=False)
    provider_used = Column(String(50), nullable=True)
    model_used = Column(String(120), nullable=True)
    tokens_used = Column(Integer, nullable=True)
    latency_ms = Column(Integer, nullable=True)
    referenced_job_ids = Column(Text, nullable=True)  # JSON array of job IDs
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    session = relationship("CopilotSession", back_populates="messages")
