import {patterns,samplePattern} from './patterns.js';
import {camera,initialView} from './view.js';
import {gpuRenderer} from './gpu.js';
import {canvasRenderer} from './fallback.js';
import {CubeLink,packet} from './link.js';

const $=id=>document.getElementById(id);
const scene=$('scene'), dialog=$('linkDialog'), spin=$('orbit');
const viewState={...initialView}, pointers=new Map();
const order=[7,0,1,2,3,4,5,6], buttons=[], pixels=[];
const sample=new Float32Array(108);
const frame=new Uint8Array(81), candidate=new Uint8Array(81);
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let auto=false, mode=7, elapsed=0, selected=0;
let dx=0,dy=0,lastMove=0, lastTime=null,lastSample=-Infinity;
let canvas, renderer, view, dirty=true, recolor=true, raf=0, gpuActive=false;
let scale=1, reserve=0, lastSend=-Infinity, isolated=false;

function wake() {
  if(!raf && !document.hidden) raf=requestAnimationFrame(tick);
}
function changeCamera() {view=null;dirty=true;wake();}
function changeColors() {recolor=true;wake();}

const serialAvailable=!!navigator.serial?.requestPort;
const link=new CubeLink((state,msg)=>{
  const connected=state==='connected';
  $('hardware').classList.toggle('active',connected);
  $('connect').disabled=state==='connecting'||!serialAvailable;
  $('connect').textContent=connected?'Déconnecter':'Choisir le port';
  $('serialStatus').textContent=msg || ({connected:'Port ouvert',connecting:'Connexion…',disconnected:'Hors connexion'})[state];
  if(connected) {link.send(frame);lastSend=performance.now();}
  wake();
});
$('serialStatus').textContent=serialAvailable?'Hors connexion':'Web Serial indisponible. Tu peux exporter la trame.';
$('connect').disabled=!serialAvailable;
$('connect').onclick=()=>link.state==='connected'?link.disconnect():link.connect();
$('hardware').onclick=()=>{dialog.showModal();updateInspector();};
$('close').onclick=()=>dialog.close();
function isolate(on) {
  isolated=on;
  $('test').setAttribute('aria-pressed',on);
  $('test').textContent=on?'Rétablir':'Isoler la LED';
  $('testInfo').hidden=!on;
  $('hold').disabled=on;
  changeColors();
}
$('test').onclick=()=>isolate(!isolated);
dialog.onclose=()=>{if(isolated)isolate(false);};
dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
};
for (let y=0;y<3;y++) {
  const group=document.createElement('div');
  group.className='layer';
  const caption=document.createElement('span');
  caption.textContent=['Bas','Milieu','Haut'][y];
  const grid=document.createElement('div');
  grid.className='pixels';
  group.append(caption,grid);$('layers').append(group);
  for(let i=y*9;i<(y+1)*9;i++) {
    const b=document.createElement('button');
    b.setAttribute('aria-label','LED '+i+' · '+caption.textContent);
    b.onclick=()=>{selected=i;if(isolated)changeColors();else updateInspector();};
    pixels.push(b);grid.append(b);
  }
}
function updateInspector() {
  for(let i=0;i<27;i++) {
    const j=i*3;
    pixels[i].style.setProperty('--rgb','rgb('+frame[j]+','+frame[j+1]+','+frame[j+2]+')');
    pixels[i].setAttribute('aria-pressed',i===selected);
  }
  $('address').textContent='LED '+selected+' ('+selected%3+', '+Math.floor(selected/9)+', '+Math.floor(selected/3)%3+')';
  $('color').textContent='RVB '+frame.slice(selected*3,selected*3+3).join(' ');
}
$('save').onclick=()=>{
  const url=URL.createObjectURL(new Blob([packet(frame,0)],{type:'application/octet-stream'}));
  const a=document.createElement('a');
  a.href=url;a.download='RGB3-'+(isolated?'LED-'+selected:(mode+1))+'-'+Math.round(elapsed*1000)+'.bin';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
};

