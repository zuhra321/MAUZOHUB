
"use strict";
/* ---------- pure helpers (unit-tested) ---------- */
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tzs=n=>"TZS "+Math.round(Number(n)||0).toLocaleString("en-US");
const fdate=d=>new Date(d).toLocaleString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
function normPhone(p){let d=String(p||"").replace(/[^\d+]/g,"");if(!d)return null;
  if(d[0]==="+")d=d.slice(1);else if(d.startsWith("00"))d=d.slice(2);else if(d[0]==="0")d="255"+d.slice(1);else if(d.length===9)d="255"+d;
  return /^\d{9,15}$/.test(d)?d:undefined}
const ctotal=c=>c.reduce((t,i)=>t+i.qty*i.price,0);
function rtext(s,biz){const L=[`*${biz}*`,`Receipt #${s.receipt_no}`,fdate(s.created_at),`Customer: ${(s.customers&&s.customers.name)||"Walk-in"}`,""];
  (s.items||[]).forEach(i=>L.push(`${i.qty} x ${i.name} = ${tzs(i.qty*i.price)}`));
  L.push("",`Total: ${tzs(s.total)}`,`Paid: ${tzs(s.paid)}`);
  if(s.total>s.paid)L.push(`Balance due: ${tzs(s.total-s.paid)}`);
  L.push("","Thank you for your business!");return L.join("\n")}
if(typeof module!=="undefined")module.exports={esc,tzs,normPhone,ctotal,rtext};

/* ---------- setup, auth ---------- */
const $=s=>document.querySelector(s);
const CFG=window.MAUZO_CONFIG||{};let sb;
const biz=()=>localStorage.getItem("biz")||"MAUZOHUB",bizph=()=>localStorage.getItem("bizph")||"";
function toast(m){const t=$("#toast");t.textContent=m;t.style.display="block";clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display="none",3200)}
const q=async p=>{const r=await p;if(r.error)throw r.error;return r.data};
function saveSetup(){const u=$("#su").value.trim(),k=$("#sk").value.trim();
  if(!/^https:\/\/.+\.supabase\.co\/?$/.test(u)||k.length<20)return toast("Check the URL and key and try again");
  localStorage.setItem("sbu",u.replace(/\/$/,""));localStorage.setItem("sbk",k);boot()}
async function auth(m){const e=$("#em").value.trim(),p=$("#pw").value;
  if(!e||p.length<6)return toast("Enter your email and a password of 6+ characters");
  const r=m==="in"?await sb.auth.signInWithPassword({email:e,password:p}):await sb.auth.signUp({email:e,password:p});
  if(r.error)return toast(r.error.message);
  if(m==="up"&&!r.data.session)return toast("Account created. Open the confirmation email, then sign in.");
  boot()}
async function out(){await sb.auth.signOut();boot()}
async function boot(){
  const u=CFG.url||localStorage.getItem("sbu"),k=CFG.key||localStorage.getItem("sbk");
  ["setup","auth","app"].forEach(x=>$("#"+x).classList.add("hide"));
  if(!u||!k)return $("#setup").classList.remove("hide");
  if(!sb)sb=supabase.createClient(u,k);
  const {data:{session}}=await sb.auth.getSession();
  if(!session)return $("#auth").classList.remove("hide");
  $("#app").classList.remove("hide");go(cur)}

/* ---------- navigation ---------- */
const TABS=[["home","◈","Home"],["sales","＋","Sales"],["stock","▦","Stock"],["people","☺","Clients"],["more","≡","More"]];
const SUB={exp:"more",debts:"more",rcpt:"more"};let cur="home",range="day";
function drawNav(){const on=SUB[cur]||cur;$("#nav").innerHTML=TABS.map(([k,i,l])=>`<button class="${k===on?"on":""}" onclick="go('${k}')"><span>${i}</span>${l}</button>`).join("")}
async function go(k){cur=k;drawNav();$("#view").innerHTML='<p class="mu">Loading…</p>';
  try{await VIEWS[k]()}catch(e){$("#view").innerHTML=`<div class="card neg">${esc(e.message)}<br><small class="mu">If this mentions a missing table, run schema.sql in Supabase.</small></div>`}}
const back=`<button class="btn ghost" onclick="go('more')">← Back</button>`;

