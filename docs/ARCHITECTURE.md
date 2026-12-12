# System Architecture — AI Reclamation System

**AI Reclamation System** (built around the operational domain of Fauji Fertilizer Company Ltd. Fabrication Shop, Goth Machhi) is a multi-tier full-stack industrial application integrating a Next.js App Router frontend, a FastAPI backend, relational persistence (SQLite WAL / PostgreSQL 16), deterministic engineering standards compliance, computer-vision scanning, and multi-provider LLM orchestration.

---

## 1. High-Level Enterprise Architecture & Judging Alignment

![AI Reclamation System Enterprise Technical Architecture](./screenshots/system-architecture-diagram.png)

```mermaid
flowchart TB
    subgraph Clients["1. Client & Multi-Device Edge Tier (Vercel: ai-reclamation-system.vercel.app)"]
        WEB["Web App (Next.js 16.5.1 Turbopack · React 19.3 · TypeScript 5)\n23 App Router Pages · @efferd/dashboard-5 · Ctrl+K Search · Light/Dark"]
        APK["Capacitor 8.5.3 Android Shell (com.ffc.reclamation)\nNative Camera Capture · Back Handler · WebView Blob Export"]
        MODULES["Core Interactive Modules\nsortable-06 Priority Queue (@dnd-kit) · SSE Copilot Client\nOpenCV Live Valve Scanner UI · Form QF-003-05-307 Digital Editor"]
    end

    subgraph Edge["2. Edge Reverse Proxy & Resilient Client (frontend/src/lib/api.ts)"]
        PROXY["Next.js /api/* Rewrite Proxy -> BACKEND_API_URL\n8x Exponential Cold-Boot Retry · Offline Health Telemetry · SSE Streamer"]
    end

    subgraph API["3. FastAPI 0.143 Security, Auth & Routing Core (Render: ffc-reclamation-api.onrender.com)"]
        MW["4-Layer Security Middleware (middleware/security.py)\nSecurityHeaders (HSTS/CSP/Camera) · RateLimit (10/m Auth, 240/m API)\nRequestSizeLimit (15 MB Cap) · CORSMiddleware"]
        AUTH["JWT HS256 Auth & 5-Role RBAC (services/auth.py)\nBcrypt · E.164 Phone · 5-Attempt Lockout · admin/fab_shop/technician/inspector/viewer"]
        ROUTERS["13 Modular API Routers (79 OpenAPI Paths · 94 HTTP Operations)\nauth · jobs · automation · valve_scanner · certificates · technical\nphotos · documents · financials · reports · org · audit · settings"]
    end

    subgraph Services["4. Deterministic Engineering, Google AI & Computer Vision Core"]
        LLM["Google Gemini & Multi-Provider LLM Gateway (llm_gateway.py)\nGemini 3.5 Flash · Groq (Qwen 3.8 / GPT-OSS-120B) · OpenAI · OpenRouter · Ollama\nFernet Encrypted Secrets · Zero Fake Fallbacks"]
        SCAN["OpenCV Live Valve Scanner & OCR (valve_scanner_service.py · ocr_service.py)\nLaplacian QA · LAB CLAHE · Canny Contours · Nameplate ROI Crop\nRapidOCR ONNX + WinOCR + Vision LLM · REQUIRES VERIFICATION Guard"]
        ENG["Deterministic AI & Priority Engine (ai_engine.py)\n0-100 Risk Score · Wall Loss >=25% Condemn · 0.5mm API 598 Limit\nRepair vs New PKR ROI · Auto-Assign Load Balancer · DB Copilot"]
        STD["Standards & Compliance (standards_engine.py)\nASME B16.34 CWP (150#-2500#) · API 598 Hydro 1.5x Shell / 1.1x Seat"]
        VIS["Surface CV & Document Builders\nvision_service.py (PIL/NumPy Delta) · certificate_pdf.py (ReportLab QF-003 + QR)\nexport_service.py (.xlsx / .csv) · audit_service.py · id_generator.py"]
    end

    subgraph Data["5. Persistence, Organizational Isolation & Cloud Scale"]
        DB[("SQLite WAL (Dev/Render) / PostgreSQL 16 (Prod)\n21 SQLAlchemy ORM Tables · seed_snapshot_loader.py (10 Jobs, 9 Certs, Photos)")]
        FS["Binary Storage (backend/storage/)\ncertificates/ · photos/ · documents/ · scans/"]
        CLOUD["Phase 2 Google Cloud Scale Roadmap\nGoogle Cloud Run · BigQuery Fleet Analytics · Gemma Edge Offline"]
    end

    WEB & APK --> MODULES
    MODULES --> PROXY
    PROXY -->|"HTTPS / SSE (/api/*)"| MW
    MW --> AUTH
    AUTH --> ROUTERS
    ROUTERS --> LLM & SCAN & ENG & STD & VIS
    ENG & SCAN & VIS & ROUTERS --> DB
    SCAN & VIS & ROUTERS --> FS
    DB -.->|"Phase 2 Telemetry Sync"| CLOUD
```

