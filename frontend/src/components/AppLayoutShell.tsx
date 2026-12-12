"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "./app-shell";
import GlobalSearchModal from "./GlobalSearchModal";
import BottomNav from "./BottomNav";
import MobileBackHandler from "./MobileBackHandler";

export default function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    const handleCustomOpen = () => setIsSearchOpen(true);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("ffc:open-search", handleCustomOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("ffc:open-search", handleCustomOpen);
    };
  }, []);

  const isAuthPage =
    pathname === "/login" || pathname === "/register" || pathname === "/forgot-password";

  if (isAuthPage) {
    return (
      <>
        <MobileBackHandler />
        {children}
      </>
    );
  }

  return (
    <>
      <MobileBackHandler />
      <AppShell onOpenSearch={() => setIsSearchOpen(true)}>{children}</AppShell>
      <BottomNav />
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />
    </>
  );
}
