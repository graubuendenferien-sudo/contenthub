/* Partnerkonto auf der Partnerseite (Workflow 6, festgelegt am 1.12.2026):
   - Antrag auf ein Partnerkonto (ohne Anmeldung), Freigabe im Hub unter «Partner-Antraege».
   - Passwort festlegen ueber den persoenlichen Link, Anmelden, Abmelden, Passwort vergessen.
   - «Meine Eintraege»: alle Einreichungen mit derselben E-Mail-Adresse, Oeffnen ueber den persoenlichen Link.
   Eigene Sitzung (gr-partner-sess), die Sitzung des Hubs bleibt unberuehrt. Wird nach partner.js geladen.
   Seit 15.12.2026: Der Antrag braucht eine mit dem Sicherheitscode bestaetigte Adresse (partner-code.js).
   window.PACC.token() liefert partner-code.js das Token des Kontos fuer partner_submit, partner_load und die KI. */
(function(){
  'use strict';
  if(!window.PARTNER||typeof ACT==='undefined'||typeof dialog!=='function')return;

  const KEY='gr-partner-sess';
  const HERE=location.origin+location.pathname;
  let sess=null,me=null;
  try{sess=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
  function keep(){try{sess?localStorage.setItem(KEY,JSON.stringify(sess)):localStorage.removeItem(KEY)}catch(e){}}
  function setSess(j){sess={access_token:j.access_token,refresh_token:j.refresh_token||'',exp:Date.now()+(+j.expires_in||3600)*1000};keep()}
  const note=(cls,m)=>'<div class="note '+cls+'"'+(cls==='err'?' role="alert"':'')+'>'+esc(m)+'</div>';

  function authMsg(j,s){
    const m=j.error_description||j.msg||j.message||'';
    if(/invalid login|invalid_grant|credentials/i.test(m))return 'E-Mail oder Passwort stimmen nicht.';
    if(/rate|too many|seconds/i.test(m))return 'Zu viele Versuche. Bitte später erneut versuchen.';
    if(/confirm/i.test(m))return 'Ihr Konto ist noch nicht aktiviert. Bitte nutzen Sie den persönlichen Link.';
    return m||('Fehler '+s);
  }
  async function auth(path,body,tok){
    const h={apikey:CFG.sb.key,'Content-Type':'application/json'};if(tok)h.Authorization='Bearer '+tok;
    const r=await fetch(CFG.sb.url+'/auth/v1/'+path,{method:tok?'PUT':'POST',headers:h,body:JSON.stringify(body)});
    const j=await r.json().catch(()=>({}));
    if(!r.ok){const e=new Error(authMsg(j,r.status));e.status=r.status;throw e}
    return j;
  }
  async function token(){
    if(!sess)return null;
    if(sess.exp-Date.now()<60000){
      try{setSess(await auth('token?grant_type=refresh_token',{refresh_token:sess.refresh_token}))}
      catch(e){sess=null;me=null;keep();topUI();return null}
    }
    return sess.access_token;
  }
  window.PACC={token};
  async function rpc(fn,body,withAuth){
    const h={apikey:CFG.sb.key,'Content-Type':'application/json'};
    if(withAuth){const t=await token();if(!t)throw new Error('Bitte erneut anmelden.');h.Authorization='Bearer '+t}
    const r=await fetch(CFG.sb.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:h,body:JSON.stringify(body||{})});
    const j=await r.json().catch(()=>null);
    if(!r.ok)throw new Error((j&&j.message)||('Fehler '+r.status));
    return j;
  }

  /* ---------- Kopfzeile ---------- */
  function topUI(){
    const top=$('.top');if(!top)return;
    let box=$('#pAcc');
    if(!box){box=document.createElement('div');box.id='pAcc';box.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';
      const start=top.querySelector('[data-act="pstart"]');top.insertBefore(box,start||null)}
    box.innerHTML=me?
      '<span class="num" title="Angemeldet">'+esc(me.email)+'</span><button type="button" class="btn" data-act="pmine">Meine Einträge</button><button type="button" class="btn sm" data-act="plogout">Abmelden</button>':
      '<button type="button" class="btn sm" data-act="pacc">Partnerkonto beantragen</button><button type="button" class="btn" data-act="plogin">Anmelden</button>';
  }

  async function loadMe(){
    if(!sess){me=null;topUI();return null}
    try{me=await rpc('partner_my_items',{},true)}catch(e){me=null}
    if(!me&&sess){sess=null;keep();toast('Dieses Konto ist kein Partnerkonto. Mitarbeitende melden sich im Contenthub an.')}
    topUI();return me;
  }

  /* ---------- Startdialog ergaenzen ---------- */
  function startHint(){
    const f=$('#pForm');if(!f)return;
    if(me){const n=$('#pName'),m=$('#pMail');if(n&&!n.value)n.value=me.name||'';if(m){m.value=me.email;m.readOnly=true}return}
    if($('#pAccHint'))return;
    const p=document.createElement('p');p.id='pAccHint';p.className='hint';
    p.innerHTML='Sie haben ein Partnerkonto? <button type="button" class="btn sm" data-act="plogin">Anmelden</button> Dort sehen Sie alle Ihre Einträge. Noch kein Konto? <button type="button" class="btn sm" data-act="pacc">Partnerkonto beantragen</button>';
    f.parentNode.insertBefore(p,f.nextSibling);
  }
  const origStart=ACT.pstart;
  ACT.pstart=function(){origStart.apply(this,arguments);startHint()};
  document.addEventListener('partner:form',()=>startHint());

  /* ---------- Meine Eintraege ---------- */
  function fmtDate(s){try{return new Date(s).toLocaleDateString('de-CH')}catch(e){return ''}}
  async function mineDialog(){
    if(!me&&!(await loadMe())){loginDialogP();return}
    try{me=await rpc('partner_my_items',{},true)||me}catch(e){}
    const items=(me&&me.items)||[];
    const rows=items.map(i=>{
      const t=(TYPES[i.type]&&TYPES[i.type].label)||i.type,st=(HUB.STATUS&&HUB.STATUS[i.status])||i.status;
      return '<li style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line)">'+
        '<div style="flex:1;min-width:0"><b>'+esc(i.name||'Ohne Namen')+'</b><br><small>'+esc(t)+' · '+esc(st)+' · '+esc(fmtDate(i.updated_at))+'</small>'+
        (i.comment&&i.status!=='published'?'<br><small>Rückmeldung: '+esc(i.comment)+'</small>':'')+'</div>'+
        '<a class="btn sm'+(i.status==='changes_requested'?' pri':'')+'" href="'+esc(HERE+'?t='+encodeURIComponent(i.token))+'">'+(['submitted','changes_requested','published'].includes(i.status)?'Bearbeiten':'Ansehen')+'</a></li>';
    }).join('');
    dialog('Meine Einträge',
      '<p class="hint">'+esc(me.name||'')+(me.company?' · '+esc(me.company):'')+' · '+esc(me.email)+'</p>'+
      (items.length?'<ul style="list-style:none;margin:0;padding:0">'+rows+'</ul>':'<p class="hint">Sie haben noch keine Einträge eingereicht.</p>')+
      '<div class="tools" style="margin-top:12px"><button type="button" class="btn pri" data-act="pstart">Neuen Eintrag einreichen</button></div>');
  }
  ACT.pmine=mineDialog;

  /* ---------- Anmelden, Abmelden, Passwort vergessen ---------- */
  function loginDialogP(msg){
    dialog('Anmelden mit Partnerkonto',
      '<form id="plForm" class="g" style="gap:12px">'+
      '<label class="f"><span>E-Mail</span><input id="plMail" type="email" autocomplete="username" required maxlength="200"></label>'+
      '<label class="f"><span>Passwort</span><input id="plPw" type="password" autocomplete="current-password" required></label>'+
      '<div class="f"><button class="btn pri" type="submit" id="plGo">Anmelden</button></div></form>'+
      '<div class="tools" style="margin-top:8px"><button type="button" class="btn sm" id="plForgot">Passwort vergessen?</button><button type="button" class="btn sm" data-act="pacc">Partnerkonto beantragen</button></div>'+
      '<div id="plMsg" aria-live="polite">'+(msg?note('err',msg):'')+'</div>');
    const out=$('#plMsg');
    $('#plForm').addEventListener('submit',async e=>{
      e.preventDefault();const b=$('#plGo');b.disabled=true;b.textContent='Anmelden …';out.innerHTML='';
      try{
        setSess(await auth('token?grant_type=password',{email:$('#plMail').value.trim(),password:$('#plPw').value}));
        if(await loadMe()){closeDialog();toast('Angemeldet.');if(!(window.PCODE&&PCODE.done()))mineDialog()}
        else{b.disabled=false;b.textContent='Anmelden';out.innerHTML=note('err','Dieses Konto ist kein Partnerkonto.')}
      }catch(err){b.disabled=false;b.textContent='Anmelden';out.innerHTML=note('err',err.message)}
    });
    $('#plForgot').addEventListener('click',async()=>{
      const m=$('#plMail').value.trim();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)){out.innerHTML=note('err','Bitte zuerst oben Ihre E-Mail-Adresse eingeben.');return}
      try{await auth('recover?redirect_to='+encodeURIComponent(HERE),{email:m});out.innerHTML=note('ok','Falls für diese Adresse ein Konto besteht, erhalten Sie eine E-Mail mit einem Link zum Festlegen eines neuen Passworts.')}
      catch(err){out.innerHTML=note('err',err.message)}
    });
  }
  ACT.plogin=()=>loginDialogP();
  ACT.plogout=function(){sess=null;me=null;keep();topUI();toast('Abgemeldet.')};

  /* ---------- Antrag auf ein Partnerkonto ---------- */
  ACT.pacc=function(){
    if(window.PCODE&&!PCODE.ok({codeOnly:true})){
      PCODE.ensure({codeOnly:true,hint:'Für den Antrag auf ein Partnerkonto bestätigen Sie zuerst Ihre E-Mail-Adresse.'}).then(()=>ACT.pacc()).catch(()=>{});
      return;
    }
    const vm=window.PCODE?PCODE.email():'';
    dialog('Partnerkonto beantragen',
      '<p class="hint">Mit einem Partnerkonto sehen Sie alle Ihre Einträge an einem Ort und können sie jederzeit bearbeiten. Frühere Einträge mit derselben E-Mail-Adresse erscheinen automatisch. Die zuständige Destination prüft den Antrag.</p>'+
      '<form id="paForm" class="g" style="gap:12px">'+
      '<label class="f"><span>Ihr Name</span><input id="paName" required maxlength="200" autocomplete="name"></label>'+
      '<label class="f"><span>Ihre E-Mail</span><input id="paMail" type="email" required maxlength="200" autocomplete="email" value="'+esc(vm)+'"'+(vm?' readonly':'')+'></label>'+
      '<label class="f"><span>Betrieb oder Organisation</span><input id="paComp" required maxlength="200" autocomplete="organization"></label>'+
      '<label class="f"><span>Postleitzahl des Betriebs</span><input id="paPlz" required inputmode="numeric" pattern="\d{4}" maxlength="4" autocomplete="postal-code"></label>'+
      '<label style="position:absolute;left:-9999px" aria-hidden="true">Website<input id="paWeb" tabindex="-1" autocomplete="off"></label>'+
      '<div class="f"><button class="btn pri" type="submit" id="paGo">Antrag senden</button></div></form><div id="paMsg" aria-live="polite"></div>');
    $('#paForm').addEventListener('submit',async e=>{
      e.preventDefault();const b=$('#paGo'),out=$('#paMsg');
      const plz=$('#paPlz').value.trim();
      if(!/^\d{4}$/.test(plz)){out.innerHTML=note('err','Bitte eine Postleitzahl mit 4 Ziffern angeben.');return}
      b.disabled=true;b.textContent='Wird gesendet …';out.innerHTML='';
      try{
        const r=await rpc('partner_request_access',{p_name:$('#paName').value.trim(),p_email:$('#paMail').value.trim(),p_company:$('#paComp').value.trim(),p_plz:plz,p_website:$('#paWeb').value});
        $('#paForm').remove();
        out.innerHTML=note('ok','Vielen Dank. Ihr Antrag ist bei '+(r.organisation||'der zuständigen Destination')+' eingegangen. Nach der Freigabe erhalten Sie einen persönlichen Link, mit dem Sie Ihr Passwort festlegen.')+
          '<div class="tools"><button type="button" class="btn pri" data-act="pstart">Eintrag einreichen</button></div>';
      }catch(err){b.disabled=false;b.textContent='Antrag senden';out.innerHTML=note('err',err.message)}
    });
  };

  /* ---------- Rueckkehr ueber den persoenlichen Link (Passwort festlegen) ---------- */
  function pwDialog(t,typ){
    dialog(typ==='invite'?'Willkommen beim Contenthub Graubünden':'Neues Passwort festlegen',
      '<p class="hint">'+(typ==='invite'?'Ihr Partnerkonto ist freigeschaltet. Legen Sie Ihr Passwort fest, danach sind Sie angemeldet.':'Legen Sie ein neues Passwort fest.')+' Mindestens 10 Zeichen.</p>'+
      '<form id="ppForm" class="g" style="gap:12px">'+
      '<label class="f"><span>Neues Passwort</span><input id="pp1" type="password" autocomplete="new-password" minlength="10" required></label>'+
      '<label class="f"><span>Passwort wiederholen</span><input id="pp2" type="password" autocomplete="new-password" minlength="10" required></label>'+
      '<div class="f"><button class="btn pri" type="submit" id="ppGo">Passwort speichern</button></div></form><div id="ppMsg" aria-live="polite"></div>');
    const out=$('#ppMsg');
    $('#ppForm').addEventListener('submit',async e=>{
      e.preventDefault();const a=$('#pp1').value,b2=$('#pp2').value,b=$('#ppGo');
      if(a.length<10){out.innerHTML=note('err','Das Passwort braucht mindestens 10 Zeichen.');return}
      if(a!==b2){out.innerHTML=note('err','Die beiden Passwörter stimmen nicht überein.');return}
      b.disabled=true;b.textContent='Speichern …';out.innerHTML='';
      try{
        await auth('user',{password:a},t.access_token);
        setSess(t);
        if(await loadMe()){closeDialog();toast('Passwort gespeichert. Sie sind angemeldet.');mineDialog()}
        else{b.disabled=false;b.textContent='Passwort speichern';out.innerHTML=note('err','Das Passwort ist gespeichert, aber das Konto ist kein Partnerkonto.')}
      }catch(err){
        b.disabled=false;b.textContent='Passwort speichern';
        const m=err.message||'';
        out.innerHTML=note('err',err.status===401?'Der Link ist abgelaufen. Bitte wenden Sie sich an Ihre Destination.':/same|different/i.test(m)?'Bitte ein anderes Passwort als bisher wählen.':/weak|short|characters/i.test(m)?'Das Passwort ist zu schwach. Bitte länger oder vielfältiger wählen.':m);
      }
    });
  }

  /* ---------- Start ---------- */
  const hp=new URLSearchParams((location.hash||'').replace(/^#/,''));
  if(hp.get('access_token')||hp.get('error')){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}}
  const tok=hp.get('access_token'),typ=hp.get('type')||'';
  const hasItemLink=new URLSearchParams(location.search).has('t');
  topUI();
  if(tok&&['invite','recovery','signup','magiclink'].includes(typ)){
    setTimeout(()=>pwDialog({access_token:tok,refresh_token:hp.get('refresh_token')||'',expires_in:+hp.get('expires_in')||3600},typ),0);
  }else{
    if(hp.get('error'))setTimeout(()=>toast(hp.get('error_code')==='otp_expired'?'Der Link ist abgelaufen oder wurde bereits verwendet. Bitte wenden Sie sich an Ihre Destination.':(hp.get('error_description')||'Der Link ist ungültig.')),0);
    startHint();
    loadMe().then(m=>{if(m&&!hasItemLink&&$('#pForm'))mineDialog();else startHint()});
  }
})();
