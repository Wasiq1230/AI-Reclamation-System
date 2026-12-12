"use client";

import React, { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { CustomTrigger } from "@/components/custom-trigger";
import { NavUser } from "@/components/nav-user";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { routeLabels } from "@/components/app-shared";
import { api } from "@/lib/api";
import {
	AlertTriangleIcon,
	BellIcon,
	CheckIcon,
	PlusIcon,
	RefreshCwIcon,
	SearchIcon,
	XIcon,
} from "lucide-react";

interface AppHeaderProps {
	onOpenSearch?: () => void;
}

export function AppHeader({ onOpenSearch }: AppHeaderProps) {
	const pathname = usePathname();
	const [alerts, setAlerts] = useState<any[]>([]);
	const [alertsOpen, setAlertsOpen] = useState(false);
	const dropdownRef = useRef<HTMLDivElement>(null);

	const loadAlerts = useCallback(async () => {
		try {
			const res = await api.getAlerts(true);
			if (Array.isArray(res)) setAlerts(res);
		} catch {
			// Ignore when unauthenticated
		}
	}, []);

	useEffect(() => {
		loadAlerts();
		const onAuthChanged = () => loadAlerts();
		window.addEventListener("auth-changed", onAuthChanged);
		const interval = setInterval(loadAlerts, 30000);
		return () => {
			window.removeEventListener("auth-changed", onAuthChanged);
			clearInterval(interval);
		};
	}, [loadAlerts]);

	useEffect(() => {
		if (!alertsOpen) return;
		const onOutside = (e: MouseEvent) => {
			if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
				setAlertsOpen(false);
			}
		};
		const onEsc = (e: KeyboardEvent) => {
			if (e.key === "Escape") setAlertsOpen(false);
		};
		document.addEventListener("mousedown", onOutside);
		document.addEventListener("keydown", onEsc);
		return () => {
			document.removeEventListener("mousedown", onOutside);
			document.removeEventListener("keydown", onEsc);
		};
	}, [alertsOpen]);

	const pathSegments = pathname.split("/").filter(Boolean);
	const breadcrumbs = pathSegments.map((segment, idx) => {
		const href = "/" + pathSegments.slice(0, idx + 1).join("/");
		const isLast = idx === pathSegments.length - 1;
		const isNumeric = /^\d+$/.test(segment);
		const label = isNumeric
			? `#${segment}`
			: routeLabels[segment] || segment.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
		return { href, label, isLast };
	});

	const handleOpenSearch = () => {
		if (onOpenSearch) {
			onOpenSearch();
		} else {
			window.dispatchEvent(new CustomEvent("ffc:open-search"));
		}
	};

	return (
		<header className="no-print sticky top-0 z-40 flex h-(--app-header-height,3rem) w-full shrink-0 items-center justify-between gap-2 border-b bg-background px-4 md:px-6 pt-[env(safe-area-inset-top,0px)]">
			<div className="flex items-center gap-2.5 min-w-0">
				<CustomTrigger place="navbar" />

				<Link href="/" className="md:hidden flex items-center gap-1.5 shrink-0">
					<img
						src="/ffc-logo.png"
						alt="FFC"
						width={60}
						height={24}
						className="h-6 w-[60px] min-w-[60px] shrink-0 object-contain rounded-sm bg-white p-0.5 border border-border/60"
					/>
				</Link>

				<Breadcrumb className="min-w-0">
					<BreadcrumbList className="flex-nowrap truncate">
						<BreadcrumbItem>
							{breadcrumbs.length === 0 ? (
								<BreadcrumbPage className="font-medium">Dashboard</BreadcrumbPage>
							) : (
								<BreadcrumbLink render={<Link href="/" />}>
									Dashboard
								</BreadcrumbLink>
							)}
						</BreadcrumbItem>
						{breadcrumbs.map((crumb) => (
							<Fragment key={crumb.href}>
								<BreadcrumbSeparator />
								<BreadcrumbItem className="truncate">
									{crumb.isLast ? (
										<BreadcrumbPage className="truncate font-medium">
											{crumb.label}
										</BreadcrumbPage>
									) : (
										<BreadcrumbLink
											render={<Link href={crumb.href} />}
											className="truncate"
										>
											{crumb.label}
										</BreadcrumbLink>
									)}
								</BreadcrumbItem>
							</Fragment>
						))}
					</BreadcrumbList>
				</Breadcrumb>
			</div>

			<div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
				<Button
					variant="outline"
					size="icon-sm"
					onClick={handleOpenSearch}
					className="md:hidden"
					aria-label="Open global search"
					title="Search (Ctrl+K)"
				>
					<SearchIcon />
				</Button>

				<Button
					variant="outline"
					size="icon-sm"
					onClick={() => api.reloadAppFromServer(true)}
					aria-label="Sync updates"
					title="Sync latest data from server"
				>
					<RefreshCwIcon />
				</Button>

				<div className="relative" ref={dropdownRef}>
					<Button
						variant="outline"
						size="icon-sm"
						onClick={() => {
							const next = !alertsOpen;
							setAlertsOpen(next);
							if (next) loadAlerts();
						}}
						aria-label="Notifications"
						title="Shop Floor Safety & Triage Alerts"
						className="relative"
					>
						<BellIcon className={alerts.length > 0 ? "text-rose-600 dark:text-rose-400" : ""} />
						{alerts.length > 0 && (
							<span className="absolute -top-1 -right-1 flex min-w-4 h-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
								{alerts.length > 9 ? "9+" : alerts.length}
							</span>
						)}
					</Button>

					{alertsOpen && (
						<div className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-14 sm:top-auto sm:mt-2 w-auto sm:w-96 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl z-50 overflow-hidden">
							<div className="px-4 py-2.5 bg-muted/60 border-b border-border flex items-center justify-between">
								<div className="flex items-center gap-2">
									<AlertTriangleIcon className="size-4 text-rose-600 dark:text-rose-400" />
									<span className="text-xs font-semibold">
										Active Alerts ({alerts.length})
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
											className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
										>
											Acknowledge All
										</button>
									)}
									<button
										type="button"
										onClick={() => setAlertsOpen(false)}
										className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
										aria-label="Close alerts"
									>
										<XIcon className="size-3.5" />
									</button>
								</div>
							</div>

							<div className="max-h-80 overflow-y-auto divide-y divide-border">
								{alerts.length === 0 ? (
									<div className="p-6 text-center text-xs text-muted-foreground">
										No unacknowledged alerts. Shop operations nominal.
									</div>
								) : (
									alerts.map((al) => (
										<div key={al.id} className="p-3 hover:bg-muted/40 transition-colors space-y-1.5">
											<div className="flex items-start justify-between gap-2">
												<span
													className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
														al.severity === "CRITICAL"
															? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
															: "bg-amber-500/15 text-amber-700 dark:text-amber-400"
													}`}
												>
													{al.alert_type?.replace(/_/g, " ") || "ALERT"}
												</span>
												<button
													type="button"
													onClick={async () => {
														await api.acknowledgeAlert(al.id).catch(() => {});
														setAlerts((prev) => prev.filter((x) => x.id !== al.id));
													}}
													className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-emerald-600 cursor-pointer"
												>
													<CheckIcon className="size-3" /> Ack
												</button>
											</div>
											<p className="text-xs font-medium leading-snug">{al.title}</p>
											<p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
												{al.message}
											</p>
											{al.job_id && (
												<Link
													href={`/jobs/${al.job_id}`}
													onClick={() => setAlertsOpen(false)}
													className="inline-block text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
												>
													Inspect {al.tracking_id || `Order #${al.job_id}`} →
												</Link>
											)}
										</div>
									))
								)}
							</div>
						</div>
					)}
				</div>

				<div className="hidden md:block">
					<ThemeSwitcher />
				</div>

				<Button
					size="sm"
					nativeButton={false}
					render={<Link href="/jobs/new" />}
					className="hidden sm:inline-flex"
				>
					<PlusIcon className="size-3.5" />
					<span>Register Valve</span>
				</Button>

				<div className="mx-1 h-4">
					<Separator orientation="vertical" />
				</div>
				<NavUser />
			</div>
		</header>
	);
}
