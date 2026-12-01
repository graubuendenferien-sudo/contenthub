/* Workflow 9: Uebermittlung ans Infocenter (festgelegt am 1.12.2026).
   - Baut beim Speichern data.dsReq (Format der Infocenter Update API) und data.quality (Qualitaet in %).
   - Die Datenbank entscheidet und sendet (private.ds_push_plan, private.ds_push_run).
   - Im Hub-Formular: Status der Uebermittlung je Projekt (ds_push_status).
   - Auf der Partnerseite werden dsReq und quality mit dem Eintrag eingereicht.
   Wird nach tags.js geladen. app.js bleibt unveraendert. */
(function(){
  'use strict';
  if(typeof toDS!=='function'||typeof validate!=='function')return;
  const H=window.HUB||(window.HUB={});
  const LS=['de','it','en','fr'];
  const txt=v=>{if(v==null)return undefined;if(typeof v!=='object'){const s=String(v).trim();return s?{de:s}:undefined}
    const o={};LS.forEach(l=>{if(v[l]!=null&&String(v[l]).trim())o[l]=String(v[l]).trim()});return Object.keys(o).length?o:undefined};
  const int=v=>v==null||v===''||isNaN(+v)?undefined:Math.round(+v);
  const num=v=>v==null||v===''||isNaN(+v)?undefined:+v;
  function clean(v){
    if(Array.isArray(v)){const a=v.map(clean).filter(x=>x!==undefined);return a.length?a:undefined}
    if(v&&typeof v==='object'){const o={};for(const k in v){const x=clean(v[k]);if(x!==undefined)o[k]=x}return Object.keys(o).length?o:undefined}
    return v==null||v===''?undefined:v}
  const isoDay=(d,end)=>d?(String(d).length===10?d+(end?'T23:59:59Z':'T00:00:00Z'):String(d)):undefined;
  const r6=x=>Math.round(x*1e6)/1e6;

  /* Linie nach schema.org GeoShape: Punkte "lat lon", durch Leerzeichen getrennt (Format bei discover.swiss noch zu klaeren) */
  function line(track){if(!Array.isArray(track)||track.length<2)return undefined;
    return track.filter(p=>p&&p.x!=null&&p.y!=null).map(p=>r6(+p.y)+' '+r6(+p.x)).join(' ')}

  function hours(it){const out=[];(typeof hoursSpec==='function'?hoursSpec(it):[]).forEach(h=>(h.dayOfWeek||[]).forEach(d=>out.push({dayOfWeek:d,opens:h.opens,closes:h.closes})));return out}

  function build(it){
    const d=toDS(it)||{},T=it.type,a=it.address||{},c=it.contact||{},im=it.image||{},o={};
    o.name=txt(it.name);o.disambiguatingDescription=txt(it.short);o.description=txt(it.description);
    o.additionalType=d.additionalType||undefined;
    if(d.geo)o.geo={latitude:num(d.geo.latitude),longitude:num(d.geo.longitude),elevation:int(d.geo.elevation)};
    o.address={streetAddress:a.street,postalCode:a.zip,addressLocality:a.city,addressRegion:'GR',addressCountry:'CH',email:c.email,telephone:c.phone};
    o.url=c.url;
    if(T!=='webcam'&&im.url)o.image={contentUrl:im.url,caption:txt(im.alt)};
    if(T!=='offer'&&im.credit)o.copyright=txt(im.credit);
    o.tag=H.dsTagsOf?H.dsTagsOf(it):undefined;
    o.additionalProperty=(d.additionalProperty||[]).map(p=>({propertyId:p.propertyId,value:String(p.value),valueType:'Boolean',name:txt(p.name)}));
    if(T==='tour'){
      const cp=it.computed||{},tm=it.timeOverride!=null?it.timeOverride:cp.time,rt=it.rating||{},tx=it.texts||{};
      Object.assign(o,{length:int(cp.length),time:int(tm),duration:tm!=null&&typeof isoDur==='function'?isoDur(tm):undefined,
        elevation:{ascent:int(cp.ascent),descent:int(cp.descent),minAltitude:int(cp.minAltitude),maxAltitude:int(cp.maxAltitude)},
        rating:{condition:int(rt.condition),technique:int(rt.technique),landscape:int(rt.landscape),qualityOfExperience:int(rt.experience)},
        season:d.season,winterActivity:d.winterActivity,
        startingPointDescription:txt(tx.startingPoint),destination:txt(tx.destination),directions:txt(tx.directions),safetyGuidelines:txt(tx.safety),
        equipment:txt(tx.equipment),publicTransport:txt(tx.publicTransport),parking:txt(tx.parking),tip:txt(tx.tip),
        geoShape:line(it.track)?{line:line(it.track)}:undefined});
      const tr=it.track||[],z=tr.length>1?tr[tr.length-1]:null;
      if(z&&z.x!=null&&z.y!=null)o.geoDestination={latitude:r6(+z.y),longitude:r6(+z.x),elevation:int(z.z)};
    }
    if(T==='food'||T==='poi'){o.openingHoursSpecification=hours(it);o.openingHours=txt(it.hoursNote)}
    if(T==='offer'){const f=it.offer||{};
      const pr=f.free?'Kostenlos':(f.price!=null&&f.price!==''?(f.currency||'CHF')+' '+f.price+(f.unit?' '+f.unit:''):'');
      Object.assign(o,{priceInformation:txt(pr),validFrom:isoDay(f.validFrom,false),validThrough:isoDay(f.validThrough,true),
        offeredBy:f.provider?{name:f.provider}:undefined,url:f.bookingUrl||o.url})}
    if(T==='webcam'){const w=it.cam||{};
      o.image=w.contentUrl?{contentUrl:w.contentUrl,caption:txt(it.name)}:undefined;o.embedUrl=w.embedUrl||undefined}
    if(T==='event'){o.startDate=d.startDate;o.endDate=d.endDate;o.eventSchedule=d.eventSchedule;o.location=d.location;o.organizer=d.organizer;o.offers=d.offers}
    return clean(o)||{};
  }
  function enrich(data,it){
    try{data.quality=validate(it).score}catch(e){}
    try{data.dsReq=build(it)}catch(e){delete data.dsReq;console.warn('Infocenter-Daten konnten nicht gebaut werden',e)}
  }
  H.dsBuild=build;

  /* Hub: beim Speichern */
  if(typeof DB==='object'&&DB&&typeof DB.row==='function'&&!H.partner){
    const baseRow=DB.row;
    DB.row=function(it){const r=baseRow.call(this,it);if(r&&r.data)enrich(r.data,it);return r};
  }

  /* Partnerseite: dsReq und quality werden mit dem Entwurf eingereicht */
  if(H.partner){
    const baseVal=validate;
    validate=function(it){const r=baseVal(it);
      if(it&&typeof it==='object'&&!it.__dsb){it.__dsb=1;try{it.quality=r.score;it.dsReq=build(it)}catch(e){}finally{delete it.__dsb}}
      return r};
  }

  /* Hub-Formular: Status der Uebermittlung */
  if(!H.partner&&typeof updQual==='function'){
    const ST={pending:['wartet',''],blocked:['wartet auf discover.swiss',''],sent:['wird gesendet',''],ok:['übermittelt',' pub'],error:['Fehler',' err']};
    const cache={};
    const fmt=t=>t?new Date(t).toLocaleString('de-CH',{dateStyle:'short',timeStyle:'short'}):'';
    function show(D,rows){
      const ed=$('#ed');if(!ed||S.draft!==D)return;
      let box=$('#dsPush');
      if(!box){box=document.createElement('div');box.id='dsPush';box.className='qproj';box.setAttribute('aria-live','polite');
        const q=$('#qProj');if(q&&q.parentNode===ed)q.after(box);else ed.prepend(box)}
      if(rows==null){box.innerHTML='<div class="qhd"><b>Infocenter</b></div><p class="hint">Status wird geladen …</p>';return}
      if(!rows.length){box.innerHTML='<div class="qhd"><b>Infocenter</b></div><p class="hint">'+
        (D.hubOnly?'Nur im Hub – wird nicht übermittelt.':D.status!=='published'?'Wird übermittelt, sobald der Eintrag publiziert und gespeichert ist.':'Noch nichts übermittelt. Nach dem Speichern wird geprüft, ob die Mindestqualität erreicht ist.')+'</p>';return}
      box.innerHTML='<div class="qhd"><b>Infocenter</b> · Übermittlung je Projekt</div><ul class="qlist">'+rows.map(r=>{
        const s=ST[r.state]||[r.state,''],lab=r.want==='delete'&&r.state!=='error'?'wird gelöscht':s[0];
        return'<li><span class="tag'+s[1]+'">'+esc(lab)+'</span> <b>'+esc(r.project)+'</b>'+
          (r.state==='ok'&&r.ok_at?' <small>am '+esc(fmt(r.ok_at))+'</small>':'')+
          (r.last_error&&r.state!=='ok'?'<br><small>'+esc(r.last_error)+'</small>':'')+'</li>'}).join('')+'</ul>';
    }
    function load(D){
      if(!DB.sess||D.demo){const b=$('#dsPush');if(b)b.remove();return}
      const c=cache[D.id];
      if(c&&Date.now()-c.t<60000){show(D,c.rows);return}
      show(D,c?c.rows:null);
      DB.req('rpc/ds_push_status',{method:'POST',body:JSON.stringify({p_item:D.id})})
        .then(rows=>{cache[D.id]={t:Date.now(),rows:Array.isArray(rows)?rows:[]};show(D,cache[D.id].rows)})
        .catch(()=>{cache[D.id]={t:Date.now(),rows:[]};show(D,[])});
    }
    const baseUpd=updQual;
    updQual=function(){baseUpd();const D=S.draft;if(D)load(D)};
    if(typeof DB.upsert==='function'){const baseUp=DB.upsert;
      DB.upsert=async function(items){const r=await baseUp.apply(this,arguments);
        (items||[]).forEach(i=>{if(i&&i.id)delete cache[i.id]});return r}}
  }
})();
