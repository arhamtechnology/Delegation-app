import { supabase, type ChecklistItem } from './supabase';

export const checklistItemFields = 'id,task,due_date,due_at,status,completed_at';
export const openChecklistStatuses = ['pending', 'overdue'];

export function getChecklistStatus(item: ChecklistItem): ChecklistItem['status'] {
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
