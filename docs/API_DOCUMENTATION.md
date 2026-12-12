# API Documentation Overview — AI Reclamation System

All backend endpoints are served under `/api` (except root `/health`) with OpenAPI documentation available at `/docs` and `/redoc` in non-production environments. Every endpoint other than `/health`, `/api/health`, login, register, password recovery, and verification endpoints enforces valid Bearer JWT authentication and RBAC authorization.

**Total Verified API Routes:** **89 endpoints** across 14 resource modules.

---

## 1. Health & Connectivity (`2 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `GET` | `/health` | Basic backend availability & database probe | Public |
| `GET` | `/api/health` | API-prefixed health check (used for cold-boot warmup & keep-alive cron) | Public |

## 2. Authentication & User Governance (`16 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `POST` | `/api/auth/login` | Authenticate via Username, Email, or E.164 Phone Number + password | Public (Rate Limited) |
| `POST` | `/api/auth/register` | Employee account self-registration with password complexity check | Public (Rate Limited) |
| `POST` | `/api/auth/verify-email` | Verify registration email token | Public |
| `POST` | `/api/auth/verify-phone-otp` | Verify 6-digit phone OTP | Public |
| `POST` | `/api/auth/resend-verification` | Re-issue OTP / verification challenge | Public |
| `POST` | `/api/auth/forgot-password` | Request password reset OTP / token | Public |
| `POST` | `/api/auth/reset-password` | Reset password via phone OTP | Public |
| `POST` | `/api/auth/reset-password-token` | Reset password via token | Public |
| `POST` | `/api/auth/oauth-login` | OAuth provider login stub/validation | Public |
| `GET` | `/api/auth/me` | Retrieve current user profile & role | Authenticated |
| `PUT` | `/api/auth/me` | Update current user profile details | Authenticated |
| `POST` | `/api/auth/change-password` | Change password with current password check | Authenticated |
| `GET` | `/api/auth/users` | List all system personnel accounts | `admin` / privileged |
| `POST` | `/api/auth/users` | Provision user account directly | `admin` |
| `PUT` | `/api/auth/users/{user_id}` | Update staff role, details, or P.No | `admin` |
| `PUT` | `/api/auth/users/{user_id}/status` | Approve, suspend, or activate user account | `admin` |

## 3. Plants, Departments & External Customers (`7 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `GET` | `/api/org/plants` | List internal plants (`PLANT_1`, `PLANT_2`) | Authenticated |
| `GET` | `/api/org/departments` | List departments (optionally filtered by `plant_id`) | Authenticated |
| `GET` | `/api/org/validate-association` | Enforce strict Plant <-> Department hierarchy rules (`Utilities` only Plant 1) | Authenticated |
| `GET` | `/api/org/customers` | List external corporate customers | Authenticated |
| `POST` | `/api/org/customers` | Register external client account | Authenticated (`admin` / `fab_shop`) |
| `PUT` | `/api/org/customers/{cust_id}` | Edit external customer details | Authenticated |
| `DELETE` | `/api/org/customers/{cust_id}` | Deactivate external customer | `admin` |

## 4. Reclamation Jobs & Exports (`8 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `GET` | `/api/jobs` | Paginated register supporting `search`, `source`, `status`, `priority`, `sort_by=ai_priority|newest`, and `queue_rank` | Authenticated |
| `POST` | `/api/jobs` | Create job, allocate atomic `FAB-YYYY-XXXXXX` ID, compute AI triage score & generate alerts | `admin`, `fab_shop`, `technician`, `inspector` |
| `GET` | `/api/jobs/{job_id}` | Retrieve full job dossier with children (`inspections`, `work_entries`, `materials`, `pressure_tests`, `photos`, `certificates`, `financials`) | Authenticated |
| `PUT` | `/api/jobs/{job_id}` | Update job specifications/measurements and recompute AI triage | Authorized roles |
| `DELETE` | `/api/jobs/{job_id}` | Archive or hard-delete job (admin controlled) | `admin`, `fab_shop` |
| `POST` | `/api/jobs/{job_id}/status` | Transition status across the 13-stage workflow with immutable `StatusHistory` log | Authorized roles |
| `GET` | `/api/jobs/export/csv` | Export filtered jobs ledger as RFC 4180 CSV | Authenticated |
| `GET` | `/api/jobs/export/excel` | Export formatted Excel workbook (`.xlsx`) via OpenPyXL | Authenticated |

## 5. Technical Operations & Hydro Testing (`4 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `POST` | `/api/jobs/{job_id}/inspections` | Log inspection findings + measurements (updates AI severity score) | Authorized roles |
| `POST` | `/api/jobs/{job_id}/work-entries` | Log machining/stelliting/lapping operation & hours | Authorized roles |
| `POST` | `/api/jobs/{job_id}/materials` | Log spare part / warehouse item consumption | Authorized roles |
| `POST` | `/api/jobs/{job_id}/tests` | Record Body Shell, U/S Seat, D/S Seat pressure test with automatic API 598 / ASME B16.34 compliance calculation | `admin`, `inspector`, `fab_shop` |

