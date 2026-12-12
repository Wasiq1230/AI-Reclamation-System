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
import type { DashboardCertItem, DashboardMetricsData } from "@/components/dashboard-types";

interface BrowserShareProps {
	certs: DashboardCertItem[];
	metrics: DashboardMetricsData | null;
}

export function BrowserShare({ certs, metrics }: BrowserShareProps) {
	const recentCerts = certs.slice(0, 5);
	const pending = metrics?.jobs_certificates_pending ?? 0;

	return (
		<Card className="flex flex-col justify-between">
			<div>
				<CardHeader className="border-b">
					<CardTitle className="text-sm font-medium text-balance">
						QF-003 Certificates
					</CardTitle>
					<CardDescription className="text-xs text-pretty">
						{pending} pending certificate{pending === 1 ? "" : "s"}
					</CardDescription>
					<CardAction>
						<Button
							variant="ghost"
							size="xs"
							nativeButton={false}
							render={<Link href="/certificates" />}
						>
							<span>All</span>
							<ArrowRightIcon className="size-3.5" />
						</Button>
					</CardAction>
				</CardHeader>

				<CardContent className="p-0">
					{recentCerts.length === 0 ? (
						<div className="p-6 text-center text-xs text-muted-foreground">
							No certificates recorded yet.
						</div>
					) : (
						<Table>
							<TableHeader>
								<TableRow className="bg-muted/40">
									<TableHead className="pl-4">Cert #</TableHead>
									<TableHead className="text-right pr-4">Status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{recentCerts.map((cert) => {
									const status = (cert.status || "DRAFT").toUpperCase();
									const badgeClass =
										status === "ISSUED" || status === "APPROVED"
											? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
											: status === "AWAITING_REVIEW"
											? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
											: "bg-secondary text-secondary-foreground";

									return (
										<TableRow key={cert.id}>
											<TableCell className="pl-4">
												<Link
													href={`/certificates/editor/${cert.id}`}
													className="block font-mono text-xs font-medium hover:underline truncate max-w-36"
												>
													{cert.certificate_number || `CERT-${cert.id}`}
												</Link>
												<span className="block font-mono text-[10px] text-muted-foreground truncate max-w-32">
													{cert.identification_no || cert.area || cert.tracking_id || "QF-003"}
												</span>
											</TableCell>
											<TableCell className="pr-4 text-right">
												<Badge
													variant="secondary"
													className={`border-none text-[10px] ${badgeClass}`}
												>
													{status.replace(/_/g, " ")}
												</Badge>
											</TableCell>
										</TableRow>
									);
								})}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</div>

			<CardFooter className="border-t py-3">
				<Button
					variant="outline"
					size="xs"
					className="w-full justify-between"
					nativeButton={false}
					render={<Link href="/certificates" />}
				>
					<span>Certificates Registry</span>
					<ArrowRightIcon className="size-3.5" />
				</Button>
			</CardFooter>
		</Card>
	);
}
