'use strict';
/* Mobile-Navigation fuer den Contenthub (gehoert zu mobile.css).
   Ergaenzt den Burger aus app.js um Hintergrund, Schliessen per Klick/Escape/Auswahl,
   aria-expanded, Fokusfuehrung und inert fuer den Hauptbereich. app.js bleibt unveraendert. */
(function(){
  const side=document.getElementById('side'),burger=document.getElementById('burger'),main=document.querySelector('.main');
  if(!side||!burger||!main)return;
  const mq=window.matchMedia('(max-width:900px)');
  const bd=document.createElement('div');bd.className='side-bd';bd.hidden=true;bd.setAttribute('aria-hidden','true');
  side.after(bd);
  burger.setAttribute('aria-controls','side');burger.setAttribute('aria-expanded','false');
  const isOpen=()=>side.classList.contains('open');
  function sync(){
    const open=isOpen()&&mq.matches;
    bd.hidden=!open;burger.setAttribute('aria-expanded',String(open));
    burger.setAttribute('aria-label',open?'Navigation schliessen':'Navigation öffnen');
    if('inert' in main)main.inert=open;
    if(open){const f=side.querySelector('.nav button');if(f)f.focus()}
  }
  function close(focusBurger){if(!isOpen())return;side.classList.remove('open');if('inert' in main)main.inert=false;if(focusBurger)burger.focus()}
  new MutationObserver(sync).observe(side,{attributes:true,attributeFilter:['class']});
  bd.addEventListener('click',()=>close(true));
  /* Nach Auswahl in der Navigation schliessen; Bubbling zu app.js bleibt erhalten */
  side.addEventListener('click',e=>{if(mq.matches&&e.target.closest('.nav button'))setTimeout(()=>close(false),0)});
  /* Escape schliesst zuerst die Navigation, nicht das Formular dahinter */
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()&&mq.matches){e.stopPropagation();e.preventDefault();close(true)}},true);
  /* Wechsel auf Desktop-Breite: Zustand zuruecksetzen */
  const onMq=()=>{if(!mq.matches)side.classList.remove('open');sync()};
  mq.addEventListener?mq.addEventListener('change',onMq):mq.addListener(onMq);
  sync();
})();
