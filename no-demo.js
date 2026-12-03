/* no-demo.js - Demo-Eintraege entfernt (3.12.2026).
   app.js bleibt unveraendert: loadDemo wird stillgelegt, der Knopf und der Hinweis verschwinden. */
(function(){
  'use strict';
  window.loadDemo=function(){};
  function purge(){
    try{
      if(typeof S!=='undefined'&&Array.isArray(S.items)&&S.items.some(i=>i&&i.demo)){
        S.items=S.items.filter(i=>!(i&&i.demo));
        if(typeof renderAll==='function')renderAll();
      }
    }catch(e){}
  }
  function clean(){
    document.querySelectorAll('[data-act="demo"]').forEach(b=>{const p=b.closest('p');(p||b).remove()});
    document.querySelectorAll('p').forEach(p=>{
      if(p.textContent.indexOf('Demo-Eintr')<0)return;
      const t=p.textContent.replace(/\s*[\u2013-]\s*oder lade Demo-Eintr\u00e4ge, um den Hub auszuprobieren\./,'.');
      if(t!==p.textContent)p.textContent=t;
    });
  }
  function start(){
    purge();clean();
    new MutationObserver(clean).observe(document.body,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
