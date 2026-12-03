window.__PROVIDER_CONFIG={"id":"google-ai-studio-rotator","name":"Google AI Studio Rotator","short":"Google AI","color":"#4285f4","endpoint":"google","auth":"google","models":[{"id":"gemini-3-8-flash","name":"Gemini 3.8 Flash","category":"Text","api":"Generate Content","chatSupported":true},{"id":"gemini-3-5-flash-lite","name":"Gemini 3.5 Flash Lite","category":"Text","api":"Generate Content","chatSupported":true},{"id":"gemini-2-5-flash-lite","name":"Gemini 2.5 Flash Lite","category":"Text","api":"Generate Content","chatSupported":true},{"id":"gemini-embedding-001","name":"Gemini Embedding 1","category":"Embeddings","api":"Embeddings","chatSupported":false}],"apiIds":{"gemini-3-8-flash":"gemini-3.8-flash","gemini-3-5-flash-lite":"gemini-3.5-flash-lite","gemini-2-5-flash-lite":"gemini-2.5-flash-lite","gemini-embedding-001":"gemini-embedding-001"}};
(() => {
"use strict";
const C = window.__PROVIDER_CONFIG;
const ID=C.id, STATE_KEY=`three_cat_${ID}_state_v1`;
const keyPool=[], models=C.models||[];
let nextIndex=0,nextId=1,usage=[],host=null,inFlight=false;
const $=(id)=>document.getElementById(id);
const refs={keyForm:$("keyForm"),keyLabel:$("keyLabel"),keyInput:$("keyInput"),csvInput:$("csvInput"),remember:$("rememberKeys"),storage:$("storageStatus"),list:$("keyList"),empty:$("keyEmpty"),status:$("statusLine"),rotate:$("rotateBtn"),reset:$("resetBtn"),clear:$("clearBtn"),search:$("modelSearch"),filter:$("categoryFilter"),sort:$("modelSort"),modelList:$("modelList"),modelSelect:$("modelSelect"),promptForm:$("promptForm"),promptInput:$("promptInput"),response:$("responseOutput"),test:$("testBtn"),chart:$("usageChart"),usageStatus:$("usageStatus")};
function validKey(v){return typeof v==="string"&&v.trim().length>=8&&v.trim().length<=256&&!/[^\u0020-\u007E]/.test(v.trim())}
function setStatus(el,msg,error=false){if(!el)return;el.textContent=msg||"";el.classList.toggle("error",!!error)}
function parseCsv(text){
const rows=[];let row=[],field="",quoted=false;
for(let i=0;i<text.length;i++){
const c=text[i];
if(c==='"'){
if(quoted&&text[i+1]==='"'){field+='"';i++}
else quoted=!quoted;
}else if(c===','&&!quoted){row.push(field);field=''}
else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field=''}
else field+=c;
}
row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
function addKey(key,label=""){
key=(key||"").trim();if(!validKey(key))return "invalid";if(keyPool.some(e=>e.key===key))return "duplicate";
keyPool.push({id:nextId++,label:(label||`Key ${nextId-1}`).trim().slice(0,40)||`Key ${nextId-1}`,key,requests:0,successes:0,errors:0,cooldownUntil:0,freeTierProjectDeniedUntil:0,lastError:""});return "added"}
function save(){try{localStorage.setItem(STATE_KEY,JSON.stringify({version:1,remember:refs.remember.checked,keys:refs.remember.checked?keyPool.map(e=>({...e,key:e.key})):[],nextIndex,usage,preferences:{model:refs.modelSelect?.value||"",temperature:$("temperature").value,maxTokens:$("tokens").value,account:$("accountId")?.value||""}}));setStatus(refs.storage,refs.remember.checked?`${keyPool.length} key${keyPool.length===1?"":"s"} saved on this device.`:"Keys are session-only; settings are saved.");return true}catch(e){setStatus(refs.storage,"Could not save local plugin state.",true);return false}}
function load(){try{const raw=localStorage.getItem(STATE_KEY);if(!raw)return;const s=JSON.parse(raw);if(!s||s.version!==1)throw new Error("Unsupported saved state");refs.remember.checked=s.remember!==false;if(s.remember!==false&&Array.isArray(s.keys)){for(const e of s.keys){if(e&&validKey(e.key)&&!keyPool.some(v=>v.key===e.key))keyPool.push({id:Number.isInteger(e.id)?e.id:nextId++,label:typeof e.label==="string"?e.label:`Key ${nextId}`,key:e.key.trim(),requests:Number(e.requests)||0,successes:Number(e.successes)||0,errors:Number(e.errors)||0,cooldownUntil:Number(e.cooldownUntil)||0,freeTierProjectDeniedUntil:Number(e.freeTierProjectDeniedUntil)||0,lastError:""})}nextIndex=Number.isInteger(s.nextIndex)?Math.abs(s.nextIndex)%Math.max(1,keyPool.length):0}usage=Array.isArray(s.usage)?s.usage.slice(-30):[];if(s.preferences){if($("temperature"))$("temperature").value=s.preferences.temperature||"";if($("tokens"))$("tokens").value=s.preferences.maxTokens||"";if($("accountId"))$("accountId").value=s.preferences.account||""}}catch(e){setStatus(refs.storage,"Saved state could not be restored.",true)}}
function acquire(){if(!keyPool.length)throw new Error("Add at least one API key.");const now=Date.now();for(let n=0;n<keyPool.length;n++){const i=(nextIndex+n)%keyPool.length,e=keyPool[i];if(!e.cooldownUntil||e.cooldownUntil<=now){nextIndex=(i+1)%keyPool.length;return e}}const soonest=Math.min(...keyPool.map(e=>e.cooldownUntil||Infinity));throw new Error(`All keys are cooling down. Try again in ${Math.max(1,Math.ceil((soonest-now)/1000))} seconds.`)}
function renderKeys(){refs.empty.hidden=keyPool.length>0;refs.list.replaceChildren();for(let i=0;i<keyPool.length;i++){const e=keyPool[i],li=document.createElement("li");li.className="key-row"+(e.cooldownUntil>Date.now()?" cooldown":"");const info=document.createElement("div");info.className="key-info";const title=document.createElement("strong");title.textContent=e.label;const meta=document.createElement("span");meta.textContent=`${e.key.slice(0,4)}••••${e.key.slice(-4)} · ${e.requests} calls · ${e.successes} ok · ${e.errors} errors${e.cooldownUntil>Date.now()?` · cooldown ${Math.ceil((e.cooldownUntil-Date.now())/1000)}s`:""}`;info.append(title,meta);const actions=document.createElement("div");actions.className="key-actions";const rm=document.createElement("button");rm.textContent="Remove";rm.className="danger";rm.onclick=()=>{keyPool.splice(i,1);nextIndex=keyPool.length?nextIndex%keyPool.length:0;renderKeys();save();setStatus(refs.status,`Removed ${e.label}.`)};actions.append(rm);li.append(info,actions);refs.list.append(li)}$("keyCount").textContent=keyPool.length;$("requestCount").textContent=usage.reduce((n,u)=>n+(u.requests||0),0);$("errorCount").textContent=usage.reduce((n,u)=>n+(u.errors||0),0);renderChart()}
function renderModels(){const search=(refs.search.value||"").toLowerCase(),cat=refs.filter.value,sort=refs.sort.value;const filtered=models.filter(m=>(!cat||m.category===cat)&&(!search||`${m.name} ${m.category} ${m.id}`.toLowerCase().includes(search))).slice().sort((a,b)=>sort==="category"?a.category.localeCompare(b.category):sort==="availability"?Number(a.chatSupported)-Number(b.chatSupported):a.name.localeCompare(b.name));refs.modelList.replaceChildren();if(!filtered.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="No models match these filters.";refs.modelList.append(empty)}for(const m of filtered){const row=document.createElement("div");row.className="model-row";const badge=document.createElement("div");badge.className="model-badge";badge.style.background=C.color;badge.textContent=C.short.slice(0,3).toUpperCase();const copy=document.createElement("div");copy.className="model-copy";const title=document.createElement("strong");title.textContent=m.name;const meta=document.createElement("span");meta.textContent=`${C.short} · ${m.category} · ${m.api} · ${m.chatSupported?"Chat":"Specialized"}`;copy.append(title,meta);row.append(badge,copy);refs.modelList.append(row)}refs.modelSelect.innerHTML="";for(const m of models.filter(m=>m.chatSupported)){const o=document.createElement("option");o.value=m.id;o.textContent=`${C.short} · ${m.name}`;refs.modelSelect.append(o)}}
function recordUsage(success){usage.push({at:Date.now(),requests:1,success:success?1:0,errors:success?0:1});usage=usage.slice(-30);save();renderKeys()}
function renderChart(){const w=700,h=90,svg=refs.chart;svg.replaceChildren();const ns="http://www.w3.org/2000/svg";const base=document.createElementNS(ns,"line");base.setAttribute("x1","0");base.setAttribute("x2","700");base.setAttribute("y1","75");base.setAttribute("y2","75");base.setAttribute("stroke","#d8c8b9");svg.append(base);if(!usage.length){const t=document.createElementNS(ns,"text");t.setAttribute("x","350");t.setAttribute("y","50");t.setAttribute("text-anchor","middle");t.setAttribute("fill","#625248");t.textContent="No usage recorded yet";svg.append(t);return}const max=Math.max(1,...usage.map(u=>Math.max(u.requests||0,u.errors||0)));usage.forEach((u,i)=>{const x=8+i*(684/Math.max(1,usage.length-1));const sh=u.success?35:8,eh=u.errors?28:0;const b=document.createElementNS(ns,"rect");b.setAttribute("x",String(x));b.setAttribute("y",String(75-(sh/max)*60));b.setAttribute("width","8");b.setAttribute("height",String((sh/max)*60));b.setAttribute("rx","3");b.setAttribute("fill",u.errors?"#c66b45":"#a6531c");svg.append(b);}) ;refs.usageStatus.textContent=`${usage.reduce((n,u)=>n+(u.requests||0),0)} recent requests · ${usage.reduce((n,u)=>n+(u.errors||0),0)} errors`}
function isFreeTierProjectAccessError(error){
const message=String(error&&error.message||error||"");
return /free[\s-]*tier.{0,160}(?:not available|unavailable).{0,160}project/i.test(message)}
function freeTierProjectAccessFailure(attempted,total,cooldownMs=0){
const coverage=attempted>=total?`Tried all ${total} configured key(s).`:`Tried ${attempted} available key(s); other keys may still be cooling down.`;
const cooldown=cooldownMs>0?` All saved keys are cooling down for up to ${Math.ceil(cooldownMs/1000)} seconds.`:"";
return new Error(`Google reports that the Gemini API free tier is not available for this project. ${coverage}${cooldown} Project Mode saved the workflow; billing was not enabled and no other provider was used. Verify free-tier eligibility for the Google AI Studio project(s) attached to your API key(s), then resume.`)}
async function requestWithSelectedKey(prompt,model,options={}){
const key=acquire();
key.requests++;
try{
let text="";
if(C.endpoint==="google"&&C.id==="gemini-enhanced-rotator"&&host&&typeof host.generateContent==="function"){
const params={apiKey:key.key,model:(C.apiIds&&C.apiIds[model])||model,prompt};
const temp=parseFloat($("temperature").value);
if(Number.isFinite(temp))params.temperature=temp;
const tok=parseInt($("tokens").value,10);
if(Number.isFinite(tok))params.maxOutputTokens=tok;
const result=await host.generateContent(params);
text=result&&typeof result.text==="string"?result.text:"";
}else{
let response;
const headers={"Content-Type":"application/json"};
if(C.endpoint==="google"){
headers["x-goog-api-key"]=key.key;
const body={contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{}};
if(options.projectModeStructuredJson===true)body.generationConfig.responseMimeType="application/json";
const temp=parseFloat($("temperature").value);
if(Number.isFinite(temp))body.generationConfig.temperature=temp;
const tok=parseInt($("tokens").value,10);
if(Number.isFinite(tok))body.generationConfig.maxOutputTokens=tok;
response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:"POST",headers,body:JSON.stringify(body),cache:"no-store"});
}else if(C.endpoint==="cloudflare"){
const account=$("accountId")?.value.trim();
if(!account)throw new Error("Enter your Cloudflare Account ID.");
headers.Authorization=`Bearer ${key.key}`;
response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${encodeURIComponent(model)}`,{method:"POST",headers,body:JSON.stringify({messages:[{role:"user",content:prompt}]})});
}else if(C.auth==="xi-api-key"){
throw new Error("ElevenLabs uses speech synthesis and cannot answer text prompts.");
}else if(C.auth==="token"){
headers.Authorization=`Token ${key.key}`;
throw new Error("Deepgram is an audio transcription provider; text chat is not supported.");
}else if(["Embeddings / RAG","Embeddings"].includes(models.find(m=>m.id===model)?.category)){
throw new Error(`${C.short} embedding/search models do not support text chat.`);
}else{
headers.Authorization=`Bearer ${key.key}`;
if(C.short==="OpenRouter"){
headers["HTTP-Referer"]=location.origin;
headers["X-Title"]="Three-Cat Chat";
}
const body={model:(C.apiIds&&C.apiIds[model])||model,messages:[{role:"user",content:prompt}],stream:false};
const temp=parseFloat($("temperature").value);
if(Number.isFinite(temp))body.temperature=temp;
const tok=parseInt($("tokens").value,10);
if(Number.isFinite(tok))body.max_tokens=tok;
response=await fetch(C.endpoint,{method:"POST",headers,body:JSON.stringify(body),cache:"no-store"});
}
if(!response||!response.ok){
const status=response?.status||0;
const body=await response?.text?.().catch(()=>"");
if(status===429||status===403)key.cooldownUntil=Date.now()+60000;
throw new Error(`Provider request failed (${status||"unsupported"}): ${body.slice(0,180)||"check key and provider access"}`);
}
const data=await response.json().catch(()=>null);
text=data?.choices?.[0]?.message?.content||data?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||data?.result?.response||data?.response||"";
}
if(!text.trim())throw new Error("The provider returned no text content.");
key.successes++;
key.lastError="";
key.freeTierProjectDeniedUntil=0;
recordUsage(true);
renderKeys();
return text;
}catch(e){
key.errors++;
key.lastError=String(e.message||e).slice(0,120);
if(isFreeTierProjectAccessError(e)){
key.cooldownUntil=Math.max(key.cooldownUntil,Date.now()+60000);
key.freeTierProjectDeniedUntil=key.cooldownUntil;
}
recordUsage(false);
renderKeys();
throw e;
}
}
async function directRequest(prompt,model,options={}){
const apiModel=C.endpoint==="google"?(C.apiIds&&C.apiIds[model])||model:model;
if(C.id!=="google-ai-studio-rotator"||options.autoFailoverFreeTierProjectAccess!==true||!keyPool.length)return requestWithSelectedKey(prompt,apiModel,options);
const total=keyPool.length,now=Date.now();
if(keyPool.every(key=>key.cooldownUntil>now&&key.freeTierProjectDeniedUntil>=key.cooldownUntil)){
const cooldownMs=Math.max(...keyPool.map(key=>key.cooldownUntil-now));
throw freeTierProjectAccessFailure(0,total,cooldownMs)}
let attempted=0,sawFreeTierDenial=false;
while(attempted<total){
try{return await requestWithSelectedKey(prompt,apiModel,options)}
catch(error){
const message=String(error&&error.message||error||"");
const denied=isFreeTierProjectAccessError(error);
const statusMatch=message.match(/\((\d{3})\)/);
const status=statusMatch?Number(statusMatch[1]):0;
if(denied)sawFreeTierDenial=true;
if(!sawFreeTierDenial||(!denied&&![401,403,429].includes(status))){
if(sawFreeTierDenial&&/all keys are cooling down/i.test(message)){
const cooldownMs=Math.max(0,...keyPool.map(key=>key.cooldownUntil-Date.now()));
throw freeTierProjectAccessFailure(attempted,total,cooldownMs)}
throw error}
attempted++;
if(attempted>=total)throw freeTierProjectAccessFailure(attempted,total)}
}
throw freeTierProjectAccessFailure(attempted,total)}
refs.keyForm.addEventListener("submit",e=>{e.preventDefault();const lines=refs.keyInput.value.split(/[\r\n]+/).map(v=>v.trim()).filter(Boolean);let added=0,duplicates=0,invalid=0;for(const line of lines){const r=addKey(line,$("keyLabel").value);r==="added"?added++:r==="duplicate"?duplicates++:invalid++}if(added){refs.keyInput.value="";$("keyLabel").value=""}renderKeys();save();setStatus(refs.status,`Added ${added}; skipped ${duplicates} duplicate(s) and ${invalid} invalid key(s).`,invalid>0)});
refs.csvInput.addEventListener("change",async()=>{const files=Array.from(refs.csvInput.files||[]);let added=0,duplicates=0,invalid=0,errors=[];for(const file of files){if(!/\.csv$/i.test(file.name)){errors.push(`${file.name}: not CSV`);continue}try{const contents=typeof file.text==="function"?await file.text():await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||""));r.onerror=()=>reject(r.error||new Error("could not read"));r.readAsText(file)});const rows=parseCsv(contents);if(!rows.length){errors.push(`${file.name}: empty`);continue}const h=rows[0].map(v=>v.trim().toLowerCase());const ki=h.findIndex(v=>["key","apikey","api_key","googleapikey","googleaistudioapikey"].includes(v));const li=h.findIndex(v=>["label","name","project"].includes(v));const hasHeader=ki>=0;const data=hasHeader?rows.slice(1):rows;for(const row of data){const r=addKey(row[hasHeader?ki:0]||"",hasHeader&&li>=0?row[li]||"":"");r==="added"?added++:r==="duplicate"?duplicates++:invalid++}}catch(e){errors.push(`${file.name}: ${e.message||"could not read"}`)}}refs.csvInput.value="";renderKeys();save();setStatus(refs.status,`Imported ${added}; skipped ${duplicates} duplicate(s), ${invalid} invalid row(s).${errors.length?" "+errors.slice(0,2).join(" ")+"":""}`,invalid>0||errors.length>0)});
refs.rotate.onclick=()=>{if(!keyPool.length)return;nextIndex=(nextIndex+keyPool.length)%keyPool.length;renderKeys();save();setStatus(refs.status,"Rotation advanced.")};refs.reset.onclick=()=>{nextIndex=0;renderKeys();save();setStatus(refs.status,"Rotation reset.")};refs.clear.onclick=()=>{keyPool.length=0;nextIndex=0;usage=[];renderKeys();save();setStatus(refs.status,"All keys and usage history cleared.")};
refs.search.addEventListener("input",renderModels);refs.filter.addEventListener("change",renderModels);refs.sort.addEventListener("change",renderModels);
refs.promptForm.onsubmit=async(e)=>{e.preventDefault();if(inFlight)return;const prompt=refs.promptInput.value.trim(),model=refs.modelSelect.value;if(!prompt)return setStatus(refs.status,"Enter a prompt.",true);inFlight=true;refs.status.textContent="Sending request...";try{const text=await directRequest(prompt,model);refs.response.hidden=false;refs.response.textContent=text;setStatus(refs.status,"Response received.")}catch(e){setStatus(refs.status,e.message,true);refs.response.hidden=true}finally{inFlight=false}};
refs.test.onclick=async()=>{if(inFlight)return;inFlight=true;try{const model=refs.modelSelect.value||models[0]?.id;if(!model)return setStatus(refs.status,"No model available.",true);const text=await directRequest("Reply with exactly: provider key test ok",model);setStatus(refs.status,`Test succeeded: ${text.slice(0,80)}`)}catch(e){setStatus(refs.status,e.message,true)}finally{inFlight=false}};
load();renderModels();renderKeys();
if(window.ThreeCatPlugins&&typeof window.ThreeCatPlugins.connect==="function"){try{host=window.ThreeCatPlugins.connect(ID,{getChatBarKeyCount:()=>keyPool.length,onChatBarSubmit:async payload=>{const input=typeof payload?.input==="string"?payload.input.trim():"";if(!input)return{error:"Enter a prompt."};const supported=(models.find(m=>m.id===payload.modelId&&m.chatSupported)||(models.find(m=>m.chatSupported)));if(!supported)return{error:`${C.short} does not provide a supported text chat model.`};try{return{output:await directRequest(input,supported.id,{autoFailoverFreeTierProjectAccess:payload.autoFailoverFreeTierProjectAccess===true,projectModeStructuredJson:payload.projectModeStructuredJson===true})}}catch(e){return{error:e.message||"Provider request failed."}}}});setStatus(refs.status,"Ready. Connected to the app chat bar.")}catch(e){setStatus(refs.status,e.message,true)}}else setStatus(refs.status,"Standalone preview mode.");
})();