---

## 2. Frontend Architecture (`frontend/`)

- **Framework:** Next.js `16.5.1` (App Router, Turbopack), React `19.3.0`, TypeScript `5`, Tailwind CSS v4.
- **Design System & Shell:**
  - Configured with `shadcn/ui` (`style: "base-nova"`, `@base-ui/react`) and `@efferd/dashboard-5` (`app-shell.tsx`, `app-sidebar.tsx`, `app-header.tsx`, `nav-user.tsx`, `theme-switcher.tsx`, `share-bar-list.tsx`, Recharts `ui/chart.tsx`).
  - Supports clean solid opaque **Light** (default) and **Dark** themes via `next-themes`.
  - Hierarchical sidebar grouping (`Operations`, `Quality & Media`, `Registry & Records`, `System`), `Ctrl+K` Global Search Modal (`GlobalSearchModal.tsx`), real-time alert notifications bell, and mobile navigation (`BottomNav.tsx` + `MobileDrawer.tsx` + `MobileBackHandler.tsx`).
- **Priority Queue (`frontend/src/components/ui/sortable-06.tsx`):**
  - Implements `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` matching the `sortable-06.tsx` visual architecture.
  - Supports real-time search & priority tier filtering, collapsible long ASME engineering descriptions, AI Scope badges, 1-click Auto-Assign / AI Parts triggers, and manual bench-sequence preview with automatic safety override warning banners.
- **Live Camera & Certificate Workflows:**
  - **AI Valve Scanner (`/valve-scanner`):** Browser `MediaDevices.getUserMedia` camera stream with front/rear camera switching, live frame capture, image upload, OpenCV quality/ROI overlay preview, non-hallucination field verification table (`VERIFIED` vs `REQUIRES VERIFICATION`), database matching, and 1-click `QF-003-05-307` draft generation.
  - **Certificate Editor (`/certificates/editor/[id]`):** Exact A4 preview matching FFC Annexure-III (`QF-003-05-307`), interactive HTML5 digital signature pad (`SignatureCanvas.tsx`), print styles, and server-side ReportLab PDF download.
- **Resilient API Client (`frontend/src/lib/api.ts`):**
  - Centralized `request()` wrapper handling JWT Bearer tokens, cold-boot 502/504 retries (up to 8 attempts with exponential backoff), offline connectivity detection banners, CSV/Excel blob downloads (compatible with Android WebView), and SSE streaming (`streamShopCopilot`).

---

## 3. Backend Architecture (`backend/app/`)

### Middleware Pipeline (`backend/app/middleware/security.py`)
1. `SecurityHeadersMiddleware`: Injects `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy: camera=(self), microphone=(self)`, and `Strict-Transport-Security` (HTTPS / production).
2. `RateLimitMiddleware`: Thread-safe sliding-window IP limiter (`240 req/min` general API, `10 req/min` on sensitive auth endpoints).
3. `RequestSizeLimitMiddleware`: Rejects payloads exceeding `15 MB` (`MAX_UPLOAD_SIZE_BYTES`) to mitigate resource exhaustion.
4. `CORSMiddleware`: Driven by `CORS_ORIGINS`.