/* ---------- modal + generic form ---------- */
function modal(h){$("#modal").innerHTML=`<div class="sheet">${h}<button class="btn ghost" onclick="closeM()">Close</button></div>`;$("#modal").classList.add("open")}
function closeM(){$("#modal").classList.remove("open")}
function form(title,fields,label,onSave,extra){
  modal(`<h2>${esc(title)}</h2>`+fields.map(f=>`<label class="mu">${esc(f.l)}</label>`+(f.o
    ?`<select id="f_${f.k}">${f.o.map(o=>`<option value="${esc(o[0])}"${o[0]==f.v?" selected":""}>${esc(o[1])}</option>`).join("")}</select>`
    :`<input id="f_${f.k}" type="${f.t||"text"}" inputmode="${f.m||"text"}" value="${esc(f.v==null?"":f.v)}">`)).join("")
    +`<button class="btn" id="fsave">${esc(label)}</button>`+(extra||""));
  $("#fsave").onclick=async()=>{const v={};fields.forEach(f=>v[f.k]=$("#f_"+f.k).value.trim());
    try{await onSave(v)}catch(e){toast(e.message)}}}
const sum=(a,f)=>(a||[]).reduce((t,x)=>t+Number(f(x)||0),0);
const since=r=>{const d=new Date();d.setHours(0,0,0,0);if(r==="week")d.setDate(d.getDate()-((d.getDay()+6)%7));if(r==="month")d.setDate(1);return d.toISOString()};

/* ---------- dashboard + reports ---------- */
async function dash(){
  const s=since(range);
  const [sa,ex,pr,all]=await Promise.all([q(sb.from("sales").select("total,cost,items").gte("created_at",s)),
    q(sb.from("expenses").select("amount").gte("created_at",s)),q(sb.from("products").select("name,stock,low_stock")),q(sb.from("sales").select("total,paid"))]);
  const rev=sum(sa,x=>x.total),gross=rev-sum(sa,x=>x.cost),exp=sum(ex,x=>x.amount),net=gross-exp,owed=sum(all,x=>x.total-x.paid);
  const low=pr.filter(p=>p.stock<=p.low_stock),top={};
  sa.forEach(x=>(x.items||[]).forEach(i=>top[i.name]=(top[i.name]||0)+i.qty*i.price));
  const tops=Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,5);
  $("#view").innerHTML=`<div class="tabs">${["day","week","month"].map(r=>`<button class="${r===range?"on":""}" onclick="range='${r}';go('home')">${{day:"Daily",week:"Weekly",month:"Monthly"}[r]}</button>`).join("")}</div>
   <div class="hero"><small>${{day:"Today",week:"This week",month:"This month"}[range]} · net profit</small><div class="big ${net<0?"neg":""}">${tzs(net)}</div><small>${sa.length} sales · gross profit minus expenses</small></div>
   <div class="row"><div class="card"><small>Revenue</small><b>${tzs(rev)}</b></div><div class="card"><small>Expenses</small><b>${tzs(exp)}</b></div></div>
   <div class="row"><div class="card"><small>Gross profit</small><b class="pos">${tzs(gross)}</b></div><div class="card"><small>Unpaid debts</small><b class="${owed>0?"neg":""}">${tzs(owed)}</b></div></div>
   <div class="card"><small>Top products</small>${tops.map(t=>`<div class="item"><span>${esc(t[0])}</span><span>${tzs(t[1])}</span></div>`).join("")||'<span class="mu">No sales in this period.</span>'}</div>
   <div class="card"><small>Low stock</small>${low.map(p=>`<div class="item"><span>${esc(p.name)}</span><span class="neg">${p.stock} left</span></div>`).join("")||'<span class="mu">All products are stocked.</span>'}</div>
   <button class="btn" onclick="go('sales')">Record a sale</button>`}

