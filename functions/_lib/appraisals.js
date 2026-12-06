import { addressValid } from '../../assets/property-address-core.mjs';

export const CITIES = ['磐田市','袋井市','森町','掛川市','菊川市','御前崎市','湖西市','浜松市'];
export const TYPES = ['戸建て','土地','マンション','一棟建物','農地','その他'];
export const STATUSES = ['受付','調査中','査定済み','対応完了','保留'];
export const FIELDS = ['received_date','municipality','town','property_type','address','customer_name','phone','email','notes','status','published'];
export const COOKIE = '__Host-appraisal_session';
const encoder = new TextEncoder();

export function reply(body, status=200, extra={}) {
  return new Response(JSON.stringify(body), {status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex',...extra}});
}
export function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin;
}
export async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new Error('入力形式を確認してください。');
  const text = await request.text();
  if (text.length > 16000) throw new Error('入力内容が長すぎます。');
  const value=JSON.parse(text);
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('入力内容を確認してください。');
  return value;
}
export async function digest(value) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function secretReady(env) { return typeof env.APPRAISAL_ADMIN_PASSWORD==='string' && env.APPRAISAL_ADMIN_PASSWORD.length>=20; }
async function signingKey(env) {
  return crypto.subtle.importKey('raw',encoder.encode(env.APPRAISAL_ADMIN_PASSWORD),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
export async function sessionValue(env, now=Date.now()) {
  const payload = `${now + 8*60*60*1000}.${crypto.randomUUID()}`;
  const signature = await crypto.subtle.sign('HMAC',await signingKey(env),encoder.encode(payload));
  return payload+'.'+[...new Uint8Array(signature)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function authorized(request, env, now=Date.now()) {
  if (!secretReady(env)) return false;
  const value=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
  if (!value) return false;
  const parts=value.split('.');
  if (parts.length!==3 || !/^\d{13}$/.test(parts[0]) || !/^[a-f0-9-]{36}$/.test(parts[1]) || !/^[a-f0-9]{64}$/.test(parts[2])) return false;
  if (Number(parts[0])<=now || Number(parts[0])>now+8*60*60*1000) return false;
  return crypto.subtle.verify('HMAC',await signingKey(env),Uint8Array.from(parts[2].match(/../g),h=>parseInt(h,16)),encoder.encode(parts[0]+'.'+parts[1]));
}
export function sessionCookie(value, age=28800) { return `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`; }
export function validateRecord(input) {
  const row={};
  const limits={received_date:10,municipality:10,town:100,property_type:10,address:300,customer_name:100,phone:40,email:254,notes:3000,status:10};
  for(const [key,max] of Object.entries(limits)) {
    if (input[key]!=null && typeof input[key]!=='string') throw new Error('入力形式を確認してください。');
    row[key]=(input[key]||'').trim();
    if (row[key].length>max) throw new Error('入力内容が長すぎます。');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.received_date) || !Number.isFinite(Date.parse(row.received_date)) || new Date(row.received_date).toISOString().slice(0,10)!==row.received_date) throw new Error('受付日を確認してください。');
  if (!CITIES.includes(row.municipality) || !TYPES.includes(row.property_type) || !STATUSES.includes(row.status)) throw new Error('市町名・物件種別・対応状況を選んでください。');
  const address=row.address.replace(/[\s　]/g,'').replace(/^〒?\d{3}-?\d{4}/,'').replace(/^静岡県/,'');
  if (!address.startsWith(row.municipality) || !addressValid(row.address)) throw new Error('所在地は選択した市町名から番地・地番まで入力してください。');
  if (!row.phone && !row.email) throw new Error('電話番号かメールアドレスを入力してください。');
  if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) throw new Error('メールアドレスを確認してください。');
  if (row.phone && !/^[0-9０-９+＋()（）\sー−-]{7,40}$/.test(row.phone)) throw new Error('電話番号を確認してください。');
  if (typeof input.published!=='boolean') throw new Error('公開設定を確認してください。');
  row.published=input.published?1:0;
  return row;
}
export function paging(url, max=50) {
  const page=Math.max(1,Math.min(100000,Number.parseInt(url.searchParams.get('page'),10)||1));
  const limit=Math.max(1,Math.min(max,Number.parseInt(url.searchParams.get('limit'),10)||20));
  return {page,limit,offset:(page-1)*limit};
}
