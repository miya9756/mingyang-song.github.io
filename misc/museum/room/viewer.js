// The drawing doubles as a still print while the relief and shaders load.
const $=id=>document.getElementById(id);
const panel=document.querySelector('.illustration'),stage=panel.querySelector('.stage');
const canvas=$('gl'),poster=$('poster'),statusEl=$('status'),printView=$('print-view');
const toolbar=panel.querySelector('.transport'),rail=panel.querySelector('.rail');
const labelEl=$('label'),resetBtn=$('reset'),backendEl=$('backend');
const lightBtn=$('relight'),lightBar=$('light-bar'),lift=$('lift');
const pauseBtn=$('pause'),expandBtn=$('expand');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const tip=labelEl.textContent;
const lilyPlate=panel.dataset.plate==='lilies';

let renderer,artwork,observer,ready=false,visible=true,paused=reduced.matches;
let frameId=0,previous=0,drag=null,tilted=false,movingLight=false;
let lampX=-.15,lampY=.7;

function requestDraw(){
  if(ready && visible && !frameId && !document.hidden && !printView?.open)
    frameId=requestAnimationFrame(frame);
}
function frame(now){
  frameId=0;
  if(!ready || !visible || document.hidden || printView?.open){previous=0;return;}
  const dt=previous?Math.min(.05,Math.max(0,(now-previous)/1000)):0;
  previous=now;
  try{
    const rippling=artwork.draw(renderer,dt,reduced.matches&&paused,paused);
    if(!paused || rippling)requestDraw();
    else previous=0;
  }catch(error){stillPrint(error);}
}
function resize(){
  if(!ready)return;
  const {width,height}=stage.getBoundingClientRect();
  if(width<1||height<1)return;
  const ratio=Math.max(devicePixelRatio||1,Math.min(1.75,1200/width));
  renderer.setPixelRatio(Math.min(ratio,2,Math.sqrt(2600000/(width*height))));
  renderer.setSize(width,height,false);
  requestDraw();
}
function stillPrint(error){
  ready=false;
  cancelAnimationFrame(frameId);
  frameId=0;
  observer?.disconnect();
  panel.classList.remove('lighting');
  if(panel.classList.contains('expanded'))collapse();
  if(document.fullscreenElement===panel)document.exitFullscreen().catch(()=>{});
  poster.hidden=false;
  canvas.hidden=toolbar.hidden=lightBar.hidden=rail.hidden=statusEl.hidden=true;
  backendEl.textContent='Still illustration';
  backendEl.hidden=false;
  console.warn('Showing the still illustration',error);
}

function moveSource(x,y){
  lampX=Math.min(1,Math.max(-1,x));
  lampY=Math.min(1,Math.max(-1,y));
  artwork.moveLight(lampX,lampY,Number(lift.value)/100);
  resetBtn.disabled=false;
  requestDraw();
}
function lightMode(enabled){
  movingLight=enabled;
  lightBar.hidden=!enabled;
  lightBtn.setAttribute('aria-pressed',String(enabled));
  panel.classList.toggle('lighting',enabled);
  const lightTip=matchMedia('(max-width: 580px), (pointer: coarse)').matches?'Drag to move the light':'Arrow keys move the light · 0 resets the view';
  labelEl.textContent=enabled?lightTip:tip;
}
function restoreLight(){
  lightMode(false);
  lampX=-.15;lampY=.7;lift.value='41';
  artwork.restoreLight();
  resetBtn.disabled=!tilted;
  requestDraw();
}
function resetView(){
  tilted=false;
  artwork.reset();
  restoreLight();
  canvas.focus({preventScroll:true});
}
function tilt(x,y){
  artwork.turn(x,y);
  tilted=true;
  resetBtn.disabled=false;
  requestDraw();
}
lightBtn.addEventListener('click',()=>{
  lightMode(!movingLight);
  if(movingLight)moveSource(lampX,lampY);
  canvas.focus({preventScroll:true});
});
lift.addEventListener('input',()=>moveSource(lampX,lampY));
$('restore-light').addEventListener('click',()=>{restoreLight();lightBtn.focus({preventScroll:true});});
resetBtn.addEventListener('click',resetView);

