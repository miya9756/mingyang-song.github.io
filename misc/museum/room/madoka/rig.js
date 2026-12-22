// All pivots and masks use the 633 × 1200 print, with the origin at top left.
import * as THREE from '../vendor/three.webgpu.min.js';
export const W=633, H=1200;
const {smoothstep:smooth}=THREE.MathUtils;
const fall=(v,lo,hi)=>1-smooth(v,lo,hi);
const oval=(x,y,cx,cy,a,b)=>fall(Math.hypot((x-cx)/a,(y-cy)/b),.25,1);

// Each joint turns about its rest pivot. Store its weighted lever arms once.
// Overlapping joints bend the same strip, with a lag increasing toward the tip.
export function makeRig(foreground){
  const geometry=new THREE.PlaneGeometry(W,H,Math.ceil(W/4),H/4);
  const position=geometry.getAttribute('position');
  position.setUsage(THREE.DynamicDrawUsage);
  const rest=position.array.slice(), joints=[];
  function joint(cx,cy,angle){
    const arms=[];
    joints.push({arms,angle});
    return (offset,x,y,weight)=>{
      if(weight>.0001)arms.push(offset,(x-cx)*weight,(y-cy)*weight);
    };
  }

  // The long primaries open first. A shorter feather next to the bow and
  // the dark flight feathers at right each trail the stroke independently.
  const wing=joint(142,411,(wind,beat)=> .036*beat(.1));
  const wingTip=joint(65,205,(wind,beat)=> .028*beat(.89));
  const pinion=joint(119,372,(wind,beat)=> .055*beat(1.48));
  const right=joint(513,402,(wind,beat)=>-.061*beat(.52));
  const quills=joint(572,386,(wind,beat)=>-.047*beat(1.4));

  // Homura's locks fan out from behind the red bow.
  const fan=joint(418,354,wind=> .036*wind(.53));
  const arc=joint(358,290,wind=> .041*wind(1.52));
  const outer=joint(477,307,wind=> .032*wind(2.27));
  const strand=joint(291,262,wind=> .043*wind(2.93));

  // Madoka's hair passes under the hand before separating above the wheels.
  const short=joint(124,547,wind=> .035*wind(.88));
  const tail=joint(115,606,wind=>-.024*wind(.3));
  const tips=joint(67,765,wind=>-.043*wind(1.51));
  const curl=joint(77,733,wind=> .043*wind(2.04));
  const loose=joint(36,862,wind=>-.036*wind(2.75));

  // Small locks still lying on the shoulders. Keep the eyes and hands pinned.
  const rose=joint(161,436,wind=>-.032*wind(.31));
  const fringe=joint(242,381,wind=> .025*wind(.65));
  const ribbon=joint(366,336,wind=> .058*wind(.16));
  const side=joint(387,397,wind=>-.034*wind(1.2));
  const black=joint(500,644,wind=> .039*wind(2.28));
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i]+W/2,y=H/2-rest[i+1];
    if(!foreground){
      rose(i,x,y,oval(x,y,158,508,46,64));
      fringe(i,x,y,oval(x,y,248,427,32,28));
      ribbon(i,x,y,oval(x,y,383,304,36,30));
      side(i,x,y,oval(x,y,406,456,28,49));
      black(i,x,y,oval(x,y,540,697,54,41));
      continue;
    }
    if(y<435 && x<224){
      const feather=fall(x,132,171)*fall(y,301,394)*smooth(x+y*.45,36,81);
      wing(i,x,y,feather);
      wingTip(i,x,y,feather*fall(y,55,202));
      pinion(i,x,y,smooth(x,119,161)*fall(y,233,287)*fall(x,209,224));
    }
    if(y<362 && x>154 && x<565){
      const root=fall(y,247,328)*smooth(x,154,213)*fall(x,545,566);
      const left=fall(x,321,413);
      fan(i,x,y,root);
      arc(i,x,y,root*left);
      outer(i,x,y,root*smooth(x,394,492));
      strand(i,x,y,root*fall(x,244,324)*smooth(y,223,266));
    }
    if(x>520 && y<530){
      const free=smooth(x,546,608);
      right(i,x,y,free);
      quills(i,x,y,free*smooth(y,396,466));
    }
    if(y>458 && x<250){
      short(i,x,y,fall(x,50,111)*fall(y,580,652)*smooth(y,464,492));
      const free=smooth(y,597,692)*fall(x,115,198);
      const end=free*smooth(y,738,858);
      tail(i,x,y,free);
      tips(i,x,y,end*fall(x,63,131));
      curl(i,x,y,end*smooth(x,56,124));
      loose(i,x,y,free*smooth(y,872,976));
    }
  }
  // Keep the canvas border covered even when a feather crosses the crop.
  const edge=new Float32Array(rest.length);
  for(let i=0;i<edge.length;i+=3){
    edge[i]=smooth(W/2-Math.abs(rest[i]),0,28);
    edge[i+1]=smooth(H/2-Math.abs(rest[i+1]),0,15);
  }
  function pose(seconds){
    const t=seconds*Math.PI/6;
    const wind=lag=>.80*Math.sin(2*t-lag)+.26*Math.sin(3*t-1.46*lag+.55)
      +.10*Math.sin(5*t-2.1*lag);
    const beat=lag=>.87*Math.sin(2*t-lag)+.18*Math.sin(4*t-2*lag-.58)+.10*Math.sin(t);
    const buffer=position.array;
    buffer.set(rest);
    for(const {arms,angle} of joints){
      const a=angle(wind,beat),c=Math.cos(a)-1,s=Math.sin(a);
      for(let j=0;j<arms.length;j+=3){
        const i=arms[j],u=arms[j+1],v=arms[j+2];
        buffer[i]+=(c*u-s*v)*edge[i];
        buffer[i+1]-=(s*u+c*v)*edge[i+1];
      }
    }
    position.needsUpdate=true;
  }
  return {geometry,pose};
}
