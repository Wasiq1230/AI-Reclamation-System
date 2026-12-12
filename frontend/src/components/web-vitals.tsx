"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { AutomationAnalyticsData, DashboardMetricsData } from "@/components/dashboard-types";

interface WebVitalsProps {
	metrics: DashboardMetricsData | null;
	analytics: AutomationAnalyticsData | null;
}

export function WebVitals({ metrics, analytics }: WebVitalsProps) {
	const passRate = analytics?.hydro_compliance?.pass_rate_pct ?? 100;
	const passedTests = analytics?.hydro_compliance?.passed ?? 0;
	const totalTests = analytics?.hydro_compliance?.total_tests ?? 0;

	const avgScore = analytics?.average_priority_score ?? 0;
	const condemnCount = analytics?.condemn_flagged_count ?? 0;
	const openAlerts = analytics?.unacknowledged_alerts ?? 0;
	const overdueCount = metrics?.jobs_overdue ?? 0;

	const netSavings = Math.round(analytics?.financial_roi?.projected_net_savings_pkr || 0);
	const estRepair = Math.round(analytics?.financial_roi?.estimated_total_repair_cost_pkr || 0);
	const estNew = Math.round(analytics?.financial_roi?.estimated_total_new_cost_pkr || 0);

	return (
		<Card className="col-span-1 md:col-span-2 lg:col-span-4">
			<CardHeader className="border-b">
				<CardTitle className="text-sm font-medium">
					Quality Compliance, Triage Risk &amp; Reclamation Economics
				</CardTitle>
				<CardDescription className="text-xs">
					Live operational KPIs calculated from hydrostatic test records and reclamation job metrics
				</CardDescription>
				<CardAction>
					<Button
						variant="outline"
						size="xs"
						nativeButton={false}
						render={<Link href="/automation" />}
					>
						<span>Priority &amp; Copilot</span>
						<ArrowRightIcon className="size-3.5" />
					</Button>
				</CardAction>
			</CardHeader>

			<CardContent className="pt-5">
				<div className="grid gap-6 sm:grid-cols-3">
					<div className="space-y-1.5 border-b pb-4 sm:border-r sm:border-b-0 sm:pr-6 sm:pb-0 border-border">
						<div className="flex items-center justify-between gap-2">
							<span className="text-xs font-medium text-muted-foreground">
								Hydrostatic Compliance
							</span>
							<Badge
								variant="secondary"
								className="border-none bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 text-[10px]"
							>
								QF-003 QA
							</Badge>
						</div>
						<div className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
							{passRate}%
						</div>
						<p className="text-xs text-muted-foreground tabular-nums">
							{passedTests} passed out of {totalTests} recorded tests · {metrics?.jobs_certificates_issued ?? 0} certificates issued
						</p>
					</div>

					<div className="space-y-1.5 border-b pb-4 sm:border-r sm:border-b-0 sm:pr-6 sm:pb-0 border-border">
						<div className="flex items-center justify-between gap-2">
							<span className="text-xs font-medium text-muted-foreground">
								Shop Triage &amp; Risk Score
							</span>
							<Badge
								variant="secondary"
								className={`border-none text-[10px] ${
									condemnCount > 0 || overdueCount > 0
										? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
										: "bg-secondary text-secondary-foreground"
								}`}
							>
								{openAlerts} open alerts
							</Badge>
						</div>
						<div className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
							{avgScore}/100
						</div>
						<p className="text-xs text-muted-foreground tabular-nums">
							{condemnCount} condemn flagged · {overdueCount} overdue turnaround · {analytics?.total_jobs_evaluated ?? metrics?.total_jobs ?? 0} evaluated
						</p>
					</div>

					<div className="space-y-1.5">
						<div className="flex items-center justify-between gap-2">
							<span className="text-xs font-medium text-muted-foreground">
								Projected Net Reclamation Savings
							</span>
							<Badge variant="secondary" className="text-[10px]">
								ROI
							</Badge>
						</div>
						<div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
							PKR {netSavings.toLocaleString()}
						</div>
						<p className="text-xs text-muted-foreground tabular-nums">
							Est. repair PKR {estRepair.toLocaleString()} vs new replacement PKR {estNew.toLocaleString()}
						</p>
					</div>
				</div>
			</CardContent>
		</Card>
	);
}
