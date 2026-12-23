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


/* Silent cinematic quote screen — additive override only */
(function(){
 "use strict";
 // Quote screen is intentionally silent: no English/Tamil speech and no crack SFX.
 window.playCrackSound=function(){};
 window.speakQuoteInOrder=function(q,token){
  var quoteNode=document.getElementById("quoteText");
  var actions=document.getElementById("quoteActions");
  if(!quoteNode||!actions)return;
  if(window.quoteSpeechTimer)clearTimeout(window.quoteSpeechTimer);
  actions.style.display="none";
  var raw=quoteNode.textContent||"";
  var parts=raw.split(/(\s+)/),fragment=document.createDocumentFragment(),wordIndex=0;
  parts.forEach(function(part){
   if(!part)return;
   if(/^\s+$/.test(part)){fragment.appendChild(document.createTextNode(part));return;}
   var span=document.createElement("span");
   span.className="quote-word";
   span.textContent=part;
   span.style.animationDelay=(wordIndex*16)+"ms";
   fragment.appendChild(span);wordIndex++;
  });
  quoteNode.textContent="";
  quoteNode.appendChild(fragment);
  var revealDelay=Math.min(950,Math.max(540,wordIndex*16+260));
  window.quoteSpeechTimer=setTimeout(function(){
   if(token!==window.quoteSequenceToken)return;
   actions.style.display="flex";
  },revealDelay);
 };
})();


