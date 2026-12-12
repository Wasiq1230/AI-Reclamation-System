"use client";

import * as React from "react";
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
import type { DashboardJobItem } from "@/components/dashboard-types";

interface TopReferrersProps {
	jobs: DashboardJobItem[];
}

export function TopReferrers({ jobs }: TopReferrersProps) {
	const categoryRows = React.useMemo(() => {
		const counts = new Map<string, number>();
		for (const job of jobs) {
			const raw = (job.valve_type || "").trim();
			const label = raw
				? raw
						.replace(/_/g, " ")
						.replace(/\b\w/g, (c) => c.toUpperCase())
				: "General Valve";
			counts.set(label, (counts.get(label) || 0) + 1);
		}
		const total = jobs.length || 1;
		return Array.from(counts.entries())
			.sort((a, b) => b[1] - a[1])
			.slice(0, 5)
			.map(([label, count]) => ({
				label,
				count,
				share: Math.round((count / total) * 100),
			}));
	}, [jobs]);

	return (
		<Card className="flex flex-col justify-between">
			<div>
				<CardHeader className="border-b">
					<CardTitle className="text-sm font-medium text-balance">
						Valve Categories
					</CardTitle>
					<CardDescription className="text-xs text-pretty">
						Breakdown by valve class across registered jobs
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0 py-1.5">
					{categoryRows.length === 0 ? (
						<div className="p-6 text-center text-xs text-muted-foreground">
							No valve categories recorded yet.
						</div>
					) : (
						<ShareBarList aria-label="Valve type breakdown">
							{categoryRows.map((row) => (
								<ShareBarListItem key={row.label} value={row.share}>
									<ShareBarListContent>
										<ShareBarListLabel className="truncate">{row.label}</ShareBarListLabel>
										<ShareBarListValue className="tabular-nums">
											{row.count} <span className="text-muted-foreground font-normal">({row.share}%)</span>
										</ShareBarListValue>
									</ShareBarListContent>
									<ShareBarListFill />
								</ShareBarListItem>
							))}
						</ShareBarList>
					)}
				</CardContent>
			</div>

			<CardFooter className="border-t py-3">
				<Button
					variant="outline"
					size="xs"
					className="w-full justify-between"
					nativeButton={false}
					render={<Link href="/jobs" />}
				>
					<span>Browse Master Register</span>
					<ArrowRightIcon className="size-3.5" />
				</Button>
			</CardFooter>
		</Card>
	);
}
