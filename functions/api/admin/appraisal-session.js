import { authorized, COOKIE, digest, readBody, reply, sameOrigin, secretReady, sessionCookie, sessionValue } from '../../_lib/appraisals.js';

export async function onRequestGet({request,env}) {
  return reply({authenticated:await authorized(request,env),configured:!!env.APPRAISAL_DB&&secretReady(env)});
}
export async function onRequestPost({request,env}) {
  if (!sameOrigin(request)) return reply({error:'このサイトのログイン画面から操作してください。'},403);
  if (!env.APPRAISAL_DB || !secretReady(env)) return reply({error:'管理者ログインの初期設定が必要です。'},503);
  let input;
  try { input=await readBody(request); } catch { return reply({error:'入力内容を確認してください。'},400); }
  if (typeof input.password!=='string' || input.password.length>200) return reply({error:'ログインできません。'},401);
  const key=await digest('appraisal-login:'+ (request.headers.get('CF-Connecting-IP')||'unknown'));
  const now=Date.now();
  try {
    const attempt=await env.APPRAISAL_DB.prepare('INSERT INTO appraisal_login_attempts(key,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires_at <= ? THEN 1 ELSE attempts+1 END, expires_at=CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END RETURNING attempts').bind(key,now+15*60*1000,now,now).first();
    if (attempt.attempts>10) return reply({error:'試行回数が多いため、15分後にお試しください。'},429,{'Retry-After':'900'});
    const [provided,expected]=await Promise.all([digest(input.password),digest(env.APPRAISAL_ADMIN_PASSWORD)]);
    let difference=0;for(let i=0;i<expected.length;i++) difference|=provided.charCodeAt(i)^expected.charCodeAt(i);
    if(difference) return reply({error:'パスワードを確認してください。'},401);
    await env.APPRAISAL_DB.prepare('DELETE FROM appraisal_login_attempts WHERE key = ? OR expires_at < ?').bind(key,now).run();
    return reply({ok:true},200,{'Set-Cookie':sessionCookie(await sessionValue(env))});
  } catch { return reply({error:'ログインを処理できませんでした。'},503); }
}
export async function onRequestDelete({request}) {
  if (!sameOrigin(request)) return reply({error:'操作元を確認してください。'},403);
  return reply({ok:true},200,{'Set-Cookie':sessionCookie('',0)});
}
