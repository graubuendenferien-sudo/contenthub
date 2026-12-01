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

  function hours(it){const out=[];(typeof hoursSpec==='function'?hoursSpec(it):[]).forEach