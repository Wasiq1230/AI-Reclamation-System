export interface DashboardDepartmentMetric {
	department_id: number;
	department_code: string;
	department_name: string;
	total_jobs: number;
	total_valve_qty: number;
	completed_jobs: number;
	in_progress_jobs: number;
	certificates_issued: number;
}

export interface DashboardCustomerMetric {
	customer_id: number;
	customer_name: string;
	total_jobs: number;
	total_valve_qty: number;
	completed_jobs: number;
	certificates_issued: number;
}

export interface DashboardMetricsData {
	total_jobs: number;
	total_valve_quantity: number;
	jobs_received: number;
	jobs_in_progress: number;
	jobs_awaiting_parts_or_approval: number;
	jobs_in_testing: number;
	jobs_completed: number;
	jobs_certificates_issued: number;
	jobs_certificates_pending: number;
	jobs_ready_for_delivery: number;
	jobs_delivered: number;
	jobs_on_hold: number;
	jobs_overdue: number;
	external_jobs_count: number;
	ffc_plant1_total: number;
	ffc_plant2_total: number;
	status_breakdown?: Record<string, number>;
	plant1_metric?: {
		total_jobs: number;
		total_valve_qty: number;
		departments?: DashboardDepartmentMetric[];
	};
	plant2_metric?: {
		total_jobs: number;
		total_valve_qty: number;
		departments?: DashboardDepartmentMetric[];
	};
	external_metric?: {
		total_jobs: number;
		total_valve_qty: number;
		completed_jobs: number;
		certificates_issued: number;
		customers?: DashboardCustomerMetric[];
	};
	financial_summary?: {
		total_quoted?: number;
		total_approved?: number;
		total_actual?: number;
		total_received?: number;
		total_outstanding?: number;
	};
}

export interface AutomationAnalyticsData {
	total_jobs_evaluated?: number;
	average_priority_score?: number;
	priority_distribution?: Record<string, number>;
	condemn_flagged_count?: number;
	financial_roi?: {
		estimated_total_repair_cost_pkr?: number;
		estimated_total_new_cost_pkr?: number;
		projected_net_savings_pkr?: number;
	};
	hydro_compliance?: {
		total_tests?: number;
		passed?: number;
		failed?: number;
		pass_rate_pct?: number;
	};
	unacknowledged_alerts?: number;
}

export interface DashboardJobItem {
	id: number;
	tracking_id: string;
	valve_description?: string;
	valve_type?: string;
	valve_tag_no?: string;
	valve_quantity?: number;
	source?: string;
	department_name?: string;
	customer_name?: string;
	status?: string;
	priority?: string;
	ai_priority_score?: number;
	queue_rank?: number;
	seat_pitting_depth_mm?: number | null;
	date_received?: string;
	created_at?: string;
}

export interface DashboardCertItem {
	id: number;
	certificate_number?: string;
	job_id?: number;
	identification_no?: string;
	area?: string;
	tracking_id?: string;
	valve_description?: string;
	status?: string;
	issue_date?: string;
	created_at?: string;
}
