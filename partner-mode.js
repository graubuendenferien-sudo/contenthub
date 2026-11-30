/* Pruefweg fuer Partner-Einreichungen je Destination.
   Admin stellt alle Destinationen ein, Freigabe-Personen nur die eigene.
   Die Rechte prueft die Datenbank (set_partner_mode). Wird nach hub-ext.js geladen. */
(function(){
  'use strict';
  if(typeof HUB==='undefined'||typeof ACT==='undefined'||typeof DB==='undefined'||HUB.partner)return;

  const MODES=[
    ['direct','Direkt publizieren','Einreichungen sind sofort online, ohne Prüfung.'],
    ['person','Freigabe durch eine Person','Eine Freigabe-Person der Destination prüft jede Einreichung.'],
    ['ai','Freigabe durch die KI','Die KI prüft. Findet sie Probleme, bleibt der Eintrag in Prüfung. Solange die KI-Prüfung noch nicht gebaut ist, gibt der Admin frei.']
  ];
  function allowed(){return !!(DB.sess&&HUB.me&&(HUB.me.role==='admin'||HUB.me.role==='approver'))}

  /* Schaltflaeche im Menue */
  const origChrome=renderChrome;
  renderChrome=function(){
    origChrome();
    if(!allowed())return;
    const nav=$('#nav');if(!nav||nav.querySelector('[data-act="pmode"]'))return;
    const b=document.createElement('button');b.type='button';b.dataset.act='pmode';
    b.innerHTML=svg('set')+'Partner-Prüfung';
    nav.appendChild(b);
  };

  ACT.pmode=async function(){
    if(!allowed()){toast('Für diese Einstellung fehlt die Berechtigung.');return}
    let rows;
    try{rows=await DB.req('organisations?select=id,name,partner_mode&order=name')}
    catch(e){toast('Einstellungen konnten nicht geladen werden: '+e.message);return}
    rows=rows||[];
    if(HUB.me.role!=='admin')rows=rows.filter(r=>r.id===HUB.me.org_id);
    if(!rows.length){toast('Keine Destination gefunden.');return}
    const body='<p class="hint">Hier legen Sie fest, wie Einträge geprüft werden, die externe Partner über das Formular einreichen. Einträge Ihrer Editoren sind davon nicht betroffen: Editoren publizieren immer selbst.</p>'+
      rows.map(r=>'<fieldset class="sec"><legend>'+esc(r.name)+'</legend>'+
        MODES.map(m=>'<label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;cursor:pointer"><input type="radio" name="pm-'+esc(r.id)+'" value="'+m[0]+'"'+(r.partner_mode===m[0]?' checked':'')+' style="margin-top:4px"><span><b>'+esc(m[1])+'</b><br><small>'+esc(m[2])+'</small></span></label>').join('')+
        '<div class="tools"><button type="button" class="btn pri sm" data-act="pmodesave" data-org="'+esc(r.id)+'">Speichern</button></div></fieldset>').join('')+
      '<p class="hint" id="pmMsg" aria-live="polite"></p>';
    dialog('Prüfung von Partner-Einreichungen',body);
  };

  ACT.pmodesave=async function(b){
    const org=b.dataset.org,sel=document.querySelector('input[name="pm-'+org+'"]:checked'),msg=$('#pmMsg');
    if(!sel){if(msg)msg.textContent='Bitte einen Prüfweg wählen.';return}
    b.disabled=true;
    try{
      await DB.req('rpc/set_partner_mode',{method:'POST',body:JSON.stringify({p_org:org,p_mode:sel.value})});
      const t=(MODES.find(m=>m[0]===sel.value)||[])[1]||sel.value;
      if(msg)msg.textContent='Gespeichert: '+(HUB.orgs[org]||'Destination')+' – '+t+'.';
      toast('Prüfweg gespeichert.');
    }catch(e){if(msg)msg.textContent='Speichern fehlgeschlagen: '+e.message}
    b.disabled=false;
  };

  if(typeof renderAll==='function'&&HUB.me)renderAll();
})();
