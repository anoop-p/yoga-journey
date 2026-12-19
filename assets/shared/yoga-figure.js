/* yoga-figure.js - small animated stick-figure engine for the practical (SEC-6) pages.
   Poses are written as angles (degrees, 0 = facing right, 90 = up) and solved with
   two-bone IK, so limb lengths stay correct while a figure moves between steps.
   Drawn by Claude, not traced from photos. */
(function(){
'use strict';
var NS='http://www.w3.org/2000/svg';
var L={torso:49,neck:6,head:11,ua:29,fa:25,th:46,sh:44,foot:16,hw:11,sw:19};
var ARM=L.ua+L.fa, LEG=L.th+L.sh;
var D2R=Math.PI/180;
function dir(a){return [Math.cos(a*D2R),Math.sin(a*D2R)];}
function add(p,q){return [p[0]+q[0],p[1]+q[1]];}
function mul(v,s){return [v[0]*s,v[1]*s];}
function lerp(a,b,t){return a+(b-a)*t;}
function lerpArr(a,b,t){var o=[];for(var i=0;i<a.length;i++)o.push(lerp(a[i],b[i],t));return o;}

var BASE={x:0,t:90,n:null,a:[-90,0.96,-1],b:null,l:[-90,1,1],m:null,fa:null,fb:null,bel:null,chest:null,hl:null,tw:0,fc:null};

function norm(p){
  var q={};for(var k in BASE)q[k]=(p&&p[k]!==undefined)?p[k]:BASE[k];
  if(q.n===null)q.n=q.t;
  if(!q.b)q.b=q.a; if(!q.m)q.m=q.l;
  return q;
}
function ik(root,ang,frac,k,L1,L2){
  var len=Math.min(frac,1)*(L1+L2), u=dir(ang), d=Math.max(len,0.001);
  var a=(L1*L1-L2*L2+d*d)/(2*d), h=Math.sqrt(Math.max(0,L1*L1-a*a));
  var perp=[-u[1],u[0]];
  var joint=add(add(root,mul(u,a)),mul(perp,h*k));
  return {j:joint,e:add(root,mul(u,len)),ang:ang};
}
/* Solve a normalised pose into joint coordinates (world, y up, hip at x,0 before grounding) */
function solve(p,view){
  var hip=[p.x,0], tr=dir(p.t), sh=add(hip,mul(tr,L.torso));
  var front=view==='front', hw=front?L.hw:0, swv=front?L.sw:0;
  var twc=Math.cos(p.tw*D2R);
  var perp=dir(p.t-90); // shoulder line direction
  var sR=add(sh,mul(perp,swv*twc)), sL=add(sh,mul(perp,-swv*twc));
  var hR=add(hip,[hw,0]), hL=add(hip,[-hw,0]);
  var head=add(sh,mul(dir(p.n),L.neck+L.head));
  var armN=ik(sR,p.a[0],p.a[1],p.a[2],L.ua,L.fa);
  var armF=ik(sL,p.b[0],p.b[1],p.b[2],L.ua,L.fa);
  var legN=ik(hR,p.l[0],p.l[1],p.l[2],L.th,L.sh);
  var legF=ik(hL,p.m[0],p.m[1],p.m[2],L.th,L.sh);
  function toe(leg,fo,far){var ang=(fo===null||fo===undefined)?(front?(far?185:-5):leg.ang+68):fo;return add(leg.e,mul(dir(ang),L.foot));}
  var R={hip:hip,sh:sh,sR:sR,sL:sL,hR:hR,hL:hL,head:head,
    aN:armN,aF:armF,lN:legN,lF:legF,tN:toe(legN,p.fa,0),tF:toe(legF,p.fb,1),p:p,view:view};
  // grounding: lowest point sits on the floor
  var ys=[hip[1]-8,head[1]-L.head,armN.e[1]-4,armF.e[1]-4,legN.j[1]-4,legF.j[1]-4,legN.e[1]-3,legF.e[1]-3,R.tN[1]-3,R.tF[1]-3,sh[1]-7];
  var lo=Math.min.apply(null,ys);
  R.dy=-lo;
  return R;
}
function fitScale(steps,view){var mnx=1e9,mxx=-1e9,mxh=0;steps.forEach(function(st){var R=solve(norm(st.p),view),b=bbox(R);mnx=Math.min(mnx,b.mn);mxx=Math.max(mxx,b.mx);mxh=Math.max(mxh,b.top);});
  var w=Math.max(mxx-mnx,1),h=Math.max(mxh,1);return Math.max(0.6,Math.min(1.15,300/w,176/h));}
function bbox(R){
  var pts=[R.hip,R.sh,R.head,R.aN.e,R.aF.e,R.lN.e,R.lF.e,R.tN,R.tF,R.lN.j,R.lF.j,R.aN.j,R.aF.j,R.sR,R.sL,R.hR,R.hL];
  var mn=1e9,mx=-1e9,top=-1e9;
  pts.forEach(function(q){mn=Math.min(mn,q[0]);mx=Math.max(mx,q[0]);top=Math.max(top,q[1]);});
  return {mn:mn-12,mx:mx+12,top:top+R.dy+12};
}
function el(n,attrs,parent){var e=document.createElementNS(NS,n);for(var k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e;}

/* ---- Figure: builds the SVG parts once, update(pose) repositions them ---- */
function Figure(svg,view,cx,S){
  this.view=view;this.cx=cx;this.G=196;this.S=S||0.85;svg.style.setProperty('--sk',(this.S/0.85).toFixed(3)); // ground y in svg px, scale
  var g=el('g',{},svg);this.g=g;
  this.far=el('g',{'class':'yf-far'},g);
  this.torsoG=el('g',{'class':'yf-near'},g);
  this.near=el('g',{'class':'yf-near'},g);
  this.fx=el('g',{},g);
  var self=this;
  function seg(parent,cls){return el('polyline',{'class':cls||'yf-limb',points:'0,0 0,0 0,0'},parent);}
  this.farArm=seg(this.far,'yf-arm');this.farLeg=seg(this.far);this.farFoot=seg(this.far,'yf-foot');
  this.farHand=el('circle',{r:4,'class':'yf-hand'},this.far);
  this.torso=el('line',{'class':'yf-torso'},this.torsoG);
  this.belly=el('circle',{r:9,'class':'yf-breath'},this.torsoG);
  this.chestC=el('circle',{r:9,'class':'yf-breath'},this.torsoG);
  this.hipC=el('circle',{r:7,'class':'yf-joint'},this.torsoG);
  this.head=el('circle',{r:L.head,'class':'yf-head'},this.torsoG);
  this.eye=el('circle',{r:1.8,'class':'yf-eye'},this.torsoG);
  this.nearLeg=seg(this.near);this.nearFoot=seg(this.near,'yf-foot');this.nearArm=seg(this.near,'yf-arm');
  this.nearHand=el('circle',{r:4,'class':'yf-hand'},this.near);
  this.shl=el('line',{'class':'yf-limb'},this.torsoG);this.hipl=el('line',{'class':'yf-limb'},this.torsoG);
  this.anch={};this.anchG=el('g',{},g);
  this.hlC=[];
  for(var i=0;i<2;i++)this.hlC.push(el('circle',{r:0,'class':'yf-hl'},this.fx));
  this.self=self;
}
Figure.prototype.update=function(pose){
  var p=norm(pose),R=solve(p,this.view),G=this.G,cx=this.cx,dy=R.dy,S=this.S;
  function P(q){return (cx+q[0]*S).toFixed(1)+','+(G-(q[1]+dy)*S).toFixed(1);}
  function X(q){return cx+q[0]*S;}function Y(q){return G-(q[1]+dy)*S;}
  var f=this.view==='front';
  function limb(node,root,leg){node.setAttribute('points',P(root)+' '+P(leg.j)+' '+P(leg.e));}
  limb(this.nearArm,R.sR,R.aN);limb(this.farArm,R.sL,R.aF);
  limb(this.nearLeg,R.hR,R.lN);limb(this.farLeg,R.hL,R.lF);
  this.nearFoot.setAttribute('points',P(R.lN.e)+' '+P(R.tN));
  this.farFoot.setAttribute('points',P(R.lF.e)+' '+P(R.tF));
  this.nearHand.setAttribute('cx',X(R.aN.e));this.nearHand.setAttribute('cy',Y(R.aN.e));
  this.farHand.setAttribute('cx',X(R.aF.e));this.farHand.setAttribute('cy',Y(R.aF.e));
  this.torso.setAttribute('x1',X(R.hip));this.torso.setAttribute('y1',Y(R.hip));
  this.torso.setAttribute('x2',X(R.sh));this.torso.setAttribute('y2',Y(R.sh));
  this.hipC.setAttribute('cx',X(R.hip));this.hipC.setAttribute('cy',Y(R.hip));
  this.head.setAttribute('cx',X(R.head));this.head.setAttribute('cy',Y(R.head));this.head.setAttribute('r',L.head*S);
  var fa=dir(p.fc===null?p.n-90:p.fc),ex=R.head[0]+fa[0]*(f?0:6)+0,ey=R.head[1]+fa[1]*(f?0:6)+ (f?2:0);
  this.eye.setAttribute('cx',X([ex,0]));this.eye.setAttribute('cy',Y([0,ey]));
  this.eye.setAttribute('r',f?0:1.8);
  this.shl.setAttribute('visibility',f?'visible':'hidden');this.hipl.setAttribute('visibility',f?'visible':'hidden');
  if(f){this.shl.setAttribute('x1',X(R.sL));this.shl.setAttribute('y1',Y(R.sL));this.shl.setAttribute('x2',X(R.sR));this.shl.setAttribute('y2',Y(R.sR));
        this.hipl.setAttribute('x1',X(R.hL));this.hipl.setAttribute('y1',Y(R.hL));this.hipl.setAttribute('x2',X(R.hR));this.hipl.setAttribute('y2',Y(R.hR));}
  else{this.shl.setAttribute('x2',0);this.shl.setAttribute('y2',0);this.shl.setAttribute('x1',0);this.shl.setAttribute('y1',0);
       this.hipl.setAttribute('x2',0);this.hipl.setAttribute('y2',0);this.hipl.setAttribute('x1',0);this.hipl.setAttribute('y1',0);}
  // breath overlays (side view only)
  var nrm=dir(p.t-90), tv=[R.sh[0]-R.hip[0],R.sh[1]-R.hip[1]];
  function at(fr,off){return [R.hip[0]+tv[0]*fr+nrm[0]*off,R.hip[1]+tv[1]*fr+nrm[1]*off];}
  var bp=at(0.35,7),cp=at(0.8,7);
  this.belly.setAttribute('cx',X(bp));this.belly.setAttribute('cy',Y(bp));this.belly.setAttribute('r',(p.bel===null||f)?0:Math.max(0,(8+p.bel*8)*S));
  this.chestC.setAttribute('cx',X(cp));this.chestC.setAttribute('cy',Y(cp));this.chestC.setAttribute('r',(p.chest===null||f)?0:Math.max(0,(8+p.chest*7)*S));
  var spots={belly:at(0.35,4),chest:at(0.8,4),throat:add(R.sh,mul(dir(p.n),5)),perineum:R.hip,brow:add(R.head,mul(dir(p.n),3)),nose:add(R.head,mul(dir(p.n-90),f?0:6))};
  for(var i=0;i<2;i++){var h=p.hl&&p.hl[i];if(h){var s=spots[h]||R.hip;this.hlC[i].setAttribute('cx',X(s));this.hlC[i].setAttribute('cy',Y(s));this.hlC[i].setAttribute('r',13*S);}else this.hlC[i].setAttribute('r',0);}
  var A=this.anch;
  function mv(k,q){if(A[k])A[k].setAttribute('transform','translate('+X(q).toFixed(1)+' '+Y(q).toFixed(1)+')');}
  mv('head',R.head);mv('hand',R.aN.e);mv('hip',R.hip);mv('belly',at(0.35,4));mv('chest',at(0.8,4));mv('foot',R.tN);
  return R;
};

/* ---- mount: figure + controls + step list ---- */
var uid=0;
function mount(host,spec){
  var view=spec.view||'side', steps=spec.steps, noFig=!!spec.noFig;
  var norms=steps.map(function(s){return norm(s.p);});
  var cx=170,SC=0.85;
  if(!noFig){SC=fitScale(steps,view);var mn=1e9,mx=-1e9;norms.forEach(function(p){var b=bbox(solve(p,view));mn=Math.min(mn,b.mn);mx=Math.max(mx,b.mx);});cx=170-((mn+mx)/2)*SC;}
  var W=340,H=215;
  var wrap=document.createElement('div');wrap.className='yf';
  var svg=el('svg',{viewBox:spec.vb||('0 0 '+W+' '+H),'class':'yf-svg',role:'img','aria-label':spec.label||'Animated figure'});
  if(!noFig){
    el('line',{x1:10,y1:196,x2:W-10,y2:196,'class':'yf-floor'},svg);
    el('rect',{x:30,y:197,width:W-60,height:5,rx:2,'class':'yf-mat'},svg);}
  var scene=null;
  if(spec.scene){scene=el('g',{},svg);scene.innerHTML=spec.scene;}
  var fig=null;
  if(!noFig){fig=new Figure(svg,view,cx,SC);
    if(spec.at){for(var k in spec.at){var ag=el('g',{'class':'yf-anchor'},fig.anchG);ag.innerHTML=spec.at[k];fig.anch[k]=ag;}}}
  var cap=document.createElement('div');cap.className='yf-cap';
  var ctl=document.createElement('div');ctl.className='yf-ctl';
  ctl.innerHTML='<button type="button" data-a="prev" aria-label="Previous step">&#9664;</button><button type="button" data-a="play" aria-label="Play or pause">&#10074;&#10074;</button><button type="button" data-a="next" aria-label="Next step">&#9654;</button><span class="yf-n"></span>';
  wrap.appendChild(svg);wrap.appendChild(cap);wrap.appendChild(ctl);host.appendChild(wrap);
  var nEl=ctl.querySelector('.yf-n'),playBtn=ctl.querySelector('[data-a=play]');
  var idx=0,from=norms[0],to=norms[0],t0=0,playing=true,moving=false,holdUntil=0,reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce)playing=false;
  var cur=norms[0],TRANS=spec.noFig?500:900,HOLD=spec.hold||1900;
  function toggles(){
    var els=svg.querySelectorAll('[data-s]');
    for(var i=0;i<els.length;i++){var ss=(' '+els[i].getAttribute('data-s')+' ');els[i].style.display=(ss.indexOf(' '+(idx+1)+' ')>=0||ss.indexOf(' all ')>=0)?'':'none';}}
  function setCaption(){cap.innerHTML='<b>'+(idx+1)+'.</b> '+(steps[idx].c||'');nEl.textContent=(idx+1)+' / '+steps.length;toggles();
    if(spec.onStep)spec.onStep(idx);}
  function blend(a,b,t){
    var o={};for(var k in a){
      if(Array.isArray(a[k])&&Array.isArray(b[k]))o[k]=lerpArr(a[k],b[k],t);
      else if(typeof a[k]==='number'&&typeof b[k]==='number')o[k]=lerp(a[k],b[k],t);
      else if(a[k]===null&&typeof b[k]==='number')o[k]=t<0.5?null:b[k];
      else o[k]=t<0.5?a[k]:b[k];}
    return o;}
  function draw(){if(fig)fig.update(cur);}
  function go(i,instant){idx=(i+steps.length)%steps.length;from=cur;to=norms[idx];t0=performance.now();moving=!instant&&!noFig;setCaption();if(instant||noFig){cur=to;draw();}holdUntil=0;}
  function tick(now){
    if(moving){var t=Math.min(1,(now-t0)/TRANS),e=t*t*(3-2*t);cur=blend(from,to,e);draw();
      if(t>=1){moving=false;cur=to;holdUntil=now+HOLD;}}
    else if(playing&&steps.length>1){if(!holdUntil)holdUntil=now+HOLD;if(now>=holdUntil)go(idx+1);}}
  ctl.addEventListener('click',function(e){var a=e.target.getAttribute&&e.target.getAttribute('data-a');if(!a)return;
    if(a==='prev'){playing=false;go(idx-1);}
    if(a==='next'){playing=false;go(idx+1);}
    if(a==='play'){playing=!playing;holdUntil=0;}
    playBtn.innerHTML=playing?'&#10074;&#10074;':'&#9654;';});
  playBtn.innerHTML=playing?'&#10074;&#10074;':'&#9654;';
  draw();setCaption();
  var visible=true;
  if('IntersectionObserver' in window){new IntersectionObserver(function(es){visible=es[0].isIntersecting;}).observe(wrap);}
  function loop(now){if(visible)tick(now);requestAnimationFrame(loop);}
  requestAnimationFrame(loop);
  return {go:function(i){playing=false;playBtn.innerHTML='&#9654;';go(i);},fig:fig,steps:steps};
}
function centerOf(steps,view){var mn=1e9,mx=-1e9;steps.forEach(function(s){var b=bbox(solve(norm(s.p),view));mn=Math.min(mn,b.mn);mx=Math.max(mx,b.mx);});return 170-((mn+mx)/2)*fitScale(steps,view);}
window.YF={mount:mount,solve:solve,norm:norm,Figure:Figure,centerOf:centerOf,fitScale:fitScale};
})();
