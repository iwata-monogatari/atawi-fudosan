import { CITIES, paging, reply } from '../_lib/appraisals.js';

export async function onRequestGet({request,env}) {
  if (!env.APPRAISAL_DB) return reply({error:'一覧を準備しています。'},503);
  const url=new URL(request.url), {page,limit,offset}=paging(url);
  const city=url.searchParams.get('city')||'';
  if (city && !CITIES.includes(city)) return reply({error:'市町名を確認してください。'},400);
  const clause='published = 1'+(city?' AND municipality = ?':'');
  const args=city?[city]:[];
  try {
    const [rows,count]=await env.APPRAISAL_DB.batch([
      env.APPRAISAL_DB.prepare(`SELECT received_date,municipality,property_type FROM appraisal_requests WHERE ${clause} ORDER BY received_date DESC,created_at DESC,id DESC LIMIT ? OFFSET ?`).bind(...args,limit,offset),
      env.APPRAISAL_DB.prepare(`SELECT COUNT(*) AS total FROM appraisal_requests WHERE ${clause}`).bind(...args),
    ]);
    return reply({items:rows.results.map(({received_date,municipality,property_type})=>({received_date,municipality,property_type})),total:count.results[0].total,page,limit});
  } catch { return reply({error:'一覧を取得できませんでした。時間をおいてお試しください。'},503); }
}
