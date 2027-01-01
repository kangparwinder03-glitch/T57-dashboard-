// Trattoria 57 dashboard: screens. Reads through T57DB (read-only) and works figures out with T57Report.
(function(){
const DB=window.T57DB,RP=window.T57Report,IN=window.T57Insights;
const $=id=>document.getElementById(id);
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>"£"+(+n||0).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});
const money0=n=>"£"+Math.round(+n||0).toLocaleString("en-GB");
const hm=ms=>{const m=Math.round(ms/60000);return Math.floor(m/60)+"h "+String(m%60).padStart(2,"0")+"m"};
const mins=ms=>Math.round(ms/60000)+" min";
const pct=v=>v==null?"":(v>=0?"▲ ":"▼ ")+Math.abs(Math.round(v*100))+"%";
const dLong=k=>new Date(k+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"});
const dayTick=k=>{const n=+k.slice(8);return n===1||n%5===0?String(n):""};
const dShort=k=>new Date(k+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short"});

const BAR_SECTIONS=new Set(["Soft Drinks","Beer & Cider","Wine","Prosecco & Spritz","Spirits","Gin","Mixers","Shots","Hot Drinks"]);
const dq={text:"",unsold:false,where:"all"};   // Every dish: search, show unsold, eat-in/takeaway filter
const st={kind:"day",key:RP.todayKey(),view:"overview",data:null,loading:false,last:"",seq:0};
try{const v=JSON.parse(localStorage.getItem("t57dash-ui")||"{}");if(["day","week","month"].includes(v.kind))st.kind=v.kind;if(["overview","insights","dishes","alltime","sales","staff","customers","devices"].includes(v.view))st.view=v.view}catch(_){}
const saveUi=()=>{try{localStorage.setItem("t57dash-ui",JSON.stringify({kind:st.kind,view:st.view}))}catch(_){}};

// ---------- sign in ----------
function showSignin(msg){$("app").hidden=true;$("signin").hidden=false;const e=$("signinErr");e.hidden=!msg;e.textContent=msg||"";$("email").focus()}
$("signinForm").addEventListener("submit",async ev=>{ev.preventDefault();const b=$("signinBtn");b.disabled=true;b.textContent="Signing in…";
  try{await DB.signIn($("email").value.trim(),$("password").value);$("password").value="";start()}
  catch(e){showSignin(e.status===400||e.status===401?"That email or password isn't right.":"Couldn't reach the database. Check the internet and try again.")}
  finally{b.disabled=false;b.textContent="Sign in"}});
$("signout").addEventListener("click",()=>{DB.signOut();st.data=null;dv.data=null;cs.list=null;cs.err="";cs.at=0;IN.forget();ins.h=null;ins.today=null;ins.err="";$("insDot").hidden=true;try{localStorage.removeItem("t57dash-customers")}catch(_){}$("view").innerHTML="";showSignin("")});

// ---------- controls ----------
document.querySelectorAll("[data-kind]").forEach(b=>b.addEventListener("click",()=>{st.kind=b.dataset.kind;saveUi();load()}));
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{st.view=b.dataset.view;saveUi();render()}));
$("prev").addEventListener("click",()=>move(-1));$("next").addEventListener("click",()=>move(1));
$("today").addEventListener("click",()=>{st.key=RP.todayKey();load()});
function move(dir){const P=RP.periodRange(st.kind,st.key);let k;
  if(st.kind==="day")k=RP.addDays(st.key,dir);else if(st.kind==="week")k=RP.addDays(P.s,7*dir);else k=dir<0?RP.addDays(P.s,-1).slice(0,8)+"01":RP.addDays(P.e,1);
  const t=RP.todayKey();st.key=k>t?t:k;load()}
function label(){const P=RP.periodRange(st.kind,st.key),t=RP.todayKey();
  if(st.kind==="day")return st.key===t?"Today":st.key===RP.addDays(t,-1)?"Yesterday":dLong(st.key);
  if(st.kind==="week")return dShort(P.s)+" – "+dShort(P.e);
  return new Date(P.s+"T12:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"})}

// ---------- loading ----------
async function load(quiet){
  const my=++st.seq;
  document.querySelectorAll("[data-kind]").forEach(b=>b.classList.toggle("on",b.dataset.kind===st.kind));
  $("plabel").textContent=label();const P=RP.periodRange(st.kind,st.key);$("next").disabled=P.e>=RP.todayKey();
  if(!quiet){st.data=null;if(!["customers","insights"].includes(st.view))$("view").innerHTML=`<p class="loading">Loading ${esc(label().toLowerCase())}…</p>`}
  try{const d=await RP.loadPeriod(DB,st.kind,st.key);if(my!==st.seq)return;st.data=d;$("msg").hidden=true;if(!(quiet&&["alltime","customers"].includes(st.view)))render()}
  catch(e){if(my!==st.seq)return;if(e.status===401){showSignin("Please sign in again.");return}
    if(e.status===403||/permission|denied|RLS/i.test(e.message||"")){banner("This login isn't allowed to read the restaurant's figures. Check it's the dashboard login.");if(!quiet)$("view").innerHTML="";return}
    banner("Couldn't load the figures. Check the internet. It'll try again in a minute.");if(!quiet)$("view").innerHTML=""}
}
function banner(t){const m=$("msg");m.textContent=t;m.hidden=false}
// while today is on screen: once a minute ask only "has any order changed?" and reload if so
setInterval(async()=>{if(document.hidden||!st.data||!DB.email())return;const P=RP.periodRange(st.kind,st.key);if(P.e<RP.todayKey())return;
  try{const v=await DB.lastChange();if(v&&v!==st.last){const first=!st.last;st.last=v;if(!first)load(true)}}catch(_){}},60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&st.data&&Date.now()-st.data.loadedAt>120000)load(true)});

// ---------- pieces ----------
const card=(cls,title,body,right)=>`<section class="card ${cls}"><h3>${esc(title)}${right?`<span class="r">${right}</span>`:""}</h3>${body}</section>`;
const kpi=(cls,title,v,s)=>card(cls+" kpi",title,`<div class="v">${v}</div>${s?`<div class="s">${s}</div>`:""}`);
const empty=t=>`<p class="empty">${esc(t)}</p>`;
function bars(rows,fmt){if(!rows.length)return empty("Nothing yet.");const max=Math.max(...rows.map(r=>r[1]),1);
  return `<div class="bars">${rows.map(([l,v,extra,sub])=>`<div class="row"><span title="${esc(l)}">${esc(l)}${sub?`<small>${esc(sub)}</small>`:""}</span><span class="t"><i style="width:${(v/max*100).toFixed(1)}%"></i></span><b>${esc(extra||fmt(v))}</b></div>`).join("")}</div>`}
function cols(rows,hi){const max=Math.max(...rows.map(r=>r[1]),1);
  return `<div class="cols">${rows.map(([l,v],i)=>`<div title="${esc(l)}: ${esc(money(v))}">${v?`<em>${esc(money0(v))}</em>`:""}<i class="${i===hi?"now":""}" style="height:${(v/max*85).toFixed(1)}%"></i></div>`).join("")}</div>
    <div class="axis">${rows.map(([l])=>`<span>${esc(l)}</span>`).join("")}</div>`}
const rows=list=>list.length?`<div class="rows">${list.map(([a,b,s])=>`<div class="r"><span>${esc(a)}${s?`<small>${esc(s)}</small>`:""}</span><b>${esc(b)}</b></div>`).join("")}</div>`:empty("None.");
const dish=x=>[x.n,x.q,x.q+" · "+money(x.v),x.en&&x.en!==x.n?x.en:""];

