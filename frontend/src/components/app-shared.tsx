"use client";

import React from "react";
import Link from "next/link";
import {
	Aperture,
	Award,
	BarChart3,
	Building2,
	Camera,
	ClipboardCheck,
	Cpu,
	Factory,
	FileCheck,
	FilePlus2,
	KanbanSquare,
	LayoutDashboard,
	ScanLine,
	Settings,
	ShieldAlert,
	TableProperties,
	Users2,
} from "lucide-react";

export type NavItem = {
	label: string;
	href: string;
	icon: React.ComponentType<{ className?: string }>;
};

export type NavGroup = {
	title: string;
	items: NavItem[];
};

export const navGroups: NavGroup[] = [
	{
		title: "Operations",
		items: [
			{ label: "Dashboard", href: "/", icon: LayoutDashboard },
			{ label: "Priority & Copilot", href: "/automation", icon: Cpu },
			{ label: "Master Register", href: "/jobs", icon: TableProperties },
			{ label: "Register Reclamation", href: "/jobs/new", icon: FilePlus2 },
			{ label: "Workflow Board", href: "/workflow", icon: KanbanSquare },
		],
	},
	{
		title: "Quality & Media",
		items: [
			{ label: "Certificates Registry", href: "/certificates", icon: Award },
			{ label: "Inspection & Testing", href: "/inspections", icon: ClipboardCheck },
			{ label: "Certificate Scanner", href: "/jobs/scan", icon: ScanLine },
			{ label: "AI Valve Scanner", href: "/valve-scanner", icon: Aperture },
			{ label: "Photos Gallery", href: "/photos", icon: Camera },
		],
	},
	{
		title: "Registry & Records",
		items: [
			{ label: "Reclamation Records", href: "/financials", icon: FileCheck },
			{ label: "Plants & Departments", href: "/organizations", icon: Factory },
			{ label: "External Customers", href: "/customers", icon: Building2 },
		],
	},
	{
		title: "System",
		items: [
			{ label: "Reports & Analytics", href: "/reports", icon: BarChart3 },
			{ label: "Users & Roles", href: "/users", icon: Users2 },
			{ label: "Audit Logs", href: "/audit", icon: ShieldAlert },
			{ label: "System Settings", href: "/settings", icon: Settings },
		],
	},
];

export const routeLabels: Record<string, string> = {
	jobs: "Master Register",
	new: "Register Reclamation",
	scan: "Certificate Scanner",
	"valve-scanner": "AI Valve Scanner",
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
	edit: "Edit Order",
	login: "Authentication",
};

export function isNavItemActive(pathname: string, href: string): boolean {
	if (href === "/") {
		return pathname === "/";
	}
	if (href === "/jobs") {
		return pathname === "/jobs" || /^\/jobs\/(?:edit\/)?\d+/.test(pathname);
	}
	return pathname === href || pathname.startsWith(href + "/");
}

export function BrandLogo({ className = "h-7 w-[70px] min-w-[70px]" }: { className?: string }) {
	return (
		<Link href="/" className="flex flex-1 items-center gap-2.5 min-w-0 group">
			<img
				src="/ffc-logo.png"
				alt="Fauji Fertilizer Company"
				width={70}
				height={28}
				className={`${className} shrink-0 object-contain rounded-sm bg-white p-0.5 border border-border/60`}
			/>
			<div className="min-w-0 flex-1 leading-tight">
				<span className="block truncate text-xs font-semibold tracking-tight text-foreground">
					FFC Fab Shop
				</span>
				<span className="block truncate text-[10px] text-muted-foreground">
					Valve Reclamation
				</span>
			</div>
		</Link>
	);
}
