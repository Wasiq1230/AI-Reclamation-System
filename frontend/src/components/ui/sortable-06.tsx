"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
	DndContext,
	DragOverlay,
	PointerSensor,
	closestCenter,
	useSensor,
	useSensors,
	type DragEndEvent,
	type DraggableAttributes,
	type DraggableSyntheticListeners,
	type DragStartEvent,
} from "@dnd-kit/core";
import {
	SortableContext,
	arrayMove,
	useSortable,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
	AlertTriangle,
	ArrowUpRight,
	ChevronDown,
	ChevronUp,
	Equal,
	ListFilter,
	PackagePlus,
	RotateCcw,
	Search,
	UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface ReclamationQueueJob {
	id: number;
	tracking_id: string;
	valve_description?: string;
	valve_type?: string;
	valve_tag_no?: string;
	size?: string;
	pressure_rating?: string;
	source?: string;
	plant_name?: string;
	department_name?: string;
	customer_name?: string;
	status?: string;
	priority?: string;
	certificate_status?: string;
	certificate_id?: number | null;
	technician_name?: string | null;
	queue_rank?: number | null;
	ai_priority_score?: number | null;
	ai_priority_reasoning?: string | null;
	ai_recommended_operations?: string | null;
	ai_estimated_hours?: number | null;
	ai_condemn_recommended?: boolean;
	ai_condemn_reason?: string | null;
	ai_estimated_repair_cost?: number | null;
	ai_new_valve_cost?: number | null;
	wall_thickness_loss_pct?: number | null;
	seat_pitting_depth_mm?: number | null;
	stem_runout_mm?: number | null;
	leakage_severity?: string | null;
}

function parseRecommendedOperations(raw?: string | null): string[] {
	if (!raw) return [];
	try {
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed.map(String) : [];
	} catch {
		return [];
	}
}

function priorityBadgeClass(prio?: string): string {
	const p = (prio || "NORMAL").toUpperCase();
	if (p === "EMERGENCY") {
		return "bg-rose-600 text-white border-rose-700";
	}
	if (p === "URGENT") {
		return "bg-orange-500 text-white border-orange-600";
	}
	if (p === "HIGH") {
		return "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30";
	}
	if (p === "LOW") {
		return "bg-muted text-muted-foreground border-border";
	}
	return "bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/25";
}

function scoreColorClass(score: number): string {
	if (score >= 82) {
		return "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30";
	}
	if (score >= 65) {
		return "text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/30";
	}
	if (score >= 45) {
		return "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30";
	}
	return "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30";
}

function computeEstimatedSavings(job: ReclamationQueueJob): number | null {
	if (job.ai_new_valve_cost == null || job.ai_estimated_repair_cost == null) {
		return null;
	}
	const savings = Number(job.ai_new_valve_cost) - Number(job.ai_estimated_repair_cost);
	return Number.isFinite(savings) ? savings : null;
}

export type ReclamationQueueRowProps = {
	job: ReclamationQueueJob;
	rank: number;
	busyId?: number | string | null;
	onAutoAssign?: (jobId: number) => void;
	onAutoParts?: (jobId: number) => void;
	canDrag?: boolean;
	isCustomSequence?: boolean;
	className?: string;
	style?: React.CSSProperties;
	setNodeRef?: (node: HTMLElement | null) => void;
	attributes?: DraggableAttributes;
	listeners?: DraggableSyntheticListeners;
};

export const ReclamationQueueRow = ({
	job,
	rank,
	busyId,
	onAutoAssign,
	onAutoParts,
	canDrag = true,
	isCustomSequence = false,
	className,
	style,
	setNodeRef,
	attributes,
	listeners,
}: ReclamationQueueRowProps) => {
	const [expanded, setExpanded] = useState(false);

	const score = Number(job.ai_priority_score ?? 0);
	const recOps = useMemo(
		() => parseRecommendedOperations(job.ai_recommended_operations),
		[job.ai_recommended_operations]
	);
	const reasoningText = (job.ai_priority_reasoning || "Evaluated via FFC Engineering Matrix").trim();
	const isLongReasoning = reasoningText.length > 155 || recOps.length > 4 || Boolean(job.ai_condemn_reason);
	const visibleOps = expanded ? recOps : recOps.slice(0, 4);
	const savingsPkr = computeEstimatedSavings(job);

	const facilityLabel =
		job.plant_name ||
		(job.source === "PLANT_1"
			? "Plant 1"
			: job.source === "PLANT_2"
			? "Plant 2"
			: job.customer_name || job.source || "External");
	const fullLocation = job.department_name
		? `${facilityLabel} · ${job.department_name}`
		: facilityLabel;

	const statusLabel = (job.status || "RECEIVED").replace(/_/g, " ");
	const certStatus =
		job.certificate_status && job.certificate_status !== "NOT_CREATED"
			? job.certificate_status.replace(/_/g, " ")
			: null;

	return (
		<div
			ref={setNodeRef}
			style={style}
			className={cn(
				"bg-card border-border flex flex-col lg:flex-row lg:items-center gap-3 rounded-2xl border px-4 py-3 transition-colors hover:bg-muted/25",
				job.ai_condemn_recommended && "border-amber-500/45 bg-amber-500/5",
				className
			)}
		>
			{/* Left: Queue Position + Priority Score Box (mirrors TrackRow size-10 left box) */}
			<div className="flex items-center justify-between lg:justify-start gap-2.5 shrink-0">
				<div className="flex items-center gap-2.5">
					<div className="flex flex-col items-center gap-0.5 shrink-0">
						<span className="font-mono text-[9px] font-semibold uppercase tracking-wider text-muted-foreground tabular-nums">
							{isCustomSequence ? `SEQ #${rank}` : `QUEUE #${job.queue_rank || rank}`}
						</span>
						<div
							title={`Engineering Priority Score: ${Math.round(score)}/100`}
							className={cn(
								"flex size-10 shrink-0 flex-col items-center justify-center rounded-lg border font-mono tabular-nums",
								scoreColorClass(score)
							)}
						>
							<span className="text-sm font-bold leading-none">{Math.round(score)}</span>
							<span className="text-[8px] font-medium opacity-80 leading-none mt-0.5">/100</span>
						</div>
					</div>

					{/* Compact mobile-only primary ID & Priority beside score box */}
					<div className="flex flex-wrap items-center gap-1.5 lg:hidden min-w-0">
						<Link
							href={`/jobs/${job.id}`}
							className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
						>
							<span>{job.tracking_id}</span>
							<ArrowUpRight className="size-3" />
						</Link>
						<span
							className={cn(
								"shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
								priorityBadgeClass(job.priority)
							)}
						>
							{job.priority || "NORMAL"}
						</span>
					</div>
				</div>

				{/* Mobile/Tablet Drag Handle */}
				<button
					type="button"
					{...attributes}
					{...listeners}
					disabled={!canDrag}
					aria-label="Drag to reorder"
					className="lg:hidden text-muted-foreground hover:text-foreground disabled:opacity-35 disabled:cursor-not-allowed shrink-0 cursor-grab! touch-none rounded-sm p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:cursor-grabbing!"
				>
					<Equal className="size-4" />
				</button>
			</div>

			{/* Main Content: Reclamation ID, Title, Badges, Specs, Engineering Scope */}
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				{/* Title & Status Line (mirrors TrackRow title + Playing pill) */}
				<div className="flex flex-wrap items-center gap-2 min-w-0">
					<Link
						href={`/jobs/${job.id}`}
						className="hidden lg:inline-flex font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline items-center gap-0.5 shrink-0"
					>
						<span>{job.tracking_id}</span>
						<ArrowUpRight className="size-3.5" />
					</Link>

					<span className="text-foreground truncate text-sm font-medium">
						{job.valve_description || "Industrial Valve"}
					</span>

					<span
						className={cn(
							"hidden lg:inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
							priorityBadgeClass(job.priority)
						)}
					>
						{job.priority || "NORMAL"}
					</span>

					<span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium">
						{statusLabel}
					</span>

					{certStatus && certStatus !== statusLabel && (
						<Link
							href={job.certificate_id ? `/certificates/editor/${job.certificate_id}` : "/certificates"}
							className="bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium hover:underline"
						>
							Cert: {certStatus}
						</Link>
					)}

					{job.ai_condemn_recommended && (
						<span className="bg-amber-500 text-white shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold">
							SCRAP / CONDEMN FLAG
						</span>
					)}
				</div>

				{/* Secondary Engineering Description + Expand/Collapse */}
				<div className="space-y-1">
					<p
						className={cn(
							"text-muted-foreground text-xs leading-relaxed",
							!expanded && "line-clamp-2"
						)}
					>
						{reasoningText}
					</p>

					{expanded && job.ai_condemn_reason && (
						<p className="text-xs font-medium text-amber-700 dark:text-amber-400">
							Condemn Notice: {job.ai_condemn_reason}
						</p>
					)}
				</div>

				{/* Technical Specifications & Measurement Telemetry */}
				<div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-mono">
					<span className="bg-muted text-foreground/85 rounded-md px-2 py-0.5">
						{fullLocation}
					</span>
					<span className="bg-muted text-foreground/85 rounded-md px-2 py-0.5">
						{job.size || '4"'} {job.pressure_rating || "300#"}
					</span>
					{job.valve_type && (
						<span className="bg-muted text-muted-foreground rounded-md px-2 py-0.5">
							{job.valve_type}
						</span>
					)}
					{job.wall_thickness_loss_pct != null && (
						<span
							className={cn(
								"rounded-md px-2 py-0.5 font-semibold",
								job.wall_thickness_loss_pct >= 25
									? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
									: "bg-sky-500/12 text-sky-800 dark:text-sky-300"
							)}
						>
							Wall Loss: {job.wall_thickness_loss_pct}%
						</span>
					)}
					{job.seat_pitting_depth_mm != null && (
						<span className="bg-amber-500/12 text-amber-800 dark:text-amber-300 rounded-md px-2 py-0.5 font-semibold">
							Seat Pitting: {job.seat_pitting_depth_mm}mm
						</span>
					)}
					{job.stem_runout_mm != null && (
						<span className="bg-purple-500/12 text-purple-800 dark:text-purple-300 rounded-md px-2 py-0.5 font-semibold">
							Stem Runout: {job.stem_runout_mm}mm
						</span>
					)}
					{job.leakage_severity && job.leakage_severity !== "NONE" && (
						<span className="bg-rose-500/12 text-rose-700 dark:text-rose-400 rounded-md px-2 py-0.5 font-semibold">
							Leak: {job.leakage_severity}
						</span>
					)}
					{job.ai_estimated_hours != null && (
						<span className="bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 rounded-md px-2 py-0.5">
							Est: {job.ai_estimated_hours} hrs
						</span>
					)}
				</div>

				{/* AI Recommended Scope + Expand Control */}
				{(recOps.length > 0 || isLongReasoning) && (
					<div className="flex flex-wrap items-center gap-1 pt-0.5">
						{recOps.length > 0 && (
							<>
								<span className="text-[10px] font-medium text-muted-foreground mr-0.5">
									AI Scope:
								</span>
								{visibleOps.map((op) => (
									<span
										key={op}
										className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 rounded-md px-1.5 py-0.5 text-[10px]"
									>
										{op}
									</span>
								))}
							</>
						)}

						{isLongReasoning && (
							<button
								type="button"
								onClick={() => setExpanded((prev) => !prev)}
								className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground ml-1 cursor-pointer"
							>
								<span>{expanded ? "Show less" : "Show more"}</span>
								{expanded ? (
									<ChevronUp className="size-3" />
								) : (
									<ChevronDown className="size-3" />
								)}
							</button>
						)}
					</div>
				)}
			</div>

			{/* Right: Technician, Costs/Savings, Actions & Equal Drag Handle (mirrors TrackRow right cluster) */}
			<div className="flex flex-wrap lg:flex-nowrap items-center justify-between lg:justify-end gap-3 shrink-0 border-t lg:border-t-0 pt-2.5 lg:pt-0 border-border">
				<div className="text-left lg:text-right min-w-0">
					<p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
						Assigned Technician
					</p>
					<p className="text-xs font-semibold text-foreground truncate max-w-44">
						{job.technician_name || "Unassigned"}
					</p>
					<div className="flex flex-wrap lg:justify-end gap-x-2 text-[10px] font-mono tabular-nums mt-0.5">
						{job.ai_estimated_repair_cost != null && (
							<span className="text-muted-foreground">
								Repair PKR {Math.round(job.ai_estimated_repair_cost).toLocaleString()}
							</span>
						)}
						{savingsPkr != null && savingsPkr > 0 && (
							<span className="text-emerald-700 dark:text-emerald-400 font-medium">
								Save PKR {Math.round(savingsPkr).toLocaleString()}
							</span>
						)}
					</div>
				</div>

				<div className="flex items-center gap-1.5 shrink-0">
					{onAutoAssign && (
						<button
							type="button"
							onClick={() => onAutoAssign(job.id)}
							disabled={busyId === `assign_${job.id}`}
							className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer"
						>
							<UserCheck className="size-3 text-emerald-400 dark:text-emerald-600" />
							<span>{busyId === `assign_${job.id}` ? "..." : "Auto-Assign"}</span>
						</button>
					)}

					{onAutoParts && (
						<button
							type="button"
							onClick={() => onAutoParts(job.id)}
							disabled={busyId === `parts_${job.id}`}
							className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 rounded-lg text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer"
						>
							<PackagePlus className="size-3" />
							<span>{busyId === `parts_${job.id}` ? "..." : "AI Parts"}</span>
						</button>
					)}
				</div>

				{/* Desktop Drag Handle (exact TrackRow placement & icon) */}
				<button
					type="button"
					{...attributes}
					{...listeners}
					disabled={!canDrag}
					aria-label="Drag to reorder"
					title={
						canDrag
							? "Drag to preview custom bench order"
							: "Clear search or filter to drag items"
					}
					className="hidden lg:inline-flex text-muted-foreground hover:text-foreground disabled:opacity-35 disabled:cursor-not-allowed shrink-0 cursor-grab! touch-none rounded-sm p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:cursor-grabbing!"
				>
					<Equal className="size-4" />
				</button>
			</div>
		</div>
	);
};

const SortableReclamationRow = ({
	job,
	rank,
	busyId,
	onAutoAssign,
	onAutoParts,
	canDrag,
	isCustomSequence,
}: {
	job: ReclamationQueueJob;
	rank: number;
	busyId?: number | string | null;
	onAutoAssign?: (jobId: number) => void;
	onAutoParts?: (jobId: number) => void;
	canDrag: boolean;
	isCustomSequence: boolean;
}) => {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: String(job.id), disabled: !canDrag });

	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
	};

	return (
		<ReclamationQueueRow
			job={job}
			rank={rank}
			busyId={busyId}
			onAutoAssign={onAutoAssign}
			onAutoParts={onAutoParts}
			canDrag={canDrag}
			isCustomSequence={isCustomSequence}
			setNodeRef={setNodeRef}
			style={style}
			attributes={attributes}
			listeners={listeners}
			className={cn(isDragging && "opacity-50")}
		/>
	);
};

