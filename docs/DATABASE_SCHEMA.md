# Database Schema Reference — AI Reclamation System

Database engine supports **SQLite** (with `WAL` mode and foreign-key enforcement in local/pilot environments) and **PostgreSQL 16** (Docker Compose & cloud production). Managed via SQLAlchemy `2.0` ORM (`backend/app/models/`) with automatic column migration checks at startup (`backend/app/main.py`).

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ reclamation_jobs : creates_or_assigned
    plants ||--o{ departments : contains
    plants ||--o{ reclamation_jobs : originates
    departments ||--o{ reclamation_jobs : owns
    external_customers ||--o{ reclamation_jobs : submits

    reclamation_jobs ||--o{ status_history : tracks
    reclamation_jobs ||--o{ job_assignments : assigns
    reclamation_jobs ||--o{ inspection_records : undergoes
    reclamation_jobs ||--o{ work_entries : logs
    reclamation_jobs ||--o{ materials_parts : consumes
    reclamation_jobs ||--o{ pressure_tests : tests
    reclamation_jobs ||--o{ valve_photos : documents
    reclamation_jobs ||--o{ certificates : produces
    reclamation_jobs ||--o{ document_attachments : stores
    reclamation_jobs ||--o| financial_records : bills
    reclamation_jobs ||--o{ alert_notifications : triggers

    certificates ||--o{ certificates : revises
    copilot_sessions ||--o{ copilot_messages : contains
    users ||--o{ copilot_sessions : owns
    users ||--o{ audit_logs : recorded_in
    users ||--o{ system_ai_config : configures
```

---

## 2. Core Tables & Columns (23 Verified Tables)

### Organization & Identity

| Table | Key Columns | Relationships | Purpose |
|---|---|---|---|
| `users` (`25 cols`) | `id` (PK), `username` (Unique), `email` (Unique), `full_name`, `p_number`, `hashed_password`, `role`, `is_active`, `phone_number`, `is_phone_verified`, `is_email_verified`, `account_status`, verification/OTP tokens, `failed_login_attempts`, `locked_until` | Linked by `reclamation_jobs`, `certificates`, `audit_logs`, `copilot_sessions`, `system_ai_config` | Staff accounts, RBAC roles (`admin`, `fab_shop`, `technician`, `inspector`, `viewer`), phone/email verification, lockout protection. |
| `plants` (`6 cols`) | `id` (PK), `name`, `code` (`PLANT_1`, `PLANT_2`), `description`, `is_active` | Has many `departments`, `reclamation_jobs` | FFC manufacturing plants. |
| `departments` (`7 cols`) | `id` (PK), `plant_id` (FK -> `plants.id`), `name`, `code`, `description`, `is_active` | Belongs to `plants`; links to `reclamation_jobs`, `valve_photos` | Operating units (`P1_AMM`, `P1_UREA`, `P1_UTL`, `P1_MACH`, `P2_AMM`, `P2_UREA`, `P2_MACH`). |
| `external_customers` (`12 cols`) | `id` (PK), `customer_name`, `plant_facility_name`, `department_operating_area`, `contact_person`, `phone`, `email`, `address`, `reference_number`, `is_active` | Has many `reclamation_jobs` | Third-party corporate reclamation clients isolated from FFC internal hierarchies. |

### Reclamation Core & Workflow Lifecycle

| Table | Key Columns | Relationships | Purpose |
|---|---|---|---|
| `reclamation_jobs` (`54 cols`) | `id` (PK), `tracking_id` (`FAB-YYYY-XXXXXX`, Unique), `source`, `plant_id` (FK), `department_id` (FK), `external_customer_id` (FK), `notification_no`, `work_order_ref`, `priority`, `status`, `valve_serial_no`, `valve_tag_no`, `valve_description`, `valve_type`, `manufacturer`, `model`, `size`, `pressure_rating`, `valve_quantity`, `valve_material`, measurement fields (`wall_thickness_*`, `seat_pitting_depth_mm`, `stem_runout_mm`, `leakage_severity`, `operating_temp_c`, `operating_pressure_psi`), AI telemetry (`ai_priority_score`, `ai_priority_reasoning`, `ai_recommended_operations`, `ai_estimated_hours`, `ai_condemn_recommended`, `ai_estimated_repair_cost`, `ai_new_valve_cost`) | Links to `plants`, `departments`, `external_customers`, `users`, and all child operational records | Master entity representing every valve reclamation work order. |
| `status_history` (`7 cols`) | `id` (PK), `job_id` (FK), `previous_status`, `new_status`, `changed_by_id` (FK -> `users.id`), `timestamp`, `reason` | Child of `reclamation_jobs` | Immutable timeline of all 13 workflow stage transitions. |
| `job_assignments` (`6 cols`) | `id` (PK), `job_id` (FK), `user_id` (FK), `role_in_job`, `assigned_at`, `assigned_by_id` (FK) | Child of `reclamation_jobs` | Historical record of technician and inspector allocations. |

### Inspection, Workshop Execution, Evidence & QA Testing

| Table | Key Columns | Relationships | Purpose |
|---|---|---|---|
| `inspection_records` (`17 cols`) | `id` (PK), `job_id` (FK), `inspection_type`, `reported_problem`, `observed_damage`, `initial_condition`, `findings`, `recommended_work`, `wall_thickness_measured_mm`, `seat_pitting_depth_mm`, `stem_runout_mm`, `leakage_severity`, `ai_severity_score`, `inspector_id` (FK) | Child of `reclamation_jobs` | Technical inspection & dismantling assessments. |
| `work_entries` (`11 cols`) | `id` (PK), `job_id` (FK), `operation_type`, `operation_categories`, `details`, `technician_id` (FK), `technician_name`, `hours_spent`, `operation_date`, `remarks` | Child of `reclamation_jobs` | Shop-floor labor, machining, stelliting, and lapping logs. |
| `materials_parts` (`10 cols`) | `id` (PK), `job_id` (FK), `part_name`, `description`, `warehouse_code`, `quantity`, `unit`, `status`, `remarks` | Child of `reclamation_jobs` | Spare parts & consumables requested/fitted (manual or AI-predicted). |
| `pressure_tests` (`19 cols`) | `id` (PK), `job_id` (FK), `test_category`, `test_method` (HYDRO / PNEUMATIC), `test_pressure`, `pressure_unit`, `actual_result`, `test_duration_minutes`, `required_standard_pressure`, `required_min_duration_minutes`, `measured_pressure_drop_psi`, `compliance_status`, `compliance_notes`, `inspector_id` (FK), `witness_name` | Child of `reclamation_jobs` | Upstream Seat, Downstream Seat, and Body Shell hydrostatic/pneumatic tests validated against API 598 / ASME B16.34. |
| `valve_photos` (`20 cols`) | `id` (PK), `job_id` (FK), `stage` (`BEFORE` / `AFTER`), `title`, `work_description`, `performed_by_id` (FK), `department_id` (FK), `file_name`, `file_path`, `image_data_url`, `ai_analysis_json`, `ai_severity_score`, `ai_detected_defects` | Child of `reclamation_jobs` | Dual disk + Data URL Before/After visual work evidence and CV defect scores. |
| `document_attachments` (`10 cols`) | `id` (PK), `job_id` (FK), `file_name`, `file_path`, `file_size`, `content_type`, `document_category`, `description`, `uploaded_by_id` (FK) | Child of `reclamation_jobs` | Scanned certificates, gate passes, purchase orders, and supporting docs. |

### Certification (`QF-003-05-307`) & Financials

| Table | Key Columns | Relationships | Purpose |
|---|---|---|---|
| `certificates` (`73 cols`) | `id` (PK), `certificate_number` (`CERT-YYYY-XXXXXX`), `job_id` (FK), `form_title`, `form_reference` (`QF-003-05-307`), `annexure` (`ANNEXURE-III`), sections 01–09 booleans & warehouse specs (`body_seat_*`, `gate_disc_plug_*`, `back_seat_*`, `stem_*`, `gland_packing_*`, `bonnet_gasket_*`, `seat_test_us_*`, `seat_test_ds_*`, `body_test_*`, `ends_*`), `reclaimed_by_*`, `checked_by_*`, `witness_*`, `special_note`, `digital_signature`, `status`, `revision_number`, `parent_certificate_id` (FK self), `pdf_path` | Child of `reclamation_jobs`, self-referential revisions | Full digital representation of FFC Form QF-003-05-307 with revision control (`uq_cert_number_revision`). |
| `financial_records` (`15 cols`) | `id` (PK), `job_id` (FK -> `reclamation_jobs.id`), `quoted_charges`, `approved_charges`, `actual_charges`, `currency`, `invoice_number`, `payments_received`, `outstanding_balance` | 1:1 with `reclamation_jobs` | Exact fixed-point decimal (`Numeric(12, 2)`) reclamation billing & payment records. |

### System Governance, Audit & AI Telemetry

| Table | Key Columns | Purpose |
|---|---|---|
| `sequence_counters` (`4 cols`) | `id` (PK), `prefix`, `year`, `current_value` | Atomic yearly sequence counters for `FAB-YYYY-XXXXXX` and `CERT-YYYY-XXXXXX`. |
| `audit_logs` (`9 cols`) | `id` (PK), `user_id` (FK), `username`, `action`, `entity_name`, `entity_id`, `details`, `ip_address`, `timestamp` | Append-only immutable trail for compliance and governance. |
| `alert_notifications` (`13 cols`) | `id` (PK), `job_id` (FK), `tracking_id`, `alert_type`, `severity`, `title`, `message`, `is_acknowledged`, `acknowledged_by_id` (FK) | Real-time triage, overdue, and condemn safety alerts. |
| `system_ai_config` (`11 cols`) | `id` (PK), `provider`, `model_name`, `api_key_encrypted`, `base_url`, `temperature`, `timeout_seconds`, `max_retries`, `is_enabled`, `updated_by_id` (FK) | Admin-managed runtime LLM settings with Fernet encryption at rest. |
| `copilot_sessions` (`5 cols`) | `id` (PK), `user_id` (FK), `title`, `created_at`, `updated_at` | Persistent conversation threads for the Shop Engineering Copilot. |
| `copilot_messages` (`10 cols`) | `id` (PK), `session_id` (FK), `role`, `content`, `provider_used`, `model_used`, `tokens_used`, `latency_ms`, `referenced_job_ids` | Multi-turn Copilot messages & telemetry metadata. |

---

## 3. Workflow State Machine (`13 Statuses`)

`RECEIVED` -> `REGISTERED` -> `INSPECTION_IN_PROGRESS` -> `AWAITING_APPROVAL_PARTS` -> `RECLAMATION_IN_PROGRESS` -> `TESTING_QUALITY_INSPECTION` -> `REWORK_REQUIRED` / `COMPLETED` -> `CERTIFICATE_ISSUED` -> `READY_FOR_DELIVERY` -> `DELIVERED` *(plus exception states `ON_HOLD`, `CANCELLED`)*.
