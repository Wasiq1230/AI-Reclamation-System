"use client";

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	ShareBarList,
	ShareBarListContent,
	ShareBarListFill,
	ShareBarListItem,
	ShareBarListLabel,
	ShareBarListValue,
} from "@/components/share-bar-list";
import type { DashboardMetricsData } from "@/components/dashboard-types";

interface TrafficSourcesChartProps {
	metrics: DashboardMetricsData | null;
}

export function TrafficSourcesChart({ metrics }: TrafficSourcesChartProps) {
	const p1 = metrics?.ffc_plant1_total ?? 0;
	const p2 = metrics?.ffc_plant2_total ?? 0;
	const ext = metrics?.external_jobs_count ?? 0;
	const total = p1 + p2 + ext;

	const rows = [
		{ label: "FFC Plant 1", count: p1, share: total > 0 ? Math.round((p1 / total) * 100) : 0 },
		{ label: "FFC Plant 2", count: p2, share: total > 0 ? Math.round((p2 / total) * 100) : 0 },
		{ label: "External Clients", count: ext, share: total > 0 ? Math.round((ext / total) * 100) : 0 },
	];

	return (
		<Card>
			<CardHeader className="border-b">
				<CardTitle className="text-sm font-medium text-balance">
					Intake by Source
				</CardTitle>
				<CardDescription className="text-xs text-pretty">
					Distribution of registered orders across facilities
				</CardDescription>
			</CardHeader>
			<CardContent className="p-0 py-1.5">
				<ShareBarList aria-label="Reclamation intake by source">
					{rows.map((row) => (
						<ShareBarListItem key={row.label} value={row.share}>
							<ShareBarListContent>
								<ShareBarListLabel>{row.label}</ShareBarListLabel>
								<ShareBarListValue className="tabular-nums">
									{row.count} <span className="text-muted-foreground font-normal">({row.share}%)</span>
								</ShareBarListValue>
							</ShareBarListContent>
							<ShareBarListFill />
						</ShareBarListItem>
					))}
				</ShareBarList>
			</CardContent>
		</Card>
	);
}
