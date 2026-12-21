// Trattoria 57 dashboard: the ONLY code that talks to the restaurant's database.
//
// It is read-only by design:
//  * Data requests are always GET (Supabase "select"). There is no insert, update, upsert, delete or rpc here.
//  * The one POST is the Supabase sign-in (/auth/v1/token), which checks the password and hands back a key.
//  * req() refuses anything else, so a mistake elsewhere in the dashboard can't write to the till's data.
//  * Only the collections the dashboard needs can be read. Training data (train_*) is refused.
//  * Customers (the till's guest profiles) are read for the Customers screen only, field by field: name, phone, email,
//    birthday, visits, spend, what they order and whether they agreed to offers. Allergies and staff notes are never asked for.
//  * Tickets are fetched field by field. The sales screens never ask for takeaway names and phone numbers
//    (pname, pphone); only the Customers screen does, for takeaway orders only. Payment notes are never asked for.
//
// Two-way sync later: add a separate writer module with its own checks. Don't add write calls to this file.
(function(){
const SUPA_URL="https://uzrkewizkqdnqpovwune.supabase.co";
const SUPA_KEY="sb_publishable_Hix2EgA_xpjxMYFvmarVIQ_Hj0qx3YM";   // public "publishable" key, same as the till's page
// Read from the read-only window (supabase/dashboard-readonly.sql) when it exists; otherwise the main table.
const VIEW="t57_dash_docs",BASE="t57_docs";
let TABLE=null;
const READABLE=new Set(["tickets","plan23","settings","staff","shifts","guests","printers","hub","devices"]);
const PAGE=1000;                  // rows per request, keeps load light during service
const AUTH_KEY="t57dash-auth";     // only the refresh token is kept on this device

// ticket fields the dashboard uses (everything except customer details)
const TICKET_FIELDS=["date","tables","label","items","status","createdAt","closed","hold","qr","rejected","disc","discAmt",
  "pickup","walk","pno","covers","paid","byName","pays","tips","tko","discBy","paidAt","tSrv","station"];

// guest profile fields the Customers screen uses (allergy and notes are left in the database)
const GUEST_FIELDS=["name","phone","email","bday","visits","spend","items","last","ta","taSpend","lastTa","taOrders","web","created","updated","mkt","mktAt","mktHow"];

// takeaway order fields the Customers screen uses (who ordered, what, and how much)
const PICKUP_FIELDS=["date","pno","pname","pphone","items","discAmt","rejected","web"];

let session=null;   // {access, refresh, exp, email}

async function req(method,path,{query,body}={}){
  const isAuth=method==="POST"&&path==="/auth/v1/token";
  const isRead=method==="GET"&&(path==="/rest/v1/"+VIEW||path==="/rest/v1/"+BASE);
  if(!isAuth&&!isRead)throw new Error("Blocked: the dashboard is read-only ("+method+" "+path+")");
  const u=new URL(SUPA_URL+path);
  if(query)for(const [k,v] of query)u.searchParams.append(k,v);
  if(isRead){const c=(query||[]).find(([k])=>k==="coll");const name=c&&c[1].replace(/^eq\./,"");
    if(!name||!READABLE.has(name))throw new Error("Blocked: not a readable collection ("+name+")")}
  const h={apikey:SUPA_KEY};
  if(isRead){await fresh();h.Authorization="Bearer "+session.access}
  if(body)h["Content-Type"]="application/json";
  const r=await fetch(u,{method,headers:h,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  let j=null;try{j=await r.json()}catch(_){}
  if(!r.ok){const e=new Error((j&&(j.error_description||j.msg||j.message))||("HTTP "+r.status));e.status=r.status;throw e}
  return j;
}

function keep(j,email){session={access:j.access_token,refresh:j.refresh_token,exp:Date.now()+((j.expires_in||3600)-60)*1000,email:email||(j.user&&j.user.email)||""};
  try{localStorage.setItem(AUTH_KEY,JSON.stringify({refresh:session.refresh,email:session.email}))}catch(_){}}
async function fresh(){
  if(!session)throw Object.assign(new Error("Not signed in"),{status:401});
  if(Date.now()<session.exp)return;
  try{keep(await req("POST","/auth/v1/token",{query:[["grant_type","refresh_token"]],body:{refresh_token:session.refresh}}),session.email)}
  catch(e){signOut();throw Object.assign(new Error("Signed out, please sign in again"),{status:401})}
}
async function signIn(email,password){keep(await req("POST","/auth/v1/token",{query:[["grant_type","password"]],body:{email,password}}),email)}
async function resume(){let s=null;try{s=JSON.parse(localStorage.getItem(AUTH_KEY)||"null")}catch(_){}
  if(!s||!s.refresh)return false;session={access:"",refresh:s.refresh,exp:0,email:s.email||""};
  try{await fresh();return true}catch(_){return false}}
// sign out on this device only: forget the keys (sends nothing to the database)
function signOut(){session=null;TABLE=null;try{localStorage.removeItem(AUTH_KEY)}catch(_){}}

async function table(){
  if(TABLE)return TABLE;
  try{await req("GET","/rest/v1/"+VIEW,{query:[["coll","eq.settings"],["select","id"],["limit","1"]]});TABLE=VIEW}
  catch(e){if(e.status===404||/does not exist|schema cache/i.test(e.message||""))TABLE=BASE;else throw e}
  return TABLE;
}
const dateCol=()=>TABLE===VIEW?"day":"data->>date";
// read every row that matches, PAGE rows at a time
async function readAll(coll,select,filters){
  await table();const out=[];
  for(let off=0;;off+=PAGE){
    const q=[["coll","eq."+coll],["select",select],...(filters||[]),["order","id"],["limit",String(PAGE)],["offset",String(off)]];
    const rows=await req("GET","/rest/v1/"+TABLE,{query:q.map(([k,v])=>[k==="@date"?dateCol():k,v])});
    out.push(...rows);if(rows.length<PAGE)break;
  }
  return out;
}
const sel=fs=>"id,"+fs.map(f=>f+":data->"+f).join(",");

// ---- keeping data use low (Supabase free plan: 5 GB a month) ----
// Finished business days don't change, so they're kept in memory and never downloaded twice.
// Only today (and anything not yet seen) is fetched again.
const pad=n=>String(n).padStart(2,"0");
const keyOf=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const today=()=>keyOf(new Date(Date.now()-5*3600e3));
const addDay=(k,n)=>{const d=new Date(k+"T12:00:00");d.setDate(d.getDate()+n);return keyOf(d)};
function dayCache(fetchRange,dayOf){
  const done=new Map();   // day -> rows (finished days only)
  return async(s,e)=>{
    const t=today(),days=[];for(let k=s;k<=e;k=addDay(k,1))days.push(k);
    const miss=days.filter(k=>!done.has(k));const out=[];
    if(miss.length){const rows=await fetchRange(miss[0],miss[miss.length-1]);const by={};
      rows.forEach(r=>{const k=dayOf(r);(by[k]=by[k]||[]).push(r)});
      miss.forEach(k=>{if(k<t)done.set(k,by[k]||[]);else out.push(...(by[k]||[]))})}
    days.forEach(k=>{if(done.has(k))out.push(...done.get(k))});
    return out};
}
const slow=(fn,ms)=>{let at=0,v=null;return async force=>{if(!force&&v&&Date.now()-at<ms)return v;v=await fn();at=Date.now();return v}};

const db={
  signIn,signOut,resume,
  email:()=>session&&session.email,
  // tickets for business days s..e ("YYYY-MM-DD"), without customer details
  tickets:dayCache((s,e)=>readAll("tickets",sel(TICKET_FIELDS),[["@date","gte."+s],["@date","lte."+e]])
    .then(rows=>rows.map(r=>Object.assign({id:r.id},...TICKET_FIELDS.map(f=>r[f]!=null?{[f]:r[f]}:{})))),r=>r.date),
  // bookings for days s..e: guest names and phones are dropped straight away and never shown
  plans:dayCache((s,e)=>readAll("plan23","id,data",[["id","gte."+s],["id","lte."+e]]).then(rows=>rows.map(r=>({id:r.id,bk:bookingsOf(r.data)}))),r=>r.id),
  // all-time ranking: just the order lines for days s..e (nothing else), not cached here (the ranking keeps its own day totals)
  lines:(s,e)=>readAll("tickets",sel(["date","items","hold","rejected","pickup","walk","station"]),[["@date","gte."+s],["@date","lte."+e]])
    .then(rows=>rows.map(r=>({id:r.id,date:r.date,items:r.items,hold:r.hold,rejected:r.rejected,pickup:r.pickup,walk:r.walk,station:r.station}))),
  // the first business day the till has orders for (one tiny row)
  firstDay:()=>table().then(()=>req("GET","/rest/v1/"+TABLE,{query:[["coll","eq.tickets"],["select","d:data->>date"],[dateCol(),"gte.2000-01-01"],["order",dateCol()+".asc"],["limit","1"]]}))
    .then(r=>r[0]&&/^\d{4}-\d\d-\d\d$/.test(r[0].d||"")?r[0].d:""),
  // shifts that started between a and b (ms)
  shifts:(a,b)=>readAll("shifts",sel(["staff","in","out","breaks"]),[["data->in","gte."+a],["data->in","lt."+b]]),
  // staff names only (no PINs)
  staff:slow(()=>readAll("staff","id,name:data->name",[]),600000),
  // customers: the till's guest profiles (one per phone number), without allergies or notes. Re-read at most every 5 minutes.
  guests:slow(()=>readAll("guests",sel(GUEST_FIELDS),[]).then(rows=>rows.map(r=>Object.assign({id:r.id},...GUEST_FIELDS.map(f=>r[f]!=null?{[f]:r[f]}:{})))),300000),
  // customers: every takeaway order that has a name or phone (all days). Re-read at most every 5 minutes.
  takeaways:slow(()=>readAll("tickets",sel(PICKUP_FIELDS),[["data->>pickup","eq.true"]]).then(rows=>rows
    .filter(r=>r.pphone||r.pname).map(r=>Object.assign({id:r.id},...PICKUP_FIELDS.map(f=>r[f]!=null?{[f]:r[f]}:{})))),300000),
  // customers: every booking's lead guest (name, phone, email), all days. Re-read at most every 5 minutes.
  bookers:slow(()=>readAll("plan23","id,data",[]).then(rows=>rows.flatMap(r=>bookersOf(r.id,r.data))),300000),
  menu:slow(()=>readAll("settings","id,data",[["id","eq.menu"]]).then(r=>r[0]?r[0].data:null),600000),
  // newest change to any ticket (a few bytes): used to refresh only when something changed
  lastChange:()=>table().then(()=>req("GET","/rest/v1/"+TABLE,{query:[["coll","eq.tickets"],["select","updated_at"],["order","updated_at.desc"],["limit","1"]]})
    .then(r=>r[0]?r[0].updated_at:"")),
  usingSafeLogin:()=>TABLE===VIEW,
  // Devices screen: the printers' and the till computer's check-ins (a few small rows).
  // The computer's network addresses aren't asked for: only when it last checked in, its name and whether it shut down.
  devices:async()=>{
    const [pr,hub,tabs]=await Promise.all([
      readAll("printers",sel(["at","ok","msg","off","down","paper","dev","copies"]),[]),
      readAll("hub",sel(["at","off","name"]),[["id","eq.main"]]),
      readAll("devices",sel(["at","name","mode","ver","off"]),[]).catch(()=>null)]);   // tablets: only once the till app checks in
    return {printers:pr,hub:hub[0]||null,tablets:tabs}}
};

// the till's booking layout (bookings / b:<table> / q:<id> later bookings / done / d:<key>) boiled down to
// what the reports count: status and party size. Names, phones, emails and notes are not kept.
function bookingsOf(d){
  if(!d||typeof d!=="object")return [];
  const st=s=>["confirmed","noshow","cancelled","walkout"].includes(s)?s:"pending";
  const slim=b=>({status:st(b.status),size:Math.max(0,Math.min(60,Math.floor(+b.size)||0)),
    named:typeof b.named==="number"?b.named:Array.isArray(b.guests)?b.guests.slice(0,40).filter(g=>g&&typeof g.name==="string"&&g.name.trim()).length:0});
  const ok=b=>b&&typeof b==="object";
  const tbl={};
  if(ok(d.bookings))for(const k in d.bookings){const id=+k;if(id>=1&&id<=99&&ok(d.bookings[k]))tbl[id]=slim(d.bookings[k])}
  for(const k in d)if(k.startsWith("b:")){const id=+k.slice(2);if(!(id>=1&&id<=99))continue;if(ok(d[k]))tbl[id]=slim(d[k]);else delete tbl[id]}
  const later={};for(const k in d)if(k.startsWith("q:")){const b=d[k],t=ok(b)?Math.floor(+b.table):0;if(t>=1&&t<=99)later[k]=slim(b);else delete later[k]}
  // finished bookings: the till removes repeats by paid time + table label + first guest name; same here, then the name is dropped
  const dn=(Array.isArray(d.done)?d.done:[]).concat(Object.keys(d).filter(k=>k.startsWith("d:")).map(k=>d[k])).filter(ok)
    .map(b=>({b:slim(b),at:+b.paidAt||0,key:String(+b.paidAt||0)+"_"+String(typeof b.label==="string"?b.label.slice(0,40):"").replace(/[^A-Za-z0-9+]/g,"")+"_"+String(b.g0||(Array.isArray(b.guests)&&b.guests[0]&&typeof b.guests[0].name==="string"&&b.guests[0].name.slice(0,60))||"").replace(/[^A-Za-z0-9]/g,"").slice(0,12)}))
    .sort((a,b)=>a.at-b.at).filter((x,i,a)=>i===0||x.key!==a[i-1].key).slice(-300).map(x=>x.b);
  return [...Object.values(tbl),...Object.values(later),...dn];
}

// every booking on a day's floor plan, boiled down to who booked: lead guest's name, phone and email, status and size.
// Walk-ins aren't bookings and are left out. Finished bookings that appear twice (same paid time and phone) count once.
function bookersOf(day,d){
  if(!d||typeof d!=="object"||!/^\d{4}-\d\d-\d\d$/.test(day))return [];
  const s=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
  const one=(b,done)=>{if(!b||typeof b!=="object"||b.walkin)return null;const g=Array.isArray(b.guests)&&b.guests[0]||{};
    const r={day,name:s(b.nm,60)||s(g.name,60),phone:s(b.ph,30)||s(g.phone,30),email:s(b.em,80)||s(b.email,80),
      status:["confirmed","noshow","cancelled","walkout"].includes(b.status)?b.status:"pending",size:Math.max(0,Math.min(60,Math.floor(+b.size)||0)),
      done:!!done,paidAt:+b.paidAt||0,web:!!b.web};
    return r.phone||r.email?r:null};
  const tbl={},later={};
  if(d.bookings&&typeof d.bookings==="object")for(const k in d.bookings)tbl[k]=d.bookings[k];
  for(const k in d){if(k.startsWith("b:")){if(d[k]&&typeof d[k]==="object")tbl[k.slice(2)]=d[k];else delete tbl[k.slice(2)]}
    else if(k.startsWith("q:")){if(d[k]&&typeof d[k]==="object")later[k]=d[k];else delete later[k]}}
  const seen=new Set();
  const dn=(Array.isArray(d.done)?d.done:[]).concat(Object.keys(d).filter(k=>k.startsWith("d:")).map(k=>d[k]))
    .map(b=>one(b,true)).filter(Boolean).filter(r=>{const k=r.paidAt+"_"+(r.phone||r.email).replace(/\W/g,"");if(seen.has(k))return false;seen.add(k);return true});
  return [...Object.values(tbl),...Object.values(later)].map(b=>one(b,false)).filter(Boolean).concat(dn);
}

window.T57DB=Object.freeze(db);
})();
