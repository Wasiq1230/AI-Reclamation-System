"""Idempotent sanitized industrial dataset & storage loader for empty/fresh deployments."""

import base64
import json
import os
from datetime import date, datetime
from typing import Any, Dict

from sqlalchemy import Boolean, Date, DateTime
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models.audit import SequenceCounter
from backend.app.models.automation import CopilotMessage, CopilotSession
from backend.app.models.certificate import Certificate
from backend.app.models.document import DocumentAttachment
from backend.app.models.job import ReclamationJob, StatusHistory
from backend.app.models.organization import Department, ExternalCustomer, Plant
from backend.app.models.technical import (
    InspectionRecord,
    MaterialPart,
    PressureTest,
    ValvePhoto,
    WorkEntry,
)
from backend.app.models.user import User

ASSETS_DIR = os.path.join(os.path.dirname(__file__), "seed_assets")
SNAPSHOT_FILE = os.path.join(ASSETS_DIR, "seed_snapshot.json")

_SEED_USERNAMES_BY_OLD_ID = {
    1: "admin",
    2: "fab_staff",
    3: "technician1",
    4: "inspector1",
    5: "viewer1",
}


def _coerce_row(model_cls: Any, raw: Dict[str, Any], skip_keys: set[str]) -> Dict[str, Any]:
    """Convert serialized JSON fields into SQLAlchemy column types for the given model."""
    cols = {c.name: c for c in model_cls.__table__.columns}
    cleaned: Dict[str, Any] = {}
    for k, v in raw.items():
        if k in skip_keys or k not in cols:
            continue
        col_type = cols[k].type
        if v is None:
            cleaned[k] = None
        elif isinstance(col_type, DateTime) and isinstance(v, str):
            cleaned[k] = datetime.fromisoformat(v)
        elif isinstance(col_type, Date) and isinstance(v, str):
            cleaned[k] = date.fromisoformat(v[:10])
        elif isinstance(col_type, Boolean):
            cleaned[k] = bool(v)
        else:
            cleaned[k] = v
    return cleaned


def _resolve_user(old_uid: Any, user_map: Dict[int, int], fallback_id: int) -> Any:
    if old_uid is None:
        return None
    return user_map.get(int(old_uid), fallback_id)