// Small, static LED matrices identify each preset without extra animation loops.
function preview(c,m) {
  const ctx=c.getContext('2d');
  const {width:w,height:h}=c;
  ctx.clearRect(0,0,w,h);
  const dx=w/7.24,dy=h/3.28,r=Math.min(dx,dy)*.265;
  const aurora=['#00e1d5','#0ae7ff','#2292ff','#6066ff','#a75bff','#e73eff','#ff389f'];
  const rainbow=['#ff3453','#ff932d','#ffed3f','#19e978','#13ebff','#336fff','#bf43ff'];
  for(let y=0;y<3;y++)for(let x=0;x<7;x++) {
    const i=x+7*y;
    let color;
    switch(m){
      case 7:color=aurora[x];break;
      case 0:color=rainbow[x];break;
      case 1:color=i===10?'#ffab24':null;break;
      case 2:color=['#1772ef','#19aaff','#8be0ff'][x];break;
      case 3:color=([0,2,5,6,8,9,11,13,14,16,18,19,20].includes(i))?rainbow[(i*5+Math.floor(i/7)+2)%7]:null;break;
      case 4:color=({1:'#ffd5ff',4:'#d090eb',8:'#664279',10:'#ffddff',13:'#fffafa',14:'#ca65ff',16:'#613e77',18:'#ca58ef',19:'#774289',20:'#ffebff'})[i];break;
      case 5:color=['#17eddb','#706bff','#ff3bbc'][y];break;
      case 6:color=(y===1?(x===0||x===6):(x>0&&x<6))?aurora[x]:null;break;
    }
    const a=(x+.62)*dx,b=(y+.64)*dy;
    if(color) {
      const light=ctx.createRadialGradient(a,b,0,a,b,r*2.4);
      light.addColorStop(0,color+'d8');light.addColorStop(.46,color+'41');light.addColorStop(1,color+'00');
      ctx.fillStyle=light;ctx.fillRect(a-r*3.1,b-r*3.1,r*6.2,r*6.2);
      const dot=ctx.createRadialGradient(a-r*.2,b-r*.24,0,a,b,r);
      dot.addColorStop(0,'#ffffffd0');dot.addColorStop(.65,color);dot.addColorStop(1,color+'bf');
      ctx.fillStyle=dot;
    } else ctx.fillStyle='#343a46';
    ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fill();
  }
}
const previews=new ResizeObserver(entries=>{
  for(const {target:c,contentRect:b} of entries) {
    c.width=Math.max(1,Math.round(b.width*2)); c.height=Math.max(1,Math.round(b.height*2));
    preview(c,Number(c.dataset.mode));
  }
});
for(const m of order) {
  const b=document.createElement('button'), c=document.createElement('canvas'), label=document.createElement('span');
  b.className='preset'; c.dataset.mode=m;c.setAttribute('aria-hidden','true');
  label.textContent=patterns[m].name;
  b.title=label.textContent+' ('+(m+1)+')';
  b.setAttribute('aria-keyshortcuts',String(m+1));
  b.onclick=()=>choose(m);
  b.append(c,label);$('presets').append(b);buttons[m]=b;previews.observe(c);
}
function choose(m) {
  mode=m;elapsed=0;
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',m===i));
  changeColors();
}
function step(n) {choose(order[(order.indexOf(mode)+order.length+n)%order.length]);}
$('next').onclick=()=>step(1);
$('prev').onclick=()=>step(-1);
function play(value) {
  playing=value;
  const label=value?'Pause':'Lecture';
  $('play').setAttribute('aria-label',label);
  $('play').title=label+' (espace)';
  $('hold').textContent=label;
  $('playGlyph').setAttribute('d',value?'M6 5h4v14H6zM14 5h4v14h-4z':'M6 4L20 12 6 20Z');
  lastTime=null;wake();
}
$('play').onclick=$('hold').onclick=()=>play(!playing);
for(const id of ['speed','intensity','halo']) {
  const el=$(id);
  el.oninput=()=>{
    const v=Number(el.value);
    el.style.setProperty('--filled',100*(v-el.min)/(el.max-el.min)+'%');
    const label=id==='speed'?v.toFixed(1).replace('.',',')+'×':v+' %';
    el.previousElementSibling.value=label;
    el.setAttribute('aria-valuetext',label);
    if(id==='intensity') changeColors();
    if(id==='halo') {dirty=true;wake();}
  };
  el.oninput();
}

function orbit(enabled) {
  auto=enabled;
  spin.setAttribute('aria-pressed',enabled);
  dx=dy=0;wake();
}
spin.onclick=()=>orbit(!auto);
function resetView() {
  orbit(false);Object.assign(viewState,initialView);changeCamera();
}
$('reset').onclick=resetView;
function rotate(h,v) {
  viewState.yaw-=h;
  viewState.pitch=clamp(viewState.pitch+v,.045,1.53);
  changeCamera();
}
function zoom(factor) {viewState.zoom=clamp(viewState.zoom*factor,.58,1.85);changeCamera();}
function spread(){
  const [a,b]=pointers.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}
