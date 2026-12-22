import {connect,makeResults,verified,google,signOut,node,validSessionId,sessionBlindCodes,labSettings,pageUrl,browserStorageRead,browserStorageWrite,say,friendly} from './lab-common.js';
const $=id=>document.getElementById(id);
const s={services:null,user:null,session:'',sessions:[],fetching:false,emailConfirm:false};
const urlQuery=new URL(location.href).searchParams;
const requested=urlQuery.has('cata')?(urlQuery.get('cata')||'!'):null;
const linkedUnavailable=()=>say('This link does not point to an open cupping. Ask the organizer or view all open cuppings.','Este enlace no lleva a una cata abierta. Consulta al organizador o mira todas las catas abiertas.');
const emailKey='ghost-lab-email-link-v1';
const copy=(el,en,es)=>{$(el).textContent=say(en,es)};
const visibility=(el,visible)=>{$(el).hidden=!visible};
const message=(t='')=>$('lab-message').textContent=t;
const field=(id)=>$(id).value.trim();
const setButton=(id,en,es)=>copy(id,en,es);
let sentDraft='',lastResult='',receiptId='',sending=false,gateEpoch=0;
function chrome(){
 setButton('lab-google','Continue with Google','Continuar con Google');setButton('lab-out','Sign out','Cerrar sesión');
 copy('lab-title','Enter the Lab','Entra al Lab');copy('lab-intro','Sign in with your own email to open a cupping session.','Ingresa con tu propio correo para abrir una cata.');
 copy('lab-email-copy','Email','Correo');copy('lab-password-copy','Your own password','Tu contraseña personal');
 copy('lab-open-email','Use email and password','Usar correo y contraseña');setButton('lab-login','Sign in','Iniciar sesión');setButton('lab-register','Create account','Crear cuenta');setButton('lab-reset','Reset password','Restablecer contraseña');
 setButton('lab-send-verification','Resend verification','Reenviar verificación');setButton('lab-verified','I verified my email','Ya verifiqué mi correo');
 setButton('lab-link',s.emailConfirm?'Finish email sign-in':'Email me a sign-in link',s.emailConfirm?'Completar acceso por correo':'Enviarme un enlace de acceso');
 copy('lab-link-label','Email for the sign-in link','Correo para el enlace de acceso');
 copy('lab-session-label','Open cupping session','Cata abierta');setButton('lab-refresh','Refresh','Actualizar');setButton('lab-submit','Submit to the organizer','Enviar al organizador');
 copy('lab-session-notice','Use the coffee name or agreed blind identifier consistently so the organizer can compare the same sample.','Usa el mismo nombre del café o identificador ciego acordado para que el organizador compare la misma muestra.');
 copy('lab-submit-copy','Only the authorized Lab team can read submitted notes. Your email is not stored with the results. Do not include personal details in free-text fields.','Solo el equipo autorizado del Lab puede leer las notas enviadas. El correo no se guarda con los resultados. No escribas datos personales en los campos de texto.');
 copy('lab-local-note','Notes on this device belong to the current account and session. Download a copy before sending if you want to keep it elsewhere.','Las notas de este equipo pertenecen a la cuenta y cata actuales. Descarga una copia antes de enviarlas si quieres guardarlas en otro lugar.');
 renderSessions(); syncPanels()
}
function syncPanels(){
 const ready=!!s.services, signed=!!s.user, ok=verified(s.user), inSession=ok&&!!s.session;
 const chosen=s.sessions.find(row=>row.id===s.session);
 visibility('lab-session-field',!requested);
 visibility('lab-all-sessions',!!requested);
 visibility('lab-current-cata',inSession);
 copy('lab-all-sessions','View all open cuppings','Ver todas las catas abiertas');
 copy('lab-current-kicker','Current cupping','Cata actual');
 copy('lab-current-log','Open tasting notebook','Abrir cuaderno de cata');
 $('lab-current-title').textContent=chosen?chosen.title+' · '+chosen.date:'';
 if(chosen?.blindCodes)copy('lab-session-notice','Blind cupping: follow the code on each cup.','Cata a ciegas: sigue el código de cada taza.');
 else if(chosen)copy('lab-session-notice','Use the same coffee name as the organizer.','Usa el mismo nombre del café que indique el organizador.');
 else $('lab-session-notice').textContent='';
 visibility('lab-choices',ready&&!signed);visibility('lab-out',ready&&signed);visibility('lab-verification',ready&&signed&&!ok);
 visibility('lab-sessions',ready&&ok);visibility('lab-link-form',ready&&!signed&&labSettings.enableEmailLink);
 visibility('main',inSession);visibility('lab-footer',inSession);
 if(!ready)copy('lab-message','Access is not configured yet. No results are being collected.','El acceso todavía no está configurado. No se están recibiendo resultados.');
 else if(signed&&!ok)copy('lab-message','Verify your email, then return here to refresh access.','Verifica tu correo y regresa para actualizar el acceso.');
}
function renderSessions(){
 const none=node('option',s.fetching?say('Loading…','Cargando…'):say('Choose a session','Elige una cata'));none.value='';
 const all=s.sessions.map(a=>{const el=node('option',a.title+' · '+a.date);el.value=a.id;return el});
 $('lab-session').replaceChildren(none,...all);$('lab-session').value=s.session;
}
async function loadSessions(){
 if(!verified(s.user)||!s.services)return;
 const uid=s.user.uid,epoch=++gateEpoch,{d,db}=s.services;
 s.fetching=true;renderSessions();
 try{
  let refs;
  if(requested){
    if(!validSessionId(requested)){s.sessions=[];selectSession('');message(linkedUnavailable());return}
    const only=await db.getDocFromServer(db.doc(d,'labSessions',requested));
    refs=only.exists()?[only]:[];
  }else{
    const query=db.query(db.collection(d,'labSessions'),db.where('state','==','open'),db.limit(100));
    refs=(await db.getDocsFromServer(query)).docs;
  }
  if(epoch!==gateEpoch||s.user?.uid!==uid)return;
  s.sessions=refs.map(doc=>({...doc.data(),id:doc.id})).filter(row=>validSessionId(row.id)&&row.state==='open'&&sessionBlindCodes(row)?.length!==0).sort((a,b)=>String(b.date).localeCompare(String(a.date))||(a.number-b.number));
  const preferred=requested?(s.sessions[0]?.id||''):s.sessions.some(row=>row.id===s.session)?s.session:'';
  selectSession(preferred);
  message(s.sessions.length?'':requested?linkedUnavailable():say('No cupping session is open yet. Refresh when the organizer starts it.','Todavía no hay una cata abierta. Actualiza cuando el organizador la inicie.'));
 }catch(e){if(epoch===gateEpoch){s.sessions=[];selectSession('');message(requested&&e?.code==='permission-denied'?linkedUnavailable():friendly(e))}}
 finally{if(epoch===gateEpoch){s.fetching=false;renderSessions();syncPanels()}}
}
function selectSession(id){
 const allowed=verified(s.user)&&s.sessions.some(row=>row.id===id)?id:'';
 if(allowed!==s.session){sentDraft='';lastResult='';receiptId=''}
 s.session=allowed;syncPanels();renderSessions();
 if(allowed)window.ghostLab.open(s.user.uid,allowed,{blindCodes:sessionBlindCodes(s.sessions.find(row=>row.id===allowed))});else window.ghostLab.close();
}
async function authState(user){
 gateEpoch++;s.user=user;s.sessions=[];selectSession('');syncPanels();
 if(verified(user)){message();await loadSessions()}else if(!user){message();syncPanels()}
}
async function act(button,fn){
 button.disabled=true;
 try{await fn()}catch(e){message(friendly(e))}
 finally{button.disabled=false}
}
function passwordEmail(){
 const el=$('lab-email');if(!el.reportValidity())throw new Error('email');return el.value.trim();
}
function password(){
 const el=$('lab-password');if(!el.reportValidity())throw new Error('password');return el.value;
}
function continuation(){
 const id=s.session||requested;return {url:pageUrl('index.html',id).href};
}
function removeActionParams(){
 const url=pageUrl('index.html',s.session||requested);history.replaceState(null,'',url);
}
function install(){
 $('lab-email-form').onsubmit=e=>{e.preventDefault();$('lab-login').click()};
 $('lab-google').onclick=()=>act($('lab-google'),async()=>{await google(s.services)});
 $('lab-out').onclick=()=>act($('lab-out'),async()=>{await signOut(s.services)});
 $('lab-login').onclick=()=>act($('lab-login'),async()=>{await s.services.auth.signInWithEmailAndPassword(s.services.a,passwordEmail(),password())});
 $('lab-register').onclick=()=>act($('lab-register'),async()=>{
  const {user}=await s.services.auth.createUserWithEmailAndPassword(s.services.a,passwordEmail(),password());
  await s.services.auth.sendEmailVerification(user,continuation());
  message(say('Verification email sent. Open it, then return here.','Correo de verificación enviado. Ábrelo y vuelve aquí.'))
 });
 $('lab-reset').onclick=()=>act($('lab-reset'),async()=>{
  await s.services.auth.sendPasswordResetEmail(s.services.a,passwordEmail(),continuation());
  message(say('If this account exists, a reset email will arrive.','Si la cuenta existe, te llegará el correo para restablecer la contraseña.'))
 });
 $('lab-send-verification').onclick=()=>act($('lab-send-verification'),async()=>{
  const u=s.services.a.currentUser;if(!u||u.emailVerified)return;
  await s.services.auth.sendEmailVerification(u,continuation());
  message(say('Verification email sent.','Correo de verificación enviado.'))
 });
 $('lab-verified').onclick=()=>act($('lab-verified'),async()=>{
  const u=s.services.a.currentUser;if(!u)return;
  await s.services.auth.reload(u);
  if(u.emailVerified)await u.getIdToken(true);
  await authState(u)
 });
 $('lab-refresh').onclick=()=>act($('lab-refresh'),loadSessions);
 $('lab-session').onchange=()=>selectSession($('lab-session').value);
 $('lab-link').onclick=()=>act($('lab-link'),async()=>{
  if(!labSettings.enableEmailLink)return;
  const email=$('lab-link-email');if(!email.reportValidity())return;
  await (s.emailConfirm?finishLink(email.value.trim()):sendLink(email.value.trim()))
 });
 $('lab-submit').onclick=submit;
}
async function sendLink(email){
 const {a,auth}=s.services;
 await auth.sendSignInLinkToEmail(a,email,{...continuation(),handleCodeInApp:true});
 browserStorageWrite(emailKey,email);
 message(say('Open the secure sign-in link in your email.','Abre el enlace seguro de acceso que llegó a tu correo.'))
}
async function finishLink(email){
 const {a,auth}=s.services;
 await auth.signInWithEmailLink(a,email,location.href);
 browserStorageWrite(emailKey,null);s.emailConfirm=false;removeActionParams();
}
async function submit(){
 if(sending||!verified(s.user)||!s.session)return;
 let payload;
 const current=s.sessions.find(row=>row.id===s.session);
 if(!current||current.state!=='open')return;
 const b=sessionBlindCodes(current);
 try{payload=makeResults(window.ghostLab.notes(),s.user,s.session,b?{blindCodes:b}:{})}
 catch(e){$('lab-submit-status').textContent=(e?.message==='name'?say('Every filled sample needs a coffee name before submitting.','Pon un nombre de café en cada muestra diligenciada antes de enviar.'):say('Check your sample ratings and try again.','Revisa las valoraciones de las muestras y vuelve a intentar.'));return}
 const result=$('lab-submit-status');
 if(!payload.length){result.textContent=b?say('Add notes or a rating for at least one coded sample.','Agrega notas o una valoración a por lo menos una muestra con código.'):say('Add at least one named sample.','Agrega al menos una muestra con nombre.');return}
 const attempt=JSON.stringify(payload),uid=s.user.uid,session=s.session;
 if(attempt===sentDraft){result.textContent=lastResult;return}
 sending=true;$('lab-submit').disabled=true;result.textContent=say('Sending…','Enviando…');
 try{
  const {d,db}=s.services,batch=db.writeBatch(d),refs=[];
  for(const row of payload){
    const ref=db.doc(db.collection(d,'labResults'));refs.push(ref);
    batch.set(ref,{...row,createdAt:db.serverTimestamp()})
  }
  await batch.commit();
  if(s.user?.uid===uid&&s.session===session){sentDraft=attempt;receiptId=refs[0].id;lastResult=say('Sent to the Lab organizer. Reference: ','Enviado al organizador del Lab. Referencia: ')+receiptId;result.textContent=lastResult;}
 }catch(e){if(s.user?.uid===uid&&s.session===session)result.textContent=e?.code==='permission-denied'?say('Submission not accepted. Refresh the list; the session may have closed.','No se aceptó el envío. Actualiza la lista; es posible que la cata haya cerrado.'):friendly(e)}
 finally{sending=false;$('lab-submit').disabled=false}
}
async function init(){
 document.addEventListener('ghost-lab-language',chrome);
 chrome();
 try{
  s.services=await connect();if(!s.services)return;
  install();syncPanels();
  const {a,auth}=s.services;
  if(labSettings.enableEmailLink&&auth.isSignInWithEmailLink(a,location.href)){
   s.emailConfirm=true;chrome();
   const email=browserStorageRead(emailKey);
   if(email)try{await finishLink(email)}catch{message(say('Enter the email that received this sign-in link.','Escribe el correo que recibió este enlace de acceso.'))}
   else message(say('Enter the email that received this sign-in link.','Escribe el correo que recibió este enlace de acceso.'));
  }
  auth.onAuthStateChanged(a,authState,()=>message(say('Unable to check the session.','No pude verificar la sesión.')));
 }catch(e){message(friendly(e))}
}
init();