/* ---------- sales ---------- */
let P=[],C=[],S=[],cart=[],csel="",paidv="",RS=null;
const saleSel="*,customers(name,phone)";
const saleRow=s=>`<div class="item tap" onclick="showReceipt('${s.id}')"><span>#${s.receipt_no} ${esc(s.customers?s.customers.name:"Walk-in")}<br><small class="mu">${fdate(s.created_at)}</small></span><span>${tzs(s.total)}${s.total>s.paid?`<br><small class="neg">owes ${tzs(s.total-s.paid)}</small>`:""}</span></div>`;
async function salesV(){[P,C,S]=await Promise.all([q(sb.from("products").select("*").order("name")),q(sb.from("customers").select("id,name,phone").order("name")),q(sb.from("sales").select(saleSel).order("created_at",{ascending:false}).limit(20))]);cart=[];csel="";paidv="";drawSales()}
function drawSales(){const tot=ctotal(cart);
  $("#view").innerHTML=`<div class="card"><h2>New sale</h2>
   <select id="sp" onchange="pickP()"><option value="">Choose product…</option>${P.filter(p=>p.stock>0).map(p=>`<option value="${p.id}">${esc(p.name)} (${p.stock} in stock)</option>`).join("")}</select>
   <div class="row"><input id="sq" type="number" inputmode="numeric" placeholder="Qty" value="1" min="1"><input id="spr" type="number" inputmode="decimal" placeholder="Price"></div>
   <button class="btn ghost" onclick="addCart()">Add to sale</button>
   ${cart.map((i,n)=>`<div class="item"><span>${i.qty} × ${esc(i.name)}<br><small class="mu">${tzs(i.price)} each</small></span><span>${tzs(i.qty*i.price)} <button class="x" onclick="cart.splice(${n},1);drawSales()">✕</button></span></div>`).join("")}
   <div class="item"><b>Total</b><b class="gold">${tzs(tot)}</b></div>
   <select onchange="csel=this.value"><option value="">Walk-in customer</option>${C.map(c=>`<option value="${c.id}"${c.id===csel?" selected":""}>${esc(c.name)}</option>`).join("")}</select>
   <input type="number" inputmode="decimal" placeholder="Amount paid (empty = paid in full)" value="${esc(paidv)}" oninput="paidv=this.value">
   <button class="btn" onclick="saveSale()">Save sale</button></div>
   <h2>Recent sales</h2>${S.map(saleRow).join("")||'<p class="mu">No sales yet.</p>'}`}
function pickP(){const p=P.find(x=>x.id===$("#sp").value);$("#spr").value=p?p.price:""}
function addCart(){const p=P.find(x=>x.id===$("#sp").value),n=parseInt($("#sq").value,10),pr=Number($("#spr").value);
  if(!p)return toast("Choose a product");if(!(n>0))return toast("Enter a quantity");if(!(pr>=0)||$("#spr").value==="")return toast("Enter a price");
  const have=sum(cart.filter(i=>i.id===p.id),i=>i.qty);if(have+n>p.stock)return toast(`Only ${p.stock} in stock`);
  cart.push({id:p.id,name:p.name,qty:n,price:pr});drawSales()}
async function saveSale(){if(!cart.length)return toast("Add at least one product");
  const tot=ctotal(cart),pd=paidv===""?tot:Number(paidv);
  if(!(pd>=0)||pd>tot)return toast("Amount paid must be between 0 and the total");
  if(pd<tot&&!csel)return toast("Choose a customer for a sale on credit");
  try{const s=await q(sb.rpc("record_sale",{p_customer:csel||null,p_items:cart.map(i=>({product_id:i.id,qty:i.qty,price:i.price})),p_paid:pd}));
    toast("Sale saved");await salesV();showReceipt(s.id)}catch(e){toast(e.message)}}

/* ---------- receipts: view, PDF, WhatsApp ---------- */
async function showReceipt(id){
  RS=await q(sb.from("sales").select(saleSel).eq("id",id).single());const s=RS,ph=s.customers&&s.customers.phone;
  const wa=`https://wa.me/${ph||""}?text=${encodeURIComponent(rtext(s,biz()))}`;
  modal(`<div class="receipt"><b>${esc(biz())}</b><br>Receipt #${s.receipt_no}<br>${fdate(s.created_at)}<br>Customer: ${esc(s.customers?s.customers.name:"Walk-in")}<hr>
   ${(s.items||[]).map(i=>`<div class="item"><span>${i.qty} × ${esc(i.name)}</span><span>${tzs(i.qty*i.price)}</span></div>`).join("")}<hr>
   <div class="item"><b>Total</b><b>${tzs(s.total)}</b></div><div class="item"><span>Paid</span><span>${tzs(s.paid)}</span></div>
   ${s.total>s.paid?`<div class="item"><b>Balance due</b><b>${tzs(s.total-s.paid)}</b></div>`:""}</div>
   <button class="btn" onclick="sharePdf()">Share PDF receipt</button>
   <a class="btn ghost" href="${wa}" target="_blank" rel="noopener">${ph?"Send by WhatsApp":"WhatsApp (choose contact)"}</a>
   <button class="btn danger" onclick="voidSale('${s.id}')">Cancel this sale</button>`)}
