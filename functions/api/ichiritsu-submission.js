// ATAWI市立高（ichiritsu.atawi.link）の掲載停止・訂正・情報提供フォームの受付。
// 浜松7サイト共通のひな形（others/atawi-hama7/endpoint.template.js）から生成。直接編集しないこと。
const site = 'ATAWI市立高';
const prefix = 'ICH';
const formOrigin = 'https://ichiritsu.atawi.link';
const headers = {
  'Access-Control-Allow-Origin': formOrigin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Vary': 'Origin',
  'Cache-Control': 'no-store',
};
const reply = (status, body) => Response.json(body, { status, headers });
const field = (value, limit) => typeof value === 'string' && value.length <= limit;
const kinds = new Map([
  ['removal', '掲載停止'], ['correction', '訂正・開示等'],
  ['source', '出典URLの変更'], ['new', '掲載候補の情報提供'],
]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function onRequest({ request, env }) {
  if (request.headers.get('Origin') !== formOrigin) return reply(403, { error: 'origin' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415, { error: 'type' });
  if (!request.body) return reply(400, { error: 'fields' });
  const reader = request.body.getReader();
  let raw = '', bytes = 0, data;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16384) { await reader.cancel(); return reply(413, { error: 'size' }); }
      raw += decoder.decode(value, { stream: true });
    }
    data = JSON.parse(raw + decoder.decode());
  } catch { return reply(400, { error: 'fields' }); }
  const management = typeof data?.management === 'string' ? data.management.trim().toUpperCase() : '';
  if (!data || data.website || !kinds.has(data.kind) || !field(data.url ?? '', 2048) || !field(data.email ?? '', 254) ||
      !field(data.note ?? '', 1000) || !field(data.requester ?? '', 60) || /[\r\n]/.test(data.requester ?? '') ||
      !field(data.token ?? '', 4096) || typeof data.id !== 'string' || !uuid.test(data.id) ||
      (management && !new RegExp('^' + prefix + '-[0-9]{4}$').test(management)) ||
      (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))) return reply(400, { error: 'fields' });
  const kind = data.kind, note = (data.note ?? '').trim();
  if ((kind === 'source' && !management) || ((kind === 'correction' || (kind === 'removal' && !management)) && !note)) return reply(400, { error: 'fields' });
  let url;
  if (data.url || kind === 'new' || kind === 'source') {
    try { url = new URL(data.url); } catch { return reply(400, { error: 'url' }); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return reply(400, { error: 'url' });
  }
  // ボット対策（Cloudflare Turnstile）。秘密鍵が設定されていれば必ず検証する。
  const secret = env.TURNSTILE_SECRET_ALUMNI;
  if (secret) {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', data.token || '');
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) form.append('remoteip', ip);
    try {
      const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(8000) });
      const result = await check.json();
      if (!result.success) return reply(403, { error: 'turnstile' });
    } catch { return reply(502, { error: 'turnstile' }); }
  }
  if (!env.RESEND_API_KEY) return reply(503, { error: 'mail' });
  const reference = prefix + '-R-' + data.id.slice(0, 8).toUpperCase();
  const ip = request.headers.get('CF-Connecting-IP');
  let throttle;
  if (ip) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
    const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    throttle = new Request(new URL('/_ichiritsu-mail-cooldown/' + hash, request.url));
    const recent = await caches.default.match(throttle);
    if (recent && await recent.text() !== reference) return reply(429, { error: 'wait' });
  }
  const message = {
    from: site + ' <ichiritsu@atawi.link>',
    to: ['fudosan@fujigaoka-service.co.jp'],
    subject: '【' + site + '】' + kinds.get(kind) + ' ' + (management || '管理番号なし'),
    text: [
      site + '（' + formOrigin + '/submit/）のお申し出フォームより',
      '受付番号：' + reference, 'ご用件：' + kinds.get(kind), '管理番号：' + (management || '記入なし'),
      'お申し出の方のお名前：' + ((data.requester ?? '').trim() || '記入なし'),
      (kind === 'source' ? '変更後の出典URL：' : '掲載ページ・公開資料のURL：') + (url ? url.href : '記入なし'),
      'お申し出・情報提供の内容：', note || '記入なし', '',
      '返信用メールアドレス：' + (data.email || '記入なし'),
      '', '※停止の申し出は、本人確認の前でも当日中に該当の掲載を非公開にしてください。受け取った氏名・連絡先は対応以外に使いません。',
    ].join('\n'),
    ...(data.email && { reply_to: data.email }),
  };
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': reference },
      body: JSON.stringify(message), signal: AbortSignal.timeout(12000),
    });
    if (result.ok && typeof (await result.json()).id === 'string') {
      if (throttle) await caches.default.put(throttle, new Response(reference, { headers: { 'Cache-Control': 'max-age=60' } })).catch(() => {});
      return reply(200, { reference });
    }
  } catch { /* 同じ受付番号での再送は重複送信にならない */ }
  return reply(502, { error: 'mail' });
}
