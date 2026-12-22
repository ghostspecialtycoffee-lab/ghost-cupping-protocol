import {groupResults,ratingStats,recordCounts} from './admin-metrics.mjs';
import {connect,isAdmin,verified,google,signOut,node,validSessionId,pageUrl,say,friendly,transition,descriptions,descriptionsEs,browserStorageWrite,browserStorageRead,language} from './lab-common.js';
const $=id=>document.getElementById(id);
const traceLabels={origin:['Origin / farm','Origen / finca'],producer:['Producer','Productor'],variety:['Variety','Variedad'],processing:['Process','Proceso'],lot:['Lot','Lote'],roast:['Roast level','Nivel de tueste'],roastDate:['Roast date','Fecha de tueste']};
let traceSession='',traceEpoch=0;
const languageStored=()=>browserStorageRead('ghost-cupping-lang-v1')==='es'?'es':'en';
let svc,user,allowed=false,epoch=0,sessions=[],chosen='',results=[],cursor=null,done=true,resultsEpoch=0,sessionCursor=null,sessionsDone=true,revealed={},revealEpoch=0;
const msg=t=>$('message').textContent=t;
const phrase=(id,en,es)=>$(id).textContent=say(en,es);
const visibility=(id,v)=>$(id).hidden=!v;
function chrome(){
 document.documentElement.lang=language();document.title='Lab · Ghost Specialty Coffee';
 for(const l of ['en','es'])$(l).setAttribute('aria-pressed',String(l===language()));
 phrase('title','Cupping administration','Administración de catas');phrase('lead','Start cupping sessions and compare submitted results. Only authorized Lab administrators can open this panel.','Inicia catas y compara los resultados recibidos. Solo los administradores autorizados del Lab pueden abrir este panel.');
 phrase('google','Sign in with Google','Ingresar con Google');phrase('logout','Sign out','Cerrar sesión');phrase('newtitle','New cupping session','Nueva cata');phrase('numlabel','Session number','Número de cata');phrase('namelabel','Session name','Nombre de la cata');phrase('datelabel','Date','Fecha');phrase('create','Save draft','Guardar borrador');phrase('worktitle','Sessions','Catas');phrase('sessionlabel','Select a session','Selecciona una cata');phrase('reload','Refresh sessions','Actualizar catas');phrase('more-sessions','Load more sessions','Cargar más catas');phrase('results-title','Comparison by coffee','Comparación por café');phrase('coffeelabel','Coffee filter','Filtro por café');phrase('more','Load more results','Cargar más resultados');phrase('refresh-results','Refresh results','Actualizar resultados');phrase('grouphint','Group by the recorded coffee name. Averages exclude unanswered ratings and do not represent an official SCA score.','Agrupa por el nombre registrado del café. Los promedios excluyen las notas sin valoración y no representan un puntaje oficial SCA.');
 phrase('blind-title','Blind tasting','Cata a ciegas');
 phrase('trace-title','Sample traceability · private','Trazabilidad de muestras · privada');
 phrase('trace-hint','Only administrators edit or read these records. Use the code printed on the sample.','Solo los administradores leen y editan estas fichas. Usa el código impreso en la muestra.');
 phrase('trace-code-label','Sample code','Código de muestra');
 phrase('trace-save','Save traceability','Guardar trazabilidad');
 for(const [key,[en,es]] of Object.entries(traceLabels))phrase('trace-label-'+key,en,es);
 phrase('blind-hint','Leave unused samples blank. Use a neutral session title. Actual names appear here only after closing the session.','Deja en blanco las muestras que no uses. Usa un título neutro. Los nombres reales aparecen aquí solo al cerrar la cata.');
 for(const code of 'ABCDEF')phrase('label-'+code,'Private coffee name · '+code,'Nombre privado del café · '+code);
 phrase('grouphint','Intensity and affective ratings use different scales. Each average shows how many records were scored. These are not official SCA scores.','La intensidad y la valoración afectiva usan escalas distintas. Cada promedio indica cuántos registros se calificaron. No son puntajes oficiales de la SCA.');
 drawSessions();drawResults()
}
function state(s){return {draft:say('Draft','Borrador'),open:say('Open','Abierta'),closed:say('Closed','Cerrada')}[s]||s}
function panel(){
 visibility('google',!!svc&&!user);visibility('logout',!!user);visibility('admin',allowed);visibility('results',allowed&&!!chosen);
 if(!allowed){drawTrace();$('all-results').replaceChildren();$('session').replaceChildren();$('coffee').replaceChildren();}
}
async function act(id,fn){
 const el=$(id);el.disabled=true;try{await fn()}catch(e){msg(friendly(e))}finally{el.disabled=false}
}
async function handleUser(u){
 const cur=++epoch;user=u;allowed=false;sessions=[];chosen='';results=[];revealed={};++revealEpoch;cursor=null;panel();
 if(!verified(u)){msg(u?say('This account does not have a verified email.','Esta cuenta no tiene un correo verificado.'):'');return}
 try{
  const allow=await isAdmin(svc,u);if(cur!==epoch)return;
  if(!allow){msg(say('This account is not authorized to open the Lab admin panel.','Esta cuenta no está autorizada para abrir la administración del Lab.'));return}
  allowed=true;msg('');panel();await loadSessions(false);
 }catch(e){if(cur===epoch)msg(e?.code==='permission-denied'?say('This account is not authorized to open the Lab admin panel.','Esta cuenta no está autorizada para abrir la administración del Lab.'):friendly(e))}
}
async function loadSessions(append=false){
 if(!allowed)return;
 const cur=epoch,{d,db}=svc;
 const opts=[db.orderBy('createdAt','desc')];
 if(append&&sessionCursor)opts.push(db.startAfter(sessionCursor));
 opts.push(db.limit(100));
 const snap=await db.getDocsFromServer(db.query(db.collection(d,'labSessions'),...opts));
 if(cur!==epoch||!allowed)return;
 const incoming=snap.docs.map(ref=>({id:ref.id,...ref.data()}));
 sessions=append?[...new Map([...sessions,...incoming].map(row=>[row.id,row])).values()]:incoming;
 sessionCursor=snap.docs.at(-1)||null;sessionsDone=snap.size<100;
 if(chosen&&!sessions.some(row=>row.id===chosen)){chosen='';results=[];cursor=null;done=true}
 drawSessions();panel();await Promise.all([loadReveal(),drawTrace()])
}
function actionLabel(s){
 return s==='draft'?say('Start cupping','Iniciar cata'):s==='open'?say('Close cupping','Cerrar cata'):''
}
function selected(){return sessions.find(row=>row.id===chosen)}
function drawSessions(){
 if(!allowed)return;
 const placeholder=node('option',say('Select a session','Selecciona una cata'));placeholder.value='';
 $('session').replaceChildren(placeholder,...sessions.map(row=>{const item=node('option',row.title+' · '+row.date+' · '+state(row.state));item.value=row.id;return item}));
 $('session').value=chosen;visibility('more-sessions',!sessionsDone);visibility('selected',!!chosen);
 const row=selected();if(!row)return;
 $('selected-title').textContent=row.title+' · '+row.date+' · '+state(row.state);
 $('transition').textContent=actionLabel(row.state);
 visibility('transition',!!transition(row.state));
 visibility('share',row.state==='open');visibility('sharelabel',row.state==='open');
 if(row.state==='open'){$('share').value=pageUrl('index.html',row.id).href;phrase('sharelabel','Participant link for this cupping','Enlace para participar en esta cata')}
}
async function create(){
 if(!allowed||!$('create-form').reportValidity())return;
 const number=$('number').valueAsNumber,date=$('date').value,rawTitle=$('name').value.trim();
 if(!Number.isInteger(number)||number<1||number>999999||!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
 const {d,db}=svc,id='cata-'+number;
 const ref=db.doc(d,'labSessions',id);
 if((await db.getDocFromServer(ref)).exists()){msg(say('That session number is already in use.','Ya existe una cata con ese número.'));return}
 const title=rawTitle||'Cata '+number;
 const draft={title,number,date,state:'draft',createdBy:user.uid,createdAt:db.serverTimestamp(),updatedAt:db.serverTimestamp()};
 {
  const names=Object.fromEntries([...('ABCDEF')].map(code=>[code,$('name-'+code).value.trim()]).filter(([,value])=>value));
  const codes=Object.keys(names);
  if(!codes.length){msg(say('Enter at least one private coffee name.','Ingresa al menos un nombre privado de café.'));return}
  const batch=db.writeBatch(d);
  batch.set(ref,{...draft,blindCodes:codes,adminTraceability:true});
  batch.set(db.doc(d,'labSessionKeys',id),{names});
  await batch.commit();
 }
 $('create-form').reset();chosen=id;results=[];cursor=null;done=true;
 await loadSessions();drawResults();
 msg(say('Draft saved. Start cupping when the table is ready.','Borrador guardado. Pulsa Iniciar cata cuando la mesa esté lista.'));
}
async function changeState(){
 if(!allowed||!validSessionId(chosen))return;
 const row=selected(),next=transition(row?.state);
 if(!next)return;
 const prompt=next==='open'?say('Open this session for submissions?','¿Abrir esta cata para recibir resultados?'):say('Close this session? New submissions will be blocked.','¿Cerrar esta cata? Ya no se recibirán resultados.');
 if(!window.confirm(prompt))return;
 const {d,db}=svc;
 await db.updateDoc(db.doc(d,'labSessions',row.id),{state:next,updatedAt:db.serverTimestamp()});
 await loadSessions();msg(next==='open'?say('Cupping started. Copy the participant link.','Cata iniciada. Copia el enlace para participantes.'):say('Cupping closed. Existing results are unchanged.','Cata cerrada. Los resultados recibidos se conservan.'));
}
async function drawTrace(){
 const row=allowed&&selected(),managed=!!(row?.adminTraceability&&row.blindCodes?.length);
 visibility('trace',managed);
 if(!managed){traceSession='';++traceEpoch;$('trace-form').reset();$('trace-message').textContent='';return}
 if(traceSession===row.id)return;
 traceSession=row.id;$('trace-code').replaceChildren(...row.blindCodes.map(code=>{
  const o=node('option',code);o.value=code;return o;
 }));
 await loadTrace()
}
async function loadTrace(){
 const run=++traceEpoch,id=traceSession,code=$('trace-code').value;
 $('trace-form').reset();$('trace-fields').disabled=true;$('trace-save').disabled=true;$('trace-message').textContent='';
 if(!id||!code||!allowed)return;
 const {d,db}=svc;
 try{
  const snap=await db.getDocFromServer(db.doc(d,'labSessionTraceability',id,'samples',code));
  if(run!==traceEpoch||!allowed)return;
  const record=snap.exists()?snap.data():{};
  for(const key of Object.keys(traceLabels))$('trace-'+key).value=record[key]||'';
  $('trace-fields').disabled=false;$('trace-save').disabled=false;
 }catch(e){if(run===traceEpoch)$('trace-message').textContent=friendly(e)}
}
async function saveTrace(){
 const id=traceSession,code=$('trace-code').value,run=traceEpoch,row=selected();
 if(!allowed||id!==chosen||!row?.adminTraceability||!row.blindCodes?.includes(code)||!$('trace-form').reportValidity())return;
 const values=Object.fromEntries(Object.keys(traceLabels).map(key=>[key,$('trace-'+key).value.trim()]));
 const {d,db}=svc;
 await db.setDoc(db.doc(d,'labSessionTraceability',id,'samples',code),{...values,updatedAt:db.serverTimestamp()});
 if(run===traceEpoch&&allowed)$('trace-message').textContent=say('Traceability saved.','Trazabilidad guardada.');
}
async function loadReveal(){
 const run=++revealEpoch,row=selected();revealed={};drawResults();
 if(!allowed||row?.state!=='closed'||!row.blindCodes?.length)return;
 const cur=epoch,{d,db}=svc;
 const snap=await db.getDocFromServer(db.doc(d,'labSessionKeys',row.id));
 if(run!==revealEpoch||cur!==epoch||row.id!==chosen||!allowed||!snap.exists())return;
 revealed=snap.data().names||{};drawResults();
}
async function loadResults(append=false){
 if(!allowed||!validSessionId(chosen))return;
 const run=++resultsEpoch,active=chosen,cur=epoch,{d,db}=svc;$('more').disabled=true;
 try{
  const opted=[db.where('sessionId','==',active),db.orderBy('createdAt','desc')];
  if(append&&cursor)opted.push(db.startAfter(cursor));opted.push(db.limit(100));
  const ref=db.query(db.collection(d,'labResults'),...opted), found=await db.getDocsFromServer(ref);
  if(!allowed||cur!==epoch||run!==resultsEpoch||active!==chosen)return;
  const rows=found.docs.map(doc=>({id:doc.id,...doc.data()}));
  results=append?[...new Map([...results,...rows].map(r=>[r.id,r])).values()]:rows;
  cursor=found.docs.at(-1)||null;done=found.size<100;drawResults();
 }finally{if(run===resultsEpoch)$('more').disabled=false}
}
function seasonSelect(){
 chosen=$('session').value;results=[];revealed={};++revealEpoch;cursor=null;done=true;
 drawSessions();drawResults();panel();
 act('session',()=>Promise.all([drawTrace(),...(chosen?[loadReveal(),loadResults()]:[])]))
}
function metricTable(rows,heading,group,count,scale){
 const labels=language()==='es'?descriptionsEs:descriptions, f=new Intl.NumberFormat(language(),{maximumFractionDigits:1,minimumFractionDigits:1});
 const table=node('table'),theads=node('thead'),head=node('tr'),body=node('tbody');
 table.append(node('caption',heading+' · '+scale),theads,body);
 [say('Attribute','Atributo'),say('Mean','Promedio'),say('Rated','Con valoración')].forEach(v=>{const th=node('th',v);th.scope='col';head.append(th)});theads.append(head);
 for(let i=0;i<count;i++){
  const v=ratingStats(rows,group,i),tr=node('tr');
  const label=node('th',labels[i]);label.scope='row';
  tr.append(label,node('td',v.mean===null?'—':f.format(v.mean)),node('td',String(v.n)));body.append(tr)
 }
 return table
}
function individual(rows,ids){
 const list=node('ul',undefined,'individual');const labels=language()==='es'?descriptionsEs:descriptions;
 for(const row of rows){
  const li=node('li'),details=node('details');
  const subject=say('Participant ','Participante ')+ids.get(row.ownerUid)+(row.sampleCode?' · '+row.sampleCode:'');
  details.append(node('summary',subject));const dl=node('dl');
  for(let i=0;i<8;i++){
   const a=row.descriptive?.['int'+i],b=row.affective?.['aff'+i],c=row.descriptive?.['sens'+i];
   if(a===undefined&&b===undefined&&!c)continue;
   const values=[Number.isFinite(a)?say('intensity ','intensidad ')+a+'/15':'',Number.isFinite(b)?say('affective rating ','valoración afectiva ')+b+'/9':'',c||''].filter(Boolean);
   dl.append(node('dt',labels[i]),node('dd',values.join(' · ')))
  }
  const extras=[['descNotes',row.descriptive,say('Descriptive summary','Resumen descriptivo')],['affNotes',row.affective,say('Affective summary','Resumen afectivo')]];
  for(const [k,src,label] of extras){if(src?.[k])dl.append(node('dt',label),node('dd',src[k]))}
  const detailEs={origin:'Origen / finca',producer:'Productor',variety:'Variedad',processing:'Proceso',lot:'Lote',roast:'Nivel de tueste',roastDate:'Fecha de tueste',sessionDate:'Fecha de cata',grind:'Molienda',capacityNote:'Capacidad (mL)',cupCountNote:'Tazas por muestra',doseNote:'Dosis (g)',waterNote:'Agua',pourTemp:'Temperatura (°C)',pourAt:'Hora de vertido',breakRest:'Reposo (min)',hotNote:'Ronda caliente',warmNote:'Ronda tibia',coolNote:'Ronda fría',nonuniform:'Tazas no uniformes',defective:'Tazas defectuosas',defectType:'Tipo de defecto',otherNotes:'Otros apuntes'};
  const detailEn={origin:'Origin / farm',producer:'Producer',variety:'Variety',processing:'Processing',lot:'Lot',roast:'Roast level',roastDate:'Roast date',sessionDate:'Tasting date',grind:'Grind',capacityNote:'Capacity (mL)',cupCountNote:'Cups per sample',doseNote:'Dose (g)',waterNote:'Water',pourTemp:'Temperature (°C)',pourAt:'Pour time',breakRest:'Rest (min)',hotNote:'Hot round',warmNote:'Warm round',coolNote:'Cool round',nonuniform:'Non-uniform cups',defective:'Defective cups',defectType:'Defect type',otherNotes:'Other notes'};
  for(const [k,label] of Object.entries(language()==='es'?detailEs:detailEn)){if(row.details?.[k]&&!(selected()?.adminTraceability&&k in traceLabels))dl.append(node('dt',label),node('dd',row.details[k]))}
  details.append(dl);li.append(details);list.append(li)
 }
 return list
}
function drawResults(){
 if(!allowed||!chosen)return;
 const codes=selected()?.blindCodes||[], groups=groupResults(results,codes,revealed);
 visibility('blind-status',!!codes.length);
 if(codes.length)phrase('blind-status',Object.keys(revealed).length?'Blind tasting · coffee names revealed for administrators.':'Blind tasting · only codes are shown until closure.',Object.keys(revealed).length?'Cata a ciegas · nombres revelados a administradores.':'Cata a ciegas · solo se muestran códigos hasta el cierre.');
 const filter=$('coffee').value,all=node('option',say('All coffees','Todos los cafés'));all.value='';
 $('coffee').replaceChildren(all,...Array.from(groups,([k,group])=>{const o=node('option',group.label);o.value=k;return o}));
 if(groups.has(filter))$('coffee').value=filter;
 visibility('more',!done);
 const ids=new Map();for(const row of results)if(!ids.has(row.ownerUid))ids.set(row.ownerUid,ids.size+1);
 $('total').textContent=results.length+' '+say('sample records loaded','registros de muestras cargados')+' · '+ids.size+' '+say('participants','participantes')+(!done?say(' (partial)',' (parcial)'):'');
 const active=$('coffee').value,target=$('all-results');target.replaceChildren();
 if(!groups.size){target.append(node('p',say('No results in this session yet.','Todavía no hay resultados para esta cata.')));return}
 for(const [k,group] of groups){
  if(active&&k!==active)continue;
  const card=node('article',undefined,'card'),g=node('div',undefined,'metrics');
  g.append(metricTable(group.rows,say('Descriptive intensity','Intensidad descriptiva'),'descriptive',7,'0–15'),metricTable(group.rows,say('Affective rating (liking)','Valoración afectiva (agrado)'),'affective',8,'1–9'));
  const counts=recordCounts(group.rows);
  card.append(node('h3',group.label),node('p',counts.records+' '+say('sample records','registros de muestra')+' · '+counts.participants+' '+say('unique participants','participantes únicos')),g,node('h4',say('Individual records','Registros individuales')),individual(group.rows,ids));target.append(card)
 }
}
async function init(){
 for(const l of ['en','es'])$(l).onclick=()=>{browserStorageWrite('ghost-cupping-lang-v1',l);document.documentElement.lang=l;chrome()};
 for(const code of 'ABCDEF'){
  const field=node('label'), label=node('span'), input=node('input');
  label.id='label-'+code;input.id='name-'+code;input.type='text';input.maxLength=120;
  field.append(label,input);$('blind-names').append(field);
 }
 for(const [key] of Object.entries(traceLabels)){
  const field=node('label'), label=node('span'), input=node('input');
  label.id='trace-label-'+key;input.id='trace-'+key;input.type=key==='roastDate'?'date':'text';input.maxLength=160;
  field.append(label,input);$('trace-fields').append(field);
 }
 $('trace-code').onchange=loadTrace;
 $('trace-form').onsubmit=e=>{e.preventDefault();act('trace-save',saveTrace)};
 document.documentElement.lang=languageStored();chrome();panel();
 try{
  svc=await connect();panel();
  if(!svc){msg(say('Admin access is not configured. No results can be viewed.','La administración todavía no está configurada. No se pueden ver resultados.'));return}
  $('google').onclick=()=>act('google',()=>google(svc));$('logout').onclick=()=>act('logout',()=>signOut(svc));
  $('create-form').onsubmit=e=>{e.preventDefault();act('create',create)};
  $('transition').onclick=()=>act('transition',changeState);
  $('reload').onclick=()=>act('reload',()=>loadSessions(false));$('more-sessions').onclick=()=>act('more-sessions',()=>loadSessions(true));
  $('more').onclick=()=>act('more',()=>loadResults(true));$('refresh-results').onclick=()=>act('refresh-results',()=>Promise.all([loadReveal(),loadResults()]));
  $('session').onchange=seasonSelect;$('coffee').onchange=drawResults;
  svc.auth.onAuthStateChanged(svc.a,handleUser,()=>msg(say('Unable to check admin access.','No pude consultar el acceso de administración.')));
 }catch(e){msg(friendly(e))}
}
init();
