import { firebaseConfig, labSettings } from './firebase-config.js';
export { labSettings };
const version='13.5.1';
const lib=name=>'https://www.gstatic.com/firebasejs/'+version+'/firebase-'+name+'.js';
export const descriptions=['Fragrance','Aroma','Flavor','Aftertaste','Acidity','Sweetness','Mouthfeel','Overall'];
export const descriptionsEs=['Fragancia','Aroma','Sabor','Sabor residual','Acidez','Dulzor','Sensación en boca','Impresión global'];
const detailKeys='grind capacityNote cupCountNote doseNote waterNote pourTemp pourAt breakRest hotNote warmNote coolNote nonuniform defective defectType otherNotes'.split(' ');
const longKeys=new Set(['hotNote','warmNote','coolNote','descNotes','affNotes','otherNotes']);
export function ready(c=firebaseConfig){return !!c&&['apiKey','authDomain','projectId','appId'].every(k=>typeof c[k]==='string'&&c[k].trim().length>0)}
export function validSessionId(s){return typeof s==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(s)}
export function matchesCoffee(name){return String(name||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es')}
export function verified(user){return !!user?.uid&&user.emailVerified===true}
export function transition(s){return s==='draft'?'open':s==='open'?'closed':''}
export function text(el,v){el.textContent=v;return el}
export function node(tag,v,cls){const el=document.createElement(tag);if(v!==undefined)text(el,v); if(cls)el.className=cls; return el}
export function average(rows,key,group){const values=rows.map(r=>r[group]?.[key]).filter(Number.isFinite);return {n:values.length,mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null}}
export function sessionBlindCodes(session){
 if(!Object.prototype.hasOwnProperty.call(session||{},'blindCodes'))return null;
 const {blindCodes:codes}=session;
 if(!Array.isArray(codes)||codes.length<1||codes.length>6||new Set(codes).size!==codes.length||codes.some(code=>typeof code!=='string'||!/^[A-F]$/.test(code)))return [];
 return [...codes];
}
export function makeResults(notes,user,sessionId,options={}){
 if(!verified(user)||!validSessionId(sessionId))throw new Error('state');
 const pickText=(out,key,val)=>{if(typeof val==='string'&&val.trim()!=='')out[key]=val.trim().slice(0,longKeys.has(key)?1800:500)};
 const pickScore=(out,key,val,min,max)=>{if(String(val??'').trim()==='')return;const n=Number(val);if(!Number.isInteger(n)||n<min||n>max)throw new Error('score');out[key]=n};
 const blind=sessionBlindCodes(options);
 if(blind&&blind.length===0)throw new Error('state');
 return notes.slice(0,blind?.length||6).map((row,i)=>({row,i})).filter(({row})=>row&&Object.entries(row).some(([k,x])=>typeof x==='string'&&x.trim()&&(!blind||!['coffeeName','code'].includes(k))&&!['origin','producer','variety','processing','lot','roast','roastDate','sessionDate'].includes(k))).map(({row,i})=>{
  const sampleName=blind?blind[i]:(row.coffeeName||'').trim();if(!sampleName||sampleName.length>120)throw new Error('name');
  const descriptive={},affective={},details={};
  for(let i=0;i<8;i++){if(i<7)pickScore(descriptive,'int'+i,row['int'+i],0,15);pickScore(affective,'aff'+i,row['aff'+i],1,9);pickText(descriptive,'sens'+i,row['sens'+i])}
  pickText(descriptive,'descNotes',row.descNotes);pickText(affective,'affNotes',row.affNotes);
  for(const key of detailKeys)pickText(details,key,row[key]);
  return {ownerUid:user.uid,sessionId,sampleName,sampleCode:blind?blind[i]:String(row.code||'').trim().slice(0,40),descriptive,affective,details,schemaVersion:1}
 })
}
export async function connect(){
 if(!ready())return null;
 const [app,auth,db]=await Promise.all([import(lib('app')),import(lib('auth')),import(lib('firestore'))]);
 const instance=app.initializeApp(firebaseConfig), a=auth.getAuth(instance), d=db.getFirestore(instance);
 await auth.setPersistence(a,auth.browserLocalPersistence);
 return {a,d,auth,db};
}
export async function isAdmin(s,u){
 if(!verified(u))return false;
 const row=await s.db.getDocFromServer(s.db.doc(s.d,'labAdmins',u.uid));
 return row.exists()&&row.data().active===true
}
export async function google(s){
 const provider=new s.auth.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
 return s.auth.signInWithPopup(s.a,provider)
}
export async function signOut(s){await s.auth.signOut(s.a)}
export function browserStorageRead(k){try{return localStorage.getItem(k)}catch{return null}}
export function browserStorageWrite(k,v){try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch{}}
export function pageUrl(page='index.html',sessionId){
 const url=new URL(page,location.href); if(validSessionId(sessionId))url.searchParams.set('cata',sessionId);return url
}
export function language(){return document.documentElement.lang==='es'?'es':'en'}
export const say=(en,es)=>(language()==='es'?es:en);
export function friendly(e){
 if(e?.code==='auth/popup-blocked')return say('Allow the Google pop-up, or use email and your own password.','Permite la ventana de Google o usa correo y contraseña propia.');
 if(e?.code==='auth/popup-closed-by-user'||e?.code==='auth/cancelled-popup-request')return say('Sign-in cancelled.','Se canceló el inicio de sesión.');
 if(e?.code==='auth/too-many-requests')return say('Too many attempts. Wait a while and try again.','Demasiados intentos. Espera un poco y vuelve a intentar.');
 if(e?.code==='auth/email-already-in-use')return say('This email already has an account. Sign in or reset its password.','Este correo ya tiene cuenta. Ingresa o restablece la contraseña.');
 if(e?.code==='auth/weak-password')return say('Choose a stronger password.','Elige una contraseña más segura.');
 if(e?.code==='auth/invalid-credential')return say('Check the email and password, or reset the password.','Revisa tu correo y contraseña, o restablece la contraseña.');
 if(e?.code==='auth/unauthorized-domain'||e?.code==='auth/operation-not-allowed')return say('This access method is not set up. Ask the Lab organizer.','Este método de acceso no está configurado. Consulta al organizador.');
 return say('Could not complete the request. Check your connection or ask the Lab organizer.','No se pudo completar la solicitud. Revisa la conexión o consulta al organizador.')
}