def seed_demo_snapshot(db: Session) -> bool:
    """Populate initial FFC workshop jobs, certificates, tests, and photos when DB has zero jobs."""
    if db.query(ReclamationJob).count() > 0 or not os.path.exists(SNAPSHOT_FILE):
        return False

    with open(SNAPSHOT_FILE, "r", encoding="utf-8") as fh:
        data = json.load(fh)

    users_by_name = {u.username: u.id for u in db.query(User).all()}
    admin_id = users_by_name.get("admin") or next(iter(users_by_name.values()), 1)
    user_map = {
        old_id: users_by_name.get(uname, admin_id)
        for old_id, uname in _SEED_USERNAMES_BY_OLD_ID.items()
    }
    plant_by_code = {p.code: p.id for p in db.query(Plant).all()}
    dept_by_code = {d.code: d.id for d in db.query(Department).all()}
    ext_by_name = {e.customer_name: e.id for e in db.query(ExternalCustomer).all()}

    # 1. Sequence counters
    for sc in data.get("sequence_counters", []):
        existing_sc = (
            db.query(SequenceCounter)
            .filter(SequenceCounter.prefix == sc["prefix"], SequenceCounter.year == sc["year"])
            .first()
        )
        if existing_sc:
            existing_sc.current_value = max(existing_sc.current_value, sc["current_value"])
        else:
            db.add(SequenceCounter(prefix=sc["prefix"], year=sc["year"], current_value=sc["current_value"]))
    db.flush()

    # 2. Reclamation Jobs
    job_id_map: Dict[int, int] = {}
    for raw_j in data.get("reclamation_jobs", []):
        old_jid = raw_j["id"]
        fields = _coerce_row(
            ReclamationJob,
            raw_j,
            {"id", "plant_code", "department_code", "external_customer_name"},
        )
        fields["plant_id"] = plant_by_code.get(raw_j.get("plant_code"), fields.get("plant_id"))
        fields["department_id"] = dept_by_code.get(raw_j.get("department_code"), fields.get("department_id"))
        if raw_j.get("external_customer_name"):
            fields["external_customer_id"] = ext_by_name.get(raw_j["external_customer_name"])
        fields["assigned_technician_id"] = _resolve_user(raw_j.get("assigned_technician_id"), user_map, admin_id)
        fields["created_by_id"] = _resolve_user(raw_j.get("created_by_id"), user_map, admin_id)
        job_obj = ReclamationJob(**fields)
        db.add(job_obj)
        db.flush()
        job_id_map[old_jid] = job_obj.id

    # 3. Child technical, audit history, and financial-source rows
    for raw_r in data.get("inspection_records", []):
        fields = _coerce_row(InspectionRecord, raw_r, {"id"})
        fields["job_id"] = job_id_map[raw_r["job_id"]]
        fields["inspector_id"] = _resolve_user(raw_r.get("inspector_id"), user_map, admin_id)
        db.add(InspectionRecord(**fields))

    for raw_pt in data.get("pressure_tests", []):
        fields = _coerce_row(PressureTest, raw_pt, {"id"})
        fields["job_id"] = job_id_map[raw_pt["job_id"]]
        fields["inspector_id"] = _resolve_user(raw_pt.get("inspector_id"), user_map, admin_id)
        db.add(PressureTest(**fields))

    for raw_m in data.get("materials_parts", []):
        fields = _coerce_row(MaterialPart, raw_m, {"id"})
        fields["job_id"] = job_id_map[raw_m["job_id"]]
        db.add(MaterialPart(**fields))

    for raw_w in data.get("work_entries", []):
        fields = _coerce_row(WorkEntry, raw_w, {"id"})
        fields["job_id"] = job_id_map[raw_w["job_id"]]
        fields["technician_id"] = _resolve_user(raw_w.get("technician_id"), user_map, admin_id)
        db.add(WorkEntry(**fields))

    for raw_sh in data.get("status_history", []):
        fields = _coerce_row(StatusHistory, raw_sh, {"id"})
        fields["job_id"] = job_id_map[raw_sh["job_id"]]
        fields["changed_by_id"] = _resolve_user(raw_sh.get("changed_by_id"), user_map, admin_id)
        db.add(StatusHistory(**fields))

    # 4. Certificates (PDF generated lazily on first download via /api/certificates/{id}/pdf)
    cert_id_map: Dict[int, int] = {}
    for raw_c in data.get("certificates", []):
        old_cid = raw_c["id"]
        fields = _coerce_row(Certificate, raw_c, {"id"})
        fields["job_id"] = job_id_map[raw_c["job_id"]]
        fields["created_by_id"] = _resolve_user(raw_c.get("created_by_id"), user_map, admin_id)
        fields["approved_by_id"] = _resolve_user(raw_c.get("approved_by_id"), user_map, admin_id)
        fields["issued_by_id"] = _resolve_user(raw_c.get("issued_by_id"), user_map, admin_id)
        if raw_c.get("parent_certificate_id"):
            fields["parent_certificate_id"] = cert_id_map.get(raw_c["parent_certificate_id"])
        cert_obj = Certificate(**fields)
        db.add(cert_obj)
        db.flush()
        cert_id_map[old_cid] = cert_obj.id

    # 5. Valve Photos (rehydrate JPEG file in PHOTOS_DIR + base64 image_data_url)
    os.makedirs(settings.PHOTOS_DIR, exist_ok=True)
    for raw_p in data.get("valve_photos", []):
        fields = _coerce_row(ValvePhoto, raw_p, {"id", "asset_rel", "department_code"})
        fields["job_id"] = job_id_map[raw_p["job_id"]]
        fields["performed_by_id"] = _resolve_user(raw_p.get("performed_by_id"), user_map, admin_id)
        fields["uploaded_by_id"] = _resolve_user(raw_p.get("uploaded_by_id"), user_map, admin_id)
        fields["department_id"] = dept_by_code.get(raw_p.get("department_code"), fields.get("department_id"))

        asset_rel = raw_p.get("asset_rel")
        if asset_rel:
            src_asset = os.path.join(ASSETS_DIR, asset_rel)
            if os.path.exists(src_asset):
                with open(src_asset, "rb") as afh:
                    raw_img = afh.read()
                dest_name = f"seed_{os.path.basename(src_asset)}"
                dest_path = os.path.abspath(os.path.join(settings.PHOTOS_DIR, dest_name))
                with open(dest_path, "wb") as dfh:
                    dfh.write(raw_img)
                fields["file_path"] = dest_path
                fields["file_size"] = len(raw_img)
                fields["image_data_url"] = f"data:image/jpeg;base64,{base64.b64encode(raw_img).decode('ascii')}"
        db.add(ValvePhoto(**fields))

    # 6. Scanned Document Attachments
    os.makedirs(settings.DOCUMENTS_DIR, exist_ok=True)
    for raw_d in data.get("document_attachments", []):
        fields = _coerce_row(DocumentAttachment, raw_d, {"id", "asset_rel"})
        fields["job_id"] = job_id_map[raw_d["job_id"]]
        fields["uploaded_by_id"] = _resolve_user(raw_d.get("uploaded_by_id"), user_map, admin_id)

        asset_rel = raw_d.get("asset_rel")
        if asset_rel:
            src_doc = os.path.join(ASSETS_DIR, asset_rel)
            if os.path.exists(src_doc):
                dest_path = os.path.abspath(os.path.join(settings.DOCUMENTS_DIR, os.path.basename(src_doc)))
                with open(src_doc, "rb") as afh, open(dest_path, "wb") as dfh:
                    content = afh.read()
                    dfh.write(content)
                fields["file_path"] = dest_path
                fields["file_size"] = len(content)
        db.add(DocumentAttachment(**fields))

    # 7. Engineering Copilot History
    sess_id_map: Dict[int, int] = {}
    for raw_s in data.get("copilot_sessions", []):
        old_sid = raw_s["id"]
        fields = _coerce_row(CopilotSession, raw_s, {"id"})
        fields["user_id"] = _resolve_user(raw_s.get("user_id"), user_map, admin_id)
        s_obj = CopilotSession(**fields)
        db.add(s_obj)
        db.flush()
        sess_id_map[old_sid] = s_obj.id

    for raw_m in data.get("copilot_messages", []):
        if raw_m["session_id"] not in sess_id_map:
            continue
        fields = _coerce_row(CopilotMessage, raw_m, {"id"})
        fields["session_id"] = sess_id_map[raw_m["session_id"]]
        db.add(CopilotMessage(**fields))

    db.commit()
    return True
