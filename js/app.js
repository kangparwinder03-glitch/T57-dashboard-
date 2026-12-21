// Trattoria 57 dashboard: screens. Reads through T57DB (read-only) and works figures out with T57Report.
(function(){
const DB=window.T57DB,RP=window.T57Report;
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
try{const v=JSON.parse(localStorage.getItem("t57dash-ui")||"{}");if(["day","week","month"].includes(v.kind))st.kind=v.kind;if(["overview","dishes","alltime","sales","staff","devices"].includes(v.view))st.view=v.view}catch(_){}
const saveUi=()=>{try{localStorage.setItem("t57dash-ui",JSON.stringify({kind:st.kind,view:st.view}))}catch(_){}};

// ---------- sign in ----------
function showSignin(msg){$("app").hidden=true;$("signin").hidden=false;const e=$("signinErr");e.hidden=!msg;e.textContent=msg||"";$("email").focus()}
$("signinForm").addEventListener("submit",async ev=>{ev.preventDefault();const b=$("signinBtn");b.disabled=true;b.textContent="Signing in…";
  try{await DB.signIn($("email").value.trim(),$("password").value);$("password").value="";start()}
  catch(e){showSignin(e.status===400||e.status===401?"That email or password isn't right.":"Couldn't reach the database. Check the internet and try again.")}
  finally{b.disabled=false;b.textContent="Sign in"}});
$("signout").addEventListener("click",()=>{DB.signOut();st.data=null;dv.data=null;$("view").innerHTML="";showSignin("")});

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
  if(!quiet){st.data=null;$("view").innerHTML=`<p class="loading">Loading ${esc(label().toLowerCase())}…</p>`}
  try{const d=await RP.loadPeriod(DB,st.kind,st.key);if(my!==st.seq)return;st.data=d;$("msg").hidden=true;if(!(quiet&&st.view==="alltime"))render()}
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
  document.querySelector(".top").classList.toggle("nodate",st.view==="devices");
  if(st.view==="devices"){renderDevices();return}
  $("top").hidden=st.view==="alltime";
  if(st.view==="alltime"){renderAllTime();return}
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
    h+=`<div class="grid">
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
  h+=`<p class="muted" style="margin-top:18px;font-size:13px">Figures use the same maths as the till's End of Day Report. Training orders are left out. Customer names and phone numbers are never loaded.</p>`;
  $("view").innerHTML=h;
  if(st.view==="dishes")wireDishes();
}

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

// ---------- start ----------
function start(){$("signin").hidden=true;$("app").hidden=false;$("who").textContent=DB.email()||"";load();loadDevices()}
DB.resume().then(ok=>ok?start():showSignin(""));
})();