// ---------- screens ----------
function render(){
  document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("on",b.dataset.view===st.view));
  document.querySelector(".top").classList.toggle("nodate",["devices","customers","insights"].includes(st.view));
  if(st.view==="devices"){renderDevices();return}
  $("top").hidden=st.view==="alltime";
  if(st.view==="alltime"){renderAllTime();return}
  if(st.view==="customers"){renderCustomers();return}
  if(st.view==="insights"){renderInsights();return}
  const D=st.data;if(!D)return;const R=D.R;
  $("stamp").textContent="Updated "+new Date(D.loadedAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  const cmp=st.kind==="day"?"same day last week":"last "+st.kind;
  let h="";
  if(!R.all.length)h+=`<p class="banner">No orders ${st.kind==="day"?"on this day":"in this "+st.kind} yet.</p>`;
  if(st.view==="overview"){
    const cardP=R.paidAmt?R.card/R.paidAmt*100:0;
    let chart;
    if(st.kind==="day"){const hs=Object.keys(R.hours).map(Number);const h0=hs.length?Math.min(12,...hs):12,h1=hs.length?Math.max(22,...hs):22;
      const r=[];for(let x=h0;x<=h1;x++)r.push([String(x),R.hours[x]||0]);chart=card("c8","Sales by hour",cols(r,-1))}
    else{const t=RP.todayKey();chart=card("c8",st.kind==="week"?"Sales by day":"Sales by day of the month",cols(D.byDay.map(x=>[st.kind==="week"?new Date(x.d+"T12:00:00").toLocaleDateString("en-GB",{weekday:"short"}):dayTick(x.d),x.v]),D.byDay.findIndex(x=>x.d===t)),
      D.best?`Best ${esc(dShort(D.best.d))} · ${esc(money0(D.best.v))}`:"")}
    h+=`<div class="grid">${st.kind==="day"&&st.key===RP.todayKey()?`<div class="c12" id="insStrip">${insStrip()}</div>`:""}
      ${kpi("c6 hero","Takings (paid)",esc(money(R.paidAmt)),`${D.change!=null?`<span class="${D.change>=0?"up":"down"}">${esc(pct(D.change))}</span> on ${esc(cmp)} (${esc(money(D.Rp.paidAmt))}) · `:""}${R.openAmt?esc(money(R.openAmt))+" still open on "+R.openTables+" "+(R.openTables===1?"table":"tables"):"All bills closed"}`)}
      ${card("c6","Card and cash",`<div class="split"><i style="width:${cardP.toFixed(1)}%"></i><i style="width:${(R.paidAmt?100-cardP:0).toFixed(1)}%"></i></div>
        <div class="legend"><span>Card <b>${esc(money(R.card))}</b></span><span>Cash <b>${esc(money(R.cash))}</b></span><span>Tips <b>${esc(money(R.tips))}</b> (not in takings)</span></div>`)}
      ${kpi("c3","Covers",R.covers,R.covers?"spend per head "+esc(money((R.sales-R.discTotal)/R.covers)):"")}
      ${kpi("c3","Orders",R.all.length,R.itemsSold+" dishes and drinks")}
      ${kpi("c3","Discounts",esc(money(R.discTotal)),R.discN+" "+(R.discN===1?"bill":"bills"))}
      ${kpi("c3","Kitchen time",R.served.length?esc(mins(R.avgKitchen)):"—","average, sent to served")}
      ${chart}
      ${card("c4","Food and drink",`<div class="split"><i style="width:${(D.foodV+D.drinkV?D.foodV/(D.foodV+D.drinkV)*100:0).toFixed(1)}%"></i><i style="width:${(D.foodV+D.drinkV?D.drinkV/(D.foodV+D.drinkV)*100:0).toFixed(1)}%"></i></div>
        <div class="legend"><span>Food <b>${esc(money(D.foodV))}</b></span><span>Drinks <b>${esc(money(D.drinkV))}</b></span></div>
        ${rows([["Takeaway orders",String(R.takeaways)],["Busiest hour",D.busyHour!=null?D.busyHour+":00":"—"],["Voids",money(R.voidTotal)]])}`)}
      ${card("c6","Best sellers",bars(D.byQ.slice(0,10).map(dish),v=>v))}
      ${card("c6","Sales by menu section",bars(Object.entries(R.cats).sort((a,b)=>b[1]-a[1]),money))}
    </div>`;
  }else if(st.view==="dishes"){
    const pz=Object.values(D.dishes).filter(d=>(d.cat==="Pizza"||d.cat==="Garlic Pizzas")&&!d.addon);
    const real=Object.values(D.dishes).filter(d=>!d.addon&&d.cat!=="Deals"&&!/^Sauce:/i.test(d.n));
    const fd=real.filter(d=>!d.bar),dk=real.filter(d=>d.bar);
    const top=l=>l.slice().sort((a,b)=>b.q-a.q||b.v-a.v).slice(0,8),low=l=>l.slice().sort((a,b)=>a.q-b.q||a.v-b.v).slice(0,8);
    const dd=d=>[d.n,d.q,d.q+" · "+money(d.v),d.en&&d.en!==d.n?d.en:""];
    const per=st.kind==="day"?"":st.kind==="week"?" this week":" this month";
    const soldSet=new Set(Object.keys(D.dishes));let unsoldF=0,unsoldD=0;
    D.menuDishes.forEach(([cat,l])=>{if(cat==="Deals")return;l.forEach(n=>{if(!soldSet.has(n)&&!/\((pizza|pasta)\)$|^gluten free pizza base$|^Sauce:/i.test(n)){if(BAR_SECTIONS.has(cat))unsoldD++;else unsoldF++}})});
    const pzQ=pz.reduce((a,d)=>a+d.q,0),pzTk=pz.reduce((a,d)=>a+d.tk,0);
    h+=`<div class="grid">
      ${kpi("c3","Pizzas sold",pzQ,`${pzQ-pzTk} eat-in · ${pzTk} takeaway`)}
      ${kpi("c3","Takeaway orders",D.takeaway.orders,esc(money(D.takeaway.sales))+" after discounts")}
      ${kpi("c3","Drinks sold",dk.reduce((a,d)=>a+d.q,0),dk.length+" different drinks · "+esc(money(dk.reduce((a,d)=>a+d.v,0))))}
      ${kpi("c3","Food sold",fd.reduce((a,d)=>a+d.q,0),fd.length+" different dishes · "+esc(money(fd.reduce((a,d)=>a+d.v,0))))}
      ${card("c6","Most sold food"+per,bars(top(fd).map(dd),v=>v))}
      ${card("c6","Most sold drinks"+per,bars(top(dk).map(dd),v=>v))}
      ${card("c6","Least sold food"+per,bars(low(fd).map(dd),v=>v),unsoldF?`<span class="muted">${unsoldF} not sold at all</span>`:"")}
      ${card("c6","Least sold drinks"+per,bars(low(dk).map(dd),v=>v),unsoldD?`<span class="muted">${unsoldD} not sold at all</span>`:"")}
      <section class="card c12"><div class="dbar">
        <input id="dsearch" type="search" placeholder="Find a dish, e.g. margherita or fries" value="${esc(dq.text)}" aria-label="Find a dish">
        <div class="seg" role="group" aria-label="Show">${[["all","All"],["in","Eat-in"],["tk","Takeaway"]].map(([k,t])=>`<button data-dw="${k}" class="${dq.where===k?"on":""}">${t}</button>`).join("")}</div>
        <label class="chk"><input type="checkbox" id="dunsold"${dq.unsold?" checked":""}> Show dishes not sold</label>
        <button class="btn ghost" id="dcopy">Copy list</button>
      </div><div id="dtable"></div></section>
    </div>`;
  }else if(st.view==="sales"){
    h+=`<div class="grid">
      ${card("c6","Best selling food",bars(D.food.slice(0,12).map(dish),v=>v))}
      ${card("c6","Best selling drinks",bars(D.drink.slice(0,12).map(dish),v=>v))}
      ${card("c6","Sales by waiter",bars(Object.entries(R.byW).sort((a,b)=>b[1]-a[1]),money))}
      ${card("c6","Discounts by reason",bars(Object.entries(R.discBy).sort((a,b)=>b[1]-a[1]),money),esc(money(R.discTotal)))}
      ${st.kind==="month"?card("c6","Weekdays",bars(D.wk.map(x=>[x.n,x.v,money(x.v),x.c?"avg "+money0(x.v/x.c):""]),money)):""}
      ${card("c6","Sold least",bars(D.least.map(dish),v=>v))}
      ${card(st.kind==="month"?"c12":"c6","Voids",rows(R.voids.map(x=>[x.q+"× "+x.n+" · "+x.label,money(x.v),[x.r,x.by].filter(Boolean).join(" · ")])),esc(money(R.voidTotal)))}
      ${st.kind!=="day"?card("c12","Food not sold at all",D.notSold.length?`<div class="tags">${D.notSold.map(n=>`<span>${esc(n)}</span>`).join("")}</div>`:empty("Every dish sold at least once.")):""}
    </div>`;
  }else{
    const sr=Object.entries(R.staffH).sort((a,b)=>b[1]-a[1]);
    h+=`<div class="grid">
      ${card("c6","Staff hours",sr.length?rows(sr.map(([id,ms])=>[R.names[id]||"Unknown",hm(ms)]).concat([["Total",hm(R.labour)],["Sales per staff hour",R.labour>=30*60000?money(R.sales/(R.labour/3600e3)):"—"]])):empty("Nobody clocked in."))}
      ${card("c6","Bookings",rows([["Bookings",String(R.bk.length)],["Guests booked",String(R.bGuests)],["Confirmed / pending",R.bConf+" / "+(R.bk.length-R.bConf)],
        ["No-shows / cancelled",R.noShows+" / "+R.cancels],["Walk-outs (left without ordering)",String(R.walkouts)]]))}
      ${card("c6","Kitchen",rows([["Orders served",String(R.served.length)],["Average time, sent to served",R.served.length?mins(R.avgKitchen):"—"],
        ["Slowest order",R.slowest?R.slowest.label+" · "+mins(R.slowest.tSrv-R.slowest.createdAt):"—"]]))}
      ${card("c6","Takeaways and walk-ups",rows([["Takeaway orders",String(R.takeaways)],["Bar walk-up sales",money(R.byW["Bar walk-up"]||0)],["QR orders (customers' phones)",money(R.byW["QR (customers)"]||0)]]))}
    </div>`;
  }
  h+=`<p class="muted" style="margin-top:18px;font-size:13px">Figures use the same maths as the till's End of Day Report. Training orders are left out. Customer details are only loaded on the Customers screen.</p>`;
  $("view").innerHTML=h;
  if(st.view==="dishes")wireDishes();
  if(st.view==="overview"&&$("insStrip"))loadInsights();
}

