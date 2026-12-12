"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import {
  Cpu,
  RefreshCw,
  Send,
  AlertTriangle,
  CheckCircle2,
  Wrench,
  UserCheck,
  PackagePlus,
  Gauge,
  ShieldAlert,
  TrendingUp,
  Layers,
  ArrowUpRight,
  Activity,
  Info,
  Plus,
  Trash2,
  Square,
  MessageSquare,
  Settings as SettingsIcon,
} from "lucide-react";

const COPILOT_PROMPTS = [
  "Which valve should be processed #1 right now and why?",
  "Give me an engineering overhaul plan for our top priority valve.",
  "Compare our open jobs by ASME pressure risk and turnaround cost.",
  "What are our projected PKR savings & any condemn/scrap candidates?",
];

export default function AutomationControlCenterPage() {
  const [activeTab, setActiveTab] = useState<"queue" | "copilot" | "workforce" | "engines">("queue");
  const [jobs, setJobs] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [engineStatus, setEngineStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionBanner, setActionBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | string | null>(null);

  // Copilot Chat + Multi-Turn Session Memory State
  const [question, setQuestion] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotSessions, setCopilotSessions] = useState<any[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [copilotHistory, setCopilotHistory] = useState<
    { role: "user" | "assistant"; text: string; engine?: string; latencyMs?: number; jobs?: any[]; isError?: boolean }[]
  >([]);
  const streamAbortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // ASME Interactive Calculator State
  const [calcSize, setCalcSize] = useState('6"');
  const [calcRating, setCalcRating] = useState("600#");
  const [calcMaterial, setCalcMaterial] = useState("WCB Carbon Steel");
  const [calcType, setCalcType] = useState("Safety");
  const [standardsPreview, setStandardsPreview] = useState<any>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [jobsRes, analyticsRes, statusRes, sessionsRes] = await Promise.all([
        api.getJobs({ sort_by: "ai_priority", limit: 60 }),
        api.getAutomationAnalytics(),
        api.getAutomationStatus(),
        api.getCopilotSessions().catch(() => []),
      ]);
      setJobs(jobsRes.items || []);
      setAnalytics(analyticsRes);
      setEngineStatus(statusRes);
      if (Array.isArray(sessionsRes)) {
        setCopilotSessions(sessionsRes);
      }
    } catch (err: any) {
      setActionBanner({ type: "error", text: err.message || "Failed to load AI Control Center" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [copilotHistory, copilotLoading]);

  const loadSessionMessages = async (sessId: number) => {
    try {
      const sess = await api.getCopilotSession(sessId);
      setActiveSessionId(sess.id);
      setCopilotHistory(
        (sess.messages || []).map((m: any) => ({
          role: m.role,
          text: m.content,
          engine: m.provider_used ? `${String(m.provider_used).toUpperCase()} · ${m.model_used}` : undefined,
          latencyMs: m.latency_ms,
        }))
      );
    } catch (err: any) {
      setActionBanner({ type: "error", text: err.message || "Could not load conversation session" });
    }
  };

  useEffect(() => {
    api
      .getAsmeStandardsPreview({
        size: calcSize,
        pressure_rating: calcRating,
        valve_material: calcMaterial,
        valve_type: calcType,
      })
      .then(setStandardsPreview)
      .catch(() => {});
  }, [calcSize, calcRating, calcMaterial, calcType]);

  const handleBatchReprioritize = async (autoAssign: boolean) => {
    setBusyId(autoAssign ? "batch_assign" : "batch_rerank");
    setActionBanner(null);
    try {
      const res = await api.reprioritizeAllJobs(false, autoAssign, Boolean(engineStatus?.llm_ready));
      setActionBanner({ type: "success", text: res.message || "AI Priority Queue updated." });
      await loadAll();
    } catch (err: any) {
      setActionBanner({ type: "error", text: err.message || "Batch re-evaluation failed" });
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoAssignOne = async (jobId: number) => {
    setBusyId(`assign_${jobId}`);
    setActionBanner(null);
    try {
      const res = await api.autoAssignTechnician(jobId);
      setActionBanner({ type: "success", text: res.message });
      await loadAll();
    } catch (err: any) {
      setActionBanner({ type: "error", text: err.message || "Auto-assignment failed" });
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoPartsOne = async (jobId: number) => {
    setBusyId(`parts_${jobId}`);
    setActionBanner(null);
    try {
      const res = await api.autoPredictParts(jobId);
      setActionBanner({ type: "success", text: res.message });
      await loadAll();
    } catch (err: any) {
      setActionBanner({ type: "error", text: err.message || "Spare parts prediction failed" });
    } finally {
      setBusyId(null);
    }
  };

  const askCopilot = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q || copilotLoading) return;
    if (!qText) setQuestion("");

    const priorTurns = copilotHistory
      .filter((m) => !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.text }));

    setCopilotHistory((prev) => [
      ...prev,
      { role: "user", text: q },
      { role: "assistant", text: "", engine: "Streaming..." },
    ]);
    setCopilotLoading(true);
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      let streamedJobs: any[] = [];
      await api.streamShopCopilot(
        { question: q, session_id: activeSessionId, history: priorTurns },
        {
          signal: controller.signal,
          onMeta: (meta) => {
            if (meta.session_id) setActiveSessionId(meta.session_id);
            streamedJobs = meta.highlighted_jobs || [];
          },
          onDelta: (delta) => {
            setCopilotHistory((prev) => {
              const copy = [...prev];
              const lastIdx = copy.length - 1;
              if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
                copy[lastIdx] = { ...copy[lastIdx], text: copy[lastIdx].text + delta };
              }
              return copy;
            });
          },
          onDone: (done) => {
            setCopilotHistory((prev) => {
              const copy = [...prev];
              const lastIdx = copy.length - 1;
              if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
                copy[lastIdx] = {
                  ...copy[lastIdx],
                  engine: done.engine,
                  latencyMs: done.latency_ms,
                  jobs: streamedJobs,
                };
              }
              return copy;
            });
            api.getCopilotSessions().then((s) => { if (Array.isArray(s)) setCopilotSessions(s); }).catch(() => {});
          },
          onError: (errMsg, code) => {
            setCopilotHistory((prev) => {
              const copy = [...prev];
              const lastIdx = copy.length - 1;
              const prefix =
                code === "LLM_NOT_CONFIGURED"
                  ? "Live LLM Not Configured: "
                  : "AI Provider Error: ";
              if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
                copy[lastIdx] = {
                  role: "assistant",
                  text: prefix + errMsg,
                  isError: true,
                };
              }
              return copy;
            });
          },
        }
      );
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setCopilotHistory((prev) => {
          const copy = [...prev];
          const lastIdx = copy.length - 1;
          if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
            copy[lastIdx] = {
              role: "assistant",
              text: `Connection error: ${err?.message || "Failed to reach AI Copilot"}`,
              isError: true,
            };
          }
          return copy;
        });
      }
    } finally {
      setCopilotLoading(false);
      streamAbortRef.current = null;
    }
  };

  const priorityBadgeClass = (prio: string) => {
    const p = (prio || "NORMAL").toUpperCase();
    if (p === "EMERGENCY") return "bg-rose-600 text-white border-rose-700";
    if (p === "URGENT") return "bg-orange-500 text-white border-orange-600";
    if (p === "HIGH") return "bg-amber-100 text-amber-900 border-amber-300";
    if (p === "LOW") return "bg-slate-100 text-slate-600 border-slate-200";
    return "bg-sky-50 text-sky-800 border-sky-200";
  };

  const scoreColorClass = (score: number) => {
    if (score >= 82) return "text-rose-600 bg-rose-50 border-rose-200";
    if (score >= 65) return "text-orange-600 bg-orange-50 border-orange-200";
    if (score >= 45) return "text-amber-700 bg-amber-50 border-amber-200";
    return "text-emerald-700 bg-emerald-50 border-emerald-200";
  };

  return (
    <div className="ffc-page">
      <PageHeader
        title="Priority & Operations Intelligence"
        description="Measurement-based priority ranking, ASME B16.34 compliance, technician load balancing, and engineering copilot."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBatchReprioritize(false)}
              disabled={busyId !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition shadow-2xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyId === "batch_rerank" ? "animate-spin" : ""}`} />
              <span>Re-Rank Queue</span>
            </button>
            <button
              type="button"
              onClick={() => handleBatchReprioritize(true)}
              disabled={busyId !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-xs disabled:opacity-50"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{busyId === "batch_assign" ? "Assigning..." : "Auto-Assign Unassigned"}</span>
            </button>
          </div>
        }
      />

      {actionBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            actionBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {actionBanner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </div>
          <button onClick={() => setActionBanner(null)} className="text-[11px] font-bold opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Top AI Telemetry KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Evaluated Valves</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{analytics?.total_jobs_evaluated ?? jobs.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Avg Risk Score: {analytics?.average_priority_score ?? 0}/100</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-[10px] font-bold text-rose-600 uppercase tracking-wider">
            <span>Emergency / Urgent</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-rose-600 mt-1">
            {(analytics?.priority_distribution?.EMERGENCY || 0) + (analytics?.priority_distribution?.URGENT || 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {analytics?.priority_distribution?.EMERGENCY || 0} Emergency · {analytics?.priority_distribution?.URGENT || 0} Urgent
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
            <span>Projected Reclaim ROI</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1">
            PKR {((analytics?.financial_roi?.projected_net_savings_pkr || 0) / 1000000).toFixed(2)}M
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Net savings vs new valves</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-[10px] font-bold text-amber-700 uppercase tracking-wider">
            <span>Condemn / Scrap Flags</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-1">{analytics?.condemn_flagged_count || 0}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Wall loss &ge;25% or ROI &gt;65%</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
            <span>ASME Hydro Pass Rate</span>
            <Gauge className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-indigo-700 mt-1">{analytics?.hydro_compliance?.pass_rate_pct ?? 100}%</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {analytics?.hydro_compliance?.passed || 0} Pass / {analytics?.hydro_compliance?.failed || 0} Fail
          </p>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: "queue", label: "Priority Queue", icon: Cpu },
          { key: "copilot", label: "Engineering Copilot", icon: MessageSquare },
          { key: "workforce", label: "Workforce & ASME Standards", icon: Activity },
          { key: "engines", label: "Modules & Integrations", icon: Info },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? "text-emerald-400" : "text-slate-400"}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE AUTO-PRIORITIZED QUEUE */}
      {activeTab === "queue" && (
        <div className="space-y-3">
          {loading ? (
            <div className="p-12 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
              Evaluating industrial measurement queue...
            </div>
          ) : jobs.length === 0 ? (
            <div className="p-12 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500">
              No reclamation jobs registered yet. Register a valve with measurements to view priority ranking.
            </div>
          ) : (
            jobs.map((job, idx) => {
              let recOps: string[] = [];
              try {
                if (job.ai_recommended_operations) recOps = JSON.parse(job.ai_recommended_operations);
              } catch {
                recOps = [];
              }
              return (
                <div
                  key={job.id}
                  className={`bg-white rounded-xl border p-4 sm:p-5 shadow-2xs transition hover:border-slate-300 ${
                    job.ai_condemn_recommended ? "border-amber-300 bg-amber-50/20" : "border-slate-200/90"
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Rank Pill & Score Gauge */}
                      <div className="flex flex-col items-center shrink-0 gap-1">
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          QUEUE #{job.queue_rank || idx + 1}
                        </span>
                        <div
                          className={`w-14 h-14 rounded-xl border flex flex-col items-center justify-center font-mono ${scoreColorClass(
                            job.ai_priority_score || 0
                          )}`}
                        >
                          <span className="text-lg font-extrabold leading-none">
                            {Math.round(job.ai_priority_score || 0)}
                          </span>
                          <span className="text-[9px] font-semibold opacity-75">/100</span>
                        </div>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/jobs/${job.id}`}
                            className="font-mono text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
                          >
                            <span>{job.tracking_id}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${priorityBadgeClass(
                              job.priority
                            )}`}
                          >
                            {job.priority}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                            {job.status?.replace(/_/g, " ")}
                          </span>
                          {job.ai_condemn_recommended && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-white">
                              SCRAP / CONDEMN FLAG
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-bold text-slate-900">{job.valve_description}</h3>

                        <p className="text-xs text-slate-600 leading-relaxed">
                          {job.ai_priority_reasoning || "Evaluated via FFC Engineering Matrix"}
                        </p>

                        {/* Measurements & Specs Pills */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-mono">
                          <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                            {job.plant_name || job.source} {job.department_name ? `· ${job.department_name}` : ""}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                            {job.size || '4"'} {job.pressure_rating || "300#"}
                          </span>
                          {job.wall_thickness_loss_pct != null && (
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                job.wall_thickness_loss_pct >= 25
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-sky-50 text-sky-800"
                              }`}
                            >
                              Wall Loss: {job.wall_thickness_loss_pct}%
                            </span>
                          )}
                          {job.seat_pitting_depth_mm != null && (
                            <span className="px-2 py-0.5 bg-amber-50 text-amber-800 rounded font-bold">
                              Seat Pitting: {job.seat_pitting_depth_mm}mm
                            </span>
                          )}
                          {job.stem_runout_mm != null && (
                            <span className="px-2 py-0.5 bg-purple-50 text-purple-800 rounded font-bold">
                              Stem Runout: {job.stem_runout_mm}mm
                            </span>
                          )}
                          {job.leakage_severity && job.leakage_severity !== "NONE" && (
                            <span className="px-2 py-0.5 bg-rose-50 text-rose-800 rounded font-bold">
                              Leak: {job.leakage_severity}
                            </span>
                          )}
                          {job.ai_estimated_hours && (
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded">
                              Est: {job.ai_estimated_hours} hrs
                            </span>
                          )}
                        </div>

                        {recOps.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-1">
                            <span className="text-[10px] text-slate-400 font-semibold mr-1">AI Scope:</span>
                            {recOps.slice(0, 4).map((op) => (
                              <span
                                key={op}
                                className="px-1.5 py-0.5 bg-emerald-50/70 border border-emerald-200/70 text-emerald-900 rounded text-[10px]"
                              >
                                {op}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Action Controls */}
                    <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                      <div className="text-left lg:text-right">
                        <p className="text-[10px] text-slate-400 uppercase font-semibold">Assigned Technician</p>
                        <p className="text-xs font-bold text-slate-800">
                          {job.technician_name || "Unassigned"}
                        </p>
                        {job.ai_new_valve_cost && job.ai_estimated_repair_cost && (
                          <p className="text-[10px] text-emerald-700 font-mono mt-0.5">
                            Est. Repair PKR {Math.round(job.ai_estimated_repair_cost).toLocaleString()}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAutoAssignOne(job.id)}
                          disabled={busyId === `assign_${job.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold transition disabled:opacity-50"
                        >
                          <UserCheck className="w-3 h-3 text-emerald-400" />
                          <span>{busyId === `assign_${job.id}` ? "..." : "Auto-Assign"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAutoPartsOne(job.id)}
                          disabled={busyId === `parts_${job.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-semibold transition disabled:opacity-50"
                        >
                          <PackagePlus className="w-3 h-3" />
                          <span>{busyId === `parts_${job.id}` ? "..." : "AI Parts"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: REAL MULTI-TURN STREAMING SHOP FLOOR AI COPILOT */}
      {activeTab === "copilot" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col min-h-[560px]">
          <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>Engineering &amp; Operations Copilot</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    engineStatus?.llm_ready
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-amber-50 text-amber-900 border border-amber-300"
                  }`}
                >
                  {engineStatus?.llm_ready
                    ? `${String(engineStatus.active_llm?.provider).toUpperCase()} · ${engineStatus.active_llm?.model}`
                    : "API KEY REQUIRED"}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Multi-turn engineering assistant with live database dossier retrieval.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveSessionId(null);
                  setCopilotHistory([]);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
              <Link
                href="/settings?tab=ai"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-semibold transition"
              >
                <SettingsIcon className="w-3.5 h-3.5 text-slate-500" />
                <span>AI Key Setup</span>
              </Link>
            </div>
          </div>

          {/* Honest Missing Credential Notice — Zero Fake AI */}
          {engineStatus && !engineStatus.llm_ready && (
            <div className="m-4 mb-0 p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">No Live LLM API Key Configured Yet</p>
                  <p className="text-[11px] text-amber-900 mt-0.5">
                    To avoid fake or hardcoded responses, the conversational Copilot requires a real LLM key (Google Gemini, Groq free tier, OpenAI, OpenRouter, or local Ollama).
                  </p>
                </div>
              </div>
              <Link
                href="/settings?tab=ai"
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs shrink-0 text-center"
              >
                Configure AI Key →
              </Link>
            </div>
          )}

          {/* Persistent Conversation Sessions Bar */}
          {copilotSessions.length > 0 && (
            <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-100 flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0 flex items-center gap-1">
                <MessageSquare className="w-3 h-3" /> History:
              </span>
              {copilotSessions.map((s) => (
                <div
                  key={s.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border shrink-0 ${
                    activeSessionId === s.id
                      ? "bg-slate-900 text-white border-slate-900 font-semibold"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadSessionMessages(s.id)}
                    className="max-w-[160px] truncate"
                    title={s.title}
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteCopilotSession(s.id).catch(() => {});
                      setCopilotSessions((prev) => prev.filter((x) => x.id !== s.id));
                      if (activeSessionId === s.id) {
                        setActiveSessionId(null);
                        setCopilotHistory([]);
                      }
                    }}
                    className="opacity-60 hover:opacity-100 hover:text-rose-400"
                    title="Delete session"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Quick Demo Chips */}
          <div className="px-4 py-2.5 bg-slate-50/40 border-b border-slate-100 flex flex-wrap gap-1.5">
            {COPILOT_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => askCopilot(p)}
                disabled={copilotLoading}
                className="px-2.5 py-1 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-full text-[11px] font-medium text-slate-700 transition disabled:opacity-50"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div ref={chatScrollRef} className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[460px]">
            {copilotHistory.length === 0 && (
              <div className="text-center py-12 text-xs text-slate-400 space-y-2">
                <Cpu className="w-8 h-8 mx-auto text-slate-300" />
                <p>Ask any engineering, valve triage, ASME test, or follow-up question against your live workshop database.</p>
              </div>
            )}

            {copilotHistory.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-3xl rounded-xl p-3.5 text-xs space-y-2.5 ${
                    msg.role === "user"
                      ? "bg-slate-900 text-white"
                      : msg.isError
                      ? "bg-rose-50 border border-rose-200 text-rose-900"
                      : "bg-slate-50 border border-slate-200 text-slate-800"
                  }`}
                >
                  {msg.engine && !msg.isError && (
                    <div className="flex items-center gap-2">
                      <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold">
                        {msg.engine}
                      </span>
                      {msg.latencyMs != null && (
                        <span className="text-[10px] font-mono text-slate-400">{msg.latencyMs}ms</span>
                      )}
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap">
                    {msg.text || (copilotLoading && i === copilotHistory.length - 1 ? "Thinking..." : "")}
                  </p>

                  {msg.isError && i > 0 && copilotHistory[i - 1]?.role === "user" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => askCopilot(copilotHistory[i - 1].text)}
                        className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-[11px] font-semibold"
                      >
                        Retry
                      </button>
                      <Link
                        href="/settings?tab=ai"
                        className="px-2.5 py-1 bg-white border border-rose-300 text-rose-800 rounded-lg text-[11px] font-semibold"
                      >
                        Check AI Key
                      </Link>
                    </div>
                  )}

                  {msg.jobs && msg.jobs.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {msg.jobs.map((mj: any) => (
                        <Link
                          key={mj.id}
                          href={`/jobs/${mj.id}`}
                          className="p-2.5 bg-white border border-slate-200 hover:border-emerald-400 rounded-xl flex items-center justify-between gap-2 transition"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] font-bold text-emerald-700">{mj.tracking_id}</p>
                            <p className="text-[11px] font-semibold text-slate-900 truncate">{mj.valve_description}</p>
                            <p className="text-[10px] text-slate-500">{mj.department}</p>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold shrink-0">
                            {Math.round(mj.ai_priority_score)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askCopilot();
            }}
            className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask e.g. 'Why is our #1 valve prioritized and what hydro test does it need?'"
              className="flex-1 px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {copilotLoading ? (
              <button
                type="button"
                onClick={() => streamAbortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!question.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            )}
          </form>
        </div>
      )}

      {/* TAB 3: TECHNICIAN WORKLOAD & INTERACTIVE ASME B16.34 STANDARDS */}
      {activeTab === "workforce" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Technician Workload Matrix */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Technician Workload & Load Balancer</h2>
                <p className="text-[11px] text-slate-500">Real active job count & predicted remaining machining hours.</p>
              </div>
              <Wrench className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="space-y-3">
              {(analytics?.technician_workload || []).map((t: any, i: number) => {
                const pct = Math.min(100, Math.round((t.load_index / 60) * 100));
                return (
                  <div key={t.technician_id} className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        {t.full_name}{" "}
                        {i === 0 && (
                          <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[9px] font-bold">
                            OPTIMAL NEXT ASSIGN
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-[11px] text-slate-600">
                        {t.active_jobs_count} jobs · {t.active_estimated_hours} hrs
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct > 75 ? "bg-rose-500" : pct > 45 ? "bg-amber-500" : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.max(8, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive ASME B16.34 & API 598 Calculator */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">ASME B16.34 / API 598 Test Pressure Engine</h2>
                <p className="text-[11px] text-slate-500">Live engineering lookup used automatically during hydrostatic testing.</p>
              </div>
              <Gauge className="w-4 h-4 text-indigo-600" />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Valve Size</label>
                <select
                  value={calcSize}
                  onChange={(e) => setCalcSize(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                >
                  {['1"', '2"', '3"', '4"', '6"', '8"', '10"', '12"', '16"'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">ANSI Class</label>
                <select
                  value={calcRating}
                  onChange={(e) => setCalcRating(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                >
                  {["150#", "300#", "400#", "600#", "900#", "1500#", "2500#"].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Body Material</label>
                <select
                  value={calcMaterial}
                  onChange={(e) => setCalcMaterial(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                >
                  <option value="WCB Carbon Steel">WCB Carbon Steel (Grp 1.1)</option>
                  <option value="SS316 / CF8M">SS316 / CF8M (Grp 2.2)</option>
                  <option value="ASTM A217 WC6 Alloy">WC6 Chrome-Moly Alloy (Grp 1.9)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Valve Type</label>
                <select
                  value={calcType}
                  onChange={(e) => setCalcType(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                >
                  {["Safety", "Gate", "Globe", "Control", "Check", "Ball", "Butterfly"].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            {standardsPreview && (
              <div className="p-4 bg-slate-50 border border-slate-200 text-slate-900 rounded-xl grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-[10px] text-slate-500 font-semibold uppercase">Shell Body Hydro</p>
                  <p className="text-lg font-mono font-bold text-emerald-700">
                    {standardsPreview.required_body_shell_psi} PSI
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 font-semibold uppercase">Seat Hydro Target</p>
                  <p className="text-lg font-mono font-bold text-slate-900">
                    {standardsPreview.required_seat_hydro_psi} PSI
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 font-semibold uppercase">Min Hold Time</p>
                  <p className="text-lg font-mono font-bold text-amber-700">
                    {standardsPreview.min_shell_duration_seconds}s ({standardsPreview.required_min_duration_minutes}m)
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-200 text-[11px] text-slate-600 flex flex-wrap justify-between gap-2">
                  <span>CWP @ 100°F: {standardsPreview.cwp_rating_psi} PSI</span>
                  <span>Bi-Directional Seat Check: {standardsPreview.bi_directional_seat_test_required ? "Required" : "Uni-Directional"}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SYSTEM ENGINES & EXTERNAL API DEPENDENCY TRANSPARENCY */}
      {activeTab === "engines" && engineStatus && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Built-In Engineering Modules</h2>
            <div className="space-y-2.5">
              {Object.entries(engineStatus.built_in_engines || {}).map(([key, info]: [string, any]) => (
                <div key={key} className="p-3 bg-emerald-50/50 border border-emerald-200/70 rounded-xl flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900 capitalize">{key.replace(/_/g, " ")}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{info.description}</p>
                  </div>
                  <span className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-bold shrink-0">
                    {info.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">External Model &amp; Notification Providers</h2>
            <div className="space-y-2.5">
              {Object.entries(engineStatus.external_integrations || {}).map(([key, info]: [string, any]) => (
                <div key={key} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 capitalize">{key.replace(/_/g, " ")}</p>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        info.configured
                          ? "bg-emerald-600 text-white"
                          : "bg-amber-100 text-amber-900 border border-amber-200"
                      }`}
                    >
                      {info.configured ? "CONNECTED" : "ENV KEY NOT SET"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Fallback Active: <span className="font-medium text-slate-800">{info.fallback_behavior}</span>
                  </p>
                  <p className="text-[10px] font-mono text-slate-400">
                    Env Var(s): {info.env_var || (info.env_vars || []).join(", ")}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
