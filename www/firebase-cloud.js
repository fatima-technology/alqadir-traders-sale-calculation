// AL QADIR TRADERS SALE — Firebase auth, owner approval and manual cloud backup.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
 getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,
 signOut,setPersistence,browserLocalPersistence,browserSessionPersistence,updateProfile,sendPasswordResetEmail,
 updatePassword,reauthenticateWithCredential,EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
 getFirestore,doc,getDoc,setDoc,serverTimestamp,collection,getDocs,updateDoc,onSnapshot
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const OWNER_UID="wC4l6PFQA8csi1DZTwsQEMuwOAk1";
const $=id=>document.getElementById(id);
let auth,dbCloud,currentUser=null,profile=null,firebaseReady=false,liveUnsub=null,cloudWriteTimer=null,applyingCloud=false,liveSyncEnabled=false,liveAlive=false,liveLastRestart=0,lastOffWarn=0,lastCloudHash='',syncError='';
const COMPANY_DATA_REF=()=>doc(dbCloud,'companies','al-qadir-traders','agency','main');
const CLOUD_MAX_BYTES=850000;
const statusEl=()=> $("aqCloudStatus");
let loginFlow=false;
const boot=(()=>{const el=$('aqBoot');if(!el)return{show(){},step(){},waitCloud(){},done(){}};
 const T={1:['Firebase se connect ho raha hai…','Secure connection ban rahi hai',22],2:['Account verify ho raha hai…','Aapki pehchan check ho rahi hai',58],3:['Business data load ho raha hai…','Sale, stock aur recovery tayyar ho rahi hai',88]};
 let t0=Date.now(),timer=null,fb=null;
 const set=n=>{const [a,b,p]=T[n];$('aqbTitle').textContent=a;$('aqbSub').textContent=b;$('aqbFill').style.width=p+'%';el.querySelectorAll('.aqb-steps li').forEach(li=>{const s=+li.dataset.s;li.className=s<n?'ok':s===n?'on':'';});};
 return{
  show(n=1,loud=false){clearTimeout(timer);clearTimeout(fb);t0=Date.now();el.classList.toggle('quiet',!loud);el.style.display='flex';void el.offsetWidth;el.classList.remove('done');set(n);},
  step:set,
  waitCloud(){set(3);clearTimeout(fb);fb=setTimeout(()=>boot.done(),8000);},
  done(){clearTimeout(fb);if(el.classList.contains('done'))return;$('aqbFill').style.width='100%';el.querySelectorAll('.aqb-steps li').forEach(li=>li.className='ok');const wait=el.classList.contains('quiet')?0:Math.max(0,450-(Date.now()-t0));clearTimeout(timer);timer=setTimeout(()=>{el.classList.add('done');setTimeout(()=>{if(el.classList.contains('done'))el.style.display='none';},500);},wait);}
 };})();
