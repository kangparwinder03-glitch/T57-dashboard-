// Trattoria 57 dashboard: the thinking part. Turns the last 8 weeks of finished days into plain-English
// pointers: what needs attention, what's rising or falling, and what the next days usually bring.
// Everything is worked out on this device from the same orders as the other screens. Nothing is sent anywhere.
//
// How "usual" is worked out: the middle value (median) of the same weekday over the last 8 weeks. Closed days
// and special days (Christmas, Valentine's...) are left out, and at least 3 such days are needed.
(function(){
const RP=window.T57Report;
const KEEP=56,MIN=3,KEY="t57dash-days-v1";
const WD=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const r2=n=>Math.round(n*100)/100;
const gbp=n=>"£"+Math.round(Math.abs(n)).toLocaleString("en-GB");
const wd=k=>(new Date(k+"T12:00:00").getDay()+6)%7;
const ms=k=>new Date(k+"T00:00:00").getTime();
const sum=(l,f)=>l.reduce((a,x)=>a+f(x),0);
function quant(list,q){const s=list.slice().sort((a,b)=>a-b);if(!s.length)return 0;const p=(s.length-1)*q,i=Math.floor(p);return s[i]+((s[i+1]==null?s[i]:s[i+1])-s[i])*(p-i)}
const median=l=>quant(l,.5);
const plural=(n,one,many)=>n+" "+(n===1?one:many||one+"s");

// ---------- special days (England and Wales) ----------
const cache={};
function specialsOf(y){
  if(cache[y])return cache[y];
  const p=n=>String(n).padStart(2,"0"),k=(m,d)=>y+"-"+p(m)+"-"+p(d),out={};
  const put=(key,name,big)=>{if(out[key]){out[key].name+=" · "+name;out[key].big=out[key].big||big}else out[key]={name,big}};
  const nth=(m,w,n)=>{let d=k(m,1);while(wd(d)!==w)d=RP.addDays(d,1);return RP.addDays(d,7*(n-1))};
  const lastMon=m=>{let d=k(m,31);while(wd(d)!==0)d=RP.addDays(d,-1);return d};
  // Easter Sunday (Gregorian computus)
  const a=y%19,b=Math.floor(y/100),c=y%100,h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,
    l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,m=Math.floor((a+11*h+22*l)/451),e=k(Math.floor((h+l-7*m+114)/31),(h+l-7*m+114)%31+1);
  put(k(1,1),"New Year's Day",true);if(wd(k(1,1))>4)put(nth(1,0,1),"New Year bank holiday",false);
  put(k(2,14),"Valentine's Day",true);
  put(RP.addDays(e,-21),"Mother's Day",true);
  put(RP.addDays(e,-2),"Good Friday",true);put(e,"Easter Sunday",true);put(RP.addDays(e,1),"Easter Monday",true);
  put(nth(5,0,1),"Early May bank holiday",false);put(lastMon(5),"Spring bank holiday",false);
  put(nth(6,6,3),"Father's Day",true);put(lastMon(8),"Summer bank holiday",false);
  put(k(10,31),"Halloween",false);put(k(11,5),"Bonfire Night",false);
  put(k(12,24),"Christmas Eve",true);put(k(12,25),"Christmas Day",true);put(k(12,26),"Boxing Day",true);put(k(12,31),"New Year's Eve",true);
  const x=wd(k(12,25));   // Christmas on Fri: Boxing Day moves to Mon 28. On Sat: both move, Mon 27 and Tue 28. On Sun: Christmas moves to Tue 27.
  if(x===4)put(k(12,28),"Boxing Day bank holiday",false);
  if(x===5){put(k(12,27),"Christmas bank holiday",false);put(k(12,28),"Boxing Day bank holiday",false)}
  if(x===6)put(k(12,27),"Christmas bank holiday",false);
  return cache[y]=out;
}
const special=k=>specialsOf(+k.slice(0,4))[k]||null;
const isBig=k=>{const s=special(k);return !!(s&&s.big)};

// ---------- one day's orders boiled down to totals (no customer details, no table names) ----------
// tk: tickets already tidied by cleanTicket
function digest(tk,bk,shifts){
  const D={v:0,e:0,c:0,o:0,h:{},di:0,vo:0,vr:{},k:[0,0],i:{},l:0,b:[0,0],openN:0,openV:0,late:[]};
  const open=new Set();
  tk.forEach(t=>{if(!t.items.length||t.hold||t.rejected)return;
    const s=sum(t.items,x=>x.v?0:x.q*x.p),n=s-(t.discAmt||0);
    D.v+=n;D.o++;D.c+=t.covers||0;D.di+=t.discAmt||0;if(!t.pickup&&!t.walk)D.e+=n;
    if(t.createdAt){const h0=new Date(t.createdAt).getHours(),h=h0<5?h0+24:h0;D.h[h]=r2((D.h[h]||0)+n)}
    // orders ticked off hours later say nothing about the kitchen's speed
    const took=t.tSrv-t.createdAt;if(t.station==="kitchen"&&t.tSrv&&t.createdAt&&took>0&&took<2*3600e3){D.k[0]+=took;D.k[1]++}
    if(!t.closed&&s>0){open.add(t.label);D.openV+=n}
    t.items.forEach(x=>{if(x.v){const a=x.q*x.p;D.vo+=a;const r=x.vr||"No reason given";D.vr[r]=r2((D.vr[r]||0)+a);return}
      if(RP.isAddon(x.n)||/^Sauce:/i.test(x.n)||RP.catOf(x.n)==="Deals")return;
      const b=RP.baseName(x.n);D.i[b]=(D.i[b]||0)+x.q})});
  D.openN=open.size;
  (bk||[]).forEach(b=>{D.b[0]++;if(b.status==="noshow")D.b[1]++});
  (shifts||[]).forEach(s=>{if(!s.out||s.out-s.in>16*3600e3){D.late.push(s.staff);return}
    D.l+=Math.max(0,s.out-s.in-sum(s.breaks,b=>b.s&&b.e>b.s?b.e-b.s:0))});
  ["v","e","di","vo","openV"].forEach(k=>D[k]=r2(D[k]));
  return D;
}

// ---------- history: each finished day is downloaded once, then only its totals are kept on this device ----------
function stored(email){try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(v&&v.email===email&&v.days&&typeof v.days==="object")return v}catch(_){}return {email,days:{}}}
function forget(){try{localStorage.removeItem(KEY)}catch(_){}}
async function load(db,onProgress){
  const t=RP.todayKey(),store=stored(db.email());
  const [menu,staff,first]=await Promise.all([db.menu().catch(()=>null),db.staff().catch(()=>[]),db.firstDay()]);
  RP.applyMenu(menu);
  const names={};staff.forEach(s=>names[s.id]=String(s.name||"Unknown").slice(0,40));
  const from=[RP.addDays(t,-KEEP),first||t].sort()[1];
  for(const k in store.days)if(k<from||k>=t)delete store.days[k];
  const need=[];for(let k=from;k<t;k=RP.addDays(k,1))if(!store.days[k])need.push(k);
  const days=Object.assign({},store.days);
  for(let i=0;i<need.length;){
    let j=i;while(j+1<need.length&&j-i<13&&need[j+1]===RP.addDays(need[j],1))j++;
    const s=need[i],e=need[j];
    // a failed read must not be saved as "no bookings" or "no shifts", so any error stops here and it tries again later
    const [tk,pl,sh]=await Promise.all([db.tickets(s,e),db.plans(s,e),db.shifts(ms(s)+5*3600e3,ms(RP.addDays(e,1))+5*3600e3)]);
    const T={},B={},S={};
    tk.map(RP.cleanTicket).filter(Boolean).forEach(x=>(T[x.date]=T[x.date]||[]).push(x));
    pl.forEach(p=>B[p.id]=p.bk);
    sh.map(RP.cleanShift).filter(x=>x.in).forEach(x=>{const k=RP.dayOf(x.in);(S[k]=S[k]||[]).push(x)});
    for(let x=i;x<=j;x++){const k=need[x],D=digest(T[k]||[],B[k],S[k]);days[k]=D;
      // yesterday can still change (late bills, clock-outs), and so can a day with something left open this week
      if(k<RP.addDays(t,-1)&&!((D.openN||D.late.length)&&k>=RP.addDays(t,-7)))store.days[k]=D}
    i=j+1;if(onProgress)onProgress(i,need.length);
  }
  try{localStorage.setItem(KEY,JSON.stringify(store))}catch(_){}
  const ahead={};(await db.plans(t,RP.addDays(t,7)).catch(()=>[])).forEach(p=>ahead[p.id]=p.bk);
  return {today:t,first:first||t,days,names,ahead,at:Date.now()};
}

// ---------- what's usual ----------
const normal=(H,a,b,w)=>{const out=[];for(let k=a;k<b;k=RP.addDays(k,1)){const D=H.days[k];if(D&&D.v>0&&!isBig(k)&&(w==null||wd(k)===w))out.push(D)}return out};
function usual(H,k,before){
  const end=before||H.today,a=RP.addDays(end,-KEEP),L=normal(H,a,end,wd(k));
  if(L.length<MIN){let n=0;for(let x=a;x<end;x=RP.addDays(x,1))if(H.days[x]&&wd(x)===wd(k)&&!isBig(x))n++;
    return {n:L.length,closed:n>=4&&L.length<n/2}}
  return {n:L.length,v:median(L.map(d=>d.v)),lo:quant(L.map(d=>d.v),.25),hi:quant(L.map(d=>d.v),.75),c:median(L.map(d=>d.c)),days:L};
}
// today's pace: what the same weekday had usually taken by this time, and what it usually still takes after it
const splitAt=(D,hour)=>{let a=0;for(const h in D.h){const f=Math.max(0,Math.min(1,hour-h));a+=D.h[h]*f}return a};
function pace(H,T,now){
  const u=usual(H,H.today);const d=new Date(now);let hour=d.getHours()+d.getMinutes()/60;if(hour<5)hour+=24;
  if(u.v==null)return {u,sofar:T.v};
  const by=median(u.days.map(x=>splitAt(x,hour))),rest=u.days.map(x=>x.v-splitAt(x,hour));
  return {u,sofar:T.v,by,likely:T.v+median(rest),lo:T.v+quant(rest,.25),hi:T.v+quant(rest,.75),done:median(rest)<u.v*.01,early:by<u.v*.1};
}
// how close this method came on the last 4 weeks, using only what was known before each day
function accuracy(H){
  const err=[];for(let i=1;i<=28;i++){const k=RP.addDays(H.today,-i),D=H.days[k];if(!D||D.v<=0||isBig(k))continue;
    const u=usual(H,k,k);if(u.v!=null)err.push(Math.abs(D.v-u.v)/D.v)}
  return err.length>=8?{off:median(err),n:err.length}:null;
}

// ---------- the last 7 finished days against the 4 weeks before them ----------
function blocks(H){
  const t=H.today,take=(a,b)=>{const ks=[];for(let k=a;k<b;k=RP.addDays(k,1))if(H.days[k]&&H.days[k].v>0)ks.push(k);return ks};
  const week=take(RP.addDays(t,-7),t),prior=[];
  for(let i=1;i<=4;i++){const a=RP.addDays(t,-7*(i+1));if(a<H.first)break;const b=take(a,RP.addDays(a,7));if(b.length)prior.push(b)}
  return {week,prior};
}
function dishMoves(H,B){
  const cnt=ks=>{const o={};ks.forEach(k=>{const i=H.days[k].i;for(const n in i)o[n]=(o[n]||0)+i[n]});return o};
  if(B.prior.length<2||!B.week.length)return null;
  const now=cnt(B.week),was=cnt(B.prior.flat()),n=B.prior.length,tot=o=>sum(Object.values(o),x=>x);
  const f=tot(was)?tot(now)/(tot(was)/n):1;   // the whole week being busier or quieter isn't news about one dish
  const all=[...new Set([...Object.keys(now),...Object.keys(was)])].map(d=>{const q=now[d]||0,u=(was[d]||0)/n,x=u*f;
    return {n:d,q,u,x,z:(q-x)/Math.sqrt(Math.max(1,x*(1+f/n)))}});
  return {up:all.filter(d=>d.q>=5&&d.z>=2&&d.q>=d.x*1.3).sort((a,b)=>b.z-a.z).slice(0,6),
    down:all.filter(d=>d.x>=5&&d.z<=-2&&d.q<=d.x*.7).sort((a,b)=>a.z-b.z).slice(0,6),f};
}
// dishes the same weekday usually sells, for prep
function prep(H,k){
  const L=[];for(let i=1;i<=KEEP&&L.length<6;i++){const x=RP.addDays(H.today,-i),D=H.days[x];if(D&&D.v>0&&wd(x)===wd(k)&&!isBig(x))L.push(D)}
  if(L.length<MIN)return {n:L.length,rows:[]};
  const o={};L.forEach(D=>{for(const n in D.i)(o[n]=o[n]||[]).push(D.i[n])});
  return {n:L.length,rows:Object.entries(o).filter(([n])=>!RP.isBar(n)).map(([n,l])=>({n,q:sum(l,x=>x)/L.length,max:Math.max(...l)})).filter(r=>r.q>=1).sort((a,b)=>b.q-a.q).slice(0,12)};
}
function weekAhead(H){
  const out=[];for(let i=1;i<=7;i++){const k=RP.addDays(H.today,i),u=usual(H,k),bk=(H.ahead[k]||[]).filter(b=>!["noshow","cancelled","walkout"].includes(b.status));
    out.push({k,u,special:special(k),bookings:bk.length,guests:sum(bk,b=>Math.max(b.size,b.named||0)),big:Math.max(0,...bk.map(b=>Math.max(b.size,b.named||0)))})}
  return out;
}
function heat(H){
  const g=WD.map(()=>({n:0,h:{}})),hs=new Set();
  for(const k in H.days){const D=H.days[k];if(D.v<=0||isBig(k))continue;const r=g[wd(k)];r.n++;for(const h in D.h){r.h[h]=(r.h[h]||0)+D.h[h];if(D.h[h]>0)hs.add(+h)}}
  const hours=[...hs].sort((a,b)=>a-b),all=[];for(let h=hours[0];h<=hours[hours.length-1];h++)all.push(h);
  return {hours:all,rows:g.map((r,i)=>({name:WD[i],n:r.n,cells:all.map(h=>r.n?(r.h[h]||0)/r.n:0)}))};
}
function datesAhead(t,n){const out=[];for(let i=0;i<=n;i++){const k=RP.addDays(t,i),s=special(k);if(s)out.push({k,name:s.name,big:s.big,in:i})}return out}

// ---------- pointers ----------
// tone: bad (act now), warn (look into it), good, info
function think(H,T,now){
  const out=[],add=(tone,title,why,view)=>out.push({tone,title,why,view}),t=H.today,B=blocks(H);
  const dn=k=>k===RP.addDays(t,-1)?"yesterday":new Date(k+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"});
  const P=T?pace(H,T,now):null,moves=dishMoves(H,B),ahead=weekAhead(H);
  // something left undone
  const bills=[],late=[];
  for(let i=1;i<=7;i++){const k=RP.addDays(t,-i),D=H.days[k];if(!D)continue;
    if(D.openN)bills.push({k,n:D.openN,v:D.openV});
    [...new Set(D.late)].forEach(x=>late.push((H.names[x]||"Someone")+" ("+dn(k)+")"))}
  if(bills.length)add("bad",`${plural(sum(bills,x=>x.n),"bill")} still open ${bills.length===1?"from "+dn(bills[0].k):"from the last 7 days"}`,
    `${gbp(sum(bills,x=>x.v))} isn't marked as paid${bills.length>1?": "+bills.map(x=>dn(x.k)+" "+gbp(x.v)).join(", "):""}. Check on the till if it was paid and never closed.`);
  if(late.length)add("warn",`${plural(late.length,"shift")} without a proper clock-out`,`${late.join(", ")}. Still open or longer than 16 hours, so left out of the staff figures here. Fix on the till before doing wages.`);
  // pace today
  if(P&&P.by!=null&&!P.early&&!isBig(t)){const d=P.sofar-P.by,day=WD[wd(t)];
    if(d<=-.25*P.by&&-d>=50)add("warn",`Today is ${gbp(d)} behind a usual ${day}`,`${gbp(P.sofar)} so far, against about ${gbp(P.by)} by this time.`);
    else if(d>=.25*P.by&&d>=50)add("good",`Today is ${gbp(d)} ahead of a usual ${day}`,`${gbp(P.sofar)} so far, against about ${gbp(P.by)} by this time.`)}
  // last 7 days, each day against its own weekday
  const wk=B.week.filter(k=>!isBig(k)).map(k=>({k,v:H.days[k].v,u:usual(H,k,RP.addDays(t,-7)).v})).filter(x=>x.u!=null);
  if(wk.length>=3){const a=sum(wk,x=>x.v),u=sum(wk,x=>x.u),c=(a-u)/u;
    const worst=wk.slice().sort((x,y)=>(x.v-x.u)-(y.v-y.u))[0],best=wk.slice().sort((x,y)=>(y.v-y.u)-(x.v-x.u))[0];
    const basis=`${gbp(a)} over ${wk.length} normal days, usually about ${gbp(u)}.`;
    if(c<=-.1)add("warn",`Sales were ${Math.round(-c*100)}% below usual in the last 7 days`,`${basis} The biggest gap was ${dn(worst.k)}, ${gbp(worst.v-worst.u)} short.`);
    else if(c>=.1)add("good",`Sales were ${Math.round(c*100)}% above usual in the last 7 days`,`${basis} The best was ${dn(best.k)}, ${gbp(best.v-best.u)} up.`);
    else add("info","Sales were about normal in the last 7 days",basis)}
  if(B.prior.length>=2&&B.week.length>=3){
    const W=B.week.map(k=>H.days[k]),U=B.prior.flat().map(k=>H.days[k]),tot=(l,f)=>sum(l,f);
    const share=(key)=>{const a=tot(W,d=>d[key]),g=tot(W,d=>d.v+d.di),b=tot(U,d=>d[key]),h=tot(U,d=>d.v+d.di);return {a,s:g?a/g:0,u:h?b/h:0,extra:h?a-b/h*g:0}};
    const di=share("di"),vo=share("vo"),p1=x=>(x*100).toFixed(1).replace(/\.0$/,"")+"%";
    if(di.extra>=30&&di.s>=.03&&di.s>=di.u*1.5)add("warn",`Discounts are up: ${gbp(di.a)} in the last 7 days`,`That's ${p1(di.s)} of sales, usually ${p1(di.u)}. Sales & menu shows the reasons.`,"sales");
    if(vo.extra>=20&&vo.s>=vo.u*1.5){const r={};W.forEach(d=>{for(const k in d.vr)r[k]=(r[k]||0)+d.vr[k]});const top=Object.entries(r).sort((a,b)=>b[1]-a[1])[0];
      add("warn",`Voids are up: ${gbp(vo.a)} in the last 7 days`,`Usually about ${gbp(vo.a-vo.extra)} for this much trade.${top?` Top reason: ${top[0]} (${gbp(top[1])}).`:""}`,"sales")}
    const kn=tot(W,d=>d.k[1]),ku=tot(U,d=>d.k[1]);
    if(kn>=15&&ku>=30){const a=tot(W,d=>d.k[0])/kn/60000,u=tot(U,d=>d.k[0])/ku/60000;
      if(a-u>=3&&a>=u*1.2)add("warn",`The kitchen is slower: ${Math.round(a)} min an order`,`It's usually ${Math.round(u)} min from sent to served.`,"staff");
      else if(u-a>=3&&a<=u*.8)add("good",`The kitchen is faster: ${Math.round(a)} min an order`,`It's usually ${Math.round(u)} min from sent to served.`,"staff")}
    const cn=tot(W,d=>d.c),cu=tot(U,d=>d.c);
    if(cn>=30&&cu>=60){const a=tot(W,d=>d.e)/cn,u=tot(U,d=>d.e)/cu,c=(a-u)/u;
      if(Math.abs(c)>=.1)add(c>0?"good":"warn",`Eat-in spend per head is ${c>0?"up":"down"} to £${a.toFixed(2)}`,`It's usually £${u.toFixed(2)}.${c<0?" Worth checking that starters, desserts and drinks are being offered.":""}`)}
    const nb=tot(W,d=>d.b[0]),ns=tot(W,d=>d.b[1]);
    if(ns>=2&&ns/nb>=.08)add("warn",`${ns} no-shows from ${nb} bookings in the last 7 days`,"A confirmation call or text the day before usually helps.","staff");
  }
  // staffing: which weekday earns least for the hours worked
  const SH=WD.map((n,i)=>{const L=normal(H,RP.addDays(t,-KEEP),t,i).filter(d=>d.l>=3600e3);return {n,c:L.length,v:sum(L,d=>d.v),l:sum(L,d=>d.l)/3600e3}}).filter(x=>x.c>=MIN);
  if(SH.length>=3){const avg=sum(SH,x=>x.v)/sum(SH,x=>x.l),lo=SH.slice().sort((a,b)=>a.v/a.l-b.v/b.l)[0],r=lo.v/lo.l;
    if(r<=avg*.7)add("info",`${lo.n}s bring in the least per staff hour`,`About ${gbp(r)} of sales for each hour worked, against ${gbp(avg)} overall. Look at the rota or a ${lo.n} offer.`,"staff")}
  // ahead
  ahead.slice(0,7).forEach(x=>{if(x.big>=10)add("info",`Party of ${x.big} booked for ${new Date(x.k+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})}`,`${plural(x.guests,"guest")} booked that day so far. Plan staff and stock.`)});
  const big=datesAhead(t,42).find(x=>x.big&&x.in>0);
  if(big)add("info",`${big.name} is ${big.in===1?"tomorrow":"in "+big.in+" days"}`,`${new Date(big.k+"T12:00:00").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})}. ${big.in>10?"Time to plan the menu, staff and bookings.":"Check bookings, staff and stock."}`);
  const rank={bad:0,warn:1,good:2,info:3};out.sort((a,b)=>rank[a.tone]-rank[b.tone]);
  // menu items nobody has ordered in the days on record (needs 4 weeks)
  let idle=null;if(H.first<=RP.addDays(t,-28)){const sold=new Set();for(const k in H.days)Object.keys(H.days[k].i).forEach(n=>sold.add(n));if(T)Object.keys(T.i).forEach(n=>sold.add(n));
    idle=[];RP.menuNow().forEach(([cat,l])=>{if(cat!=="Deals")l.forEach(([n])=>{if(!sold.has(RP.baseName(n))&&!RP.isAddon(n)&&!/^Sauce:/i.test(n)&&!idle.includes(n))idle.push(n)})});
    idle.sort((a,b)=>RP.isBar(a)-RP.isBar(b))}   // food first
  return {list:out,pace:P,moves,ahead,heat:heat(H),idle,dates:datesAhead(t,60),acc:accuracy(H),
    traded:Object.values(H.days).filter(d=>d.v>0).length,span:Math.min(KEEP,Object.keys(H.days).length)};
}
window.T57Insights=Object.freeze({load,digest,think,prep,usual,special,forget});
})();
