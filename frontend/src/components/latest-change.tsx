"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { api } from "@/lib/api";

export function LatestChange() {
	const [isVisible, setIsVisible] = useState(true);
	const [summary, setSummary] = useState<{
		openAlerts: number;
		condemnCount: number;
		totalEvaluated: number;
	} | null>(null);

	useEffect(() => {
		let active = true;
		api
			.getAutomationAnalytics()
			.then((data) => {
				if (!active || !data) return;
				setSummary({
					openAlerts: Number(data.unacknowledged_alerts || 0),
					condemnCount: Number(data.condemn_flagged_count || 0),
					totalEvaluated: Number(data.total_jobs_evaluated || 0),
				});
			})
			.catch(() => {
				// Leave null before authentication completes
			});
		return () => {
			active = false;
		};
	}, []);

	if (!isVisible) return null;

	return (
		<Card className="group/sidebar-alert relative py-3 shadow-xs">
			<CardHeader className="px-3.5">
				<CardTitle className="text-xs font-medium">
					{summary
						? summary.openAlerts > 0
							? `${summary.openAlerts} Active Shop Alert${summary.openAlerts === 1 ? "" : "s"}`
							: "Shop Queue Nominal"
						: "Goth Machhi Fab Shop"}
				</CardTitle>
				<CardDescription className="text-[11px] leading-snug">
					{summary
						? `${summary.totalEvaluated} active orders · ${summary.condemnCount} condemn flags`
						: "QF-003-05-307 valve reclamation queue"}
				</CardDescription>
				<CardAction>
					<Button
						className="relative z-10 size-6 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover/sidebar-alert:opacity-100"
						onClick={(e) => {
							e.preventDefault();
							e.stopPropagation();
							setIsVisible(false);
						}}
						size="icon-xs"
						variant="ghost"
						aria-label="Dismiss shop status card"
					>
						<XIcon className="size-3.5" />
						<span className="sr-only">Close</span>
					</Button>
				</CardAction>
			</CardHeader>
			<Link
				href="/automation"
				className="absolute inset-0 rounded-xl"
				aria-label="Open Priority & Copilot"
			/>
		</Card>
	);
}
