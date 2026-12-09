const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sites=[['hamakita','HKT','ATAWI浜北高'],['hamanishi','HNS','ATAWI浜西高'],['hamanan','HNN','ATAWI浜南高'],['hamasho','HSH','ATAWI浜商高'],['hamako','HKO','ATAWI浜工高'],['hamana','HMN','ATAWIハマナ高'],['ichiritsu','ICH','ATAWI市立高']];
for(const [slug,prefix,site] of sites){
 test(site+' submission: origin, validation, subject, turnstile, outage',async()=>{
  const source=fs.readFileSync(path.resolve(__dirname,`../functions/api/${slug}-submission.js`),'utf8');
  const {onRequest}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const origin=`https://${slug}.atawi.link`;
  const make=(data,o=origin,method='POST')=>new Request(`https://fudosan.atawi.link/api/${slug}-submission`,{method,headers:{Origin:o,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(data)}:{})});
  const id='6cd67f47-3c37-4582-9bf5-c3bc479f7122';
  const base={id,kind:'removal',management:prefix+'-0001',requester:'',url:'',email:'',note:'テスト',website:'',token:'t'};
  assert.equal((await onRequest({request:make(base,'https://iwakita.atawi.link'),env:{}})).status,403);
  assert.equal((await onRequest({request:make(null,origin,'OPTIONS'),env:{}})).status,204);
  assert.equal((await onRequest({request:make({...base,management:'IK-0001'}),env:{}})).status,400);
  assert.equal((await onRequest({request:make({...base,kind:'source',management:''}),env:{}})).status,400);
  assert.equal((await onRequest({request:make(base),env:{}})).status,503);
  const old=global.fetch;let last;
  try{
   global.fetch=async(url,o)=>{if(url.includes('turnstile'))return Response.json({success:false});last=JSON.parse(o.body);return Response.json({id:'x'});};
   assert.equal((await onRequest({request:make(base),env:{RESEND_API_KEY:'k',TURNSTILE_SECRET_ALUMNI:'s'}})).status,403);
   global.fetch=async(url,o)=>{if(url.includes('turnstile'))return Response.json({success:true});last=JSON.parse(o.body);return Response.json({id:'x'});};
   const labels={removal:'掲載停止',correction:'訂正・開示等',source:'出典URLの変更',new:'掲載候補の情報提供'};
   for(const kind of Object.keys(labels)){
    const r=await onRequest({request:make({...base,kind,url:kind==='removal'?'':'https://example.com/'}),env:{RESEND_API_KEY:'k',TURNSTILE_SECRET_ALUMNI:'s'}});
    assert.equal(r.status,200);assert.equal((await r.json()).reference,prefix+'-R-6CD67F47');
    assert.equal(last.subject,`【${site}】${labels[kind]} ${prefix}-0001`);
    assert.deepEqual(last.to,['fudosan@fujigaoka-service.co.jp']);assert.ok(last.text.includes('テスト'));
   }
   global.fetch=async()=>Response.json({},{status:503});
   assert.equal((await onRequest({request:make(base),env:{RESEND_API_KEY:'k'}})).status,502);
  }finally{global.fetch=old;}
 });
}