// ---------- Insights: what the figures mean (worked out in js/insights.js) ----------
const ins={h:null,today:null,todayAt:0,busy:false,err:"",tried:0,prep:0};
const TONE={bad:"Act now",warn:"Look into this",good:"Good news",info:"Good to know"};
// today's orders: taken from the figures already on screen when they include today, otherwise fetched
function insToday(){const t=RP.todayKey(),D=st.data;
  if(D&&D.s<=t&&D.e>=t)return IN.digest(D.R.all.filter(x=>x.date===t),[],[]);
  return ins.h&&ins.h.today===t?ins.today:null}
function insThink(){return ins.h&&ins.h.today===RP.todayKey()?IN.think(ins.h,insToday(),Date.now()):null}
async function loadInsights(force){
  const t=RP.todayKey(),D=st.data,covered=D&&D.s<=t&&D.e>=t;
  const old=!ins.h||ins.h.today!==t||Date.now()-ins.h.at>1800000,oldToday=!covered&&(!ins.today||Date.now()-ins.todayAt>120000);
  if(ins.busy||!(force||old||st.view==="insights"&&oldToday)||(!force&&ins.err&&Date.now()-ins.tried<60000))return;
  ins.busy=true;ins.tried=Date.now();
  try{
    if(force||old)ins.h=await IN.load(DB,(i,n)=>{const el=$("insload");if(el)el.textContent=`Learning your usual days… ${Math.round(i/n*100)}%`});
    if(!covered){const tk=await DB.tickets(t,t);ins.today=IN.digest(tk.map(RP.cleanTicket).filter(Boolean),[],[]);ins.todayAt=Date.now()}
    ins.err="";
  }catch(e){if(e.status===401){ins.busy=false;showSignin("Please sign in again.");return}ins.err="Couldn't work out the insights. Check the internet and try again."}
  ins.busy=false;if($("app").hidden)return;
  if(st.view==="insights")renderInsights();else if($("insStrip"))$("insStrip").innerHTML=insStrip();
}
const tip=x=>`<div class="tip ${x.tone}"><span class="tg">${TONE[x.tone]}</span><div><b>${esc(x.title)}</b><small>${esc(x.why)}</small></div>${x.view?`<button class="link" data-go="${x.view}">See it</button>`:""}</div>`;
document.addEventListener("click",e=>{const b=e.target.closest("[data-go]");if(!b)return;
  // these pointers are about the last 7 days, so open a period that shows them
  if(["sales","staff"].includes(b.dataset.go)){st.kind="week";st.key=RP.addDays(RP.todayKey(),-1);st.view=b.dataset.go;saveUi();load();return}
  st.view=b.dataset.go;saveUi();render()});
