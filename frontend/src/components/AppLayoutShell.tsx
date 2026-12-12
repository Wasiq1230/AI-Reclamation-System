"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import Navigation from "@/components/Navigation";
import TopBar from "@/components/TopBar";
import GlobalSearchModal from "@/components/GlobalSearchModal";
import BottomNav from "@/components/BottomNav";
import MobileBackHandler from "@/components/MobileBackHandler";
import { WifiOff } from "lucide-react";

export default function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  // Monitor network connectivity for mobile awareness
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    if (typeof window !== "undefined") {
      setIsOffline(!navigator.onLine);
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
    }
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Global keyboard shortcut: Ctrl+K or Cmd+K opens the command palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const isAuthPage =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/forgot-password";

  if (isAuthPage) {
    return <main className="min-h-[100dvh] bg-white">{children}</main>;
  }

  return (
    <div suppressHydrationWarning className="flex h-[100dvh] w-full overflow-hidden bg-white text-slate-900 font-sans">
      {/* Capacitor Android Back Button State Machine */}
      <MobileBackHandler />

      {/* Streamlined Grouped Navigation (Desktop Only on md+) */}
      <Navigation
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
      />

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-hidden">
        {/* Subtle Offline Warning Banner */}
        {isOffline && (
          <div className="bg-amber-600 text-white text-[11px] font-semibold px-4 py-1.5 flex items-center justify-center gap-2 shrink-0 animate-in slide-in-from-top duration-200">
            <WifiOff className="w-3.5 h-3.5" />
            <span>You are currently offline. Changes will sync when network is restored.</span>
          </div>
        )}

        {/* Minimal Top Bar */}
        <TopBar
          onOpenSearch={() => setIsSearchOpen(true)}
          onToggleSidebar={() => setIsCollapsed(!isCollapsed)}
          isSidebarOpen={!isCollapsed}
        />

        {/* Content Area with smooth scrolling & safe bottom clearance across mobile & desktop */}
        <main className="flex-1 flex flex-col overflow-y-auto no-scrollbar focus:outline-none pb-20 lg:pb-6">
          <div className="flex-1">{children}</div>

          <footer className="no-print mt-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2 max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-200/60 select-none">
            <span>FFC Fabrication Shop · Goth Machhi</span>
            <span>© Muhammad Wasiq Hussain</span>
          </footer>
        </main>

        {/* Mobile Bottom Navigation Bar (<lg) */}
        <BottomNav />
      </div>

      {/* Global Command Palette */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />
    </div>
  );
}
