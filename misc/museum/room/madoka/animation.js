import * as THREE from '../vendor/three.webgpu.min.js';
import {W,H,makeRig} from './rig.js';

const {Fn,uniform,uv,texture,vec2,vec3,oneMinus,mix,sin,exp,dot,pow,
  length,abs,smoothstep,max}=THREE.TSL;

// Registration points on the teeth and bevels, in order around each wheel.
const wheels=[
  [[487,781],[508,796],[543,809],[588,818],[621,810],[611,760],[557,751],[511,741]],
  [[39,966],[73,951],[116,944],[160,949],[198,967],[210,989],[172,1016],[123,1029],[70,1033],[29,1021],[11,997]],
  [[380,976],[347,955],[359,920],[421,896],[447,940],[448,970],[418,986]],
  [[15,1121],[71,1128],[139,1128],[200,1119],[262,1103],[322,1110],[366,1159],[438,1171],[530,1167],[594,1147]]
];
const glints=[[1,2],[0,2],[3,6],[2,3],[1,7],[3,8],[0,5],[1,4],[3,2],[2,0],[0,0],[1,10]];

// A soft halo and two narrow diffraction rays, shared by all flashes.
// Build the profile once, then change only intensity and scale.
function makeStars(scene){
  const size=128, pixels=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=Math.abs((i+.5)/size*2-1),y=Math.abs((j+.5)/size*2-1);
    const r=x*x+y*y;
    const flare=.23*Math.exp(-6*r)+.64*Math.exp(-65*r)
      +1.8*Math.exp(-x*67-y*3)+1.4*Math.exp(-y*67-x*3.8);
    pixels.set([255,236,196,Math.min(255,Math.round(255*flare))],4*(j*size+i));
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const plane=new THREE.PlaneGeometry(1,1);
  const stars=Array.from({length:4},()=>{
    const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,toneMapped:false});
    const mesh=new THREE.Mesh(plane,material);
    mesh.renderOrder=1;
    scene.add(mesh);
    return mesh;
  });
  return (slot,wheel,index,phase,power)=>{
    const star=stars[slot];
    star.visible=phase>0 && phase<1;
    if(!star.visible)return;
    const pulse=Math.sin(Math.PI*phase)**3;
    const [x,y]=wheels[wheel][index];
    const span=(64+index%3*9)*(.32+.68*pulse);
    star.position.set(x-W/2,H/2-y,1);
    star.scale.set(span*.76,span,1);
    star.rotation.z=.13+.055*Math.sin(index+phase*2);
    star.material.opacity=pulse*power;
  };
}

export async function madoka(){
  const loader=new THREE.TextureLoader();
  const [print,mask]=await Promise.all(['print.webp','matte.png'].map(
    name=>loader.loadAsync(new URL(name,import.meta.url).href)));
  print.colorSpace=mask.colorSpace=THREE.SRGBColorSpace;
  const camera=new THREE.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,40);
  camera.position.z=8;
  const scene=new THREE.Scene(), time=uniform(0);
  const key=uniform(new THREE.Vector2()),height=uniform(.41),amount=uniform(0);
  const paper=texture(print),matte=texture(mask);
  const at=vec2(uv().x,oneMinus(uv().y)).mul(vec2(W,H));

  // Work in linear light. The dark tooth faces stay dark as the highlight
  // sweeps across the gold. Only the bevels inside these ellipses reflect it.
  const gilding=Fn(([color])=>{
    const rim=(x,y,rx,ry,width)=>{
      const d=length(at.sub(vec2(x,y)).div(vec2(rx,ry)));
      return oneMinus(smoothstep(width*.48,width,abs(d.sub(1))));
    };
    const gears=max(rim(119,989,97,45,.36),rim(594,767,98,46,.43))
      .max(rim(112,1024,217,99,.19)).max(rim(404,945,53,39,.35))
      .max(rim(431,1064,266,110,.13).mul(smoothstep(1095,1150,at.y)));
    const gold=smoothstep(.04,.50,color.r.sub(color.b.mul(.85)));
    const wave=at.x.mul(.028).add(at.y.mul(.021)).sub(time.mul(Math.PI*2/3));
    const gleam=pow(sin(wave).mul(.5).add(.5),14).mul(gears).mul(gold);
    return color.add(vec3(.48,.27,.095).mul(gleam));
  });
  const illuminate=Fn(([color])=>{
    const delta=at.sub(key).div(height.mul(330).add(83));
    const spot=exp(dot(delta,delta).negate());
    const lit=color.mul(spot.mul(.93).add(.68)).add(vec3(.09,.043,.021).mul(spot));
    return mix(color,lit,amount);
  });

  // The mask's alpha cuts out the articulated areas. Its RGB holds the colour
  // underneath their edges, so moving hair reveals the sky or the metal.
  const ground=makeRig(false),hair=makeRig(true);
  const base=new THREE.MeshBasicNodeMaterial({toneMapped:false});
  // Pixels outside the mask contain zero RGB, also after mip filtering.
  base.colorNode=illuminate(gilding(paper.rgb.mul(oneMinus(matte.a)).add(matte.rgb)));
  scene.add(new THREE.Mesh(ground.geometry,base));
  const front=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,toneMapped:false});
  front.colorNode=illuminate(paper.rgb);
  front.opacityNode=matte.a;
  const figure=new THREE.Mesh(hair.geometry,front);
  figure.position.z=.5;
  scene.add(figure);
  const flash=makeStars(scene);
  let age=10,selected=0,start=0;
  function touch(x=160,y=949){
    let nearest=Infinity;
    wheels.forEach((rim,wheel)=>rim.forEach(([u,v],index)=>{
      const d=(x-u)**2+(y-v)**2;
      if(d<nearest){nearest=d;selected=wheel;start=index;}
    }));
    age=0;
  }
  function draw(renderer,dt,still,paused){
    if(!paused)time.value=(time.value+dt)%12;
    age+=dt;
    ground.pose(time.value);
    hair.pose(time.value);
    const second=Math.floor(time.value);
    for(let slot=0;slot<2;slot++){
      const [wheel,index]=glints[(second-slot+glints.length)%glints.length];
      flash(slot,wheel,index,(time.value-second+slot)/1.56,still?0:.96);
      const n=Math.floor(age/.23)-slot;
      const rim=wheels[selected];
      flash(slot+2,selected,(start+n+rim.length)%rim.length,
        n>=0 && n<rim.length?(age-n*.23)/.46:0,1);
    }
    renderer.render(scene,camera);
    return age<(wheels[selected].length+1)*.23;
  }
  return {draw,touch,reset(){age=10;},
    moveLight(x,y,h){key.value.set((1+x)*W/2,(1-y)*H/2);height.value=h;amount.value=1;},
    restoreLight(){amount.value=0;}
  };
}
