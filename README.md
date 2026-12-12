# AI Reclamation System

**Enterprise Valve Reclamation Management, Industrial AI Triage, Computer-Vision Inspection & Digital QF-003-05-307 Certification Platform**

![Next.js](https://img.shields.io/badge/Next.js-16.5.1-black?logo=next.js)
![React](https://img.shields.io/badge/React-19.3.0-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688?logo=fastapi)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.0%2B-d71f00)
![OpenCV](https://img.shields.io/badge/OpenCV-Headless%2F5.x-5c3ee8?logo=opencv)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss)
![Capacitor Android](https://img.shields.io/badge/Capacitor-8.5.3_Android-3ddc84?logo=android)
![Vercel Live](https://img.shields.io/badge/Live_Demo-Vercel-000000?logo=vercel)
![Pytest](https://img.shields.io/badge/Pytest-39%2F39_Passed-059669?logo=pytest)

---

## Table of Contents
1. [Project Overview](#1-project-overview)
2. [Project Introduction](#2-project-introduction)
3. [Industrial Problem Statement](#3-industrial-problem-statement)
4. [Project Objectives](#4-project-objectives)
5. [Proposed Solution](#5-proposed-solution)
6. [Key Features](#6-key-features)
7. [Complete System Modules](#7-complete-system-modules)
8. [AI Capabilities](#8-ai-capabilities)
9. [System Architecture](#9-system-architecture)
10. [Architecture Diagram](#10-architecture-diagram)
11. [Technology Stack](#11-technology-stack)
12. [Frontend Architecture](#12-frontend-architecture)
13. [Backend Architecture](#13-backend-architecture)
14. [Database Architecture](#14-database-architecture)
15. [Project Directory Structure](#15-project-directory-structure)
16. [Database Entities and Relationships](#16-database-entities-and-relationships)
17. [API Documentation Overview](#17-api-documentation-overview)
18. [Complete Application Workflows](#18-complete-application-workflows)
19. [User Roles and Permissions](#19-user-roles-and-permissions)
20. [Security Features](#20-security-features)
21. [Installation and Setup](#21-installation-and-setup)
22. [Environment Variables](#22-environment-variables)
23. [Running the Application](#23-running-the-application)
24. [Testing Instructions](#24-testing-instructions)
25. [Deployment Guide](#25-deployment-guide)
26. [Known Limitations](#26-known-limitations)
27. [Future Roadmap](#27-future-roadmap)
28. [Contribution Guidelines](#28-contribution-guidelines)
29. [License Information](#29-license-information)

---

## 1. Project Overview

The **AI Reclamation System** is a full-stack industrial engineering, quality assurance, and AI workflow automation platform engineered for the **Valve Reclamation & Fabrication Shop** domain (built for **Fauji Fertilizer Company Ltd. — Goth Machhi, Sadiqabad, District Rahim Yar Khan, Pakistan**). It digitizes the complete lifecycle of industrial valves — from receiving and measurement intake through dismantling, machining, lapping, ASME B16.34 / API 598 pressure testing, visual evidence capture, and official **QF-003-05-307 (ANNEXURE-III)** A4 vector PDF certification.

### Live Deployment, Google Ecosystem & Judging Deliverables

| Deliverable | Verified Link / Artifact | Status |
|---|---|---|
| **Live Production App (Vercel)** | https://ai-reclamation-system.vercel.app | Live (`10` Orders · `17` Valves · `9` Certs · `PKR 15.59M` Savings) |
| **Live Cloud API (Render)** | https://ffc-reclamation-api.onrender.com/api/health | Live (`89` FastAPI Endpoints · Auto-Hydrated Workshop Snapshot) |
| **GitHub Repository** | https://github.com/Wasiq1230/AI-Reclamation-System | Public (`main` · Conventional Commits) |
| **System Architecture Diagram** | [docs/architecture-diagram.png](docs/architecture-diagram.png) | Complete End-to-End Visual Stack (`2400×1520`) |
| **Google Stitch UI Artifact** | [Stitch Project](https://stitch.google.com/projects/14266779011376034056) · [Screenshot](docs/screenshots/google-stitch-artifact.png) | Integrated into `@efferd/dashboard-5` (`globals.css`) |
| **Google Antigravity Prototyping Proof** | [GEMINI_CHAT_HISTORY.md](GEMINI_CHAT_HISTORY.md) · [Prototyping Proof](docs/ANTIGRAVITY_PROTOTYPING_PROOF.md) | `100+` Prompt Turns (`9,600+` Steps · `14` Subagents · `brag.mp4` 180s Demo) |

#### Builderspace Challenge 2026 — 100-Mark Judging Alignment

| # | Judging Category | Marks | Verified Project Coverage |
|---|---|---|---|
| **1** | **Problem Understanding, Solution & Innovation** | **20** | Solves unstructured FIFO turnaround risk, QF-003 manual transcription errors, and `>=25%` wall-loss condemn blind spots via deterministic ASME triage + computer-vision scanning. |
| **2** | **Functionality, Technical Depth & Google Ecosystem** | **35** | `89` FastAPI endpoints, `23` SQL tables, `39/39` Pytest checks, `23/23` Next.js `16.5.1` routes, OpenCV + RapidOCR + **Google Gemini** Vision & SSE Copilot, exact ReportLab `QF-003-05-307` PDF engine, plus **Google Stitch** & **Google Antigravity**. |
| **3** | **Event-Day Challenge Implementation Readiness** | **15** | Hot-swappable `llm_gateway.py` (`Gemini`/`Groq`/`OpenAI`/`Ollama`), decoupled domain routers, `39/39` regression tests, and Capacitor `8.5.3` live-synced Android wrapper. |
| **4** | **UI/UX & User Experience** | **15** | Solid opaque `@efferd/dashboard-5` surfaces, Google Stitch industrial token hierarchy, `Ctrl+K` command search, Light/Dark themes, WCAG AA contrast, responsive `375px–1920px`. |
| **5** | **Demo Video & Real-World Potential** | **15** | `180s` live SaaS walkthrough (`brag.mp4`), proven `PKR 15.59M` savings (`100%` Hydro Pass), active web/Android stack + **Phase 2 Roadmap**: Google Cloud Run, BigQuery & Gemma Edge. |

### Live Application Interface

![Fabrication Shop Operations Dashboard](docs/screenshots/live-priority-queue.png)

![AI Live Valve Scanner](docs/screenshots/live-valve-scanner.png)

![Google Stitch Design Artifact](docs/screenshots/google-stitch-artifact.png)

![Google Antigravity Hyperframes Storyboard](docs/screenshots/antigravity-brag-storyboard.jpg)

---

## 2. Project Introduction

Fertilizer, petrochemical, and continuous-process manufacturing plants overhaul hundreds of Gate, Globe, Ball, Butterfly, Check, Control, and Safety Pressure Relief Valves across Ammonia, Urea, Utilities, and Machinery units. Historically, fabrication workshops managed valve intake slips, inspection findings, machining hours, hydrostatic test records, and final compliance certificates through paper binders and disconnected spreadsheets.

This system unifies **relational operations ledgers**, **deterministic ASME/API engineering calculations**, **OpenCV + OCR live equipment scanning**, **visual defect scoring**, **a `sortable-06` draggable Priority Queue**, **multi-turn streaming Engineering Copilot**, and **vector ReportLab PDF certification** inside a single web and Android-ready workspace.

---

## 3. Industrial Problem Statement

Industrial fabrication workshops encounter five recurring operational bottlenecks:

1. **Unstructured Triage & Turnaround Risk:** Valves arrive concurrently from high-hazard Ammonia/Carbamate lines and low-criticality utilities; manual FIFO queues risk delaying safety-critical repairs.
2. **Manual Paperwork & Transcription Errors:** Physically inspecting a valve nameplate or paper Certificate QF-003-05-307 slip and re-keying serial numbers, SAP notification IDs, and test pressures is slow and error-prone.
3. **Condemn vs. Reclaim Blind Spots:** Without automated wall-thickness loss (`>= 25%`) and repair-vs-replacement ROI tracking, workshops risk spending labor hours machining severely corroded bodies that should be condemned.
4. **Disconnected Inspection Evidence & Compliance:** Before/after workshop photographs, pressure test duration measurements, and final certificate sign-offs often live across disconnected phones, folders, and ledgers.
5. **Cross-Plant Boundary Leakage:** Strict governance requires isolating **Plant 1** (`Ammonia`, `Urea`, `Utilities`, `Machinery`), **Plant 2** (`Ammonia`, `Urea`, `Machinery` — where Utilities does not exist in Plant 2), and **External Corporate Clients**.

---

## 4. Project Objectives

- Automate measurement-driven risk scoring (`0–100`) and triage ranking across active reclamation jobs.
- Enforce ASME B16.34 Cold Working Pressure (CWP) and API 598 hydrostatic/pneumatic test pressure & duration verification automatically.
- Provide live camera and uploaded-image **AI Valve Scanning (OpenCV + OCR)** with zero specification hallucination (`REQUIRES VERIFICATION` for unreadable or uncertain fields).
- Reproduce FFC's exact **Form QF-003-05-307 (ANNEXURE-III)** certificate layout as a digital editor, HTML5 signature workflow, revision history, and A4 portrait vector PDF.
- Preserve strict RBAC security, rate limiting, account verification/lockout, encrypted runtime AI configuration, and immutable audit logging.

---

## 5. Proposed Solution

The **AI Reclamation System** combines:
1. **A Deterministic Industrial Engineering Core** (`ai_engine.py`, `standards_engine.py`) that evaluates operational risk, recommends operations/spare parts, flags condemnable corrosion or cost-prohibitive repairs, and balances technician workloads without requiring external internet connectivity.
2. **A Multimodal AI & Computer Vision Pipeline** (`valve_scanner_service.py`, `vision_service.py`, `ocr_service.py`, `llm_gateway.py`) that integrates OpenCV contour/nameplate segmentation, RapidOCR ONNX, WinOCR, PIL+NumPy quantitative surface analysis, and configurable LLM providers (Groq, Google Gemini, OpenAI, OpenRouter, Ollama).
3. **A Production-Grade Web & Android Shell** built with **Next.js 16**, **@efferd/dashboard-5**, **@dnd-kit**, and **Capacitor 8**, keeping 100% of business telemetry SQL-aggregated in **FastAPI + SQLAlchemy**.

---

## 6. Key Features

- **Efferd Dashboard-5 Workspace:** Light/Dark solid opaque UI, live intake area timeline (`Recharts`), Active Shop Floor pulse indicator, Prioritized Shop Queue, Plant 1 / Plant 2 / External Workload tables, ShareBarList distributions, and Hydro/Risk/ROI metrics.
- **Dynamic Priority Queue (`sortable-06.tsx`):** Replicates the compact `rounded-3xl` / `rounded-2xl` queue architecture with live priority scores (`0–100`), ASME reasoning, expandable telemetry, search/priority filters, 1-click **Auto-Assign** & **AI Parts**, and drag-and-drop bench preview with safety override alerts.
- **AI Live Valve Scanner (`/valve-scanner`):** Real `MediaDevices` webcam/mobile camera capture + photo upload, OpenCV quality/contour/nameplate ROI detection, OCR extraction with confidence provenance, database matching, and direct mapping into Form QF-003-05-307.
- **Certificate Optical Scanner (`/jobs/scan`):** Optical OCR slip reader extracting Job & QF-003 fields cleanly for 1-click registration.
- **Exact Form QF-003-05-307 Certificate Engine (`/certificates/editor/[id]`):** Interactive sections 01–09, digital canvas signature, special notes, revision tree (`Rev 0`, `Rev 1`, ...), QR code verification, and ReportLab A4 vector PDF export.
- **Multi-Turn Streaming Shop Copilot (`/automation`):** Database-grounded SSE assistant with persistent conversation history (`CopilotSession` / `CopilotMessage`) and transparent missing-key notices (no fake AI responses).
- **Before/After Visual Evidence (`/photos`):** Dual physical disk + database `image_data_url` storage, automated PIL+NumPy rust/pitting/smoothness evaluation, and side-by-side restoration comparison.
- **Reclamation Records, Reports & Exports (`/financials`, `/reports`, `/jobs`):** `Numeric(12, 2)` financial precision, SQL aggregations, CSV and `.xlsx` exports.

---

## 7. Complete System Modules

| Module | Route | Purpose |
|---|---|---|
| **Operations Dashboard** | `/` | Real-time facility KPIs, intake timeline chart, Active Shop Floor mix, queue & workload tables, compliance/ROI summary. |
| **Priority & Operations Intelligence** | `/automation` | `sortable-06` Priority Queue, Engineering Copilot (SSE), Workforce Load Balancer, Interactive ASME B16.34 Calculator, AI Provider Config status. |
| **Master Register** | `/jobs` | Searchable, filterable register across plants, statuses, priorities, CSV & Excel export. |
| **Register Reclamation** | `/jobs/new` | Guided intake form with live measurement risk preview, Voice/Text NLP parser, plant/dept enforcement, and before-photo capture. |
| **Job Lifecycle Dossier** | `/jobs/[id]`, `/jobs/edit/[id]` | 13-stage workflow stepper, inspection logs, work entries, spare parts, pressure tests, photos, documents, certificates, and billing. |
| **AI Live Valve Scanner** | `/valve-scanner` | Live camera / image upload -> OpenCV & OCR extraction -> DB matching -> QF-003-05-307 auto-fill. |
| **Certificate Scanner** | `/jobs/scan` | OCR extraction for scanned QF-003-05-307 forms with 1-click auto-registration. |
| **Inspection & Testing** | `/inspections` | Hydrostatic/pneumatic shell & seat pressure test console with API 598 pass/fail validation. |
| **Workflow Board** | `/workflow` | Visual stage pipeline across shop operations. |
| **Certificates Registry & Editor** | `/certificates`, `/certificates/editor/[id]` | Form QF-003-05-307 interactive editor, signature canvas, approval workflow, revision management, vector PDF export. |
| **Valve Photos Gallery** | `/photos` | Before/After restoration evidence archive with live camera capture & CV defect metrics. |
| **Reclamation Records (Financials)** | `/financials` | Quoted, approved, actual, invoiced, and outstanding ledger tracking. |
| **Plants, Departments & Customers** | `/organizations`, `/customers` | Organizational hierarchy governance & third-party corporate client registry. |
| **Reports & Analytics** | `/reports` | SQL-aggregated plant throughput and date-range operational reports. |
| **Users, Audit Logs & Settings** | `/users`, `/audit`, `/settings` | RBAC account management/approvals, immutable security trail, ID prefix policy, LLM provider configuration. |
| **Authentication** | `/login`, `/register`, `/forgot-password` | Multi-identifier login (username, email, E.164 phone), registration OTP verification, password recovery. |

---

## 8. AI Capabilities

| Capability | Engine / Implementation | External API Required? | Source File |
|---|---|---|---|
| **Engineering Triage & Risk Scoring (`0–100`)** | Deterministic mechanical scoring + optional LLM engineering review | Optional | `backend/app/services/ai_engine.py` |
| **Condemn vs. Reclaim Economic ROI** | Evaluates wall loss (`>=25%`) & repair cost ratio (`>65%`) across ANSI classes & sizes | No | `backend/app/services/ai_engine.py` |
| **Technician Load Balancing (`Auto-Assign`)** | Computes real active workload hours across shop staff | No | `backend/app/services/ai_engine.py` |
| **AI Spare Parts Predictor (`AI Parts`)** | Derives packing, gasket, lapping compound, Stellite, and disc replacements from specs | No | `backend/app/services/ai_engine.py` |
| **ASME B16.34 / API 598 Calculator** | Material-group CWP tables & shell/seat hydrotest pressure targets | No | `backend/app/services/standards_engine.py` |
| **Multi-Turn Streaming Copilot** | Database dossier injection + Server-Sent Events streaming (`Groq`, `Gemini`, `OpenAI`, `OpenRouter`, `Ollama`) | Yes (real provider or Ollama) | `backend/app/services/llm_gateway.py` |
| **Live Valve Vision & Nameplate OCR** | OpenCV quality/contour/nameplate ROI + `rapidocr-onnxruntime` + `winocr` + optional Vision LLM | Optional Vision LLM | `backend/app/services/valve_scanner_service.py` |
| **Surface Corrosion & Restoration Analysis** | PIL + NumPy pixel rust/pitting/gradient roughness scoring + Before/After delta | Optional Vision LLM | `backend/app/services/vision_service.py` |
| **Voice / Free-Text Intake Parser** | Structured JSON extraction from dictated inspection descriptions | Optional LLM (deterministic regex fallback) | `backend/app/services/ai_engine.py` |

**Honest Non-Fabrication Guarantee:** Missing valve markings are never invented by vision prompts; unverified fields remain flagged `REQUIRES VERIFICATION`. When no external LLM key is active, the conversational Copilot explicitly indicates `API KEY REQUIRED` instead of returning canned mock answers.

---

## 9. System Architecture

The system follows a clean three-tier separation:
1. **Presentation Layer (`frontend/`):** Next.js 16 App Router renders SSR/client modules inside the `@efferd/dashboard-5` shell and communicates with the backend exclusively through `frontend/src/lib/api.ts` (`/api/*` rewrite in `next.config.ts`).
2. **Application & Intelligence Layer (`backend/app/`):** FastAPI enforces security headers, sliding-window rate limits, payload size caps, JWT verification, and RBAC dependencies before invoking stateless service engines.
3. **Persistence & File Store Layer:** SQLAlchemy ORM manages 23 relational tables (`SQLite` with WAL + foreign keys locally; `PostgreSQL 16` via Docker Compose / production), alongside structured disk directories under `backend/storage/`.

For deep module internals, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 10. Architecture Diagram

![AI Reclamation System End-to-End Architecture Diagram](docs/architecture-diagram.png)

```mermaid
flowchart TB
    subgraph Clients["01 · Presentation & Google Stitch Layer (UI/UX — 15 Marks)"]
        Stitch["Google Stitch Design System\nstitch.google.com/projects/14266779011376034056"]
        Web["Next.js 16.5.1 + React 19 Web App\n(23 Routes · Efferd Dashboard-5 · sortable-06)"]
        Android["Capacitor 8.5.3 Android APK\n(com.ffc.reclamation · Camera + Hardware Back)"]
        Stitch -->|"Token System"| Web
    end

    subgraph Gateway["02 · Vercel Edge & FastAPI Security Gateways (Functionality — 35 Marks)"]
        Proxy["Vercel Edge Reverse Proxy\n(ai-reclamation-system.vercel.app /api/*)"]
        Sec["Security Middleware\nCSP/HSTS · Sliding Rate Limit · 15MB Cap · JWT HS256 (5 Roles)"]
        Routers["14 FastAPI Domain Routers (89 Verified Endpoints)"]
        Proxy --> Sec --> Routers
    end

    subgraph Core["03 · Deterministic Engineering, OpenCV Scanner & Google AI Core"]
        Triage["Deterministic Engine (ai_engine.py + standards_engine.py)\nASME B16.34 CWP · API 598 Hydro · 0-100 Risk · Condemn >=25%"]
        Scanner["AI Live Valve Scanner (valve_scanner_service.py)\nOpenCV CLAHE/Canny/ROI + RapidOCR + WinOCR + Gemini Vision"]
        LLM["LLM Gateway (llm_gateway.py)\nGoogle Gemini SSE · Groq · OpenAI · Ollama (Fernet Keys)"]
        PDF["QF-003-05-307 PDF & CV (certificate_pdf.py + vision_service.py)\nReportLab Vector PDF + QR + PIL/NumPy Before/After Delta"]
    end

    subgraph Persist["04 · Persistence, Snapshot Hydration & Scale Roadmap"]
        DB[("SQLite WAL / PostgreSQL 16\n23 Relational SQLAlchemy Tables")]
        Seed["seed_snapshot_loader.py + backend/storage/\n10 Orders · 17 Valves · 9 Certs · 3 Photos · PKR 15.59M"]
        Roadmap["Phase 2 Roadmap (Labeled Future Scale)\nGoogle Cloud Run · BigQuery Fleet Analytics · Gemma Edge"]
    end

    Web --> Proxy
    Android --> Proxy
    Routers --> Triage & Scanner & LLM & PDF
    Triage & Scanner & PDF & Routers --> DB
    Seed --> DB
```

---

## 11. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend Core** | Next.js `16.5.1` (Turbopack), React `19.3.0`, TypeScript `5`, Tailwind CSS v4 |
| **UI System & Visualization** | `shadcn/ui` (`base-nova` / `@base-ui/react`), `@efferd/dashboard-5`, `recharts`, `lucide-react`, `next-themes`, `framer-motion` |
| **Interactive Drag & Drop / OCR** | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `tesseract.js` |
| **Mobile Wrapper** | Capacitor `8.5.3` (`@capacitor/android`, `@capacitor/app`, `@capacitor/core`) |
| **Backend Web & Auth** | Python `3.11+`, FastAPI `0.110+`, Uvicorn, Pydantic v2, `python-jose`, `passlib[bcrypt]`, `cryptography` (Fernet), `phonenumbers` |
| **Computer Vision & OCR** | OpenCV (`opencv-python`), `numpy`, `pillow`, `rapidocr-onnxruntime`, `onnxruntime`, `winocr` (Windows runtime optional) |
| **Documents & Reports** | `reportlab` (Vector A4 PDF), `qrcode`, `openpyxl` (`.xlsx`) |
| **Database & Testing** | SQLAlchemy `2.0+`, SQLite (WAL) / PostgreSQL `16-alpine`, `pytest`, `httpx` |
| **Deployment & DevOps** | Docker & Docker Compose, Render (`render.yaml`), Vercel, GitHub Actions keep-alive cron |

---

## 12. Frontend Architecture

- **Global App Shell (`frontend/src/components/AppLayoutShell.tsx`, `app-shell.tsx`, `app-sidebar.tsx`, `app-header.tsx`):** Wraps all authenticated views (excluding `/login`, `/register`, `/forgot-password`) with collapsible navigation grouped into *Operations*, *Quality & Media*, *Registry & Records*, and *System*, plus `⌘K` global search (`GlobalSearchModal.tsx`), live alerts bell, Light/Dark switcher, and mobile `BottomNav` + `MobileBackHandler`.
- **Priority Queue (`frontend/src/components/ui/sortable-06.tsx`):** Houses `ReclamationPriorityQueue`, `SortableReclamationRow`, and `ReclamationQueueRow` preserving complete engineering telemetry while providing filterable, expandable, draggable cards.
- **API & Resilience Client (`frontend/src/lib/api.ts`):** Handles auth token lifecycle, cold-boot retries (`502`/`504`), blob downloads, and streaming Copilot responses.

---

## 13. Backend Architecture

`backend/app/main.py` initializes SQLAlchemy tables, runs additive schema column checks (`PRAGMA table_info` migrations on startup), seeds reference Plants/Departments/Staff, backfills AI priority telemetry for un-evaluated jobs, mounts 4 security/CORS middlewares, and exposes 14 router modules cleanly under `/api`.

---

## 14. Database Architecture

- **23 Relational Tables** normalized across organizational boundaries, reclamation jobs, workflow history, inspection logs, work entries, materials, pressure tests, visual evidence, certificates (`73 columns`), financials (`Numeric(12,2)`), sequence counters, alerts, encrypted AI settings, Copilot chat threads, and audit logs.
- **Strict Referential & Accounting Rules:** Financial charges and balances use SQL `Numeric(12, 2)` paired with Python `Decimal`. Sequence numbers (`FAB-YYYY-XXXXXX`, `CERT-YYYY-XXXXXX`) use database-backed atomic increments (`sequence_counters`).

---

## 15. Project Directory Structure

```text
AI-Reclamation-System/
├── README.md                         # Project documentation (this file)
├── GEMINI_CHAT_HISTORY.md            # Chronological Antigravity / Gemini dev log
├── .env.example                      # Environment variable template (no real secrets)
├── .gitignore                        # Excludes .env, *.db*, node_modules, APKs, caches
├── docker-compose.yml                # Multi-container Postgres 16 + FastAPI + Next.js
├── Dockerfile.backend                # Python 3.11 FastAPI container image
├── Dockerfile.frontend               # Node 20 Next.js production container image
├── render.yaml                       # Render.com web service deployment spec
├── Procfile                          # Cloud WSGI/ASGI entry command
├── pytest.ini                        # Pytest configuration
├── .github/workflows/
│   └── keep_alive.yml                # Scheduled /health keep-alive workflow
├── docs/
│   ├── ARCHITECTURE.md               # Component & service architecture guide
│   ├── architecture-diagram.png      # End-to-end visual architecture diagram (2400x1520)
│   ├── ANTIGRAVITY_PROTOTYPING_PROOF.md # Antigravity IDE workflows, Stitch & Subagents proof
│   ├── API_DOCUMENTATION.md          # Complete 89-endpoint API catalog
│   ├── DATABASE_SCHEMA.md            # ER diagram & 23-table schema dictionary
│   ├── PROJECT_STATUS.md             # Test results, status matrix & caveats
│   └── screenshots/                  # Stitch, Antigravity & Live Vercel verified screenshots
├── backend/
│   ├── requirements.txt              # Python dependencies
│   ├── run.py                        # Local Uvicorn launcher
│   ├── app/
│   │   ├── main.py                   # FastAPI entrypoint & startup migrations
│   │   ├── config.py                 # Environment settings & storage paths
│   │   ├── database.py               # Engine, WAL hooks & session factory
│   │   ├── seed.py                   # Default FFC plants, depts, customers & accounts
│   │   ├── seed_snapshot_loader.py   # Idempotent sanitized workshop dataset & media restore
│   │   ├── seed_assets/              # Sanitized seed JSON, EXIF-stripped photos & cert scans
│   │   ├── middleware/               # Security headers, rate limiter, size limits
│   │   ├── models/                   # SQLAlchemy ORM models (9 modules)
│   │   ├── schemas/                  # Pydantic v2 request/response contracts (10 modules)
│   │   ├── routers/                  # FastAPI route handlers (13 domain routers + health)
│   │   └── services/                 # AI, ASME, LLM, OpenCV, OCR, PDF, Alert & Audit engines
│   ├── storage/                      # Persistent runtime assets (.gitkeep tracked only)
│   └── tests/                        # 13 automated pytest test suites (39 tests)
└── frontend/
    ├── package.json                  # Next.js 16, React 19, shadcn, Recharts, dnd-kit, Capacitor
    ├── components.json               # shadcn/ui + @efferd registry configuration
    ├── next.config.ts                # API proxy rewrites
    ├── capacitor.config.ts           # Android Capacitor wrapper configuration
    ├── public/                       # FFC official brand emblem & static assets
    ├── android/                      # Native Gradle / Android WebView wrapper
    └── src/
        ├── app/                      # 23 Next.js App Router pages
        ├── components/               # Dashboard-5 shell, charts, sortable-06 queue, scanner UI
        ├── hooks/                    # Keyboard & responsive mobile hooks
        └── lib/                      # Typed API client, modal registry & utils
```

---

## 16. Database Entities and Relationships

Core entity relationships center around `ReclamationJob` (`reclamation_jobs`):
- Belongs optionally to internal `Plant` + `Department` (`PLANT_1` / `PLANT_2`) **or** external `ExternalCustomer` (`EXTERNAL`), plus `assigned_technician` (`users.id`).
- Owns `1:N` `StatusHistory`, `JobAssignment`, `InspectionRecord`, `WorkEntry`, `MaterialsPart`, `PressureTest`, `ValvePhoto`, `Certificate` (with `parent_certificate_id` revisions), `DocumentAttachment`, and `AlertNotification`.
- Owns `1:1` `FinancialRecord`.
- Independent governance entities include `SequenceCounter`, `AuditLog`, `SystemAIConfig`, and `CopilotSession -> CopilotMessage`.

Full ER diagram and column specifications live in [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

---

## 17. API Documentation Overview

89 endpoints organized across 14 tags:
- **Health (`2`)**: `/health`, `/api/health`
- **Auth & Users (`16`)**: `/api/auth/*` (Login, Register, OTP/Email verification, Password reset, User provisioning)
- **Organization (`7`)**: `/api/org/*` (Plants, Departments, External Customers, Validation)
- **Jobs & Exports (`8`)**: `/api/jobs/*` (CRUD, priority sorting, 13-state transitions, CSV/Excel exports)
- **Technical Ops (`4`)**: `/api/jobs/{id}/inspections`, `work-entries`, `materials`, `tests`
- **Certificates & OCR (`11`)**: `/api/certificates/*` (Draft, Submit, Approve, Issue, Revise, ReportLab PDF, QF-003 OCR Scanner)
- **AI Live Valve Scanner (`8`)**: `/api/valve-scanner/*` (Analyze, Verify-Remap, Register Job, Generate Cert, Attach Photo, Compare Evidence, History)
- **AI Automation & Copilot (`20`)**: `/api/automation/*` (Analytics, Reprioritize, Auto-Assign, Auto-Parts, SSE Copilot & Sessions, Standards Preview, Alerts, Photo CV, AI Config)
- **Photos, Documents, Financials, Reports, Audit, Settings (`13`)**: `/api/photos*`, `/api/documents*`, `/api/financials*`, `/api/reports/dashboard`, `/api/audit`, `/api/settings`

Complete endpoint reference is available in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

---

## 18. Complete Application Workflows

```mermaid
flowchart LR
    A["1. Intake Registration\n(/jobs/new or /valve-scanner or /jobs/scan)"] --> B["2. Hybrid AI Triage\nRisk Score 0-100 · Condemn Check · Auto-Alerts"]
    B --> C["3. Priority Queue & Assignment\n(/automation sortable-06 · Auto-Assign · AI Parts)"]
    C --> D["4. Shop Execution & Visual Evidence\nBefore/After Photos · Machining · Lapping · Stelliting"]
    D --> E["5. ASME/API Quality Testing\nBody Shell · U/S Seat · D/S Seat Hydro/Pneumatic"]
    E --> F["6. Certificate QF-003-05-307\nVerify Auto-Mapped Fields · Signature · Vector PDF"]
    F --> G["7. Final Clearance & Delivery\nReclamation Record · Delivery Sign-Off · Audit Log"]
```

---

## 19. User Roles and Permissions

| Role | Username (Seeded) | Scope & Permissions |
|---|---|---|
| `admin` | `admin` | Full administrative access: user approvals, role governance, audit logs, AI provider config, system settings, financials, all workshop & QA operations. |
| `fab_shop` | `fab_staff` | Register jobs, assign work, upload evidence, create/revise/issue certificates, batch queue operations. |
| `technician` | `technician1` | Log reclamation operations, machining/lapping hours, spare parts, and shop floor photos. |
| `inspector` | `inspector1` | Record hydrostatic/pneumatic tests, inspect defects, approve & issue official QF-003-05-307 certificates. |
| `viewer` | `viewer1` | Executive read-only access to dashboards, plant KPIs, financial summaries, and reports. |

*(Default seeded passwords for local verification live strictly in `.seed` development defaults / admin initialization and should always be changed immediately in staging/production.)*

---

## 20. Security Features

- **Strict JWT Authentication (`backend/app/services/auth.py`):** HS256 signed tokens, active-account and approval checks, zero unauthenticated admin fallbacks.
- **Credential & Password Policies:** Bcrypt password hashing, password complexity validation, E.164 international phone normalization (`phonenumbers`), 5-failed-attempt lockout (`15` min window).
- **Network & Payload Middleware (`backend/app/middleware/security.py`):** Sliding-window IP rate limiter (`10 req/min` on auth login/register/forgot-password, `240 req/min` general), `15 MB` max payload enforcement, HTTP headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS).
- **File Upload & Secret Hygiene:** Strict extension allowlists + filename basename sanitization, Fernet encryption at rest (`SystemAIConfig.api_key_encrypted`) for admin-configured LLM keys, and `.gitignore` isolation for `.env`, SQLite files, and uploaded binaries.
- **Immutable Audit Trail:** Every job creation, status transition, approval, revision, assignment, deletion, and AI scan action writes to `audit_logs`.

---

## 21. Installation and Setup

### Prerequisites
- **Python** `3.11+`
- **Node.js** `20+` & `npm`
- **Git**

### Clone & Configure Environment
```bash
git clone https://github.com/Wasiq1230/AI-Reclamation-System.git
cd AI-Reclamation-System
cp .env.example .env
```
Edit `.env` with a strong `SECRET_KEY` (e.g. `openssl rand -hex 32`) and optional AI keys (`GROQ_API_KEY` or `GEMINI_API_KEY`) if using live conversational Copilot / Vision LLM features.

### Backend Setup
```powershell
python -m venv backend\venv
.\backend\venv\Scripts\activate
pip install -r backend\requirements.txt
python -m backend.app.seed
```

### Frontend Setup
```bash
cd frontend
npm install
```

---

## 22. Environment Variables

All supported configuration keys are documented in [`.env.example`](.env.example). Core variables include:

| Variable | Description | Default / Example |
|---|---|---|
| `APP_ENV` | `development`, `staging`, or `production` | `development` |
| `DATABASE_URL` | SQLite file path or PostgreSQL connection string | `sqlite:///./ffc_valves.db` |
| `SECRET_KEY` | JWT & Fernet key derivation secret (change in production) | `<64-char-hex>` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:3000` |
| `ACCOUNT_APPROVAL_REQUIRED` | Require admin clearance before newly registered staff login | `false` / `true` |
| `DEFAULT_LLM_PROVIDER` | Primary AI gateway (`groq`, `gemini`, `openai`, `openrouter`, `ollama`) | `groq` |
| `GROQ_API_KEY` / `GEMINI_API_KEY` | Optional free-trial or enterprise API key for Copilot & Vision LLM | Unset locally |
| `NEXT_PUBLIC_API_URL` | Optional frontend API override (uses `/api` rewrite by default) | `/api` |

---

## 23. Running the Application

### Option A: Local Development
**Terminal 1 — FastAPI Backend (`http://127.0.0.1:8000`)**
```powershell
.\backend\venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```
**Terminal 2 — Next.js Frontend (`http://localhost:3000`)**
```powershell
cd frontend
npm run dev
```

### Option B: Docker Compose (PostgreSQL 16 + FastAPI + Next.js)
```bash
docker compose up -d --build
```

### Option C: Android Capacitor APK
```bash
cd frontend
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

---

## 24. Testing Instructions

### Run Backend Automated Suite (`39 Tests / 13 Test Files`)
```powershell
.\backend\venv\Scripts\python.exe -m pytest backend\tests -v
```
Validates offline test isolation (external LLM keys mocked/disabled in `conftest.py`), auth/RBAC security enforcement, atomic sequence generation, strict Plant 1 vs Plant 2 boundaries, QF-003-05-307 PDF bytes, financial calculations, OCR extraction, and OpenCV live valve scanning.

### Run Frontend Typecheck & Production Build
```bash
cd frontend
npx tsc --noEmit
npm run build
```

---

## 25. Deployment Guide

- **Backend (Render.com / Container):** Configured via [render.yaml](render.yaml), [Procfile](Procfile), and [Dockerfile.backend](Dockerfile.backend) (`uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`). Keep-alive pings are automated every 10 minutes via [keep_alive.yml](.github/workflows/keep_alive.yml).
- **Frontend (Vercel / Docker):** Standard Next.js `npm run build && npm start` or [Dockerfile.frontend](Dockerfile.frontend).
- **Mobile Android:** Capacitor points to the live HTTPS URL in [capacitor.config.ts](frontend/capacitor.config.ts), allowing UI and backend updates to reflect without rebuilding APKs unless native Java/AndroidManifest changes occur.

---

## 26. Known Limitations

1. **Optional External LLM Keys:** Without a configured `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, or local `Ollama` instance, conversational Copilot streaming and LLM-enhanced reasoning intentionally return a configuration prompt rather than synthetic responses. All deterministic triage scores, ASME lookups, PIL/NumPy photo metrics, and OpenCV + RapidOCR scanning continue functioning offline.
2. **Platform OCR Engines:** `winocr` utilizes Windows WinRT OCR APIs and is only invoked on Windows hosts; Linux containers automatically use `rapidocr-onnxruntime` and optional multimodal Vision LLM extraction.
3. **Computer Vision Scope Boundaries:** Automated photo and camera analysis measures surface rust, visible nameplate text, and geometry contours — it never replaces certified ultrasonic wall-thickness gauging, dye-penetrant NDE, or hydrostatic bench testing.
4. **Notification Gateways:** In-app safety and triage alerts are active out of the box; outbound SMTP email and carrier SMS OTP delivery require real gateway credentials in `.env`.
5. **Ephemeral Free-Tier Disk Persistence:** On Render's free plan (`sqlite:///./ffc_valves.db`), container restarts rehydrate the verified baseline workshop dataset cleanly via `seed_snapshot_loader.py`; attaching a managed PostgreSQL `DATABASE_URL` enables permanent persistence of newly submitted runtime edits across redeploys.

---

## 27. Future Roadmap

- Persistent database-backed custom bench ordering preferences synced per workshop shift inside `ReclamationPriorityQueue`.
- Direct Bluetooth/USB digital caliper and ultrasonic thickness gauge telemetry ingestion into `/valve-scanner` and `/inspections`.
- Fine-tuned domain object detector (`ONNX` YOLO/classification weights) trained specifically on refinery valve flanges and stamped bronze nameplates.
- Native offline SQLite sync queue for remote workshop bays in intermittent connectivity zones.

---

## 28. Contribution Guidelines

1. Fork or branch from `main` using descriptive branch names (`feat/...`, `fix/...`, `docs/...`).
2. Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`).
3. Ensure zero secrets or local `.db`/`.env` artifacts are staged (`git grep` check before push).
4. Verify both `pytest backend/tests` and `cd frontend && npm run build` pass cleanly before opening a pull request.

---

## 29. License Information

This repository and all custom industrial engineering templates, software components, and documentation were architected and developed by **Muhammad Wasiq Hussain** for the **Valve Reclamation & Fabrication Shop Management** workflow.

Copyright © 2026 Muhammad Wasiq Hussain. All rights reserved unless otherwise agreed in writing for enterprise deployment or academic evaluation.
