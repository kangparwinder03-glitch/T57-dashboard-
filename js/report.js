// Trattoria 57 dashboard: the figures. A copy of the till's End of Day Report maths (buildReport and
// loadPeriod in the till's docs/index.html, v68), so the numbers match the Day Report. Pure calculation:
// no network, no saving.
(function(){
const str=(v,max)=>typeof v==="string"?v.slice(0,max):"";
const FLOW=["new","received","preparing","served"];

// ---------- menu sections (which section each dish belongs to) ----------
const ITEMS={};let MENU_NOW=[];
const isPizzaAddon=n=>/\((pizza|pasta)\)$|^gluten free pizza base$/i.test(String(n));
const halfShort=n=>String(n).replace(/^Pizza all'/i,"").replace(/^(?:Pizza |PZ\. ?)/i,"").replace(/ Pizza$/i,"");
const HALF_CATS=new Set(["Pizza","Garlic Pizzas"]);
const pastaStarterOf=n=>{const m=String(n).match(/^(.*) \(Starter\)$/);return m&&(MENU_NOW.find(c=>c[0]==="Pasta")||[0,[]])[1].some(x=>x[0]===m[1])?m[1]:""};
const enName=n=>{for(const k in EN_OF)if(EN_OF[k]===n)return k;return n};
const DEFAULT_DEALS=[{n:"Monday Special",p:19.90,on:true,slots:[1],addons:[{n:"Gluten free pizza or pasta",p:2}]},{n:"Kids Monday Special",p:8.90,on:true,slots:[1],addons:[]}];
function applyMenu(ov){
  ov=ov&&typeof ov==="object"?ov:{};
  const price={},hide=new Set();
  if(ov.price&&typeof ov.price==="object")for(const k in ov.price){const v=Math.round(+ov.price[k]*100)/100;if(isFinite(v)&&v>=0&&v<1000)price[enName(str(k,60))]=v}
  if(Array.isArray(ov.hide))ov.hide.forEach(x=>{const n=enName(str(x,60));if(n)hide.add(n)});
  const out=MENU.map(([cat,list])=>[cat,list.map(([n,p,d])=>[n,price[n]!=null?price[n]:p,d])]);
  (Array.isArray(ov.add)?ov.add:[]).forEach(a=>{if(!a||!a.n||a.cat==="Deals")return;const c=out.find(x=>x[0]===a.cat);const n=str(a.n,60).trim();
    if(c&&n&&!c[1].some(x=>x[0]===n))c[1].push([n,price[n]!=null?price[n]:Math.max(0,+a.p||0),""])});
  for(const k in ITEMS)delete ITEMS[k];
  out.forEach(([cat,list])=>list.forEach(([n,p])=>{ITEMS[n]={n,p,cat,station:BAR_CATS.has(cat)?"bar":"kitchen",hidden:hide.has(n)}}));
  MENU_NOW=out.map(([cat,list])=>[cat,list.filter(x=>!hide.has(x[0]))]);
  // half & half pizzas
  const ps=Object.values(ITEMS).filter(x=>HALF_CATS.has(x.cat)&&!/calzone/i.test(x.n)&&!isPizzaAddon(x.n)).map(x=>x.n);
  for(const a of ps)for(const b of ps)if(a!==b){const n="½ "+halfShort(a)+" / ½ "+halfShort(b);ITEMS[n]={n,cat:ITEMS[a].cat==="Garlic Pizzas"&&ITEMS[b].cat==="Garlic Pizzas"?"Garlic Pizzas":"Pizza",station:"kitchen",hidden:true}}
  // English names saved instead of Italian
  for(const it in EN_OF){const e=EN_OF[it];if(ITEMS[it]&&!ITEMS[e])ITEMS[e]=Object.assign({},ITEMS[it],{n:e,hidden:true,alias:it})}
  // deals: one line in the Deals section, add-ons too
  const deals=Array.isArray(ov.deals)?ov.deals:DEFAULT_DEALS;const sec=MENU_NOW.find(m=>m[0]==="Deals");if(sec)sec[1]=[];
  deals.forEach(D=>{const n=D&&str(D.n,40).replace(/\s+/g," ").trim();if(!n||D.on===false||!(Array.isArray(D.slots)&&D.slots.length)||ITEMS[n])return;
    ITEMS[n]={n,cat:"Deals",station:"kitchen",deal:true};
    (Array.isArray(D.addons)?D.addons:[]).forEach(a=>{const an=str(a&&a.n,40).replace(/\s+/g," ").trim()+" ("+n+")";if(!ITEMS[an])ITEMS[an]={n:an,cat:"Deals",hidden:true}});
    if(sec)sec[1].push([n,+D.p||0,""])});
  // extra large
  for(const n of Object.keys(ITEMS)){const b=ITEMS[n];if(b.alias||b.deal||BAR_CATS.has(b.cat)||b.cat==="Deals"||pastaStarterOf(n)||/ \(XL\)$/.test(n)||n.startsWith("½ "))continue;
    ITEMS[n+" (XL)"]=Object.assign({},b,{n:n+" (XL)",hidden:true})}
}
applyMenu(null);
// custom requests typed by the waiter: the till files them under Starters (kitchen) or Soft Drinks (bar)
function regCustom(n,st){if(!n||ITEMS[n])return;ITEMS[n]={n,cat:st==="bar"?"Soft Drinks":"Starters",hidden:true,custom:true}}
const catOf=n=>ITEMS[n]?ITEMS[n].cat:"Other";

// ---------- tickets, tidied the same way as the till's cleanTicket ----------
function cleanTicket(d){
  if(!d||typeof d!=="object")return null;
  const items=Array.isArray(d.items)?d.items.slice(0,80).map(x=>{const n=str(x&&x.n,80);if(n&&!ITEMS[n])regCustom(n,d.station);
    return {n,q:Math.max(1,Math.min(99,Math.floor(+(x&&x.q))||1)),p:Math.max(0,+(x&&x.p)||0),v:!!(x&&x.v),vr:str(x&&x.vr,40),vb:str(x&&x.vb,40)}}):[];
  const pays=Array.isArray(d.pays)?d.pays.slice(0,40).filter(x=>x&&typeof x==="object").map(x=>({a:Math.max(0,Math.round((+x.a||0)*100)/100),m:x.m==="cash"?"cash":"card"})):[];
  const tips=Array.isArray(d.tips)?d.tips.slice(0,40).filter(x=>x&&typeof x==="object"&&+x.a>0).map(x=>({a:Math.min(999,Math.round(+x.a*100)/100),m:x.m==="cash"?"cash":"card"})):[];
  const discBy={};if(d.discBy&&typeof d.discBy==="object")Object.keys(d.discBy).slice(0,20).forEach(k=>{const v=+d.discBy[k];if(v>0)discBy[str(k,40)]=Math.round(v*100)/100});
  const disc=d.disc&&typeof d.disc==="object"&&["pct","amt","none"].includes(d.disc.type)?{type:d.disc.type,reason:str(d.disc.reason,40)}:null;
  return {id:d.id,date:str(d.date,10),label:str(d.label,30),items,status:FLOW.includes(d.status)?d.status:"new",createdAt:+d.createdAt||0,closed:!!d.closed,
    station:d.station==="bar"?"bar":"kitchen",hold:!!d.hold,qr:!!d.qr,rejected:!!d.rejected,disc,discAmt:Math.max(0,+d.discAmt||0),
    pickup:!!d.pickup,walk:!!d.walk,pno:Math.max(0,Math.floor(+d.pno)||0),covers:Math.max(0,Math.min(99,Math.floor(+d.covers)||0)),
    paid:["card","cash","split"].includes(d.paid)?d.paid:"",byName:str(d.byName,40),pays,tips,discBy,paidAt:+d.paidAt||0,tSrv:+d.tSrv||0};
}
function cleanShift(r){return {staff:str(r.staff,40),in:+r.in||0,out:+r.out||0,breaks:Array.isArray(r.breaks)?r.breaks.slice(0,20).map(b=>({s:+(b&&b.s)||0,e:+(b&&b.e)||0})):[]}}

const lv=x=>x.v?0:x.q*x.p;
const tipOf=(t,f)=>((t&&t.tips)||[]).filter(f||(()=>true)).reduce((a,x)=>a+x.a,0);
const partyOf=b=>b?Math.max(b.size||0,b.named||0):0;

// ---------- the Day Report (same maths as the till's buildReport) ----------
function buildReport({tk,ds,de,bk,shifts,names}){
  const all=tk.filter(t=>t.items.length&&!t.hold&&!t.rejected);
  const sub=t=>t.items.reduce((a,x)=>a+lv(x),0);
  const sales=all.reduce((a,t)=>a+sub(t),0);
  const paid=all.filter(t=>t.closed&&t.paid),open=all.filter(t=>!t.closed);
  const net=t=>sub(t)-(t.discAmt||0);
  const payM=m=>paid.reduce((a,t)=>a+(t.pays||[]).filter(x=>x.m===m).reduce((b2,x)=>b2+x.a,0),0);
  const card=paid.filter(t=>t.paid==="card").reduce((a,t)=>a+net(t),0)+payM("card"),cash=paid.filter(t=>t.paid==="cash").reduce((a,t)=>a+net(t),0)+payM("cash");
  const tipM=m=>Math.round(paid.reduce((a,t)=>a+tipOf(t,x=>x.m===m),0)*100)/100,tipCard=tipM("card"),tipCash=tipM("cash"),tipN=paid.reduce((a,t)=>a+(t.tips||[]).length,0);
  const voids=[];all.forEach(t=>t.items.forEach(x=>{if(x.v)voids.push({n:x.n,q:x.q,v:x.q*x.p,r:x.vr,by:x.vb,label:t.label})}));
  const byW={};all.forEach(t=>{const k=t.byName||(t.qr?"QR (customers)":t.walk?"Bar walk-up":t.pickup?"Takeaway":"Not logged in");byW[k]=(byW[k]||0)+net(t)});
  const discTk=paid.filter(t=>t.discAmt>0),discTotal=discTk.reduce((a,t)=>a+t.discAmt,0);
  const discBy={};discTk.forEach(t=>{if(t.discBy&&Object.keys(t.discBy).length){Object.entries(t.discBy).forEach(([k,v])=>discBy[k]=(discBy[k]||0)+v);return}const k=(t.disc&&t.disc.reason)||"Other";discBy[k]=(discBy[k]||0)+t.discAmt});
  const openAmt=open.reduce((a,t)=>a+sub(t),0);
  const openTables=new Set(open.map(t=>t.label)).size;
  const covers=all.reduce((a,t)=>a+(t.covers||0),0);
  const items={},cats={},hours={};
  all.forEach(t=>{const h=new Date(t.createdAt).getHours();hours[h]=(hours[h]||0)+sub(t);
    t.items.forEach(x=>{if(x.v)return;const it=items[x.n]||(items[x.n]={q:0,v:0});it.q+=x.q;it.v+=x.q*x.p;const c=catOf(x.n);cats[c]=(cats[c]||0)+x.q*x.p})});
  const itemsSold=Object.values(items).reduce((a,x)=>a+x.q,0);
  const served=all.filter(t=>t.tSrv&&t.createdAt);
  const avgKitchen=served.length?served.reduce((a,t)=>a+(t.tSrv-t.createdAt),0)/served.length:0;
  const slowest=served.slice().sort((a,b)=>(b.tSrv-b.createdAt)-(a.tSrv-a.createdAt))[0];
  const staffH={};
  (shifts||[]).forEach(x=>{const st=Math.max(x.in,ds),en=Math.min(x.out||Date.now(),de);if(en<=st)return;
    let ms=en-st;x.breaks.forEach(b=>{const bs=Math.max(b.s,st),be=Math.min(b.e||en,en);if(be>bs)ms-=be-bs});staffH[x.staff]=(staffH[x.staff]||0)+Math.max(0,ms)});
  const labour=Object.values(staffH).reduce((a,x)=>a+x,0);
  bk=bk||[];const bGuests=bk.reduce((a,b)=>a+partyOf(b),0),bConf=bk.filter(b=>b.status==="confirmed").length,noShows=bk.filter(b=>b.status==="noshow").length,cancels=bk.filter(b=>b.status==="cancelled").length,walkouts=bk.filter(b=>b.status==="walkout").length;
  const takeaways=new Set(all.filter(t=>t.pickup&&!t.walk).map(t=>t.date+"#"+t.pno)).size;
  return {voids,voidTotal:voids.reduce((a,x)=>a+x.v,0),byW,noShows,cancels,walkouts,discTotal,discBy,discN:discTk.length,all,sales,paidAmt:card+cash,card,cash,tipCard,tipCash,tips:Math.round((tipCard+tipCash)*100)/100,tipN,openAmt,openTables,covers,items,cats,hours,itemsSold,served,avgKitchen,slowest,staffH,names:names||{},labour,bk,bGuests,bConf,takeaways};
}

// ---------- dates ----------
const pad=n=>String(n).padStart(2,"0");
const keyOf=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
function todayKey(){return keyOf(new Date(Date.now()-5*3600e3))}   // business day rolls over at 5am, like the till
function addDays(k,n){const d=new Date(k+"T12:00:00");d.setDate(d.getDate()+n);return keyOf(d)}
function periodRange(kind,k){
  if(kind==="day")return {kind,s:k,e:k,days:[k],prevS:addDays(k,-7),prevE:addDays(k,-7)};   // compared with the same day last week
  if(kind==="week"){const d=new Date(k+"T12:00:00");const back=(d.getDay()+6)%7;const s=addDays(k,-back),e=addDays(s,6);
    const days=[];for(let i=0;i<7;i++)days.push(addDays(s,i));return {kind,s,e,days,prevS:addDays(s,-7),prevE:addDays(s,-1)}}
  const y=+k.slice(0,4),m=+k.slice(5,7),s=k.slice(0,8)+"01",n=new Date(y,m,0).getDate(),e=k.slice(0,8)+pad(n);
  const days=[];for(let i=0;i<n;i++)days.push(addDays(s,i));
  const pe=addDays(s,-1),ps=pe.slice(0,8)+"01";return {kind,s,e,days,prevS:ps,prevE:pe};
}
const ms0=k=>new Date(k+"T00:00:00").getTime();

// ---------- a day, week or month, with last period to compare ----------
async function loadPeriod(db,kind,k){
  const P=periodRange(kind,k);
  const ds=ms0(P.s),de=ms0(P.e)+864e5,pds=ms0(P.prevS),pde=ms0(P.prevE)+864e5;
  const [menu,staff,tkRaw,prevRaw,plans,sh]=await Promise.all([db.menu().catch(()=>null),db.staff().catch(()=>[]),db.tickets(P.s,P.e),
    db.tickets(P.prevS,P.prevE).catch(()=>[]),db.plans(P.s,P.e).catch(()=>[]),db.shifts(Math.min(ds,pds)-864e5,de).catch(()=>[])]);
  applyMenu(menu);
  const names={};staff.forEach(s=>names[s.id]=str(s.name,40)||"Unknown");
  const tk=tkRaw.map(cleanTicket).filter(Boolean),prev=prevRaw.map(cleanTicket).filter(Boolean);
  const shifts=sh.map(cleanShift).filter(x=>x.in);
  const bk=[];plans.forEach(p=>bk.push(...p.bk));
  const R=buildReport({tk,ds,de,bk,shifts,names});
  const Rp=buildReport({tk:prev,ds:pds,de:pde,bk:[],shifts,names});
  const ok=t=>t.items.length&&!t.hold&&!t.rejected;
  const net=t=>t.items.reduce((a,x)=>a+lv(x),0)-(t.discAmt||0);
  const byDay=P.days.map(d=>{const L=tk.filter(t=>t.date===d&&ok(t));return {d,v:L.reduce((a,t)=>a+net(t),0),covers:L.reduce((a,t)=>a+(t.covers||0),0),orders:L.length}});
  const wk=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(n=>({n,v:0,c:0}));
  byDay.forEach(x=>{const i=(new Date(x.d+"T12:00:00").getDay()+6)%7;wk[i].v+=x.v;if(x.v>0)wk[i].c++});
  const its=Object.entries(R.items).map(([n,x])=>({n,en:EN_OF[n]||"",q:x.q,v:x.v,bar:BAR_CATS.has(catOf(n)),cat:catOf(n)}));
  const byQ=its.slice().sort((a,b)=>b.q-a.q||b.v-a.v);
  const food=byQ.filter(x=>!x.bar),drink=byQ.filter(x=>x.bar);
  const least=byQ.slice().reverse().slice(0,6);
  const sold=new Set(its.map(x=>x.n));
  const notSold=[];MENU_NOW.forEach(([cat,list])=>{if(BAR_CATS.has(cat))return;list.forEach(([n])=>{if(!sold.has(n)&&!notSold.includes(n))notSold.push(n)})});
  const openDays=byDay.filter(x=>x.v>0);
  const best=openDays.slice().sort((a,b)=>b.v-a.v)[0]||null,quiet=openDays.slice().sort((a,b)=>a.v-b.v)[0]||null;
  const hrs=Object.entries(R.hours).sort((a,b)=>b[1]-a[1])[0];
  const foodV=its.filter(x=>!x.bar).reduce((a,x)=>a+x.v,0),drinkV=its.filter(x=>x.bar).reduce((a,x)=>a+x.v,0);
  // every dish and drink: how many, eat-in / takeaway / bar walk-up, and £ (voided lines left out, like the Day Report)
  const where=t=>t.pickup&&!t.walk?"tk":t.walk?"walk":"in";
  const dishes={};
  // the same dish saved under its English name, or as extra large, is counted with the dish itself
  const baseOf=n=>{let b=n;const xl=/ \(XL\)$/.test(b);if(xl)b=b.slice(0,-5);if(ITEMS[b]&&ITEMS[b].alias)b=ITEMS[b].alias;return [b,xl&&!!ITEMS[b]]};
  R.all.forEach(t=>{const w=where(t);t.items.forEach(x=>{if(x.v)return;const [b,xl]=baseOf(x.n);const k=ITEMS[b]?b:x.n;
    const d=dishes[k]||(dishes[k]={n:k,en:EN_OF[k]||"",cat:catOf(k),addon:isPizzaAddon(k),bar:BAR_CATS.has(catOf(k)),q:0,v:0,in:0,tk:0,walk:0,xl:0});
    d.q+=x.q;d.v+=x.q*x.p;d[w]+=x.q;if(xl&&k===b)d.xl+=x.q})});
  const sections=MENU_NOW.map(c=>c[0]);
  const menuDishes=MENU_NOW.map(([cat,list])=>[cat,list.map(x=>x[0])]);
  const tkTickets=R.all.filter(t=>t.pickup&&!t.walk);
  const takeaway={orders:R.takeaways,sales:tkTickets.reduce((a,t)=>a+t.items.reduce((b,x)=>b+lv(x),0)-(t.discAmt||0),0)};
  return Object.assign({},P,{R,Rp,dishes,sections,menuDishes,takeaway,byDay,wk,byQ,food,drink,least,notSold,best,quiet,openDays:openDays.length,busyHour:hrs?+hrs[0]:null,foodV,drinkV,
    change:Rp.paidAmt>0?(R.paidAmt-Rp.paidAmt)/Rp.paidAmt:null,loadedAt:Date.now()});
}

// ---------- all time: every dish, most to least ordered ----------
// Each finished business day is counted once and the day's totals (dish counts only, no customer details)
// are kept on this device. So the ranking never goes down: past days are never downloaded again, and they
// stay counted on this device even if old orders are later cleared from the till.
const AT_KEY="t57dash-alltime-v1";
function atLoad(){try{const v=JSON.parse(localStorage.getItem(AT_KEY)||"null");if(v&&v.days&&typeof v.days==="object")return v}catch(_){}return {days:{}}}
function atSave(v){try{localStorage.setItem(AT_KEY,JSON.stringify(v));return true}catch(_){return false}}
const baseName=n=>{let b=n;const xl=/ \(XL\)$/.test(b);if(xl)b=b.slice(0,-5);if(ITEMS[b]&&ITEMS[b].alias)b=ITEMS[b].alias;return ITEMS[b]?b:n};
// one day's tickets -> {dish: [sold, takeaway]} using the Day Report's rules (no held, rejected or empty tickets; no voided lines)
function tallyDay(tk){const out={};
  tk.forEach(t=>{if(!t||t.hold||t.rejected||!Array.isArray(t.items)||!t.items.length)return;const away=!!t.pickup&&!t.walk;
    t.items.slice(0,80).forEach(x=>{if(!x||x.v)return;const n=str(x.n,80);if(!n)return;if(!ITEMS[n])regCustom(n,t.station);
      const q=Math.max(1,Math.min(99,Math.floor(+x.q)||1)),k=baseName(n),c=out[k]||(out[k]=[0,0,0]);c[0]+=q;if(away)c[1]+=q;c[2]=Math.round((c[2]+q*Math.max(0,+x.p||0))*100)/100})});
  return out}
async function loadAllTime(db,onProgress,fresh){
  applyMenu(await db.menu().catch(()=>null));
  const store=fresh?{days:{}}:atLoad(),t=todayKey();
  const dbFirst=await db.firstDay();
  const first=[store.first,dbFirst].filter(Boolean).sort()[0]||t;store.first=first;
  // past days not counted yet, fetched a month at a time
  const need=[];if(dbFirst)for(let k=dbFirst;k<t;k=addDays(k,1))if(!store.days[k])need.push(k);
  for(let i=0;i<need.length;){const s=need[i];let j=i;while(j+1<need.length&&need[j+1]===addDays(need[j],1)&&j-i<30)j++;const e=need[j];
    const tk=await db.lines(s,e);const by={};tk.forEach(r=>{(by[r.date]=by[r.date]||[]).push(r)});
    for(let x=i;x<=j;x++)store.days[need[x]]=tallyDay(by[need[x]]||[]);
    i=j+1;if(onProgress)onProgress(i,need.length)}
  const saved=atSave(store);
  const today=tallyDay(await db.lines(t,t));
  // add it all up
  const tot={};const add=d=>{for(const k in d){const c=tot[k]||(tot[k]=[0,0,0]);c[0]+=d[k][0];c[1]+=d[k][1];c[2]+=d[k][2]||0}};
  Object.values(store.days).forEach(add);add(today);
  // every menu item, 0 if never ordered, plus anything ordered that's no longer on the menu
  const rows={};
  MENU_NOW.forEach(([cat,list])=>list.forEach(([n])=>{if(!rows[n])rows[n]={n,en:EN_OF[n]||"",cat,q:0,tk:0,v:0,onMenu:true}}));
  for(const k in tot){const r=rows[k]||(rows[k]={n:k,en:EN_OF[k]||"",cat:catOf(k),q:0,tk:0,v:0,onMenu:false});r.q=tot[k][0];r.tk=tot[k][1];r.v=Math.round(tot[k][2]*100)/100}
  const list=Object.values(rows).map(r=>Object.assign(r,{bar:BAR_CATS.has(r.cat),addon:isPizzaAddon(r.n)}))
    .sort((a,b)=>b.q-a.q||b.v-a.v||a.n.localeCompare(b.n));
  return {first:store.first,rows:list,today:t,saved,days:Object.values(store.days).filter(d=>Object.keys(d).length).length+(Object.keys(today).length?1:0)}
}
function resetAllTime(){try{localStorage.removeItem(AT_KEY)}catch(_){}}

window.T57Report=Object.freeze({loadAllTime,resetAllTime,loadPeriod,periodRange,todayKey,addDays,buildReport,cleanTicket,cleanShift,catOf,applyMenu,
  baseName,isAddon:isPizzaAddon,isBar:n=>BAR_CATS.has(catOf(n)),menuNow:()=>MENU_NOW,dayOf:t=>keyOf(new Date(t-5*3600e3)),tillVer:()=>TILL_VER});
})();
