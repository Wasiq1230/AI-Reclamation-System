"use client";

import Link from "next/link";
import { ApertureIcon, PlusIcon, RefreshCwIcon, ScanLineIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AudienceMix } from "@/components/audience-mix";
import { BrowserShare } from "@/components/browser-share";
import { OnlineNow } from "@/components/online-now";
import { TopCountries } from "@/components/top-countries";
import { TopPages } from "@/components/top-pages";
import { TopReferrers } from "@/components/top-referrers";
import { TrafficSourcesChart } from "@/components/traffic-sources-chart";
import { VisitorsChart } from "@/components/visitors-chart";
import { WebVitals } from "@/components/web-vitals";
import type {
	AutomationAnalyticsData,
	DashboardCertItem,
	DashboardJobItem,
	DashboardMetricsData,
} from "@/components/dashboard-types";

interface DashboardProps {
	metrics: DashboardMetricsData | null;
	analytics: AutomationAnalyticsData | null;
	jobs: DashboardJobItem[];
	certs: DashboardCertItem[];
	onRefresh: () => void;
	isRefreshing?: boolean;
}

export function Dashboard({
	metrics,
	analytics,
	jobs,
	certs,
	onRefresh,
	isRefreshing = false,
}: DashboardProps) {
	return (
		<div className="space-y-6">
			{/* Top Operational Header & Quick Actions */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="space-y-0.5">
					<h1 className="text-xl font-semibold tracking-tight text-foreground">
						Fabrication Shop Operations
					</h1>
					<p className="text-xs text-muted-foreground">
						Fauji Fertilizer Company Ltd. · Plant 1, Plant 2 &amp; External Reclamation Workload
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Button
						variant="outline"
						size="sm"
						onClick={onRefresh}
						disabled={isRefreshing}
					>
						<RefreshCwIcon className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
						<span>Refresh</span>
					</Button>

					<Button
						variant="outline"
						size="sm"
						nativeButton={false}
						render={<Link href="/valve-scanner" />}
					>
						<ApertureIcon className="size-3.5" />
						<span>AI Valve Scanner</span>
					</Button>

					<Button
						variant="outline"
						size="sm"
						nativeButton={false}
						render={<Link href="/jobs/scan" />}
					>
						<ScanLineIcon className="size-3.5" />
						<span>Certificate Scanner</span>
					</Button>

					<Button
						size="sm"
						nativeButton={false}
						render={<Link href="/jobs/new" />}
					>
						<PlusIcon className="size-3.5" />
						<span>Register Valve</span>
					</Button>
				</div>
			</div>

			{/* Efferd Dashboard-5 4-Column Responsive Grid */}
			<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
				<VisitorsChart metrics={metrics} jobs={jobs} />
				<OnlineNow metrics={metrics} analytics={analytics} />
				<TopPages jobs={jobs} />
				<TopCountries metrics={metrics} />
				<TrafficSourcesChart metrics={metrics} />
				<TopReferrers jobs={jobs} />
				<AudienceMix metrics={metrics} />
				<BrowserShare certs={certs} metrics={metrics} />
				<WebVitals metrics={metrics} analytics={analytics} />
			</div>
		</div>
	);
}