function makePdf(s){const {jsPDF}=window.jspdf,it=s.items||[],d=new jsPDF({unit:"mm",format:[80,75+it.length*7+(s.total>s.paid?7:0)]});let y=10;
  const ln=(l,r,b)=>{d.setFont("helvetica",b?"bold":"normal");d.text(String(l),5,y);if(r!=null)d.text(String(r),75,y,{align:"right"});y+=6};
  d.setFont("helvetica","bold");d.setFontSize(14);d.text(biz(),40,y,{align:"center"});y+=6;d.setFontSize(9);d.setFont("helvetica","normal");
  if(bizph()){d.text(bizph(),40,y,{align:"center"});y+=5}
  y+=3;ln("Receipt #"+s.receipt_no);ln(fdate(s.created_at));ln("Customer: "+((s.customers&&s.customers.name)||"Walk-in"));y+=2;d.line(5,y-4,75,y-4);
  it.forEach(i=>ln(`${i.qty} x ${String(i.name).slice(0,24)}`,tzs(i.qty*i.price)));d.line(5,y-4,75,y-4);
  ln("Total",tzs(s.total),1);ln("Paid",tzs(s.paid));if(s.total>s.paid)ln("Balance due",tzs(s.total-s.paid),1);
  y+=3;d.text("Thank you for your business!",40,y,{align:"center"});return d}
async function sharePdf(){if(!window.jspdf)return toast("PDF tool not loaded. Check your internet and reopen the app.");
  const blob=makePdf(RS).output("blob"),f=new File([blob],`Receipt-${RS.receipt_no}.pdf`,{type:"application/pdf"});
  try{if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f],title:"Receipt"});else window.open(URL.createObjectURL(blob),"_blank")}
  catch(e){if(e.name!=="AbortError")toast(e.message)}}
async function voidSale(id){if(!confirm("Cancel this sale? Stock will be returned and the sale deleted."))return;
  try{await q(sb.rpc("void_sale",{p_sale:id}));closeM();toast("Sale cancelled");go(cur==="home"?"sales":cur)}catch(e){toast(e.message)}}

/* ---------- products and stock ---------- */
async function stockV(){const p=await q(sb.from("products").select("*").order("name"));P=p;
  $("#view").innerHTML=`<button class="btn" onclick="prodForm()">+ Add product</button>
   <div class="card">${p.map(x=>`<div class="item tap" onclick="prodForm('${x.id}')"><span>${esc(x.name)}<br><small class="mu">Cost ${tzs(x.cost)} · Profit ${tzs(x.price-x.cost)} each</small></span><span>${tzs(x.price)}<br><small class="${x.stock<=x.low_stock?"neg":"mu"}">${x.stock} in stock</small></span></div>`).join("")||'<span class="mu">No products yet. Tap “Add product”.</span>'}</div>`}
function prodForm(id){const p=P.find(x=>x.id===id)||{};
  form(id?"Edit product":"New product",[{k:"name",l:"Product name",v:p.name},{k:"price",l:"Selling price (TZS)",t:"number",m:"decimal",v:p.price},{k:"cost",l:"Buying cost (TZS)",t:"number",m:"decimal",v:p.cost},{k:"stock",l:"Stock quantity",t:"number",m:"numeric",v:p.stock==null?0:p.stock},{k:"low",l:"Warn me when stock is at or below",t:"number",m:"numeric",v:p.low_stock==null?5:p.low_stock}],"Save product",async v=>{
    if(!v.name)throw new Error("Enter a product name");
    const row={name:v.name,price:Number(v.price||0),cost:Number(v.cost||0),stock:parseInt(v.stock||0,10),low_stock:parseInt(v.low||0,10)};
    if([row.price,row.cost,row.stock,row.low_stock].some(n=>!(n>=0)))throw new Error("Numbers cannot be negative");
    await q(id?sb.from("products").update(row).eq("id",id):sb.from("products").insert(row));closeM();toast("Product saved");go("stock")},
    id?`<button class="btn ghost" onclick="restock('${id}')">+ Add stock</button><button class="btn danger" onclick="delRow('products','${id}','stock')">Delete product</button>`:"")}
function restock(id){const p=P.find(x=>x.id===id);
  form("Add stock: "+p.name,[{k:"n",l:"Quantity received",t:"number",m:"numeric"}],"Add to stock",async v=>{const n=parseInt(v.n,10);if(!(n>0))throw new Error("Enter a quantity above 0");
    await q(sb.from("products").update({stock:p.stock+n}).eq("id",id));closeM();toast("Stock updated");go("stock")})}
