"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import type { DashboardMetricsData } from "@/components/dashboard-types";

interface TopCountriesProps {
	metrics: DashboardMetricsData | null;
}

export function TopCountries({ metrics }: TopCountriesProps) {
	const plant1Rows = (metrics?.plant1_metric?.departments || []).map((dept) => ({
		key: `p1-${dept.department_id}`,
		unitBadge: "PLANT 1",
		unitVariant: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
		name: dept.department_name,
		code: dept.department_code,
		completed: dept.completed_jobs,
		inProgress: dept.in_progress_jobs,
		certified: dept.certificates_issued,
		totalJobs: dept.total_jobs,
		totalValves: dept.total_valve_qty,
		href: `/jobs?source=PLANT_1`,
	}));

	const plant2Rows = (metrics?.plant2_metric?.departments || []).map((dept) => ({
		key: `p2-${dept.department_id}`,
		unitBadge: "PLANT 2",
		unitVariant: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
		name: dept.department_name,
		code: dept.department_code,
		completed: dept.completed_jobs,
		inProgress: dept.in_progress_jobs,
		certified: dept.certificates_issued,
		totalJobs: dept.total_jobs,
		totalValves: dept.total_valve_qty,
		href: `/jobs?source=PLANT_2`,
	}));

	const externalRow = {
		key: "external-summary",
		unitBadge: "EXTERNAL",
		unitVariant: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
		name: "External Corporate Clients",
		code: `${metrics?.external_metric?.customers?.length || 0} ACCOUNTS`,
		completed: metrics?.external_metric?.completed_jobs || 0,
		inProgress: Math.max(
			0,
			(metrics?.external_metric?.total_jobs || 0) - (metrics?.external_metric?.completed_jobs || 0)
		),
		certified: metrics?.external_metric?.certificates_issued || 0,
		totalJobs: metrics?.external_metric?.total_jobs || 0,
		totalValves: metrics?.external_metric?.total_valve_qty || 0,
		href: "/customers",
	};

	const allRows = [...plant1Rows, ...plant2Rows, externalRow];

	return (
		<Card className="col-span-1 flex flex-col justify-between md:col-span-2">
			<div>
				<CardHeader className="border-b">
					<CardTitle className="text-sm font-medium">
						Plants &amp; External Workload
					</CardTitle>
					<CardDescription className="text-xs">
						Departmental volume across Plant 1, Plant 2 &amp; external contracts
					</CardDescription>
					<CardAction>
						<Button
							variant="ghost"
							size="xs"
							nativeButton={false}
							render={<Link href="/reports" />}
						>
							<span>Reports</span>
							<ArrowRightIcon className="size-3.5" />
						</Button>
					</CardAction>
				</CardHeader>

				<CardContent className="p-0">
					{allRows.length === 0 ? (
						<div className="p-8 text-center text-xs text-muted-foreground">
							No plant or departmental metrics recorded.
						</div>
					) : (
						<Table>
							<TableHeader>
								<TableRow className="bg-muted/40">
									<TableHead className="pl-4">Plant</TableHead>
									<TableHead>Department / Client</TableHead>
									<TableHead className="text-center">Certified</TableHead>
									<TableHead className="text-right pr-4">Jobs / Units</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{allRows.map((row) => (
									<TableRow key={row.key}>
										<TableCell className="pl-4">
											<Badge
												variant="secondary"
												className={`border-none font-mono text-[10px] ${row.unitVariant}`}
											>
												{row.unitBadge}
											</Badge>
										</TableCell>
										<TableCell className="whitespace-normal">
											<Link href={row.href} className="hover:underline">
												<div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
													<span>{row.name}</span>
													<span className="font-mono text-[10px] text-muted-foreground">
														{row.code}
													</span>
												</div>
												<div className="text-[10px] text-muted-foreground">
													{row.completed} completed · {row.inProgress} active
												</div>
											</Link>
										</TableCell>
										<TableCell className="text-center font-mono text-xs tabular-nums">
											{row.certified}
										</TableCell>
										<TableCell className="pr-4 text-right">
											<div className="font-mono text-xs font-semibold tabular-nums">
												{row.totalJobs}
											</div>
											<div className="text-[10px] text-muted-foreground tabular-nums">
												{row.totalValves} units
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</div>

			<CardFooter className="border-t py-3 text-[11px] text-muted-foreground justify-between">
				<span>Plant 2: Ammonia, Urea, Machinery · Utilities in Plant 1</span>
				<Link href="/organizations" className="font-medium text-foreground hover:underline">
					Units
				</Link>
			</CardFooter>
		</Card>
	);
}
