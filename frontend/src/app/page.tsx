"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon, RefreshCwIcon } from "lucide-react";
import { api, getAuthToken } from "@/lib/api";
import { Dashboard } from "@/components/dashboard";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type {
	AutomationAnalyticsData,
	DashboardCertItem,
	DashboardJobItem,
	DashboardMetricsData,
} from "@/components/dashboard-types";

export default function DashboardPage() {
	const router = useRouter();
	const [metrics, setMetrics] = useState<DashboardMetricsData | null>(null);
	const [analytics, setAnalytics] = useState<AutomationAnalyticsData | null>(null);
	const [jobs, setJobs] = useState<DashboardJobItem[]>([]);
	const [certs, setCerts] = useState<DashboardCertItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const loadDashboardData = useCallback(async (isManualRefresh = false) => {
		if (!getAuthToken()) {
			router.replace("/login");
			return;
		}
		if (isManualRefresh) {
			setRefreshing(true);
		} else {
			setLoading(true);
		}
		setError(null);

		try {
			const [dashRes, jobsRes, analyticsRes, certsRes] = await Promise.allSettled([
				api.getDashboard(),
				api.getJobs({ limit: 100, sort_by: "ai_priority" }),
				api.getAutomationAnalytics(),
				api.getCertificates({ limit: 6 }),
			]);

			if (dashRes.status === "fulfilled") {
				setMetrics(dashRes.value);
			} else {
				throw dashRes.reason;
			}

			if (jobsRes.status === "fulfilled") {
				setJobs(Array.isArray(jobsRes.value?.items) ? jobsRes.value.items : []);
			}

			if (analyticsRes.status === "fulfilled") {
				setAnalytics(analyticsRes.value);
			}

			if (certsRes.status === "fulfilled") {
				setCerts(Array.isArray(certsRes.value?.items) ? certsRes.value.items : []);
			}
		} catch (err: any) {
			const msg = err?.message || "Failed to load dashboard telemetry from backend service.";
			setError(msg);
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, [router]);

	useEffect(() => {
		loadDashboardData(false);
	}, [loadDashboardData]);

	if (loading && !metrics) {
		return (
			<div className="space-y-6">
				<div className="flex items-center justify-between">
					<div className="space-y-2">
						<Skeleton className="h-6 w-56" />
						<Skeleton className="h-4 w-80" />
					</div>
					<Skeleton className="h-8 w-40" />
				</div>
				<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
					<Skeleton className="h-80 md:col-span-2 lg:col-span-3 rounded-xl" />
					<Skeleton className="h-80 md:col-span-2 lg:col-span-1 rounded-xl" />
					<Skeleton className="h-72 md:col-span-2 rounded-xl" />
					<Skeleton className="h-72 md:col-span-2 rounded-xl" />
					<Skeleton className="h-56 rounded-xl" />
					<Skeleton className="h-56 rounded-xl" />
					<Skeleton className="h-56 rounded-xl" />
					<Skeleton className="h-56 rounded-xl" />
				</div>
			</div>
		);
	}

	if (error && !metrics) {
		return (
			<Card>
				<CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
					<AlertCircleIcon className="size-8 text-destructive" />
					<div className="space-y-1">
						<h2 className="text-sm font-semibold">Unable to Load Shop Dashboard</h2>
						<p className="text-xs text-muted-foreground max-w-md">{error}</p>
					</div>
					<Button variant="outline" size="sm" onClick={() => loadDashboardData(true)}>
						<RefreshCwIcon className="size-3.5" />
						<span>Retry Connection</span>
					</Button>
				</CardContent>
			</Card>
		);
	}

	return (
		<Dashboard
			metrics={metrics}
			analytics={analytics}
			jobs={jobs}
			certs={certs}
			onRefresh={() => loadDashboardData(true)}
			isRefreshing={refreshing}
		/>
	);
}
