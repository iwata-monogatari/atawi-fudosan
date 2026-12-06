import { authorized, FIELDS, paging, readBody, reply, sameOrigin, validateRecord } from '../../_lib/appraisals.js';

export async function onRequest({request,env}) {
  if (!await authorized(request,env)) return reply({error:'管理者ログインが必要です。'},401);
  if (!env.APPRAISAL_DB) return reply({error:'DBが接続されていません。'},503);
  try {
    if (request.method==='GET') {
      const url=new URL(request.url), {page,limit,offset}=paging(url,100);
      const q=(url.searchParams.get('q')||'').slice(0,100);
      const escaped=q.replace(/[\\%_]/g,'\\$&');
      const where=q?"WHERE (address LIKE ? ESCAPE '\\' OR town LIKE ? ESCAPE '\\' OR customer_name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')":'';
      const values=q?Array(5).fill('%'+escaped+'%'):[];
      const [rows,count]=await env.APPRAISAL_DB.batch([
        env.APPRAISAL_DB.prepare(`SELECT * FROM appraisal_requests ${where} ORDER BY received_date DESC,created_at DESC,id DESC LIMIT ? OFFSET ?`).bind(...values,limit,offset),
        env.APPRAISAL_DB.prepare(`SELECT COUNT(*) AS total FROM appraisal_requests ${where}`).bind(...values),
      ]);
      return reply({items:rows.results,total:count.results[0].total,page,limit});
    }
    if (!['POST','PUT'].includes(request.method)) return reply({error:'対応していない操作です。'},405,{'Allow':'GET, POST, PUT'});
    if (!sameOrigin(request)) return reply({error:'このサイトの管理画面から操作してください。'},403);
    let input,row;
    try { input=await readBody(request);row=validateRecord(input); } catch(e) { return reply({error:e.message==='Unexpected end of JSON input'?'入力内容を確認してください。':e.message},400); }
    if (typeof input.id!=='string' || !/^[a-f0-9-]{36}$/.test(input.id)) return reply({error:'登録番号を確認してください。'},400);
    const now=new Date().toISOString();
    if(request.method==='POST') {
      // A client-generated UUID makes a retried save idempotent without exposing private data.
      const result=await env.APPRAISAL_DB.prepare(`INSERT INTO appraisal_requests (id,${FIELDS.join(',')},created_at,updated_at) VALUES (${Array(FIELDS.length+3).fill('?').join(',')}) ON CONFLICT(id) DO NOTHING`).bind(input.id,...FIELDS.map(k=>row[k]),now,now).run();
      const saved=await env.APPRAISAL_DB.prepare('SELECT * FROM appraisal_requests WHERE id = ?').bind(input.id).first();
      return reply({ok:true,item:saved},result.meta.changes?201:200);
    }
    if (!Number.isInteger(input.version) || input.version<1) return reply({error:'再読込みしてから編集してください。'},400);
    // Older open forms do not send town: preserve an already entered public town.
    const fields=FIELDS.filter(k=>k!=='town'||Object.hasOwn(input,'town'));
    const result=await env.APPRAISAL_DB.prepare(`UPDATE appraisal_requests SET ${fields.map(k=>k+' = ?').join(',')},updated_at = ?,version = version + 1 WHERE id = ? AND version = ?`).bind(...fields.map(k=>row[k]),now,input.id,input.version).run();
    if (!result.meta.changes) return reply({error:'別の画面で更新されました。一覧を再読込みしてから編集してください。'},409);
    return reply({ok:true,item:await env.APPRAISAL_DB.prepare('SELECT * FROM appraisal_requests WHERE id = ?').bind(input.id).first()});
  } catch { return reply({error:'DBの処理に失敗しました。入力を残したまま、時間をおいて再度保存してください。'},503); }
}
