"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Columns, RefreshCw, ShieldAlert, UploadCloud } from "lucide-react";
import { api } from "@/lib/api";

export default function BeforeAfterComparePanel() {
  const [photos, setPhotos] = useState<any[]>([]);
  const [selectedBeforePhotoId, setSelectedBeforePhotoId] = useState<string>("");
  const [beforeFile, setBeforeFile] = useState<File | null>(null);
  const [afterFile, setAfterFile] = useState<File | null>(null);
  const [beforePreview, setBeforePreview] = useState<string>("");
  const [afterPreview, setAfterPreview] = useState<string>("");
  const [valveDesc, setValveDesc] = useState("");
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  useEffect(() => {
    api
      .getAllValvePhotos({ stage: "BEFORE" })
      .then((res) => setPhotos(Array.isArray(res) ? res : []))
      .catch(() => setPhotos([]));
  }, []);

  const handleBeforeSelect = (id: string) => {
    setSelectedBeforePhotoId(id);
    if (id) {
      setBeforeFile(null);
      const found = photos.find((p) => String(p.id) === id);
      if (found) {
        setBeforePreview(found.image_data_url || api.getPhotoUrl(found.id));
        if (!valveDesc) setValveDesc(found.valve_description || "");
      }
    }
  };

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beforeFile && !selectedBeforePhotoId) {
      setError("Select a stored BEFORE photo or upload a BEFORE valve image.");
      return;
    }
    if (!afterFile) {
      setError("Upload an AFTER reclamation valve photograph to compare.");
      return;
    }

    setComparing(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      if (beforeFile) {
        fd.append("before_file", beforeFile);
      } else {
        fd.append("before_photo_id", selectedBeforePhotoId);
      }
      fd.append("after_file", afterFile);
      if (valveDesc) fd.append("valve_description", valveDesc);

      const res = await api.scanValveCompareEvidence(fd);
      setResult(res);
    } catch (err: any) {
      setError(err?.message || "Failed to execute Before/After OpenCV comparison.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Columns className="w-4 h-4 text-emerald-600" />
              Before / After Visual Reclamation Comparison (OpenCV)
            </h2>
            <p className="text-xs text-slate-500">
              Quantifies visible surface changes (oxidation ratio, pitting index, finish smoothness & structural diff heatmap).
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCompare} className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          {/* BEFORE column */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <p className="font-bold text-slate-900 uppercase tracking-wide text-[11px]">
              1. Before-Reclamation Photograph
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Pick Stored Before Photo (optional)
              </label>
              <select
                value={selectedBeforePhotoId}
                onChange={(e) => handleBeforeSelect(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
              >
                <option value="">-- Or upload file below --</option>
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.tracking_id} · {p.title || p.file_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Or Upload Before Photo</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/bmp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setBeforeFile(f);
                    setSelectedBeforePhotoId("");
                    const r = new FileReader();
                    r.onload = (ev) => setBeforePreview(String(ev.target?.result || ""));
                    r.readAsDataURL(f);
                  }
                }}
                className="w-full text-xs"
              />
            </div>
            {beforePreview && (
              <img src={beforePreview} alt="Before valve" className="w-full h-44 object-contain bg-slate-950 rounded-lg" />
            )}
          </div>

          {/* AFTER column */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <p className="font-bold text-slate-900 uppercase tracking-wide text-[11px]">
              2. After-Reclamation Photograph
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Valve Description Context</label>
              <input
                type="text"
                placeholder='e.g. 6" Class 300 Gate Valve Seat'
                value={valveDesc}
                onChange={(e) => setValveDesc(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Upload After Photo *</label>
              <input
                type="file"
                required
                accept="image/jpeg,image/png,image/webp,image/bmp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setAfterFile(f);
                    const r = new FileReader();
                    r.onload = (ev) => setAfterPreview(String(ev.target?.result || ""));
                    r.readAsDataURL(f);
                  }
                }}
                className="w-full text-xs"
              />
            </div>
            {afterPreview && (
              <img src={afterPreview} alt="After valve" className="w-full h-44 object-contain bg-slate-950 rounded-lg" />
            )}
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={comparing}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {comparing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              {comparing ? "Running OpenCV Visual Comparison..." : "Run Visual Restoration Comparison"}
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-2xs p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[10px] font-mono text-slate-500 uppercase block">Surface Changed Area</span>
              <span className="text-lg font-bold text-slate-900">{result.opencv_changed_surface_pct}%</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[10px] font-mono text-slate-500 uppercase block">Rust Reduction</span>
              <span className="text-lg font-bold text-emerald-700">
                {result.restoration_delta?.rust_reduction_pct ?? 0}%
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[10px] font-mono text-slate-500 uppercase block">Finish Smoothness Gain</span>
              <span className="text-lg font-bold text-sky-700">
                +{result.restoration_delta?.smoothness_gain_pts ?? 0} pts
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[10px] font-mono text-slate-500 uppercase block">Visual Verdict</span>
              <span className="text-xs font-bold text-slate-900 font-mono">
                {result.restoration_delta?.qa_visual_verdict || "COMPLETED"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start text-xs">
            <div className="p-3 border border-slate-200 rounded-lg space-y-1">
              <p className="font-bold text-slate-800">Before Analysis</p>
              <p className="text-slate-600">{result.before?.summary}</p>
            </div>
            <div className="p-3 border border-slate-200 rounded-lg space-y-1">
              <p className="font-bold text-slate-800">After Analysis</p>
              <p className="text-slate-600">{result.after?.summary}</p>
            </div>
            <div className="p-3 border border-slate-200 rounded-lg space-y-2">
              <p className="font-bold text-slate-800">OpenCV Structural Diff Heatmap</p>
              {result.diff_heatmap_data_url && (
                <img
                  src={result.diff_heatmap_data_url}
                  alt="OpenCV structural diff heatmap"
                  className="w-full h-40 object-contain bg-slate-950 rounded"
                />
              )}
            </div>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{result.safety_disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}
