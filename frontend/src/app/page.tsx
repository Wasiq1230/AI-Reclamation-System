"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  Wrench,
  Layers,
  Clock,
  CheckCircle2,
  Award,
  AlertTriangle,
  Building,
  FilePlus2,
  ScanLine,
  Aperture,
  TableProperties,
  Factory,
  RefreshCw,
  ArrowRight,
  ChevronRight,
  TrendingUp,
  Camera,
  Cpu
} from "lucide-react";
import PageHeader from "@/components/PageHeader";

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [recentJobs, setRecentJobs] = useState<any[]>([]);
  const [aiAnalytics, setAiAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.ensureAuthenticated();
      const [dashData, jobsData, aiData] = await Promise.all([
        api.getDashboard(),
        api.getJobs({ sort_by: "ai_priority", limit: 6 }).catch(() => ({ items: [] })),
        api.getAutomationAnalytics().catch(() => null),
      ]);
      setMetrics(dashData);
      setRecentJobs(jobsData.items || []);
      setAiAnalytics(aiData);
    } catch (err: any) {
      setError(err.message || "Failed to load dashboard metrics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-2.5">
          <RefreshCw className="w-6 h-6 animate-spin text-slate-400" />
          <p className="text-xs text-slate-500 font-medium">Loading shop metrics...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 sm:p-8 max-w-xl mx-auto my-12">
        <div className="p-5 bg-rose-50/90 border border-rose-200 rounded-2xl text-rose-800 text-xs space-y-3 shadow-xs">
          <p className="font-semibold text-sm">Failed to connect to backend service</p>
          <p className="text-rose-600 leading-relaxed">{error}</p>
          <div className="flex items-center gap-2.5 pt-1">
            <button
              onClick={fetchDashboard}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-medium transition cursor-pointer active:scale-95"
            >
              Retry Connection
            </button>
            <Link
              href="/login"
              className="px-4 py-2 bg-white border border-rose-300 hover:bg-rose-50 text-rose-800 rounded-xl font-medium transition cursor-pointer active:scale-95"
            >
              Sign In to Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ffc-page">
      {/* Top Header */}
      <PageHeader
        title="Fabrication Shop Operations"
        description="Fauji Fertilizer Company Ltd. · Plant 1, Plant 2 & External Reclamation Workload"
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={fetchDashboard}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[36px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition active:scale-95 shadow-2xs shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
              <span>Refresh</span>
            </button>
            <Link
              href="/jobs/scan"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[36px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition active:scale-95 shadow-2xs shrink-0"
            >
              <ScanLine className="w-3.5 h-3.5 text-slate-400" />
              <span>Certificate Scanner</span>
            </Link>
            <Link
              href="/valve-scanner"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[36px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition active:scale-95 shadow-2xs shrink-0"
            >
              <Aperture className="w-3.5 h-3.5 text-emerald-600" />
              <span>AI Valve Scanner</span>
            </Link>
            <Link
              href="/jobs/new"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[36px] text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition active:scale-95 shadow-2xs shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Register Valve</span>
            </Link>
          </div>
        }
      />

      {/* Unified Metric Strip */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs divide-y sm:divide-y-0 sm:divide-x divide-slate-100 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 overflow-hidden">
        {/* Total Orders */}
        <Link href="/jobs" className="p-3.5 sm:p-5 flex flex-col justify-between hover:bg-slate-50/80 active:bg-slate-100 transition group cursor-pointer active-press">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider group-hover:text-slate-700 transition">Total Orders</span>
            <Wrench className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {metrics?.total_jobs || 0}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Tracking files</div>
        </Link>

        {/* Valve Units */}
        <Link href="/jobs" className="p-3.5 sm:p-5 flex flex-col justify-between bg-slate-50/40 hover:bg-slate-50 active:bg-slate-100 transition group cursor-pointer active-press">
          <div className="flex items-center justify-between gap-2 text-slate-500 mb-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider group-hover:text-emerald-700 transition">Physical Valves</span>
            <Layers className="w-4 h-4 text-emerald-600 group-hover:scale-110 transition shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-800 tracking-tight">
            {metrics?.total_valve_quantity || 0}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Units in inventory</div>
        </Link>

        {/* In Progress */}
        <Link href="/workflow" className="p-3.5 sm:p-5 flex flex-col justify-between hover:bg-slate-50/80 active:bg-slate-100 transition group cursor-pointer active-press">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider group-hover:text-sky-700 transition">Reclamation</span>
            <Clock className="w-4 h-4 text-sky-500 group-hover:scale-110 transition" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-sky-700 tracking-tight">
            {metrics?.jobs_in_progress || 0}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Machining & lapping</div>
        </Link>

        {/* Pressure Testing */}
        <Link href="/inspections" className="p-3.5 sm:p-5 flex flex-col justify-between hover:bg-slate-50/80 active:bg-slate-100 transition group cursor-pointer active-press">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider group-hover:text-indigo-700 transition">Hydro Testing</span>
            <Layers className="w-4 h-4 text-indigo-500 group-hover:scale-110 transition" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-indigo-700 tracking-tight">
            {metrics?.jobs_in_testing || 0}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">U/S, D/S & body test</div>
        </Link>

        {/* Certificates Issued */}
        <Link href="/certificates" className="p-3.5 sm:p-5 flex flex-col justify-between hover:bg-slate-50/80 active:bg-slate-100 transition group cursor-pointer active-press">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider group-hover:text-teal-700 transition">Certified</span>
            <Award className="w-4 h-4 text-teal-600 group-hover:scale-110 transition" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-teal-700 tracking-tight">
            {metrics?.jobs_certificates_issued || 0}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">QF-003-05-307 signed</div>
        </Link>

        {/* Overdue / Emergency */}
        <Link href="/jobs?priority=EMERGENCY" className="p-3.5 sm:p-5 flex flex-col justify-between hover:bg-slate-50/80 active:bg-slate-100 transition group cursor-pointer active-press">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider group-hover:text-rose-700 transition">Emergency / Overdue</span>
            <AlertTriangle className={`w-4 h-4 ${metrics?.jobs_overdue > 0 ? "text-rose-500" : "text-slate-300"}`} />
          </div>
          <div className={`text-xl sm:text-2xl font-bold tracking-tight ${metrics?.jobs_overdue > 0 ? "text-rose-600" : "text-slate-700"}`}>
            {metrics?.jobs_overdue || 0}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">High priority action</div>
        </Link>
      </div>

      {/* Main Content Layout: Plant 1 & Plant 2 Departmental Load */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Plant 1 (Fertilizer) */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 rounded">
                PLANT 1
              </span>
              <span className="text-xs text-slate-500">
                {metrics?.plant1_metric?.total_jobs || 0} jobs · {metrics?.plant1_metric?.total_valve_qty || 0} valves
              </span>
            </div>
            <Link
              href="/jobs?source=PLANT_1"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 group"
            >
              <span>View register</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {metrics?.plant1_metric?.departments?.map((dept: any) => (
              <div
                key={dept.department_id}
                className="px-5 py-3.5 flex items-center justify-between hover:bg-slate-50/70 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {dept.department_name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded">
                      {dept.department_code}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3">
                    <span className="text-emerald-700 font-medium">{dept.completed_jobs} completed</span>
                    <span>·</span>
                    <span className="text-sky-700 font-medium">{dept.in_progress_jobs} in progress</span>
                    <span>·</span>
                    <span>{dept.certificates_issued} certified</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-slate-900 font-mono">
                    {dept.total_jobs}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {dept.total_valve_qty} valve units
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Plant 2 (Chemical) */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-sky-100 text-sky-800 rounded">
                PLANT 2
              </span>
              <span className="text-xs text-slate-500">
                {metrics?.plant2_metric?.total_jobs || 0} jobs · {metrics?.plant2_metric?.total_valve_qty || 0} valves
              </span>
            </div>
            <Link
              href="/jobs?source=PLANT_2"
              className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1 group"
            >
              <span>View register</span>
              <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {metrics?.plant2_metric?.departments?.map((dept: any) => (
              <div
                key={dept.department_id}
                className="px-5 py-3.5 flex items-center justify-between hover:bg-slate-50/70 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {dept.department_name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded">
                      {dept.department_code}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3">
                    <span className="text-emerald-700 font-medium">{dept.completed_jobs} completed</span>
                    <span>·</span>
                    <span className="text-sky-700 font-medium">{dept.in_progress_jobs} in progress</span>
                    <span>·</span>
                    <span>{dept.certificates_issued} certified</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-slate-900 font-mono">
                    {dept.total_jobs}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {dept.total_valve_qty} valve units
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 bg-slate-50/60 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-2 px-5">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            <span>Plant 2 covers Ammonia, Urea, and Machinery. Utilities belongs to Plant 1.</span>
          </div>
        </div>
      </div>

      {/* External Customers / Miscellaneous Workload */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <Building className="w-4 h-4 text-slate-400" />
            <h3 className="text-sm font-bold text-slate-900">External Client Workload</h3>
          </div>
          <Link
            href="/customers"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 group"
          >
            <span>Manage customers</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-100">
            <span className="text-slate-400 font-medium">External Jobs</span>
            <div className="text-xl font-bold text-slate-900 font-mono mt-1">
              {metrics?.external_metric?.total_jobs || 0}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {metrics?.external_metric?.total_valve_qty || 0} valves from external plants
            </p>
          </div>

          <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-100">
            <span className="text-slate-400 font-medium">Completed & Certified</span>
            <div className="text-xl font-bold text-emerald-700 font-mono mt-1">
              {metrics?.external_metric?.certificates_issued || 0}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {metrics?.external_metric?.completed_jobs || 0} jobs delivered
            </p>
          </div>

          <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-100">
            <span className="text-slate-400 font-medium">Active External Accounts</span>
            <div className="text-xl font-bold text-slate-900 font-mono mt-1">
              {metrics?.external_metric?.customers?.length || 0}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Registered corporate clients
            </p>
          </div>
        </div>
      </div>

      {/* Operations Intelligence & Reclamation Economics Summary */}
      {aiAnalytics && (
        <div className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-emerald-700 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Operations Intelligence &amp; Reclamation Economics
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Projected Net Savings:{" "}
                <span className="font-mono font-semibold text-emerald-700">
                  PKR {Math.round(aiAnalytics?.financial_roi?.projected_net_savings_pkr || 0).toLocaleString()}
                </span>{" "}
                · Avg Risk Score: <span className="font-mono font-semibold text-slate-800">{aiAnalytics?.average_priority_score ?? 0}/100</span> ·{" "}
                Condemn Flags: <span className="font-mono font-semibold text-amber-700">{aiAnalytics?.condemn_flagged_count || 0}</span> ·{" "}
                Hydro Compliance: <span className="font-mono font-semibold text-slate-800">{aiAnalytics?.hydro_compliance?.pass_rate_pct ?? 100}%</span>
              </p>
            </div>
          </div>
          <Link
            href="/automation"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition shrink-0"
          >
            <span>Open Priority &amp; Copilot</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Prioritized Shop Queue (Real Database Records) */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <TableProperties className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">Prioritized Shop Queue</h3>
          </div>
          <Link
            href="/jobs"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 group"
          >
            <span>View full register</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
          </Link>
        </div>

        {recentJobs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No reclamation jobs recorded yet. Register your first valve to begin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
                <tr>
                  <th className="px-5 py-3">Queue / Tracking ID</th>
                  <th className="px-4 py-3">Valve Description & Tag</th>
                  <th className="px-4 py-3">Origin / Plant</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">AI Score & Priority</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentJobs.map((job, idx) => (
                  <tr key={job.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3 font-mono font-bold text-slate-900">
                      <Link href={`/jobs/${job.id}`} className="hover:text-emerald-700 transition inline-flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px]">#{job.queue_rank || idx + 1}</span>
                        <span>{job.tracking_id}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 truncate max-w-xs">
                        {job.valve_description || "Industrial Valve"}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        Tag: {job.valve_tag_no || "N/A"} {job.seat_pitting_depth_mm != null ? `· Pit ${job.seat_pitting_depth_mm}mm` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {job.source === "PLANT_1" ? (job.department_name || "Plant 1") : job.source === "PLANT_2" ? (job.department_name || "Plant 2") : job.customer_name || "External"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700">
                        {job.status?.replace(/_/g, " ") || "Received"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono text-[10px] font-bold text-emerald-900">
                          {Math.round(job.ai_priority_score ?? 35)}/100
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            job.priority === "EMERGENCY"
                              ? "bg-rose-100 text-rose-800 border-rose-300"
                              : job.priority === "URGENT"
                              ? "bg-amber-100 text-amber-900 border-amber-300"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {job.priority || "NORMAL"}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/jobs/${job.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 transition"
                      >
                        <span>Inspect</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
