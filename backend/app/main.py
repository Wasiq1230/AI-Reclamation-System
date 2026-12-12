import os
try:
    import onnxruntime  # Load ONNX Runtime before WinRT/winocr initializes COM on Windows
except ImportError:
    onnxruntime = None
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.config import settings
from backend.app.database import engine, Base
from backend.app.seed import seed_database
from backend.app.middleware.security import (
    SecurityHeadersMiddleware,
    RateLimitMiddleware,
    RequestSizeLimitMiddleware
)
from backend.app.routers import (
    auth,
    organization,
    jobs,
    technical,
    certificates,
    documents,
    reports,
    financials,
    audit,
    photos,
    automation,
    valve_scanner,
    settings as sys_settings
)

# Initialize database schema
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Enterprise Valve Reclamation Management System & Exact QF-003-05-307 ANNEXURE-III Certificate Digitization for FFC Fabrication Shop, Goth Machhi, Sadiqabad, Pakistan.",
    docs_url="/docs" if settings.APP_ENV != "production" else None,
    redoc_url="/redoc" if settings.APP_ENV != "production" else None
)

# Security & Performance Middlewares
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(RequestSizeLimitMiddleware)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Startup hook to automatically seed plants and initial accounts
@app.on_event("startup")
def on_startup():
    # Migrate any missing columns in existing SQLite tables
    try:
        from sqlalchemy import text
        with engine.connect() as conn:
            # Check reclamation_jobs columns
            cols = [r[1] for r in conn.execute(text("PRAGMA table_info(reclamation_jobs)")).fetchall()]
            if "operation_categories" not in cols:
                conn.execute(text("ALTER TABLE reclamation_jobs ADD COLUMN operation_categories TEXT"))
            new_job_cols = [
                ("wall_thickness_nominal_mm", "FLOAT"),
                ("wall_thickness_measured_mm", "FLOAT"),
                ("wall_thickness_loss_pct", "FLOAT"),
                ("seat_pitting_depth_mm", "FLOAT"),
                ("stem_runout_mm", "FLOAT"),
                ("leakage_severity", "VARCHAR(30) DEFAULT 'NONE'"),
                ("operating_temp_c", "FLOAT"),
                ("operating_pressure_psi", "FLOAT"),
                ("ai_priority_score", "FLOAT DEFAULT 35.0"),
                ("ai_priority_reasoning", "TEXT"),
                ("ai_recommended_operations", "TEXT"),
                ("ai_estimated_hours", "FLOAT"),
                ("ai_condemn_recommended", "BOOLEAN DEFAULT 0"),
                ("ai_condemn_reason", "TEXT"),
                ("ai_estimated_repair_cost", "FLOAT"),
                ("ai_new_valve_cost", "FLOAT"),
                ("auto_priority_enabled", "BOOLEAN DEFAULT 1"),
                ("ai_last_evaluated_at", "DATETIME"),
            ]
            for col_name, col_def in new_job_cols:
                if col_name not in cols:
                    conn.execute(text(f"ALTER TABLE reclamation_jobs ADD COLUMN {col_name} {col_def}"))

            # Check inspection_records, pressure_tests, and valve_photos columns
            insp_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(inspection_records)")).fetchall()]
            for col_name, col_def in [
                ("wall_thickness_measured_mm", "FLOAT"),
                ("seat_pitting_depth_mm", "FLOAT"),
                ("stem_runout_mm", "FLOAT"),
                ("leakage_severity", "VARCHAR(30)"),
                ("ai_severity_score", "FLOAT"),
            ]:
                if col_name not in insp_cols:
                    conn.execute(text(f"ALTER TABLE inspection_records ADD COLUMN {col_name} {col_def}"))

            pt_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(pressure_tests)")).fetchall()]
            for col_name, col_def in [
                ("required_standard_pressure", "FLOAT"),
                ("required_min_duration_minutes", "INTEGER"),
                ("measured_pressure_drop_psi", "FLOAT DEFAULT 0.0"),
                ("compliance_status", "VARCHAR(40)"),
                ("compliance_notes", "TEXT"),
            ]:
                if col_name not in pt_cols:
                    conn.execute(text(f"ALTER TABLE pressure_tests ADD COLUMN {col_name} {col_def}"))

            vp_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(valve_photos)")).fetchall()]
            for col_name, col_def in [
                ("ai_analysis_json", "TEXT"),
                ("ai_severity_score", "FLOAT"),
                ("ai_detected_defects", "TEXT"),
            ]:
                if col_name not in vp_cols:
                    conn.execute(text(f"ALTER TABLE valve_photos ADD COLUMN {col_name} {col_def}"))

            # Check certificates columns
            cert_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(certificates)")).fetchall()]
            if "gate_disc_plug_stellited" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN gate_disc_plug_stellited BOOLEAN DEFAULT 0"))
            if "gate_disc_plug_machined" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN gate_disc_plug_machined BOOLEAN DEFAULT 0"))
            if "gate_disc_plug_lapped" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN gate_disc_plug_lapped BOOLEAN DEFAULT 0"))
            if "gland_packing_specification" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN gland_packing_specification VARCHAR(255)"))
            if "bonnet_gasket_specification" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN bonnet_gasket_specification VARCHAR(255)"))
            if "special_note" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN special_note TEXT"))
            if "digital_signature" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN digital_signature TEXT"))
            if "digital_signature_date" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN digital_signature_date DATETIME"))
            if "signed_by_name" not in cert_cols:
                conn.execute(text("ALTER TABLE certificates ADD COLUMN signed_by_name VARCHAR(100)"))

            # Sync stale single-column unique index on certificates.certificate_number with (certificate_number, revision_number)
            cert_indexes = conn.execute(text("PRAGMA index_list(certificates)")).fetchall()
            for idx_row in cert_indexes:
                if idx_row[1] == "ix_certificates_certificate_number" and idx_row[2] == 1:
                    conn.execute(text("DROP INDEX ix_certificates_certificate_number"))
                    conn.execute(text("CREATE INDEX ix_certificates_certificate_number ON certificates (certificate_number)"))
                    conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_cert_number_revision ON certificates (certificate_number, revision_number)"))
                    break

            # Check work_entries columns
            we_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(work_entries)")).fetchall()]
            if "operation_categories" not in we_cols:
                conn.execute(text("ALTER TABLE work_entries ADD COLUMN operation_categories TEXT"))

            # Check users columns for Phone Auth, Verification, Lockout
            user_cols = [r[1] for r in conn.execute(text("PRAGMA table_info(users)")).fetchall()]
            if "phone_number" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone_number VARCHAR(30)"))
            if "is_phone_verified" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN is_phone_verified BOOLEAN DEFAULT 0"))
            if "is_email_verified" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN is_email_verified BOOLEAN DEFAULT 0"))
            if "account_status" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN account_status VARCHAR(30) DEFAULT 'active'"))
            if "email_verification_token" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN email_verification_token VARCHAR(255)"))
            if "email_verification_expires_at" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN email_verification_expires_at DATETIME"))
            if "phone_otp_code" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone_otp_code VARCHAR(10)"))
            if "phone_otp_expires_at" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone_otp_expires_at DATETIME"))
            if "phone_otp_attempts" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone_otp_attempts INTEGER DEFAULT 0"))
            if "password_reset_token" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN password_reset_token VARCHAR(255)"))
            if "password_reset_expires_at" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN password_reset_expires_at DATETIME"))
            if "password_reset_otp" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN password_reset_otp VARCHAR(10)"))
            if "password_reset_otp_expires_at" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN password_reset_otp_expires_at DATETIME"))
            if "failed_login_attempts" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER DEFAULT 0"))
            if "locked_until" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN locked_until DATETIME"))

            conn.commit()
    except Exception as e:
        print("Schema auto-migration notice:", e)

    seed_database()

    if not os.getenv("PYTEST_CURRENT_TEST"):
        try:
            from backend.app.database import SessionLocal
            from backend.app.seed_snapshot_loader import seed_demo_snapshot
            with SessionLocal() as db:
                if seed_demo_snapshot(db):
                    print("Restored workshop snapshot dataset (jobs, certificates, tests, photos).")
        except Exception as e:
            print("Snapshot restore notice:", e)

    # Backfill AI priority scores for pre-existing jobs if not yet evaluated
    try:
        from backend.app.database import SessionLocal
        from backend.app.models.job import ReclamationJob
        from backend.app.services.ai_engine import apply_ai_to_job
        with SessionLocal() as db:
            unevaluated = db.query(ReclamationJob).filter(ReclamationJob.ai_last_evaluated_at.is_(None)).all()
            if unevaluated:
                for j in unevaluated:
                    apply_ai_to_job(j, db=db, respect_manual_priority=True, use_llm=False)
                db.commit()
    except Exception as e:
        print("AI backfill notice:", e)

# Health Checks
@app.get("/health", tags=["Health"])
@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "location": "Fabrication Shop, Goth Machhi, FFC",
        "database": "connected"
    }

# Register Routers
app.include_router(auth.router, prefix=settings.API_PREFIX)
app.include_router(organization.router, prefix=settings.API_PREFIX)
app.include_router(jobs.router, prefix=settings.API_PREFIX)
app.include_router(technical.router, prefix=settings.API_PREFIX)
app.include_router(certificates.router, prefix=settings.API_PREFIX)
app.include_router(documents.router, prefix=settings.API_PREFIX)
app.include_router(reports.router, prefix=settings.API_PREFIX)
app.include_router(financials.router, prefix=settings.API_PREFIX)
app.include_router(audit.router, prefix=settings.API_PREFIX)
app.include_router(photos.router, prefix=settings.API_PREFIX)
app.include_router(automation.router, prefix=settings.API_PREFIX)
app.include_router(valve_scanner.router, prefix=settings.API_PREFIX)
app.include_router(sys_settings.router, prefix=settings.API_PREFIX)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="127.0.0.1", port=8000, reload=True)