### Core Service Engines (`backend/app/services/`)
- **`ai_engine.py`**: Computes deterministic `0–100` engineering risk scores based on process criticality (`Ammonia`, `Carbamate`, `Urea`, `Syngas`, `Hydrogen`, `Steam`), ASTM wall thickness loss %, API 598 seat pitting vs `0.5 mm` limit, ASME B16.34 stem runout tolerance, active leakage severity, overdue SLA, and optional LLM engineering inspection. Auto-calculates repair cost, replacement cost, reclaim ROI, condemnable valve thresholds (`wall_loss >= 25%` or `repair/new > 65%`), turnaround hours, and optimal technician assignment.
- **`standards_engine.py`**: Deterministic ASME B16.34 Cold Working Pressure (CWP @ 100°F) lookups across Material Groups `1.1 (WCB/A105)`, `1.9 (WC6/F11)`, `2.2 (CF8M/SS316)` and Classes `150#–2500#`, plus API 598 Hydrostatic Shell (`1.5x CWP`), Hydrostatic Seat (`1.1x CWP`), Pneumatic Low-Pressure Seat (`80 psi`), and hold duration matrices.
- **`llm_gateway.py`**: Unified OpenAI-compatible & Gemini REST gateway supporting **Groq** (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`), **Google Gemini** (`gemini-3.5-flash`), **OpenAI** (`gpt-4o-mini`), **OpenRouter**, and **Local Ollama**. Supports Fernet symmetric key encryption (`SystemAIConfig.api_key_encrypted`), retry backoff, timeout handling, and strict error propagation (no fake AI fallback).
- **`valve_scanner_service.py`**: Combines OpenCV (`cv2`) image sharpness/contrast assessment, foreground contour extraction, nameplate ROI detection, and geometric shape heuristics with `rapidocr-onnxruntime` (cross-platform), Windows `winocr`, and optional multimodal vision LLM extraction. Matches extracted identifiers against `ReclamationJob` rows and maps verified fields into Form `QF-003-05-307` checkboxes and test parameters without inventing unverified specifications.
- **`certificate_pdf.py`**: Generates vector A4 portrait PDFs using `ReportLab`, embedding dynamic checkboxes (Sections 01–07, 09), pressure test matrices (Section 08), digital signature images, special notes, and QR verification payloads.
- **`audit_service.py` & `id_generator.py`**: Collision-safe sequential ID generator (`FAB-YYYY-XXXXXX`, `CERT-YYYY-XXXXXX`) inside atomic DB transactions plus append-only `AuditLog` tracking.

---

## 4. Strict Organizational Domain Enforcement

```
Organization Hierarchy (Enforced at Registration, Update & Reporting)
├── FFC Plant 1 (PLANT_1)
│   ├── Ammonia (P1_AMM)
│   ├── Urea (P1_UREA)
│   ├── Utilities (P1_UTL)       <-- Strictly exclusive to Plant 1
│   └── Machinery (P1_MACH)
├── FFC Plant 2 (PLANT_2)
│   ├── Ammonia (P2_AMM)
│   ├── Urea (P2_UREA)
│   └── Machinery (P2_MACH)
└── External Customers (EXTERNAL)
    └── Registered corporate clients (e.g., Engro Fertilizers, Fatima Fertilizer)
```

---

## 5. End-to-End Engineering Workflow & Judging Criteria Traceability

```mermaid
flowchart LR
    S1["1. Multimodal Intake\n/valve-scanner (OpenCV+OCR)\n/jobs/new (Voice NLP)\n/jobs/scan (Slip OCR)"] --> S2["2. Deterministic Triage\n0-100 Risk Score · Condemn Guard\nASME B16.34 CWP · PKR ROI"]
    S2 --> S3["3. Priority Queue\n@dnd-kit sortable-06\nAuto-Assign & AI Parts"]
    S3 --> S4["4. Shop Execution\nStelliting · Machining · Lapping\nPIL/NumPy Before/After Photos"]
    S4 --> S5["5. API 598 Testing\n1.5x Shell · 1.1x Seat Hydro\n80 PSI Pneumatic"]
    S5 --> S6["6. Digital QF-003 Release\nHTML5 Signature · QR Code\nReportLab A4 PDF · Excel Audit"]
```

| Judging Category (100 Marks) | Verified Technical Implementation in This Architecture |
|---|---|
| **1. Problem, Solution & Innovation (20 Marks)** | Eliminates blind paper FIFO queues & premature valve scrapping via millimeter-tolerance triage (`0.5 mm` pitting limit, `>=25%` wall-loss condemn threshold) and repair-over-replace ROI (`PKR 15.59M` net savings tracked). |
| **2. Functionality, Technical Depth & Google Ecosystem (35 Marks)** | `23` Next.js 16.5.1 routes + `13` FastAPI routers (`79` OpenAPI paths / `94` HTTP ops) + `21` ORM tables + OpenCV contour/ROI pipeline + RapidOCR ONNX + **Google Gemini** (`gemini-3.5-flash`) & Groq SSE Copilot + ReportLab vector PDF engine. |
| **3. Event-Day Challenge Implementation (15 Marks)** | Runtime hot-swappable `llm_gateway.py` (`/settings`), isolated service engines, idempotent sanitized DB snapshot restorer (`seed_snapshot_loader.py`), Capacitor Android sync, and `39/39` Pytest regression guardrails. |
| **4. UI/UX & User Experience (15 Marks)** | Clean opaque `@efferd/dashboard-5` design system (`Light`/`Dark`), `Ctrl+K` global command palette, responsive `375px–1920px` layouts, and Capacitor `8.5.3` native Android shell. |
| **5. Demo Video & Real-World Potential (15 Marks)** | Live verified deployment on Vercel (`https://ai-reclamation-system.vercel.app`) & Render (`https://ffc-reclamation-api.onrender.com`), downloadable Form `QF-003-05-307` PDFs, and an explicit **Phase 2 Google Cloud Roadmap** (`Cloud Run`, `BigQuery`, `Gemma Edge`). |
