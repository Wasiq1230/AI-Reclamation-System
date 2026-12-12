"use client";

import React from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AppHeader } from "@/components/app-header";
import { cn } from "@/lib/utils";

interface AppShellProps {
	children: React.ReactNode;
	onOpenSearch?: () => void;
}

export function AppShell({ children, onOpenSearch }: AppShellProps) {
	return (
		<SidebarProvider
			className={cn(
				"[--app-wrapper-max-width:80rem]",
				"[--app-header-height:3rem]"
			)}
		>
			<AppSidebar onOpenSearch={onOpenSearch} />
			<SidebarInset className="bg-muted dark:bg-background min-w-0 flex flex-col">
				<AppHeader onOpenSearch={onOpenSearch} />
				<main className="flex flex-1 flex-col p-4 md:p-6 mx-auto w-full max-w-(--app-wrapper-max-width) min-w-0">
					{children}
				</main>
				<footer className="no-print mx-auto w-full max-w-(--app-wrapper-max-width) px-4 md:px-6 pb-20 md:pb-5 pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-muted-foreground border-t border-border/50">
					<span>Fauji Fertilizer Company Ltd. · QF-003-05-307 Valve Reclamation</span>
					<span className="font-medium">Copyright &copy; Muhammad Wasiq Hussain</span>
				</footer>
			</SidebarInset>
		</SidebarProvider>
	);
}
