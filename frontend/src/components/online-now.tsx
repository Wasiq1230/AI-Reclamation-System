"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardFooter,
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
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import type { AutomationAnalyticsData, DashboardMetricsData } from "@/components/dashboard-types";

interface OnlineNowProps {
	metrics: DashboardMetricsData | null;
	analytics: AutomationAnalyticsData | null;
}

const PRIORITY_ORDER = ["EMERGENCY", "URGENT", "HIGH", "NORMAL", "LOW"] as const;

export function OnlineNow({ metrics, analytics }: OnlineNowProps) {
	const activeShopCount =
		(metrics?.jobs_received ?? 0) +
		(metrics?.jobs_in_progress ?? 0) +
		(metrics?.jobs_awaiting_parts_or_approval ?? 0) +
		(metrics?.jobs_in_testing ?? 0);

	const testingCount = metrics?.jobs_in_testing ?? 0;

	const dist = analytics?.priority_distribution || {};
	const totalDist = Object.values(dist).reduce((sum, n) => sum + Number(n || 0), 0);

	const rows = PRIORITY_ORDER.map((key) => {
		const count = Number(dist[key] || 0);
		const pct = totalDist > 0 ? Math.round((count / totalDist) * 100) : 0;
		return {
			key,
			label: key.charAt(0) + key.slice(1).toLowerCase(),
			count,
			pct,
		};
	}).filter((row) => row.count > 0 || row.key === "EMERGENCY" || row.key === "NORMAL");

	return (
		<Card className="col-span-1 flex flex-col justify-between md:col-span-2 lg:col-span-1">
			<div>
				<CardHeader className="border-b">
					<Tooltip>
						<TooltipTrigger className="flex w-fit items-center gap-2 text-left cursor-help">
							<span className="relative flex size-2.5 shrink-0">
								<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
								<span className="relative inline-flex size-2.5 rounded-full bg-emerald-600" />
							</span>
							<CardTitle className="text-sm font-medium">Active Shop Floor</CardTitle>
						</TooltipTrigger>
						<TooltipContent>
							<p>Orders currently received, in machining/lapping, awaiting parts, or hydro testing.</p>
						</TooltipContent>
					</Tooltip>

					<div className="mt-1 flex items-center justify-between gap-2">
						<span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
							{activeShopCount}
						</span>
						<Badge variant="secondary" className="text-[11px] tabular-nums">
							{testingCount} in hydro test
						</Badge>
					</div>
				</CardHeader>

				<CardContent className="p-0 py-1.5">
					<ShareBarList aria-label="Job priority distribution">
						{rows.map((row) => (
							<ShareBarListItem key={row.key} value={row.pct}>
								<ShareBarListContent>
									<ShareBarListLabel>{row.label}</ShareBarListLabel>
									<ShareBarListValue className="tabular-nums">
										{row.count} <span className="text-muted-foreground font-normal">({row.pct}%)</span>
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
					render={<Link href="/automation" />}
				>
					<span>Priority &amp; Copilot</span>
					<ArrowRightIcon className="size-3.5" />
				</Button>
			</CardFooter>
		</Card>
	);
}