scene.onpointerdown=e=>{
  if(e.button!==0)return;
  orbit(false);scene.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});lastMove=e.timeStamp;
};
scene.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  const old=pointers.get(e.pointerId),gap=pointers.size>1?spread():0;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(gap) {zoom(spread()/gap);dx=dy=0;}
  else {
    const gain=3.4/Math.min(scene.clientWidth,scene.clientHeight);
    const u=(e.clientX-old.x)*gain,v=(e.clientY-old.y)*gain;
    rotate(u,v);
    const dt=Math.max(12,e.timeStamp-lastMove)/1000;
    dx=clamp(u/dt,-3,3);dy=clamp(v/dt,-2,2);
  }
  lastMove=e.timeStamp;
};
scene.onlostpointercapture=e=>{
  pointers.delete(e.pointerId);
  if(e.timeStamp-lastMove>85)dx=dy=0;
  wake();
};
scene.onpointercancel=()=>{dx=dy=0;};
scene.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012));};
scene.ondblclick=resetView;
const focusBtn=$('full');
function focusMode(on) {
  document.body.classList.toggle('focus',on);
  focusBtn.setAttribute('aria-label',focusBtn.title=on?'Quitter le plein écran':'Plein écran');
  focusBtn.querySelector('path').setAttribute('d',on?'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6');
}
focusBtn.onclick=()=>{
  const on=!document.body.classList.contains('focus');
  focusMode(on);
  if(on)document.documentElement.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
};
document.addEventListener('fullscreenchange',()=>focusMode(!!document.fullscreenElement));
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||dialog.open)return;
  const key=e.key;
  if(key==='Escape' && document.body.classList.contains('focus')) {focusBtn.click();return;}
  if(key===' ' && !e.repeat && !e.target.closest('button,a')) {e.preventDefault();play(!playing);}
  if(/^[1-8]$/.test(key))choose(Number(key)-1);
  if(key.toLowerCase()==='r')resetView();
  if(e.target.matches('input'))return;
  if(key==='+'||key==='=')zoom(1.1);
  if(key==='-')zoom(1/1.1);
  if(key.startsWith('Arrow')) {
    e.preventDefault();orbit(false);
    rotate(({ArrowLeft:-.1,ArrowRight:.1})[key]||0,({ArrowUp:.08,ArrowDown:-.08})[key]||0);
  }
});

function resize() {
  if(!canvas)return;
  const w=Math.max(1,scene.clientWidth),h=Math.max(1,scene.clientHeight);
  scale=Math.min(devicePixelRatio||1,2,Math.sqrt((gpuActive?2400000:1400000)/(w*h)));
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  reserve=(h-document.querySelector('.transport').offsetTop)*scale;
  changeCamera();
}
new ResizeObserver(resize).observe(scene);
window.addEventListener('resize',resize);
function install(node,driver,gpu) {
  renderer?.dispose();
  canvas=node; renderer=driver; gpuActive=gpu;
  scene.replaceChildren(node);resize();
  $('backend').textContent=gpu?'WebGPU':'Canvas 2D';
  $('backend').title=gpu?'Rendu WebGPU actif':'Rendu de secours sans WebGPU';
  $('backend').classList.add('ready');
}
function fallback(reason) {
  if(reason)console.warn('Rendu de secours :',reason);
  const node=document.createElement('canvas');
  install(node,canvasRenderer(node),false);
}

function tick(now) {
  raf=0;
  const delta=lastTime==null?0:Math.min(.12,(now-lastTime)/1000);
  lastTime=now;
  if(playing&&!isolated) elapsed+=delta*Number($('speed').value);
  if(auto)rotate(-delta*.26,0);
  if(!pointers.size && Math.abs(dx)+Math.abs(dy)>.004) {
    rotate(delta*dx,delta*dy);
    const damp=Math.exp(-5.5*delta);
    dx*=damp;dy*=damp;
  }
  const connected=link.state==='connected';
  const interval=(connected||!gpuActive)?1000/30:1000/60;
  const update=recolor || (playing && !isolated && mode!==1 && now-lastSample>=interval-1);
  if(update||dirty) {
    if(!view)view=camera(canvas.width,canvas.height,reserve,viewState);
    if(update) {
      samplePattern(sample,isolated?1:mode,elapsed,isolated?selected:0);
      const gain=Number($('intensity').value)*2.55;
      for(let i=0;i<81;i++) candidate[i]=Math.round(sample[i+Math.floor(i/3)]*gain);
    }
    try {
      const accepted=renderer.draw(view,update?candidate:frame,Number($('halo').value)/100);
      if(accepted!==false) {
        dirty=false;
        if(update) {
          lastSample=now;frame.set(candidate);recolor=false;
          if(dialog.open)updateInspector();
          if(connected){link.send(frame);lastSend=now;}
        }
      }
    } catch(e) {
      if(gpuActive)fallback(e);
      else throw e;
    }
  }
  // Resend a held frame periodically for receivers which reboot on port open.
  if(connected && now-lastSend>500) {link.send(frame);lastSend=now;}
  if((playing && !isolated && mode!==1)||auto||dirty||recolor||connected||
    (!pointers.size && Math.abs(dx)+Math.abs(dy)>.004))wake();
  else lastTime=null;
}
document.addEventListener('visibilitychange',()=>{
  lastTime=null;
  if(document.hidden){cancelAnimationFrame(raf);raf=0;}
  else {dirty=true;wake();}
});
play(playing);choose(7);
fallback();
if(navigator.gpu) {
  const target=document.createElement('canvas');
  let failed=false;
  gpuRenderer(target,reason=>{
    failed=true;
    if(canvas===target)fallback(reason);
  }).then(device=>{
    if(failed)device.dispose();
    else install(target,device,true);
  }).catch(error=>console.warn('WebGPU indisponible.',error));
}
