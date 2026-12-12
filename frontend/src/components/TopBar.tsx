"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Search,
  Menu,
  Plus,
  ShieldCheck,
  ChevronRight,
  UserCheck,
  RefreshCw,
  Bell,
  Cpu,
  AlertTriangle,
  Check,
  X
} from "lucide-react";
import { getStoredUser, api } from "@/lib/api";

interface TopBarProps {
  onOpenSearch: () => void;
  onToggleSidebar: () => void;
  isSidebarOpen: boolean;
}

// Route to breadcrumb title mapping
const routeLabels: Record<string, string> = {
  jobs: "Master Register",
  new: "Register Reclamation",
  scan: "Certificate Scanner",
  photos: "Valve Photos Gallery",
  workflow: "Workflow Board",
  inspections: "Inspection & Testing",
  certificates: "Certificates Registry",
  editor: "Certificate Editor",
  financials: "Reclamation Records",
  organizations: "Plants & Departments",
  customers: "External Customers",
  reports: "Reports & Analytics",
  users: "Users & Roles",
  audit: "Audit Logs",
  settings: "System Settings",
  automation: "Priority & Copilot",
  login: "Authentication",
};

export default function TopBar({
  onOpenSearch,
  onToggleSidebar,
  isSidebarOpen,
}: TopBarProps) {
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const loadAlerts = async () => {
    try {
      const res = await api.getAlerts(true);
      if (Array.isArray(res)) setAlerts(res);
    } catch {
      // ignore on unauthenticated/login route
    }
  };

  useEffect(() => {
    setCurrentUser(getStoredUser());
    loadAlerts();
    const onAuthChanged = () => {
      setCurrentUser(getStoredUser());
      loadAlerts();
    };
    window.addEventListener("auth-changed", onAuthChanged);
    const interval = setInterval(loadAlerts, 30000);
    return () => {
      window.removeEventListener("auth-changed", onAuthChanged);
      clearInterval(interval);
    };
  }, []);

  if (pathname === "/login" || pathname === "/register" || pathname === "/forgot-password") return null;

  // Build breadcrumbs
  const pathSegments = pathname.split("/").filter(Boolean);
  const breadcrumbs = pathSegments.map((segment, idx) => {
    const href = "/" + pathSegments.slice(0, idx + 1).join("/");
    const isLast = idx === pathSegments.length - 1;
    const label = routeLabels[segment] || segment.toUpperCase();
    return { href, label, isLast };
  });

  return (
    <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 pt-[env(safe-area-inset-top,0px)] min-h-[3.5rem]">
      {/* Left: Mobile/Tablet FFC Logo + Desktop Sidebar toggle + Breadcrumbs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        {/* Official FFC Logo on mobile & tablet (desktop >=lg displays it inside Navigation sidebar) */}
        <Link
          href="/"
          className="flex lg:hidden items-center shrink-0 group active:scale-95 transition-transform"
          title="FFC Valve Reclamation System - Home"
        >
          <img
            src="/ffc-logo.png"
            alt="FFC Official Logo"
            className="h-6 w-auto object-contain"
          />
        </Link>

        <div className="h-4 w-px bg-slate-200 shrink-0 lg:hidden" />

        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden lg:inline-flex items-center justify-center h-9 w-9 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30 shrink-0"
          title={isSidebarOpen ? "Collapse navigation" : "Expand navigation"}
          aria-label="Toggle navigation"
        >
          <Menu className="w-4 h-4" />
        </button>

        {/* Minimal Breadcrumb trail - shows only active page name on mobile */}
        <nav aria-label="Breadcrumb" className="flex items-center text-xs text-slate-500 overflow-x-auto no-scrollbar whitespace-nowrap min-w-0">
          <Link href="/" className="hover:text-slate-900 font-medium transition shrink-0 hidden sm:inline">
            Shop
          </Link>
          {breadcrumbs.map((crumb) => (
            <React.Fragment key={crumb.href}>
              <ChevronRight className="w-3 h-3 text-slate-300 mx-1 shrink-0 hidden sm:inline" />
              {crumb.isLast ? (
                <span className="font-semibold text-slate-900 truncate">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="hover:text-slate-900 transition truncate hidden md:inline"
                >
                  {crumb.label}
                </Link>
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>

      {/* Right: Global Search, Plant status badge, New Valve shortcut */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Minimal Global Search Trigger (Raycast style) */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="group flex items-center justify-center gap-2 h-9 px-2.5 xl:px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg text-xs text-slate-500 hover:text-slate-800 transition shadow-2xs"
          title="Search anything (Ctrl+K)"
        >
          <Search className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition shrink-0" />
          <span className="hidden xl:inline font-normal">Quick search...</span>
          <kbd className="hidden xl:inline-flex items-center text-[10px] font-mono px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-400 group-hover:border-slate-300 transition">
            ⌘K
          </kbd>
        </button>

        {/* Sync / Refresh App from Server button */}
        <button
          type="button"
          onClick={() => api.reloadAppFromServer(true)}
          className="h-9 px-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg text-xs text-slate-500 hover:text-slate-800 transition shadow-2xs flex items-center gap-1.5"
          title="Sync latest updates from server"
          aria-label="Sync updates"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span className="hidden xl:inline text-[11px] font-medium">Sync</span>
        </button>

        {/* Priority & Copilot Quick Link */}
        <Link
          href="/automation"
          className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-slate-700 hover:text-slate-900 rounded-lg text-xs font-medium transition shadow-2xs shrink-0"
          title="Priority Queue & Engineering Copilot"
        >
          <Cpu className="w-3.5 h-3.5 text-slate-500" />
          <span className="hidden md:inline">Copilot</span>
        </Link>

        {/* Live Alerts Bell Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setAlertsOpen(!alertsOpen);
              if (!alertsOpen) loadAlerts();
            }}
            className="relative inline-flex items-center justify-center h-9 w-9 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg text-slate-600 hover:text-slate-900 transition shadow-2xs"
            title="Live Safety & Triage Alerts"
            aria-label="Live Alerts"
          >
            <Bell className={`w-4 h-4 ${alerts.length > 0 ? "text-rose-600" : "text-slate-500"}`} />
            {alerts.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                {alerts.length > 9 ? "9+" : alerts.length}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-14 sm:top-auto sm:mt-2 w-auto sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span className="text-xs font-bold text-slate-900">
                    Active AI & Safety Alerts ({alerts.length})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {alerts.length > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.acknowledgeAllAlerts().catch(() => {});
                        setAlerts([]);
                      }}
                      className="text-[10px] font-semibold text-emerald-700 hover:underline"
                    >
                      Acknowledge All
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(false)}
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {alerts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No unacknowledged critical alerts. Shop floor running nominal.
                  </div>
                ) : (
                  alerts.map((al) => (
                    <div key={al.id} className="p-3 hover:bg-slate-50/70 transition space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            al.severity === "CRITICAL"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {al.alert_type?.replace(/_/g, " ")}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.acknowledgeAlert(al.id).catch(() => {});
                            setAlerts((prev) => prev.filter((x) => x.id !== al.id));
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-emerald-700"
                        >
                          <Check className="w-3 h-3" /> Ack
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 leading-snug">{al.title}</p>
                      <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">{al.message}</p>
                      {al.job_id && (
                        <Link
                          href={`/jobs/${al.job_id}`}
                          onClick={() => setAlertsOpen(false)}
                          className="inline-block text-[10px] font-bold text-emerald-700 hover:underline"
                        >
                          Inspect {al.tracking_id || `Job #${al.job_id}`} →
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Plant status indicator */}
        <div className="hidden xl:flex items-center gap-2 h-9 px-2.5 bg-emerald-50/70 border border-emerald-200/60 rounded-lg text-[11px] text-emerald-800 font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
          <span>Goth Machhi Shop</span>
        </div>

        {/* Quick action button: Register Valve */}
        <Link
          href="/jobs/new"
          className="inline-flex items-center justify-center h-9 px-2.5 sm:px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95 shrink-0"
          title="Register New Valve"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline ml-1.5">Register Valve</span>
        </Link>
      </div>
    </header>
  );
}
