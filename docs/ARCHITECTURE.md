# System Architecture — AI Reclamation System

**AI Reclamation System** (built around the operational domain of Fauji Fertilizer Company Ltd. Fabrication Shop, Goth Machhi) is a multi-tier full-stack industrial application integrating a Next.js App Router frontend, a FastAPI backend, relational persistence (SQLite WAL / PostgreSQL 16), deterministic engineering standards compliance, computer-vision scanning, and multi-provider LLM orchestration.

![End-to-End Architecture Diagram](architecture-diagram.png)

---

## 1. High-Level Architectural Overview

```mermaid
flowchart TB
    subgraph Clients["Client & Google Stitch Layer (UI/UX — 15 Marks)"]
        STITCH["Google Stitch Artifact\n(Design Tokens & Layout Reference)"]
        WEB["Desktop / Tablet / Mobile Browser\n(Next.js 16.5.1 + React 19 + @efferd/dashboard-5)"]
        APK["Android Native Shell\n(Capacitor 8.5.3 WebView + Camera + Back Handler)"]
        STITCH --> WEB
    end

    subgraph Edge["Vercel Edge & Proxy Layer"]
        NEXT["Next.js App Router (23 Routes)\nai-reclamation-system.vercel.app · /api/* Reverse Proxy"]
        UI["UI Modules\n• Efferd Dashboard-5 Shell\n• sortable-06 Priority Queue (@dnd-kit)\n• Engineering Copilot SSE Client\n• OpenCV Live Valve Scanner UI\n• Form QF-003-05-307 Certificate Editor"]
    end

    subgraph API["FastAPI Backend & Security Gateways (Render)"]
        MW["Security & Reliability Middleware\n• SecurityHeadersMiddleware (CSP/HSTS/Frame)\n• RateLimitMiddleware (Sliding-window IP)\n• RequestSizeLimitMiddleware (15 MB Cap)\n• CORSMiddleware"]
        AUTH["JWT HS256 + RBAC Auth Layer\n5 Roles: admin, fab_shop, technician, inspector, viewer"]
        ROUTERS["14 API Router Modules (89 Endpoints)"]
    end

    subgraph Services["Core Domain, OpenCV & Google AI Services Layer (35 Marks)"]
        ENG["ai_engine.py\nRisk Score (0-100), Priority Tiers,\nRepair vs New ROI, Tech Load Balancer"]
        STD["standards_engine.py\nASME B16.34 CWP Lookup & API 598 Hydro/Pneumatic Targets"]
        LLM["llm_gateway.py\nGoogle Gemini · Groq · OpenAI · OpenRouter · Ollama\nFernet Encrypted Key Storage + Retries + SSE"]
        SCAN["valve_scanner_service.py\nOpenCV Contour/Nameplate ROI + RapidOCR ONNX + WinOCR + Vision LLM"]
        VIS["vision_service.py\nPIL/NumPy Rust/Pitting/Smoothness Analysis"]
        OCR["ocr_service.py\nForm QF-003-05-307 Optical Scanner"]
        PDF["certificate_pdf.py\nReportLab Vector A4 PDF + QR Code"]
        ALRT["alert_service.py & audit_service.py\nShop Alerts + Immutable Event Trail"]
    end

    subgraph Storage["Persistence, Idempotent Snapshot & Phase 2 Scale"]
        DB[("SQLite WAL / PostgreSQL 16\n23 Relational Tables")]
        SEED["seed_snapshot_loader.py + backend/storage/\nAuto-Restores 10 Orders · 17 Valves · 9 Certs · 3 Photos · PKR 15.59M"]
        ROAD["Phase 2 Google Cloud Scale Roadmap\nCloud Run · BigQuery Fleet Analytics · Gemma Edge"]
    end

    WEB --> NEXT
    APK --> NEXT
    NEXT --> UI
    NEXT -->|"HTTP / SSE (/api/*)"| MW
    MW --> AUTH
    AUTH --> ROUTERS
    ROUTERS --> ENG & STD & LLM & SCAN & VIS & OCR & PDF & ALRT
    ENG & ALRT & SCAN & PDF & ROUTERS --> DB
    SEED --> DB
    SCAN & PDF & ROUTERS --> SEED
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
