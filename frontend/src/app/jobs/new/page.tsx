"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  FilePlus2,
  AlertCircle,
  CheckCircle2,
  Wrench,
  Building2,
  Calendar,
  Save,
  ArrowLeft,
  ScanLine,
  Camera,
  Video,
  X,
  Plus,
  RefreshCw,
  UploadCloud,
  Mic,
  MicOff,
  Cpu,
  Gauge,
  AlertTriangle,
  SlidersHorizontal,
  Image as ImageIcon
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import ConfirmModal from "@/components/ConfirmModal";
import { registerCloseHandler } from "@/lib/modalRegistry";

export default function RegisterReclamationPage() {
  const router = useRouter();

  // Reference data
  const [plants, setPlants] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);

  // Section 1: Source & Organization
  const [source, setSource] = useState<string>("PLANT_1");
  const [plantId, setPlantId] = useState<number | string>("");
  const [departmentId, setDepartmentId] = useState<number | string>("");
  const [externalCustomerId, setExternalCustomerId] = useState<number | string>("");

  const [notificationNo, setNotificationNo] = useState("");
  const [workOrderRef, setWorkOrderRef] = useState("");
  const [priority, setPriority] = useState("AUTO");
  const [dateReceived, setDateReceived] = useState(new Date().toISOString().split("T")[0]);
  const [requiredCompletionDate, setRequiredCompletionDate] = useState("");
  const [assignedTechnicianId, setAssignedTechnicianId] = useState<number | string>("");

  // Industrial Measurements & Operating Envelope
  const [wallNominalMm, setWallNominalMm] = useState<string>("");
  const [wallMeasuredMm, setWallMeasuredMm] = useState<string>("");
  const [seatPittingMm, setSeatPittingMm] = useState<string>("");
  const [stemRunoutMm, setStemRunoutMm] = useState<string>("");
  const [leakageSeverity, setLeakageSeverity] = useState<string>("NONE");
  const [operatingTempC, setOperatingTempC] = useState<string>("");
  const [operatingPressPsi, setOperatingPressPsi] = useState<string>("");

  // AI Automation Options & Live Preview
  const [autoAssignTechnician, setAutoAssignTechnician] = useState<boolean>(true);
  const [autoCreateParts, setAutoCreateParts] = useState<boolean>(true);
  const [aiPreview, setAiPreview] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);

  // Voice-to-Job Intake (Urdu / English)
  const [voiceTranscript, setVoiceTranscript] = useState<string>("");
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceLang, setVoiceLang] = useState<"en-US" | "ur-PK">("en-US");
  const [voiceParsing, setVoiceParsing] = useState<boolean>(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  // Section 2: Valve Specs
  const [valveDescription, setValveDescription] = useState("");
  const [valveTagNo, setValveTagNo] = useState("");
  const [valveSerialNo, setValveSerialNo] = useState("");
  const [valveType, setValveType] = useState("Gate");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [size, setSize] = useState('4"');
  const [pressureRating, setPressureRating] = useState("300#");
  const [valveQuantity, setValveQuantity] = useState(1);
  const [valveMaterial, setValveMaterial] = useState("WCB Carbon Steel");
  const [processServiceDetails, setProcessServiceDetails] = useState("");
  const [additionalTechnicalDesc, setAdditionalTechnicalDesc] = useState("");
  const [generalRemarks, setGeneralRemarks] = useState("");

  // Extracted / pre-filled operation categories from scanner (passed to record)
  const [operationCategories, setOperationCategories] = useState<string>("");

  // Section 3: Initial Inspection (Optional)
  const [reportedProblem, setReportedProblem] = useState("");
  const [observedDamage, setObservedDamage] = useState("");
  const [initialCondition, setInitialCondition] = useState("Worn / Passing");
  const [recommendedWork, setRecommendedWork] = useState("");

  // Section 4: Before Work Photo
  const [beforePhotoFile, setBeforePhotoFile] = useState<File | null>(null);
  const [beforePhotoPreview, setBeforePhotoPreview] = useState<string | null>(null);
  const [beforePhotoNotes, setBeforePhotoNotes] = useState("");
  const [showCameraModal, setShowCameraModal] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Load plants, customers, techs & query parameters
  useEffect(() => {
    async function loadData() {
      try {
        const [plantsData, custsData, usersData] = await Promise.all([
          api.getPlants(),
          api.getExternalCustomers(),
          api.getUsers().catch(() => []),
        ]);
        setPlants(plantsData);
        setCustomers(custsData);
        setTechnicians(usersData.filter((u: any) => u.role === "technician" || u.role === "fab_shop"));

        // Pre-fill query parameters if navigated from Certificate Scanner
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          if (sp.get("notification_no")) setNotificationNo(sp.get("notification_no")!);
          if (sp.get("valve_description")) setValveDescription(sp.get("valve_description")!);
          if (sp.get("valve_tag_no")) setValveTagNo(sp.get("valve_tag_no")!);
          if (sp.get("size")) setSize(sp.get("size")!);
          if (sp.get("pressure_rating")) setPressureRating(sp.get("pressure_rating")!);
          if (sp.get("source")) setSource(sp.get("source")!);
          if (sp.get("operation_categories")) setOperationCategories(sp.get("operation_categories")!);
        }

        // Default to Plant 1
        const p1 = plantsData.find((p: any) => p.code === "PLANT_1");
        if (p1) {
          setPlantId(p1.id);
          const p1Depts = await api.getDepartments(p1.id);
          setDepartments(p1Depts);
          if (p1Depts.length > 0) setDepartmentId(p1Depts[0].id);
        }
      } catch (err: any) {
        console.error("Failed to load reference data", err);
      }
    }
    loadData();
  }, []);

  // Handle Source changes
  const handleSourceChange = async (newSource: string) => {
    setSource(newSource);
    setError(null);
    if (newSource === "PLANT_1") {
      const p1 = plants.find((p: any) => p.code === "PLANT_1");
      if (p1) {
        setPlantId(p1.id);
        const depts = await api.getDepartments(p1.id);
        setDepartments(depts);
        setDepartmentId(depts.length > 0 ? depts[0].id : "");
      }
      setExternalCustomerId("");
    } else if (newSource === "PLANT_2") {
      const p2 = plants.find((p: any) => p.code === "PLANT_2");
      if (p2) {
        setPlantId(p2.id);
        const depts = await api.getDepartments(p2.id);
        setDepartments(depts);
        setDepartmentId(depts.length > 0 ? depts[0].id : "");
      }
      setExternalCustomerId("");
    } else if (newSource === "EXTERNAL") {
      setPlantId("");
      setDepartmentId("");
      setDepartments([]);
      if (customers.length > 0) setExternalCustomerId(customers[0].id);
    }
  };

  // Camera handlers
  const startCamera = async () => {
    try {
      setShowCameraModal(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err) {
      alert("Unable to access camera: " + err);
      setShowCameraModal(false);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setShowCameraModal(false);
  };

  useEffect(() => {
    if (!showCameraModal) return;
    const unregister = registerCloseHandler("jobNewCamera", stopCamera, 30);
    return unregister;
  }, [showCameraModal, cameraStream]);

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], `valve-receipt-${Date.now()}.jpg`, { type: "image/jpeg" });
        setBeforePhotoFile(file);
        setBeforePhotoPreview(canvas.toDataURL("image/jpeg"));
      }
    }, "image/jpeg", 0.9);

    stopCamera();
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setBeforePhotoFile(file);
      const reader = new FileReader();
      reader.onload = (event) => setBeforePhotoPreview(event.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  // Debounced Live AI Priority & ROI Preview whenever measurements or specs change
  useEffect(() => {
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const selectedDept = departments.find((d) => String(d.id) === String(departmentId));
        const res = await api.previewAiPriority({
          source,
          plant_id: source !== "EXTERNAL" && plantId ? Number(plantId) : null,
          department_id: source !== "EXTERNAL" && departmentId ? Number(departmentId) : null,
          department_name: selectedDept?.name || "",
          valve_description: valveDescription || `${valveType} Valve`,
          valve_type: valveType,
          size,
          pressure_rating: pressureRating,
          valve_quantity: Number(valveQuantity) || 1,
          valve_material: valveMaterial,
          process_service_details: processServiceDetails,
          required_completion_date: requiredCompletionDate || null,
          wall_thickness_nominal_mm: wallNominalMm ? Number(wallNominalMm) : null,
          wall_thickness_measured_mm: wallMeasuredMm ? Number(wallMeasuredMm) : null,
          seat_pitting_depth_mm: seatPittingMm ? Number(seatPittingMm) : null,
          stem_runout_mm: stemRunoutMm ? Number(stemRunoutMm) : null,
          leakage_severity: leakageSeverity,
          operating_temp_c: operatingTempC ? Number(operatingTempC) : null,
          operating_pressure_psi: operatingPressPsi ? Number(operatingPressPsi) : null,
          reported_problem: reportedProblem,
          observed_damage: observedDamage,
          general_remarks: generalRemarks,
        });
        setAiPreview(res);
      } catch {
        // silent ignore if offline
      } finally {
        setPreviewLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [
    source, plantId, departmentId, departments, valveDescription, valveType, size,
    pressureRating, valveQuantity, valveMaterial, processServiceDetails, requiredCompletionDate,
    wallNominalMm, wallMeasuredMm, seatPittingMm, stemRunoutMm, leakageSeverity,
    operatingTempC, operatingPressPsi, reportedProblem, observedDamage, generalRemarks
  ]);

  // Voice-to-Job Recognition & AI Parsing
  const toggleVoiceRecording = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceFeedback("Browser microphone SpeechRecognition is unsupported here — type or paste command below and click Parse with AI.");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (evt: any) => {
      let full = "";
      for (let i = 0; i < evt.results.length; i++) {
        full += evt.results[i][0].transcript + " ";
      }
      setVoiceTranscript(full.trim());
    };
    rec.onerror = (evt: any) => {
      setVoiceFeedback(`Microphone notice: ${evt.error}. You can also type directly.`);
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setVoiceFeedback(null);
    setIsListening(true);
    rec.start();
  };

  const handleParseVoiceIntake = async (overrideText?: string) => {
    const textToParse = (overrideText ?? voiceTranscript).trim();
    if (!textToParse) return;
    setVoiceParsing(true);
    setVoiceFeedback(null);
    try {
      const res = await api.parseVoiceIntake(textToParse, true);
      const ext = res.extracted;
      if (ext.source) await handleSourceChange(ext.source);
      if (ext.department_id) setDepartmentId(String(ext.department_id));
      if (ext.valve_type) setValveType(ext.valve_type);
      if (ext.size) setSize(ext.size);
      if (ext.pressure_rating) setPressureRating(ext.pressure_rating);
      if (ext.valve_material) setValveMaterial(ext.valve_material);
      if (ext.valve_description) setValveDescription(ext.valve_description);
      if (ext.process_service_details) setProcessServiceDetails(ext.process_service_details);
      if (ext.seat_pitting_depth_mm != null) setSeatPittingMm(String(ext.seat_pitting_depth_mm));
      if (ext.wall_thickness_nominal_mm != null) setWallNominalMm(String(ext.wall_thickness_nominal_mm));
      if (ext.wall_thickness_measured_mm != null) setWallMeasuredMm(String(ext.wall_thickness_measured_mm));
      if (ext.stem_runout_mm != null) setStemRunoutMm(String(ext.stem_runout_mm));
      if (ext.leakage_severity) setLeakageSeverity(ext.leakage_severity);
      if (ext.required_completion_date) setRequiredCompletionDate(ext.required_completion_date);
      if (ext.reported_problem) setReportedProblem(ext.reported_problem);
      setPriority("AUTO");
      if (ext.llm_warning) {
        setVoiceFeedback(`AI Provider Notice: ${ext.llm_warning} — fallback rules used (${res.ai_preview?.ai_priority_score}/100).`);
      } else {
        setVoiceFeedback(`Parsed via ${ext.parser_engine} -> Score ${res.ai_preview?.ai_priority_score}/100 (${res.ai_preview?.recommended_priority})`);
      }
    } catch (err: any) {
      setVoiceFeedback("Voice parse failed: " + (err.message || "Unknown error"));
    } finally {
      setVoiceParsing(false);
    }
  };

  const handleRequestSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    if (!valveDescription.trim()) {
      setError("Valve Description is required.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if ((source === "PLANT_1" || source === "PLANT_2") && (!plantId || !departmentId)) {
      setError("Plant and Department are required for FFC jobs.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (source === "EXTERNAL" && !externalCustomerId) {
      setError("External Customer is required for Miscellaneous / External jobs.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);
    setError(null);

    try {
      const payload: any = {
        source,
        plant_id: source !== "EXTERNAL" ? Number(plantId) : null,
        department_id: source !== "EXTERNAL" ? Number(departmentId) : null,
        external_customer_id: source === "EXTERNAL" ? Number(externalCustomerId) : null,
        notification_no: notificationNo || null,
        work_order_ref: workOrderRef || null,
        priority,
        auto_priority_enabled: priority === "AUTO",
        auto_assign_technician: autoAssignTechnician,
        auto_create_parts: autoCreateParts,
        operation_categories: operationCategories || null,
        date_received: dateReceived,
        required_completion_date: requiredCompletionDate || null,
        assigned_technician_id: assignedTechnicianId ? Number(assignedTechnicianId) : null,
        valve_description: valveDescription,
        valve_tag_no: valveTagNo || null,
        valve_serial_no: valveSerialNo || null,
        valve_type: valveType,
        manufacturer: manufacturer || null,
        model: model || null,
        size: size || null,
        pressure_rating: pressureRating || null,
        valve_quantity: Number(valveQuantity) || 1,
        valve_material: valveMaterial || null,
        process_service_details: processServiceDetails || null,
        additional_technical_desc: additionalTechnicalDesc || null,
        general_remarks: generalRemarks || null,
        wall_thickness_nominal_mm: wallNominalMm ? Number(wallNominalMm) : null,
        wall_thickness_measured_mm: wallMeasuredMm ? Number(wallMeasuredMm) : null,
        seat_pitting_depth_mm: seatPittingMm ? Number(seatPittingMm) : null,
        stem_runout_mm: stemRunoutMm ? Number(stemRunoutMm) : null,
        leakage_severity: leakageSeverity || "NONE",
        operating_temp_c: operatingTempC ? Number(operatingTempC) : null,
        operating_pressure_psi: operatingPressPsi ? Number(operatingPressPsi) : null,
        reported_problem: reportedProblem || null,
        observed_damage: observedDamage || null,
      };

      const newJob = await api.registerJob(payload);

      // Record initial inspection if extra details provided and not already created with reportedProblem
      if (recommendedWork || initialCondition !== "Worn / Passing") {
        await api.addInspection(newJob.id, {
          inspection_type: "INITIAL",
          reported_problem: reportedProblem,
          observed_damage: observedDamage,
          initial_condition: initialCondition,
          recommended_work: recommendedWork,
          wall_thickness_measured_mm: wallMeasuredMm ? Number(wallMeasuredMm) : null,
          seat_pitting_depth_mm: seatPittingMm ? Number(seatPittingMm) : null,
          stem_runout_mm: stemRunoutMm ? Number(stemRunoutMm) : null,
          leakage_severity: leakageSeverity,
        }).catch((err) => console.warn("Could not save initial inspection:", err));
      }

      // Upload Before Photo if attached
      if (beforePhotoFile) {
        const photoData = new FormData();
        photoData.append("file", beforePhotoFile);
        photoData.append("photo_stage", "BEFORE");
        photoData.append("caption", "Valve condition at receipt / initial dismantling");
        if (beforePhotoNotes) photoData.append("work_done_notes", beforePhotoNotes);
        await api.uploadValvePhoto(newJob.id, photoData).catch((err) =>
          console.warn("Could not upload before photo:", err)
        );
      }

      setShowConfirmModal(false);
      router.push(`/jobs/${newJob.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to register reclamation job.");
      setShowConfirmModal(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ffc-page-form">
      <PageHeader
        title="Register Valve Reclamation"
        description="Assign a permanent unique tracking ID (FAB-YYYY-XXXXXX), origin, and operation scope."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/jobs"
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
            >
              Cancel
            </Link>
            <button
              type="button"
              onClick={() => handleRequestSubmit()}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-2xs disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Registering...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save & Register</span>
                </>
              )}
            </button>
          </div>
        }
      />

      {/* Certificate Scanner Banner */}
      <div className="bg-white rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200">
            <ScanLine className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">
              Have a Paper Certificate or Work Order?
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Use live camera OCR to scan Form QF-003-05-307 or valve nameplates and populate fields.
            </p>
          </div>
        </div>
        <Link
          href="/jobs/scan"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition shadow-2xs shrink-0"
        >
          <ScanLine className="w-3.5 h-3.5" />
          <span>Launch Certificate Scanner</span>
        </Link>
      </div>

      {/* Natural-Language / Voice Valve Intake (Urdu / English) */}
      <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700">
              <Mic className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <span>Voice &amp; Natural-Language Valve Intake</span>
                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 rounded text-[9px] font-mono font-semibold">
                  URDU / ENGLISH
                </span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Speak or paste valve specifications and inspection readings to populate fields and compute queue priority.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <select
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value as any)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
            >
              <option value="en-US">English</option>
              <option value="ur-PK">Urdu (ur-PK)</option>
            </select>
            <button
              type="button"
              onClick={toggleVoiceRecording}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                isListening
                  ? "bg-rose-600 text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-700" />}
              <span>{isListening ? "Stop Listening" : "Speak Intake"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={voiceTranscript}
            onChange={(e) => setVoiceTranscript(e.target.value)}
            placeholder='e.g. "Ammonia plant 1 se 6 inch 600 pound safety valve aya hai, seat pitting 2.2mm, jetting leak, kal turnaround hai"'
            className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600"
          />
          <button
            type="button"
            onClick={() => handleParseVoiceIntake()}
            disabled={voiceParsing || !voiceTranscript.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold transition disabled:opacity-50 shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
            <span>{voiceParsing ? "Extracting..." : "Extract Fields"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => {
              const sample = "Ammonia plant 1 se 6 inch 600 pound safety valve aya hai, seat pitting 2.2mm, stem runout 0.8mm, jetting leak, kal turnaround hai";
              setVoiceTranscript(sample);
              handleParseVoiceIntake(sample);
            }}
            className="text-slate-600 hover:text-slate-900 underline font-medium"
          >
            Insert sample engineering intake note
          </button>
          {voiceFeedback && <span className="text-emerald-700 font-mono text-[11px]">{voiceFeedback}</span>}
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-rose-800 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleRequestSubmit} className="space-y-6">
        {/* Section 1: Source & Priority */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-400" />
              1. Origin & Priority Classification
            </h2>
            {priority === "EMERGENCY" && (
              <span className="text-[10px] font-black bg-rose-600 text-white px-2 py-0.5 rounded tracking-wider">
                EMERGENCY PRIORITY
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Source Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={source}
                onChange={(e) => handleSourceChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-emerald-600"
              >
                <option value="PLANT_1">FFC Plant 1</option>
                <option value="PLANT_2">FFC Plant 2</option>
                <option value="EXTERNAL">External / Miscellaneous</option>
              </select>
            </div>

            {source !== "EXTERNAL" ? (
              <>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Plant Location</label>
                  <input
                    type="text"
                    disabled
                    value={source === "PLANT_1" ? "Plant 1 — Goth Machhi" : "Plant 2 — Goth Machhi"}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-500 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-emerald-600"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-slate-700 font-semibold mb-1">
                  External Client Account <span className="text-rose-500">*</span>
                </label>
                <select
                  value={externalCustomerId}
                  onChange={(e) => setExternalCustomerId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-emerald-600"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.customer_name} {c.plant_facility_name ? `— ${c.plant_facility_name}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs pt-1">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Notification No.</label>
              <input
                type="text"
                value={notificationNo}
                onChange={(e) => setNotificationNo(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Work Order Ref</label>
              <input
                type="text"
                value={workOrderRef}
                onChange={(e) => setWorkOrderRef(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Priority Mode</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg text-xs font-medium focus:outline-none border ${
                  priority === "AUTO"
                    ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold"
                    : priority === "EMERGENCY"
                    ? "bg-rose-50 border-rose-400 text-rose-900 font-bold"
                    : priority === "URGENT"
                    ? "bg-amber-50 border-amber-300 text-amber-900 font-semibold"
                    : "bg-slate-50 border-slate-200 text-slate-800"
                }`}
              >
                <option value="AUTO">AUTO — AI Priority from Measurements</option>
                <option value="NORMAL">Manual: Normal</option>
                <option value="HIGH">Manual: High Priority</option>
                <option value="URGENT">Manual: Urgent (Shutdown Outage)</option>
                <option value="EMERGENCY">Manual: Emergency (Immediate)</option>
                <option value="LOW">Manual: Low / Routine</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Date Received</label>
              <input
                type="date"
                value={dateReceived}
                onChange={(e) => setDateReceived(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Technical Specifications */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Wrench className="w-4 h-4 text-slate-400" />
              2. Technical Valve Specifications
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-slate-700 font-semibold mb-1">
                Valve Description <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={valveDescription}
                onChange={(e) => setValveDescription(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valve Type</label>
              <select
                value={valveType}
                onChange={(e) => setValveType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-emerald-600"
              >
                <option value="Gate">Gate Valve</option>
                <option value="Globe">Globe Valve</option>
                <option value="Check">Check Valve</option>
                <option value="Ball">Ball Valve</option>
                <option value="Butterfly">Butterfly Valve</option>
                <option value="Plug">Plug Valve</option>
                <option value="Control">Control Valve</option>
                <option value="Safety">Safety Relief Valve</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valve Tag No.</label>
              <input
                type="text"
                value={valveTagNo}
                onChange={(e) => setValveTagNo(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Serial Number</label>
              <input
                type="text"
                value={valveSerialNo}
                onChange={(e) => setValveSerialNo(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Size</label>
              <input
                type="text"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Pressure Rating</label>
              <input
                type="text"
                value={pressureRating}
                onChange={(e) => setPressureRating(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Valve Quantity</label>
              <input
                type="number"
                min="1"
                value={valveQuantity}
                onChange={(e) => setValveQuantity(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Manufacturer</label>
              <input
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Body Material</label>
              <input
                type="text"
                value={valveMaterial}
                onChange={(e) => setValveMaterial(e.target.value)}
                autoComplete="off"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Process Service / Fluid Line</label>
              <input
                type="text"
                value={processServiceDetails}
                onChange={(e) => setProcessServiceDetails(e.target.value)}
                placeholder="e.g. Liquid Ammonia, Urea Carbamate, HP Steam, Cooling Water"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Required Completion / Turnaround Date</label>
              <input
                type="date"
                value={requiredCompletionDate}
                onChange={(e) => setRequiredCompletionDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
        </div>

        {/* Section 2B: Industrial Valve Measurements & AI Auto-Priority Preview */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Gauge className="w-4 h-4 text-emerald-600" />
                2B. Industrial Measurements & Live AI Triage Engine
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Enter dimensional wear & test readings — AI automatically calculates Queue Priority, ASME Test Targets & Reclaim ROI.
              </p>
            </div>
            {previewLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Nominal Wall (mm)</label>
              <input
                type="number"
                step="0.1"
                value={wallNominalMm}
                onChange={(e) => setWallNominalMm(e.target.value)}
                placeholder="e.g. 16.0"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Measured Wall (mm)</label>
              <input
                type="number"
                step="0.1"
                value={wallMeasuredMm}
                onChange={(e) => setWallMeasuredMm(e.target.value)}
                placeholder="e.g. 14.2"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Seat Pitting Depth (mm)</label>
              <input
                type="number"
                step="0.1"
                value={seatPittingMm}
                onChange={(e) => setSeatPittingMm(e.target.value)}
                placeholder="e.g. 1.8"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Stem Runout / Bend (mm)</label>
              <input
                type="number"
                step="0.05"
                value={stemRunoutMm}
                onChange={(e) => setStemRunoutMm(e.target.value)}
                placeholder="e.g. 0.5"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Leakage Severity</label>
              <select
                value={leakageSeverity}
                onChange={(e) => setLeakageSeverity(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-emerald-600"
              >
                <option value="NONE">None / Routine Overhaul</option>
                <option value="WEEPING">Weeping (Light)</option>
                <option value="PASSING">Seat Passing</option>
                <option value="JETTING">Jetting Leak (High)</option>
                <option value="BLOW_BY">Blow-By / Severe</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Operating Temp (°C)</label>
              <input
                type="number"
                value={operatingTempC}
                onChange={(e) => setOperatingTempC(e.target.value)}
                placeholder="e.g. 320"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Operating Press (PSI)</label>
              <input
                type="number"
                value={operatingPressPsi}
                onChange={(e) => setOperatingPressPsi(e.target.value)}
                placeholder="e.g. 600"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Reported Problem</label>
              <input
                type="text"
                value={reportedProblem}
                onChange={(e) => setReportedProblem(e.target.value)}
                placeholder="e.g. Seat erosion / stem jam"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Live Evaluation Preview Card */}
          {aiPreview && (
            <div
              className={`rounded-xl border p-4 space-y-3 text-slate-900 ${
                aiPreview.ai_condemn_recommended
                  ? "bg-amber-50/70 border-amber-300"
                  : aiPreview.recommended_priority === "EMERGENCY"
                  ? "bg-rose-50/60 border-rose-300"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 text-slate-900 font-mono flex flex-col items-center justify-center shrink-0">
                    <span className="text-base font-bold leading-none text-emerald-700">{Math.round(aiPreview.ai_priority_score)}</span>
                    <span className="text-[9px] font-semibold text-slate-400">/100</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Cpu className="w-3.5 h-3.5 text-emerald-700" />
                      <span className="text-xs font-bold text-slate-900">
                        Calculated Priority: {aiPreview.recommended_priority}
                      </span>
                    </div>
                    <p className="text-[11px] mt-0.5 text-slate-600">
                      {aiPreview.ai_priority_reasoning}
                    </p>
                  </div>
                </div>
                <div className="text-right text-[11px] font-mono text-slate-700">
                  <p>Est. Hours: <span className="font-bold text-slate-900">{aiPreview.ai_estimated_hours} hrs</span></p>
                  <p>
                    Body Hydro: <span className="font-bold text-slate-900">{aiPreview.standards?.required_body_shell_psi} PSI</span> · Seat:{" "}
                    <span className="font-bold text-slate-900">{aiPreview.standards?.required_seat_hydro_psi} PSI</span>
                  </p>
                </div>
              </div>

              {aiPreview.ai_condemn_recommended && (
                <div className="p-2.5 bg-amber-100 border border-amber-400 rounded-xl flex items-center gap-2 text-xs text-amber-950 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>CONDEMN / SCRAP WARNING: {aiPreview.ai_condemn_reason}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-[11px] text-slate-700">
                <div>
                  <span>Reclaim Est: <strong className="text-slate-900">PKR {Math.round(aiPreview.ai_estimated_repair_cost || 0).toLocaleString()}</strong></span>
                  <span className="mx-2 text-slate-300">|</span>
                  <span>New Valve: <strong className="text-slate-900">PKR {Math.round(aiPreview.ai_new_valve_cost || 0).toLocaleString()}</strong></span>
                  <span className="mx-2 text-slate-300">|</span>
                  <span className="text-emerald-700 font-bold">Savings: PKR {Math.round(aiPreview.estimated_savings_pkr || 0).toLocaleString()}</span>
                </div>
                {aiPreview.technician_recommendation?.recommended && (
                  <span className="font-mono text-slate-700">
                    Optimal Tech: <strong className="text-slate-900">{aiPreview.technician_recommendation.recommended.full_name}</strong> ({aiPreview.technician_recommendation.recommended.active_jobs_count} active)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAssignTechnician}
                    onChange={(e) => setAutoAssignTechnician(e.target.checked)}
                    className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="font-medium">Auto-assign optimal load-balanced technician</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreateParts}
                    onChange={(e) => setAutoCreateParts(e.target.checked)}
                    className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="font-medium">
                    Auto-create {aiPreview.recommended_parts?.length || 0} predicted spare part(s)
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Initial Photo Upload (With Live Camera) */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Camera className="w-4 h-4 text-slate-400" />
                3. Initial Condition Visual Evidence (Optional)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Capture or attach a photo of the valve as received before reclamation work starts.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Upload & Camera Trigger Zone */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  id="beforePhotoInput"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("beforePhotoInput") as HTMLInputElement;
                    if (el) el.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer transition shadow-2xs active:scale-98"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                  <span>Choose from Gallery</span>
                </button>

                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 transition shadow-2xs"
                >
                  <Video className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Use Live Camera</span>
                </button>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1 text-xs">
                  Condition Notes
                </label>
                <textarea
                  rows={2}
                  value={beforePhotoNotes}
                  onChange={(e) => setBeforePhotoNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {/* Photo Preview Box */}
            <div className="border border-dashed border-slate-200 rounded-xl p-3 flex items-center justify-center bg-slate-50/50 min-h-[140px]">
              {beforePhotoPreview ? (
                <div className="relative group">
                  <img
                    src={beforePhotoPreview}
                    alt="Before Reclamation Preview"
                    className="max-h-36 rounded-lg object-contain border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setBeforePhotoFile(null);
                      setBeforePhotoPreview(null);
                    }}
                    className="absolute -top-2 -right-2 p-1 bg-rose-600 text-white rounded-full shadow-xs hover:bg-rose-700 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="text-center text-slate-400">
                  <Camera className="w-6 h-6 mx-auto mb-1 text-slate-300" />
                  <p className="text-[11px]">No photo attached</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons: Clean, ergonomic position with safe-area padding away from system gesture/nav bar */}
        <div className="pt-6 pb-28 sm:pb-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-slate-200">
          <Link
            href="/jobs"
            className="px-5 py-3 min-h-[48px] flex items-center justify-center text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 active:scale-95 transition"
          >
            Cancel
          </Link>
          <button
            type="button"
            onClick={() => handleRequestSubmit()}
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-md active:scale-95 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Registering Valve...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save & Generate Tracking ID</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Registration Confirmation Dialog to prevent accidental taps/double submissions */}
      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => !submitting && setShowConfirmModal(false)}
        onConfirm={handleConfirmSubmit}
        title="Confirm Valve Registration"
        message="Please verify the valve registration details before generating a permanent tracking ID."
        confirmLabel={submitting ? "Registering..." : "Confirm & Register"}
        cancelLabel="Review Form"
        isDestructive={false}
        isLoading={submitting}
        details={
          <div className="bg-slate-50 rounded-xl p-3.5 space-y-2 border border-slate-200 text-xs">
            <div className="flex justify-between items-start gap-2">
              <span className="text-slate-500 shrink-0">Valve:</span>
              <span className="font-semibold text-slate-800 text-right">{valveDescription || "—"}</span>
            </div>
            <div className="flex justify-between items-start gap-2">
              <span className="text-slate-500 shrink-0">Origin / Source:</span>
              <span className="font-semibold text-slate-800 text-right">
                {source === "EXTERNAL"
                  ? customers.find((c) => c.id === Number(externalCustomerId))?.company_name || "External Customer"
                  : `${plants.find((p) => p.id === Number(plantId))?.name || "Plant"} · ${
                      departments.find((d) => d.id === Number(departmentId))?.name || "Department"
                    }`}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Priority:</span>
              <span
                className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                  priority === "EMERGENCY"
                    ? "bg-rose-100 text-rose-800"
                    : priority === "HIGH"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {priority}
              </span>
            </div>
            {notificationNo && (
              <div className="flex justify-between">
                <span className="text-slate-500">Notification No:</span>
                <span className="font-medium text-slate-700">{notificationNo}</span>
              </div>
            )}
            {beforePhotoFile && (
              <div className="flex justify-between">
                <span className="text-slate-500">Before Photo:</span>
                <span className="font-medium text-emerald-700">Attached ({beforePhotoFile.name})</span>
              </div>
            )}
          </div>
        }
      />

      {/* Live Camera Modal */}
      {showCameraModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden space-y-3 p-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Video className="w-4 h-4 text-emerald-600" />
                Capture Before Work Photo
              </h3>
              <button
                onClick={stopCamera}
                className="p-1.5 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 active:scale-95 transition"
                aria-label="Close camera"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative rounded-xl overflow-hidden bg-black aspect-4/3 flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <canvas ref={canvasRef} className="hidden" />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={capturePhoto}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition active:scale-95 shadow-xs"
              >
                <Camera className="w-4 h-4" />
                Snap Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
