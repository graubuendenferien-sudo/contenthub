/* Sicherheitscode fuer die Partnerseite (Sperre ohne Konto, festgelegt am 15.12.2026):
   - Ohne Partnerkonto braucht jede Funktion eine bestaetigte E-Mail-Adresse: Code per Mail, 15 Minuten gueltig, hoechstens 5 Versuche.
   - Danach gilt die Bestaetigung 24 Stunden (gr-partner-verify im Browser). Die Datenbank prueft sie bei jedem Aufruf.
   - Haengt an Aufrufe von rpc/... den Header x-partner-verify an. Bei angemeldetem Partnerkonto zusaetzlich das Token
     des Kontos fuer partner_submit, partner_load und ai_assist_*.
   Wird vor partner.js geladen. */
(function(){
  'use strict';
  if(!window.PARTNER||typeof dialog!=='function'||typeof CFG==='undefined')return;

  const KEY='gr-partner-verify',SESS='gr-partner-sess';
  const MAIL_RE=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const ACC_FN=/^(partner_submit|partner_load|ai_assist_start|ai_assist_poll)$/;
  let v=null;
  try{v=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
  function keep(){try{v?localStorage.setItem(KEY,JSON.stringify(v)):localStorage.removeItem(KEY)}catch(e){}}
  function verified(){return !!(v&&v.token&&v.exp>Date.now()+30000)}
  function sess(){try{return JSON.parse(localStorage.getItem(SESS)||'null')}catch(e){return null}}
  function hasSess(){const s=sess();return !!(s&&s.access_token&&(s.exp>Date.now()+30000||s.refresh_token))}
  if(v&&!verified()){v=null;keep()}

  /* ---------- Header an die Datenbankaufrufe anhaengen ---------- */
  const RPC=CFG.sb.url+'/rest/v1/rpc/';
  const origFetch=window.fetch.bind(window);
  window.fetch=async function(input,init){
    const url=typeof input==='string'?input:(input&&input.url)||'';
    if(url.indexOf(RPC)!==0)return origFetch(input,init);
    const fn=url.slice(RPC.length).split('?')[0];
    const o=Object.assign({},init||{});
    const h=new Headers(o.headers||(typeof input!=='string'&&input.headers)||{});
    if(verified()&&!h.has('x-partner-verify'))h.set('x-partner-verify',v.token);
    if(ACC_FN.test(fn)){
      const cur=h.get('Authorization')||'';
      if(!cur||cur==='Bearer '+CFG.sb.key){
        let t=null;
        if(window.PACC&&typeof PACC.token==='function'){try{t=await PACC.token()}catch(e){t=null}}
        else{const s=sess();if(s&&s.access_token&&s.exp>Date.now()+30000)t=s.access_token}
        if(t)h.set('Authorization','Bearer '+t);
      }
    }
    o.headers=h;
    return origFetch(input,o);
  };

  async function call(fn,body){
    const r=await origFetch(RPC+fn,{method:'POST',headers:{apikey:CFG.sb.key,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
    const j=await r.json().catch(()=>null);
    if(!r.ok)throw new Error((j&&j.message)||('Fehler '+r.status));
    return j;
  }
  const note=(cls,m)=>'<div class="note '+cls+'"'+(cls==='err'?' role="alert"':'')+'>'+esc(m)+'</div>';

  /* ---------- Dialog: Code anfordern und bestaetigen ---------- */
  let pending=null,timer=null;
  function finish(ok){const p=pending;pending=null;if(timer){clearInterval(timer);timer=null}if(p)ok?p.res(v&&v.email):p.rej(new Error('abgebrochen'))}

  function step1(opts,msg){
    if(timer){clearInterval(timer);timer=null}
    dialog('E-Mail-Adresse bestätigen',
      (opts.hint?'<p class="hint">'+esc(opts.hint)+'</p>':'')+
      '<p class="hint">Wir schicken Ihnen einen Code mit 6 Ziffern. Er ist 15 Minuten gültig. Danach können Sie die Partnerseite 24 Stunden lang mit dieser Adresse nutzen.</p>'+
      '<form id="pcForm" class="g" style="gap:12px">'+
      '<label class="f"><span>Ihre E-Mail</span><input id="pcMail" type="email" required maxlength="200" autocomplete="email" value="'+esc(opts.mail||'')+'"></label>'+
      '<label style="position:absolute;left:-9999px" aria-hidden="true">Website<input id="pcWeb" tabindex="-1" autocomplete="off"></label>'+
      '<div class="f"><button class="btn pri" type="submit" id="pcGo">Code anfordern</button></div></form>'+
      (opts.codeOnly?'':'<p class="hint">Sie haben ein Partnerkonto? <button type="button" class="btn sm" data-act="plogin">Anmelden</button></p>')+
      '<div id="pcMsg" aria-live="polite">'+(msg?note('err',msg):'')+'</div>');
    const f=$('#pcForm');if(!f)return;
    setTimeout(()=>{const i=$('#pcMail');if(i)i.focus()},50);
    f.addEventListener('submit',async e=>{
      e.preventDefault();
      const m=$('#pcMail').value.trim(),b=$('#pcGo'),out=$('#pcMsg');
      if(!MAIL_RE.test(m)){out.innerHTML=note('err','Bitte eine gültige E-Mail-Adresse angeben.');return}
      b.disabled=true;b.textContent='Wird gesendet …';out.innerHTML='';
      try{await call('partner_code_request',{p_email:m,p_website:$('#pcWeb').value});step2(Object.assign({},opts,{mail:m}))}
      catch(err){b.disabled=false;b.textContent='Code anfordern';out.innerHTML=note('err',err.message)}
    });
  }

  function step2(opts,msg){
    dialog('Code eingeben',
      '<p class="hint">Wir haben einen Code an <b>'+esc(opts.mail)+'</b> geschickt. Bitte prüfen Sie auch den Spam-Ordner.</p>'+
      '<form id="pcForm2" class="g" style="gap:12px">'+
      '<label class="f"><span>Code aus der E-Mail</span><input id="pcCode" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"></label>'+
      '<div class="f"><button class="btn pri" type="submit" id="pcOk">Bestätigen</button></div></form>'+
      '<div class="tools" style="margin-top:8px"><button type="button" class="btn sm" id="pcAgain" disabled>Code erneut senden</button><button type="button" class="btn sm" id="pcOther">Andere E-Mail-Adresse</button></div>'+
      '<div id="pcMsg" aria-live="polite">'+(msg?note('err',msg):'')+'</div>');
    const f=$('#pcForm2');if(!f)return;
    setTimeout(()=>{const i=$('#pcCode');if(i)i.focus()},50);
    const again=$('#pcAgain');let left=60;
    if(timer)clearInterval(timer);
    const tick=()=>{const a=$('#pcAgain');if(!a){clearInterval(timer);timer=null;return}
      if(left<=0){a.disabled=false;a.textContent='Code erneut senden';clearInterval(timer);timer=null}else{a.textContent='Code erneut senden ('+left+' s)';left--}};
    tick();timer=setInterval(tick,1000);
    f.addEventListener('submit',async e=>{
      e.preventDefault();
      const c=$('#pcCode').value.replace(/\s+/g,''),b=$('#pcOk'),out=$('#pcMsg');
      if(!/^[0-9]{6}$/.test(c)){out.innerHTML=note('err','Bitte den 6-stelligen Code aus der E-Mail eingeben.');return}
      b.disabled=true;b.textContent='Wird geprüft …';out.innerHTML='';
      try{
        const r=await call('partner_code_verify',{p_email:opts.mail,p_code:c});
        if(r&&r.ok&&r.token){
          const exp=Date.parse(r.expires_at);
          v={token:r.token,email:r.email,exp:isNaN(exp)?Date.now()+864e5:exp};keep();
          closeDialog();toast('E-Mail-Adresse bestätigt.');finish(true);return;
        }
        b.disabled=false;b.textContent='Bestätigen';
        out.innerHTML=note('err',(r&&r.error)||'Der Code konnte nicht geprüft werden.');
        if(r&&r.expired){const i=$('#pcCode');if(i){i.value='';i.disabled=true}b.disabled=true;left=0;tick()}
      }catch(err){b.disabled=false;b.textContent='Bestätigen';out.innerHTML=note('err',err.message)}
    });
    again.addEventListener('click',async()=>{
      const out=$('#pcMsg');again.disabled=true;out.innerHTML='';
      try{await call('partner_code_request',{p_email:opts.mail,p_website:''});step2(opts);toast('Neuer Code gesendet.')}
      catch(err){out.innerHTML=note('err',err.message);left=60;tick();if(!timer)timer=setInterval(tick,1000)}
    });
    $('#pcOther').addEventListener('click',()=>step1(Object.assign({},opts,{mail:''})));
  }

  /* ---------- Schnittstelle fuer partner.js und partner-account.js ---------- */
  window.PCODE={
    ok(opts){return verified()||(!(opts&&opts.codeOnly)&&hasSess())},
    email(){return verified()?v.email:''},
    reset(){v=null;keep()},
    ensure(opts){
      opts=opts||{};
      if(this.ok(opts))return Promise.resolve(this.email());
      if(pending){pending.rej(new Error('abgebrochen'))}
      return new Promise((res,rej)=>{pending={res,rej,opts};step1(opts)});
    },
    /* Nach einer Anmeldung mit Partnerkonto: Beim persoenlichen Link geht es direkt weiter (true),
       sonst wird der offene Dialog verworfen und partner-account.js zeigt «Meine Eintraege». */
    done(){const p=pending;if(!p)return false;if(p.opts&&p.opts.link){finish(true);return true}pending=null;if(timer){clearInterval(timer);timer=null}return false}
  };
})();