/* ===== Premium interactive line graphs — existing account data only ===== */
(function(){
 "use strict";
 var canvas=document.getElementById("statsGraph");
 if(!canvas||typeof window.getGraphData!=="function")return;
 var ctx=canvas.getContext("2d"),points=[],currentMode=1,frame=0,selected=-1,drawToken=0;
 var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 function dayName(index,count){
  var d=new Date();d.setDate(d.getDate()-(count-1-index));
  return d.toLocaleDateString(undefined,{weekday:"short"});
 }
 function formatValue(v,mode){return mode===1?Math.round(v)+"%":Math.round(v).toLocaleString()+" XP";}
 function roundRect(c,x,y,w,h,r){
  var rr=Math.min(r,w/2,h/2);c.beginPath();c.moveTo(x+rr,y);c.arcTo(x+w,y,x+w,y+h,rr);c.arcTo(x+w,y+h,x,y+h,rr);c.arcTo(x,y+h,x,y,rr);c.arcTo(x,y,x+w,y,rr);c.closePath();
 }
 function draw(mode,animate){
  currentMode=mode===2?2:1;
  if(animate!==false)selected=-1;
  var data=window.getGraphData(currentMode)||[];
  var rect=canvas.getBoundingClientRect(),w=Math.max(280,rect.width||320),h=Math.max(280,rect.height||320),dpr=Math.min(3,window.devicePixelRatio||1);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  var pad={left:49,right:19,top:24,bottom:43},pw=w-pad.left-pad.right,ph=h-pad.top-pad.bottom;
  var maxValue=currentMode===1?100:Math.max(0,...data.map(function(p){return Number(p.value)||0;}));
  var step=currentMode===1?25:Math.max(1,Math.ceil((maxValue||10)/4/10)*10);
  var axisMax=currentMode===1?100:Math.max(step*4,10);
  points=data.map(function(p,i){
   var value=Math.max(0,Number(p.value)||0);
   var x=pad.left+(data.length<=1?.5:i/(data.length-1))*pw;
   var y=pad.top+ph-(value/axisMax)*ph;
   var label=currentMode===1?dayName(i,data.length):("Day "+(window.getGraphDayNumber?window.getGraphDayNumber(p.label):i+1));
   return{x:x,y:y,value:value,label:label};
  });
  var caption=document.getElementById("graphCaption");
  if(caption)caption.textContent=currentMode===1?"Graph 1 · Last 7 days task completion (%)":"Graph 2 · XP growth (cumulative)";
  if(frame)cancelAnimationFrame(frame);
  var token=++drawToken,start=0,duration=(animate===false||reduced)?0:640;
  function paint(progress){
   if(token!==drawToken)return;
   ctx.clearRect(0,0,w,h);
   ctx.lineCap="round";ctx.lineJoin="round";
   var left=pad.left,right=pad.left+pw,top=pad.top,bottom=pad.top+ph;
   ctx.font="10px Inter,system-ui,Arial";ctx.textBaseline="middle";ctx.textAlign="right";
   for(var g=0;g<=4;g++){
    var gy=top+(ph*g/4),v=Math.round(axisMax*(4-g)/4);
    ctx.beginPath();ctx.moveTo(left,gy);ctx.lineTo(right,gy);ctx.strokeStyle="rgba(179,207,255,.13)";ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle="#c1d3f2";ctx.fillText(currentMode===1?v+"%":v.toLocaleString(),left-9,gy);
   }
   for(var xg=0;xg<Math.max(2,data.length);xg++){
    var gx=left+(Math.max(1,data.length-1)<=1?.5:xg/Math.max(1,data.length-1))*pw;
    ctx.beginPath();ctx.moveTo(gx,top);ctx.lineTo(gx,bottom);ctx.strokeStyle="rgba(179,207,255,.075)";ctx.lineWidth=1;ctx.stroke();
   }
   ctx.strokeStyle="rgba(190,215,255,.42)";ctx.lineWidth=1.25;
   ctx.beginPath();ctx.moveTo(left,bottom);ctx.lineTo(right+5,bottom);ctx.moveTo(left,bottom);ctx.lineTo(left,top-5);ctx.stroke();
   ctx.fillStyle="#b9d6ff";
   ctx.beginPath();ctx.moveTo(right+7,bottom);ctx.lineTo(right,bottom-4);ctx.lineTo(right,bottom+4);ctx.closePath();ctx.fill();
   ctx.beginPath();ctx.moveTo(left,top-7);ctx.lineTo(left-4,top);ctx.lineTo(left+4,top);ctx.closePath();ctx.fill();
   if(!points.length){
    ctx.textAlign="center";ctx.fillStyle="#b9c9e4";ctx.font="12px Inter,system-ui,Arial";
    ctx.fillText("Complete a task to start your XP graph",w/2,h/2);
    return;
   }
   var visible=(points.length-1)*progress,full=Math.floor(visible),fraction=visible-full;
   var grad=ctx.createLinearGradient(left,top,right,bottom);grad.addColorStop(0,"#37d9ff");grad.addColorStop(.52,"#5687ff");grad.addColorStop(1,"#b16cff");
   if(points.length>1){
    ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
    for(var li=1;li<=full&&li<points.length;li++)ctx.lineTo(points[li].x,points[li].y);
    if(full<points.length-1&&fraction>0){var a=points[full],b=points[full+1];ctx.lineTo(a.x+(b.x-a.x)*fraction,a.y+(b.y-a.y)*fraction);}
    ctx.strokeStyle=grad;ctx.lineWidth=4.2;ctx.shadowColor="#55aaff";ctx.shadowBlur=17;ctx.stroke();ctx.shadowBlur=0;
   }
   points.forEach(function(p,i){
    if(i>visible+0.001)return;
    ctx.beginPath();ctx.arc(p.x,p.y,i===selected?7.5:6,0,Math.PI*2);
    ctx.strokeStyle=grad;ctx.lineWidth=3;ctx.shadowColor="#63baff";ctx.shadowBlur=14;ctx.stroke();ctx.shadowBlur=0;
    ctx.beginPath();ctx.arc(p.x,p.y,i===selected?3.5:2.8,0,Math.PI*2);ctx.fillStyle="#f8fbff";ctx.fill();
    ctx.font="10px Inter,system-ui,Arial";ctx.textAlign="center";ctx.textBaseline="bottom";ctx.fillStyle="#e7f1ff";
    var val=currentMode===1?Math.round(p.value)+"%":Math.round(p.value).toLocaleString();
    ctx.fillText(val,p.x,Math.max(top+10,p.y-11));
    ctx.textBaseline="top";ctx.fillStyle="#bdcde7";ctx.font="10px Inter,system-ui,Arial";
    ctx.fillText(p.label,p.x,bottom+12);
   });
   if(selected>=0&&points[selected]){
    var p=points[selected],label=formatValue(p.value,currentMode),tw=ctx.measureText(label).width+22,th=30,tx=Math.max(5,Math.min(w-tw-5,p.x-tw/2)),ty=Math.max(5,p.y-45);
    roundRect(ctx,tx,ty,tw,th,9);ctx.fillStyle="rgba(4,10,25,.94)";ctx.fill();ctx.strokeStyle="#8acfff";ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle="#fff";ctx.font="bold 12px Inter,system-ui,Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,tx+tw/2,ty+th/2);
   }
  }
  function tick(now){
   if(token!==drawToken)return;
   if(!start)start=now;
   var t=duration?Math.min(1,(now-start)/duration):1;
   var eased=1-Math.pow(1-t,3);paint(eased);
   if(t<1)frame=requestAnimationFrame(tick);else frame=0;
  }
  if(duration)frame=requestAnimationFrame(tick);else paint(1);
 }
 window.drawGraph=function(mode){draw(mode===2?2:1,true);};
 canvas.addEventListener("pointerdown",function(event){
  if(!points.length)return;
  var rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top,best=-1,dist=Infinity;
  points.forEach(function(p,i){var d=Math.hypot(p.x-x,p.y-y);if(d<dist){dist=d;best=i;}});
  if(best>=0&&dist<30){
   selected=best;draw(currentMode,false);
   var p=points[best],caption=document.getElementById("graphCaption");
   if(caption)caption.textContent=(currentMode===1?"Graph 1":"Graph 2")+" · "+p.label+" · Exact value: "+formatValue(p.value,currentMode);
  }
 });
})();
