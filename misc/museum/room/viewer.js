// The drawing doubles as a still print while the relief and shaders load.
const $=id=>document.getElementById(id);
const panel=document.querySelector('.illustration'),stage=panel.querySelector('.stage');
const canvas=$('gl'),poster=$('poster'),statusEl=$('status');
const toolbar=panel.querySelector('.transport'),rail=panel.querySelector('.rail');
const labelEl=$('label'),resetBtn=$('reset'),backendEl=$('backend');
const lightBtn=$('relight'),lightBar=$('light-bar'),lift=$('lift');
const pauseBtn=$('pause'),expandBtn=$('expand');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const tip=labelEl.textContent;
const loadArtwork={
  lamplight:()=>import('./lamplight.js?v=fixed').then(m=>m.lamplight),
  lilies:()=>import('./lilies/animation.js?v=fixed').then(m=>m.lilies),
  madoka:()=>import('./madoka/animation.js').then(m=>m.madoka)
}[panel.dataset.plate || 'lamplight'];

let renderer,artwork,observer,ready=false,visible=true,paused=reduced.matches;
let frameId=0,previous=0,pointer=null,movingLight=false;
let lampX=-.15,lampY=.7;

function requestDraw(){
  if(ready && visible && !frameId && !document.hidden)
    frameId=requestAnimationFrame(frame);
}
function frame(now){
  frameId=0;
  if(!ready || !visible || document.hidden){previous=0;return;}
  const dt=previous?Math.min(.05,Math.max(0,(now-previous)/1000)):0;
  previous=now;
  try{
    const active=artwork.draw(renderer,dt,reduced.matches&&paused,paused);
    if(!paused || active)requestDraw();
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
  const lightTip=matchMedia('(max-width: 580px), (pointer: coarse)').matches?'Drag to move the light':'Arrow keys move the light · 0 resets';
  labelEl.textContent=enabled?lightTip:tip;
}
function restoreLight(){
  lightMode(false);
  lampX=-.15;lampY=.7;lift.value='41';
  artwork.restoreLight();
  requestDraw();
}
function reset(){
  artwork.reset();
  restoreLight();
  resetBtn.disabled=true;
  canvas.focus({preventScroll:true});
}
lightBtn.addEventListener('click',()=>{
  lightMode(!movingLight);
  if(movingLight)moveSource(lampX,lampY);
  canvas.focus({preventScroll:true});
});
lift.addEventListener('input',()=>moveSource(lampX,lampY));
$('restore-light').addEventListener('click',()=>{restoreLight();lightBtn.focus({preventScroll:true});});
resetBtn.addEventListener('click',reset);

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

// Only the light tool takes over dragging. A normal swipe scrolls the page.
function point(e){
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
}
function steerLight(e){
  const [u,v]=point(e);
  moveSource(2*u-1,1-2*v);
}
function touch(...coordinates){
  artwork.touch(...coordinates);
  resetBtn.disabled=false;
  requestDraw();
}
function moved(e){
  return Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>=5;
}
canvas.addEventListener('pointerdown',e=>{
  if(!ready || !e.isPrimary || e.button!==0){pointer=null;return;}
  canvas.focus({preventScroll:true});
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,light:movingLight};
  if(movingLight){
    canvas.setPointerCapture(e.pointerId);
    steerLight(e);
  }
});
canvas.addEventListener('pointermove',e=>{
  if(pointer?.id!==e.pointerId)return;
  if(pointer.light && movingLight)steerLight(e);
  else if(moved(e))pointer=null;
});
function endPointer(e){
  if(pointer?.id!==e.pointerId)return;
  if(e.type==='pointerup' && !pointer.light && !movingLight && !moved(e)){
    const [u,v]=point(e);
    touch(u*Number(poster.getAttribute('width')),v*Number(poster.getAttribute('height')));
  }
  pointer=null;
}
for(const type of ['pointerup','pointercancel','pointerleave','lostpointercapture'])
  canvas.addEventListener(type,endPointer);
canvas.addEventListener('keydown',e=>{
  if(!ready||e.altKey||e.metaKey||e.ctrlKey)return;
  const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  if(movingLight && Object.hasOwn(arrows,e.key)){
    const [x,y]=arrows[e.key],s=e.shiftKey ? .5 : 1;
    moveSource(lampX+x*.065*s,lampY+y*.065*s);
  }else if(e.key===' '||e.key==='Enter')touch();
  else if(e.key==='Home'||e.key==='0')reset();
  else if(e.key==='Escape'&&movingLight)lightMode(false);
  else return;
  e.preventDefault();
});

async function boot(){
  statusEl.hidden=false;
  const [THREE,makeArtwork]=await Promise.all([
    import('./vendor/three.webgpu.min.js'),loadArtwork()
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
}
boot().catch(stillPrint);