function setPaused(value){
  paused=value;
  previous=0;
  pauseBtn.querySelector('path').setAttribute('d',paused?'M6 4 15 10 6 16Z':'M7 4v12M13 4v12');
  pauseBtn.querySelector('span').textContent=paused?'Play':'Pause';
  pauseBtn.title=paused?'Play animation':'Pause animation';
  pauseBtn.setAttribute('aria-label',pauseBtn.title);
  requestDraw();
}
pauseBtn.addEventListener('click',()=>setPaused(!paused));
reduced.addEventListener('change',()=>setPaused(reduced.matches));
// Some embedded browsers allow the canvas but deny native full screen.
function syncScreen(){
  const expanded=panel.classList.contains('expanded');
  const full=expanded || document.fullscreenElement===panel;
  for(const el of document.querySelectorAll('.masthead,.exhibit,.catalogue,.notes,footer'))el.inert=expanded;
  expandBtn.title=full?'Exit full screen':'Full screen';
  expandBtn.setAttribute('aria-label',expandBtn.title);
  expandBtn.querySelector('span').textContent=expandBtn.title;
  expandBtn.querySelector('path').setAttribute('d',full?'M3 8h5V3M12 3v5h5M17 12h-5v5M8 17v-5H3':'M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5');
  resize();
}
function collapse(){
  panel.classList.remove('expanded');
  syncScreen();
}
expandBtn.hidden=false;
expandBtn.addEventListener('click',async()=>{
  if(panel.classList.contains('expanded'))return collapse();
  if(document.fullscreenElement===panel)return document.exitFullscreen();
  if(document.fullscreenEnabled){
    try{await panel.requestFullscreen();return;}
    catch{/* Fill the tab instead. */}
  }
  if(ready){
    panel.classList.add('expanded');
    syncScreen();
    expandBtn.focus({preventScroll:true});
  }
});
document.addEventListener('fullscreenchange',syncScreen);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && panel.classList.contains('expanded'))collapse();
});

// Measure the tap threshold from the start, so a slow drag never sends a ripple.
function point(e){
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
}
function steerLight(e){
  const [u,v]=point(e);
  moveSource(2*u-1,1-2*v);
}
canvas.addEventListener('pointerdown',e=>{
  if(!ready)return;
  if(!e.isPrimary || e.button!==0){if(drag)drag.tap=false;return;}
  canvas.setPointerCapture(e.pointerId);
  canvas.focus({preventScroll:true});
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,tap:!movingLight};
  if(movingLight)steerLight(e);
  else canvas.classList.add('drag');
});
canvas.addEventListener('pointermove',e=>{
  if(!drag || drag.id!==e.pointerId)return;
  if(movingLight){drag.tap=false;steerLight(e);return;}
  if(drag.tap && Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<5)return;
  drag.tap=false;
  tilt((e.clientX-drag.x)*.42/canvas.clientWidth,(drag.y-e.clientY)*.35/canvas.clientHeight);
  drag.x=e.clientX;drag.y=e.clientY;
});
function endPointer(e){
  if(!drag || drag.id!==e.pointerId)return;
  if(e.type==='pointerup' && drag.tap && Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<5){
    const [u,v]=point(e);
    artwork.touch(u*Number(poster.getAttribute('width')),v*Number(poster.getAttribute('height')));
    if(lilyPlate)resetBtn.disabled=false;
    requestDraw();
  }
  drag=null;
  canvas.classList.remove('drag');
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,endPointer);
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  if(Object.hasOwn(arrows,e.key)){
    const [x,y]=arrows[e.key],s=e.shiftKey ? .5 : 1;
    if(movingLight)moveSource(lampX+x*.065*s,lampY+y*.065*s);
    else tilt(x*.02*s,y*.02*s);
  }else if(e.key===' '||e.key==='Enter'){artwork.touch(...(lilyPlate?[116,758]:[570,704]));if(lilyPlate)resetBtn.disabled=false;requestDraw();}
  else if(e.key==='Home'||e.key==='0')resetView();
  else if(e.key==='Escape'&&movingLight)lightMode(false);
  else return;
  e.preventDefault();
});

async function boot(){
  statusEl.hidden=false;
  const [THREE,makeArtwork]=await Promise.all([
    import('./vendor/three.webgpu.min.js'),lilyPlate ? import('./lilies/animation.js').then(m=>m.lilies) : import('./lamplight.js?v=illustration').then(m=>m.lamplight)
  ]);
  const forceWebGL=new URLSearchParams(location.search).get('backend')==='webgl2';
  renderer=new THREE.WebGPURenderer({canvas,antialias:true,alpha:false,forceWebGL});
  [artwork]=await Promise.all([makeArtwork(),renderer.init()]);
  renderer.toneMapping=THREE.NoToneMapping;
  renderer.toneMappingExposure=1;
  ready=true;
  resize();
  // Present the first frame before removing the print, even on a slow device.
  artwork.draw(renderer,0,reduced.matches&&paused,paused);
  poster.hidden=statusEl.hidden=true;
  canvas.hidden=toolbar.hidden=rail.hidden=false;
  backendEl.textContent=renderer.backend.isWebGPUBackend?'Rendered with WebGPU':'Rendered with WebGL2';
  backendEl.hidden=false;
  setPaused(paused);
  renderer.backend.device?.lost.then(info=>{
    if(info.reason!=='destroyed')stillPrint(info);
  });
  observer=new ResizeObserver(resize);
  observer.observe(stage);
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      previous=0;
      requestDraw();
    }).observe(stage);
  }
  document.addEventListener('visibilitychange',()=>{previous=0;requestDraw();});
  printView?.addEventListener('close',()=>{previous=0;requestDraw();});
}
boot().catch(stillPrint);
