/* Hub: Antraege auf ein Partnerkonto freigeben oder ablehnen (Workflow 6, festgelegt am 1.12.2026).
   - Admins sehen alle Antraege, Freigabe-Personen die Antraege ihrer Destination.
   - Bei der Freigabe erzeugt die Datenbank einen persoenlichen Link (24 Stunden gueltig), der per E-Mail weitergegeben wird.
   - Wer mit einem Partnerkonto im Hub landet, wird auf die Partnerseite weitergeleitet.
   Wird nach app.js, hub-ext.js und invite.js geladen. app.js bleibt unveraendert. */
(function(){
  'use strict';
  if(window.PARTNER||typeof DB==='undefined'||typeof HUB==='undefined'||typeof dialog!=='function')return;

  const PARTNER_URL='https://graubuendenferien-sudo.github.io/contenthub/partner.html';
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const can=()=>!!(DB.sess&&HUB.me&&(HUB.me.role==='admin'||HUB.me.role==='approver'));
  const note=(cls,m)=>'<div class="note '+cls+'"'+(cls==='err'?' role="alert"':'')+'>'+esc(m)+'</div>';
  const rpc=(fn,body)=>DB.req('rpc/'+fn,{method:'POST',body:JSON.stringify(body||{})});
  let list=[];

  /* ---------- Menuepunkt ---------- */
  function navBtn(){
    const nav=$('#nav');if(!nav)return;
    let b=$('#preqBtn');
    if(!can()){if(b)b.remove();return}
    if(!b){b=document.createElement('button');b.id='preqBtn';b.type='button';b.dataset.act='preq';nav.appendChild(b)}
    b.innerHTML=(typeof svg==='function'?svg('set'):'')+'Partner-Anträge'+(list.length?' ('+list.length+')':'');
  }
  async function load(){
    if(!can()){list=[];navBtn();return}
    try{list=(await rpc('partner_requests'))||[]}catch(e){list=[]}
    navBtn();
  }

  /* Partnerkonto im Hub: auf die Partnerseite weiterleiten */
  async function partnerRedirect(){
    if(!DB.sess||HUB.me||!DB.online)return false;
    let me=null;try{me=await rpc('partner_my_items')}catch(e){}
    if(!me)return false;
    try{localStorage.setItem('gr-partner-sess',JSON.stringify({access_token:DB.sess.access_token,refresh_token:DB.sess.refresh_token,exp:DB.sess.exp}))}catch(e){}
    DB.logout();
    location.href=PARTNER_URL;
    return true;
  }

  const origChrome=renderChrome;
  renderChrome=function(){origChrome.apply(this,arguments);navBtn()};
  const origUserUI=userUI;
  userUI=function(){origUserUI.apply(this,arguments);navBtn()};
  const origPull=pull;
  pull=async function(){
    const r=await origPull.apply(this,arguments);
    if(!(await partnerRedirect())){await load();if(list.length&&can())toast(list.length===1?'1 Antrag auf ein Partnerkonto wartet (Menü «Partner-Anträge»).':list.length+' Anträge auf ein Partnerkonto warten (Menü «Partner-Anträge»).')}
    return r;
  };

  /* ---------- Dialog ---------- */
  function fmt(s){try{return new Date(s).toLocaleDateString('de-CH')}catch(e){return ''}}
  function render(msg){
    const rows=list.map(r=>
      '<li style="padding:12px 0;border-bottom:1px solid var(--line)" data-rid="'+esc(String(r.id))+'">'+
      '<b>'+esc(r.company||'')+'</b> · '+esc(r.name)+'<br><small>'+esc(r.email)+' · PLZ '+esc(r.plz||'')+' · '+esc(r.org||'')+' · '+esc(fmt(r.created_at))+
      (r.items?' · '+r.items+(r.items===1?' frühere Einreichung':' frühere Einreichungen'):'')+'</small>'+
      '<div class="tools" style="margin-top:8px"><button type="button" class="btn pri sm" data-act="preqok" data-id="'+esc(String(r.id))+'">Freigeben</button>'+
      '<button type="button" class="btn dan sm" data-act="preqno" data-id="'+esc(String(r.id))+'">Ablehnen</button></div>'+
      '<div class="preqOut" aria-live="polite"></div></li>').join('');
    dialog('Partner-Anträge',
      '<p class="hint">Partner können auf der Partnerseite ein Konto beantragen. Mit dem Konto sehen sie alle ihre Einträge, auch frühere mit derselben E-Mail-Adresse. Es gilt derselbe Prüfweg wie ohne Konto. Bei der Freigabe entsteht ein persönlicher Link, den Sie dem Partner per E-Mail schicken.</p>'+
      (msg||'')+
      (list.length?'<ul style="list-style:none;margin:0;padding:0">'+rows+'</ul>':'<p class="hint">Keine offenen Anträge.</p>'));
  }
  ACT.preq=async function(){
    if(!can()){toast('Partner-Anträge sehen nur Admins und Freigabe-Personen.');return}
    await load();render();
  };
  function outOf(id){const li=document.querySelector('li[data-rid="'+CSS.escape(String(id))+'"]');return li?li.querySelector('.preqOut'):null}
  function btns(id,dis){document.querySelectorAll('li[data-rid="'+CSS.escape(String(id))+'"] .tools button').forEach(b=>b.disabled=dis)}

  ACT.preqok=async function(b){
    const id=+b.dataset.id,r=list.find(x=>x.id===id),out=outOf(id);if(!r||!out)return;
    btns(id,true);b.textContent='Link wird erzeugt …';out.innerHTML='';
    try{
      const d=await rpc('partner_request_decide',{p_id:id,p_action:'approve'});
      let res=null;
      for(let i=0;i<40;i++){await wait(i<3?500:1000);res=await rpc('invite_result',{p_req:d.req});if(res&&!res.pending)break}
      if(!res||res.pending)throw new Error('Der Anmeldedienst antwortet nicht. Der Antrag ist freigegeben; bitte die Seite neu laden und eine Administratorin informieren.');
      if(res.error)throw new Error(res.error);
      const subj='Ihr Partnerkonto für den Contenthub Graubünden';
      const body='Guten Tag '+r.name+'\n\nIhr Partnerkonto für den Contenthub Graubünden ist freigeschaltet.\n\n'+
        'Bitte öffnen Sie innerhalb von 24 Stunden diesen persönlichen Link und legen Sie '+(res.type==='invite'?'Ihr':'ein neues')+' Passwort fest:\n'+res.link+'\n\n'+
        'Danach melden Sie sich jeweils hier an: '+PARTNER_URL+'\nDort sehen Sie alle Ihre Einträge und können neue einreichen.\n\nFreundliche Grüsse';
      out.innerHTML='<div class="note ok" style="margin-top:8px"><b>Freigegeben.</b> Bitte schicken Sie den persönlichen Link an '+esc(r.email)+'.'+
        '<label class="f" style="margin-top:8px"><span>Persönlicher Link (nicht weiter teilen)</span><input type="text" readonly class="preqLink" value="'+esc(res.link)+'"></label>'+
        '<div class="tools" style="margin-top:8px"><a class="btn pri sm" href="mailto:'+encodeURIComponent(r.email)+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body)+'">E-Mail öffnen</a>'+
        '<button type="button" class="btn sm" data-act="preqcopy" data-id="'+id+'">Link kopieren</button></div></div>';
      const tl=b.closest('.tools');if(tl)tl.remove();
      list=list.filter(x=>x.id!==id);navBtn();
    }catch(err){btns(id,false);b.textContent='Freigeben';out.innerHTML=note('err',err.message)}
  };
  ACT.preqcopy=async function(b){
    const i=outOf(b.dataset.id)&&outOf(b.dataset.id).querySelector('.preqLink');if(!i)return;
    try{await navigator.clipboard.writeText(i.value);toast('Link kopiert.')}catch(e){i.select();toast('Bitte mit Ctrl+C kopieren.')}
  };
  ACT.preqno=function(b){
    const id=+b.dataset.id,out=outOf(id);if(!out)return;
    out.innerHTML='<label class="f" style="margin-top:8px"><span>Begründung für den Partner</span><textarea class="preqWhy" rows="2" maxlength="1000"></textarea></label>'+
      '<div class="tools" style="margin-top:6px"><button type="button" class="btn dan sm" data-act="preqnogo" data-id="'+id+'">Ablehnung senden</button></div>';
    const t=out.querySelector('.preqWhy');if(t)t.focus();
  };
  ACT.preqnogo=async function(b){
    const id=+b.dataset.id,out=outOf(id);if(!out)return;
    const why=(out.querySelector('.preqWhy')||{}).value||'';
    if(why.trim().length<3){toast('Bitte eine Begründung angeben.');return}
    b.disabled=true;b.textContent='Wird gesendet …';
    try{
      await rpc('partner_request_decide',{p_id:id,p_action:'reject',p_comment:why.trim()});
      list=list.filter(x=>x.id!==id);navBtn();
      render(note('ok','Der Antrag wurde abgelehnt. Der Partner erhält die Begründung per E-Mail, sobald der Mailversand eingerichtet ist.'));
    }catch(err){b.disabled=false;b.textContent='Ablehnung senden';toast(err.message)}
  };

  /* Start: hub-ext.js hat pull() schon aufgerufen, deshalb einmal auf das Ergebnis warten */
  (async function(){
    for(let i=0;i<40&&DB.sess&&!DB.online;i++)await wait(250);
    if(DB.sess&&!(await partnerRedirect()))await load();
  })();
})();
