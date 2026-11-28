export type UserRole =
  | "employee"
  | "manager"
  | "hr_admin"
  | "ceo"
  | "sys_admin";

export type WorkdayStatusState = "declared" | "approved" | "verified";
export type SubmissionStatus = "draft" | "submitted";

export type FlagType =
  | "daily_log_missing"
  | "incomplete_daily_log"
  | "repeated_non_compliance"
  | "pending_follow_up"
  | "unresolved_work_issue"
  | "missing_external_summary";

export type FlagSeverity = "low" | "medium" | "high";
export type FlagStatus =
  | "open"
  | "notified"
  | "acknowledged"
  | "resolved"
  | "escalated";

export type NotificationChannel = "teams_dm" | "outlook_email";

export interface Employee {
  id: string;
  employee_code: string;
  name: string;
  email: string;
  entra_oid: string | null;
  role: UserRole;
  department_id: string;
  department_name?: string;
  manager_id: string | null;
  manager_name?: string | null;
  shift_id: string;
  shift_name?: string;
  timezone: string;
  flexible_schedule: number;
  custom_start_time: string | null;
  custom_end_time: string | null;
  custom_working_days: string | null;
  status: "active" | "inactive";
}

export interface Shift {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  timezone: string;
  working_days: string; // JSON number[] (0=Sun..6=Sat)
  reporting_window_minutes: number;
  grace_period_minutes: number;
  reminder_offset_minutes: number;
  escalation_offset_minutes: number;
  external_submission_window_hours: number;
}

export interface ActivityCategory {
  id: string;
  name: string;
  group_type: "work" | "meeting" | "external" | "support" | "other";
  is_active: number;
  sort_order: number;
}

export interface WorkdayStatusOption {
  id: string;
  code: string;
  label: string;
  suppresses_daily_log: number;
  requires_external_summary: number;
  is_active: number;
}

export interface DailyLog {
  id: string;
  employee_id: string;
  log_date: string;
  workday_status_code: string;
  workday_status_state: WorkdayStatusState;
  submission_status: SubmissionStatus;
  work_completed: string;
  work_in_progress: string;
  pending_work: string;
  blockers: string;
  dependencies: string;
  follow_ups_summary: string;
  tomorrows_priorities: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExternalMetadata {
  customer_site?: string;
  purpose?: string;
  destination?: string;
  travel_dates?: string;
  event_name?: string;
  location?: string;
  participation_type?: string;
  resolution?: string;
  deployment_activity?: string;
}

export interface ActivityEntry {
  id: string;
  daily_log_id: string;
  employee_id: string;
  log_date: string;
  category_id: string;
  category_name: string;
  title: string;
  description: string;
  customer_project_event: string;
  start_time: string;
  end_time: string;
  duration_minutes: number | null;
  status: string;
  deliverable_outcome: string;
  follow_up_required: number;
  follow_up_details: string;
  follow_up_status: "open" | "completed";
  attachment_link: string;
  meeting_type: string;
  participants_team: string;
  external_type: string | null;
  external_metadata: string | null;
  external_declared_in_advance: number;
  external_summary_completed: number;
  created_at: string;
  updated_at: string;
}

export interface FlagRecord {
  id: string;
  employee_id: string;
  employee_name?: string;
  employee_code?: string;
  department_name?: string;
  manager_name?: string | null;
  flag_date: string;
  flag_type: FlagType;
  reason: string;
  severity: FlagSeverity;
  status: FlagStatus;
  notification_status: string;
  employee_response: string;
  manager_follow_up: string;
  resolution_note: string;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRecord {
  id: string;
  recipient_id: string;
  recipient_name: string;
  recipient_email: string;
  notification_type: string;
  channel: NotificationChannel;
  subject: string;
  message: string;
  delivery_status: "sent" | "failed" | "suppressed";
  failure_reason: string | null;
  related_flag_id: string | null;
  dedup_key: string | null;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  entity_type: string;
  entity_id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  changes_json: string;
  created_at: string;
}
