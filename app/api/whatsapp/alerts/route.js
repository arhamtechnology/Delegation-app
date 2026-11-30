import { createHash, timingSafeEqual } from 'node:crypto';
import { createSupabaseAdminClient } from '../../../../lib/supabase-server';
import { runWhatsAppAlerts } from '../../../../modules/whatsapp/alerts-run';
import { runFmsTick } from '../../../../modules/fms/fms-run';
import { runUserReminders } from '../../../../modules/reminders/reminders-run';

export const runtime = 'nodejs';
export const maxDuration = 60;

function digest(value) {
  return createHash('sha256').update(value).digest();
}

// Called every minute by Supabase pg_cron with a token kept in Supabase Vault, so no Vercel
// variable has to match it. CRON_SECRET is accepted too, for a manual or Vercel-scheduled run.
async function authorized(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && timingSafeEqual(digest(token), digest(cronSecret))) return true;
  const { data, error } = await createSupabaseAdminClient().rpc('wa_alerts_token_valid', { p_token: token });
  if (error) console.error('WhatsApp alerts token check failed.', { code: error.code, message: error.message });
  return data === true;
}

export async function POST(request) {
  if (!(await authorized(request))) return Response.json({ ok: false }, { status: 401 });
  try {
    const result = await runWhatsAppAlerts();
    // FMS is separate: its failure (say, before its migration is applied) never stops task alerts.
    const fms = await runFmsTick().catch((error) => {
      console.error('FMS run failed.', { code: error?.code, message: error?.message });
      return { failed: true };
    });
    // After the FMS sync, so new ERP work reaches its doer in the same minute.
    const reminders = await runUserReminders();
    return Response.json({ ok: true, ...result, fms, reminders });
  } catch (error) {
    console.error('WhatsApp alerts run failed.', { code: error?.code, message: error?.message });
    return Response.json({ ok: false }, { status: 500 });
  }
}
