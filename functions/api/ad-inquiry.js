// 広告掲載・掲載情報についてのお問い合わせ受付 (Cloudflare Pages Function)
//
// 送信元ページ: https://daigaku.atawi.link/operator/ （大学生活のはじめ方）、https://chuju.atawi.link/operator/ （中学受験のはじめ方。別ドメインからの送信なので CORS を許可する）
// 通知メールは rent-inquiry.js と同じ Resend アカウントで会社アドレスへ送る。
//
// Pages プロジェクトの環境変数（rent-inquiry と共用）:
//   RESEND_API_KEY … Resend のAPIキー (Secret)
//   MAIL_TO        … 通知先 (省略時 fudosan@fujigaoka-service.co.jp)
//   AD_MAIL_FROM   … 差出人 (省略時 info@atawi.link。Resendでatawi.linkのドメイン認証済み)
// 物件の申込ではないので、物件所在地（番地・地番）の入力欄はない。

const DEFAULT_MAIL_TO = 'fudosan@fujigaoka-service.co.jp';
const DEFAULT_MAIL_FROM = '大学生活のはじめ方 <info@atawi.link>';
const ALLOWED_ORIGINS = ['https://daigaku.atawi.link', 'https://chuju.atawi.link'];
// 送信元ごとのサイト名（件名・差出人に使う。chuju = 中学受験のはじめ方）
const SITE_NAMES = { 'https://daigaku.atawi.link': '大学生活のはじめ方', 'https://chuju.atawi.link': '中学受験のはじめ方' };
const siteName = (request) => SITE_NAMES[request.headers.get('Origin') || ''] || '大学生活のはじめ方';

function cors(request) {
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function json(request, body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json' }, cors(request)),
  });
}

const FIELD_LABELS = [
  ['site', 'サイト'],
  ['kind', 'ご用件'],
  ['org', '会社名・団体名'],
  ['name', 'お名前'],
  ['mail', 'メールアドレス'],
  ['tel', '電話番号'],
  ['body', '内容'],
  ['pageUrl', '問い合わせページ'],
  ['referrer', '参照元'],
];

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

function buildMailText(data, meta) {
  const lines = ['「' + (clip(data.site, 40) || '大学生活のはじめ方') + '」の運営者情報ページから、新しいお問い合わせがありました。', ''];
  for (const [key, label] of FIELD_LABELS) {
    const value = clip(data[key], key === 'body' ? 4000 : 300);
    if (value) lines.push(label + ': ' + value);
  }
  lines.push('');
  lines.push('受付日時: ' + meta.receivedAt + '（日本時間）');
  lines.push('送信元IP: ' + meta.ip);
  lines.push('');
  lines.push('このメールに返信すると問い合わせ主に直接届きます（Reply-To設定済み）。');
  return lines.join('\n');
}

export async function onRequestOptions(context) {
  return new Response(null, { status: 204, headers: cors(context.request) });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let data;
  try {
    data = JSON.parse(await request.text());
  } catch (e) {
    return json(request, { ok: false, error: 'invalid_json' }, 400);
  }
  // ハニーポット：人には見えない company 欄が埋まっていたら bot とみなし、成功を装って捨てる
  if (data.company && String(data.company).trim() !== '') return json(request, { ok: true });

  const mail = clip(data.mail, 200);
  if (!clip(data.name, 100) || !clip(data.body, 4000) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    return json(request, { ok: false, error: 'missing_fields' }, 400);
  }

  const meta = {
    receivedAt: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19),
    ip: request.headers.get('CF-Connecting-IP') || 'unknown',
  };
  // メールが落ちても内容が消えないように、必ずログへ残す
  console.log('ad-inquiry', JSON.stringify({ data, meta }));

  if (!env.RESEND_API_KEY) {
    console.log('ad-inquiry RESEND_API_KEY not set');
    return json(request, { ok: false, error: 'mail_not_configured' }, 502);
  }
  const payload = {
    from: env.AD_MAIL_FROM || (siteName(request) + ' <info@atawi.link>'),
    to: [env.MAIL_TO || DEFAULT_MAIL_TO],
    subject: '【' + siteName(request) + '】' + (clip(data.kind, 24) || 'お問い合わせ') + '／' + (clip(data.org, 30) || clip(data.name, 30)),
    text: buildMailText(data, meta),
    reply_to: mail,
  };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('resend_failed status=' + res.status + ' ' + (await res.text().catch(() => '')).slice(0, 300));
    return json(request, { ok: true });
  } catch (e) {
    console.log('ad-inquiry resend error: ' + e.message);
    return json(request, { ok: false, error: 'send_failed' }, 502);
  }
}