async function delRow(t,id,view){if(!confirm("Delete this permanently?"))return;try{await q(sb.from(t).delete().eq("id",id));closeM();toast("Deleted");go(view)}catch(e){toast(e.message)}}

/* ---------- customers ---------- */
let CU=[];
async function peopleV(){CU=await q(sb.from("customers").select("*").order("name"));drawPeople("")}
function drawPeople(f){$("#view").innerHTML=`<button class="btn" onclick="custForm()">+ Add customer</button>
  <input placeholder="Search name or phone" value="${esc(f)}" oninput="drawPeopleList(this.value)">
  <div class="card" id="plist"></div>`;drawPeopleList(f)}
function drawPeopleList(f){f=f.toLowerCase();const l=CU.filter(c=>(c.name+" "+(c.phone||"")).toLowerCase().includes(f));
  $("#plist").innerHTML=l.map(c=>`<div class="item tap" onclick="custView('${c.id}')"><span>${esc(c.name)}</span><span class="mu">${c.phone?"+"+esc(c.phone):"no phone"}</span></div>`).join("")||'<span class="mu">No customers found.</span>'}
function custForm(id){const c=CU.find(x=>x.id===id)||{};
  form(id?"Edit customer":"New customer",[{k:"name",l:"Name",v:c.name},{k:"phone",l:"Phone (e.g. 0712 345 678)",t:"tel",m:"tel",v:c.phone?"+"+c.phone:""}],"Save customer",async v=>{
    if(!v.name)throw new Error("Enter a name");const ph=normPhone(v.phone);if(ph===undefined)throw new Error("Phone number looks wrong");
    await q(id?sb.from("customers").update({name:v.name,phone:ph}).eq("id",id):sb.from("customers").insert({name:v.name,phone:ph}));closeM();toast("Customer saved");go("people")})}
async function custView(id){const c=CU.find(x=>x.id===id),h=await q(sb.from("sales").select(saleSel).eq("customer_id",id).order("created_at",{ascending:false}));
  modal(`<h2>${esc(c.name)}</h2><p class="mu">${c.phone?"+"+esc(c.phone):"No phone saved"}</p>
   <div class="row"><div class="card"><small>Total bought</small><b>${tzs(sum(h,x=>x.total))}</b></div><div class="card"><small>Owes</small><b class="neg">${tzs(sum(h,x=>x.total-x.paid))}</b></div></div>
   ${c.phone?`<a class="btn ghost" href="https://wa.me/${c.phone}" target="_blank" rel="noopener">Message on WhatsApp</a>`:""}
   <button class="btn ghost" onclick="custForm('${id}')">Edit customer</button>
   <h2>Purchase history</h2>${h.map(saleRow).join("")||'<p class="mu">No purchases yet.</p>'}
   <button class="btn danger" onclick="delRow('customers','${id}','people')">Delete customer</button>`)}

/* ---------- expenses ---------- */
async function expV(){const e=await q(sb.from("expenses").select("*").order("created_at",{ascending:false}).limit(60)),ms=since("month");
  $("#view").innerHTML=`${back}<button class="btn" onclick="expForm()">+ Add expense</button>
   <div class="card"><small>This month</small><b>${tzs(sum(e.filter(x=>x.created_at>=ms),x=>x.amount))}</b></div>
   <div class="card">${e.map(x=>`<div class="item"><span>${esc(x.category)}<br><small class="mu">${esc(x.note||"")} ${fdate(x.created_at)}</small></span><span>${tzs(x.amount)} <button class="x" onclick="delRow('expenses','${x.id}','exp')">✕</button></span></div>`).join("")||'<span class="mu">No expenses recorded.</span>'}</div>`}
function expForm(){form("New expense",[{k:"cat",l:"Category",o:["Rent","Transport","Stock purchase","Salaries","Utilities","Airtime","Other"].map(x=>[x,x])},{k:"note",l:"Note (optional)"},{k:"amt",l:"Amount (TZS)",t:"number",m:"decimal"}],"Save expense",async v=>{
  const a=Number(v.amt);if(!(a>0))throw new Error("Enter an amount above 0");
  await q(sb.from("expenses").insert({category:v.cat,note:v.note||null,amount:a}));closeM();toast("Expense saved");go("exp")})}

