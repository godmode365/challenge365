/* MY LIFE SYSTEM 365 — small additive enhancements */
(function(){
 "use strict";
 // Backup and Restore are already implemented in the original Progress page.
 // Preserve those original account-scoped handlers without duplicating them.
 var scoreNode=document.getElementById("score");
 if(!scoreNode)return;
 var observer,frame=0,lastValue=null;
 function animateScore(){
  var raw=String(scoreNode.textContent||"").trim(),match=raw.match(/(\d{1,3})\s*%/);
  if(!match)return;
  var target=Math.max(0,Math.min(100,Number(match[1])));
  if(lastValue===null){lastValue=target;return;}
  if(target===lastValue)return;
  var start=lastValue,started=0,duration=360;
  if(observer)observer.disconnect();
  if(frame)cancelAnimationFrame(frame);
  function step(now){
   if(!started)started=now;
   var t=Math.min(1,(now-started)/duration),eased=1-Math.pow(1-t,3);
   scoreNode.textContent=Math.round(start+(target-start)*eased)+"%";
   if(t<1)frame=requestAnimationFrame(step);
   else{lastValue=target;frame=0;if(observer)observer.observe(scoreNode,{childList:true,characterData:true,subtree:true});}
  }
  frame=requestAnimationFrame(step);
 }
 observer=new MutationObserver(animateScore);
 observer.observe(scoreNode,{childList:true,characterData:true,subtree:true});
})();
