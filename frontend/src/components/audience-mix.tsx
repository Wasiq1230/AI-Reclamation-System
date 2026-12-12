"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
	ShareBarList,
	ShareBarListContent,
	ShareBarListFill,
	ShareBarListItem,
	ShareBarListLabel,
	ShareBarListValue,
} from "@/components/share-bar-list";
import type { DashboardMetricsData } from "@/components/dashboard-types";

interface AudienceMixProps {
	metrics: DashboardMetricsData | null;
}

export function AudienceMix({ metrics }: AudienceMixProps) {
	const total = metrics?.total_jobs || 0;
	const rawStages = [
		{ label: "Received / Registered", count: metrics?.jobs_received ?? 0 },
		{ label: "In Reclamation", count: metrics?.jobs_in_progress ?? 0 },
		{ label: "Awaiting Parts / Approval", count: metrics?.jobs_awaiting_parts_or_approval ?? 0 },
		{ label: "Hydro Testing & QA", count: metrics?.jobs_in_testing ?? 0 },
		{ label: "Certified & Ready", count: (metrics?.jobs_certificates_issued ?? 0) + (metrics?.jobs_ready_for_delivery ?? 0) },
		{ label: "Completed & Delivered", count: (metrics?.jobs_completed ?? 0) + (metrics?.jobs_delivered ?? 0) },
	];

	const rows = rawStages
		.filter((s, idx) => s.count > 0 || idx < 4)
		.slice(0, 5)
		.map((s) => ({
			label: s.label,
			count: s.count,
			share: total > 0 ? Math.round((s.count / total) * 100) : 0,
		}));

	return (
		<Card className="flex flex-col justify-between">
			<div>
				<CardHeader className="border-b">
					<CardTitle className="text-sm font-medium text-balance">
						Workflow Stages
					</CardTitle>
					<CardDescription className="text-xs text-pretty">
						Current pipeline distribution across shop stages
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0 py-1.5">
					<ShareBarList aria-label="Reclamation workflow stages">
						{rows.map((row) => (
							<ShareBarListItem key={row.label} value={row.share}>
								<ShareBarListContent>
									<ShareBarListLabel className="truncate">{row.label}</ShareBarListLabel>
									<ShareBarListValue className="tabular-nums">
										{row.count}
									</ShareBarListValue>
								</ShareBarListContent>
								<ShareBarListFill />
							</ShareBarListItem>
						))}
					</ShareBarList>
				</CardContent>
			</div>

			<CardFooter className="border-t py-3">
				<Button
					variant="outline"
					size="xs"
					className="w-full justify-between"
					nativeButton={false}
					render={<Link href="/workflow" />}
				>
					<span>Open Workflow Board</span>
					<ArrowRightIcon className="size-3.5" />
				</Button>
			</CardFooter>
		</Card>
	);
}
