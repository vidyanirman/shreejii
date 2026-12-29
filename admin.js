import { auth, db } from "./firebase.js";
import { INITIAL_MENU } from "./menu-data.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, orderBy, limit, serverTimestamp, writeBatch, onSnapshot } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const ADMIN_UIDS = ["ImFwJJEz3yXAMjqR9iQJzd4xkWN2", "JyzOkrRzk9VeXxhVCPp5QFztsnB3"];
const $ = id => document.getElementById(id);
const logActivity = async (action, details={}) => { try { await addDoc(collection(db,"adminActivity"), { action, details, actor: auth.currentUser?.email || "Admin", createdAt: serverTimestamp() }); } catch(e) { console.warn("Activity log unavailable:",e.message); } };
let productsCache = [];
let ordersCache = [];

const loginView = $("loginView"), appView = $("appView");
function message(text, error=false){ $("globalMessage").textContent=text; $("globalMessage").style.color=error?"#b8473b":"#32623a"; }
function safe(value){ return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function money(value){ const n=Number(value); return "₹"+(Number.isFinite(n)?n.toLocaleString("en-IN"):String(value||"—")); }
function statusClass(s){ return String(s||"pending").toLowerCase().replace(/[^a-z]/g,""); }
function dateText(v){ if(!v)return "—"; const d=v.toDate?v.toDate():new Date(v); return Number.isNaN(d.getTime())?"—":d.toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}); }

$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault(); $("loginMessage").textContent="Signing in…";
  try{ await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value); $("password").value=""; }
  catch(err){ $("loginMessage").textContent=err.code==="auth/invalid-credential"?"Email or password is incorrect.":err.message; }
});
$("logoutBtn").addEventListener("click",()=>signOut(auth));
$("logoutTopBtn").addEventListener("click",()=>signOut(auth));
// Keep Firebase's configured browser persistence so an authorized admin stays signed in after refresh.
const loginButton = $("loginForm").querySelector('button[type="submit"]');
let accessDenied = false;
onAuthStateChanged(auth, async user => {
  if (!user) {
    loginView.classList.remove("hidden");
    appView.classList.add("hidden");
    loginButton.disabled = false;
    if (!accessDenied) $("loginMessage").textContent = "";
    return;
  }
  if (!ADMIN_UIDS.includes(user.uid)) {
    accessDenied = true;
    $("loginMessage").textContent = "Access denied: this Gmail is not the authorized Shreeji admin account.";
    try { await signOut(auth); } catch (err) { $("loginMessage").textContent = "Access denied and sign-out failed: " + err.message; }
    return;
  }
  accessDenied = false;
  loginView.classList.add("hidden");
  appView.classList.remove("hidden");
  $("adminEmail").textContent = user.email || "Admin";
  await loadDashboard();
  showView("orders");
});

