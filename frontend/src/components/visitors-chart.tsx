"use client";

import * as React from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import { formatDate } from "@/components/formater";
import type { DashboardJobItem, DashboardMetricsData } from "@/components/dashboard-types";
import { cn } from "@/lib/utils";

const chartConfig = {
	valves: {
		label: "Valve Units",
		color: "var(--chart-1)",
	},
	orders: {
		label: "Job Orders",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

interface VisitorsChartProps {
	metrics: DashboardMetricsData | null;
	jobs: DashboardJobItem[];
}

export function VisitorsChart({ metrics, jobs }: VisitorsChartProps) {
	const [focusMetric, setFocusMetric] = React.useState<"both" | "orders" | "valves">("both");

	const chartData = React.useMemo(() => {
		const map = new Map<string, { date: string; orders: number; valves: number }>();

		for (const job of jobs) {
			const rawDate = (job.date_received || job.created_at || "").slice(0, 10);
			if (!rawDate || !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) continue;
			const existing = map.get(rawDate) || { date: rawDate, orders: 0, valves: 0 };
			existing.orders += 1;
			existing.valves += Number(job.valve_quantity || 1);
			map.set(rawDate, existing);
		}

		return Array.from(map.values())
			.sort((a, b) => a.date.localeCompare(b.date))
			.map((row) => ({
				...row,
				label: formatDate(row.date, "day-month"),
			}));
	}, [jobs]);

	const totalOrders = metrics?.total_jobs ?? 0;
	const totalValves = metrics?.total_valve_quantity ?? 0;
	const certifiedCount = metrics?.jobs_certificates_issued ?? 0;
	const activeCount =
		(metrics?.jobs_received ?? 0) +
		(metrics?.jobs_in_progress ?? 0) +
		(metrics?.jobs_awaiting_parts_or_approval ?? 0) +
		(metrics?.jobs_in_testing ?? 0);
	const completedCount = (metrics?.jobs_completed ?? 0) + (metrics?.jobs_delivered ?? 0);

	return (
		<Card className="col-span-1 md:col-span-2 lg:col-span-3">
			<CardHeader className="flex flex-col gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
				<div className="flex flex-wrap items-center gap-6">
					<button
						type="button"
						onClick={() => setFocusMetric((m) => (m === "orders" ? "both" : "orders"))}
						className={cn(
							"text-left transition-opacity cursor-pointer",
							focusMetric === "valves" ? "opacity-60 hover:opacity-100" : "opacity-100"
						)}
					>
						<CardDescription className="text-xs font-medium">
							Total Job Orders
						</CardDescription>
						<div className="mt-1 flex items-center gap-2">
							<span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
								{totalOrders}
							</span>
							<Badge
								variant="secondary"
								className="border-none bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px]"
							>
								{certifiedCount} certified
							</Badge>
						</div>
					</button>

					<button
						type="button"
						onClick={() => setFocusMetric((m) => (m === "valves" ? "both" : "valves"))}
						className={cn(
							"text-left transition-opacity cursor-pointer",
							focusMetric === "orders" ? "opacity-60 hover:opacity-100" : "opacity-100"
						)}
					>
						<CardDescription className="text-xs font-medium">
							Physical Valve Units
						</CardDescription>
						<div className="mt-1 flex items-center gap-2">
							<span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
								{totalValves}
							</span>
							<Badge variant="secondary" className="text-[11px]">
								{activeCount} in shop
							</Badge>
						</div>
					</button>

					<div>
						<CardDescription className="text-xs font-medium">
							Completed &amp; Delivered
						</CardDescription>
						<div className="mt-1 flex items-center gap-2">
							<span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
								{completedCount}
							</span>
							{(metrics?.jobs_overdue ?? 0) > 0 && (
								<Badge
									variant="secondary"
									className="border-none bg-rose-500/10 text-rose-700 dark:text-rose-400 text-[11px]"
								>
									{metrics?.jobs_overdue} overdue
								</Badge>
							)}
						</div>
					</div>
				</div>

				<div className="text-left sm:text-right">
					<CardTitle className="text-sm font-medium">Intake Timeline</CardTitle>
					<CardDescription className="text-xs">
						{chartData.length > 0
							? `Recorded intake across ${chartData.length} receiving date${chartData.length === 1 ? "" : "s"}`
							: "No dated intake records yet"}
					</CardDescription>
				</div>
			</CardHeader>

			<CardContent className="pt-4">
				{chartData.length === 0 ? (
					<div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
						No dated valve intake records found in the database.
					</div>
				) : (
					<ChartContainer className="aspect-auto h-60 w-full" config={chartConfig}>
						<AreaChart
							data={chartData}
							margin={{ left: 0, right: 12, top: 8, bottom: 0 }}
						>
							<defs>
								<linearGradient id="fillValves" x1="0" y1="0" x2="0" y2="1">
									<stop offset="5%" stopColor="var(--color-valves)" stopOpacity={0.28} />
									<stop offset="95%" stopColor="var(--color-valves)" stopOpacity={0.02} />
								</linearGradient>
								<linearGradient id="fillOrders" x1="0" y1="0" x2="0" y2="1">
									<stop offset="5%" stopColor="var(--color-orders)" stopOpacity={0.25} />
									<stop offset="95%" stopColor="var(--color-orders)" stopOpacity={0.02} />
								</linearGradient>
							</defs>
							<CartesianGrid strokeDasharray="3 3" vertical={false} />
							<XAxis
								dataKey="label"
								axisLine={false}
								tickLine={false}
								tickMargin={8}
								minTickGap={24}
							/>
							<YAxis
								allowDecimals={false}
								axisLine={false}
								tickLine={false}
								width={28}
							/>
							<ChartTooltip
								content={
									<ChartTooltipContent
										indicator="dot"
										labelFormatter={(_, payload) => {
											const item = payload?.[0]?.payload;
											return item?.date ? formatDate(item.date, "full") : "";
										}}
									/>
								}
							/>
							{(focusMetric === "both" || focusMetric === "valves") && (
								<Area
									dataKey="valves"
									type="monotone"
									stroke="var(--color-valves)"
									strokeWidth={2}
									fill="url(#fillValves)"
									dot={chartData.length <= 8 ? { r: 3.5 } : false}
								/>
							)}
							{(focusMetric === "both" || focusMetric === "orders") && (
								<Area
									dataKey="orders"
									type="monotone"
									stroke="var(--color-orders)"
									strokeWidth={2}
									fill="url(#fillOrders)"
									dot={chartData.length <= 8 ? { r: 3.5 } : false}
								/>
							)}
						</AreaChart>
					</ChartContainer>
				)}
			</CardContent>
		</Card>
	);
}
