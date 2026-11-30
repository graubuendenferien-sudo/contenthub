/* Infocenter-Tags und Motivatoren im Formular (Workflow 8, 30.11.2026).
   - ODTA-Merkmale werden wie bisher erfasst. Der zugeordnete Infocenter-Tag kommt automatisch dazu (Tabelle tag_map).
   - Zusaetzlich eine Auswahl fuer Infocenter-Gruppen ohne ODTA-Entsprechung (Tabelle ds_tags, woechentlich aktualisiert).
   - Motivatoren (profile-<motivator>-1/3/5): nur Editoren sehen und aendern sie. Spaeter schlaegt die KI sie vor.
   Gespeichert im Eintrag als dsTags (Liste) und motiv ({sport:3,...}). Wird nach hub-ext.js geladen. */
(function(){
  'use strict';
  if(typeof renderEditor!=='function'||typeof ACT==='undefined'||typeof DB==='undefined')return;
  const H=window.HUB||{};
  const ALL=['event','poi','food','tour','offer','webcam'],NW=['event','poi','food','tour','offer'];
  /* Gruppe, Beschriftung, Typen, nur Editoren */
  const GROUPS=[
    ['general','Allgemein',['poi','food','tour']],
    ['located-at','Lage',['event','poi','food','webcam']],
    ['atmosphere','Stimmung',NW],
    ['audience-group','Zielgruppen (Ergänzung)',NW],
    ['audience-info','Hinweise zum Publikum',NW],
    ['accessibility','Barrierefreiheit',NW],
    ['parking','Parkieren',['event','poi','food','tour']],
    ['transport','Verkehrsmittel (Ergänzung)',['poi','tour']],
    ['trail','Wegart',['tour']],
    ['incentive','Spielerisch',['poi','tour']],
    ['life','Erlebnisse (Ergänzung)',NW],
    ['culinary','Kulinarik (Ergänzung)',['food']],
    ['swissness','Swissness (Ergänzung)',NW],
    ['reduction','Ermässigungen (Ergänzung)',['event','poi','offer']],
    ['price-range-event-package','Preisrahmen Paket',['offer']],
    ['price-range-event-package-overnight','Preisrahmen Paket mit Übernachtung',['offer']],
    ['music','Musik (Ergänzung)',['event']],
    ['dance','Tanz',['event']],
    ['genre','Genre (Film, Bühne)',['event']],
    ['literature','Literatur',['event']],
    ['market','Märkte',['event']],
    ['regional-customs','Bräuche',['event']],
    ['profile','Für wen und wann',NW],
    ['campaign','Kampagnen',ALL,true],
    ['proposed','Vorgeschlagen',ALL,true]
  ];
  const SKIP=new Set(['profile-tourist-recommendation-level-1']);
  const MOTIV=[['sport','Sport'],['fun','Spass'],['culture','Kultur'],['enjoyment','Genuss'],['relaxation','Erholung']];
  const LEVEL=[['','passt nicht'],[1,'niedrig'],[3,'mittel'],[5,'hoch']];
  const T={tags:null,byGroup:{},name:{},map:{},mapped:new Set(),loading:null,err:null};
  H.tags=T;

  function editor(){return !H.partner&&!!H.me}
  async function load(){
    if(T.tags||T.loading)return T.loading;
    T.loading=(async()=>{
      try{
        const [tags,map]=await Promise.all([
          DB.req('ds_tags?select=identifier,additional_type,name_de&removed=is.false&order=name_de&limit=2000'),
          DB.req('tag_map?select=odta_id,ds_tag&limit=2000')]);
        T.byGroup={};T.name={};
        (tags||[]).forEach(t=>{T.name[t.identifier]=t.name_de||t.identifier;(T.byGroup[t.additional_type]=T.byGroup[t.additional_type]||[]).push(t)});
        T.map={};T.mapped=new Set();
        (map||[]).forEach(m=>{if(!m.ds_tag||m.ds_tag.includes('<'))return;(T.map[m.odta_id]=T.map[m.odta_id]||[]).push(m.ds_tag);T.mapped.add(m.ds_tag)});
        T.tags=tags||[];T.err=null;
      }catch(e){T.err=e.message||String(e);console.warn('Infocenter-Tags konnten nicht geladen werden',e)}
      T.loading=null;
    })();
    return T.loading;
  }

  /* ODTA-Schluessel access/BudgetLevel + Wert PriceLow -> accessBudgetLevelPriceLow */
  function odtaId(k,v){const [c,g]=k.split('/');return c+(g||'')+v}
  function autoTags(it){
    const out=new Set(),a=it.attrs||{};
    Object.keys(a).forEach(k=>{const v=a[k];(Array.isArray(v)?v:(v==null||v===''?[]:[v])).forEach(x=>{(T.map[odtaId(k,x)]||[]).forEach(t=>out.add(t))})});
    return [...out];
  }
  function motivTags(it){const m=it.motiv||{};return MOTIV.filter(x=>[1,3,5].includes(Number(m[x[0]]))).map(x=>'profile-'+x[0]+'-'+Number(m[x[0]]))}
  /* Alle Infocenter-Tags eines Eintrags (fuer Workflow 9) */
  H.dsTagsOf=function(it){return [...new Set([...autoTags(it),...(it.dsTags||[]),...motivTags(it)])]};

  function groupsFor(D){return GROUPS.filter(g=>g[2].includes(D.type)&&(!g[3]||editor()))}
  function chipsOf(D,g){
    const sel=D.dsTags||[];
    return (T.byGroup[g]||[]).filter(t=>!T.mapped.has(t.identifier)&&!SKIP.has(t.identifier))
      .map(t=>'<button type="button" class="chip" data-act="dstag" data-v="'+esc(t.identifier)+'" aria-pressed="'+sel.includes(t.identifier)+'">'+esc(t.name_de||t.identifier)+'</button>').join('');
  }
  function autoHtml(D){
    const a=autoTags(D);
    return a.length?'<div class="chips">'+a.map(t=>'<span class="tag">'+esc(T.name[t]||t)+'</span>').join('')+'</div>'
      :'<p class="hint">Noch keine. Sobald Sie oben Merkmale (ODTA) wählen, erscheinen hier die passenden Infocenter-Tags.</p>';
  }
  function secHtml(D){
    if(T.err)return F.sec('Infocenter-Tags','<div class="note err">Die Tag-Liste konnte nicht geladen werden: '+esc(T.err)+'</div>');
    if(!T.tags)return F.sec('Infocenter-Tags','<p class="hint">Tags werden geladen …</p>');
    const sel=D.dsTags||[];
    const groups=groupsFor(D).map(g=>{const c=chipsOf(D,g[0]);if(!c)return'';
      const n=(T.byGroup[g[0]]||[]).filter(t=>sel.includes(t.identifier)).length;
      return'<details class="dsg"'+(n?' open':'')+'><summary>'+esc(g[1])+(n?' <span class="tag pub">'+n+' gewählt</span>':'')+(g[3]?' <small>nur Editoren</small>':'')+'</summary><div class="chips">'+c+'</div></details>'}).join('');
    return F.sec('Infocenter-Tags','<div class="lbl">Automatisch aus den Merkmalen</div><div id="dsAuto">'+autoHtml(D)+'</div>'+
      (groups?'<div class="lbl" style="margin-top:6px">Weitere Tags</div>'+groups:''),
      'Diese Tags erhält das Infocenter zusätzlich zu den Merkmalen. Wählen Sie nur, was wirklich zutrifft.');
  }
  function motivHtml(D){
    if(!editor())return'';
    D.motiv=D.motiv||{};
    return F.sec('Motivatoren',F.g(MOTIV.map(m=>F.sel('motiv.'+m[0],m[1],LEVEL,{w:'t',num:1})).join('')),
      'Wie stark spricht der Eintrag Gäste mit diesem Motiv an? «passt nicht» setzt keinen Tag. Später schlägt die KI die Werte vor. Partner sehen diesen Bereich nicht.');
  }

  function inject(){
    const D=S.draft,ed=$('#ed');if(!D||!ed)return;
    ['#dsSec','#mvSec'].forEach(s=>{const x=$(s);if(x)x.remove()});
    const secs=ed.querySelectorAll(':scope > fieldset.sec'),pub=H.partner?null:secs[secs.length-1];
    const wrap=document.createElement('div');
    wrap.innerHTML='<div id="dsSec">'+secHtml(D)+'</div>'+(editor()?'<div id="mvSec">'+motivHtml(D)+'</div>':'');
    const nodes=[...wrap.children];
    if(pub)nodes.forEach(n=>ed.insertBefore(n,pub));else nodes.forEach(n=>ed.appendChild(n));
    if(!H.partner&&H.canEdit&&!H.canEdit(D))nodes.forEach(n=>n.querySelectorAll('button,select,input').forEach(el=>{el.disabled=true}));
  }

  const baseRender=renderEditor;
  renderEditor=function(keep){
    const ed=$('#ed'),st=keep&&ed?ed.scrollTop:null;
    baseRender.apply(this,arguments);
    inject();
    if(st!=null&&ed)ed.scrollTop=st;
    if(!T.tags&&!T.err)load().then(()=>{if(S.draft){const e=$('#ed'),s=e?e.scrollTop:0;inject();if(e)e.scrollTop=s}});
  };

  const baseUpd=updQual;
  updQual=function(){
    baseUpd.apply(this,arguments);
    const D=S.draft,box=$('#dsAuto');
    if(D&&box&&T.tags)box.innerHTML=autoHtml(D);
  };

  ACT.dstag=function(b){
    const D=S.draft;if(!D)return;
    const a=D.dsTags||(D.dsTags=[]),v=b.dataset.v,i=a.indexOf(v);
    i>=0?a.splice(i,1):a.push(v);
    b.setAttribute('aria-pressed',String(i<0));
    const det=b.closest('details'),sum=det&&det.querySelector('summary .tag');
    S.dirty=true;
    if(det){const n=[...det.querySelectorAll('.chip')].filter(c=>c.getAttribute('aria-pressed')==='true').length;
      if(sum){if(n)sum.textContent=n+' gewählt';else sum.remove()}
      else if(n){det.querySelector('summary').insertAdjacentHTML('beforeend',' <span class="tag pub">'+n+' gewählt</span>')}}
    updQual();
  };

  load();
  if(S.draft)renderEditor(true);
})();
