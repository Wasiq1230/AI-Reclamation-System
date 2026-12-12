import os
import warnings
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parent.parent

class Settings(BaseSettings):
    APP_NAME: str = "FFC Valve Reclamation Management System"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = os.getenv("APP_ENV", "development")
    API_PREFIX: str = "/api"

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./ffc_valves.db")

    # Security & Tokens
    SECRET_KEY: str = os.getenv("SECRET_KEY", "ffc_fabrication_shop_secret_key_2026_super_secure")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12  # 12 hours

    # Account Policies & Throttling
    ACCOUNT_APPROVAL_REQUIRED: bool = os.getenv("ACCOUNT_APPROVAL_REQUIRED", "false").lower() in ["true", "1", "yes"]
    MAX_LOGIN_ATTEMPTS: int = int(os.getenv("MAX_LOGIN_ATTEMPTS", "5"))
    LOCKOUT_MINUTES: int = int(os.getenv("LOCKOUT_MINUTES", "15"))
    RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "240"))
    AUTH_RATE_LIMIT_PER_MINUTE: int = int(os.getenv("AUTH_RATE_LIMIT_PER_MINUTE", "10"))
    MAX_UPLOAD_SIZE_BYTES: int = 15 * 1024 * 1024  # 15 MB

    # CORS configuration
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "*")

    @property
    def cors_origins_list(self) -> List[str]:
        if not self.CORS_ORIGINS or self.CORS_ORIGINS == "*":
            return ["*"]
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    # Storage Directories
    STORAGE_DIR: str = os.getenv("STORAGE_DIR", str(BASE_DIR / "storage"))
    CERTIFICATES_DIR: str = os.getenv("CERTIFICATES_DIR", str(BASE_DIR / "storage" / "certificates"))
    DOCUMENTS_DIR: str = os.getenv("DOCUMENTS_DIR", str(BASE_DIR / "storage" / "documents"))
    PHOTOS_DIR: str = os.getenv("PHOTOS_DIR", str(BASE_DIR / "storage" / "photos"))
    SCANS_DIR: str = os.getenv("SCANS_DIR", str(BASE_DIR / "storage" / "scans"))

    # Business Logic Defaults
    DEFAULT_VR_PREFIX: str = "FAB"
    DEFAULT_TRACKING_PREFIX: str = "FAB"
    DEFAULT_CERT_PREFIX: str = "CERT"
    FINANCIAL_TRACKING_ENABLED: bool = True

    # Email & SMS Provider Settings (Optional integration)
    EMAIL_FROM_ADDRESS: str = os.getenv("EMAIL_FROM_ADDRESS", "reclamations@ffc.com.pk")
    SMS_SENDER_ID: str = os.getenv("SMS_SENDER_ID", "FFC-VALVES")
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    ALERT_RECIPIENT_EMAILS: str = os.getenv("ALERT_RECIPIENT_EMAILS", "")
    ALERT_WEBHOOK_URL: str = os.getenv("ALERT_WEBHOOK_URL", "")

    # AI & Multimodal Vision Integration (Optional external LLM; local engines remain active without key)
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    GROQ_VISION_MODEL: str = os.getenv("GROQ_VISION_MODEL", "qwen/qwen3.8-27b")
    OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "")
    DEFAULT_LLM_PROVIDER: str = os.getenv("DEFAULT_LLM_PROVIDER", "groq")

    class Config:
        env_file = (str(BASE_DIR.parent / ".env"), ".env")
        extra = "allow"

settings = Settings()

# In production mode, ensure default secret key is not used
if settings.APP_ENV == "production" and settings.SECRET_KEY == "ffc_fabrication_shop_secret_key_2026_super_secure":
    warnings.warn(
        "CRITICAL SECURITY WARNING: Default SECRET_KEY is active in production environment! "
        "Set a unique SECRET_KEY in your .env or server environment.",
        RuntimeWarning,
        stacklevel=2
    )

# Ensure storage directories exist
os.makedirs(settings.STORAGE_DIR, exist_ok=True)
os.makedirs(settings.CERTIFICATES_DIR, exist_ok=True)
os.makedirs(settings.DOCUMENTS_DIR, exist_ok=True)
os.makedirs(settings.PHOTOS_DIR, exist_ok=True)
os.makedirs(settings.SCANS_DIR, exist_ok=True)
os.makedirs(os.path.join(settings.SCANS_DIR, "images"), exist_ok=True)
