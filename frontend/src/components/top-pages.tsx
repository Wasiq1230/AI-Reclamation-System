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
import type { DashboardJobItem } from "@/components/dashboard-types";

interface TopPagesProps {
	jobs: DashboardJobItem[];
}

export function TopPages({ jobs }: TopPagesProps) {
	const topJobs = jobs.slice(0, 6);

	return (
		<Card className="col-span-1 flex flex-col justify-between md:col-span-2">
			<div>
				<CardHeader className="border-b">
					<CardTitle className="text-sm font-medium">Prioritized Shop Queue</CardTitle>
					<CardDescription className="text-xs">
						Active valve reclamation orders ranked by operational priority
					</CardDescription>
					<CardAction>
						<Button
							variant="ghost"
							size="xs"
							nativeButton={false}
							render={<Link href="/jobs" />}
						>
							<span>Full register</span>
							<ArrowRightIcon className="size-3.5" />
						</Button>
					</CardAction>
				</CardHeader>

				<CardContent className="p-0">
					{topJobs.length === 0 ? (
						<div className="p-8 text-center text-xs text-muted-foreground">
							No reclamation orders registered yet. Register a valve to populate the queue.
						</div>
					) : (
						<Table>
							<TableHeader>
								<TableRow className="bg-muted/40">
									<TableHead className="pl-4">Tracking ID</TableHead>
									<TableHead>Valve &amp; Origin</TableHead>
									<TableHead className="hidden 2xl:table-cell">Plant / Source</TableHead>
									<TableHead className="text-right pr-4">Priority</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{topJobs.map((job, idx) => {
									const originLabel =
										job.source === "PLANT_1"
											? job.department_name || "Plant 1"
											: job.source === "PLANT_2"
											? job.department_name || "Plant 2"
											: job.customer_name || "External";

									const priorityClass =
										job.priority === "EMERGENCY"
											? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
											: job.priority === "URGENT"
											? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
											: "bg-secondary text-secondary-foreground";

									return (
										<TableRow key={job.id}>
											<TableCell className="pl-4 font-mono text-xs font-medium">
												<Link
													href={`/jobs/${job.id}`}
													className="inline-flex items-center gap-1.5 hover:underline"
												>
													<span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
														#{job.queue_rank || idx + 1}
													</span>
													<span>{job.tracking_id}</span>
												</Link>
											</TableCell>
											<TableCell className="whitespace-normal max-w-[180px] sm:max-w-[220px]">
												<div className="truncate font-medium text-xs">
													{job.valve_description || "Industrial Valve"}
												</div>
												<div className="truncate font-mono text-[10px] text-muted-foreground">
													{job.valve_tag_no || "N/A"} · {originLabel}
												</div>
											</TableCell>
											<TableCell className="hidden 2xl:table-cell text-xs text-muted-foreground">
												{originLabel}
											</TableCell>
											<TableCell className="pr-4 text-right">
												<div className="inline-flex items-center gap-1.5">
													<span className="font-mono text-xs font-semibold tabular-nums">
														{Math.round(job.ai_priority_score ?? 35)}
													</span>
													<Badge variant="secondary" className={`border-none text-[10px] ${priorityClass}`}>
														{job.priority || "NORMAL"}
													</Badge>
												</div>
											</TableCell>
										</TableRow>
									);
								})}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</div>

			<CardFooter className="border-t py-3 justify-between text-xs text-muted-foreground">
				<span>Showing top {topJobs.length} active queued jobs</span>
				<Link href="/jobs/new" className="font-medium text-foreground hover:underline">
					+ Register New Valve
				</Link>
			</CardFooter>
		</Card>
	);
}