## 6. Certificates & Optical Certificate Scanner (`11 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `GET` | `/api/certificates` | List & search certificates (`CERT-YYYY-XXXXXX`) | Authenticated |
| `POST` | `/api/certificates/from-job/{job_id}` | Generate draft Form QF-003-05-307 certificate from job & tests | Authorized roles |
| `GET` | `/api/certificates/{cert_id}` | Fetch certificate detail | Authenticated |
| `PUT` | `/api/certificates/{cert_id}` | Save sections 01–09, special notes, and digital signature | Authorized roles |
| `POST` | `/api/certificates/{cert_id}/submit` | Submit draft for QA review (`AWAITING_REVIEW`) | Authorized roles |
| `POST` | `/api/certificates/{cert_id}/approve` | QA approval (`APPROVED`) | `admin`, `inspector` |
| `POST` | `/api/certificates/{cert_id}/issue` | Officially issue certificate (`ISSUED`) & sync parent job status | `admin`, `inspector`, `fab_shop` |
| `POST` | `/api/certificates/{cert_id}/revise` | Fork numbered revision (`Rev 1`, `Rev 2`, ...) linked via `parent_certificate_id` | Authorized roles |
| `GET` | `/api/certificates/{cert_id}/pdf` | Stream crisp vector A4 ReportLab PDF (`QF-003-05-307`) | Authenticated |
| `POST` | `/api/certificates/scan-extract` | Optical OCR extraction (`WinOCR` + multimodal Vision LLM) for Form QF-003-05-307 slips | Authenticated |
| `POST` | `/api/certificates/scan-and-register` | Auto-create job + certificate + document attachment from scanned form | Authorized roles |

## 7. AI Live Valve Scanner (`8 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `POST` | `/api/valve-scanner/analyze` | Run OpenCV contour/nameplate detection, RapidOCR/WinOCR + Vision LLM extraction, DB matching, and Form QF-003 mapping | Authenticated |
| `POST` | `/api/valve-scanner/verify-remap` | Recompute QF-003 mappings and missing-field audit after user verification edits | Authenticated |
| `POST` | `/api/valve-scanner/register-job` | Register new `ReclamationJob` from verified scan evidence | Authorized roles |
| `POST` | `/api/valve-scanner/generate-certificate` | Auto-fill Form QF-003-05-307 certificate draft/issue from verified scan + job data | Authorized roles |
| `POST` | `/api/valve-scanner/attach-photo` | Save scanned capture as `BEFORE`/`AFTER` evidence photo | Authorized roles |
| `POST` | `/api/valve-scanner/compare-evidence` | Visible pixel/surface restoration comparison between Before and After evidence | Authenticated |
| `GET` | `/api/valve-scanner/history` | List persisted AI valve scan artifacts | Authenticated |
| `GET` | `/api/valve-scanner/scans/{scan_id}` | Inspect single scan record & provenance metadata | Authenticated |

## 8. AI Automation, Copilot & Alerts (`20 Endpoints`)
| Method | Path | Description | Auth |
|---|---|---|---|
| `GET` | `/api/automation/status` | Active automation engines & LLM provider readiness | Authenticated |
| `GET` | `/api/automation/ai-config` | View active AI provider settings (masked key) | `admin` |
| `PUT` | `/api/automation/ai-config` | Configure Groq/Gemini/OpenAI/OpenRouter/Ollama with Fernet encryption | `admin` |
| `POST` | `/api/automation/ai-config/test` | Live provider ping & model validation | `admin` |
| `GET` | `/api/automation/analytics` | Priority distribution, ROI savings, hydro pass rate, condemn flags, technician load | Authenticated |
| `POST` | `/api/automation/preview-priority` | Live preview risk score, recommended ops, and condemn status during intake | Authenticated |
| `POST` | `/api/automation/reprioritize-all` | Batch recalculate priority queue + optional auto-assignment | `admin`, `fab_shop` |
| `POST` | `/api/automation/jobs/{job_id}/auto-assign` | Assign optimal machinist based on live load index | Authorized roles |
| `POST` | `/api/automation/jobs/{job_id}/auto-parts` | Predict & attach spare parts (`MaterialsPart`) from service & measurements | Authorized roles |
| `POST` | `/api/automation/parse-voice-intake` | Natural language / dictated intake text -> structured job JSON | Authenticated |
| `POST` | `/api/automation/copilot` | Non-streaming Shop Engineering Copilot query | Authenticated |
| `POST` | `/api/automation/copilot/stream` | Streaming Server-Sent Events (SSE) Copilot with DB context retrieval | Authenticated |
| `GET/DELETE` | `/api/automation/copilot/sessions*` | Manage multi-turn Copilot conversation history | Authenticated |
| `GET` | `/api/automation/standards-preview` | Interactive ASME B16.34 CWP & API 598 pressure calculator | Authenticated |
| `GET/POST` | `/api/automation/alerts*` | Fetch and acknowledge safety/triage/condemn notifications | Authenticated |
| `POST` | `/api/automation/photos/{photo_id}/analyze` | Trigger computer vision corrosion/pitting scoring on stored valve photo | Authorized roles |

## 9. Photos, Documents, Financials, Reports, Audit & Settings (`17 Endpoints`)
- **Photos (`5`):** `POST /api/jobs/{job_id}/photos`, `GET /api/jobs/{job_id}/photos`, `GET /api/photos`, `GET /api/photos/{photo_id}/file`, `DELETE /api/photos/{photo_id}`
- **Documents (`2`):** `POST /api/documents/upload/{job_id}`, `GET /api/documents/download/{doc_id}`
- **Financial Records (`7`):** `GET/POST /api/financials`, `GET /api/financials/available-jobs`, `GET/PUT /api/financials/job/{job_id}`, `PUT/DELETE /api/financials/{record_id}` (`admin` / `viewer` protected totals)
- **Reports & Analytics (`1`):** `GET /api/reports/dashboard` (live SQL KPI aggregations across Plant 1, Plant 2, External clients, financial summaries)
- **Audit Trail (`1`):** `GET /api/audit` (`admin`-only paginated activity ledger)
- **System Settings (`2`):** `GET/PUT /api/settings` (`DEFAULT_VR_PREFIX`, `DEFAULT_CERT_PREFIX`, config)