/* ---------- debts ---------- */
let D=[];
async function debtsV(){D=(await q(sb.from("sales").select(saleSel).order("created_at",{ascending:false}))).filter(s=>s.total>s.paid);
  $("#view").innerHTML=`${back}<div class="hero"><small>Total owed to you</small><div class="big neg">${tzs(sum(D,s=>s.total-s.paid))}</div></div>
   <div class="card">${D.map(s=>`<div class="item tap" onclick="payForm('${s.id}')"><span>${esc(s.customers?s.customers.name:"Walk-in")}<br><small class="mu">Receipt #${s.receipt_no} · ${fdate(s.created_at)}</small></span><span class="neg">${tzs(s.total-s.paid)}</span></div>`).join("")||'<span class="mu">Nobody owes you. 🎉</span>'}</div>`}
function payForm(id){const s=D.find(x=>x.id===id),bal=s.total-s.paid,ph=s.customers&&s.customers.phone;
  const msg=`Hello ${s.customers?s.customers.name:""}, a reminder of your balance of ${tzs(bal)} at ${biz()} (receipt #${s.receipt_no}). Thank you.`;
  form("Record payment · owes "+tzs(bal),[{k:"a",l:"Amount received (TZS)",t:"number",m:"decimal",v:bal}],"Save payment",async v=>{
    await q(sb.rpc("add_payment",{p_sale:id,p_amount:Number(v.a)}));closeM();toast("Payment saved");go("debts")},
    ph?`<a class="btn ghost" href="https://wa.me/${ph}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Send WhatsApp reminder</a>`:"")}

/* ---------- all receipts, more ---------- */
async function rcptV(){const l=await q(sb.from("sales").select(saleSel).order("created_at",{ascending:false}).limit(100));
  $("#view").innerHTML=`${back}<div class="card">${l.map(saleRow).join("")||'<span class="mu">No receipts yet.</span>'}</div>`}
function moreV(){$("#view").innerHTML=`<button class="btn" onclick="go('exp')">Expenses</button><button class="btn" onclick="go('debts')">Debts &amp; payments</button><button class="btn" onclick="go('rcpt')">All receipts</button>
  <button class="btn ghost" onclick="bizForm()">Business name &amp; phone</button><button class="btn ghost" onclick="exportData()">Export backup file</button><button class="btn ghost" onclick="connTest()">Test connection &amp; security</button>
  <p class="mu">Your data is stored in your Supabase cloud database and is available on any device you sign in on.</p>`}
function bizForm(){form("Business details",[{k:"n",l:"Business name (on receipts)",v:biz()},{k:"p",l:"Business phone",t:"tel",v:bizph()}],"Save",async v=>{localStorage.setItem("biz",v.n||"MAUZOHUB");localStorage.setItem("bizph",v.p);closeM();toast("Saved")})}
async function connTest(){const L=[];const u=CFG.url||localStorage.getItem("sbu"),k=CFG.key||localStorage.getItem("sbk");
  const {data:{session}}=await sb.auth.getSession();L.push(session?`✅ Signed in as ${esc(session.user.email)}`:"❌ Not signed in");
  for(const t of["products","customers","sales","payments","expenses"]){const r=await sb.from(t).select("id",{count:"exact",head:true});L.push(r.error?`❌ ${t}: ${esc(r.error.message)}`:`✅ ${t}: readable (${r.count} rows yours)`)}
  try{const r=await fetch(u+"/rest/v1/customers?select=id",{headers:{apikey:k}});const b=await r.text();
    L.push(r.ok&&b!=="[]"?"❌ SECURITY PROBLEM: signed-out visitors can read data. Run schema.sql again.":"✅ Signed-out visitors are blocked")}catch(e){L.push("⚠️ Could not run the signed-out check: "+esc(e.message))}
  modal(`<h2>Connection test</h2>${L.map(x=>`<div class="item"><span>${x}</span></div>`).join("")}`)}
async function exportData(){try{const o={};for(const t of["products","customers","sales","payments","expenses"])o[t]=await q(sb.from(t).select("*"));
  const f=new File([JSON.stringify(o,null,1)],"mauzohub-backup.json",{type:"application/json"});
  if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f]});else{const a=document.createElement("a");a.href=URL.createObjectURL(f);a.download=f.name;a.click()}}catch(e){if(e.name!=="AbortError")toast(e.message)}}

const VIEWS={home:dash,sales:salesV,stock:stockV,people:peopleV,more:moreV,exp:expV,debts:debtsV,rcpt:rcptV};
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js");
boot();
