/* Qualitaet in % nach Workflow 8 (festgelegt am 30.11.2026).
   - Pflichtangaben bleiben wie in validate() von app.js (Fehler werden unveraendert uebernommen).
   - 3 Grundpunkte fuer korrekte Pflichtangaben plus empfohlene Angaben; Bild und Beschreibung zaehlen doppelt.
   - Im Formular: Liste der Infocenter-Projekte mit «erreicht» oder «fehlt noch».
   - Mindestwerte je Projekt stellen Admin und Freigabe-Person ein (set_project_min).
   Wird nach hub-ext.js geladen. app.js bleibt unveraendert. */
(function(){
  'use strict';
  if(typeof validate!=='function'||typeof updQual!=='function')return;
  const H=window.HUB||{};
  const has=v=>Array.isArray(v)?v.length>0:(v!=null&&String(v).trim()!=='');
  const arr=(it,k)=>(it.attrs&&it.attrs[k])||[];
  function anyAttr(it){const a=it.attrs||{};return Object.keys(a).some(k=>has(a[k]))}

  const baseValidate=validate;
  validate=function(it){
    const r=baseValidate(it),e=r.errs,rec=[],t=it.type;
    const R=(l,ok,w)=>rec.push([l,!!ok,w==null?1:w]);
    const c=it.contact||{},img=it.image||{},p=pointOf(it);
    if(t!=='webcam')R('Bild',img.url,2);
    R('Beschreibung',it.description&&it.description.de,2);
    if(t==='event'){R('Website',c.url);R('Standort auf Karte',p);R('Veranstalter',it.organizer)}
    if(t==='poi'||t==='food'){R('Website',c.url);R('Ort (Adresse)',it.address&&it.address.city);R('Öffnungszeiten',(it.hours||[]).length||(it.hoursNote&&it.hoursNote.de))}
    if(t==='poi')R('Saison',arr(it,'logistics/Season').length);
    if(t==='food'){R('Küche',arr(it,'culinary/CuisineType').length);R('Preisniveau',it.attrs&&it.attrs['access/BudgetLevel'])}
    if(t==='tour'){R('Website',c.url);R('Höhendaten',it.computed&&it.computed.ascent!=null);R('Schwierigkeit',it.attrs&&it.attrs['difficulty/OverallDifficulty']);
      R('Wegbeschreibung',it.texts&&it.texts.directions&&it.texts.directions.de);R('Beste Monate',arr(it,'availability/Month').length)}
    if(t==='offer'){const o=it.offer||{};R('Buchungslink',o.bookingUrl);R('Gültigkeit',o.validFrom);R('Anbieter',o.provider);R('Verknüpfte Inhalte',(it.related||[]).length)}
    if(t==='webcam'){const cam=it.cam||{};R('Blickrichtung',cam.heading!=null&&cam.heading!=='');R('Betreiber',cam.provider)}
    if(t!=='webcam')R('Bildnachweis',img.credit);
    if(t!=='tour'&&t!=='webcam')R('Kontakt (Telefon oder E-Mail)',has(c.phone)||has(c.email));
    if(t!=='offer'&&t!=='webcam')R('Merkmale',anyAttr(it));
    /* Hinweise aus app.js (z. B. Spielzeit nach Mitternacht) bleiben sichtbar, zaehlen aber nicht */
    r.rec.forEach(x=>{if(/^Spielzeit/.test(x[0]))rec.push([x[0],x[1],0])});
    const tot=rec.reduce((s,x)=>s+x[2],0)+3,ok=rec.reduce((s,x)=>s+(x[1]?x[2]:0),0)+Math.max(0,3-e.length);
    return{errs:e,rec,score:Math.round(ok/tot*100)};
  };

  /* Projekte und Mindestwerte (nur angemeldet, nicht im Partner-Formular) */
  const Q={orgProj:{},min:{},loaded:false,loading:null};
  H.quality=Q;
  async function loadQ(force){
    if(H.partner||typeof DB==='undefined'||!DB.sess)return;
    if(Q.loaded&&!force)return;
    if(Q.loading)return Q.loading;
    Q.loading=(async()=>{
      try{
        const [orgs,mins]=await Promise.all([DB.req('organisations?select=id,ds_projects'),DB.req('project_quality?select=project,org_id,min_pct')]);
        Q.orgProj={};(orgs||[]).forEach(o=>{Q.orgProj[o.id]=o.ds_projects||[]});
        Q.min={};(mins||[]).forEach(m=>{Q.min[m.project]=m});
        Q.loaded=true;
      }catch(e){console.warn('Mindestwerte konnten nicht geladen werden',e)}
      Q.loading=null;
    })();
    return Q.loading;
  }
  H.loadQuality=loadQ;
  function orgOf(D){return (H.ownerOf&&H.ownerOf(D))||D.ownerOrg||(H.me&&H.me.org_id)||null}
  function projectsOf(D){const o=orgOf(D);return o?(Q.orgProj[o]||[]):[]}
  H.projectsOf=projectsOf;
  /* Fuer Workflow 9: erreicht der Eintrag den Mindestwert des Projekts? */
  H.meetsProject=function(it,project){const m=Q.min[project];return !!m&&validate(it).score>=m.min_pct};

  function projBox(){
    const D=S.draft,ed=$('#ed');if(!D||!ed||H.partner)return;
    let box=$('#qProj');
    if(!DB.sess){if(box)box.remove();return}
    if(!Q.loaded){loadQ().then(()=>{if(S.draft===D)projBox()});return}
    const pr=projectsOf(D);
    if(!box){box=document.createElement('div');box.id='qProj';box.className='qproj';box.setAttribute('aria-live','polite');
      const err=$('#edErr');if(err&&err.parentNode===ed)err.after(box);else ed.prepend(box)}
    const v=validate(D),miss=v.rec.filter(r=>!r[1]&&r[2]>0).map(r=>r[0]);
    const rows=pr.map(p=>{const m=Q.min[p];if(!m)return'<li><span class="tag">'+esc(p)+'</span> kein Mindestwert</li>';
      const ok=v.score>=m.min_pct;
      return'<li><span class="tag'+(ok?' pub':'')+'">'+(ok?'erreicht':'fehlt noch')+'</span> <b>'+esc(p)+'</b> <small>ab '+m.min_pct+' %</small></li>'}).join('');
    box.innerHTML='<div class="qhd"><b>Qualität '+v.score+' %</b>'+(pr.length?' · Übermittlung ins Infocenter':'')+'</div>'+
      (pr.length?'<ul class="qlist">'+rows+'</ul>':'<p class="hint">Dieser Destination ist noch kein Infocenter-Projekt zugeordnet.</p>')+
      (miss.length?'<p class="hint">Noch offen: '+esc(miss.join(', '))+'</p>':'<p class="hint">Alle empfohlenen Angaben sind erfasst.</p>')+
      '<p class="hint">Publizieren im Hub geht immer. Ins Infocenter-Projekt übermittelt wird erst ab dessen Mindestwert.</p>';
  }

  const baseUpd=updQual;
  updQual=function(){
    baseUpd();
    const D=S.draft;if(!D)return;
    const v=validate(D),miss=v.rec.filter(r=>!r[1]&&r[2]>0).map(r=>r[0]),q=$('#dQual');
    if(q)q.title=miss.length?'Noch offen: '+miss.join(', '):'Alle empfohlenen Angaben erfasst';
    projBox();
  };

  /* Einstellung der Mindestwerte */
  function allowed(){return !H.partner&&!!(typeof DB!=='undefined'&&DB.sess&&H.me&&(H.me.role==='admin'||H.me.role==='approver'))}
  if(typeof renderChrome==='function'&&!H.partner){
    const origChrome=renderChrome;
    renderChrome=function(){
      origChrome();
      if(!allowed())return;
      const nav=$('#nav');if(!nav||nav.querySelector('[data-act="qmin"]'))return;
      const b=document.createElement('button');b.type='button';b.dataset.act='qmin';
      b.innerHTML=svg('set')+'Mindestqualität';
      nav.appendChild(b);
    };
  }

  if(typeof ACT!=='undefined'){
    ACT.qmin=async function(){
      if(!allowed()){toast('Für diese Einstellung fehlt die Berechtigung.');return}
      await loadQ(true);
      let rows=Object.values(Q.min).sort((a,b)=>a.project.localeCompare(b.project));
      if(H.me.role!=='admin')rows=rows.filter(r=>r.org_id===H.me.org_id);
      if(!rows.length){toast('Keine Projekte gefunden.');return}
      const byOrg={};rows.forEach(r=>{(byOrg[r.org_id]=byOrg[r.org_id]||[]).push(r)});
      const body='<p class="hint">Ein Eintrag wird erst in ein Infocenter-Projekt übermittelt, wenn seine Qualität mindestens den hier eingestellten Wert erreicht. Im Hub publizieren lässt er sich immer.</p>'+
        Object.keys(byOrg).map(o=>'<fieldset class="sec"><legend>'+esc((H.orgs&&H.orgs[o])||'Destination')+'</legend>'+
          byOrg[o].map(r=>'<div class="qmin"><label class="f h"><span>'+esc(r.project)+' (in %)</span><input type="number" min="0" max="100" step="5" inputmode="numeric" id="qm-'+esc(r.project)+'" value="'+r.min_pct+'"></label>'+
            '<button type="button" class="btn pri sm" data-act="qminsave" data-p="'+esc(r.project)+'">Speichern</button></div>').join('')+'</fieldset>').join('')+
        '<p class="hint" id="qmMsg" aria-live="polite"></p>';
      dialog('Mindestqualität je Infocenter-Projekt',body);
    };
    ACT.qminsave=async function(b){
      const p=b.dataset.p,inp=document.getElementById('qm-'+p),msg=$('#qmMsg'),v=inp?Number(inp.value):NaN;
      if(!(v>=0&&v<=100)||inp.value===''){if(msg)msg.textContent='Bitte einen Wert zwischen 0 und 100 eingeben.';if(inp)inp.focus();return}
      b.disabled=true;
      try{
        await DB.req('rpc/set_project_min',{method:'POST',body:JSON.stringify({p_project:p,p_min:Math.round(v)})});
        if(Q.min[p])Q.min[p].min_pct=Math.round(v);
        if(msg)msg.textContent='Gespeichert: '+p+' ab '+Math.round(v)+' %.';
        toast('Mindestwert gespeichert.');
        if(S.draft)updQual();
        if(typeof renderList==='function')renderList();
      }catch(e){if(msg)msg.textContent='Speichern fehlgeschlagen: '+e.message}
      b.disabled=false;
    };
  }

  loadQ();
  if(typeof renderAll==='function'&&(H.me||H.partner))renderAll();
  if(S.draft)updQual();
})();
