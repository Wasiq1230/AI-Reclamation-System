"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CheckCircle2,
  Database,
  FileDown,
  FilePlus2,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";
import { api } from "@/lib/api";

interface Qf003MapperPanelProps {
  scanResult: any;
  onUpdateResult: (updated: any) => void;
  plants: any[];
  customers: any[];
  currentUser: any;
}

const VALVE_CATEGORIES = [
  "Gate Valve",
  "Globe Valve",
  "Ball Valve",
  "Butterfly Valve",
  "Check Valve",
  "Control / Safety Valve",
  "Other / Specialized Valve",
];

function StatusPill({ status }: { status: string }) {
  const st = (status || "MISSING").toUpperCase();
  if (st === "VERIFIED_DB" || st === "USER_VERIFIED") {
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
        {st.replace("_", " ")}
      </span>
    );
  }
  if (st === "VERIFIED_OCR" || st === "VERIFIED_VISION") {
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-50 text-sky-800 border border-sky-200">
        {st.replace("_", " ")}
      </span>
    );
  }
  if (st === "REQUIRES_VERIFICATION") {
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
        REQUIRES VERIFICATION
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 text-slate-500 border border-slate-200">
      MISSING
    </span>
  );
}

export default function Qf003MapperPanel({
  scanResult,
  onUpdateResult,
  plants,
  customers,
  currentUser,
}: Qf003MapperPanelProps) {
  const [verifiedEdits, setVerifiedEdits] = useState<Record<string, string>>({});
  const [certForm, setCertForm] = useState<Record<string, any>>({});
  const [remapping, setRemapping] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedCert, setGeneratedCert] = useState<any | null>(null);

  // Evidence attachment toggle
  const [saveEvidencePhoto, setSaveEvidencePhoto] = useState(true);
  const [photoStage, setPhotoStage] = useState<"BEFORE" | "AFTER">("BEFORE");
  const [evidenceNotes, setEvidenceNotes] = useState("");

  // Register new job inline form (when no match exists)
  const [showRegisterJob, setShowRegisterJob] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regForm, setRegForm] = useState({
    source: "PLANT_1",
    plant_id: "",
    department_id: "",
    external_customer_id: "",
    notification_no: "",
    work_order_ref: "",
    valve_description: "",
    valve_type: "",
    manufacturer: "",
    model: "",
    valve_serial_no: "",
    valve_tag_no: "",
    size: "",
    pressure_rating: "",
    valve_material: "",
    priority: "NORMAL",
  });

  // Sync local state cleanly whenever scanResult updates
  useEffect(() => {
    if (!scanResult) return;
    const initEdits: Record<string, string> = {};
    for (const f of scanResult.extracted_fields || []) {
      initEdits[f.field] = f.value || "";
    }
    setVerifiedEdits(initEdits);
    setCertForm(scanResult.certificate_mapping?.certificate_fields || {});
    setError(null);

    const p1 = plants.find((p) => p.code === "PLANT_1") || plants[0];
    setRegForm((prev) => ({
      ...prev,
      plant_id: prev.plant_id || (p1 ? String(p1.id) : ""),
      department_id: prev.department_id || (p1?.departments?.[0] ? String(p1.departments[0].id) : ""),
      notification_no: initEdits.notification_no || "",
      valve_type: initEdits.valve_type || "",
      manufacturer: initEdits.manufacturer || "",
      model: initEdits.model_number || "",
      valve_serial_no: initEdits.serial_number || "",
      valve_tag_no: initEdits.valve_tag_id || "",
      size: initEdits.nominal_size || "",
      pressure_rating: initEdits.pressure_class || "",
      valve_material: initEdits.material_markings || "",
      valve_description:
        [initEdits.nominal_size, initEdits.pressure_class, initEdits.valve_type, initEdits.material_markings]
          .filter(Boolean)
          .join(" ") || "Scanned Industrial Valve",
    }));

    if (scanResult.database_matching?.match_status === "NO_MATCH") {
      setShowRegisterJob(true);
    } else {
      setShowRegisterJob(false);
    }
  }, [scanResult, plants]);

  const dbMatch = scanResult?.database_matching || {};
  const matches = dbMatch.matches || [];
  const selectedJobId = dbMatch.selected_job_id;
  const mapping = scanResult?.certificate_mapping || {};
  const userRole = (currentUser?.role || "viewer").toLowerCase();
  const canGenerateDraft = ["admin", "fab_shop", "inspector"].includes(userRole);
  const canApproveIssue = ["admin", "inspector"].includes(userRole);

  const handleVerifyRemap = async (overrideJobId?: number | null) => {
    setRemapping(true);
    setError(null);
    try {
      const targetJobId = overrideJobId !== undefined ? overrideJobId : selectedJobId;
      const res = await api.scanValveVerifyRemap({
        scan_id: scanResult.scan_id,
        selected_job_id: targetJobId,
        verified_fields: { ...verifiedEdits, ...certForm },
      });
      onUpdateResult({
        ...scanResult,
        extracted_fields: res.extracted_fields,
        database_matching: {
          ...scanResult.database_matching,
          selected_job_id: res.selected_job_id,
          match_status: res.match_status,
        },
        certificate_mapping: res.certificate_mapping,
      });
    } catch (err: any) {
      setError(err?.message || "Failed to update verification mapping.");
    } finally {
      setRemapping(false);
    }
  };

  const handleRegisterJobFromScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegBusy(true);
    setError(null);
    try {
      const payload: any = {
        scan_id: scanResult.scan_id,
        source: regForm.source,
        notification_no: regForm.notification_no || undefined,
        work_order_ref: regForm.work_order_ref || undefined,
        valve_description: regForm.valve_description.trim(),
        valve_type: regForm.valve_type || undefined,
        manufacturer: regForm.manufacturer || undefined,
        model: regForm.model || undefined,
        valve_serial_no: regForm.valve_serial_no || undefined,
        valve_tag_no: regForm.valve_tag_no || undefined,
        size: regForm.size || undefined,
        pressure_rating: regForm.pressure_rating || undefined,
        valve_material: regForm.valve_material || undefined,
        priority: regForm.priority,
        save_scan_as_before_photo: true,
      };
      if (regForm.source === "EXTERNAL") {
        payload.external_customer_id = Number(regForm.external_customer_id);
      } else {
        payload.plant_id = Number(regForm.plant_id);
        payload.department_id = Number(regForm.department_id);
      }
      const res = await api.scanValveRegisterJob(payload);
      setShowRegisterJob(false);
      onUpdateResult({
        ...scanResult,
        database_matching: {
          ...scanResult.database_matching,
          selected_job_id: res.job_id,
          match_status: "NEWLY_REGISTERED_FROM_SCAN",
          matches: [
            {
              job_id: res.job_id,
              tracking_id: res.tracking_id,
              valve_description: regForm.valve_description,
              valve_serial_no: regForm.valve_serial_no,
              valve_tag_no: regForm.valve_tag_no,
              area: res.certificate_mapping?.certificate_fields?.area || regForm.source,
              status: "RECEIVED",
              match_score: 100,
              match_reasons: ["Newly Registered from Scan"],
              discrepancies: [],
            },
            ...matches,
          ],
        },
        certificate_mapping: res.certificate_mapping,
      });
    } catch (err: any) {
      setError(err?.message || "Could not register valve job from scan.");
    } finally {
      setRegBusy(false);
    }
  };

  const handleGenerateCert = async (action: "SAVE_DRAFT" | "SUBMIT_REVIEW" | "APPROVE" | "ISSUE") => {
    if (!selectedJobId) {
      setError("Please select a matching database reclamation job or register a new valve job first.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setGeneratedCert(null);
    try {
      const res = await api.scanValveGenerateCertificate({
        scan_id: scanResult.scan_id,
        job_id: Number(selectedJobId),
        action,
        certificate_fields: certForm,
        save_evidence_photo: saveEvidencePhoto,
        photo_stage: photoStage,
        evidence_notes: evidenceNotes || undefined,
      });
      setGeneratedCert(res);
    } catch (err: any) {
      setError(err?.message || "Certificate generation failed.");
    } finally {
      setActionBusy(false);
    }
  };

  const selectedPlant = plants.find((p) => String(p.id) === String(regForm.plant_id));
  const regDepartments = selectedPlant?.departments || [];

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {generatedCert && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold">
                  Certificate {generatedCert.certificate_number} Saved ({generatedCert.status})
                </p>
                <p className="text-[11px] text-emerald-700 font-mono">
                  Linked Job: {generatedCert.tracking_id} · Stored in QF-003-05-307 Registry
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href={generatedCert.editor_url}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open in Certificate Editor
              </Link>
              <button
                type="button"
                onClick={() => api.downloadCertificatePdf(generatedCert.certificate_id, generatedCert.certificate_number)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" /> Download PDF
              </button>
              <Link
                href={`/jobs/${generatedCert.job_id}`}
                className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 rounded-lg font-semibold hover:bg-emerald-100"
              >
                View Job
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 1. Extracted Fields & Provenance Verification */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              1. Extracted Valve & Nameplate Evidence
            </h3>
            <p className="text-[11px] text-slate-500">
              Uncertain or unseen values are marked for verification — missing technical specs are never invented.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleVerifyRemap()}
            disabled={remapping}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${remapping ? "animate-spin" : ""}`} />
            {remapping ? "Re-Mapping..." : "Verify & Update Mapping"}
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {(scanResult.extracted_fields || []).map((f: any) => (
            <div key={f.field} className="px-4 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-xs">
              <div className="md:col-span-3">
                <span className="font-semibold text-slate-800 block">{f.label}</span>
                <span className="text-[10px] text-slate-400 font-mono">{f.source}</span>
              </div>
              <div className="md:col-span-5">
                {f.field === "valve_type" ? (
                  <select
                    value={verifiedEdits[f.field] || ""}
                    onChange={(e) => setVerifiedEdits((p) => ({ ...p, [f.field]: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Unverified / Select Valve Type --</option>
                    {VALVE_CATEGORIES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={verifiedEdits[f.field] ?? ""}
                    placeholder="Not detected — enter manually if stamped"
                    onChange={(e) => setVerifiedEdits((p) => ({ ...p, [f.field]: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
                  />
                )}
              </div>
              <div className="md:col-span-4 flex flex-wrap items-center justify-between md:justify-end gap-2">
                <span className="text-[11px] font-mono text-slate-500">
                  {Math.round((f.confidence || 0) * 100)}% conf.
                </span>
                <StatusPill status={f.verification_status} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Database Matching & New Valve Fallback */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              2. Database Record Matching ({matches.length} Candidate{matches.length === 1 ? "" : "s"})
            </h3>
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 rounded">
              {dbMatch.match_status || "NO_MATCH"}
            </span>
          </div>
          {canGenerateDraft && (
            <button
              type="button"
              onClick={() => setShowRegisterJob((v) => !v)}
              className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {showRegisterJob ? "Hide New Registration" : "Register as New Valve Job"}
            </button>
          )}
        </div>

        {dbMatch.match_status === "MULTIPLE_CANDIDATES" && !selectedJobId && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Multiple matching records found. Select the exact database record below before generating the certificate.</span>
          </div>
        )}

        {matches.length > 0 && (
          <div className="space-y-2">
            {matches.map((m: any) => {
              const isSelected = Number(selectedJobId) === Number(m.job_id);
              return (
                <div
                  key={m.job_id}
                  className={`p-3 rounded-lg border transition-colors text-xs space-y-2 ${
                    isSelected
                      ? "bg-emerald-50/70 border-emerald-500"
                      : "bg-slate-50/60 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{m.tracking_id}</span>
                      <span className="text-slate-700 font-semibold">{m.valve_description}</span>
                      <span className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-600">
                        Score: {m.match_score}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleVerifyRemap(m.job_id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        isSelected
                          ? "bg-emerald-600 text-white"
                          : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {isSelected ? "Selected Record" : "Select This Record"}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 font-mono">
                    <span>Area: {m.area}</span>
                    {m.valve_serial_no && <span>S/N: {m.valve_serial_no}</span>}
                    {m.valve_tag_no && <span>Tag: {m.valve_tag_no}</span>}
                    <span>Status: {m.status}</span>
                    <span>Tests: {m.tests_count ?? 0}</span>
                  </div>
                  {(m.match_reasons || []).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {m.match_reasons.map((r: string, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[10px] text-slate-700">
                          {r}
                        </span>
                      ))}
                    </div>
                  )}
                  {(m.discrepancies || []).length > 0 && (
                    <div className="p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
                      {(m.discrepancies || []).join(" · ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Inline Register New Job Workflow */}
        {showRegisterJob && canGenerateDraft && (
          <form onSubmit={handleRegisterJobFromScan} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
            <p className="font-bold text-slate-900">Register New Valve Reclamation Job from Verified Scan</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Source</label>
                <select
                  value={regForm.source}
                  onChange={(e) => {
                    const src = e.target.value;
                    const pl = plants.find((p) => p.code === src);
                    setRegForm((prev) => ({
                      ...prev,
                      source: src,
                      plant_id: pl ? String(pl.id) : "",
                      department_id: pl?.departments?.[0] ? String(pl.departments[0].id) : "",
                      external_customer_id: src === "EXTERNAL" && customers[0] ? String(customers[0].id) : "",
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="PLANT_1">FFC Plant 1</option>
                  <option value="PLANT_2">FFC Plant 2</option>
                  <option value="EXTERNAL">External Client</option>
                </select>
              </div>
              {regForm.source === "EXTERNAL" ? (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">External Customer</label>
                  <select
                    required
                    value={regForm.external_customer_id}
                    onChange={(e) => setRegForm((p) => ({ ...p, external_customer_id: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Select Customer --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customer_name} ({c.plant_facility_name || "External"})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Department</label>
                    <select
                      required
                      value={regForm.department_id}
                      onChange={(e) => setRegForm((p) => ({ ...p, department_id: e.target.value }))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      {regDepartments.map((d: any) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Notification No.</label>
                    <input
                      type="text"
                      value={regForm.notification_no}
                      onChange={(e) => setRegForm((p) => ({ ...p, notification_no: e.target.value }))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Valve Description *</label>
                <input
                  type="text"
                  required
                  value={regForm.valve_description}
                  onChange={(e) => setRegForm((p) => ({ ...p, valve_description: e.target.value }))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Valve Tag / Serial</label>
                <input
                  type="text"
                  value={regForm.valve_tag_no || regForm.valve_serial_no}
                  onChange={(e) =>
                    setRegForm((p) => ({ ...p, valve_tag_no: e.target.value, valve_serial_no: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={regBusy}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {regBusy ? "Creating Job..." : "Create Job & Auto-Fill Certificate"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 3. Missing Field & Safety Warnings */}
      {((mapping.missing_required_fields || []).length > 0 ||
        (mapping.missing_operational_fields || []).length > 0 ||
        mapping.asme_safety_block) && (
        <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-2 text-xs">
          <p className="font-bold text-amber-900 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            3. Missing Certificate Details & QA Verification Gate
          </p>
          {mapping.asme_safety_block && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-rose-800 font-semibold">
              {mapping.asme_safety_block}
            </div>
          )}
          {(mapping.missing_required_fields || []).length > 0 && (
            <p className="text-rose-700">
              <strong>Required Header Fields Missing:</strong> {(mapping.missing_required_fields || []).join(", ")}
            </p>
          )}
          {(mapping.missing_operational_fields || []).length > 0 && (
            <ul className="list-disc pl-5 text-amber-800 space-y-0.5">
              {(mapping.missing_operational_fields || []).map((msg: string, i: number) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 4. Exact Existing Form QF-003-05-307 Auto-Fill Preview & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xs p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-600" />
              4. Existing Form QF-003-05-307 (ANNEXURE-III) Auto-Fill Preview
            </h3>
            <p className="text-[11px] text-slate-500">
              Populates your exact production PDF certificate template cleanly. Complete any empty verified fields below before saving.
            </p>
          </div>
          {mapping.existing_certificate && (
            <Link
              href={`/certificates/editor/${mapping.existing_certificate.id}`}
              className="text-[11px] font-mono font-semibold text-emerald-700 hover:underline"
            >
              Existing Cert: {mapping.existing_certificate.certificate_number} ({mapping.existing_certificate.status}) →
            </Link>
          )}
        </div>

        {/* Exact QF-003 Bordered Preview Box */}
        <div className="border-2 border-black p-4 space-y-3 text-black bg-white">
          <div className="flex flex-wrap items-start justify-between pb-2 border-b-2 border-black gap-2">
            <div>
              <h2 className="text-xs font-bold tracking-wider">ANNEXURE-III</h2>
              <p className="text-[10px]">Date: 13-05-2025</p>
            </div>
            <div className="text-center flex-1">
              <h1 className="text-sm font-black uppercase tracking-tight">VALVE RECLAMATION TEST CERTIFICATE</h1>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold">FAUJI FERTILIZER COMPANY LTD.</p>
              <p className="text-[10px]">Fabrication Shop — Goth Machhi</p>
              <p className="text-[10px] font-bold font-mono">Ref: QF-003-05-307</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pb-2 border-b border-black">
            <label className="flex items-center gap-2">
              <span className="font-bold text-[10px] shrink-0">IDENTIFICATION NO:</span>
              <input
                type="text"
                value={certForm.identification_no || ""}
                onChange={(e) => setCertForm((p) => ({ ...p, identification_no: e.target.value }))}
                className="flex-1 px-2 py-1 border border-black/40 rounded text-[11px] font-mono"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-bold text-[10px] shrink-0">DATE:</span>
              <input
                type="date"
                value={certForm.certificate_date || ""}
                onChange={(e) => setCertForm((p) => ({ ...p, certificate_date: e.target.value }))}
                className="flex-1 px-2 py-1 border border-black/40 rounded text-[11px]"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-bold text-[10px] shrink-0">AREA:</span>
              <input
                type="text"
                value={certForm.area || ""}
                onChange={(e) => setCertForm((p) => ({ ...p, area: e.target.value }))}
                className="flex-1 px-2 py-1 border border-black/40 rounded text-[11px]"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-bold text-[10px] shrink-0">Notification No:</span>
              <input
                type="text"
                value={certForm.notification_no || ""}
                onChange={(e) => setCertForm((p) => ({ ...p, notification_no: e.target.value }))}
                className="flex-1 px-2 py-1 border border-black/40 rounded text-[11px] font-mono"
              />
            </label>
            <label className="sm:col-span-2 flex items-center gap-2">
              <span className="font-bold text-[10px] shrink-0">VALVE DESCRIPTION:</span>
              <input
                type="text"
                value={certForm.valve_description || ""}
                onChange={(e) => setCertForm((p) => ({ ...p, valve_description: e.target.value }))}
                className="flex-1 px-2 py-1 border border-black/40 rounded text-[11px]"
              />
            </label>
          </div>

          {/* Sections 01-05 & 09 Quick Verification Checkboxes */}
          <div className="space-y-1.5 text-[11px] pb-2 border-b border-black">
            <p className="font-black text-xs uppercase">RECLAMATION STATUS (Verified Operations Only):</p>
            {[
              {
                label: "01. Body Seat",
                fields: [
                  ["body_seat_stellited", "Stellited"],
                  ["body_seat_machined", "Machined"],
                  ["body_seat_lapped", "Lapped"],
                ],
              },
              {
                label: "02. Gate / Disc / Plug",
                fields: [
                  ["gate_disc_plug_stellited", "Stellite"],
                  ["gate_disc_plug_machined", "Machined"],
                  ["gate_disc_plug_lapped", "Lapped"],
                ],
              },
              {
                label: "05. Stem",
                fields: [
                  ["stem_built_up", "Built-up"],
                  ["stem_machined", "Machined"],
                  ["stem_polish", "Polish"],
                ],
              },
              {
                label: "09. Ends",
                fields: [
                  ["ends_distance", "Distance"],
                  ["ends_built_up", "Built-up"],
                  ["ends_machined", "Machined"],
                ],
              },
            ].map((row) => (
              <div key={row.label} className="flex flex-wrap items-center gap-4 py-0.5">
                <span className="font-bold w-40">{row.label}</span>
                {row.fields.map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!certForm[k]}
                      onChange={(e) => setCertForm((p) => ({ ...p, [k]: e.target.checked }))}
                      className="w-3.5 h-3.5 accent-black"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>

          {/* 08. Pressure Testing & Personnel */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] pb-2 border-b border-black">
            <div>
              <span className="font-bold block">Seat Test U/S</span>
              <div className="flex gap-1 mt-1">
                <input
                  type="text"
                  placeholder="Pressure"
                  value={certForm.seat_test_us_pressure || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, seat_test_us_pressure: e.target.value }))}
                  className="w-1/2 px-1.5 py-0.5 border border-black/40 rounded font-mono"
                />
                <input
                  type="text"
                  placeholder="Result"
                  value={certForm.seat_test_us_result || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, seat_test_us_result: e.target.value }))}
                  className="w-1/2 px-1.5 py-0.5 border border-black/40 rounded font-bold"
                />
              </div>
            </div>
            <div>
              <span className="font-bold block">Seat Test D/S</span>
              <div className="flex gap-1 mt-1">
                <input
                  type="text"
                  placeholder="Pressure"
                  value={certForm.seat_test_ds_pressure || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, seat_test_ds_pressure: e.target.value }))}
                  className="w-1/2 px-1.5 py-0.5 border border-black/40 rounded font-mono"
                />
                <input
                  type="text"
                  placeholder="Result"
                  value={certForm.seat_test_ds_result || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, seat_test_ds_result: e.target.value }))}
                  className="w-1/2 px-1.5 py-0.5 border border-black/40 rounded font-bold"
                />
              </div>
            </div>
            <div>
              <span className="font-bold block">Body Hydro Test</span>
              <div className="flex gap-1 mt-1">
                <input
                  type="text"
                  placeholder="Pressure"
                  value={certForm.body_test_pressure || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, body_test_pressure: e.target.value }))}
                  className="w-1/2 px-1.5 py-0.5 border border-black/40 rounded font-mono"
                />
                <input
                  type="text"
                  placeholder="Result"
                  value={certForm.body_test_result || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, body_test_result: e.target.value }))}
                  className="w-1/2 px-1.5 py-0.5 border border-black/40 rounded font-bold"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
            <div className="space-y-1">
              <span className="font-bold block">RECLAIMED BY</span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="Technician Name"
                  value={certForm.reclaimed_by_name || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, reclaimed_by_name: e.target.value }))}
                  className="flex-1 px-2 py-1 border border-black/40 rounded"
                />
                <input
                  type="text"
                  placeholder="P.No."
                  value={certForm.reclaimed_by_pno || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, reclaimed_by_pno: e.target.value }))}
                  className="w-24 px-2 py-1 border border-black/40 rounded font-mono"
                />
              </div>
            </div>
            <div className="space-y-1">
              <span className="font-bold block">CHECKED BY</span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="Inspector Name"
                  value={certForm.checked_by_name || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, checked_by_name: e.target.value }))}
                  className="flex-1 px-2 py-1 border border-black/40 rounded"
                />
                <input
                  type="text"
                  placeholder="P.No."
                  value={certForm.checked_by_pno || ""}
                  onChange={(e) => setCertForm((p) => ({ ...p, checked_by_pno: e.target.value }))}
                  className="w-24 px-2 py-1 border border-black/40 rounded font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Save Evidence Option + Generate Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={saveEvidencePhoto}
                onChange={(e) => setSaveEvidencePhoto(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
              <span>Save scan capture to Job Photo Evidence as</span>
            </label>
            {saveEvidencePhoto && (
              <select
                value={photoStage}
                onChange={(e) => setPhotoStage(e.target.value as "BEFORE" | "AFTER")}
                className="px-2 py-1 border border-slate-300 rounded text-xs font-semibold bg-white"
              >
                <option value="BEFORE">BEFORE Dismantling</option>
                <option value="AFTER">AFTER Reclamation</option>
              </select>
            )}
          </div>

          {!canGenerateDraft ? (
            <span className="text-xs text-slate-500 italic">
              Read-only role: Authorized staff required to generate certificates.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                disabled={actionBusy || !selectedJobId}
                onClick={() => handleGenerateCert("SAVE_DRAFT")}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Draft Certificate
              </button>
              <button
                type="button"
                disabled={actionBusy || !selectedJobId}
                onClick={() => handleGenerateCert("SUBMIT_REVIEW")}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Submit Review
              </button>
              {canApproveIssue && (
                <button
                  type="button"
                  disabled={actionBusy || !selectedJobId || !!mapping.asme_safety_block}
                  onClick={() => handleGenerateCert("ISSUE")}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  title={mapping.asme_safety_block || "Issue official certificate and generate QF-003 PDF"}
                >
                  <ShieldCheck className="w-4 h-4" /> Issue Certificate & Generate PDF
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