document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
document.querySelectorAll("[data-go]").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.go)));
function showView(name){
  ["overview","products","gallery","orders","reports","coupons","activity"].forEach(v=>{const el=$(v+"View");if(el){el.classList.toggle("hidden",v!==name);el.style.display=v===name?"block":"none";el.style.visibility=v===name?"visible":"hidden";}});
  document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
  $("pageTitle").textContent=name[0].toUpperCase()+name.slice(1);
  if(name==="gallery")loadGallery(); if(name==="orders")loadOrders(); if(name==="products")loadProducts(); if(name==="reports")renderReports(); if(name==="coupons")loadCoupons(); if(name==="activity")loadActivity();
}
async function loadDashboard(){
  try{
    const [p,o]=await Promise.all([getDocs(collection(db,"products")),getDocs(query(collection(db,"orders"),orderBy("createdAt","desc"),limit(100)))]);
    productsCache=p.docs.map(d=>({id:d.id,...d.data()}));ordersCache=o.docs.map(d=>({id:d.id,...d.data()}));
    $("totalProducts").textContent=productsCache.length;$("totalOrders").textContent=ordersCache.length;
    $("totalSales").textContent=money(ordersCache.reduce((s,o)=>s+((Number(o.total??o.totalAmount)||0)),0));
    $("lowStockCount").textContent=productsCache.filter(p=>p.trackStock&&Number(p.stock||0)<=Number(p.lowStockThreshold??5)).length;
    $("pendingOrders").textContent=ordersCache.filter(x=>["pending","new"].includes(String(x.status||"pending").toLowerCase())).length;
    renderRecent();
  }catch(e){message("Could not load dashboard: "+e.message,true);}
}
function renderRecent(){
  const rows=ordersCache.slice(0,6);
  $("recentOrders").innerHTML=rows.length?tableOrders(rows,false):'<p class="muted">No orders found yet. Connect the customer order form to Firestore to show live orders here.</p>';
}
function tableOrders(rows,withActions=true){
  const columnCount=withActions?9:8;
  return '<table class="data-table"><thead><tr><th>Order</th><th>Customer & contact</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Date</th><th>Details</th>'+(withActions?'<th>Manage</th>':'')+'</tr></thead><tbody>'+rows.map(o=>{
    const itemText=Array.isArray(o.items)?o.items.map(x=>safe(x.name||x.title||x.productName||'Item')+' × '+safe(x.quantity??1)).join('<br>'):'—';
    const detailItems=Array.isArray(o.items)&&o.items.length?o.items.map(x=>safe(x.name||x.title||x.productName||'Item')+' × '+safe(x.quantity??1)).join(' &nbsp;·&nbsp; '):'No item details available for this order.';
    return '<tr><td>#'+safe(o.orderId||o.id.slice(-6).toUpperCase())+'<br><small>'+safe(o.orderType||'')+'</small></td><td><b>'+safe(o.customerName||o.name||'Customer')+'</b><br>'+safe(o.phone||'No phone')+(o.address?'<br><small>'+safe(o.address)+'</small>':'')+'</td><td>'+itemText+'</td><td>'+money(o.total||o.totalAmount)+'</td><td>'+safe(o.paymentMethod||'—')+'<br><small>'+safe(o.paymentStatus||'')+'</small></td><td><span class="status '+statusClass(o.status)+'">'+safe(o.status||'Pending')+'</span></td><td>'+dateText(o.createdAt)+'</td><td><button type="button" class="mini-btn" data-order-details="'+safe(o.id)+'" aria-expanded="false">View details</button></td>'+(withActions?'<td><select class="status-select" data-order="'+safe(o.id)+'"><option value="pending">Pending</option><option value="accepted">Accepted</option><option value="preparing">Preparing</option><option value="ready">Ready</option><option value="out for delivery">Out for delivery</option><option value="delivered">Delivered</option><option value="rejected">Rejected</option><option value="__delete__">Remove order</option></select></td>':'')+'</tr><tr class="order-details-row hidden" data-details-row="'+safe(o.id)+'"><td colspan="'+columnCount+'"><strong>Ordered items:</strong> <span>'+detailItems+'</span></td></tr>';
  }).join('')+'</tbody></table>';
}
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-order-details]");
  if(!button)return;
  const id=button.dataset.orderDetails;
  const row=Array.from(document.querySelectorAll("[data-details-row]")).find(el=>el.dataset.detailsRow===id);
  if(!row)return;
  const opening=row.classList.contains("hidden");
  row.classList.toggle("hidden",!opening);
  button.textContent=opening?"Hide details":"View details";
  button.setAttribute("aria-expanded",String(opening));
});
function bindOrderActions(){
  $("ordersList").querySelectorAll(".status-select").forEach(sel=>{
    sel.value=String(ordersCache.find(o=>o.id===sel.dataset.order)?.status||"pending").toLowerCase();
    sel.addEventListener("change",()=>{
      if(sel.value==="__delete__"){removeOrder(sel.dataset.order);return;}
      changeStatus(sel.dataset.order,sel.value);
    });
  });
}
async function removeOrder(id){
  const order=ordersCache.find(o=>o.id===id);
  const label=order?.orderId||id.slice(-6).toUpperCase();
  try{
    await deleteDoc(doc(db,"orders",id));
    await logActivity("Order deleted",{orderId:label,customer:order?.customerName||order?.name||""});
    message("Order #"+label+" removed successfully.");
    await loadOrders();
    await loadDashboard();
  }catch(e){message("Order removal failed: "+e.message,true);}
}
async function loadOrders(){
  try{
    const snap=await getDocs(query(collection(db,"orders"),orderBy("createdAt","desc"),limit(100)));
    ordersCache=snap.docs.map(d=>({id:d.id,...d.data()}));
    renderOrdersList();
    $("ordersList").innerHTML=ordersCache.length?tableOrders(ordersCache):'<p class="muted">No orders found yet. Customer checkout must write orders to the Firestore orders collection.</p>';
    bindOrderActions();
    $("totalOrders").textContent=ordersCache.length;$("pendingOrders").textContent=ordersCache.filter(x=>["pending","new"].includes(String(x.status||"pending").toLowerCase())).length;
  }catch(e){$("ordersList").innerHTML='<p class="message">Unable to read orders: '+safe(e.message)+'</p>';}
}
async function changeStatus(id,status){
  try{await updateDoc(doc(db,"orders",id),{status,updatedAt:serverTimestamp()});message("Order status updated.");await loadOrders();}
  catch(e){message("Status update failed: "+e.message,true);await loadOrders();}
}
$("refreshOrders").addEventListener("click",loadOrders);
$("newProductBtn").addEventListener("click",()=>{resetProductForm();$("productForm").classList.remove("hidden");});
$("cancelProduct").addEventListener("click",()=>{$("productForm").classList.add("hidden");resetProductForm();});
function resetProductForm(){$("productForm").reset();$("productId").value="";$("productFormTitle").textContent="Add product";}
$("productForm").addEventListener("submit",async e=>{
  e.preventDefault();const id=$("productId").value;
  const rawPrice=$("productPrice").value.trim();const numericPrice=Number(rawPrice);
  const stockRaw=$("productStock").value.trim();const data={name:$("productName").value.trim(),price:rawPrice!==""&&Number.isFinite(numericPrice)?numericPrice:rawPrice,category:$("productCategory").value.trim(),image:$("productImage").value.trim(),active:$("productActive").checked,trackStock:$("productTrackStock").checked,stock:stockRaw===""?null:Number(stockRaw),lowStockThreshold:Number($("productLowStock").value||5),updatedAt:serverTimestamp()};
  if(!data.name||!data.category||!rawPrice||(typeof data.price==="number"&&data.price<0))return message("Please enter valid product details.",true);
  try{
if(id)await updateDoc(doc(db,"products",id),data);else await addDoc(collection(db,"products"),{...data,active:true,createdAt:serverTimestamp()});$("productForm").classList.add("hidden");resetProductForm();await logActivity(id?"Product updated":"Product added",{name:data.name});message(id?"Product updated.":"Product added.");await loadProducts();await loadDashboard();}
  catch(err){message("Product save failed: "+err.message,true);}
});
async function loadProducts(){
  try{const snap=await getDocs(collection(db,"products"));productsCache=snap.docs.map(d=>({id:d.id,...d.data()}));renderProducts();}
  catch(e){$("productsList").innerHTML='<p class="message">Unable to load products: '+safe(e.message)+'</p>';}
}
function renderProducts(){
  $("productsList").innerHTML=productsCache.length?'<table class="data-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Availability</th><th>Actions</th></tr></thead><tbody>'+productsCache.map(p=>'<tr><td>'+safe(p.name||p.title||"Unnamed")+'</td><td>'+safe(p.category||"—")+'</td><td>'+money(p.price)+'</td><td><span class="status '+(p.active===false?'rejected':'delivered')+'">'+(p.active===false?'Unavailable':'Available')+'</span></td><td><div class="row-actions"><button class="mini-btn" data-edit="'+safe(p.id)+'">Edit</button><button class="mini-btn" data-toggle="'+safe(p.id)+'">'+(p.active===false?'Enable':'Disable')+'</button><button class="mini-btn danger" data-delete="'+safe(p.id)+'">Delete</button></div></td></tr>').join("")+'</tbody></table>':'<p class="muted">No products in Firestore yet. Add your first product here.</p>';
  $("productsList").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>editProduct(b.dataset.edit)));
  $("productsList").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>removeProduct(b.dataset.delete)));
  $("productsList").querySelectorAll("[data-toggle]").forEach(b=>b.addEventListener("click",()=>toggleProduct(b.dataset.toggle)));
}
async function toggleProduct(id){const p=productsCache.find(x=>x.id===id);if(!p)return;try{await updateDoc(doc(db,"products",id),{active:p.active===false,updatedAt:serverTimestamp()});message(p.active===false?"Product is available again.":"Product marked unavailable.");await loadProducts();}catch(e){message("Availability update failed: "+e.message,true);}}
function editProduct(id){
  const p=productsCache.find(x=>x.id===id);if(!p)return;
  $("productId").value=id;$("productName").value=p.name||p.title||"";$("productPrice").value=p.price??"";$("productCategory").value=p.category||"";$("productImage").value=p.image||"";$("productActive").checked=p.active!==false;$("productTrackStock").checked=!!p.trackStock;$("productStock").value=p.stock??"";$("productLowStock").value=p.lowStockThreshold??5;
  $("productFormTitle").textContent="Edit product";$("productForm").classList.remove("hidden");window.scrollTo({top:0,behavior:"smooth"});
}
async function removeProduct(id){
  const p=productsCache.find(x=>x.id===id);
  if(!confirm("Delete this product? This cannot be undone."))return;
  try{await deleteDoc(doc(db,"products",id));await logActivity("Product deleted",{productId:id,name:p?.name||""});message("Product deleted.");await loadProducts();await loadDashboard();}
  catch(e){message("Delete failed: "+e.message,true);}
}
$("seedMenuBtn").addEventListener("click",async()=>{
  const btn=$("seedMenuBtn");btn.disabled=true;btn.textContent="Importing…";
  try{
    const snap=await getDocs(collection(db,"products"));
    const existing=new Set(snap.docs.map(d=>String(d.data().category||"").trim().toLowerCase()+"|"+String(d.data().name||d.data().title||"").trim().toLowerCase()));
    const missing=INITIAL_MENU.flatMap(([category,items])=>items
      .filter(([name])=>!existing.has(category.trim().toLowerCase()+"|"+name.trim().toLowerCase()))
      .map(([name,price])=>({name,price,category,image:"",active:true})));
    if(!missing.length){message("All 95 menu dishes are already in Firestore. No duplicate import needed.");return;}
    if(!confirm(missing.length+" missing dishes will be imported. Existing products and edited prices will not be overwritten. Continue?"))return;
    // Firestore batch limit is 500 writes; all 95 menu items fit in one batch.
    const batch=writeBatch(db);
    for(const item of missing){
      const ref=doc(collection(db,"products"));
      batch.set(ref,{...item,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    }
    await batch.commit();
    message("Success! "+missing.length+" dishes imported. Total original menu: 95.");
    await loadProducts();await loadDashboard();
  }catch(e){
    const detail=e.code==="permission-denied"
      ?"Firestore permission denied. Check that the signed-in admin UID matches the UID allowed in Firestore Rules."
      :e.code==="unauthenticated"
      ?"Admin session is not authenticated. Sign in again with the authorized admin Gmail."
      :e.message;
    message("Import failed: "+detail,true);
  }finally{btn.disabled=false;btn.textContent="Import existing 95 dishes";}
});


// Free live alerts: Firestore listener works while this Admin Panel stays open.
let liveOrdersUnsubscribe = null;
$("enablePushBtn").addEventListener("click", async () => {
  const btn = $("enablePushBtn");
  btn.disabled = true;
  try {
    if (!("Notification" in window)) throw new Error("This browser does not support notifications.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error("Notification permission was not granted.");
    if (liveOrdersUnsubscribe) liveOrdersUnsubscribe();
    let firstSnapshot = true;
    liveOrdersUnsubscribe = onSnapshot(
      query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(100)),
      async snapshot => {
        if (firstSnapshot) {
          firstSnapshot = false;
          btn.textContent = "✓ Live alerts active";
          message("Live order alerts are active while this Admin Panel remains open.");
          return;
        }
        const added = snapshot.docChanges().filter(change => change.type === "added");
        for (const change of added) {
          const order = change.doc.data();
          const orderNumber = order.orderId || change.doc.id.slice(-6).toUpperCase();
          const total = money(order.total || order.totalAmount);
          try {
            const registration = await navigator.serviceWorker.ready;
            await registration.showNotification("New Shreeji order", {
              body: "Order #" + orderNumber + " · " + total + ". Open Admin Panel to manage it.",
              icon: "./logo.png",
              badge: "./logo.png",
              tag: "shreeji-order-" + change.doc.id,
              data: { url: "./admin.html" }
            });
          } catch (notifyError) {
            if (Notification.permission === "granted") {
              new Notification("New Shreeji order", {
                body: "Order #" + orderNumber + " · " + total
              });
            }
          }
        }
        await loadOrders();
        await loadDashboard();
      },
      err => {
        message("Live order alerts stopped: " + err.message, true);
        btn.textContent = "🔔 Enable live alerts";
        liveOrdersUnsubscribe = null;
      }
    );
  } catch (err) {
    message("Live alert setup: " + err.message, true);
    btn.textContent = "🔔 Enable live alerts";
  } finally {
    btn.disabled = false;
  }
});

/* Advanced admin tools: order search, reports, coupons and audit history. */
function renderOrdersList(){
 const q=($("orderSearch")?.value||"").trim().toLowerCase(), st=($("orderStatusFilter")?.value||"").toLowerCase();
 const filtered=ordersCache.filter(o=>{
  const hay=[o.orderId,o.id,o.customerName,o.name,o.phone,o.address].join(" ").toLowerCase();
  return (!q||hay.includes(q))&&(!st||String(o.status||"pending").toLowerCase()===st);
 });
 $("ordersList").innerHTML=filtered.length?tableOrders(filtered):'<p class="muted">No matching orders.</p>';
 bindOrderActions();
}
$("orderSearch")?.addEventListener("input",renderOrdersList);
$("orderStatusFilter")?.addEventListener("change",renderOrdersList);
$("applyReportBtn")?.addEventListener("click",renderReports);
function reportRows(){
 const from=$("reportFrom")?.value?new Date($("reportFrom").value+"T00:00:00"):null;
 const to=$("reportTo")?.value?new Date($("reportTo").value+"T23:59:59"):null;
 return ordersCache.filter(o=>{const d=o.createdAt?.toDate?o.createdAt.toDate():new Date(o.createdAt);return (!from||d>=from)&&(!to||d<=to);});
}
function renderReports(){
 const rows=reportRows(),sum=rows.reduce((s,o)=>s+(Number(o.total??o.totalAmount)||0),0);
 $("reportOrders").textContent=rows.length;$("reportSales").textContent=money(sum);$("reportAverage").textContent=money(rows.length?sum/rows.length:0);
 const byStatus={};rows.forEach(o=>{const s=String(o.status||"pending");byStatus[s]=(byStatus[s]||0)+1;});
 $("reportSummary").innerHTML='<table class="data-table"><thead><tr><th>Status</th><th>Orders</th></tr></thead><tbody>'+Object.entries(byStatus).map(([s,n])=>'<tr><td>'+safe(s)+'</td><td>'+n+'</td></tr>').join("")+'</tbody></table>';
}
$("exportReportBtn")?.addEventListener("click",()=>{
 const rows=reportRows(),head=["Order ID","Customer","Phone","Order type","Total","Payment","Payment status","Status","Created"];
 const cell=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
 const lines=[head,...rows.map(o=>[o.orderId||o.id,o.customerName||o.name,o.phone,o.orderType,o.total??o.totalAmount,o.paymentMethod,o.paymentStatus,o.status,dateText(o.createdAt)])].map(r=>r.map(cell).join(","));
 const blob=new Blob(["\uFEFF"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="shreeji-sales-report.csv";a.click();URL.revokeObjectURL(url);
});
function clearCouponForm(){ $("couponForm").reset();$("couponId").value="";$("couponActive").checked=true;$("couponMinimum").value=0; }
$("couponCancel")?.addEventListener("click",clearCouponForm);
$("couponForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const id=$("couponId").value,code=$("couponCode").value.trim().toUpperCase(),type=$("couponType").value,value=Number($("couponValue").value),minimum=Number($("couponMinimum").value||0),expiry=$("couponExpiry").value;
 if(!/^[A-Z0-9_-]{3,24}$/.test(code)||!Number.isFinite(value)||value<=0||(type==="percent"&&value>100))return message("Enter a valid coupon code and discount.",true);
 const data={code,type,value,minimumOrder:minimum,expiry:expiry||"",active:$("couponActive").checked,updatedAt:serverTimestamp()};
 try{if(id)await updateDoc(doc(db,"coupons",id),data);else await addDoc(collection(db,"coupons"),{...data,createdAt:serverTimestamp()});await logActivity(id?"Coupon updated":"Coupon created",{code});clearCouponForm();await loadCoupons();message("Coupon saved.");}
 catch(err){message("Coupon save failed. Check admin Firestore rules: "+err.message,true);}
});
async function loadCoupons(){
 try{const snap=await getDocs(collection(db,"coupons"));const items=snap.docs.map(d=>({id:d.id,...d.data()}));
 $("couponsList").innerHTML=items.length?'<table class="data-table"><thead><tr><th>Code</th><th>Discount</th><th>Minimum</th><th>Expiry</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+items.map(c=>'<tr><td>'+safe(c.code)+'</td><td>'+safe(c.type==="percent"?c.value+"%":money(c.value))+'</td><td>'+money(c.minimumOrder||0)+'</td><td>'+safe(c.expiry||"—")+'</td><td>'+ (c.active?'Active':'Inactive')+'</td><td><button class="mini-btn" data-coupon-edit="'+safe(c.id)+'">Edit</button> <button class="mini-btn danger" data-coupon-delete="'+safe(c.id)+'">Delete</button></td></tr>').join("")+'</tbody></table>':'<p class="muted">No coupons yet. Create your first coupon above.</p>';
 $("couponsList").querySelectorAll("[data-coupon-edit]").forEach(b=>b.addEventListener("click",()=>{const c=items.find(x=>x.id===b.dataset.couponEdit);$("couponId").value=c.id;$("couponCode").value=c.code||"";$("couponType").value=c.type||"percent";$("couponValue").value=c.value||"";$("couponMinimum").value=c.minimumOrder||0;$("couponExpiry").value=c.expiry||"";$("couponActive").checked=c.active!==false;window.scrollTo({top:0,behavior:"smooth"});}));
 $("couponsList").querySelectorAll("[data-coupon-delete]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Delete this coupon?"))return;try{const c=items.find(x=>x.id===b.dataset.couponDelete);await deleteDoc(doc(db,"coupons",c.id));await logActivity("Coupon deleted",{code:c.code});await loadCoupons();}catch(e){message("Coupon delete failed: "+e.message,true);}}));
 }catch(e){$("couponsList").innerHTML='<p class="message">Could not load coupons: '+safe(e.message)+'</p>';}
}
async function loadActivity(){
 try{const snap=await getDocs(query(collection(db,"adminActivity"),orderBy("createdAt","desc"),limit(50)));const rows=snap.docs.map(d=>d.data());
 $("activityList").innerHTML=rows.length?'<table class="data-table"><thead><tr><th>Action</th><th>Details</th><th>Admin</th><th>Date</th></tr></thead><tbody>'+rows.map(a=>'<tr><td>'+safe(a.action)+'</td><td>'+safe(JSON.stringify(a.details||{}))+'</td><td>'+safe(a.actor)+'</td><td>'+dateText(a.createdAt)+'</td></tr>').join("")+'</tbody></table>':'<p class="muted">No activity recorded yet.</p>';
 }catch(e){$("activityList").innerHTML='<p class="message">Activity log unavailable: '+safe(e.message)+'</p>';}
}
$("refreshActivity")?.addEventListener("click",loadActivity);


