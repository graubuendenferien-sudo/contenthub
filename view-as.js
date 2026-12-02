/* Contenthub: provisorische Vorschau "Ansicht als" (nur fuer Admins).
 - Zeigt die Plattform so, wie sie andere sehen: als Inhaberin (normal), als Destination
  (Organisation und Rolle waehlbar) oder als externer Partner ohne Konto.
 - Reine Anzeige im Browser: die echte Anmeldung bleibt bestehen. Deshalb ist in der Vorschau
  jedes Schreiben gesperrt (Speichern, Loeschen, Freigeben, Einladen, Import, Bild-Upload).
 - Nach dem Neuladen der Seite gilt wieder die Inhaber-Ansicht.
 Wird als letzte Datei geladen. app.js bleibt unveraendert. */
(function(){
 'use strict';
 if(window.PARTNER||typeof DB==='undefined'||typeof HUB==='undefined'||typeof S==='undefined'||typeof ACT==='undefined')return;

 const ROLES={editor:'Bearbeiter/in',approver:'Freigeber/in'};
 const VA=window.VIEWAS={mode:'owner',org:null,role:'editor'};
 let REAL=null,SIM=null;
 const preview=()=>VA.mode!=='owner';
 const isPartner=()=>VA.mode==='partner';
 const isAdmin=()=>!!(DB.sess&&REAL&&REAL.role==='admin');
 const orgName=id=>(HUB.orgs&&HUB.orgs[id])||'Destination';
 const label=()=>VA.mode==='dest'?orgName(VA.org)+' · '+ROLES[VA.role]:VA.mode==='partner'?'Externer Partner':'Inhaber';
 const BLOCK='Vorschau: In dieser Ansicht ist Speichern gesperrt. Zurück zur Inhaber-Ansicht, um zu arbeiten.';

 /* ---------- Echte Rolle merken, Vorschau nach Neuladen der Daten wieder anwenden ---------- */
 function sync(){
  if(!DB.sess){if(preview())reset(true);REAL=null;return}
  if(HUB.me!==SIM||(!preview()&&HUB.me)){
   if(HUB.me)REAL=Object.assign({},HUB.me);
   if(preview())setSim();
  }
 }
 function setSim(){
  SIM=VA.mode==='dest'?{org_id:VA.org,role:VA.role,preview:true}:null;
  HUB.me=SIM;
 }

 /* ---------- Knopf oben und Hinweisbalken ---------- */
 function pill(){
  const top=$('.top'),user=$('#userPill');if(!top||!user)return;
  let b=$('#vaPill');
  if(!isAdmin()){if(b)b.remove();bar();return}
  if(!b){
   b=document.createElement('button');b.id='vaPill';b.type='button';b.className='pill';b.dataset.act='viewas';
   b.title='Plattform mit den Rechten einer anderen Rolle ansehen';
   user.parentNode.insertBefore(b,user);
  }
  b.innerHTML='<i></i><span>Ansicht: '+esc(label())+'</span>';
  b.classList.toggle('ok',!preview());
  b.style.borderColor=preview()?'#d08a00':'';b.style.background=preview()?'#fff7e0':'';
  bar();
 }
 function bar(){
  let el=$('#vaBar');
  if(!preview()||!isAdmin()){if(el)el.remove();return}
  if(!el){
   el=document.createElement('div');el.id='vaBar';el.className='note';el.setAttribute('role','status');
   el.style.cssText='margin:0;border-radius:0;border-left:0;border-right:0;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
   const top=$('.top');top.parentNode.insertBefore(el,top.nextSibling);
  }
  el.innerHTML='<span><b>Vorschau als '+esc(label())+'.</b> '+(isPartner()?
   'So sieht ein externer Partner ohne Konto den Hub: nur publizierte Einträge, keine Infocenter-Objekte, nichts bearbeitbar. Partner erfassen über das <a href="partner.html" target="_blank" rel="noopener">Partnerformular</a>.':
   'Sie sehen die Rechte dieser Rolle. Speichern, Löschen und Freigeben sind in der Vorschau gesperrt.')+'</span>'+
   '<button type="button" class="btn sm" data-act="viewas">Ansicht wechseln</button>'+
   '<button type="button" class="btn sm" data-act="viewasreset">Zurück zur Inhaber-Ansicht</button>';
 }

 /* ---------- Auswahl ---------- */
 ACT.viewas=function(){
  if(!isAdmin()){toast('Die Vorschau steht nur Admins zur Verfügung.');return}
  const orgs=Object.entries(HUB.orgs||{}).filter(([id])=>id!==REAL.org_id).sort((a,b)=>a[1].localeCompare(b[1]));
  const org=VA.org&&orgs.some(o=>o[0]===VA.org)?VA.org:(orgs[0]&&orgs[0][0]);
  const r=(v,t,d)=>'<label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer;margin:0 0 10px"><input type="radio" name="vaMode" value="'+v+'"'+(VA.mode===v?' checked':'')+' style="margin-top:3px"><span><b>'+t+'</b><br><span class="hint">'+d+'</span></span></label>';
  dialog('Plattform ansehen als',
   '<p class="hint">Provisorische Vorschau. Ihre Anmeldung bleibt bestehen; in der Vorschau wird nichts gespeichert.</p>'+
   '<form id="vaForm">'+
   r('owner','1. Inhaber','Graubünden Ferien als übergeordnete Organisation, mit allen Rechten (Ihre normale Ansicht).')+
   r('dest','2. Destination','Mitarbeitende einer Destination: sehen alles, bearbeiten nur Einträge der eigenen Organisation.')+
   '<div id="vaDest" style="margin:-4px 0 12px 26px;display:grid;gap:8px">'+
   (orgs.length?'<label class="f"><span>Destination</span><select id="vaOrg">'+orgs.map(([id,n])=>'<option value="'+esc(id)+'"'+(id===org?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>'+
   '<label class="f"><span>Rolle</span><select id="vaRole">'+Object.entries(ROLES).map(([k,n])=>'<option value="'+k+'"'+(k===VA.role?' selected':'')+'>'+n+'</option>').join('')+'</select></label>':
   '<p class="hint">Es ist noch keine weitere Organisation angelegt.</p>')+'</div>'+
   r('partner','3. Externer Partner ohne Rechte','Ohne Konto: sieht nur publizierte Einträge und kann nichts bearbeiten. Erfassen nur über das Partnerformular.')+
   '<div class="f"><button class="btn pri" type="submit">Ansicht übernehmen</button></div></form>');
  const upd=()=>{const m=($('input[name="vaMode"]:checked')||{}).value;const d=$('#vaDest');if(d)d.style.opacity=m==='dest'?'1':'.45';$$('#vaDest select').forEach(s=>{s.disabled=m!=='dest'})};
  $$('input[name="vaMode"]').forEach(i=>i.addEventListener('change',upd));upd();
  $('#vaForm').addEventListener('submit',e=>{
   e.preventDefault();
   const m=($('input[name="vaMode"]:checked')||{}).value||'owner';
   if(m==='dest'&&!$('#vaOrg')){toast('Es ist noch keine Destination angelegt.');return}
   apply(m,m==='dest'?$('#vaOrg').value:null,m==='dest'?$('#vaRole').value:'editor');
  });
 };
 ACT.viewasreset=function(){reset()};

 function apply(mode,org,role){
  if(S.draft&&S.dirty){toast('Ungespeicherte Änderungen – bitte zuerst speichern oder verwerfen.');return}
  if(S.draft)closeEditor();
  VA.mode=mode;VA.org=org;VA.role=role||'editor';
  if(mode==='owner'){SIM=null;if(REAL)HUB.me=Object.assign({},REAL)}else setSim();
  closeDialog();
  if(isPartner()){S.dsProject='';S.status='';const fp=$('#fProject'),fs=$('#fStatus');if(fp)fp.value='';if(fs)fs.value=''}
  userUI();renderAll();
  toast(mode==='owner'?'Zurück in der Inhaber-Ansicht.':'Vorschau als '+label()+'.');
 }
 function reset(silent){
  if(!preview())return;
  if(S.draft&&S.dirty&&!silent){toast('Ungespeicherte Änderungen – bitte zuerst speichern oder verwerfen.');return}
  if(S.draft)closeEditor();
  VA.mode='owner';VA.org=null;SIM=null;if(REAL&&DB.sess)HUB.me=Object.assign({},REAL);
  if(!silent){userUI();renderAll();toast('Zurück in der Inhaber-Ansicht.')}
 }

 /* ---------- Schreiben in der Vorschau sperren (Sicherheitsnetz auf Datenbankebene) ---------- */
 /* Nur lesende Abfragen bleiben erlaubt (Infocenter-Detail, Uebermittlungsstatus, Antragsliste, KI-Vorschlaege) */
 const READ_RPC=/^rpc\/(ds_fetch|ds_fetch_result|ds_push_status|partner_requests|ai_assist_start|ai_assist_poll)(\?|$)/;
 const origReq=DB.req;
 DB.req=function(path,o){
  const m=String(o&&o.method||'GET').toUpperCase();
  if(preview()&&m!=='GET'&&!(m==='POST'&&READ_RPC.test(String(path||''))))return Promise.reject(new Error('Vorschau – Schreiben ist gesperrt'));
  return origReq.apply(this,arguments);
 };
 ['save','dssavedraft','del','review','invite','import','imgpick','demo'].forEach(k=>{
  const f=ACT[k];if(typeof f!=='function')return;
  ACT[k]=function(){if(preview()){toast(BLOCK);return}return f.apply(this,arguments)};
 });
 /* Infocenter-Objekte oeffnen: als Partner nicht moeglich */
 const origOpen=openEditor;
 openEditor=function(idOrItem){
  if(isPartner()){
   const it=typeof idOrItem==='string'?S.items.find(i=>i.id===idOrItem):idOrItem;
   if(it&&(it.dsLite||it.status!=='published')){toast('Als externer Partner nicht sichtbar.');return}
  }
  return origOpen.apply(this,arguments);
 };

 /* ---------- Sichtbarkeit fuer externe Partner ---------- */
 const visible=i=>!i.dsLite&&i.status==='published';
 const origFiltered=filtered;
 filtered=function(){const f=origFiltered.apply(this,arguments);return isPartner()?f.filter(visible):f};
 function withVisible(fn){
  return function(){
   if(!isPartner())return fn.apply(this,arguments);
   const all=S.items,part=all.filter(visible);part._lite=all._lite;S.items=part;
   try{return fn.apply(this,arguments)}finally{if(S.items===part)S.items=all}
  };
 }
 const origChrome=renderChrome;
 renderChrome=withVisible(function(){
  origChrome.apply(this,arguments);
  if(isPartner()){
   $$('#nav [data-act="import"],#nav [data-act="export"],#nav [data-act="invite"]').forEach(b=>b.remove());
   $$('#nav h2').forEach(h=>{if(h.textContent==='Daten')h.remove()});
  }
  const nb=$('#newBtn'),mw=nb&&nb.closest('.menuwrap');if(mw)mw.style.display=isPartner()?'none':'';
  const ls=$('#liteState');if(ls&&isPartner())ls.hidden=true;
  const fp=$('#fProject');if(fp)fp.hidden=isPartner();
 });
 const origList=renderList;
 renderList=withVisible(origList);

 /* Formular: Hinweis fuer Partner statt "nicht zugeordnet" */
 const origRE=renderEditor;
 renderEditor=function(){
  origRE.apply(this,arguments);
  if(!preview())return;
  const h=$('#hubOwner');
  if(h&&isPartner()){h.className='note';h.textContent='Vorschau externer Partner: Publizierte Einträge sind nur lesbar. Neue Einträge erfassen Partner über das Partnerformular.'}
  const sv=$('#drawer .df [data-act="save"]');if(sv&&!sv.hidden)sv.title='In der Vorschau gesperrt';
 };

 /* ---------- Anbindung an Anmeldung und Neuladen ---------- */
 const origUserUI=userUI;
 userUI=function(){
  sync();
  origUserUI.apply(this,arguments);
  if(preview()&&isPartner()){const t=$('#userTxt');if(t)t.textContent='Vorschau: nicht angemeldet'}
  pill();
 };
 const origPull=pull;
 pull=async function(){await origPull.apply(this,arguments);sync();userUI();renderAll()};

 sync();pill();
})();
