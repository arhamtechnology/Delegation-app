import { supabase, type ChecklistItem } from './supabase';

export const checklistItemFields = 'id,task,due_date,due_at,status,completed_at,half_day';
export const openChecklistStatuses = ['pending', 'overdue'];

// Today's date in the workspace zone (Asia/Kolkata, UTC+5:30, no DST), as the web's getWorkspaceDate.
export function workspaceToday(now = new Date()): string {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

/** Midnight at the start of the workspace's today, as an ISO timestamp. */
export function workspaceDayStartIso(now = new Date()): string {
  return new Date(`${workspaceToday(now)}T00:00:00+05:30`).toISOString();
}

export function getChecklistStatus(item: ChecklistItem): ChecklistItem['status'] | 'half_day' {
  if (item.half_day && openChecklistStatuses.includes(item.status)) return 'half_day';
  if (item.status === 'pending' && item.due_at && Date.parse(item.due_at) < Date.now()) {
    return 'overdue';
  }

  return item.status;
}

export async function setChecklistCompleted(id: string, completed: boolean) {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) throw new Error('Your session has expired. Sign in again.');

  const response = await fetch(`https://task.arham.app/api/checklist/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ completed }),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.error || 'The checklist item could not be updated.');
  }
}
