"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Aperture,
  Camera,
  CheckCircle2,
  Columns,
  Eye,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  UploadCloud,
  Video,
  X,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { api, getStoredUser } from "@/lib/api";
import { captureVideoFrame, getCameraStream, stopCameraStream } from "@/lib/camera";
import { registerCloseHandler } from "@/lib/modalRegistry";
import Qf003MapperPanel from "@/components/valve-scanner/Qf003MapperPanel";
import BeforeAfterComparePanel from "@/components/valve-scanner/BeforeAfterComparePanel";

export default function LiveValveScannerPage() {
  const [activeTab, setActiveTab] = useState<"scanner" | "compare">("scanner");
  const [plants, setPlants] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Camera state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraLoading, setCameraLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Scan state & visual diagnostics
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [visualMode, setVisualMode] = useState<"overlay" | "original" | "enhanced" | "nameplate">("overlay");
  const [scanning, setScanning] = useState(false);
  const [scanStepLabel, setScanStepLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<any | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // History modal / drawer
  const [showHistory, setShowHistory] = useState(false);
  const [historyItems, setHistoryItems] = useState<any[]>([]);

  const setVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    setCurrentUser(getStoredUser());
    Promise.all([
      api.getPlants().catch(() => []),
      api.getExternalCustomers().catch(() => []),
    ]).then(([pl, cu]) => {
      setPlants(Array.isArray(pl) ? pl : []);
      setCustomers(Array.isArray(cu) ? cu : []);
    });
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async (facing: "environment" | "user" = cameraFacing) => {
    stopCamera();
    setError(null);
    setCameraLoading(true);
    setIsCameraActive(true);
    try {
      const stream = await getCameraStream(facing);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      setError(err?.message || "Camera access failed or unavailable. Please upload a valve photograph below.");
      setIsCameraActive(false);
    } finally {
      setCameraLoading(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      stopCameraStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setCameraLoading(false);
  };

  useEffect(() => {
    if (!isCameraActive) return;
    return registerCloseHandler("liveValveScannerCamera", stopCamera, 30);
  }, [isCameraActive]);

  const toggleFacing = () => {
    const next = cameraFacing === "environment" ? "user" : "environment";
    setCameraFacing(next);
    startCamera(next);
  };

  const analyzeFile = async (selectedFile: File, explicitDataUrl?: string) => {
    if (!selectedFile) return;
    setError(null);
    setScanResult(null);

    if (explicitDataUrl) {
      setPreviewUrl(explicitDataUrl);
    } else {
      const reader = new FileReader();
      reader.onload = (ev) => setPreviewUrl(String(ev.target?.result || ""));
      reader.readAsDataURL(selectedFile);
    }

    setScanning(true);
    setScanStepLabel("Running OpenCV boundary detection, OCR extraction & DB matching...");
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      const res = await api.scanValveAnalyze(fd);
      setScanResult(res);
      setVisualMode(res?.evidence_images?.overlay_data_url ? "overlay" : "original");
    } catch (err: any) {
      setError(err?.message || "Failed to analyze valve image. Verify connection or try clearer framing.");
    } finally {
      setScanning(false);
      setScanStepLabel("");
    }
  };

  const captureFromCamera = async () => {
    if (!videoRef.current) return;
    try {
      const { file, dataUrl } = await captureVideoFrame(videoRef.current, "live_valve_capture");
      stopCamera();
      await analyzeFile(file, dataUrl);
    } catch (err: any) {
      setError(err?.message || "Failed to capture frame from live camera.");
    }
  };

  const loadHistory = async () => {
    setShowHistory((v) => !v);
    try {
      const res = await api.getValveScanHistory(12);
      setHistoryItems(res.items || []);
    } catch {
      setHistoryItems([]);
    }
  };

  const openStoredScan = async (scanId: string) => {
    setError(null);
    try {
      const data = await api.getValveScanDetail(scanId);
      setScanResult(data);
      setPreviewUrl(data?.evidence_images?.overlay_data_url || "");
      setVisualMode("overlay");
      setShowHistory(false);
    } catch (err: any) {
      setError(err?.message || "Could not load stored scan.");
    }
  };

  const activeVisualSrc =
    visualMode === "overlay"
      ? scanResult?.evidence_images?.overlay_data_url || previewUrl
      : visualMode === "enhanced"
      ? scanResult?.evidence_images?.enhanced_data_url || previewUrl
      : visualMode === "nameplate"
      ? scanResult?.evidence_images?.nameplate_crop_data_url || previewUrl
      : previewUrl;

  const currentStage = !scanResult
    ? scanning
      ? 2
      : 1
    : scanResult?.certificate_mapping?.ready_for_draft
    ? 4
    : 3;

  return (
    <div className="ffc-page">
      <PageHeader
        title="AI Live Valve Scanner"
        description="Real-time OpenCV contour detection, nameplate OCR, database matching & existing QF-003-05-307 auto-population."
        badge={
          <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
            OpenCV + OCR + QF-003
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/jobs/scan"
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 shadow-2xs"
            >
              <ScanLine className="w-3.5 h-3.5 text-slate-500" /> Paper Certificate Scanner
            </Link>
            <button
              type="button"
              onClick={loadHistory}
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-slate-500" /> Recent Scans
            </button>
          </div>
        }
      />

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-2 shadow-2xs">
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("scanner")}
            className={`px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === "scanner" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Aperture className="w-4 h-4" /> Live Valve Scanner → Certificate
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("compare")}
            className={`px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === "compare" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Columns className="w-4 h-4" /> Before / After Visual Comparison
          </button>
        </div>

        {activeTab === "scanner" && (
          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono pr-2">
            {[
              { step: 1, label: "1. Capture" },
              { step: 2, label: "2. OpenCV & OCR" },
              { step: 3, label: "3. DB Match" },
              { step: 4, label: "4. QF-003 Cert" },
            ].map((s) => (
              <span
                key={s.step}
                className={`px-2 py-0.5 rounded ${
                  currentStage >= s.step ? "bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold" : "text-slate-400"
                }`}
              >
                {s.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Recent Scans Panel */}
      {showHistory && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase">Saved Scanner Sessions</h3>
            <button type="button" onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          {historyItems.length === 0 ? (
            <p className="text-xs text-slate-500">No stored scan sessions found yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {historyItems.map((h) => (
                <button
                  key={h.scan_id}
                  type="button"
                  onClick={() => openStoredScan(h.scan_id)}
                  className="text-left p-2.5 border border-slate-200 hover:border-emerald-400 rounded-lg bg-slate-50/70 transition cursor-pointer"
                >
                  <p className="font-mono font-bold text-slate-900 truncate">{h.scan_id}</p>
                  <p className="text-[11px] text-slate-600 truncate">
                    {h.classification?.predicted_type || "Valve"} · {h.match_status || "Scanned"}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "compare" ? (
        <BeforeAfterComparePanel />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Camera, Upload & OpenCV Diagnostics */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl shadow-2xs p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-emerald-600" />
                  Scan Valve (Camera or Upload)
                </h2>
                <div className="flex items-center gap-1.5 text-xs">
                  {!isCameraActive ? (
                    <button
                      type="button"
                      onClick={() => startCamera(cameraFacing)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" /> Scan Valve (Open Camera)
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={toggleFacing}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Switch Front/Rear Camera"
                      >
                        <SwitchCamera className="w-3.5 h-3.5" /> Switch Lens
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg font-semibold cursor-pointer"
                      >
                        Close
                      </button>
                    </>
                  )}
                </div>
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => startCamera(cameraFacing)}
                      className="px-2.5 py-1 bg-rose-600 text-white rounded text-[11px] font-semibold cursor-pointer"
                    >
                      Retry Camera
                    </button>
                  </div>
                </div>
              )}

              {/* Live Camera Preview Frame */}
              {isCameraActive && (
                <div className="space-y-2.5">
                  <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center">
                    <video
                      ref={setVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    {/* Scanning alignment reticle overlay */}
                    <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-emerald-400/75 rounded-lg flex flex-col justify-between p-2">
                      <span className="self-start px-2 py-0.5 bg-black/70 text-emerald-300 text-[10px] font-mono rounded">
                        LIVE CAMERA · {cameraFacing === "environment" ? "REAR" : "FRONT"}
                      </span>
                      <span className="self-center px-2.5 py-1 bg-black/65 text-white text-[10px] font-mono rounded">
                        Center valve body & stamped nameplate inside frame
                      </span>
                    </div>
                    {cameraLoading && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xs">
                        Initializing camera...
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={captureFromCamera}
                    disabled={scanning || cameraLoading}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" /> Capture Image & Run AI Scan
                  </button>
                </div>
              )}

              {/* Upload Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) analyzeFile(dropped);
                }}
                className={`border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                  isDragging ? "border-emerald-500 bg-emerald-50/40" : "border-slate-300 bg-slate-50/50"
                }`}
              >
                <UploadCloud className="w-7 h-7 mx-auto text-slate-400 mb-2" />
                <p className="text-xs font-semibold text-slate-800">Upload Valve or Nameplate Photograph</p>
                <p className="text-[11px] text-slate-500 mt-0.5 mb-3">
                  Supports JPG, PNG, WEBP, BMP (max 15 MB) — drag & drop or select file
                </p>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" /> Choose Image File
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/bmp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) analyzeFile(f);
                    }}
                  />
                </label>
              </div>

              {/* Scanning Progress */}
              {scanning && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-xs text-emerald-900">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                  <div>
                    <p className="font-bold">Analyzing Valve Image...</p>
                    <p className="text-[11px] text-emerald-700">{scanStepLabel}</p>
                  </div>
                </div>
              )}

              {/* Visual Diagnostics Viewer */}
              {activeVisualSrc && !scanning && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    {[
                      { k: "overlay", label: "OpenCV Overlay" },
                      { k: "original", label: "Original" },
                      { k: "enhanced", label: "CLAHE Enhanced" },
                      ...(scanResult?.evidence_images?.nameplate_crop_data_url
                        ? [{ k: "nameplate", label: "Nameplate ROI" }]
                        : []),
                    ].map((tab) => (
                      <button
                        key={tab.k}
                        type="button"
                        onClick={() => setVisualMode(tab.k as any)}
                        className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                          visualMode === tab.k
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-200">
                    <img
                      src={activeVisualSrc}
                      alt="Valve scan visual diagnostic"
                      className="w-full max-h-80 object-contain mx-auto"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* OpenCV Telemetry & Valve Classification Summary */}
            {scanResult && (
              <div className="bg-white border border-slate-200 rounded-xl shadow-2xs p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    OpenCV & Classification Output
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">
                    {scanResult.processing_ms} ms
                  </span>
                </div>

                {/* Quality Warning Strip */}
                {(scanResult.warnings || []).length > 0 && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 space-y-1">
                    {scanResult.warnings.map((w: string, idx: number) => (
                      <p key={idx}>• {w}</p>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block text-[10px]">QUALITY SCORE</span>
                    <span className="font-bold text-slate-900">
                      {scanResult.image_quality?.verdict} (Sharp: {scanResult.image_quality?.sharpness_laplacian})
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block text-[10px]">VALVE CONTOUR</span>
                    <span className="font-bold text-slate-900">
                      {scanResult.opencv_detection?.valve_present ? "Detected" : "Weak/Unframed"} (
                      {scanResult.opencv_detection?.coverage_pct}%)
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block text-[10px]">TEXT REGIONS</span>
                    <span className="font-bold text-slate-900">
                      {scanResult.opencv_detection?.text_regions_detected} ROIs · {scanResult.ocr_telemetry?.primary_ocr_engine}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block text-[10px]">CLASSIFICATION</span>
                    <span className="font-bold text-emerald-800">
                      {scanResult.classification?.predicted_type} ({Math.round((scanResult.classification?.confidence || 0) * 100)}%)
                    </span>
                  </div>
                </div>

                {scanResult.classification?.visual_evidence && (
                  <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <strong>Visual Evidence:</strong> {scanResult.classification.visual_evidence}
                  </p>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => setShowRawOcr((v) => !v)}
                    className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {showRawOcr ? "Hide Raw OCR Text" : "Inspect Raw OCR Transcript"}
                  </button>
                  {showRawOcr && (
                    <pre className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[10px] font-mono whitespace-pre-wrap max-h-44 overflow-auto">
                      {scanResult.raw_ocr_text || "(No legible text detected in image)"}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Extracted Fields, DB Match & Exact QF-003 Auto-Fill */}
          <div className="lg:col-span-7">
            {!scanResult ? (
              <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-2.5">
                <Aperture className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="text-sm font-bold text-slate-800">Ready to Scan Industrial Valve</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Open your device camera or upload a photograph of a valve or nameplate. The scanner detects the valve contour, extracts legible specs via OpenCV &amp; OCR, matches your database records, and maps verified details onto your QF-003-05-307 certificate template.
                </p>
              </div>
            ) : (
              <Qf003MapperPanel
                scanResult={scanResult}
                onUpdateResult={(updated) => setScanResult(updated)}
                plants={plants}
                customers={customers}
                currentUser={currentUser}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
