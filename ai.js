/* KI-Assistent im Formular (Workflow 8, 1.12.2026).
   - Oben im Formular: «Webseite einlesen». Die KI schlaegt Name, Texte, Kontakt, Adresse, Oeffnungszeiten und Merkmale vor.
   - Bei den Feldern: «Kurztext vorschlagen», «Tags vorschlagen», «Motivatoren vorschlagen» (nur Editoren).
   - Texte in der Sprache, die oben im Formular gewaehlt ist. Alles nur als Vorschlag mit Haekchen und «Übernehmen».
   - Aufruf ueber rpc/ai_assist_start und rpc/ai_assist_poll (Supabase, Infomaniak). Grenzen prueft die Datenbank.
   Wird als letzte Datei geladen. app.js bleibt unveraendert. */
(function(){
  'use strict';
  if(typeof renderEditor!=='function'||typeof ACT==='undefined'||typeof DB==='undefined')return;
  const H=window.HUB||{};
  const LN={de:'Deutsch',it:'Italienisch',en:'Englisch',fr:'Französisch'};
  const MOT=[['sport','Sport'],['fun','Spass'],['culture','Kultur'],['enjoyment','Genuss'],['relaxation','Erholung']];
  const LVL={1:'niedrig',3:'mittel',5:'hoch'};
  /* Merkmale (ODTA), die beim Einlesen vorgeschlagen werden */
  const ATTRS={food:['culinary/CuisineType','culinary/MealType','culinary/DietaryOptions','access/BudgetLevel'],poi:['logistics/Season'],tour:['logistics/Season']};
  const HOURS=new Set(['poi','food']);
  const A={id:null,busy:{},err:{},prop:{}};

  const editor=()=>!H.partner&&!!H.me;
  const canUse=D=>H.partner||!H.canEdit||H.canEdit(D);
  function reset(D){if(A.id!==D.id){A.id=D.id;A.busy={};A.err={};A.prop={}}}
  const rpc=(f,b)=>DB.req('rpc/'+f,{method:'POST',body:JSON.stringify(b)});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const txt=v=>typeof v==='string'?v.trim():(v==null?'':String(v).trim());
  const cur=k=>{const v=get(S.draft,k);return Array.isArray(v)?v.join(', '):txt(v)};
  function host(u){try{return new URL(u).hostname}catch(e){return u}}

  /* Eintrag ohne grosse Felder (Route, Bilddaten) fuer die KI */
  function slim(D){const c=JSON.parse(JSON.stringify(D));['track','computed','geo','demo'].forEach(k=>delete c[k]);if(c.image)c.image={alt:c.image.alt||''};return c}
  function attrLists(type){const o={};(ATTRS[type]||[]).forEach(g=>{const d=ODTA[g];if(d)o[g]=d[2].map(x=>x[0])});return o}

  async function run(kind,input){
    const D=S.draft;if(!D||A.busy[kind])return;
    const lang=S.lang||'de';
    A.busy[kind]=kind==='url'?'Webseite wird gelesen …':'Die KI denkt nach …';A.err[kind]=null;A.prop[kind]=null;paint(kind);
    try{
      const st=await rpc('ai_assist_start',{p_kind:kind,p_item:D.id,p_lang:lang,p_input:input});
      const t0=Date.now();let r=null;
      while(Date.now()-t0<150000){
        await wait(1500);
        r=await rpc('ai_assist_poll',{p_id:st.id});
        if(r.status==='ki'&&A.busy[kind]){A.busy[kind]='Die KI erstellt Vorschläge …';paint(kind)}
        if(r.status==='fertig'||r.status==='fehler')break;
      }
      if(S.draft!==D)return;
      if(!r||r.status!=='fertig')throw new Error(r&&r.error||'Die KI hat nicht rechtzeitig geantwortet.');
      A.prop[kind]=build(kind,r.result||{},lang,input);
      if(!A.prop[kind].rows.length&&kind!=='short')A.err[kind]=kind==='url'?'Auf der Webseite wurden keine passenden Angaben gefunden.':'Die KI hat keine passenden Vorschläge gefunden.';
    }catch(e){A.err[kind]=e.message||String(e)}
    A.busy[kind]=null;if(S.draft===D)paint(kind);
  }

  /* Vorschlaege in Zeilen umwandeln: [Feld, Bezeichnung, neuer Wert, Anzeige] */
  function build(kind,j,lang,input){
    const D=S.draft,rows=[],L=lang.toUpperCase();
    const add=(k,l,v,show)=>{if(v==null||v===''||(Array.isArray(v)&&!v.length))return;rows.push({k,l,v,show:show||String(v),old:cur(k)})};
    if(kind==='url'){
      add('name.'+lang,'Name ('+L+')',txt(j.name));
      add('short.'+lang,'Kurztext ('+L+')',txt(j.kurztext).slice(0,300));
      add('description.'+lang,'Beschreibung ('+L+')',txt(j.beschreibung));
      if(!txt(get(D,'contact.url'))&&input.url)add('contact.url','Website',input.url);
      add('contact.phone','Telefon',txt(j.telefon));
      const em=txt(j.email);if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))add('contact.email','E-Mail',em);
      add('address.street','Strasse, Nr.',txt(j.strasse));
      const z=txt(j.plz);if(/^\d{4}$/.test(z))add('address.zip','PLZ',z);
      add('address.city','Ort',txt(j.ort));
      if(HOURS.has(D.type))add('hoursNote.'+lang,'Hinweis zu Öffnungszeiten ('+L+')',txt(j.oeffnungszeiten));
      const m=j.merkmale&&typeof j.merkmale==='object'?j.merkmale:{};
      (ATTRS[D.type]||[]).forEach(g=>{const d=ODTA[g];if(!d)return;const ok=new Map(d[2].map(x=>[x[0],x[1]]));
        const vs=(Array.isArray(m[g])?m[g]:(m[g]?[m[g]]:[])).map(String).filter(x=>ok.has(x));if(!vs.length)return;
        const v=d[1]==='N'?vs[0]:[...new Set(vs)];add('attrs.'+g,attrLabel(g),v,(Array.isArray(v)?v:[v]).map(x=>ok.get(x)).join(', '))});
    }else if(kind==='short'){
      add('short.'+lang,'Kurztext ('+L+')',txt(j.kurztext).slice(0,300));
    }else if(kind==='tags'){
      const T=H.tags||{},have=new Set(D.dsTags||[]),allowed=new Set(input.tags);
      (j.tags||[]).filter(t=>allowed.has(t)&&!have.has(t)).forEach(t=>rows.push({k:'tag',v:t,l:'Tag',show:(T.name&&T.name[t])||t,old:''}));
    }else if(kind==='motiv'){
      const m=j.motivatoren||{},o=D.motiv||{};
      MOT.forEach(([k,l])=>{const v=[1,3,5].includes(Number(m[k]))?Number(m[k]):null;const old=o[k]?LVL[o[k]]||String(o[k]):'passt nicht';
        const show=v?LVL[v]:'passt nicht';if((o[k]||null)===v)return;rows.push({k:'motiv.'+k,v,l:l,show,old})});
    }
    return {rows,lang,why:txt(j.begruendung),src:input.url?host(input.url):''};
  }
  function attrLabel(g){return({'culinary/CuisineType':'Küche','culinary/MealType':'Mahlzeiten','culinary/DietaryOptions':'Ernährungsformen','access/BudgetLevel':'Preisniveau','logistics/Season':'Saison'})[g]||g}

  /* Ausgabe je Funktion */
  function outHtml(kind){
    if(A.busy[kind])return '<div class="aiBusy" role="status"><span class="aiSpin" aria-hidden="true"></span>'+esc(A.busy[kind])+'</div>';
    if(A.err[kind])return '<div class="note err">'+esc(A.err[kind])+'</div>';
    const p=A.prop[kind];if(!p)return '';
    if(!p.rows.length)return '<div class="note">Die KI hat keinen neuen Vorschlag. Die vorhandenen Angaben passen bereits.</div>';
    const multi=kind!=='short';
    const head=kind==='url'?'Vorschläge von '+esc(p.src)+(p.rows.some(r=>/\.(de|it|en|fr)$/.test(r.k))?' · Texte auf '+LN[p.lang]:''):
      kind==='short'?'Vorschlag auf '+LN[p.lang]:kind==='tags'?'Vorgeschlagene Tags':'Vorgeschlagene Motivatoren';
    const rows=p.rows.map((r,i)=>{
      const long=r.show.length>90,old=r.old&&r.old!==r.show?'<small class="aiOld">bisher: '+esc(r.old.length>120?r.old.slice(0,120)+' …':r.old)+'</small>':'';
      const val=long?'<span class="aiVal aiLong">'+esc(r.show)+'</span>':'<span class="aiVal">'+esc(r.show)+'</span>';
      const box=multi?'<input type="checkbox" data-aisel="'+kind+'" data-i="'+i+'"'+(kind==='url'&&r.old?'':' checked')+'>':'';
      return '<label class="aiRow">'+box+'<span><b>'+esc(r.l)+'</b> '+val+old+'</span></label>'}).join('');
    return '<div class="aiProp"><div class="aiHd">'+head+'</div>'+rows+(p.why?'<p class="hint">'+esc(p.why)+'</p>':'')+
      '<p class="hint">Bitte prüfen. Die KI kann sich irren.'+(kind==='url'?' Felder mit bisherigem Inhalt sind nicht angehakt.':'')+'</p>'+
      '<div class="tools"><button type="button" class="btn sm pri" data-act="aiapply" data-kind="'+kind+'">Übernehmen</button><button type="button" class="btn sm" data-act="aidrop" data-kind="'+kind+'">Verwerfen</button></div></div>';
  }
  function paint(kind){const o=$('#aiOut-'+kind);if(o)o.innerHTML=outHtml(kind);const b=$('[data-act="ai'+kind+'"]');if(b)b.disabled=!!A.busy[kind]}

  function btn(kind,label){return '<button type="button" class="btn sm aiBtn" data-act="ai'+kind+'"'+(A.busy[kind]?' disabled':'')+'>'+label+'</button>'}
  function tools(kind,label){const d=document.createElement('div');d.className='aiTools';d.id='aiT-'+kind;d.innerHTML=btn(kind,label)+'<div id="aiOut-'+kind+'" aria-live="polite">'+outHtml(kind)+'</div>';return d}

  function decorate(){
    const D=S.draft,ed=$('#ed');if(!D||!ed)return;reset(D);
    ['#aiSec','#aiT-short','#aiT-tags','#aiT-motiv'].forEach(s=>{const x=$(s);if(x)x.remove()});
    if(!canUse(D))return;
    /* oben: Webseite einlesen */
    const sec=document.createElement('fieldset');sec.className='sec aiSec';sec.id='aiSec';
    sec.innerHTML='<legend>KI-Assistent</legend><p class="hint">Geben Sie die Webseite des Angebots an. Die KI schlägt Angaben auf <b>'+LN[S.lang]+'</b> vor (Sprache oben wählen). Sie entscheiden, was übernommen wird.</p>'+
      '<div class="aiUrl"><input id="aiUrl" type="url" inputmode="url" placeholder="https://www.beispiel.ch" aria-label="Webadresse zum Einlesen" value="'+esc(A.url||get(D,'contact.url')||'')+'">'+btn('url','Webseite einlesen')+'</div>'+
      '<div id="aiOut-url" aria-live="polite">'+outHtml('url')+'</div>';
    const first=ed.querySelector(':scope > fieldset.sec');if(first)ed.insertBefore(sec,first);else ed.appendChild(sec);
    /* Kurztext */
    const sh=ed.querySelector('[data-k="short.'+S.lang+'"]');if(sh&&sh.closest('label'))sh.closest('label').after(tools('short','Kurztext vorschlagen'));
    decorateTags();
  }
  function decorateTags(){
    const D=S.draft;if(!D||!canUse(D))return;
    ['#aiT-tags','#aiT-motiv'].forEach(s=>{const x=$(s);if(x)x.remove()});
    const ds=$('#dsSec fieldset');if(ds&&ds.querySelector('[data-act="dstag"]'))ds.appendChild(tools('tags','Tags vorschlagen'));
    const mv=$('#mvSec fieldset');if(mv&&editor())mv.appendChild(tools('motiv','Motivatoren vorschlagen'));
  }

  const hasText=D=>!!(txt(get(D,'description.'+S.lang))||txt(get(D,'description.de'))||txt(get(D,'name.'+S.lang))||txt(get(D,'name.de')));
  ACT.aiurl=function(){
    const D=S.draft,i=$('#aiUrl');if(!D||!i)return;let u=i.value.trim();if(u&&!/^https?:\/\//i.test(u))u='https://'+u;
    if(!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(u)){A.err.url='Bitte eine vollständige Webadresse angeben, z. B. https://www.beispiel.ch';A.prop.url=null;paint('url');i.focus();return}
    A.url=u;run('url',{type:D.type,url:u,attrs:attrLists(D.type)});
  };
  ACT.aishort=function(){const D=S.draft;if(!D)return;
    if(!txt(get(D,'description.'+S.lang))&&!txt(get(D,'description.de'))){A.err.short='Bitte zuerst eine Beschreibung erfassen. Daraus entsteht der Kurztext.';A.prop.short=null;paint('short');return}
    run('short',{type:D.type,item:slim(D)})};
  ACT.aitags=function(){const D=S.draft;if(!D)return;
    if(!hasText(D)){A.err.tags='Bitte zuerst Name und Beschreibung erfassen.';paint('tags');return}
    const tags=[...new Set($$('#dsSec [data-act="dstag"]').map(b=>b.dataset.v))];
    run('tags',{type:D.type,item:slim(D),tags})};
  ACT.aimotiv=function(){const D=S.draft;if(!D||!editor())return;
    if(!hasText(D)){A.err.motiv='Bitte zuerst Name und Beschreibung erfassen.';paint('motiv');return}
    run('motiv',{type:D.type,item:slim(D)})};
  ACT.aidrop=function(b){const k=b.dataset.kind;A.prop[k]=null;A.err[k]=null;paint(k)};
  ACT.aiapply=function(b){
    const D=S.draft,k=b.dataset.kind,p=A.prop[k];if(!D||!p)return;
    const sel=k==='short'?p.rows:p.rows.filter((r,i)=>{const c=$('[data-aisel="'+k+'"][data-i="'+i+'"]');return c&&c.checked});
    if(!sel.length){toast('Bitte mindestens einen Vorschlag anhaken.');return}
    sel.forEach(r=>{
      if(r.k==='tag'){const a=D.dsTags||(D.dsTags=[]);if(!a.includes(r.v))a.push(r.v)}
      else if(r.k.startsWith('motiv.')){D.motiv=D.motiv||{};const m=r.k.slice(6);if(r.v)D.motiv[m]=r.v;else delete D.motiv[m]}
      else set(D,r.k,Array.isArray(r.v)?r.v.slice():r.v);
    });
    A.prop[k]=null;S.dirty=true;renderEditor(true);updQual();
    toast(sel.length===1?'1 Vorschlag übernommen. Bitte prüfen und speichern.':sel.length+' Vorschläge übernommen. Bitte prüfen und speichern.');
  };

  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='aiUrl'){e.preventDefault();ACT.aiurl()}});
  document.addEventListener('input',e=>{if(e.target&&e.target.id==='aiUrl')A.url=e.target.value});

  const baseRender=renderEditor;
  renderEditor=function(keep){
    const ed=$('#ed'),st=keep&&ed?ed.scrollTop:null;
    baseRender.apply(this,arguments);
    decorate();
    if(st!=null&&ed)ed.scrollTop=st;
    const T=H.tags;if(T&&T.loading)T.loading.then(()=>setTimeout(decorateTags,0));
  };
  if(S.draft)renderEditor(true);
})();
