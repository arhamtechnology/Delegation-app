import { getDateTimeParts, getWorkspaceDate, localDateTimeToIso } from '../../lib/business-time.js';

export function etaFields(eta) {
  const value = new Date(eta);
  const { hour, minute } = getDateTimeParts(value);
  return { date: getWorkspaceDate(value), time: `${hour}:${minute}` };
}

export async function updateTaskEta(client, task, date, time) {
  const eta = localDateTimeToIso(date, time);
  if (!eta || getWorkspaceDate(new Date(eta)) !== date) throw new Error('Enter a valid due date and time.');
  // The database checks the manager role and preserves the first ETA for reports.
  const { data, error } = await client.from('tasks')
    .update({ eta, updated_at: new Date().toISOString() })
    .eq('id', task.id)
    .eq('eta', task.eta)
    .select('eta')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('The task changed or is unavailable. Refresh the page and try again.');
  return data.eta;
}
