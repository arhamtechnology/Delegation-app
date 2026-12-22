import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { createSupabaseAdminClient, getBearerToken } from '../../../../lib/supabase-server';
import { getFmsWork } from '../../../../modules/fms/fms-data';
import { processIncomingMessage } from '../../../../modules/whatsapp/process';
import { deliveredReportPages, fetchErpReport } from '../../../../modules/whatsapp/erp-reports.mjs';

export const maxDuration = 100;
const input = z.object({
  userId: z.uuid(), assistant: z.enum(['chief-of-staff', 'production-master']), messageId: z.uuid(),
  text: z.string().trim().min(1).max(4000),
  history: z.array(z.object({ direction: z.enum(['in', 'out']), body: z.string().max(4000) })).max(8),
});
const digest = value => createHash('sha256').update(value).digest();
const fail = status => Response.json({ ok: false }, { status });
// The ERP authorizes report requests against the director's existing private WhatsApp recipient.
const recipient = '919575011337@c.us';
const reportDays = 2;

function fromLoop(request) {
  const token = getBearerToken(request);
  const expected = process.env.LOOP_DELEGATION_SECRET;
  return Boolean(token && expected && expected.length >= 32 && timingSafeEqual(digest(expected), digest(token)));
}

async function director(admin, userId) {
  const { data, error } = await admin.from('employees').select('id,name,role,auth_user_id')
    .eq('auth_user_id', userId).ilike('username', 'sa-002').eq('active', true).eq('role', 'super_admin').maybeSingle();
  return error ? { status: 503 } : data ? { employee: data } : { status: 403 };
}

// Read-only mirror of the scheduled WhatsApp production report: the ERP's wa_report_log keeps each
// day's frozen pages, and its schedule, recipients and delivery stay unchanged.
export async function GET(request) {
  if (!fromLoop(request)) return fail(401);
  const userId = z.uuid().safeParse(new URL(request.url).searchParams.get('userId'));
  if (!userId.success) return fail(400);
  const admin = createSupabaseAdminClient();
  const { status } = await director(admin, userId.data);
  if (status) return fail(status);
  const since = new Date(Date.now() - (reportDays - 1) * 86400000).toISOString().slice(0, 10);
  const { data, error } = await admin.from('wa_report_log').select('period_start,sent_at,messages,next_message')
    .eq('kind', 'production').eq('chat_id', recipient).gte('period_start', since);
  if (error) return fail(503);
  return Response.json({ pages: deliveredReportPages(data ?? []) });
}

export async function POST(request) {
  if (!fromLoop(request)) return fail(401);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400);
  const { userId, assistant, messageId, text, history } = parsed.data;
  const admin = createSupabaseAdminClient();
  const { employee, status } = await director(admin, userId);
  if (status) return fail(status);
  const chatId = `loop:${userId}:${assistant}`;
  const claim = await admin.from('wa_messages').insert({
    wa_message_id: `${chatId}:${messageId}`, chat_id: chatId, sender: userId, direction: 'in',
  });
  if (claim.error) return fail(claim.error.code === '23505' ? 409 : 503);
  let document;
  const onDocument = (file) => { document = file; };
  const answer = (messages) => Response.json(document ? { messages: [document.caption], pdf: document.pdf, fileName: document.fileName } : { messages });
  if (assistant === 'production-master') {
    const messages = await fetchErpReport({ chatId: recipient, text, loopThread: chatId, onDocument });
    return answer(messages);
  }
  const messages = [];
  await processIncomingMessage({ chatId, text, messageId, getFmsWork, loop: {
    admin, actor: { ...employee, chatId: recipient }, history, onDocument,
    transport: { sendText: async (_, body) => { messages.push(body); }, transient: true },
  } });
  return answer(messages);
}
