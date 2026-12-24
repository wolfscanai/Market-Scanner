import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHandler,ScanQuota} from './worker.mjs';
const origin='https://wolfscanai.github.io';
const token='test-only-scanner-token-not-for-production';
const img='data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(50).fill(12),255,217]).toString('base64');
const request=(path='/analyze',opts={})=>new Request('https://worker.test'+path,{
 method:path==='/health'?'GET':'POST',
 headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},
 ...(path==='/health'?{}:{body:JSON.stringify({image:img})}),...opts});
const item={title:'Example item',brand:'Unknown',model:'Unknown',category:'Tools',era:'Unknown',condition:'Used',confidence:'low',evidence:'Visible handle',next_check:'Inspect markings',search_query:'tool'};
function setup(){
 let count=0,fetchCount=0,apiBody;
 const db=new DatabaseSync(':memory:');
 const sql={exec:(statement,...args)=>{let st=db.prepare(statement);return statement.startsWith('SELECT')?{toArray:()=>st.all(...args)}:{...st.run(...args),toArray:()=>[]}}};
 const quota=new ScanQuota({storage:{sql}});
 const env={AI_ENABLED:'true',SCANNER_TOKEN:token,OPENAI_API_KEY:'fake-test-key',DAILY_LIMIT:'1',QUOTA:{idFromName:()=>1,get:()=>({fetch:(url,opts)=>{count++;return quota.fetch(new Request(url,opts))}})}};
 const handle=createHandler(async(url,opts)=>{fetchCount++;apiBody=JSON.parse(opts.body);assert.equal(url,'https://api.openai.com/v1/responses');return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(item)}]}]})});
 return {env,handle,calls:()=>[count,fetchCount],payload:()=>apiBody};
}
test('health authenticated, disabled separately',async()=>{
 const {env,handle,calls}=setup();env.AI_ENABLED='false';const r=await handle(request('/health'),env);assert.equal(r.status,200);assert.equal((await r.json()).ready,false);assert.deepEqual(calls(),[0,0]);assert.equal((await handle(request(),env)).status,503)
});
test('deny origins and unauthenticated callers',async()=>{
 const {env,handle,calls}=setup();assert.equal((await handle(request('/analyze',{headers:{Origin:'https://bad.example'}}),env)).status,403);assert.equal((await handle(request('/analyze',{headers:{Origin:origin}}),env)).status,401);assert.deepEqual(calls(),[0,0])
});
test('CORS preflight',async()=>{const {env,handle}=setup();const r=await handle(new Request('https://worker.test/analyze',{method:'OPTIONS',headers:{Origin:origin}}),env);assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin)});
test('malformed frame rejected before quota',async()=>{const {env,handle,calls}=setup();assert.equal((await handle(request('/analyze',{body:JSON.stringify({image:'https://example.com/x.jpg'})}),env)).status,400);assert.deepEqual(calls(),[0,0])});
test('oversized body rejected',async()=>{const {env,handle,calls}=setup();assert.equal((await handle(request('/analyze',{body:JSON.stringify({image:'x'.repeat(1400001)})}),env)).status,400);assert.deepEqual(calls(),[0,0])});
test('AI receives image and structured output; persistent quota blocks a second call',async()=>{
 const {env,handle,calls,payload}=setup();let r=await handle(request(),env);
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.item.title,item.title);assert.equal(data.remaining,0);
 assert.equal(payload().store,false);assert.equal(payload().input[0].content[0].image_url,img);assert.equal(payload().text.format.strict,true);assert.ok(!JSON.stringify(data).includes('fake-test-key'));
 r=await handle(request(),env);assert.equal(r.status,429);assert.deepEqual(calls(),[2,1]);
});
test('global 15-second rate limit works',async()=>{const {env,handle,calls}=setup();env.DAILY_LIMIT='5';assert.equal((await handle(request(),env)).status,200);const r=await handle(request(),env);assert.equal(r.status,429);assert.match((await r.json()).error,/15 seconds/);assert.deepEqual(calls(),[2,1])});
test('missing quota fails closed',async()=>{const {env,handle,calls}=setup();delete env.QUOTA;assert.equal((await handle(request(),env)).status,503);assert.deepEqual(calls(),[0,0])});
test('provider errors do not expose provider details',async()=>{const {env}=setup();const h=createHandler(async()=>new Response('SECRET ERROR',{status:401}));const r=await h(request(),env);assert.equal(r.status,502);assert.ok(!(await r.text()).includes('SECRET ERROR'))});