function insDot(A){$("insDot").hidden=!A.list.some(x=>x.tone==="bad")}
function insStrip(){
  const A=insThink();if(!A)return `<section class="card strip"><p class="empty" id="insload">${esc(ins.err||"Learning your usual days…")}</p></section>`;
  insDot(A);const P=A.pace,top=A.list.filter(x=>x.tone!=="info").slice(0,3);
  return `<section class="card strip"><h3>Insights<span class="r"><button class="link" data-go="insights">See all</button></span></h3>
    ${P&&P.likely!=null&&!IN.special(RP.todayKey())&&!P.done?`<p class="say">Today should finish around <b>${esc(money0(P.likely))}</b> in sales. A usual ${esc(new Date(RP.todayKey()+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long"}))} takes ${esc(money0(P.u.v))}.</p>`:""}
    ${top.length?top.map(tip).join(""):`<p class="empty">${A.traded<14?"Still learning what's usual. Pointers appear after a few weeks of trading.":"Nothing needs your attention."}</p>`}</section>`}
function renderInsights(){
  loadInsights();
  const A=insThink();
  if(!A){$("view").innerHTML=ins.err?`<p class="banner">${esc(ins.err)}</p><button class="btn ghost" id="insretry">Try again</button>`:`<p class="loading" id="insload">Learning your usual days…</p>`;
    if($("insretry"))$("insretry").onclick=()=>{ins.err="";loadInsights(true);renderInsights()};return}
  insDot(A);
  const t=RP.todayKey(),P=A.pace,day=new Date(t+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long"}),sp=IN.special(t);
  $("stamp").textContent="Based on "+A.traded+" trading days";
  const range=u=>money0(u.lo)+" to "+money0(u.hi);
  let today;
  if(!P)today=kpi("c6 hero","Today so far","…","");
  else today=kpi("c6 hero","Sales today so far",esc(money0(P.sofar)),P.by!=null?esc(P.early?`A usual ${day} takes ${money0(P.u.v)} over the whole day`:`${P.sofar>=P.by?money0(P.sofar-P.by)+" ahead of":money0(P.by-P.sofar)+" behind"} a usual ${day} at this time`):esc(P.u.closed?`You're usually closed on ${day}s`:`Not enough ${day}s yet to compare`))
    +(P.likely!=null?kpi("c6",P.done?"A usual "+day:"Likely by the end of today",esc(money0(P.done?P.u.v:P.likely)),esc(P.done?"usually between "+range(P.u):"usually between "+money0(P.lo)+" and "+money0(P.hi))+(sp?" · "+esc(sp.name)+", so this is a rough guess":"")):kpi("c6","Likely by the end of today","—","needs at least 3 past "+esc(day)+"s"));
  const pk=RP.addDays(t,ins.prep),pr=IN.prep(ins.h,pk),pd=new Date(pk+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long"});
  const max=Math.max(1,...A.heat.rows.flatMap(r=>r.cells));
  const mv=(l,none)=>A.moves?l.length?rows(l.map(d=>[d.n,d.q+" sold","usually about "+Math.round(d.u)+" a week"])):empty(none):empty("Needs 3 weeks of trading first.");
  const hl=h=>String(h%24).padStart(2,"0");
  $("view").innerHTML=`${ins.err?`<p class="banner">${esc(ins.err)}</p>`:""}<div class="grid">${today}
    ${card("c12","What to know",A.list.length?A.list.map(tip).join(""):empty(A.traded<14?"Still learning what's usual. Pointers appear after a few weeks of trading.":"Nothing needs your attention."))}
    ${card("c6","The next 7 days",`<div class="scroll"><table class="dt"><thead><tr><th>Day</th><th class="n">Usual sales</th><th class="n">Booked</th></tr></thead><tbody>${A.ahead.map(x=>`<tr><td>${esc(new Date(x.k+"T12:00:00").toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"}))}${x.special?`<small>${esc(x.special.name)}${x.special.big?", may not be a usual day":""}</small>`:""}</td><td class="n"><b>${x.u.v!=null?esc(money0(x.u.v)):x.u.closed?"Usually closed":"—"}</b>${x.u.v!=null?`<small>${esc(range(x.u))}</small>`:""}</td><td class="n">${x.guests?x.guests+(x.guests===1?" guest":" guests"):"—"}${x.bookings?`<small>${x.bookings+(x.bookings===1?" booking":" bookings")}</small>`:""}</td></tr>`).join("")}</tbody></table></div>
      ${A.acc?`<p class="muted dnote">Over the last 4 weeks, the usual figure was typically ${Math.round(A.acc.off*100)}% off the real one.</p>`:""}`)}
    ${card("c6","Likely to sell, for prep",pr.rows.length?rows(pr.rows.map(x=>[x.n,"about "+Math.round(x.q),"most on one day: "+x.max]))+`<p class="muted dnote">Average of your last ${pr.n} ${esc(pd)}s.</p>`:empty(`Needs at least 3 past ${pd}s.`),
      `<span class="seg sm" role="group" aria-label="Prep for">${["Today","Tomorrow"].map((x,i)=>`<button data-prep="${i}" class="${ins.prep===i?"on":""}">${x}</button>`).join("")}</span>`)}
    ${card("c6","Selling more than usual",A.moves?mv(A.moves.up,"Nothing stands out."):mv([]),"last 7 days")}
    ${card("c6","Selling less than usual",A.moves?mv(A.moves.down,"Nothing stands out."):mv([]),"last 7 days")}
    ${card("c12","When you're busy",A.heat.hours.length?`<div class="scroll"><table class="heat"><thead><tr><th></th>${A.heat.hours.map(h=>`<th>${hl(h)}</th>`).join("")}</tr></thead><tbody>${A.heat.rows.filter(r=>r.n).map(r=>`<tr><th>${r.name}</th>${r.cells.map((v,i)=>`<td style="--h:${Math.round(v/max*70)}%" title="${esc(r.name+" "+hl(A.heat.hours[i])+":00, average "+money0(v))}">${v>=1?Math.round(v):""}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="muted dnote">Average sales in £ for each hour orders were sent. Darker means busier.</p>`:empty("Nothing yet."))}
    ${card("c6","Dates coming up",A.dates.length?rows(A.dates.map(d=>[d.name,d.in===0?"today":d.in===1?"tomorrow":"in "+d.in+" days",new Date(d.k+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})])):empty("None in the next 60 days."))}
    ${card("c6","On the menu but not ordered",A.idle?A.idle.length?`<div class="tags">${A.idle.slice(0,40).map(n=>`<span>${esc(n)}</span>`).join("")}</div>${A.idle.length>40?`<p class="muted dnote">And ${A.idle.length-40} more.</p>`:""}`:empty("Everything on the menu has sold."):empty("Needs 4 weeks of trading first."),A.idle?`last ${Math.round(A.span/7)} weeks`:"")}
  </div>
  <p class="muted" style="margin-top:18px;font-size:13px">"Usual" is the middle value for the same weekday over the last 8 weeks. Closed days and special days such as Christmas are left out. Sales are after discounts and include bills not paid yet, so they can differ from takings. These are estimates from your own past orders, not promises.</p>`;
  document.querySelectorAll("[data-prep]").forEach(b=>b.addEventListener("click",()=>{ins.prep=+b.dataset.prep;renderInsights()}));
}
// keep "so far today" moving while the screen is open
setInterval(()=>{if(!document.hidden&&DB.email()&&st.view==="insights"&&!$("app").hidden)renderInsights()},120000);

// ---------- All time: every menu item, most to least ordered ----------
const at={data:null,busy:false,at:0,text:"",show:"all"};
async function loadAllTime(fresh){
  if(at.busy)return;at.busy=true;
  if(!at.data)$("view").innerHTML=`<p class="loading" id="atload">Counting every order since the till started…</p>`;
  try{at.data=await RP.loadAllTime(DB,(i,n)=>{const el=$("atload");if(el)el.textContent=`Counting every order since the till started… ${Math.round(i/n*100)}%`},fresh);at.at=Date.now();$("msg").hidden=true}
  catch(e){if(e.status===401){at.busy=false;showSignin("Please sign in again.");return}banner("Couldn't load the all-time figures. Check the internet and try again.")}
  at.busy=false;if(st.view==="alltime")renderAllTime();
}
function renderAllTime(){
  const A=at.data;
  if(!A){loadAllTime(false);return}
  if(Date.now()-at.at>120000&&!at.busy)loadAllTime(false);   // today's orders move on: recount today (past days are kept)
  const dishes=A.rows.filter(r=>!r.addon&&!/^Sauce:/i.test(r.n));
  const sold=dishes.filter(r=>r.q>0),never=dishes.filter(r=>r.onMenu&&r.q===0);
  const totQ=A.rows.reduce((a,r)=>a+r.q,0);
  const fmtD=k=>k?new Date(k+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"}):"—";
  const best=l=>l.find(r=>r.q>0);const bf=best(dishes.filter(r=>!r.bar)),bd=best(dishes.filter(r=>r.bar));
  $("view").innerHTML=`<div class="top"><h1 class="ath">All time</h1><span class="muted">Every order since ${esc(fmtD(A.first))}, counted up to now. It keeps adding up and never resets.</span></div>
    <div class="grid">
      ${kpi("c3","Items ordered, all time",totQ.toLocaleString("en-GB"),A.days+" days of trading")}
      ${kpi("c3","Best selling food",bf?esc(bf.q.toLocaleString("en-GB")):"—",bf?esc(bf.n):"")}
      ${kpi("c3","Best selling drink",bd?esc(bd.q.toLocaleString("en-GB")):"—",bd?esc(bd.n):"")}
      ${kpi("c3","Never ordered",never.length,"menu items still at 0")}
      <section class="card c12"><div class="dbar">
        <input id="asearch" type="search" placeholder="Find a dish or drink" value="${esc(at.text)}" aria-label="Find a dish or drink">
        <div class="seg" role="group" aria-label="Show">${[["all","Everything"],["food","Food"],["drink","Drinks"]].map(([k,t])=>`<button data-as="${k}" class="${at.show===k?"on":""}">${t}</button>`).join("")}</div>
        <button class="btn ghost" id="acopy">Copy list</button>
      </div><div id="atable"></div>
      <p class="muted" style="font-size:13px;margin:10px 0 0">Ranked by how many were ordered. English names and extra large are counted with the dish. Dishes inside deals count too. Voided items and training orders don't.
      ${A.saved?"Finished days are saved on this device, so they stay counted even if old orders are ever cleared from the till.":"This device couldn't save the totals, so they'll be counted again next time."}
      <button class="link" id="arecount">Count everything again</button></p></section>
    </div>`;
  drawAllTime();
  $("asearch").addEventListener("input",e=>{at.text=e.target.value;drawAllTime()});
  document.querySelectorAll("[data-as]").forEach(b=>b.addEventListener("click",()=>{at.show=b.dataset.as;document.querySelectorAll("[data-as]").forEach(x=>x.classList.toggle("on",x===b));drawAllTime()}));
  $("arecount").addEventListener("click",()=>{at.data=null;loadAllTime(true)});
  $("acopy").addEventListener("click",async()=>{const t=["Rank\tDish\tSection\tOrdered\tTakeaway\tSales"];atRows().forEach((r,i)=>t.push([r.rank,r.n,r.cat,r.q,r.tk,r.v.toFixed(2)].join("\t")));
    try{await navigator.clipboard.writeText(t.join("\n"));$("acopy").textContent="Copied ✓"}catch(_){$("acopy").textContent="Couldn't copy"}
    setTimeout(()=>{const b=$("acopy");if(b)b.textContent="Copy list"},2000)});
}
function atRows(){const q=at.text.trim().toLowerCase();let rank=0,prev=null;
  return at.data.rows.map(r=>{if(r.q!==prev){rank++;prev=r.q}return Object.assign({},r,{rank})})
    .filter(r=>(at.show==="all"||(at.show==="drink")===r.bar)&&(!q||r.n.toLowerCase().includes(q)||(r.en||"").toLowerCase().includes(q)))}
function drawAllTime(){const el=$("atable");if(!el)return;const list=atRows();
  if(!list.length){el.innerHTML=`<p class="empty" style="padding:14px 0">Nothing matches that.</p>`;return}
  el.innerHTML=`<div class="scroll"><table class="dt"><thead><tr><th class="n">#</th><th>Dish</th><th>Section</th><th class="n">Ordered</th><th class="n">Takeaway</th><th class="n">Sales</th></tr></thead><tbody>
    ${list.map(r=>`<tr class="${r.q?"":"zero"}"><td class="n">${r.rank}</td><td>${esc(r.n)}${r.en&&r.en!==r.n||!r.onMenu?`<small>${esc([r.en&&r.en!==r.n?r.en:"",r.onMenu?"":"not on the menu now"].filter(Boolean).join(" · "))}</small>`:""}</td><td>${esc(r.cat)}</td><td class="n"><b>${r.q.toLocaleString("en-GB")}</b></td><td class="n">${r.tk.toLocaleString("en-GB")}</td><td class="n">${esc(money(r.v))}</td></tr>`).join("")}
  </tbody></table></div>`}

// ---------- Every dish ----------
function dishRows(){
  const D=st.data,q=dq.text.trim().toLowerCase(),all={...D.dishes};
  if(dq.unsold)D.menuDishes.forEach(([cat,list])=>list.forEach(n=>{if(!all[n])all[n]={n,en:EN_OF[n]||"",cat,q:0,v:0,in:0,tk:0,walk:0,xl:0}}));
  const cnt=d=>dq.where==="in"?d.in:dq.where==="tk"?d.tk:d.q;
  const list=Object.values(all).filter(d=>(!q||d.n.toLowerCase().includes(q)||(d.en||"").toLowerCase().includes(q))&&(dq.unsold||cnt(d)>0));
  const order=[...D.sections,...new Set(list.map(d=>d.cat).filter(c=>!D.sections.includes(c)))];
  return order.map(cat=>[cat,list.filter(d=>d.cat===cat).sort((a,b)=>cnt(b)-cnt(a)||b.v-a.v||a.n.localeCompare(b.n))]).filter(([,l])=>l.length);
}
function drawDishes(){
  const groups=dishRows(),el=$("dtable");if(!el)return;
  if(!groups.length){el.innerHTML=`<p class="empty" style="padding:14px 0">${dq.text?"No dish matches that.":"Nothing sold yet."}</p>`;return}
  const tot=l=>l.reduce((a,d)=>({q:a.q+d.q,in:a.in+d.in,tk:a.tk+d.tk,walk:a.walk+d.walk,v:a.v+d.v}),{q:0,in:0,tk:0,walk:0,v:0});
  el.innerHTML=`<div class="scroll"><table class="dt"><thead><tr><th>Dish</th><th class="n">Sold</th><th class="n">Eat-in</th><th class="n">Takeaway</th><th class="n">Bar walk-up</th><th class="n">Sales</th></tr></thead>
    ${groups.map(([cat,l])=>{const t=tot(l);return `<tbody><tr class="sec"><th>${esc(cat)}</th><th class="n">${t.q}</th><th class="n">${t.in}</th><th class="n">${t.tk}</th><th class="n">${t.walk||""}</th><th class="n">${esc(money(t.v))}</th></tr>
      ${l.map(d=>`<tr class="${d.q?"":"zero"}"><td>${esc(d.n)}${d.en&&d.en!==d.n||d.xl?`<small>${esc([d.en&&d.en!==d.n?d.en:"",d.xl?"incl. "+d.xl+" extra large":""].filter(Boolean).join(" · "))}</small>`:""}</td><td class="n"><b>${d.q}</b></td><td class="n">${d.in}</td><td class="n">${d.tk}</td><td class="n">${d.walk||""}</td><td class="n">${esc(money(d.v))}</td></tr>`).join("")}</tbody>`}).join("")}
  </table></div><p class="muted" style="font-size:13px;margin:10px 0 0">Dishes inside a deal are counted too, usually at £0, because the deal price sits on the deal's own line. Voided items aren't counted. Sales are before bill discounts.</p>`;
}
function wireDishes(){
  drawDishes();
  $("dsearch").addEventListener("input",e=>{dq.text=e.target.value;drawDishes()});
  $("dunsold").addEventListener("change",e=>{dq.unsold=e.target.checked;drawDishes()});
  document.querySelectorAll("[data-dw]").forEach(b=>b.addEventListener("click",()=>{dq.where=b.dataset.dw;document.querySelectorAll("[data-dw]").forEach(x=>x.classList.toggle("on",x===b));drawDishes()}));
  $("dcopy").addEventListener("click",async()=>{const t=[label(),"Dish\tSold\tEat-in\tTakeaway\tBar walk-up\tSales"];
    dishRows().forEach(([cat,l])=>{t.push("",cat);l.forEach(d=>t.push([d.n,d.q,d.in,d.tk,d.walk,d.v.toFixed(2)].join("\t")))});
    try{await navigator.clipboard.writeText(t.join("\n"));$("dcopy").textContent="Copied ✓"}catch(_){$("dcopy").textContent="Couldn't copy"}
    setTimeout(()=>{const b=$("dcopy");if(b)b.textContent="Copy list"},2000)});
}

// ---------- Devices: printers, till computer, tablets ----------
// Same rules as the till's printer lights: printers check in once a minute, the computer every 2 minutes.
const PRN_STALE=180000,HUB_STALE=330000,TAB_STALE=180000;
const dv={data:null,err:"",busy:false};
const ago=ms=>{const m=Math.round(ms/60000);if(m<1)return "just now";if(m<60)return m+" min ago";const h=Math.round(m/60);if(h<48)return h+" h ago";return Math.round(h/24)+" days ago"};
const clock=t=>{const d=new Date(t),today=new Date().toDateString()===d.toDateString();
  return (today?"":d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})+" ")+d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})};
const PRN_NAME={kitchen:"Kitchen printer",bar:"Bar printer",till:"Till (receipt) printer"};
const TAB_MODE={manager:"Manager",waiter:"Waiter",kitchen:"Kitchen",bar:"Bar",till:"Till",floor:"Floor"};
// -> [colour, short state, line under it]
function prnLight(p){if(!p)return ["grey","Never checked in","No tablet or computer has printed for this station yet."];
  const age=Date.now()-(+p.at||0),last="Last check-in "+ago(age);
  if(p.off)return ["red","Printing switched off",(p.msg&&p.msg!=="Printing switched off"?p.msg+" · ":"")+clock(+p.at||0)];
  if(age>PRN_STALE)return ["red","Not heard from","Last check-in "+ago(age)+". Check the printer tablet or computer is on and its printing app is open."];
  if(p.down)return ["red","Printer off or out of range",(p.msg||"Is the printer switched on?")+" · "+last];
  if(p.ok===false)return ["amber","Last print failed",(p.msg||"Check paper and power")+" · "+last];
  return ["green","On, printing OK",last]}
function hubLight(h){if(!h||!(+h.at||+h.off))return ["grey","Never checked in","The till computer's Trattoria 57 app hasn't reported in yet."];
  const at=+h.at||0,off=+h.off||0;
  if(!at&&off)return ["red","App closed or computer off","Shut down at "+clock(off)];
  const age=Date.now()-at;
  if(age>HUB_STALE)return ["red","Not heard from","Last check-in "+ago(age)+". Check the computer is on and connected to the internet."];
  return ["green","On and connected","Last check-in "+ago(age)]}
function tabLight(t){const age=Date.now()-(+t.at||0);
  if(t.off)return ["red","App closed",clock(+t.at||0)];
  if(age>TAB_STALE)return ["red","Not heard from","Last seen "+clock(+t.at||0)+" ("+ago(age)+")"];
  return ["green","On and connected","Last check-in "+ago(age)]}
const dev=(name,sub,[c,state,line])=>`<div class="dev"><i class="lt ${c}" aria-hidden="true"></i><div><b>${esc(name)}</b>${sub?`<small>${esc(sub)}</small>`:""}</div><div class="ds"><span class="st ${c}">${esc(state)}</span><small>${esc(line)}</small></div></div>`;
function renderDevices(){
  const el=$("view"),D=dv.data;
  if(!D){el.innerHTML=dv.err?`<p class="banner">${esc(dv.err)}</p>`:`<p class="loading">Checking devices…</p>`;if(!dv.busy)loadDevices();return}
  $("stamp").textContent="Checked "+new Date(D.loadedAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  const P={};D.printers.forEach(p=>P[p.id]=p);
  const prn=["kitchen","bar","till"].filter(k=>P[k]||k!=="till").map(k=>[k,P[k],prnLight(P[k])]);
  const hub=hubLight(D.hub);
  const tabs=(D.tablets||[]).filter(t=>Date.now()-(+t.at||0)<7*864e5).map(t=>[t,tabLight(t)]).sort((a,b)=>(a[0].name||a[0].id).localeCompare(b[0].name||b[0].id));
  const all=[...prn.map(x=>x[2]),hub,...tabs.map(x=>x[1])],bad=all.filter(x=>x[0]==="red"||x[0]==="amber").length;
  const dot=$("devDot");if(dot)dot.hidden=!bad;
  let tabBody;
  if(D.tablets===null||!tabs.length)tabBody=`<p class="empty">The tablets don't report in yet. Once the till app has its tablet check-in (version 72 or newer), each tablet shows here with a green or red light. A device not seen for a week drops off the list.</p>`;
  else tabBody=tabs.map(([t,l])=>dev(t.name||"Tablet "+t.id.slice(0,4),[TAB_MODE[t.mode]||t.mode,t.ver?"app v"+t.ver:""].filter(Boolean).join(" · "),l)).join("");
  el.innerHTML=`<div class="grid">
    ${kpi("c12 "+(bad?"warn":"hero"),"Devices",bad?esc(bad+" "+(bad===1?"needs":"need")+" a look"):"All OK",esc(`${prn.length} printers · the till computer${tabs.length?" · "+tabs.length+" "+(tabs.length===1?"tablet":"tablets"):""} · checks again every 30 seconds`))}
    ${card("c6","Printers",prn.map(([k,p,l])=>dev(PRN_NAME[k],p?[p.dev?"printed by "+p.dev:"",p.paper,+p.copies>1?p.copies+" copies of each order":""].filter(Boolean).join(" · "):"",l)).join(""))}
    ${card("c6","Main computer",dev(D.hub&&D.hub.name?D.hub.name:"Till computer","Trattoria 57 for Windows",hub)+
      `<p class="muted dnote">Green means the computer is on, the Trattoria 57 app is running and it can reach the internet.</p>`)}
    ${card("c12","Tablets",tabBody)}
  </div>
  <p class="muted" style="margin-top:18px;font-size:13px">These are the same check-ins as the printer lights on the till. A printer shows green when the tablet or computer that prints for it can reach it. If nothing at all shows here but the till's lights are working, run the updated <code>supabase/dashboard-readonly.sql</code> once.</p>`;
}
async function loadDevices(){
  if(dv.busy)return;dv.busy=true;
  try{const d=await DB.devices();d.loadedAt=Date.now();dv.data=d;dv.err=""}
  catch(e){if(e.status===401){dv.busy=false;showSignin("Please sign in again.");return}
    if(!dv.data)dv.err="Couldn't check the devices. Check the internet. It'll try again in 30 seconds."}
  finally{dv.busy=false}
  if(st.view==="devices"&&!$("app").hidden)renderDevices();
}
// every 30s while the Devices screen is open; every 5 min otherwise, so the red dot on "Devices" stays right
setInterval(()=>{if(document.hidden||!DB.email())return;
  if(st.view==="devices"||!dv.data||Date.now()-dv.data.loadedAt>300000)loadDevices()},30000);

// ---------- Customers ----------
// Built from three things the till already saves:
//  * every booking's lead guest (name, phone, email): how often they book, come, don't show or cancel
//  * every takeaway order with a name or phone, from the website or taken on the till: how often and how much
//  * the guest profiles (one per phone number): eat-in spend, favourites, birthday, offers agreement
// Records that share a phone number OR an email are the same customer.
// Offers: mkt true = agreed, false = said no or asked to stop, missing = not asked yet.
const cq={text:"",show:"all",sort:"times",open:""};
const cs={list:null,err:"",loading:false,hint:"",at:0};
const DAY=864e5;
const normPh=p=>{const d=String(p||"").replace(/\D/g,"");return d.length>=7?d.slice(-10):""};
const normEm=e=>{const v=String(e||"").trim().toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)?v:""};
const mobile=p=>{const d=String(p||"").replace(/\D/g,"");return /^(?:44|0)?7\d{9}$/.test(d)};
const agoDay=k=>{if(!k)return "";const n=Math.round((new Date(RP.todayKey()+"T12:00:00")-new Date(k+"T12:00:00"))/DAY);
  return n<0?"booked ahead":n===0?"today":n===1?"yesterday":n<60?n+" days ago":Math.round(n/30)+" months ago"};
const bdTxt=b=>b?b.slice(3)+"/"+b.slice(0,2):"";
function bdIn(b){if(!b)return 999;const t=new Date(RP.todayKey()+"T12:00:00"),y=t.getFullYear();let d=new Date(y,+b.slice(0,2)-1,+b.slice(3),12);if(d<t)d=new Date(y+1,+b.slice(0,2)-1,+b.slice(3),12);return Math.round((d-t)/DAY)}
const offerTag=c=>c.mkt==="yes"?`<span class="tag ok">Agreed</span>`:c.mkt==="no"?`<span class="tag no">Said no</span>`:`<span class="tag">Not asked</span>`;
const isDay=k=>typeof k==="string"&&/^\d{4}-\d\d-\d\d$/.test(k);

// join everything into customers
function buildCustomers(guests,tickets,bookers){
  const parent={};const find=k=>{while(parent[k]!==k){parent[k]=parent[parent[k]];k=parent[k]}return k};
  const link=keys=>{keys=keys.filter(Boolean);keys.forEach(k=>{if(!(k in parent))parent[k]=k});for(let i=1;i<keys.length;i++){const a=find(keys[0]),b=find(keys[i]);if(a!==b)parent[b]=a}return keys[0]};
  const keysOf=(ph,em)=>[normPh(ph)&&"p:"+normPh(ph),normEm(em)&&"e:"+normEm(em)];
  const recs=[];
  guests.forEach(g=>{const k=link(keysOf(g.phone||g.id,g.email));if(k)recs.push({k,t:"g",g})});
  // a takeaway order can be more than one ticket (kitchen and bar): same day and number
  const orders={};
  tickets.forEach(t=>{if(t.rejected||!isDay(t.date))return;const id=t.date+"_"+(t.pno||t.id);const o=orders[id]||(orders[id]={day:t.date,pno:t.pno||0,name:"",phone:"",web:false,total:0,items:{}});
    o.name=o.name||String(t.pname||"").trim();o.phone=o.phone||String(t.pphone||"").trim();o.web=o.web||!!t.web;
    (Array.isArray(t.items)?t.items:[]).forEach(x=>{if(!x||x.v||!x.n)return;const q=Math.max(1,Math.floor(+x.q)||1);o.total+=q*(Math.max(0,+x.p||0));o.items[x.n]=(o.items[x.n]||0)+q});
    o.total-=Math.max(0,+t.discAmt||0)});
  Object.values(orders).forEach(o=>{const k=link(keysOf(o.phone,""));if(k)recs.push({k,t:"o",o})});
  bookers.forEach(b=>{const k=link(keysOf(b.phone,b.email));if(k)recs.push({k,t:"b",b})});
  const groups={};recs.forEach(r=>{const k=find(r.k);(groups[k]=groups[k]||[]).push(r)});
  const t=RP.todayKey();
  return Object.entries(groups).map(([id,rs])=>{
    const G=rs.filter(r=>r.t==="g").map(r=>r.g),O=rs.filter(r=>r.t==="o").map(r=>r.o).sort((a,b)=>b.day.localeCompare(a.day)||b.pno-a.pno),
      B=rs.filter(r=>r.t==="b").map(r=>r.b).sort((a,b)=>b.day.localeCompare(a.day));
    const phones=[...new Map([...G.map(g=>g.phone||g.id),...O.map(o=>o.phone),...B.map(b=>b.phone)].filter(p=>normPh(p)).map(p=>[normPh(p),String(p).trim()])).values()];
    const emails=[...new Set([...G.map(g=>g.email),...B.map(b=>b.email)].map(normEm).filter(Boolean))];
    // newest name wins: profile first (staff may have corrected it), then latest booking or order
    const name=String((G.find(g=>g.name)||{}).name||[...B.map(b=>({d:b.day,n:b.name})),...O.map(o=>({d:o.day,n:o.name}))].filter(x=>x.n).sort((a,b)=>b.d.localeCompare(a.d)).map(x=>x.n)[0]||"").trim();
    // bookings
    const bk=B.length,came=B.filter(b=>b.done).length,noshow=B.filter(b=>b.status==="noshow").length,cancelled=B.filter(b=>b.status==="cancelled").length;
    const ahead=B.filter(b=>!b.done&&b.day>=t&&b.status!=="noshow"&&b.status!=="cancelled").length;
    const visits=Math.max(came,G.reduce((a,g)=>a+Math.max(0,+g.visits||0),0));
    const eatSpend=G.reduce((a,g)=>a+(+g.spend||0),0);
    // takeaways: the orders themselves; the profiles' website count covers any that were cleared from the till
    const pTa=G.reduce((a,g)=>a+Math.max(0,+g.ta||0),0),pTaSpend=G.reduce((a,g)=>a+(+g.taSpend||0),0);
    const oSpend=O.reduce((a,o)=>a+o.total,0),tillOnly=O.filter(o=>!o.web);
    const webOrders=O.length-tillOnly.length;
    const ta=Math.max(O.length,pTa+tillOnly.length);
    const taSpend=webOrders>=pTa?oSpend:pTaSpend+tillOnly.reduce((a,o)=>a+o.total,0);
    // what they order: profiles (eat-in and website), plus orders the profiles don't know about
    const items={};G.forEach(g=>{if(g.items&&typeof g.items==="object")for(const n in g.items)if(+g.items[n]>0)items[n]=(items[n]||0)+(+g.items[n])});
    (G.length?tillOnly:O).forEach(o=>{for(const n in o.items)items[n]=(items[n]||0)+o.items[n]});
    const bday=(G.find(g=>/^\d\d-\d\d$/.test(g.bday||""))||{}).bday||"";
    const mkt=G.some(g=>g.mkt===false)?"no":G.some(g=>g.mkt===true)?"yes":"";
    const mg=G.find(g=>g.mkt===true)||{};
    const last=[...G.map(g=>g.last),...G.map(g=>g.lastTa),...O.map(o=>o.day),...B.filter(b=>b.done||b.day<=t&&b.status!=="cancelled"&&b.status!=="noshow").map(b=>b.day)].filter(d=>isDay(d)&&d<=t).sort().pop()||"";
    const firstMs=G.map(g=>+g.created||0).filter(Boolean),firstDay=[...O.map(o=>o.day),...B.map(b=>b.day)].sort()[0]||"";
    const kept=Math.max(visits,bk-noshow-cancelled-ahead);
    return {id,name,phone:phones[0]||"",phones,email:emails[0]||"",emails,bday,
      bookings:Math.max(bk,visits),came:visits,noshow,cancelled,ahead,ta,times:kept+ta,eatSpend,taSpend,spend:eatSpend+taSpend,
      items:Object.entries(items).sort((a,b)=>b[1]-a[1]),last,first:firstMs.length?new Date(Math.min(...firstMs)).toISOString().slice(0,10):"",firstDay,
      mkt,mktAt:mg.mktAt||"",mktHow:String(mg.mktHow||""),
      orders:O.slice(0,10),books:B.slice(0,10)};
  }).filter(c=>c.name||c.phone||c.email);
}

// The customer list is pulled from the till once every 3 days (or when Reload is tapped) and kept on this device
// until then, to keep data use low. Signing out deletes it from the device.
const CUST_KEY="t57dash-customers",CUST_EVERY=3*DAY;
function custSaved(){try{const v=JSON.parse(localStorage.getItem(CUST_KEY)||"null");
  if(v&&Array.isArray(v.list)&&v.email===DB.email()&&Date.now()-v.at<CUST_EVERY&&v.at<=Date.now())return v}catch(_){}return null}
async function loadCustomers(force){
  if(cs.loading)return;
  if(!force){const v=custSaved();if(v){cs.list=v.list;cs.at=v.at;cs.err="";cs.hint="";if(st.view==="customers")renderCustomers();return}}
  cs.loading=true;cs.err="";if(!cs.list)$("view").innerHTML=`<p class="loading">Loading customers…</p>`;
  try{const [g,tk,bk]=await Promise.all([DB.guests(force),DB.takeaways(force),DB.bookers(force)]);
    cs.list=buildCustomers(g,tk,bk);cs.at=Date.now();
    try{localStorage.setItem(CUST_KEY,JSON.stringify({at:cs.at,email:DB.email(),list:cs.list}))}catch(_){}
    cs.hint=DB.usingSafeLogin()&&!g.length&&!bk.length?"No customers came through. If you sign in with the dashboard-only login, run the updated supabase/dashboard-readonly.sql once in Supabase (it's safe to run again).":""}
  catch(e){if(e.status===401){cs.loading=false;showSignin("Please sign in again.");return}
    cs.err=e.status===403||/permission|denied|RLS/i.test(e.message||"")?"This login can't read the customer list yet. Run the updated supabase/dashboard-readonly.sql once in Supabase (it's safe to run again).":"Couldn't load customers. Check the internet and try again."}
  cs.loading=false;if(st.view==="customers")renderCustomers();
}
function custRows(){
  const q=cq.text.trim().toLowerCase(),qd=q.replace(/\D/g,""),t=RP.todayKey();
  let l=cs.list.filter(c=>!q||c.name.toLowerCase().includes(q)||c.emails.some(e=>e.includes(q))||(qd.length>=3&&c.phones.some(p=>p.replace(/\D/g,"").includes(qd)))||c.items.some(([n])=>n.toLowerCase().includes(q)));
  if(cq.show==="regular")l=l.filter(c=>c.times>=3);
  else if(cq.show==="offers")l=l.filter(c=>c.mkt==="yes");
  else if(cq.show==="away")l=l.filter(c=>c.last&&c.last<RP.addDays(t,-60));
  else if(cq.show==="bday")l=l.filter(c=>bdIn(c.bday)<=30);
  const by={times:(a,b)=>b.times-a.times||b.spend-a.spend,bookings:(a,b)=>b.bookings-a.bookings||b.came-a.came,ta:(a,b)=>b.ta-a.ta||b.taSpend-a.taSpend,
    spend:(a,b)=>b.spend-a.spend,last:(a,b)=>(b.last||"").localeCompare(a.last||""),name:(a,b)=>(a.name||"~").localeCompare(b.name||"~"),bday:(a,b)=>bdIn(a.bday)-bdIn(b.bday)}[cq.show==="bday"?"bday":cq.sort];
  return l.sort(by);
}
function renderCustomers(){
  if(!cs.list){if(cs.err){$("view").innerHTML=`<p class="banner">${esc(cs.err)}</p><button class="btn ghost" id="cretry">Try again</button>`;$("cretry").onclick=()=>loadCustomers(true)}else loadCustomers();return}
  const L=cs.list,yes=L.filter(c=>c.mkt==="yes");
  const withEmail=L.filter(c=>c.email).length,withMob=L.filter(c=>c.phones.some(mobile)).length,regs=L.filter(c=>c.times>=3).length;
  const top=L.slice().sort((a,b)=>b.times-a.times||b.spend-a.spend).filter(c=>c.times).slice(0,8);
  const bds=L.filter(c=>bdIn(c.bday)<=14).sort((a,b)=>bdIn(a.bday)-bdIn(b.bday)).slice(0,8);
  const how=c=>[c.came?c.came+" eat-in":"",c.ta?c.ta+" takeaway":""].filter(Boolean).join(", ");
  if(!cs.err&&Date.now()-(cs.at||0)>=CUST_EVERY){loadCustomers();return}
  {const nx=Math.max(0,Math.ceil(((cs.at||0)+CUST_EVERY-Date.now())/3600e3));
   $("stamp").textContent=cs.at?"Customers updated "+new Date(cs.at).toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" · next update in "+(nx>=24?Math.round(nx/24)+(Math.round(nx/24)===1?" day":" days"):nx+(nx===1?" hour":" hours")):""}
  $("view").innerHTML=`${cs.err||cs.hint?`<p class="banner">${esc(cs.err||cs.hint)}</p>`:""}<div class="grid">
    ${kpi("c3 hero","Customers",L.length,regs+(regs===1?" regular":" regulars")+" (3 or more times)")}
    ${kpi("c3","With an email",withEmail,L.length?Math.round(withEmail/L.length*100)+"% of customers":"")}
    ${kpi("c3","With a mobile number",withMob,L.length?Math.round(withMob/L.length*100)+"% of customers":"")}
    ${kpi("c3","Agreed to offers",yes.length,yes.length?"you can send these offers":"nobody has been asked yet")}
    ${card("c6","Best customers",top.length?bars(top.map(c=>[c.name||c.phone||c.email,c.times,c.times+"× · "+money0(c.spend),how(c)]),v=>v):empty("Nobody has come back yet."))}
    ${card("c6","Birthdays in the next 2 weeks",bds.length?rows(bds.map(c=>{const n=bdIn(c.bday);return [c.name||c.phone,n===0?"today":n===1?"tomorrow":"in "+n+" days",bdTxt(c.bday)+(c.mkt==="yes"?" · agreed to offers":"")]})):empty("No birthdays saved in the next 2 weeks."))}
    <section class="card c12"><div class="dbar">
      <input id="csearch" type="search" placeholder="Find a name, phone, email or dish" value="${esc(cq.text)}" aria-label="Find a customer">
      <div class="seg" role="group" aria-label="Show">${[["all","Everyone"],["regular","Regulars"],["offers","Agreed to offers"],["away","Not been for 2 months"],["bday","Birthdays"]].map(([k,x])=>`<button data-cs="${k}" class="${cq.show===k?"on":""}">${x}</button>`).join("")}</div>
      <label class="sel">Sort <select id="csort">${[["times","Most times"],["bookings","Most bookings"],["ta","Most takeaways"],["spend","Most spent"],["last","Last time in"],["name","Name"]].map(([k,x])=>`<option value="${k}"${cq.sort===k?" selected":""}>${x}</option>`).join("")}</select></label>
      <button class="btn ghost" id="ccopy">Copy offers list</button>
      <button class="btn ghost" id="cload" title="Pull the latest customers from the till now">Update now</button>
    </div><div id="ctable"></div></section>
    ${card("c12","Sending offers: the rules",`<ul class="rules">
      <li><b>Copy offers list</b> copies only the customers who agreed to offers (name, email, mobile), ready to paste into your email or text service.</li>
      <li>Only send offers to people marked <b>Agreed</b>. A phone number or email given for a booking or takeaway isn't permission to send offers on its own (UK GDPR and PECR rules).</li>
      <li>Every email or text needs an easy way to stop, such as "Reply STOP" or an unsubscribe link. When someone asks to stop, take them off the list straight away.</li>
      <li>Booking and order messages (confirmations, "your order is ready") are fine without agreeing, as long as they contain no offers.</li></ul>`)}
  </div>`;
  drawCustomers();wireCustomers();
}
function drawCustomers(){
  const el=$("ctable");if(!el)return;const l=custRows();
  if(!cs.list.length){el.innerHTML=`<p class="empty" style="padding:14px 0">No customers saved yet. They appear here as soon as someone books or orders a takeaway with their phone number or email, on the website or on the till.</p>`;return}
  if(!l.length){el.innerHTML=`<p class="empty" style="padding:14px 0">Nobody matches that.</p>`;return}
  const shown=l.slice(0,300);
  const bkCell=c=>c.bookings?`<b>${c.bookings}</b><small>${esc([c.came?c.came+" came":"",c.ahead?c.ahead+" coming":"",c.noshow?c.noshow+" no-show":"",c.cancelled?c.cancelled+" cancelled":""].filter(Boolean).join(" · "))}</small>`:(c.came?`<small>${c.came} came</small>`:"0");
  el.innerHTML=`<div class="scroll"><table class="dt ct"><thead><tr><th>Customer</th><th class="n">Bookings</th><th class="n">Takeaways</th><th class="n">Total spent</th><th>Usually has</th><th>Last time</th><th>Offers</th></tr></thead><tbody>
    ${shown.map(c=>`<tr class="cr${cq.open===c.id?" open":""}" data-c="${esc(c.id)}" tabindex="0"><td><b>${esc(c.name||"No name")}</b><small>${esc([c.phones.join(", "),c.emails.join(", ")].filter(Boolean).join(" · "))}</small></td>
      <td class="n bk">${bkCell(c)}</td><td class="n"><b>${c.ta}</b>${c.ta?`<small>${esc(money(c.taSpend))}</small>`:""}</td><td class="n"><b>${esc(money(c.spend))}</b></td>
      <td class="fav">${esc(c.items.slice(0,3).map(x=>x[0]).join(", ")||"—")}</td><td>${c.last?esc(dShort(c.last))+`<small>${esc(agoDay(c.last))}</small>`:"—"}</td><td>${offerTag(c)}</td></tr>
      ${cq.open===c.id?`<tr class="more"><td colspan="7">${custMore(c)}</td></tr>`:""}`).join("")}
  </tbody></table></div><p class="muted" style="font-size:13px;margin:10px 0 0">${l.length>shown.length?"Showing the first 300 of "+l.length+". Search to find others. ":l.length+" "+(l.length===1?"customer":"customers")+". "}Bookings and takeaways with the same phone number or the same email count as one customer. Tap a customer to see everything.</p>`;
}
function custMore(c){
  const it=c.items.slice(0,15);
  const bst={confirmed:"confirmed",pending:"pending",noshow:"no-show",cancelled:"cancelled",walkout:"walked out"};
  return `<div class="cmore"><div><h4>Everything they order</h4>${it.length?`<div class="tags">${it.map(([n,q])=>`<span>${esc(n)} <b>×${+q}</b></span>`).join("")}</div>`:empty("Nothing saved yet.")}
      <h4 style="margin-top:16px">Details</h4>${rows([["Bookings",c.bookings+(c.came?" · came "+c.came:"")+(c.noshow?" · no-show "+c.noshow:"")+(c.cancelled?" · cancelled "+c.cancelled:"")],
      ["Spent eating in",money(c.eatSpend)],["Takeaways",c.ta+" · "+money(c.taSpend)],["Average spend",c.times?money(c.spend/c.times):"—"],["Birthday",bdTxt(c.bday)||"—"],
      ["First seen",c.first||c.firstDay?dShort([c.first,c.firstDay].filter(Boolean).sort()[0]):"—"],
      ["Offers",c.mkt==="yes"?"Agreed"+(c.mktAt?" on "+String(c.mktAt).slice(0,10):"")+(c.mktHow?" ("+c.mktHow+")":""):c.mkt==="no"?"Said no":"Not asked yet"]])}</div>
    <div><h4>Bookings</h4>${c.books.length?rows(c.books.map(b=>[dShort(b.day)+" · "+b.size+(b.size===1?" guest":" guests"),b.done?"came":bst[b.status]||b.status,b.web?"website":""])):empty("No bookings.")}</div>
    <div><h4>Takeaways</h4>${c.orders.length?rows(c.orders.map(o=>[dShort(o.day)+(o.pno?" · #"+o.pno:""),money(o.total),(o.web?"website · ":"")+Object.entries(o.items).map(([n,q])=>(q>1?q+"× ":"")+n).join(", ").slice(0,160)])):empty("No takeaways.")}</div></div>`;
}
function wireCustomers(){
  $("csearch").addEventListener("input",e=>{cq.text=e.target.value;drawCustomers()});
  $("csort").addEventListener("change",e=>{cq.sort=e.target.value;drawCustomers()});
  document.querySelectorAll("[data-cs]").forEach(b=>b.addEventListener("click",()=>{cq.show=b.dataset.cs;document.querySelectorAll("[data-cs]").forEach(x=>x.classList.toggle("on",x===b));drawCustomers()}));
  const tog=e=>{const r=e.target.closest("tr.cr");if(!r)return;cq.open=cq.open===r.dataset.c?"":r.dataset.c;drawCustomers()};
  $("ctable").addEventListener("click",tog);
  $("ctable").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();tog(e)}});
  $("cload").addEventListener("click",()=>loadCustomers(true));
  $("ccopy").addEventListener("click",async()=>{const b=$("ccopy"),ok=cs.list.filter(c=>c.mkt==="yes"&&(c.email||c.phones.some(mobile)));
    if(!ok.length){b.textContent="Nobody has agreed yet";setTimeout(()=>{if($("ccopy"))$("ccopy").textContent="Copy offers list"},2500);return}
    const t=["Name\tEmail\tMobile\tBookings\tTakeaways\tLast time"].concat(ok.map(c=>[c.name,c.email,c.phones.find(mobile)||"",c.bookings,c.ta,c.last].join("\t")));
    try{await navigator.clipboard.writeText(t.join("\n"));b.textContent="Copied "+ok.length+" ✓"}catch(_){b.textContent="Couldn't copy"}
    setTimeout(()=>{if($("ccopy"))$("ccopy").textContent="Copy offers list"},2500)});
}

// ---------- start ----------
function start(){$("signin").hidden=true;$("app").hidden=false;$("who").textContent=DB.email()||"";load();loadDevices()}
DB.resume().then(ok=>ok?start():showSignin(""));
})();
