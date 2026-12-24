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


/* LIFE365 ADDITIONS — bridge-backed account data */
(function(){
"use strict";
var sid="life365-additions-style";
if(!document.getElementById(sid)){
var st=document.createElement("style");st.id=sid;st.textContent=`
.life365-card{margin:13px 0;padding:15px;border:1px solid #8797c533;border-radius:17px;background:linear-gradient(145deg,#202b49cc,#0c1325e8);color:#eef3ff;box-shadow:0 9px 26px #0003}
.life365-card h3{margin:0 0 10px;font-size:15px;color:#dce8ff}
.life365-muted{font-size:11px;color:#aab8d2;line-height:1.45}
.life365-focus-input{width:100%;min-height:78px;resize:vertical;padding:11px;border:1px solid #9db4e144;border-radius:12px;background:#040a1888;color:white;font:inherit;font-size:14px}
.life365-focus-state{display:block;margin-top:6px;color:#9fb5e9;font-size:11px}
.life365-next-row{display:flex;align-items:center;gap:11px;width:100%;padding:12px;border:1px solid #94a3b833;border-radius:13px;background:#040a1866;color:white;text-align:left}
.life365-next-mark{display:grid;place-items:center;width:36px;height:36px;flex:0 0 36px;border-radius:11px;background:#6d5bff33;font-size:20px}
.life365-next-copy{min-width:0;flex:1}.life365-next-name{display:block;font-weight:850;font-size:14px}.life365-next-group{display:block;margin-top:3px;color:#aab8d2;font-size:11px}
.life365-done{padding:13px;border-radius:12px;background:#22c55e1a;color:#9ef0bd;font-weight:800;text-align:center}
.life365-level-top{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#c8d6f3}
.life365-level-track{height:10px;margin:9px 0 6px;border-radius:20px;background:#94a3b833;overflow:hidden}
.life365-level-fill{height:100%;border-radius:20px;background:linear-gradient(90deg,#55d5ff,#8272ff,#c28bff);box-shadow:0 0 13px #8272ff77;transition:width .3s}
.life365-review-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.life365-review-stat{padding:11px 5px;border-radius:11px;background:#040a1866;text-align:center;min-width:0}
.life365-review-value{display:block;font-size:18px;font-weight:900;color:white}.life365-review-label{display:block;margin-top:4px;font-size:9px;color:#aab8d2}
.life365-achievements{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.life365-achievement{display:flex;align-items:center;gap:8px;padding:10px 7px;border:1px solid #94a3b82b;border-radius:12px;background:#040a1855;color:#8994a8;filter:grayscale(1);opacity:.62}
.life365-achievement.unlocked{border-color:#9c89ff88;color:#f1eaff;filter:none;opacity:1;box-shadow:0 0 15px #8269ff33}
.life365-achievement-icon{font-size:21px}.life365-achievement-name{display:block;font-size:11px;font-weight:850}.life365-achievement-state{display:block;margin-top:3px;font-size:9px;color:#aab8d2}
.life365-flame-zero{filter:grayscale(1);opacity:.5}.life365-flame-low{text-shadow:0 0 9px #ff912d88}.life365-flame-high{text-shadow:0 0 8px #ff9c32,0 0 18px #ff5a19cc,0 0 28px #ff411e66}
@media(max-width:390px){.life365-review-grid{gap:4px}.life365-review-value{font-size:16px}.life365-achievements{gap:5px}}
@media(prefers-reduced-motion:reduce){.life365-level-fill{transition:none}}
`;document.head.appendChild(st);
}
var home=document.getElementById("home"),progress=document.getElementById("progress");if(!home||!progress)return;
var focusCard,nextCard,levelCard,achievementCard,reviewCard,focusTimer=null,lastAccount=null,lastDate=null,activeAccount=null;
function card(id,title,desc){var c=document.getElementById(id);if(c)return c;c=document.createElement("section");c.id=id;c.className="life365-card";var h=document.createElement("h3");h.textContent=title;c.appendChild(h);if(desc){var p=document.createElement("p");p.className="life365-muted";p.textContent=desc;c.appendChild(p);}return c;}
function ensure(){
if(!focusCard){focusCard=card("life365TodayFocus","🎯 TODAY FOCUS","One priority for today. Saved automatically for this account and date.");var input=document.createElement("textarea");input.id="life365FocusInput";input.className="life365-focus-input";input.maxLength=240;input.placeholder="What is your most important task today?";var state=document.createElement("small");state.id="life365FocusState";state.className="life365-focus-state";state.textContent="Saved for today";focusCard.appendChild(input);focusCard.appendChild(state);var grid=home.querySelector(".grid");if(grid)grid.insertAdjacentElement("afterend",focusCard);else home.appendChild(focusCard);input.addEventListener("input",queueFocus);input.addEventListener("blur",saveFocus);}
if(!nextCard){nextCard=card("life365NextTask","⚡ NEXT TASK","Morning → Day → Night · first incomplete task.");var btn=document.createElement("button");btn.type="button";btn.id="life365NextTaskButton";btn.className="life365-next-row";btn.innerHTML='<span class="life365-next-mark">→</span><span class="life365-next-copy"><span class="life365-next-name" id="life365NextName">Loading…</span><span class="life365-next-group" id="life365NextGroup">Next step</span></span><span>›</span>';nextCard.appendChild(btn);btn.addEventListener("click",function(){var b=window.life365Bridge;if(b&&b.showPage)b.showPage("task");});focusCard.insertAdjacentElement("afterend",nextCard);}
if(!levelCard){levelCard=card("life365LevelProgress","🏆 LEVEL PROGRESS","Each level requires 200 XP.");var top=document.createElement("div");top.className="life365-level-top";top.innerHTML='<b id="life365LevelLabel">Level 1</b><span id="life365LevelRemaining">200 XP remaining</span>';var track=document.createElement("div");track.className="life365-level-track";var fill=document.createElement("div");fill.id="life365LevelFill";fill.className="life365-level-fill";track.appendChild(fill);var cap=document.createElement("small");cap.id="life365LevelCaption";cap.className="life365-muted";levelCard.appendChild(top);levelCard.appendChild(track);levelCard.appendChild(cap);nextCard.insertAdjacentElement("afterend",levelCard);}
if(!achievementCard){achievementCard=card("life365Achievements","🏅 ACHIEVEMENTS","Unlocked only from saved history.");var grid=document.createElement("div");grid.id="life365AchievementGrid";grid.className="life365-achievements";achievementCard.appendChild(grid);progress.appendChild(achievementCard);}
if(!reviewCard){reviewCard=card("life365WeeklyReview","📊 WEEKLY REVIEW","Current Monday–Sunday week.");var grid=document.createElement("div");grid.id="life365ReviewGrid";grid.className="life365-review-grid";["Average","Best day","Total XP"].forEach(function(label){var box=document.createElement("div");box.className="life365-review-stat";var v=document.createElement("b");v.className="life365-review-value";v.textContent="0";var l=document.createElement("small");l.className="life365-review-label";l.textContent=label;box.appendChild(v);box.appendChild(l);grid.appendChild(box);});reviewCard.appendChild(grid);achievementCard.insertAdjacentElement("afterend",reviewCard);}
}
function ctx(){var b=window.life365Bridge;if(!b||!b.getData||!b.getAccount||!b.getTasks)return null;try{var d=b.getData(),a=b.getAccount(),t=b.getTasks();return d&&a&&d.days&&Array.isArray(t)?{b:b,d:d,a:String(a),t:t,today:b.getToday()}:null;}catch(e){return null;}}
function saveFocus(){var x=ctx(),input=document.getElementById("life365FocusInput");if(!x||!input)return;var k=x.today||"";if(!x.d.life365FocusByDate||typeof x.d.life365FocusByDate!=="object"||Array.isArray(x.d.life365FocusByDate))x.d.life365FocusByDate={};x.d.life365FocusByDate[k]=String(input.value||"").slice(0,240);try{x.b.save();var s=document.getElementById("life365FocusState");if(s)s.textContent="✓ Saved for today";}catch(e){}}
function queueFocus(){var s=document.getElementById("life365FocusState");if(s)s.textContent="Saving…";if(focusTimer)clearTimeout(focusTimer);focusTimer=setTimeout(saveFocus,220);}
function dateKey(k){var p=String(k).split("-");if(p.length!==3)return null;var d=new Date(+p[0],+p[1]-1,+p[2]);d.setHours(0,0,0,0);return isNaN(d.getTime())?null:d;}
function pct(x,k){try{return x.b.scoreFor(k)||0;}catch(e){return 0;}}
function xpDay(x,d){var n=0;if(d&&d.t)x.t.forEach(function(t){if(d.t[t[0]])n+=Number(t[3])||0;});return n;}
function bestStreak(x){var keys=Object.keys(x.d.days).sort(function(a,b){return(dateKey(a)||0)-(dateKey(b)||0);}),best=0,n=0,prev=null;keys.forEach(function(k){var d=dateKey(k);if(!d||pct(x,k)<60){n=0;prev=d;return;}if(prev&&Math.round((d-prev)/86400000)!==1)n=0;n++;best=Math.max(best,n);prev=d;});return best;}
function updateFocus(x){var input=document.getElementById("life365FocusInput");if(!input)return;var k=x.today||"";if(lastAccount!==x.a||lastDate!==k){if(focusTimer)clearTimeout(focusTimer);input.value=(x.d.life365FocusByDate&&x.d.life365FocusByDate[k])||"";lastAccount=x.a;lastDate=k;var s=document.getElementById("life365FocusState");if(s)s.textContent="Saved for today";}}
function updateNext(x){var order=[["MORNING",["wake","phone","water","meditate"]],["DAY",["work","food","study1","study2","read"]],["NIGHT",["journal","cleanroom","sleep"]]],map={};x.t.forEach(function(t){map[t[0]]=t;});var done=(x.d.days[x.today]||{}).t||{},found=null,group="";for(var g=0;g<order.length&&!found;g++)for(var i=0;i<order[g][1].length;i++){var id=order[g][1][i];if(map[id]&&!done[id]){found=map[id];group=order[g][0];break;}}var name=document.getElementById("life365NextName"),sub=document.getElementById("life365NextGroup"),btn=document.getElementById("life365NextTaskButton");if(!name||!sub||!btn)return;if(found){name.textContent=x.b.getTaskName?x.b.getTaskName(found[0]):found[1];sub.textContent=group+" · Tap to open Tasks";btn.disabled=false;btn.classList.remove("life365-done");}else{name.textContent="All tasks completed today!";sub.textContent="Your daily checklist is complete.";btn.disabled=true;btn.classList.add("life365-done");}}
function updateLevel(x){var total=Math.max(0,Number(x.b.getXP())||0),level=Math.floor(total/200)+1,part=total%200,remaining=200-part;var e=document.getElementById("life365LevelLabel"),r=document.getElementById("life365LevelRemaining"),f=document.getElementById("life365LevelFill"),c=document.getElementById("life365LevelCaption");if(e)e.textContent="Level "+level;if(r)r.textContent=remaining+" XP remaining";if(f)f.style.width=part/2+"%";if(c)c.textContent=part+" / 200 XP · "+total+" total XP";}
function updateFlame(x){var n=document.getElementById("streak"),p=n&&n.parentElement;if(!p)return;var v=Number(x.b.getStreak())||0;p.classList.remove("life365-flame-zero","life365-flame-low","life365-flame-high");p.classList.add(v===0?"life365-flame-zero":v<7?"life365-flame-low":"life365-flame-high");}
function updateAchievements(x){var grid=document.getElementById("life365AchievementGrid");if(!grid)return;var max=bestStreak(x),perfect=Object.keys(x.d.days).some(function(k){return pct(x,k)===100;}),items=[["🔥","7-Day Streak",max>=7],["⚡","30-Day Streak",max>=30],["💎","100-Day Streak",max>=100],["👑","365-Day Streak",max>=365],["🌟","First 100% Day",perfect]];grid.textContent="";items.forEach(function(it){var box=document.createElement("div");box.className="life365-achievement"+(it[2]?" unlocked":"");var icon=document.createElement("span");icon.className="life365-achievement-icon";icon.textContent=it[0];var copy=document.createElement("span"),name=document.createElement("b"),state=document.createElement("small");copy.className="life365-achievement-copy";name.className="life365-achievement-name";name.textContent=it[1];state.className="life365-achievement-state";state.textContent=it[2]?"UNLOCKED":"LOCKED";copy.appendChild(name);copy.appendChild(state);box.appendChild(icon);box.appendChild(copy);grid.appendChild(box);});}
function updateWeek(x){var grid=document.getElementById("life365ReviewGrid");if(!grid)return;var now=new Date();now.setHours(23,59,59,999);var monday=new Date();monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);var sum=0,count=0,best=-1,bestKey="",xp=0;Object.keys(x.d.days).forEach(function(k){var d=dateKey(k),entry=x.d.days[k];if(!d||d<monday||d>now||!entry||!entry.t)return;var p=pct(x,k);sum+=p;count++;if(p>best){best=p;bestKey=k;}xp+=xpDay(x,entry)+(p===100?50:0);});var v=grid.querySelectorAll(".life365-review-value"),l=grid.querySelectorAll(".life365-review-label");if(v[0])v[0].textContent=count?Math.round(sum/count)+"%":"0%";if(v[1])v[1].textContent=count?best+"% · "+bestKey:"0%";if(v[2])v[2].textContent=xp;if(l[0])l[0].textContent="WEEK AVERAGE · "+count+" DAYS";if(l[1])l[1].textContent="BEST DAY";if(l[2])l[2].textContent="XP THIS WEEK";}
function songLabel(){var t=document.getElementById("songTitle");if(!t)return;var m=String(t.textContent).match(/Song\s*(\d+)/i);if(m)t.textContent="Song "+m[1]+" / "+(window.life365MusicCatalog||[]).length;}
function musicSetup(){if(window.life365MusicInstalled)return;var audio=document.getElementById("musicAudio");if(!audio)return;window.life365MusicInstalled=true;window.life365MusicCatalog=[{title:"Song 1",file:"AUD-20261223-WA0001.mp3"},{title:"Song 2",file:"AUD-20261223-WA0002.mp3"}];/* Add future song objects one per line, maximum 100. */var nx=window.musicNext,pr=window.musicPrevious,play=window.musicPlay;function select(fn){if(!fn)return;window.musicPlay=function(){return Promise.resolve();};try{fn();}finally{window.musicPlay=play;}songLabel();}if(nx)window.musicNext=function(){select(nx);};if(pr)window.musicPrevious=function(){select(pr);};songLabel();}
function update(){ensure();musicSetup();var x=ctx();if(!x){if(activeAccount){activeAccount=null;var i=document.getElementById("life365FocusInput");if(i)i.value="";}return;}if(activeAccount!==x.a){activeAccount=x.a;try{if(x.d.premiumThemeMigrated!==true&&x.b.migratePremiumThemeOnce)x.b.migratePremiumThemeOnce();}catch(e){}}updateFocus(x);updateNext(x);updateLevel(x);updateFlame(x);updateAchievements(x);updateWeek(x);if(window.currentPage==="music")songLabel();}
var render=window.render;if(render&&!window.life365RenderWrapped){window.life365RenderWrapped=true;window.render=function(){var r=render.apply(this,arguments);try{update();}catch(e){}return r;};}
var tick=window.tick;if(tick&&!window.life365TickWrapped){window.life365TickWrapped=true;window.tick=function(){var r=tick.apply(this,arguments);setTimeout(function(){try{update();}catch(e){}},0);return r;};}
var show=window.showPage;if(show&&!window.life365ShowWrapped){window.life365ShowWrapped=true;window.showPage=function(n){var r=show.apply(this,arguments);if(n==="music")setTimeout(songLabel,0);return r;};}
var list=document.getElementById("list");if(list&&window.MutationObserver){var ob=new MutationObserver(function(){try{update();}catch(e){}});ob.observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});}
update();setInterval(function(){try{update();}catch(e){}},1200);
})();
