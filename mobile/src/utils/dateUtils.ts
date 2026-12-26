// Workspace time zone keeps server and mobile output identical
const WORKSPACE_TIME_ZONE = 'Asia/Kolkata';

export function formatDate(value: string | Date | null | undefined, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }): string {
  if (!value) return 'No date';
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) 
    ? new Date(`${value}T12:00:00+05:30`) 
    : new Date(value);
  return Number.isNaN(date.getTime()) ? 'No date' : date.toLocaleDateString('en-US', { timeZone: WORKSPACE_TIME_ZONE, ...options });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return 'No date';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'No date' : date.toLocaleString('en-US', { 
    timeZone: WORKSPACE_TIME_ZONE, 
    month: 'short', 
    day: 'numeric', 
    hour: 'numeric', 
    minute: '2-digit' 
  });
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return 'No time';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'No time' : date.toLocaleTimeString('en-US', { 
    timeZone: WORKSPACE_TIME_ZONE, 
    hour: 'numeric', 
    minute: '2-digit',
    hour12: true,
  });
}

export function relativeTime(value: string | Date | null | undefined): string {
  if (!value) return 'No activity';
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff)) return 'No activity';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function isOverdue(dueAt: string | Date | null | undefined): boolean {
  if (!dueAt) return false;
  return new Date(dueAt) < new Date();
}

export function isDueSoon(dueAt: string | Date | null | undefined, minutes: number = 5): boolean {
  if (!dueAt) return false;
  const due = new Date(dueAt).getTime();
  const now = Date.now();
  return due > now && due - now <= minutes * 60 * 1000;
}

// Same rules as the web app: closed/not_required or completed_at means done; an open task past its eta is overdue.
export function getTaskStatus(task: { status: string; eta?: string; completed_at?: string | null; half_day?: boolean }): 'pending' | 'overdue' | 'half_day' | 'completed' {
  if (task.status === 'closed' || task.status === 'not_required' || task.completed_at) return 'completed';
  if (task.half_day) return 'half_day';
  if (task.eta && new Date(task.eta) < new Date()) return 'overdue';
  return 'pending';
}