export interface ReclamationPriorityQueueProps {
	jobs: ReclamationQueueJob[];
	busyId?: number | string | null;
	onAutoAssign: (jobId: number) => void;
	onAutoParts: (jobId: number) => void;
}

const PRIORITY_FILTERS = ["ALL", "EMERGENCY", "URGENT", "HIGH", "NORMAL", "LOW"] as const;

export function ReclamationPriorityQueue({
	jobs,
	busyId,
	onAutoAssign,
	onAutoParts,
}: ReclamationPriorityQueueProps) {
	const [orderedIds, setOrderedIds] = useState<number[]>(() => jobs.map((j) => j.id));
	const [isCustomOrder, setIsCustomOrder] = useState(false);
	const [safetyConflictNotice, setSafetyConflictNotice] = useState<string | null>(null);
	const [activeId, setActiveId] = useState<string | null>(null);
	const [searchQuery, setSearchQuery] = useState("");
	const [priorityFilter, setPriorityFilter] = useState<(typeof PRIORITY_FILTERS)[number]>("ALL");

	// Keep sequence aligned with backend priority updates unless user actively customized sequence
	useEffect(() => {
		if (!isCustomOrder) {
			setOrderedIds(jobs.map((j) => j.id));
			return;
		}
		// Retain custom order for existing jobs, append newly registered jobs at the end
		setOrderedIds((prev) => {
			const incomingSet = new Set(jobs.map((j) => j.id));
			const kept = prev.filter((id) => incomingSet.has(id));
			const keptSet = new Set(kept);
			const added = jobs.filter((j) => !keptSet.has(j.id)).map((j) => j.id);
			return [...kept, ...added];
		});
	}, [jobs, isCustomOrder]);

	const orderedJobs = useMemo(() => {
		const byId = new Map(jobs.map((j) => [j.id, j]));
		return orderedIds.map((id) => byId.get(id)).filter((j): j is ReclamationQueueJob => Boolean(j));
	}, [jobs, orderedIds]);

	const visibleJobs = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		return orderedJobs.filter((job) => {
			if (priorityFilter !== "ALL" && (job.priority || "NORMAL").toUpperCase() !== priorityFilter) {
				return false;
			}
			if (!q) return true;
			const haystack = [
				job.tracking_id,
				job.valve_description,
				job.valve_tag_no,
				job.valve_type,
				job.plant_name,
				job.department_name,
				job.customer_name,
				job.technician_name,
			]
				.filter(Boolean)
				.join(" ")
				.toLowerCase();
			return haystack.includes(q);
		});
	}, [orderedJobs, priorityFilter, searchQuery]);

	const canDrag = searchQuery.trim() === "" && priorityFilter === "ALL";

	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
	);

	const activeIndex = useMemo(
		() => (activeId ? orderedJobs.findIndex((j) => String(j.id) === activeId) : -1),
		[activeId, orderedJobs]
	);
	const activeJob = activeIndex >= 0 ? orderedJobs[activeIndex] : null;

	const handleDragStart = (event: DragStartEvent) => {
		setActiveId(String(event.active.id));
	};

	const handleDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		setActiveId(null);
		if (!over || active.id === over.id || !canDrag) return;

		const oldIndex = orderedJobs.findIndex((j) => String(j.id) === String(active.id));
		const newIndex = orderedJobs.findIndex((j) => String(j.id) === String(over.id));
		if (oldIndex < 0 || newIndex < 0) return;

		const movedList = arrayMove(orderedJobs, oldIndex, newIndex);
		setOrderedIds(movedList.map((j) => j.id));
		setIsCustomOrder(true);

		// Safety & mandatory priority check: flag if an Emergency or Condemn-flagged job is placed after a lower-risk job
		let conflictDetected = false;
		let seenNonCritical = false;
		for (const item of movedList) {
			const isCritical =
				(item.priority || "").toUpperCase() === "EMERGENCY" ||
				Boolean(item.ai_condemn_recommended);
			if (!isCritical) {
				seenNonCritical = true;
			} else if (seenNonCritical) {
				conflictDetected = true;
				break;
			}
		}

		setSafetyConflictNotice(
			conflictDetected
				? "Notice: Bench sequence currently places a lower-risk valve ahead of an Emergency or Condemn-flagged valve. Mandatory safety priority remains active."
				: null
		);
	};

	const resetToMandatoryOrder = () => {
		setIsCustomOrder(false);
		setSafetyConflictNotice(null);
		setOrderedIds(jobs.map((j) => j.id));
	};

	return (
		<div className="bg-card border-border w-full rounded-3xl border p-4 sm:p-5">
			{/* Exact Sortable-06 Header Adapted to Reclamation Queue */}
			<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex flex-col gap-0.5">
					<span className="text-foreground text-sm font-semibold">
						Priority Queue
					</span>
					<span className="text-muted-foreground text-sm tabular-nums">
						{visibleJobs.length}{" "}
						{visibleJobs.length === 1 ? "reclamation record" : "reclamation records"}
						{(priorityFilter !== "ALL" || searchQuery.trim()) &&
							` (filtered from ${orderedJobs.length})`}
					</span>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{isCustomOrder && (
						<button
							type="button"
							onClick={resetToMandatoryOrder}
							className="bg-muted hover:bg-muted/80 text-foreground flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer"
						>
							<RotateCcw className="size-3.5" />
							<span>Reset Priority Order</span>
						</button>
					)}
					<span className="bg-muted text-foreground flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium">
						<ListFilter className="size-3.5" />
						<span>{isCustomOrder ? "Custom Bench Preview" : "ASME & Risk Ranked"}</span>
					</span>
				</div>
			</div>

			{/* Queue Filter & Search Controls */}
			<div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
				<div className="relative w-full sm:max-w-xs">
					<Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
					<input
						type="search"
						data-search-input="true"
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						placeholder="Filter by ID, valve, tag, plant, tech..."
						aria-label="Filter priority queue"
						className="w-full rounded-full border border-border bg-background py-1.5 pl-8 pr-3 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
					/>
				</div>

				<div className="flex flex-wrap items-center gap-1">
					{PRIORITY_FILTERS.map((prio) => {
						const active = priorityFilter === prio;
						return (
							<button
								key={prio}
								type="button"
								onClick={() => setPriorityFilter(prio)}
								className={cn(
									"rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
									active
										? "bg-primary text-primary-foreground"
										: "bg-muted text-muted-foreground hover:text-foreground"
								)}
							>
								{prio}
							</button>
						);
					})}
				</div>
			</div>

			{safetyConflictNotice && (
				<div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
					<div className="flex items-center gap-2">
						<AlertTriangle className="size-4 shrink-0" />
						<span>{safetyConflictNotice}</span>
					</div>
					<button
						type="button"
						onClick={resetToMandatoryOrder}
						className="shrink-0 font-semibold underline hover:no-underline cursor-pointer"
					>
						Restore Safety Order
					</button>
				</div>
			)}

			{visibleJobs.length === 0 ? (
				<div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
					No matching reclamation records match your filter.
				</div>
			) : (
				<DndContext
					id="reclamation-priority-dnd"
					sensors={sensors}
					collisionDetection={closestCenter}
					onDragStart={handleDragStart}
					onDragEnd={handleDragEnd}
				>
					<SortableContext
						items={visibleJobs.map((j) => String(j.id))}
						strategy={verticalListSortingStrategy}
					>
						<div className="flex flex-col gap-2">
							{visibleJobs.map((job, idx) => (
								<SortableReclamationRow
									key={job.id}
									job={job}
									rank={idx + 1}
									busyId={busyId}
									onAutoAssign={onAutoAssign}
									onAutoParts={onAutoParts}
									canDrag={canDrag}
									isCustomSequence={isCustomOrder}
								/>
							))}
						</div>
					</SortableContext>
					<DragOverlay>
						{activeJob ? (
							<ReclamationQueueRow
								job={activeJob}
								rank={activeIndex + 1}
								isCustomSequence={isCustomOrder}
								className="shadow-lg"
							/>
						) : null}
					</DragOverlay>
				</DndContext>
			)}
		</div>
	);
}

export default ReclamationPriorityQueue;