$("galleryForm")?.addEventListener("submit",async e=>{e.preventDefault();const file=$("galleryFile").files[0],title=$("galleryTitle").value.trim();if(!file||!file.type.startsWith("image/"))return message("Choose a valid photo first.",true);const btn=$("galleryForm").querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Uploading…";try{const path="food-gallery/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const fileRef=storageRef(storage,path);await uploadBytes(fileRef,file,{contentType:file.type});const url=await getDownloadURL(fileRef);await addDoc(collection(db,"foodGallery"),{title,image:url,storagePath:path,createdAt:serverTimestamp()});await logActivity("Gallery photo uploaded",{title});$("galleryForm").reset();await loadGallery();message("Photo uploaded to Food Gallery.");}catch(err){message("Gallery upload failed: "+err.message+" Check Firebase Storage is enabled and rules allow signed-in admin uploads.",true);}finally{btn.disabled=false;btn.textContent="Upload to Gallery";}});
async function loadGallery(){try{const snap=await getDocs(query(collection(db,"foodGallery"),orderBy("createdAt","desc")));const rows=snap.docs.map(d=>({id:d.id,...d.data()}));$("galleryList").innerHTML=rows.length?'<div class="gallery-admin-grid">'+rows.map(x=>'<article class="gallery-admin-card"><img src="'+safe(x.image)+'" alt="'+safe(x.title)+'"><div><b>'+safe(x.title||"Food photo")+'</b><button class="mini-btn danger" data-gallery-delete="'+safe(x.id)+'">Delete</button></div></article>').join("")+'</div>':'<p class="muted">No uploaded gallery photos yet.</p>';$("galleryList").querySelectorAll("[data-gallery-delete]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Remove this gallery photo?"))return;try{await deleteDoc(doc(db,"foodGallery",b.dataset.galleryDelete));await logActivity("Gallery photo deleted");await loadGallery();message("Gallery photo removed.");}catch(err){message("Could not delete photo: "+err.message,true);}}));}catch(err){$("galleryList").innerHTML='<p class="message">Could not load gallery: '+safe(err.message)+'</p>';}}
