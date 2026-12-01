import type { Href } from 'expo-router';
import { supabase } from './supabase';
import { AppEvents, eventEmitter } from '../utils/eventEmitter';

export function notificationDestination(data: {
  taskId?: unknown;
  entityType?: unknown;
  entityId?: unknown;
}): Href | undefined {
  const { entityType, entityId, taskId } = data;
  if (entityType === 'checklist_item' && typeof entityId === 'string' && entityId) {
    return { pathname: '/checklist-detail', params: { checklistId: entityId } };
  }
  const id = entityType === 'task' && typeof entityId === 'string' && entityId ? entityId : taskId;
  if (typeof id === 'string' && id) {
    return { pathname: '/task-detail', params: { taskId: id } };
  }
  if (entityType === 'checklist_template') return '/(tabs)/checklists';
  if (entityType === 'fms_item') return '/(tabs)';
}

export async function markNotificationRead(id: string, employeeId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .eq('recipient_employee_id', employeeId)
    .is('read_at', null);
  if (error) throw error;
  eventEmitter.dispatchEvent(AppEvents.NOTIFICATIONS_CHANGED);
}
