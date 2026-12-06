const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
const {webcrypto}=require('node:crypto');
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const base='https://fudosan.atawi.link';
function database(){
  const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(path.join(__dirname,'../migrations/0001_appraisals.sql'),'utf8'));
  db.exec(fs.readFileSync(path.join(__dirname,'../migrations/0002_appraisal_town.sql'),'utf8'));
  const wrap=(sql,args=[])=>({bind:(...args)=>wrap(sql,args),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}}),first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)})});
  return {prepare:sql=>wrap(sql),batch:async statements=>Promise.all(statements.map(s=>s.all())),close:()=>db.close()};
}
async function setup(){
  const core=await import('../functions/_lib/appraisals.js');
  const env={APPRAISAL_DB:database(),APPRAISAL_ADMIN_PASSWORD:'test-only-strong-password-20261207'};
  const cookie=core.COOKIE+'='+await core.sessionValue(env);
  const admin=await import('../functions/api/admin/appraisals.js');
  const request=(method,body,extra={})=>new Request(base+'/api/admin/appraisals',{method,headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json',...extra},...(body?{body:JSON.stringify(body)}:{})});
  return {core,env,cookie,admin,request};
}
const record=(date='2026-12-07',extra={})=>({id:crypto.randomUUID(),received_date:date,municipality:'磐田市',property_type:'戸建て',address:'磐田市見付123番地4',customer_name:'LOCAL TEST PRIVATE',phone:'0538-00-0000',email:'',notes:'PRIVATE NOTES',status:'受付',published:true,...extra});

test('town migration preserves existing records and does not infer a public town from a private address',()=>{
  const db=new DatabaseSync(':memory:');try{
    db.exec(fs.readFileSync(path.join(__dirname,'../migrations/0001_appraisals.sql'),'utf8'));
    db.exec("INSERT INTO appraisal_requests(id,received_date,municipality,property_type,address,created_at,updated_at) VALUES ('existing','2026-12-07','袋井市','土地','袋井市高尾123番地4','before','before')");
    db.exec(fs.readFileSync(path.join(__dirname,'../migrations/0002_appraisal_town.sql'),'utf8'));
    const item=db.prepare('SELECT * FROM appraisal_requests').get();
    assert.equal(item.town,'');assert.equal(item.address,'袋井市高尾123番地4');assert.equal(item.property_type,'土地');assert.equal(item.version,1);
  }finally{db.close();}
});

test('town persists, is editable and public; property type and full address remain private; older forms preserve town',async()=>{
  const {env,admin,request}=await setup();try{
    const input=record('2026-12-07',{municipality:'袋井市',town:'高尾',address:'袋井市高尾123番地4',property_type:'土地'});
    assert.equal((await admin.onRequest({env,request:request('POST',input)})).status,201);
    const api=await import('../functions/api/appraisals.js');
    const publicItems=async()=>(await (await api.onRequestGet({env,request:new Request(base+'/api/appraisals')})).json()).items;
    assert.deepEqual((await publicItems())[0],{received_date:'2026-12-07',municipality:'袋井市',town:'高尾'});
    const saved=await (await admin.onRequest({env,request:request('GET')})).json();
    assert.equal(saved.items[0].town,'高尾');assert.equal(saved.items[0].property_type,'土地');assert.equal(saved.items[0].address,'袋井市高尾123番地4');
    const oldForm={...input,version:1};delete oldForm.town;
    assert.equal((await admin.onRequest({env,request:request('PUT',oldForm)})).status,200);assert.equal((await publicItems())[0].town,'高尾');
    assert.equal((await admin.onRequest({env,request:request('PUT',{...input,version:2,town:'高尾町',address:'袋井市高尾町123番地4'})})).status,200);
    assert.equal((await publicItems())[0].town,'高尾町');
    assert.equal((await admin.onRequest({env,request:request('PUT',{...input,version:3,town:''})})).status,200);assert.equal((await publicItems())[0].town,'');
  }finally{env.APPRAISAL_DB.close();}
});

test('public list selects only approved fields, newest request date first; newest 5, pagination and city filters',async()=>{
  const {env,admin,request}=await setup();
  try{
    for(const day of [3,7,1,6,2,5,4])assert.equal((await admin.onRequest({env,request:request('POST',record(`2026-12-0${day}`))})).status,201);
    await admin.onRequest({env,request:request('POST',record('2026-12-08',{published:false}))});
    const api=await import('../functions/api/appraisals.js');
    const get=query=>api.onRequestGet({env,request:new Request(base+'/api/appraisals?'+query)});
    const data=await (await get('limit=5')).json();assert.equal(data.total,7);assert.deepEqual(data.items.map(r=>r.received_date),['2026-12-07','2026-12-06','2026-12-05','2026-12-04','2026-12-03']);
    assert.deepEqual(Object.keys(data.items[0]).sort(),['municipality','received_date','town']);
    assert.ok(!JSON.stringify(data).includes('PRIVATE'));
    assert.equal((await (await get('limit=5&page=2')).json()).items.length,2);
    assert.equal((await (await get('city=袋井市')).json()).total,0);
    assert.equal((await get('city=unknown')).status,400);
  }finally{env.APPRAISAL_DB.close();}
});
test('registration persists private details; repeated save is idempotent, edit is versioned, unpublish removes from public list',async()=>{
  const {env,admin,request}=await setup();try{
    const item=record();const save=()=>admin.onRequest({env,request:request('POST',item)});
    assert.equal((await save()).status,201);assert.equal((await save()).status,200);
    const listed=await (await admin.onRequest({env,request:request('GET')})).json();assert.equal(listed.total,1);assert.equal(listed.items[0].notes,'PRIVATE NOTES');
    const update={...item,version:1,published:false,notes:'updated'};
    assert.equal((await admin.onRequest({env,request:request('PUT',update)})).status,200);
    assert.equal((await admin.onRequest({env,request:request('PUT',update)})).status,409);
    const api=await import('../functions/api/appraisals.js');assert.equal((await (await api.onRequestGet({env,request:new Request(base+'/api/appraisals')})).json()).total,0);
    const read=await (await admin.onRequest({env,request:request('GET')})).json();assert.equal(read.items[0].version,2);assert.equal(read.items[0].notes,'updated');
  }finally{env.APPRAISAL_DB.close();}
});
test('private API rejects missing/tampered/expired cookies and foreign origins; validation blocks incomplete addresses',async()=>{
  const {env,admin,request,core}=await setup();try{
    for(const cookie of ['',core.COOKIE+'=forged',core.COOKIE+'='+await core.sessionValue(env,Date.now()-9*3600000)])assert.equal((await admin.onRequest({env,request:request('GET',null,{Cookie:cookie})})).status,401);
    assert.equal((await admin.onRequest({env,request:request('POST',record(),{Origin:'https://evil.test'})})).status,403);
    for(const patch of [{address:'磐田市見付'},{municipality:'森町'},{phone:'',email:''},{received_date:'2026-02-30'},{published:'true'},{property_type:'<script>'},{town:123},{town:'町'.repeat(101)}])assert.equal((await admin.onRequest({env,request:request('POST',record(undefined,patch))})).status,400);
    assert.equal((await admin.onRequest({env,request:request('DELETE')})).status,405);
    assert.equal((await (await admin.onRequest({env,request:request('GET')})).json()).total,0);
  }finally{env.APPRAISAL_DB.close();}
});
test('login is rate limited; correct login sets HttpOnly cookie, logout expires it; unconfigured admin fails closed',async()=>{
  const {env,core}=await setup();const api=await import('../functions/api/admin/appraisal-session.js');
  const req=password=>new Request(base+'/api/admin/appraisal-session',{method:'POST',headers:{Origin:base,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({password})});
  try{
    assert.equal((await api.onRequestPost({env:{},request:req('bad')})).status,503);
    const result=await api.onRequestPost({env,request:req(env.APPRAISAL_ADMIN_PASSWORD)});assert.equal(result.status,200);assert.match(result.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Strict/);
    for(let i=0;i<10;i++)assert.equal((await api.onRequestPost({env,request:req('wrong')})).status,401);
    assert.equal((await api.onRequestPost({env,request:req(env.APPRAISAL_ADMIN_PASSWORD)})).status,429);
    const logout=await api.onRequestDelete({request:new Request(base+'/api/admin/appraisal-session',{method:'DELETE',headers:{Origin:base}})});assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
    const cookie=core.COOKIE+'='+await core.sessionValue(env);assert.equal(await core.authorized(new Request(base,{headers:{Cookie:cookie+'x'}}),env),false);
  }finally{env.APPRAISAL_DB.close();}
});