const say=(m,ok=false)=>{const e=statusEl();if(e){e.textContent=m;e.style.color=ok?'#137a49':'#b45309';}aqToast(m,ok);};
function aqToast(m,ok=false){try{let d=document.getElementById('aqToast');if(!d){d=document.createElement('div');d.id='aqToast';d.style.cssText='position:fixed;top:14px;left:50%;transform:translateX(-50%) translateY(-8px);z-index:99999;max-width:min(92vw,560px);padding:12px 18px;border-radius:12px;font:700 13.5px Inter,system-ui,sans-serif;color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;line-height:1.45';document.body.appendChild(d);}d.textContent=m;d.style.background='#ffffff';d.style.color='#17212b';d.style.border='1px solid #e7eaf0';d.style.borderLeft='5px solid '+(ok?'#15803d':'#d97706');d.style.opacity='1';d.style.transform='translateX(-50%) translateY(0)';clearTimeout(d._t);d._t=setTimeout(()=>{d.style.opacity='0';d.style.transform='translateX(-50%) translateY(-8px)';},ok?5000:9000);}catch(_){}}
window.aqToast=aqToast;
const authMessage=(m,t='error')=>{const e=$('aqAuthMessage');if(e){e.textContent=m;e.className='aq-auth-message show '+t;}};
const clearMsg=()=>{const e=$('aqAuthMessage');if(e){e.textContent='';e.className='aq-auth-message';}};
const err=e=>({
 'auth/invalid-credential':'Email ya password ghalat hai.',
 'auth/email-already-in-use':'Is email par account pehle se bana hua hai.',
 'auth/weak-password':'Password kam az kam 6 characters ka hona chahiye.',
 'auth/invalid-email':'Email address durust nahi hai.',
 'auth/too-many-requests':'Bohat zyada attempts. Kuch dair baad koshish karein.',
 'auth/network-request-failed':'Internet nahi hai. Pehli dafa login ke liye internet zaroori hai; uske baad system offline bhi chalta hai.',
 'auth/operation-not-allowed':'Firebase Console mein Email/Password enable karein.',
 'auth/user-disabled':'Ye account disable kar diya gaya hai.',
 'auth/user-not-found':'Is email par koi account nahi mila.',
 'auth/wrong-password':'Email ya password ghalat hai.',
 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':'Firebase API key ghalat hai — firebase-config.js check karein.'
}[e.code]||e.message||'Authentication error.');
function setGate(v){const g=$('aqAuthGate');if(g)g.hidden=!v;document.body.style.overflow=v?'hidden':'';}
function mode(m){const l=m==='login';$('aqAuthLoginForm').hidden=!l;$('aqAuthRegisterForm').hidden=l;$('aqAuthTabLogin').classList.toggle('active',l);$('aqAuthTabRegister').classList.toggle('active',!l);clearMsg();}
function busy(id,v){const b=$(id);if(!b)return;if(v){b.dataset.old=b.textContent;b.textContent='Please wait…';b.disabled=true;}else{b.textContent=b.dataset.old||b.textContent;b.disabled=false;delete b.dataset.old;}}
function showNotice(title,detail,showSignout=true){
 boot.done();
 let el=$('aqAccessNotice');if(!el){el=document.createElement('div');el.id='aqAccessNotice';el.style.cssText='position:fixed;inset:0;z-index:999998;background:linear-gradient(135deg,#07122e,#160b38);display:flex;align-items:center;justify-content:center;padding:20px;color:#fff;font-family:system-ui';document.body.appendChild(el);}
 el.innerHTML=`<div style="width:min(440px,100%);padding:30px;border:1px solid #4269a8;border-radius:20px;background:#101d43;text-align:center;box-shadow:0 0 35px #006caa55"><div style="font-size:38px;margin-bottom:12px">🔐</div><h2 style="margin:0 0 10px">${title}</h2><p style="color:#c5d5f4;line-height:1.6">${detail}</p>${showSignout?'<button id="aqNoticeLogout" style="margin-top:15px;padding:12px 24px;border:0;border-radius:30px;background:linear-gradient(90deg,#773cff,#00bfe5);color:white;font-weight:700;cursor:pointer">Sign Out</button>':''}</div>`;
 el.style.display='flex';$('aqNoticeLogout')?.addEventListener('click',()=>signOut(auth));
}
function hideNotice(){const e=$('aqAccessNotice');if(e)e.style.display='none';}
function addOwnerPanel(){
 if($('aqOwnerPanel'))return;
 const p=document.createElement('section');p.id='aqOwnerPanel';p.style.cssText='position:fixed;right:16px;bottom:16px;z-index:99990;width:min(560px,calc(100vw - 32px));max-height:80vh;overflow:auto;background:#101a35;color:#f4f7ff;border:1px solid #4777bb;border-radius:16px;box-shadow:0 12px 45px #0008;padding:16px;font:14px system-ui;display:none';
 p.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><b style="font-size:17px">Owner — User Management</b><div style="font-size:12px;color:#a9c4eb">Approve registrations and assign access</div></div><button id="aqOwnerClose" style="background:#26385d;color:white;border:0;border-radius:8px;padding:7px 12px">Close</button></div><div id="aqOwnerUsers" style="margin-top:14px">Loading users…</div>`;
 document.body.appendChild(p);$('aqOwnerClose').onclick=()=>p.style.display='none';
 const b=document.createElement('button');b.id='aqOwnerOpen';b.textContent='👥';b.title='User Management';b.setAttribute('aria-label','User Management');b.style.cssText='position:fixed;right:12px;bottom:76px;z-index:99989;width:46px;height:46px;border:0;border-radius:50%;padding:0;font-size:21px;line-height:46px;text-align:center;background:linear-gradient(90deg,#743bff,#00bde8);color:white;box-shadow:0 5px 24px #00bde855;cursor:pointer;display:none';
 b.onclick=()=>{p.style.display='block';loadUsers();};document.body.appendChild(b);
}
const moduleNames=['Dashboard','Sales','Invoices','Stock','Market Credit','Recovery','Expenses','Reports','User Management','Settings'];
const actions=['view','add','edit','delete','approve','export','print'];
async function loadUsers(){
 const root=$('aqOwnerUsers');if(!root)return;root.textContent='Loading users…';
 try{
  const snap=await getDocs(collection(dbCloud,'userProfiles'));
  const users=snap.docs.map(d=>({id:d.id,...d.data()}));
  if(!users.length){root.textContent='No registered users yet.';return;}
  root.innerHTML='';
  users.sort((a,b)=>(a.status==='pending'?-1:1)-(b.status==='pending'?-1:1));
  for(const u of users){
   const card=document.createElement('div');card.style.cssText='padding:12px;margin:10px 0;border:1px solid #344c78;border-radius:12px;background:#17264a';
   const heading=document.createElement('div');heading.style.cssText='display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap';
   const who=document.createElement('div');who.innerHTML=`<b>${escapeHtml(u.requestedName||u.displayName||'Unnamed')}</b><div style="font-size:12px;color:#abc2e8">${escapeHtml(u.email||u.id)}</div>`;
   const state=document.createElement('span');state.textContent=(u.status||'unknown').toUpperCase();state.style.cssText='font-size:11px;padding:4px 8px;border-radius:20px;background:'+(u.status==='approved'?'#145b43':u.status==='pending'?'#76551b':'#673044');
   heading.append(who,state);card.append(heading);
   if(u.id===OWNER_UID){const own=document.createElement('p');own.textContent='Main Owner — Full Access';own.style.color='#8be7ff';card.append(own);root.append(card);continue;}
   const name=document.createElement('input');name.value=u.displayName||u.requestedName||'';name.placeholder='Display name';name.style.cssText=inputStyle();card.append(name);
   const role=document.createElement('input');role.value=u.role&&u.role!=='pending'?u.role:'';role.placeholder='Role e.g. Admin, Booker, KPO';role.style.cssText=inputStyle();card.append(role);
   const permTitle=document.createElement('div');permTitle.textContent='Module permissions';permTitle.style.cssText='font-weight:700;margin:9px 0 5px';card.append(permTitle);
   const perms={...(u.permissions||{})};
   const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px';
   for(const mod of moduleNames){const line=document.createElement('label');line.style.cssText='font-size:12px;color:#d8e6ff;display:flex;gap:5px;align-items:center;flex-wrap:wrap';
    const cb=document.createElement('input');cb.type='checkbox';cb.checked=!!(perms[mod]?.view);cb.dataset.mod=mod;line.append(cb,document.createTextNode(mod));grid.append(line);}
   card.append(grid);
   const detail=document.createElement('details');detail.style.marginTop='8px';const sum=document.createElement('summary');sum.textContent='Advanced actions (Add/Edit/Delete/Approve/Export/Print)';detail.append(sum);
   const advanced=document.createElement('div');advanced.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-top:8px';
   for(const mod of moduleNames){for(const act of actions.filter(x=>x!=='view')){const line=document.createElement('label');line.style.cssText='font-size:11px;display:flex;gap:4px;align-items:center;color:#d8e6ff';
     const cb=document.createElement('input');cb.type='checkbox';cb.dataset.mod=mod;cb.dataset.act=act;cb.checked=!!(perms[mod]?.[act]);line.append(cb,document.createTextNode(mod+' — '+act));advanced.append(line);}}
   detail.append(advanced);card.append(detail);
   const save=document.createElement('button');save.textContent=u.status==='approved'?'Save Permissions':'Approve & Assign Access';save.style.cssText='margin-top:12px;padding:10px 14px;border:0;border-radius:20px;background:linear-gradient(90deg,#743bff,#00bde8);color:white;font-weight:700;cursor:pointer;width:100%';
   save.onclick=async()=>{
    const pms={};grid.querySelectorAll('input').forEach(cb=>{if(cb.checked){pms[cb.dataset.mod]=pms[cb.dataset.mod]||{};pms[cb.dataset.mod].view=true;}});
    advanced.querySelectorAll('input').forEach(cb=>{if(cb.checked){pms[cb.dataset.mod]=pms[cb.dataset.mod]||{};pms[cb.dataset.mod][cb.dataset.act]=true;}});
    if(!name.value.trim()||!role.value.trim())return alert('Display name aur role enter karein.');
    save.disabled=true;
    try{await updateDoc(doc(dbCloud,'userProfiles',u.id),{displayName:name.value.trim(),role:role.value.trim(),permissions:pms,status:'approved',approvedBy:OWNER_UID,approvedAt:serverTimestamp()});alert('User approved / permissions updated.');loadUsers();}
    catch(e){alert('Save failed: '+(e.code||e.message));save.disabled=false;}
   };
   const suspend=document.createElement('button');suspend.textContent=u.status==='suspended'?'Reactivate':'Suspend';suspend.style.cssText='margin:8px 0 0 8px;padding:9px 13px;border:1px solid #8a5570;border-radius:18px;background:transparent;color:#ffd5e2;cursor:pointer';
   suspend.onclick=async()=>{try{await updateDoc(doc(dbCloud,'userProfiles',u.id),{status:u.status==='suspended'?'approved':'suspended'});loadUsers();}catch(e){alert('Update failed: '+e.message);}};
   const row=document.createElement('div');row.append(save,suspend);card.append(row);root.append(card);
  }
 }catch(e){root.textContent='Could not load users: '+(e.code||e.message);}
}
function inputStyle(){return 'width:100%;padding:9px;margin-top:8px;border-radius:8px;border:1px solid #46628d;background:#0b1633;color:white;box-sizing:border-box'}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

$('aqAuthTabLogin')?.addEventListener('click',()=>mode('login'));
$('aqAuthTabRegister')?.addEventListener('click',()=>mode('register'));
$('aqAuthGoRegister')?.addEventListener('click',()=>mode('register'));
$('aqAuthGoLogin')?.addEventListener('click',()=>mode('login'));
document.querySelectorAll('[data-toggle]').forEach(b=>b.addEventListener('click',()=>{const i=$(b.dataset.toggle);if(i){i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'Show':'Hide';}}));
$('aqAuthLoginForm')?.addEventListener('submit',async e=>{e.preventDefault();clearMsg();if(!firebaseReady)return authMessage('Firebase connection unavailable.');loginFlow=true;busy('aqAuthLoginSubmit',true);try{await setPersistence(auth,$('aqAuthRemember')?.checked?browserLocalPersistence:browserSessionPersistence);await signInWithEmailAndPassword(auth,$('aqAuthLoginEmail').value.trim(),$('aqAuthLoginPassword').value);$('aqAuthLoginPassword').value='';}catch(x){loginFlow=false;authMessage(err(x));}finally{busy('aqAuthLoginSubmit',false);}});
$('aqAuthRegisterForm')?.addEventListener('submit',async e=>{
 e.preventDefault();clearMsg();if(!firebaseReady)return authMessage('Firebase connection unavailable.');
 const name=$('aqAuthFullName').value.trim(),email=$('aqAuthRegisterEmail').value.trim(),pw=$('aqAuthRegisterPassword').value,cp=$('aqAuthConfirmPassword').value;
 if(name.length<2)return authMessage('Full name kam az kam 2 characters ka hona chahiye.');
 if(pw.length<6)return authMessage('Password minimum 6 characters hona chahiye.');
 if(pw!==cp)return authMessage('Password aur Confirm Password match nahi karte.');
 loginFlow=true;busy('aqAuthRegisterSubmit',true);
 try{
  await setPersistence(auth,$('aqAuthRemember')?.checked?browserLocalPersistence:browserSessionPersistence);const c=await createUserWithEmailAndPassword(auth,email,pw);await updateProfile(c.user,{displayName:name});
  if(c.user.uid===OWNER_UID){
   await setDoc(doc(dbCloud,'userProfiles',c.user.uid),{uid:c.user.uid,email:c.user.email,requestedName:name,displayName:name,status:'approved',role:'Owner',permissions:{all:true},createdAt:serverTimestamp(),approvedBy:OWNER_UID});
  }else{
   await setDoc(doc(dbCloud,'userProfiles',c.user.uid),{uid:c.user.uid,email:c.user.email,requestedName:name,displayName:name,status:'pending',role:'pending',permissions:{},createdAt:serverTimestamp()});
  }
  $('aqAuthRegisterPassword').value='';$('aqAuthConfirmPassword').value='';
  authMessage(c.user.uid===OWNER_UID?'Owner account initialized.':'Account created. Owner approval required before system access.','ok');
 }catch(x){loginFlow=false;authMessage(err(x));}finally{busy('aqAuthRegisterSubmit',false);}
});
$('aqAuthForgot')?.addEventListener('click',async()=>{clearMsg();const email=$('aqAuthLoginEmail').value.trim();if(!email)return authMessage('Pehle email enter karein.');try{await sendPasswordResetEmail(auth,email);authMessage('Password reset email bhej di gayi hai.','ok');}catch(e){authMessage(err(e));}});

try{
 const app=initializeApp(firebaseConfig);auth=getAuth(app);dbCloud=getFirestore(app);firebaseReady=true;
 window.AQ_FIREBASE={app,auth,db:dbCloud,connected:true};
 addOwnerPanel();
 onAuthStateChanged(auth,async user=>{
  currentUser=user||null;profile=null;
  if(!user){boot.done();setGate(true);hideNotice();$('aqOwnerOpen').style.display='none';renderSyncBanner();pill();return;}
  boot.show(2,loginFlow);loginFlow=false;setGate(false);
  if(user.uid===OWNER_UID){
   try{
    if(navigator.onLine){const ref=doc(dbCloud,'userProfiles',user.uid),s=await getDoc(ref);
    if(!s.exists())await setDoc(ref,{uid:user.uid,email:user.email,requestedName:user.displayName||'Owner',displayName:user.displayName||'Owner',status:'approved',role:'Owner',permissions:{all:true},createdAt:serverTimestamp(),approvedBy:OWNER_UID});}
   }catch(e){console.warn('Owner profile check skipped (offline):',e&&e.code);}
   profile={status:'approved',role:'Owner',permissions:{all:true}};
   hideNotice();$('aqOwnerOpen').style.display='block';
  }else{
   const PK='aq_profile_'+user.uid;
   try{if(!navigator.onLine)throw new Error('offline');const s=await getDoc(doc(dbCloud,'userProfiles',user.uid));profile=s.exists()?s.data():null;if(profile&&profile.status==='approved'){try{localStorage.setItem(PK,JSON.stringify({status:profile.status,role:profile.role,permissions:profile.permissions||{}}));}catch(_){}}else{try{localStorage.removeItem(PK);}catch(_){}}}
   catch(e){try{const c=JSON.parse(localStorage.getItem(PK)||'null');if(c&&c.status==='approved')profile=c;}catch(_){}if(!profile)console.warn('Profile unavailable offline',e&&e.message);}
   $('aqOwnerOpen').style.display='none';
   if(!profile){showNotice('Registration Pending','Your account request is being registered. Please sign out and contact the Owner.');return;}
   if(profile.status!=='approved'){showNotice(profile.status==='suspended'?'Account Suspended':'Waiting for Owner Approval',profile.status==='suspended'?'Your account has been suspended. Contact the Owner.':'Your account has been created. The Owner must approve your account and assign your role before you can access business data.');return;}
   hideNotice();
  }
  const email=$('aqCloudSignedIn');if(email)email.textContent=user.email||'Signed in';const pwe=$('aqPwEmail');if(pwe)pwe.textContent='Account: '+(user.email||'');
  ['aqCloudUpload','aqCloudRestore','aqCloudSignOut','aqCloudLiveStart'].forEach(id=>{const b=$(id);if(b)b.disabled=false;});
  const repairBtn=$('aqCloudRepairBtn');if(repairBtn)repairBtn.disabled=user.uid!==OWNER_UID;
  if(user.uid!==OWNER_UID){if(navigator.onLine)boot.waitCloud();else boot.done();startSharedCloudListener();}
  say(user.uid===OWNER_UID?'Signed in as Main Owner. Full access.':'Approved user: '+(profile?.role||'User'),true);
  if(user.uid===OWNER_UID){boot.done();if(navigator.onLine)startSharedCloudListener();}
  renderSyncBanner();pill();
  if(window.AQ_AUTO_BACKUP_CHECK)window.AQ_AUTO_BACKUP_CHECK('signin');
 });
}catch(e){console.error(e);boot.done();setGate(true);authMessage('Firebase setup error: '+e.message);say('Firebase error: '+e.message);}
/* Stable content hash: keys ki tartib badalne se hash nahi badalta, is liye
   Firestore se wapas aya data bhi waisa hi pehchana jata hai jaisa bheja tha. */
function aqStableStringify(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(aqStableStringify).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+aqStableStringify(v[k])).join(',')+'}';
}
function aqDataHash(d){
 const s=aqStableStringify(d||{});let h=5381;
 for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;
 return 'h'+h.toString(36)+':'+s.length;
}
/* Logo aur icons device-local hain, business data nahi. brandLogo akela
   ~580 KB ka tha — cloud payload ka 80% — is liye ye teen keys cloud par
   jati hi nahi (payload ~724 KB se ~142 KB). Local backup (Download Full
   Backup) mein ye rehti hain, aur cloud data apply hote waqt is device
   ki apni values mehfooz rehti hain. */
const AQ_LOCAL_ONLY_KEYS=['brandLogo','reportLogos','tabIcons','faviconData'];
function aqStripLocalOnly(data){
 if(!data||typeof data!=='object')return data;
 const out={...data};
 AQ_LOCAL_ONLY_KEYS.forEach(k=>delete out[k]);
 return out;
}
/* _ts ko chor kar stable content — row ki pehchan aur tabdeeli check ke liye */
function aqStableNoTs(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(aqStableNoTs).join(',')+']';
 return '{'+Object.keys(v).filter(k=>k!=='_ts').sort().map(k=>JSON.stringify(k)+':'+aqStableNoTs(v[k])).join(',')+'}';
}
const aqTsOf=x=>{const t=Number(x&&x._ts);return Number.isFinite(t)&&t>0?t:0;};
function aqRowKeyOf(x){
 if(!x||typeof x!=='object')return 'v:'+aqStableNoTs(x);
 if(x.id)return 'id:'+x.id;
 if(x.date)return 'date:'+x.date;
 return 'row:'+aqStableNoTs(x);
}
/* Tombstones dono taraf se milte hain — har key par bara (naya) time rehta hai */
function aqMergeDeleted(l,c){
 const out={};
 [c,l].forEach(src=>{
  if(!src||typeof src!=='object')return;
  Object.keys(src).forEach(col=>{
   const m=src[col];
   if(!m||typeof m!=='object')return;
   out[col]=out[col]||{};
   Object.keys(m).forEach(key=>{const t=Number(m[key])||0;if(t>(out[col][key]||0))out[col][key]=t;});
  });
 });
 return out;
}
/* Newest-wins merge: dono taraf ki tamam rows rehti hain (union), lekin
   aik hi row ki do copies hon to jis ka _ts bara hai (nayi tabdeeli) wahi
   jeetti hai — purani device ki copy nayi figures ko nahi kuchal sakti.
   _ts barabar ho (purani rows jin par _ts hai hi nahi, dono 0) aur content
   alag ho to is device (local) ki copy rehti hai; pehle se bigdi hui halat
   merge se nahi, Owner Repair button se theek hoti hai.
   Delete ki hui row tombstone se bahir rehti hai jab tak us se nayi
   tabdeeli (_ts tombstone se bara) na aa jaye. */
function aqMergeCloudData(local,cloud){
 const out={},keys=new Set([...Object.keys(cloud||{}),...Object.keys(local||{})]);
 const deleted=aqMergeDeleted(local?local._deleted:null,cloud?cloud._deleted:null);
 for(const k of keys){
  if(k==='_deleted'){out[k]=deleted;continue;}
  const lv=local?local[k]:undefined,cv=cloud?cloud[k]:undefined;
  if(Array.isArray(lv)||Array.isArray(cv)){
   const tomb=deleted[k]||{};
   const pos=new Map(),rows=[];
   const put=x=>{
    const key=aqRowKeyOf(x);
    if(pos.has(key)){
     if(aqTsOf(x)>=aqTsOf(rows[pos.get(key)]))rows[pos.get(key)]=x;
    }else{pos.set(key,rows.length);rows.push(x);}
   };
   (Array.isArray(cv)?cv:[]).forEach(put);
   (Array.isArray(lv)?lv:[]).forEach(put);
   out[k]=rows.filter(x=>{
    const t=Number(tomb[aqRowKeyOf(x)])||0;
    return !(t>0&&t>=aqTsOf(x));
   });
   if(k==='shops'){
    /* Do devices offline aik hi nayi shop add kar dein to same-name/
       different-id rows ban jati hain (auto-add, Build 2026-12-15.2).
       Entries shop ko NAAM se refer karti hain — shopId code mein kahin
       nahi — is liye aik naam ki aik hi row rakho: nayi _ts wali jeetti
       hai, _ts barabar ho to jis par booker laga hai wo. Tombstone
       filter oopar pehle ho chuka hai, delete ki hui shop dedupe se
       wapas nahi ati. */
    const byName=new Map(),deduped=[];
    out[k].forEach(x=>{
     const nm=String((x&&x.name)||'').trim().replace(/\s+/g,' ').toLowerCase();
     if(!nm){deduped.push(x);return}
     if(!byName.has(nm)){byName.set(nm,deduped.length);deduped.push(x);return}
     const cur=deduped[byName.get(nm)];
     const better=aqTsOf(x)>aqTsOf(cur)||(aqTsOf(x)===aqTsOf(cur)&&!String(cur.booker||'').trim()&&String(x.booker||'').trim());
     if(better)deduped[byName.get(nm)]=x;
    });
    out[k]=deduped;
   }
  }else if(k==='dailyInputs'&&((lv&&typeof lv==='object')||(cv&&typeof cv==='object'))){
   const tomb=deleted.dailyInputs||{};
   const ld=lv&&typeof lv==='object'?lv:{},cd=cv&&typeof cv==='object'?cv:{};
   const merged={};
   new Set([...Object.keys(cd),...Object.keys(ld)]).forEach(d=>{
    const c=cd[d],l=ld[d];
    const win=l&&c?(aqTsOf(l)>=aqTsOf(c)?l:c):(l||c);
    const t=Number(tomb['date:'+d])||0;
    if(t>0&&t>=aqTsOf(win))return;
    merged[d]=win;
   });
   out[k]=merged;
  }else if(lv&&cv&&typeof lv==='object'&&typeof cv==='object'){
   const merged={...cv,...lv};
   /* boolean true flags kabhi na khoyen — migration flags (ahmadLedgerV1,
      ownerKhataV2) aik dafa lag jayen to dobara nahi chalne chahiye */
   Object.keys(merged).forEach(f=>{if(cv[f]===true||lv[f]===true)merged[f]=true;});
   out[k]=merged;
  }else{
   out[k]=lv!==undefined?lv:cv;
  }
 }
 if(!('_deleted' in out))out._deleted=deleted;
 return out;
}
/* Cloud/merged data local par lagana: logo waghera (device-local cheezen)
   is device ki apni rehti hain, cloud copy unhein kabhi blank nahi karti. */
async function aqApplyCloudData(data){
 const local=window.AQ_EXPORT_LOCAL_DATA();
 const withCosmetics={...data};
 AQ_LOCAL_ONLY_KEYS.forEach(k=>{if(local&&local[k]!==undefined)withCosmetics[k]=local[k];});
 applyingCloud=true;
 try{await window.AQ_REPLACE_LOCAL_DATA(withCosmetics);}finally{applyingCloud=false;}
}

async function startSharedCloudListener(){
 if(!currentUser||profile?.status!=='approved'||liveUnsub)return;
 try{
  const ref=COMPANY_DATA_REF();
  liveUnsub=onSnapshot(ref,async snap=>{
   liveAlive=true;
   /* Restore hold: restored local copy authoritative hai. Cloud snapshot
      ko merge/apply/push bilkul nahi karna — warna bigdi hui cloud copy
      restore ke foran baad is device par wapas ghus jati hai. */
   if(aqRestoreHoldActive()){showRestoreHoldBanner();boot.done();return;}
   if(snap.metadata&&snap.metadata.hasPendingWrites)return;
   if(!snap.exists()){aqCloudMissing=true;pill();say('Shared cloud data abhi Owner ne initialize nahi kiya.');boot.done();return;}
   const payload=snap.data();
   if(!payload||!payload.data||typeof payload.data!=='object'){boot.done();return;}
   if(payload.ownerUid!==OWNER_UID){say('Cloud data owner verification failed.');boot.done();return;}
   const cloudData=aqStripLocalOnly(payload.data),cloudHash=aqDataHash(cloudData);
   /* Jo halat pehle hi is device par hai, usi ka snapshot dobara aye to kuch mat karo:
      na apply, na push, na toast. Yehi check dono devices ke loop ko rokta hai. */
   if(cloudHash===lastCloudHash){aqMarkCloudPulled();boot.done();return;}
   let localSnap=null;try{localSnap=aqStripLocalOnly(window.AQ_EXPORT_LOCAL_DATA());}catch(_){}
   if(localSnap&&aqDataHash(localSnap)===cloudHash){
    lastCloudHash=cloudHash;
    if(!liveSyncEnabled){liveSyncEnabled=true;say('Shared cloud data connected · sab kuch up to date.',true);}
    aqMarkCloudPulled();boot.done();return;
   }
   /* Newest-wins merge: dono taraf ki rows milti hain, har row ki jo copy
      nayi (_ts bara) hai wahi rehti hai. Purani device connect ho to us ki
      purani figures nayi ko nahi kuchal sakti, aur delete ki hui rows
      tombstone ki wajah se wapas nahi aati. */
   const wasDirty=isDirty();
   const localData=localSnap||{};
   const merged=aqMergeCloudData(localData,cloudData);
   const mergedHash=aqDataHash(merged);
   liveSyncEnabled=true;
   lastCloudHash=mergedHash;
   if(aqRestoreHoldActive()){showRestoreHoldBanner();boot.done();return;}
   try{
    if(aqDataHash(localData)!==mergedHash){
     try{localStorage.setItem('aq_cloud_copy_before_merge',JSON.stringify({savedAt:new Date().toISOString(),payload:cloudData}));}catch(_){}
     await aqApplyCloudData(merged);
    }
   }catch(e){
    showSyncBanner('Cloud data load nahi ho saka: '+(e.code||e.message)+' — is device ka data mehfooz hai.');
    boot.done();return;
   }
   boot.done();
   if(aqRestoreHoldActive()){showRestoreHoldBanner();return;}
   aqMarkCloudPulled();
   if(mergedHash===cloudHash){
    aqPushHeld=false;
    setDirty(false);
    say('Shared cloud data connected · latest data loaded.',true);
    return;
   }
   setDirty(true);
   /* Session entry gate: merged local cloud se alag hai (is device ki
      purani/local-only tabdeeli), lekin is session mein entry nahi hui
      to push bilkul nahi — cloud ka naya data local par aa gaya hai,
      local farq agli entry (ya manual Sync button) par hi cloud jayega.
      Purani device khulne se purana data cloud par kabhi nahi charhta. */
   const explicitOnce=aqExplicitPushOnce;aqExplicitPushOnce=false;
   if(aqPushAllowed(explicitOnce)){
    aqPushHeld=false;
    pushLocalToCloud(wasDirty?'Offline changes cloud par sync ho gayi.':'Data cloud ke sath sync ho gaya.',{explicit:explicitOnce});
   }else{
    aqPushHeld=true;pill();
    say('Latest cloud data load ho gaya hai — is device ki tabdeeli nayi entry par cloud par jayegi.',true);
   }

  },e=>{console.error(e);liveAlive=false;liveUnsub=null;say('Live cloud read failed: '+(e.code||e.message));boot.done();});
 }catch(e){say('Cloud listener failed: '+(e.code||e.message));}
}
/* Live watchdog: listener ruk jaye to khud dobara lag jata hai — page reload ki zaroorat nahi. */
setInterval(()=>{
 if(!currentUser||profile?.status!=='approved'||!navigator.onLine)return;
 if(liveUnsub&&liveAlive)return;
 const now=Date.now();
 if(now-liveLastRestart<60000)return;
 liveLastRestart=now;
 if(liveUnsub){try{liveUnsub();}catch(_){}liveUnsub=null;}
 startSharedCloudListener();
},30000);
window.aqStartLiveSync=async()=>{
 if(!currentUser||currentUser.uid!==OWNER_UID||profile?.status!=='approved')return say('Shared cloud initialization sirf Main Owner kar sakta hai.');
 if(aqRestoreHoldActive()){showRestoreHoldBanner();return say('Backup restore hold laga hua hai — sync roka hua hai. Cloud ko is device ke data se replace karne ke liye Cloud Repair chalao, ya upar banner se merge resume karo.');}
 const b=$('aqCloudLiveStart');if(b)b.disabled=true;
 try{
  await window.AQ_LOCAL_SAVE_READY;
  const ref=COMPANY_DATA_REF(),existing=await getDoc(ref);
  if(existing.exists()){
   const d=existing.data();
   if(d.ownerUid!==OWNER_UID)throw new Error('Cloud document owner mismatch.');
   if(isDirty()){
    if(!confirm('Is device par offline changes hain jo cloud par nahi gaye. OK = ye changes cloud par upload honge (cloud ki purani copy pehle device par safe rakhi jayegi). Cancel = kuch change na karein.'))return;
    safetyBackup('Offline changes cloud par bhejne se pehle');
    try{localStorage.setItem('aq_cloud_copy_before_merge',JSON.stringify({savedAt:new Date().toISOString(),payload:d.data}));}catch(_){}
    await pushLocalToCloud('Offline changes cloud par sync ho gayi.',{explicit:true});
    if(liveUnsub){liveUnsub();liveUnsub=null;}liveSyncEnabled=true;try{localStorage.setItem('aq_live_on','1');}catch(_){}startSharedCloudListener();return;
   }
   if(!confirm('Shared cloud data pehle se mojood hai. OK = cloud data is device par load karein. Cancel = kuch change na karein.'))return;
   const local=window.AQ_EXPORT_LOCAL_DATA();
   const blob=new Blob([JSON.stringify(local,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='AL_QADIR_BEFORE_CLOUD_CONNECT.json';a.click();URL.revokeObjectURL(url);
   await aqApplyCloudData(aqStripLocalOnly(d.data));aqMarkCloudPulled();
  }else{
   if(!confirm('Pehli dafa local data ko AL QADIR shared cloud par upload karna hai? Pehle local data ka export backup bhi download hoga.'))return;
   const data=aqStripLocalOnly(window.AQ_EXPORT_LOCAL_DATA()),json=JSON.stringify(data),bytes=new TextEncoder().encode(json).length;
   if(bytes>CLOUD_MAX_BYTES)throw new Error('Data 850 KB se bara hai; single-document sync enable nahi ki ja sakti.');
   const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='AL_QADIR_BEFORE_CLOUD_INITIALIZE.json';a.click();URL.revokeObjectURL(url);
   await setDoc(ref,{schemaVersion:1,companyId:'al-qadir-traders',ownerUid:OWNER_UID,data,buildStamp:window.AQ_BUILD||'',updatedAt:serverTimestamp(),clientUpdatedAt:new Date().toISOString(),updatedBy:currentUser.uid});aqMarkCloudPulled();
  }
  if(liveUnsub){liveUnsub();liveUnsub=null;}liveSyncEnabled=true;try{localStorage.setItem('aq_live_on','1');}catch(_){}startSharedCloudListener();
  say('Shared cloud connected. Keep this tab online while syncing.',true);
 }catch(e){console.error(e);say('Cloud connect failed: '+(e.code||e.message));}
 finally{if(b)b.disabled=false;}
};
let localVer=0;
/* Session entry gate (Build 2026-12-20.1, Khan ka rule): "system tabhi
   data cloud pe daly jab koi entry ki jay, entry ke ilawa system dosra
   data na daly." Entry ka signal index.html ka persist() deta hai
   (window.AQ_SESSION_HAS_ENTRY). Bina entry ke push ke tamam raste —
   snapshot merge, online reconnect, 30s auto-sync, watchdog — band
   hain; sirf cloud se pull/merge hota hai. Explicit user actions
   (Cloud Repair, Connect, manual Sync button, restore-resume) gate se
   bahir hain kyunke user khud dabata hai. aqCloudPulledThisSession
   tab true hota hai jab cloud ka data is session mein local par aa
   chuka ho — sabz pill aur cloud auto-backup isi par chalte hain. */
let aqCloudPulledThisSession=false,aqCloudMissing=false,aqPushHeld=false,aqExplicitPushOnce=false;
function aqSessionHasEntry(){try{return typeof window.AQ_SESSION_HAS_ENTRY==='function'&&window.AQ_SESSION_HAS_ENTRY()===true;}catch(_){return false;}}
function aqPushAllowed(explicit){return !!explicit||aqSessionHasEntry();}
function aqMarkCloudPulled(){const first=!aqCloudPulledThisSession;aqCloudPulledThisSession=true;aqCloudMissing=false;pill();if(first&&window.AQ_AUTO_BACKUP_CHECK)window.AQ_AUTO_BACKUP_CHECK('cloud-pull');}
const isDirty=()=>{try{return localStorage.getItem('aq_dirty')==='1';}catch(_){return false;}};

const setDirty=v=>{try{v?localStorage.setItem('aq_dirty','1'):localStorage.removeItem('aq_dirty');}catch(_){}pill();};
/* Restore hold: backup restore ke baad local copy authoritative rehti hai.
   Jab tak hold laga hai, snapshot merge/apply aur push dono ruke rehte hain
   taake cloud ki purani/bigdi copy restored data par wapas na aa jaye.
   Hold sirf Cloud Repair ki kamyabi, banner ke resume button, ya clearAll
   (fresh start) se khatam hota hai — sign out/in se kabhi nahi. */
const AQ_RESTORE_HOLD_KEY='aq_restore_hold';
function aqRestoreHoldActive(){try{return localStorage.getItem(AQ_RESTORE_HOLD_KEY)==='1';}catch(_){return false;}}
function aqSetRestoreHold(on){
 try{
  if(on){localStorage.setItem(AQ_RESTORE_HOLD_KEY,'1');localStorage.setItem('aq_dirty','1');}
  else localStorage.removeItem(AQ_RESTORE_HOLD_KEY);
 }catch(_){}
 if(on&&cloudWriteTimer){clearTimeout(cloudWriteTimer);cloudWriteTimer=null;}
 renderSyncBanner();pill();
}
function aqClearRestoreHold(){aqSetRestoreHold(false);}
function showRestoreHoldBanner(){renderSyncBanner();pill();}
window.AQ_RESTORE_HOLD_CHANGED=()=>{renderSyncBanner();pill();window.__aqQuickSyncRender&&window.__aqQuickSyncRender();};
/* Banner se merge resume: hold khatam, listener restart — Firestore mojooda
   cloud snapshot dobara bhejta hai aur normal newest-wins merge chal jata
   hai. lastCloudHash reset lazmi hai, warna purana hash match ho kar merge
   no-op ban jata. */
async function aqResumeSyncAfterRestore(){
 if(!aqRestoreHoldActive())return;
 aqClearRestoreHold();
 aqExplicitPushOnce=true;
 lastCloudHash='';
 say('Sync dobara shuru ho gaya hai — cloud data ke sath merge ho raha hai.',true);
 if(!currentUser||profile?.status!=='approved'||!navigator.onLine){pill();return;}
 if(liveUnsub){const unsub=liveUnsub;liveUnsub=null;liveAlive=false;try{unsub();}catch(_){}}
 startSharedCloudListener();
}
window.aqResumeSyncAfterRestore=aqResumeSyncAfterRestore;
/* Sync ki halat kabhi chhupi nahi rehti: restore hold, size limit ya koi
   bhi push fail ho to screen ke upar banner khara rehta hai. Sirf toast
   kafi nahi tha — wo miss ho jata tha aur devices chup chaap alag ho jati
   theen. Hold wala banner amber hai aur us mein merge resume ka button
   hai; sync error ho to wo bhi isi banner mein nazar ata hai. */
function renderSyncBanner(){
 let b=document.getElementById('aqSyncBanner');
 const hold=aqRestoreHoldActive();
 if(!hold&&!syncError){if(b)b.style.display='none';return;}
 if(!b){b=document.createElement('div');b.id='aqSyncBanner';b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99998;color:#fff;font:700 13.5px Inter,system-ui,sans-serif;padding:10px 16px;text-align:center;box-shadow:0 4px 16px rgba(0,0,0,.3);line-height:1.45';document.body.appendChild(b);}
 b.style.display='block';
 if(hold){
  b.style.background='#92400e';
  b.textContent='';
  const msg=document.createElement('span');
  msg.textContent='⏸ Backup restore ho gaya hai — sync roka hua hai taake cloud ka purana data wapas na aye. Cloud ko is device ke data se replace karne ke liye Other Settings → Cloud Repair chalao.'+(syncError?' Sync error: '+syncError:'');
  const btn=document.createElement('button');
  btn.type='button';btn.id='aqRestoreHoldResume';btn.textContent='Sync dobara shuru karo (merge)';
  btn.style.cssText='margin-left:12px;padding:6px 12px;border:1px solid rgba(255,255,255,.75);border-radius:999px;background:#fff;color:#92400e;font:800 12.5px Inter,system-ui,sans-serif;cursor:pointer;vertical-align:middle';
  btn.onclick=()=>{aqResumeSyncAfterRestore();};
  b.append(msg,btn);
 }else{
  b.style.background='#b42318';
  b.textContent='⚠ '+syncError;
 }
}
function showSyncBanner(msg){
 syncError=msg;
 renderSyncBanner();
 pill();
 window.__aqQuickSyncRender&&window.__aqQuickSyncRender();
}
function clearSyncBanner(){
 syncError='';
 renderSyncBanner();
 pill();
 window.__aqQuickSyncRender&&window.__aqQuickSyncRender();
}
/* status pill: signed-in halat mein hamesha nazar ata hai, lekin healthy
   green state mein sirf chhota gol badge (data na dhake). Tap par sync
   time + build stamp khulta hai aur 4 second baad khud band ho jata hai.
   Error / offline / restore hold / syncing state LOUD expanded rehti
   hai — auto-collapse kabhi nahi, taake masla chhup na jaye. */
let pillExpanded=false,pillTimer=null,pillPrevState='';
function aqPillScheduleCollapse(){
 clearTimeout(pillTimer);
 pillTimer=setTimeout(()=>{pillExpanded=false;pill();},4000);
}
function pill(flash){
 let p=document.getElementById('aqSyncPill');
 if(!p){
  p=document.createElement('button');p.type='button';p.id='aqSyncPill';
  p.style.cssText='position:fixed;left:12px;bottom:12px;z-index:9500;padding:7px 14px;border-radius:20px;font:700 12px Inter,system-ui,sans-serif;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25);display:none';
  p.onclick=()=>{
   if(!['ok','held','loading'].includes(p.dataset.state))return;
   pillExpanded=!pillExpanded;
   if(pillExpanded)aqPillScheduleCollapse();else clearTimeout(pillTimer);
   pill();
  };
  document.body.appendChild(p);
 }
 const hold=aqRestoreHoldActive();
 if(!currentUser&&!hold){p.style.display='none';pillPrevState='';return;}
 const off=!navigator.onLine,d=isDirty();
 let state,bg,full;
 if(hold){state='hold';bg='#92400e';full='⏸ Sync roka hua hai (restore)';}
 else if(syncError){state='error';bg='#b42318';full='⚠ Sync ruka hai — upar warning dekhein';}
 else if(off){state='offline';bg=d?'#c2410c':'#475569';full=d?'● Offline — changes is device par safe hain':'● Offline mode';}
 else if(aqCloudMissing){state='missing';bg='#b45309';full='● Cloud data abhi initialize nahi hua hai';}
 else if(!aqCloudPulledThisSession){state='loading';bg='#475569';full='● Cloud se latest data load ho raha hai…';}
 else if(d&&!aqSessionHasEntry()){state='held';bg='#b45309';full='● Cloud data load ho gaya — sync nayi entry par hoga';}
 else if(d){state='syncing';bg='#b45309';full='↻ Cloud sync ho raha hai…';}
 else{
  state='ok';bg='#15803d';
  let t='';try{t=localStorage.getItem('aq_last_sync_at')||''}catch(_){}
  full='✓ Sync ho gaya'+(t?' · '+new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')
   +(window.AQ_BUILD?' · Build '+window.AQ_BUILD:'');
 }
 /* Maslay wali halat se theek honay par ya kamyab sync flash par
    kuch dair expanded dikhao, phir khud compact ho jayega. */
 const calm=['ok','held','loading'].includes(state);
 if(calm&&(flash||(pillPrevState&&!['ok','held','loading'].includes(pillPrevState)))){
  pillExpanded=true;aqPillScheduleCollapse();
 }
 if(!calm){pillExpanded=true;clearTimeout(pillTimer);}
 pillPrevState=state;
 p.style.display='block';p.style.background=bg;
 p.dataset.state=state;
 p.classList.toggle('aq-compact',calm&&!pillExpanded);
 p.classList.toggle('aq-expanded',!calm||pillExpanded);
 p.classList.toggle('aq-loud',!calm);
 p.textContent=(calm&&!pillExpanded)?({ok:'✓',held:'●',loading:'…'}[state]||'✓'):full;
 p.title=full;p.setAttribute('aria-label',full);
 p.setAttribute('aria-expanded',calm?String(pillExpanded):'true');
}
renderSyncBanner();pill();

/* safety backups: before cloud data ever replaces local data, keep the device copy (last 2) */
function safetyBackup(reason){
 try{const data=window.AQ_EXPORT_LOCAL_DATA();let l=JSON.parse(localStorage.getItem('aq_safety_backups')||'[]');
  l.unshift({t:new Date().toISOString(),reason,data});while(l.length>5)l.pop();
  try{localStorage.setItem('aq_safety_backups',JSON.stringify(l));}catch(q){l.pop();localStorage.setItem('aq_safety_backups',JSON.stringify(l));}
 }catch(e){console.warn('safety backup skipped',e&&e.name);}
 window.aqListSafety&&window.aqListSafety();
}
if(typeof window.AQ_REPLACE_LOCAL_DATA==='function'&&!window.AQ_REPLACE_LOCAL_DATA.__wrapped){
 const _rep=window.AQ_REPLACE_LOCAL_DATA;
 window.AQ_REPLACE_LOCAL_DATA=async function(d){safetyBackup('Cloud data load hone se pehle ka device data');return _rep.call(this,d);};
 window.AQ_REPLACE_LOCAL_DATA.__wrapped=true;
}
window.aqListSafety=()=>{
 const box=document.getElementById('aqSafetyList');if(!box)return;
 let l=[];try{l=JSON.parse(localStorage.getItem('aq_safety_backups')||'[]');}catch(_){}
 box.innerHTML=l.length?l.map((b,i)=>'<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid #eee"><span class="sub" style="margin:0">'+new Date(b.t).toLocaleString('en-GB')+' &middot; '+b.reason+'</span><button class="btn small secondary" type="button" onclick="aqRestoreSafety('+i+')">Restore this</button></div>').join(''):'<p class="sub">Abhi koi safety backup nahi hai. Cloud data device par load hone se pehle yahan khud save hota hai.</p>';
};
window.aqRestoreSafety=async i=>{
 let l=[];try{l=JSON.parse(localStorage.getItem('aq_safety_backups')||'[]');}catch(_){}
 const b=l[i];if(!b)return;
 if(!confirm('Ye device backup ('+new Date(b.t).toLocaleString('en-GB')+') wapas laga dein? Abhi ka data pehle safety backup mein chala jayega.'))return;
 aqSetRestoreHold(true);await window.AQ_REPLACE_LOCAL_DATA(b.data);setDirty(true);window.AQ_CLOUD_SYNC_LOCAL&&window.AQ_CLOUD_SYNC_LOCAL();say('Device backup restore ho gaya — sync roka hua hai taake cloud ka purana data wapas na aye.',true);
};

/* Push = pehle cloud parho, newest-wins merge karo, phir merged likho.
   Purani device ka push nayi cloud rows ko kabhi erase nahi kar sakta.
   Read fail ho to andha overwrite bilkul nahi — banner lagta hai aur
   dirty flag on rehta hai taake sync khud dobara koshish kare. */
async function pushLocalToCloud(okMsg,opts){
 /* Restore hold mein push bilkul nahi — dirty flag on rehta hai, aur
    hold banner hi asal message hai (alag error banner nahi lagta). */
 if(aqRestoreHoldActive()){setDirty(true);showRestoreHoldBanner();return false;}
 /* Session entry gate: is session mein entry nahi hui aur ye explicit
    user action bhi nahi, to cloud par kuch nahi jayega — chahe dirty
    flag purani session se on ho, internet wapas aya ho, ya auto-sync
    timer chala ho. Dirty on rehta hai, pill held state dikhata hai. */
 if(!aqPushAllowed(opts&&opts.explicit)){aqPushHeld=true;setDirty(true);pill();return false;}
 aqPushHeld=false;
 const ver=localVer;
 try{
  const local=aqStripLocalOnly(window.AQ_EXPORT_LOCAL_DATA());
  let cloudData=null,cloudHash='';
  const snap=await getDoc(COMPANY_DATA_REF());
  if(snap.exists()){
   const payload=snap.data();
   if(payload&&payload.ownerUid!==OWNER_UID)throw new Error('Cloud data owner verification failed.');
   if(payload&&payload.data&&typeof payload.data==='object'){cloudData=aqStripLocalOnly(payload.data);cloudHash=aqDataHash(cloudData);}
  }
  if(aqRestoreHoldActive()){setDirty(true);showRestoreHoldBanner();return false;}
  const merged=cloudData?aqMergeCloudData(local,cloudData):local;
  const mergedHash=aqDataHash(merged);
  const bytes=new TextEncoder().encode(JSON.stringify(merged)).length;
  if(bytes>CLOUD_MAX_BYTES){
   setDirty(true);
   showSyncBanner('Sync ruka hai: data size limit se bara hai ('+Math.ceil(bytes/1024)+' KB / 850 KB). Changes is device par mehfooz hain lekin cloud par nahi ja rahe.');
   return false;
  }
  if(aqRestoreHoldActive()){setDirty(true);showRestoreHoldBanner();return false;}
  if(mergedHash!==aqDataHash(local))await aqApplyCloudData(merged);
  if(aqRestoreHoldActive()){setDirty(true);showRestoreHoldBanner();return false;}
  if(cloudData&&mergedHash===cloudHash){
   lastCloudHash=cloudHash;
   try{localStorage.setItem('aq_last_sync_at',new Date().toISOString())}catch(_){}
   clearSyncBanner();aqMarkCloudPulled();
   if(ver===localVer)setDirty(false);else pill();
   return true;
  }
  await setDoc(COMPANY_DATA_REF(),{schemaVersion:1,companyId:'al-qadir-traders',ownerUid:OWNER_UID,data:merged,buildStamp:window.AQ_BUILD||'',updatedAt:serverTimestamp(),clientUpdatedAt:new Date().toISOString(),updatedBy:currentUser.uid});
  lastCloudHash=mergedHash;
  try{localStorage.setItem('aq_last_sync_at',new Date().toISOString())}catch(_){}
  clearSyncBanner();aqMarkCloudPulled();
  if(ver===localVer){setDirty(false);pill(true);say(okMsg||'All changes synced to shared cloud.',true);}
  else{say('Naye changes aa gaye, dobara sync ho raha hai…');clearTimeout(cloudWriteTimer);cloudWriteTimer=setTimeout(()=>pushLocalToCloud(undefined,{explicit:!!(opts&&opts.explicit)}),800);}
  return true;
 }catch(e){
  console.error(e);
  setDirty(true);
  showSyncBanner('Cloud sync nahi ho saka: '+(e.code||e.message)+' — changes is device par mehfooz hain, sync khud dobara koshish karega.');
  return false;
 }
}
/* Owner Repair: cloud ki bigdi hui copy ko is device ke sahi data se
   mukammal replace karna (merge nahi). Pehle is device ka full backup
   download hota hai aur purani cloud copy Safety Backups mein save ho
   jati hai, taake kuch bhi wapas lana ho to rasta mojood ho. */
window.aqCloudRepairReplace=async()=>{
 if(!currentUser||currentUser.uid!==OWNER_UID||profile?.status!=='approved')return say('Cloud repair sirf Main Owner kar sakta hai.');
 if(!navigator.onLine)return say('Repair ke liye internet zaroori hai.');
 const ok=confirm('KHABARDAR — Cloud Repair:\n\nCloud par mojood data mukammal tor par IS DEVICE ke data se replace ho jayega. Doosri devices phir yehi data load karengi.\n\n• Pehle is device ka full backup download hoga\n• Purani cloud copy Safety Backups mein save ho jayegi\n• Repair ke waqt doosri device par app BAND rakhein\n\nSirf tab OK karein jab is device ka data sahi ho.');
 if(!ok)return;
 const btn=$('aqCloudRepairBtn');if(btn)btn.disabled=true;
 try{
  await window.AQ_LOCAL_SAVE_READY;
  const local=window.AQ_EXPORT_LOCAL_DATA();
  const blob=new Blob([JSON.stringify(local,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='AL_QADIR_REPAIR_LOCAL_BACKUP.json';a.click();URL.revokeObjectURL(url);
  /* Repair par is device ki har row ko abhi ka time milta hai, taake doosri
     device ki purani copy merge mein is sahi data ko na kuchal sake. */
  const stamped=JSON.parse(JSON.stringify(local));
  const now=Date.now();
  Object.keys(stamped).forEach(k=>{
   if(Array.isArray(stamped[k]))stamped[k].forEach(x=>{if(x&&typeof x==='object')x._ts=now;});
   else if(k==='dailyInputs'&&stamped[k]&&typeof stamped[k]==='object')Object.keys(stamped[k]).forEach(d=>{if(stamped[k][d]&&typeof stamped[k][d]==='object')stamped[k][d]._ts=now;});
  });
  const cloudData=aqStripLocalOnly(stamped);
  const bytes=new TextEncoder().encode(JSON.stringify(cloudData)).length;
  if(bytes>CLOUD_MAX_BYTES){showSyncBanner('Repair nahi ho saka: data size limit se bara hai ('+Math.ceil(bytes/1024)+' KB / 850 KB).');return;}
  const snap=await getDoc(COMPANY_DATA_REF());
  if(snap.exists()&&snap.data()&&snap.data().data){
   const oldCloud=snap.data().data;
   try{localStorage.setItem('aq_cloud_copy_before_merge',JSON.stringify({savedAt:new Date().toISOString(),payload:oldCloud}));}catch(_){}
   try{
    let l=JSON.parse(localStorage.getItem('aq_safety_backups')||'[]');
    l.unshift({t:new Date().toISOString(),reason:'Cloud repair se pehle ki cloud copy',data:oldCloud});
    while(l.length>5)l.pop();
    localStorage.setItem('aq_safety_backups',JSON.stringify(l));
   }catch(_){}
   if(window.aqListSafety)window.aqListSafety();
  }
  await setDoc(COMPANY_DATA_REF(),{schemaVersion:1,companyId:'al-qadir-traders',ownerUid:OWNER_UID,data:cloudData,buildStamp:window.AQ_BUILD||'',updatedAt:serverTimestamp(),clientUpdatedAt:new Date().toISOString(),updatedBy:currentUser.uid});
  await aqApplyCloudData(cloudData);
  /* Repair hi restore hold ka asal exit hai: cloud ab is device ka data
     hai, is liye hold aur banner khatam. */
  aqClearRestoreHold();
  aqPushHeld=false;aqMarkCloudPulled();
  lastCloudHash=aqDataHash(cloudData);
  try{localStorage.setItem('aq_last_sync_at',new Date().toISOString());localStorage.setItem('aq_live_on','1');}catch(_){}
  liveSyncEnabled=true;
  setDirty(false);
  clearSyncBanner();
  pill(true);
  if(!liveUnsub)startSharedCloudListener();
  say('Cloud repair ho gaya — cloud par ab is device ka data hai. Doosri device kholne par yehi data load hoga.',true);
 }catch(e){
  console.error(e);
  showSyncBanner('Cloud repair nahi ho saka: '+(e.code||e.message)+' — cloud copy waisi ki waisi hai.');
  say('Cloud repair failed: '+(e.code||e.message));
 }finally{
  if(btn)btn.disabled=false;
 }
};

window.AQ_CLOUD_SYNC_LOCAL=()=>{
 if(applyingCloud)return;
 localVer++;
 /* Entry gate: system persist (migration/logo/replace) yahan tak ata hi
    nahi, aur agar koi aur rasta bina entry ke bula le to bhi dirty ya
    push nahi hoga. */
 if(!aqSessionHasEntry()){pill();return;}
 setDirty(true);
 if(aqRestoreHoldActive()){showRestoreHoldBanner();return;}
 if(!navigator.onLine){say('Offline: changes is device par save hain, internet aate hi cloud par sync ho jayengi.');return;}
 if(!liveSyncEnabled||!currentUser||profile?.status!=='approved'){
  if(currentUser&&profile?.status==='approved'&&!liveSyncEnabled){
   const now=Date.now();
   if(now-lastOffWarn>5*60*1000){lastOffWarn=now;say('Live sync OFF hai \u2014 changes sirf is device par save ho rahe hain.');}
  }
  return;
 }
 clearTimeout(cloudWriteTimer);
 cloudWriteTimer=setTimeout(async()=>{
  try{await pushLocalToCloud();}catch(e){console.error(e);say('Cloud sync failed: '+(e.code||e.message));}
 },1200);
};
window.addEventListener('online',()=>{
 if(!currentUser||profile?.status!=='approved')return;
 say('Internet wapas aa gaya.',true);
 if(aqRestoreHoldActive()){showRestoreHoldBanner();if(!liveUnsub)startSharedCloudListener();}
 else if(isDirty()&&liveSyncEnabled){pushLocalToCloud('Offline changes cloud par sync ho gayi.').catch(e=>say('Cloud sync failed: '+(e.code||e.message)));}
 else if(!liveUnsub)startSharedCloudListener();
 pill();
});
window.addEventListener('offline',()=>{say('Offline mode: system chal raha hai, data is device par save ho raha hai.');pill();});
/* Owner PIN reset: sirf signed-in Main Owner, login password verify karke */
function aqPasswordModal(title){return new Promise(resolve=>{const ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55)';const card=document.createElement('div');card.style.cssText='background:#fff;border-radius:14px;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.35);max-width:92vw;width:340px;box-sizing:border-box;text-align:center';card.innerHTML='<h3 style="margin:0 0 6px;font:700 16px Inter,system-ui,sans-serif;color:#17324d">Owner PIN Reset</h3><p style="margin:0 0 12px;font:13px Inter,system-ui,sans-serif;color:#475569;line-height:1.45"></p><input type="password" autocomplete="current-password" placeholder="Login password" style="width:100%;box-sizing:border-box;height:44px;padding:0 12px;font:600 15px Inter,system-ui,sans-serif;border:2px solid #cbd5e1;border-radius:10px;outline:none;background:#f8fafc;color:#17324d"><div style="display:flex;gap:8px;margin-top:14px"><button type="button" data-x="cancel" style="flex:1;padding:11px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#334155;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">Cancel</button><button type="button" data-x="ok" style="flex:1;padding:11px;border:0;border-radius:8px;background:#a71932;color:#fff;font:700 14px Inter,system-ui,sans-serif;cursor:pointer">Verify & Reset</button></div>';card.querySelector('p').textContent=title;ov.appendChild(card);document.body.appendChild(ov);const inp=card.querySelector('input');inp.focus();let done=false;const fin=v=>{if(done)return;done=true;ov.remove();resolve(v)};card.querySelector('[data-x="ok"]').onclick=()=>fin(inp.value||null);card.querySelector('[data-x="cancel"]').onclick=()=>fin(null);ov.addEventListener('mousedown',e=>{if(e.target===ov)fin(null)});inp.addEventListener('keydown',e=>{if(e.key==='Enter')fin(inp.value||null);if(e.key==='Escape')fin(null)});});}
window.aqResetOwnerPin=async()=>{
 if(!currentUser){alert('PIN reset ke liye pehle apne Owner account se sign in hona zaroori hai. Sign in karke dobara Forgot PIN try karein.');return;}
 if(currentUser.uid!==OWNER_UID){alert('PIN reset sirf Main Owner account se ho sakta hai. Is waqt aap kisi aur account se sign in hain — pehle Owner account se sign in karein.');return;}
 const pw=await aqPasswordModal('PIN bhool gaye hain? Reset ke liye apne login account ka password likhein ('+(currentUser.email||'')+'). Password durust hote hi purana PIN clear ho jayega.');
 if(!pw)return;
 try{await reauthenticateWithCredential(currentUser,EmailAuthProvider.credential(currentUser.email,pw));}
 catch(e){alert('Password verify nahi ho saka: '+((e.code==='auth/wrong-password'||e.code==='auth/invalid-credential')?'password ghalat hai.':(e.code||e.message)));return;}
 try{
  const data=window.AQ_EXPORT_LOCAL_DATA();data.security=data.security||{};
  data.security.pastEditPinHash='';data.security.pastEditPinSalt='';data.security.pinFails=0;data.security.pinLockUntil=0;data.security.pinLen=0;
  await window.AQ_REPLACE_LOCAL_DATA(data);
  try{if(window.AQ_MARK_SESSION_ENTRY)window.AQ_MARK_SESSION_ENTRY();window.AQ_CLOUD_SYNC_LOCAL&&window.AQ_CLOUD_SYNC_LOCAL();}catch(_){}
  alert('Owner PIN clear ho gaya. Ab is PIN wale box ko band karein (bahir click ya Esc), phir dobara logo par 7 clicks karein — Settings ab bina PIN ke khul jayegi, wahan naya PIN set kar lein.');
 }catch(e){alert('PIN clear nahi ho saka: '+(e.message||e));}
};
window.forgotPastEditPin=()=>{window.aqResetOwnerPin();};
window.aqFirebaseLogout=()=>signOut(auth);

/* Rozana auto cloud-backup (Build 2026-12-15.1): index.html ka
   aqAutoBackupCheck roz aik dafa ye bulata hai. Wahi doc aur wahi shape
   jo manual "Upload Local Backup" (aqFirebaseUpload) ki hai — sirf
   confirm dialog nahi, aur restore hold mein bilkul skip (restored data
   cloud backup par nahi charhna chahiye jab tak Owner repair/resume na
   kare). Fail ho to wahi laal banner wala rasta hai aur date mark nahi
   hoti, taake agla check dobara koshish kare. */
window.AQ_AUTO_CLOUD_BACKUP=async()=>{
 if(aqRestoreHoldActive())return false;
 if(!currentUser||profile?.status!=='approved')return false;
 if(!navigator.onLine)return false;
 /* Entry gate: purani device khulne par us ka purana local data cloud
    backup par nahi charhega. Backup tab likha jata hai jab is session
    mein entry hui ho ya cloud ka latest data local par aa chuka ho.
    Date mark nahi hoti, agla check (pull ke baad) dobara koshish karega. */
 if(!aqSessionHasEntry()&&!aqCloudPulledThisSession)return false;
 if(typeof window.AQ_EXPORT_LOCAL_DATA!=='function')return false;
 try{
  const snapshot=aqStripLocalOnly(window.AQ_EXPORT_LOCAL_DATA());
  const json=JSON.stringify(snapshot),bytes=new TextEncoder().encode(json).length;
  if(bytes>CLOUD_MAX_BYTES){
   showSyncBanner('Auto cloud backup ruka hai: data size limit se bara hai ('+Math.ceil(bytes/1024)+' KB / 850 KB). Backup is device par download ho sakta hai, cloud par nahi gaya.');
   return false;
  }
  await setDoc(doc(dbCloud,'users',currentUser.uid,'agency','main'),{schemaVersion:1,ownerUid:currentUser.uid,data:snapshot,buildStamp:window.AQ_BUILD||'',updatedAt:serverTimestamp(),clientUpdatedAt:new Date().toISOString()});
  return true;
 }catch(e){
  console.error(e);
  showSyncBanner('Auto cloud backup nahi ho saka: '+(e.code||e.message)+' — agle check par dobara koshish hogi.');
  return false;
 }
};
window.aqFirebaseUpload=async()=>{
 if(!currentUser||profile?.status!=='approved')return say('Owner approval required.');
 if(typeof window.AQ_EXPORT_LOCAL_DATA!=='function')return say('Local data bridge unavailable.');
 if(!confirm('Local business data ka cloud backup upload karna hai?'))return;
 try{const snapshot=aqStripLocalOnly(window.AQ_EXPORT_LOCAL_DATA()),json=JSON.stringify(snapshot),bytes=new TextEncoder().encode(json).length;if(bytes>850000)return say('Backup 850 KB se bara hai. Upload roka gaya.');
 await setDoc(doc(dbCloud,'users',currentUser.uid,'agency','main'),{schemaVersion:1,ownerUid:currentUser.uid,data:snapshot,buildStamp:window.AQ_BUILD||'',updatedAt:serverTimestamp(),clientUpdatedAt:new Date().toISOString()});say('Cloud backup successful: '+Math.ceil(bytes/1024)+' KB',true);
 }catch(e){say('Cloud upload failed: '+(e.code||e.message));}
};
window.aqFirebaseRestore=async()=>{
 if(!currentUser||profile?.status!=='approved')return say('Owner approval required.');
 if(!confirm('Cloud backup restore karna hai? Current local data pehle JSON safety file mein download hoga.'))return;
 try{const s=await getDoc(doc(dbCloud,'users',currentUser.uid,'agency','main'));if(!s.exists())return say('Cloud backup nahi mila.');
 const local=window.AQ_EXPORT_LOCAL_DATA(),blob=new Blob([JSON.stringify(local,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='AL_QADIR_BEFORE_RESTORE.json';a.click();URL.revokeObjectURL(url);
 aqSetRestoreHold(true);await aqApplyCloudData(aqStripLocalOnly(s.data().data));setDirty(true);say('Cloud restore complete. Safety backup downloaded. Sync roka hua hai taake shared cloud ka purana data wapas na aye.',true);
 }catch(e){say('Cloud restore failed: '+(e.code||e.message));}
};

window.aqChangePassword=async()=>{
 const st=$('aqPwStatus'),set=(m,ok)=>{if(st){st.textContent=m;st.style.color=ok?'#067647':'#b42318';}};
 if(!currentUser)return set('Pehle sign in karein.');
 if(!navigator.onLine)return set('Password badalne ke liye internet zaroori hai.');
 const cur=$('aqPwCurrent').value,n1=$('aqPwNew').value,n2=$('aqPwConfirm').value;
 if(!cur||!n1)return set('Current aur new password enter karein.');
 if(n1.length<8)return set('Naya password kam az kam 8 characters ka ho.');
 if(n1!==n2)return set('New password aur confirm password match nahi karte.');
 if(n1===cur)return set('Naya password purane password se different ho.');
 const b=$('aqPwBtn');if(b)b.disabled=true;
 try{
  await reauthenticateWithCredential(currentUser,EmailAuthProvider.credential(currentUser.email,cur));
  await updatePassword(currentUser,n1);
  ['aqPwCurrent','aqPwNew','aqPwConfirm'].forEach(i=>{const e=$(i);if(e)e.value='';});
  set('Password kamyabi se change ho gaya.',true);
 }catch(e){set((e.code==='auth/wrong-password'||e.code==='auth/invalid-credential')?'Current password ghalat hai.':err(e));}
 finally{if(b)b.disabled=false;}
};
window.aqSendResetLink=async()=>{
 const st=$('aqPwStatus');
 try{if(!currentUser)throw new Error('Pehle sign in karein.');await sendPasswordResetEmail(auth,currentUser.email);if(st){st.textContent='Reset link '+currentUser.email+' par bhej diya gaya hai.';st.style.color='#067647';}}
 catch(e){if(st){st.textContent=e.code?err(e):e.message;st.style.color='#b42318';}}
};
/* Minimal Refresh / Sync / Online status controls. Default compact:
   sirf chhota cloud/dot badge taake data na dhake; tap par last-sync
   detail + refresh/sync buttons khulte hain, 4s baad khud band.
   Error/offline/restore-hold mein widget loud expanded rehta hai.
   Existing data and cloud engine remain unchanged. */
(()=>{
 const style=document.createElement('style');style.textContent=`#aqQuickSync{position:fixed;right:12px;bottom:12px;z-index:9499;display:flex;align-items:center;gap:7px;padding:4px;background:#fff;border:1px solid #dbe2ea;border-radius:999px;box-shadow:0 5px 20px rgba(15,23,42,.15);font:600 12px system-ui;max-width:calc(100vw - 24px);opacity:.94}#aqQuickSync:hover,#aqQuickSync:focus-within{opacity:1}#aqQuickSync.expanded{padding:8px 10px;border-radius:14px;opacity:1}#aqQuickSync.loud{border-color:#e79aa7;background:#fff5f6;opacity:1}#aqQuickSync .aqqs-detail{display:none;align-items:center;gap:7px}#aqQuickSync.expanded .aqqs-detail{display:flex}#aqQuickSync.expanded #aqqsRefresh,#aqQuickSync.expanded #aqqsSync{display:block}#aqQuickSync #aqqsRefresh,#aqQuickSync #aqqsSync{display:none}#aqQuickSync .aqqs-status{display:flex;align-items:center;gap:5px;white-space:nowrap;color:#475569}#aqQuickSync .aqqs-dot{position:absolute;right:2px;top:2px;width:9px;height:9px;border:1.5px solid #fff;border-radius:50%;background:#dc2626;display:inline-block}#aqQuickSync.online .aqqs-dot{background:#16a34a}#aqQuickSync button{border:0;border-radius:10px;width:38px;height:38px;padding:0;font-size:18px;line-height:38px;text-align:center;background:#eaf0f7;color:#26384b;font-weight:750;cursor:pointer}#aqQuickSync button.sync{background:#167c45;color:#fff}#aqQuickSync #aqqsToggle{position:relative;border-radius:50%;background:#167c45;color:#fff;opacity:.92}#aqQuickSync:not(.online) #aqqsToggle{background:#b42318}#aqQuickSync.loud #aqqsToggle{background:#b42318;opacity:1}#aqQuickSync button:disabled{opacity:.55;cursor:wait}#aqQuickSync .aqqs-time{color:#64748b;font-size:10px;font-weight:500;white-space:nowrap}@media(max-width:560px){#aqQuickSync.expanded{flex-wrap:wrap;justify-content:flex-end}}@media(max-width:420px){#aqQuickSync{gap:5px}#aqQuickSync.expanded{padding:6px}#aqQuickSync button{width:34px;height:34px;line-height:34px;font-size:16px}}@media print{#aqQuickSync{display:none!important}}`;document.head.appendChild(style);
 const bar=document.createElement('div');bar.id='aqQuickSync';
 bar.innerHTML=`<button type="button" id="aqqsToggle" title="Sync status" aria-label="Sync status" aria-expanded="false">☁<i class="aqqs-dot"></i></button><span class="aqqs-detail"><span class="aqqs-status"><span id="aqqsNet">Offline</span></span><span class="aqqs-time" id="aqqsLast">Last sync: —</span></span><button type="button" id="aqqsRefresh" title="Refresh" aria-label="Refresh">↻</button><button type="button" class="sync" id="aqqsSync" title="Sync Now" aria-label="Sync Now">☁</button>`;
 document.body.appendChild(bar);
 let syncBusy=false,quickExpanded=false,quickTimer=null;
 const showLast=()=>{let t='';try{t=localStorage.getItem('aq_last_sync_at')||''}catch(_){}const el=$('aqqsLast');if(el)el.textContent='Last sync: '+(t?new Date(t).toLocaleString():'—')};
 const loud=()=>!navigator.onLine||!!syncError||aqRestoreHoldActive();
 const scheduleCollapse=()=>{clearTimeout(quickTimer);quickTimer=setTimeout(()=>{quickExpanded=false;net();},4000);};
 const net=()=>{
  const online=navigator.onLine,isLoud=loud();
  if(isLoud){quickExpanded=true;clearTimeout(quickTimer);}
  bar.classList.toggle('online',online);
  bar.classList.toggle('loud',isLoud);
  bar.classList.toggle('expanded',quickExpanded);
  bar.classList.toggle('aq-compact',!quickExpanded);
  bar.dataset.state=isLoud?(aqRestoreHoldActive()?'hold':(syncError?'error':'offline')):'ok';
  const n=$('aqqsNet');if(n)n.textContent=aqRestoreHoldActive()?'Sync roka hua hai (restore)':(syncError?'Sync ruka hai':(online?'Online':'Offline'));
  const s=$('aqqsSync');if(s)s.disabled=!online||syncBusy;
  const tg=$('aqqsToggle');if(tg)tg.setAttribute('aria-expanded',String(quickExpanded));
 };
 window.__aqQuickSyncRender=()=>{showLast();net();};
 $('aqqsToggle').onclick=()=>{
  if(loud()){quickExpanded=true;net();return;}
  quickExpanded=!quickExpanded;
  if(quickExpanded)scheduleCollapse();else clearTimeout(quickTimer);
  showLast();net();
 };
 $('aqqsRefresh').onclick=()=>{const b=$('aqqsRefresh');b.disabled=true;b.textContent='…';try{if(window.AQ_REFRESH_SYSTEM){const ok=window.AQ_REFRESH_SYSTEM();say(ok?'System refreshed.':'Refresh failed.',!!ok)}else{location.reload()}}catch(e){say('Refresh failed: '+(e.message||e))}finally{setTimeout(()=>{b.disabled=false;b.textContent='↻'},500)};showLast();net();if(!loud())scheduleCollapse();};
 $('aqqsSync').onclick=async()=>{if(syncBusy)return;if(!navigator.onLine){say('Offline: internet reconnect hone par sync ho jayegi.');return}if(!currentUser||profile?.status!=='approved'){say('Cloud sync ke liye approved account sign in hona zaroori hai.');return}if(aqRestoreHoldActive()){showRestoreHoldBanner();say('Backup restore hold laga hua hai — sync roka hua hai. Cloud Repair chalao ya upar banner se merge resume karo.');return}if(!liveSyncEnabled){say('Live sync abhi connect nahi hai. Other Settings kholein (upar logo par 7 clicks, phir Owner PIN) \u2192 Firebase Account & Cloud Backup \u2192 Connect Shared Cloud Data dabayein. Phir sync ho jayegi.');return}if(!isDirty()){say('Data pehle se cloud ke sath up to date hai.',true);return}syncBusy=true;net();const b=$('aqqsSync');b.textContent='…';try{await pushLocalToCloud('Manual sync complete.',{explicit:true});showLast()}catch(e){say('Sync failed: '+(e.code||e.message));}finally{syncBusy=false;b.textContent='☁';net();showLast();if(!loud())scheduleCollapse();}};
 const autoTick=async()=>{net();showLast();if(navigator.onLine&&currentUser&&profile?.status==='approved'&&liveSyncEnabled&&isDirty()&&!syncBusy&&!aqRestoreHoldActive()){syncBusy=true;net();try{await pushLocalToCloud('Automatic sync complete.');showLast()}catch(e){console.warn('Auto sync check failed',e);say('Automatic sync failed: '+(e.code||e.message))}finally{syncBusy=false;net()}}};
 window.addEventListener('online',()=>{net();autoTick()});window.addEventListener('offline',net);net();showLast();setInterval(autoTick,30000);
})();
