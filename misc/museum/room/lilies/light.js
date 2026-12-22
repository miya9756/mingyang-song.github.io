// Lighting in the print's rest coordinates. The guides live on the same UVs
// as the pigment, so a moving lock carries its specular highlight with it.
import * as THREE from '../vendor/three.webgpu.min.js';

const {Fn,float,vec2,vec3,texture,uv,positionGeometry,positionWorld,oneMinus,
  smoothstep,cos,sin,exp,length,dot,normalize,pow,max,mix,If} = THREE.TSL;
const W=1200, H=849;

// Bake a half-resolution data texture once. R and A are the stationary and
// detached locks, G is premultiplied distance along them, B receives water light.
function lightGuides() {
  const width=W/2, height=Math.ceil(H/2);
  const data=new Uint8Array(width*height*4);
  function stroke(channel,radius,strength,points) {
    let distance=0;
    for(let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], [u,v]=points[i];
      const dx=u-x, dy=v-y, span=Math.hypot(dx,dy);
      const left=Math.max(0,Math.floor((Math.min(x,u)-radius)/2));
      const top=Math.max(0,Math.floor((Math.min(y,v)-radius)/2));
      const right=Math.min(width,(Math.max(x,u)+radius)/2);
      const bottom=Math.min(height,(Math.max(y,v)+radius)/2);
      for(let row=top;row<bottom;row++) {
        for(let col=left;col<right;col++) {
          const px=col*2+1-x, py=row*2+1-y;
          const t=THREE.MathUtils.clamp((dx*px+dy*py)/(span*span),0,1);
          const d=Math.hypot(px-t*dx,py-t*dy);
          const value=Math.round(255*strength*(1-THREE.MathUtils.smoothstep(d,.14*radius,radius)));
          const index=(row*width+col)*4;
          if(value<=data[index+channel])continue;
          data[index+channel]=value;
          if(channel!==2)data[index+1]=Math.round(value*(distance+t*span)/360);
        }
      }
      distance+=span;
    }
  }

  // Paths run root to tip. Leave the eyes and the fine outlines unlit.
  stroke(0,27,1,[[843,102],[805,80],[770,76],[734,85],[681,112],[650,143]]);
  stroke(0,19,.94,[[844,111],[796,120],[765,138],[736,148]]);
  stroke(0,19,.77,[[839,125],[808,157],[787,184],[769,206]]);
  stroke(0,17,.85,[[683,103],[642,128],[616,151],[603,174]]);
  stroke(0,21,.95,[[883,131],[866,195],[826,245],[788,264],[737,296],[710,318]]);
  stroke(0,13,.79,[[754,217],[725,224],[702,244],[694,261]]);
  stroke(0,23,.70,[[685,781],[645,742],[632,698],[638,654],[662,608],[699,571]]);
  stroke(0,19,.84,[[694,788],[736,773],[766,750],[785,714],[800,669]]);
  stroke(0,13,.68,[[807,666],[819,633],[807,600]]);
  stroke(3,23,1,[[745,324],[698,358],[681,396],[685,427],[707,470],[697,501],[668,510]]);
  stroke(3,10,.88,[[704,344],[666,383],[646,422],[654,447]]);
  stroke(3,17,.94,[[781,324],[778,359],[797,387],[835,409],[853,440],[840,460],[811,467]]);
  stroke(3,8,.74,[[717,448],[752,480],[782,496]]);

  // Light grazes the skirt folds, frame, cuff and metalwork, avoiding skin.
  stroke(2,46,.86,[[224,797],[251,729],[302,654],[338,625]]);
  stroke(2,29,.55,[[180,660],[207,629],[250,605]]);
  stroke(2,36,.56,[[296,825],[326,766],[363,726]]);
  stroke(2,32,.78,[[8,569],[34,617],[42,658],[55,702],[53,733]]);
  stroke(2,23,.58,[[16,806],[77,753],[92,733]]);
  stroke(2,26,.72,[[165,422],[235,385],[283,365]]);
  stroke(2,22,.51,[[86,497],[108,423],[118,385]]);
  stroke(2,31,.66,[[907,631],[961,663],[1000,700],[1012,724]]);
  stroke(2,21,.60,[[850,815],[835,770],[813,728]]);
  stroke(2,20,.48,[[886,758],[933,736],[972,718]]);

  const map=new THREE.DataTexture(data,width,height);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// The print has no depth buffer. Trace just the overhangs that can cast
// onto a neighbouring plane. All masks share the moving ground's rest UVs.
function shadowGuides() {
  const canvas=document.createElement('canvas');
  canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d');
  ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='lighter';
  function shape(color,path) {
    ctx.fillStyle=color;
    ctx.fill(new Path2D(path));
  }
  // Brim, watch and the raised lip of the arch.
  shape('#f00',`M351 538 Q370 531 395 534 L404 493 Q411 449 432 445
    C462 437 529 462 530 488 L520 531 Q545 526 561 541
    Q577 555 554 578 Q609 563 648 528 L643 553
    C587 597 508 614 421 580 Q368 561 351 538 Z
    M558 316 A25 25 0 1 1 607 326 A25 25 0 1 1 558 316 Z`);
  // The rails recede behind the book and the lower flower. Taper their
  // shadows before the crossing so they never land on top of either.
  function rail(end,path) {
    const gradient=ctx.createLinearGradient(0,end-68,0,end);
    gradient.addColorStop(0,'#f00');
    gradient.addColorStop(1,'#000');
    shape(gradient,path);
  }
  rail(210,'M286 0 L300 0 222 242 208 242 Z');
  rail(307,'M225 0 L239 0 130 351 116 351 Z');
  rail(408,'M132 0 L147 0 25 434 10 434 Z');
  // Forelocks. The blue receiver mask keeps a cast inside its own portrait.
  shape('#0f0',`M628 152 Q654 113 683 88 L772 44 852 103 805 226
    L763 251 744 213 Q765 195 765 177 L737 160 773 149
    Q742 155 718 156 L730 126 722 118 719 106
    Q686 111 661 153 L652 188 637 184 Z
    M645 685 Q678 627 718 639 Q675 651 675 686 L700 702
    695 687 716 710 721 698 733 727 752 736 755 723
    Q781 720 792 674 L802 705 778 757 703 779 Z`);
  shape('#00f',`M650 150 Q679 100 721 99 L784 168 756 218 697 234
    654 205 Z M668 671 Q688 613 777 629 Q818 685 766 732
    L713 725 674 701 Z`);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.NoColorSpace;
  return map;
}

export function lightStudy({lamp,lift,time,lightMix}) {
  const guides=lightGuides();
  const relief=shadowGuides();
  const source=lamp.mul(vec2(W/2,H/2));
  const height=lift.mul(535).add(185);

  // Offset the blocker toward the lamp. Cap grazing rays so that a brim
  // never projects onto the other portrait. Only direct light is occluded.
  function visibility(delta) {
    const ray=delta.div(height.add(length(delta).mul(.46))).div(vec2(W,H));
    const sample=(depth,blur)=>texture(relief,uv().add(ray.mul(depth))).level(blur);
    const here=sample(0,0);
    const softness=lift.mul(1.3);
    const brim=sample(25,softness.add(.60)).r.mul(oneMinus(here.r));
    const fringe=sample(13,softness.add(.22)).g.mul(oneMinus(here.g)).mul(here.b);
    return oneMinus(max(brim.mul(.86),fringe.mul(.74)).mul(oneMinus(lift.mul(.33))));
  }

  // Let the key turn across the rounded faces rather than illuminating
  // both cheeks equally. Move these two normals with their painted features.
  function portrait(delta) {
    const p=vec2(uv().x,oneMinus(uv().y)).mul(vec2(W,H));
    const side=vec2(delta.x,delta.y.negate()).div(height.add(74));
    function cheek(x,y,rx,ry) {
      const q=p.sub(vec2(x,y)).div(vec2(rx,ry));
      const rim=oneMinus(smoothstep(.52,1.26,dot(q,q)));
      return dot(q,side).mul(rim);
    }
    const slope=cheek(706,169,85,86).add(cheek(742,678,78,78));
    return smoothstep(-.53,.05,slope).mul(.82).add(.18);
  }

  function illuminate(pigment,groundPlane=false) {
    return Fn(()=>{
      const result=pigment.toVar();
      If(lightMix.greaterThan(0),()=>{
        const delta=source.sub(positionWorld.xy);
        const axis=dot(delta,vec2(.80,.60));
        const radius=lift.mul(310).add(190);
        const r2=dot(delta,delta).sub(axis.mul(axis).mul(.29)).div(radius.mul(radius));
        const beam=float(1).div(r2.mul(r2).mul(1.28).add(r2.mul(.46)).add(1));
        const open=groundPlane ? visibility(delta).mul(portrait(delta)) : float(1);
        const key=vec3(1.83,1.43,1.07).mul(beam).mul(open);
        const fill=vec3(.046,.039,.062).add(vec3(.14,.14,.17).mul(lift));
        const lit=pigment.mul(fill.add(key));
        // Roll warm whites into the paper without clipping the petal lines.
        const over=max(lit.sub(.68),vec3(0));
        const mapped=lit.sub(over).add(over.div(over.mul(3.125).add(1)));
        result.assign(mix(pigment,mapped,lightMix));
      });
      return result;
    })();
  }

  // A narrow band rides on the existing painted highlights. Projecting the
  // deformed vertex relative to its rest point couples the band to strand swing.
  function glint(pigment,location,guide,weight) {
    const rest=location.sub(.5).mul(vec2(W,H));
    const shift=positionWorld.xy.sub(rest);
    const direction=normalize(vec3(source.sub(positionWorld.xy),height));
    const arc=guide.g.div(max(weight,.012)).mul(360);
    const phase=arc.mul(.034).sub(time.mul(.82))
      .add(dot(direction.xy,vec2(3.7,-2.1)))
      .add(dot(shift,vec2(.045,-.032)));
    const band=cos(phase).mul(.5).add(.5);
    const luma=dot(pigment,vec3(.30,.59,.11));
    const warm=smoothstep(-.075,.055,pigment.r.sub(pigment.b));
    const fibers=smoothstep(.06,.47,luma).mul(warm.mul(.58).add(.42));
    const tint=mix(vec3(.52,.75,1),vec3(1,.76,.45),warm);
    const sheen=pow(band,9).mul(.245).add(pow(band,2).mul(.058));
    const energy=direction.z.mul(.65).add(.47).mul(lightMix.mul(.65).add(1));
    return pigment.add(tint.mul(fibers).mul(sheen).mul(weight).mul(energy));
  }

  function guideAt(location) {
    return texture(guides,vec2(location.x,oneMinus(location.y))).level(0);
  }

  function hair(pigment,location) {
    const guide=guideAt(location);
    return glint(pigment,location,guide,guide.a);
  }

  // Back-project the receiving surfaces onto the same waves used for the
  // painted water. Two intersecting folds concentrate a soft blue-gold rim.
  function reflectedLight(p,weight,waves) {
    const right=smoothstep(540,680,p.x);
    const pool=mix(vec2(139,732),vec2(1100,819),right);
    const center=mix(vec2(171,641),vec2(934,722),right);
    const fromPool=vec2(pool.x.sub(W/2),float(H/2).sub(pool.y));
    const ray=normalize(vec3(source.sub(fromPool),height));
    const local=p.sub(center);
    const projected=pool.add(local.mul(vec2(.48,-.39))).add(ray.xy.mul(vec2(32,-25)));
    const ripple=waves(projected);
    const wave=ripple.xy.div(ripple.z.mul(1.36).add(1));
    const a=local.x.mul(.071).add(local.y.mul(.034)).add(wave.x.mul(1.63)).add(ray.x.mul(4));
    const b=local.y.mul(.087).sub(local.x.mul(.042)).add(wave.y.mul(2.25)).sub(ray.y.mul(3));
    const fold=sin(a.add(sin(b).mul(1.3))).add(cos(b.add(sin(a).mul(.83))).mul(.72));
    const sharpness=mix(34,12,ripple.z);
    const focus=exp(fold.mul(fold).mul(sharpness).negate())
      .add(exp(fold.mul(fold).mul(-5)).mul(.34));
    const flux=ray.z.mul(.75).add(.34).mul(weight);
    const color=mix(vec3(.34,.66,1),vec3(1,.78,.49),sin(b).mul(.5).add(.5));
    return color.mul(focus).mul(flux).mul(ripple.z.mul(.048).add(.125));
  }

  function ground(pigment,waves) {
    return Fn(()=>{
      const guide=guideAt(uv());
      const color=pigment.toVar();
      If(guide.r.greaterThan(.005),()=>{
        color.assign(glint(pigment,uv(),guide,guide.r));
      });
      If(guide.b.greaterThan(.005),()=>{
        const p=vec2(uv().x,oneMinus(uv().y)).mul(vec2(W,H));
        color.addAssign(reflectedLight(p,guide.b,waves));
      });
      return color;
    })();
  }

  // Use the same posed vertices for the object and its cast. The petal tips
  // lift away from the curtain, while the curls lie closer to the sleeve.
  function castShadow(mesh,art,part) {
    const flower=part==='flowers';
    const material=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,toneMapped:false});
    const elevation=smoothstep(.08,.97,flower?uv().y:oneMinus(uv().y)).mul(.71).add(.29);
    const world=positionGeometry.xy.add(vec2(mesh.position.x,mesh.position.y));
    const away=world.sub(source);
    const projection=elevation.mul(flower?53:23).div(height.add(length(away).mul(.84)));
    material.positionNode=positionGeometry.add(vec3(away.mul(projection),0));
    const hard=lightMix.mul(oneMinus(lift.mul(.70)));
    const soft=mix(elevation.mul(.96).add(lift.mul(.6)).add(1.23),elevation.mul(.39),hard);
    const radius=mix(elevation.mul(3.3).add(1.15),elevation.mul(.74).add(.15),hard);
    const size=art.image;
    const alpha=(x,y)=>texture(art,uv().add(vec2(x/size.width,y/size.height).mul(radius))).level(soft).a;
    const blurred=alpha(0,0).mul(.36).add(alpha(-1,0).add(alpha(1,0))
      .add(alpha(0,-1)).add(alpha(0,1)).mul(.16));
    const rest=flower?oneMinus(lift.mul(.25)).mul(.22):float(0);
    const distance=length(source.sub(positionWorld.xy));
    const reach=lift.mul(310).add(190);
    const falloff=oneMinus(smoothstep(.80,2.25,distance.div(reach)).mul(.57));
    const strength=mix(rest,oneMinus(lift.mul(.37)).mul(flower ? .88 : .74).mul(falloff),lightMix);
    material.colorNode=mix(vec3(.048,.041,.098),vec3(.003,.002,.005),lightMix);
    material.opacityNode=blurred.mul(strength);
    const shadow=new THREE.Mesh(mesh.geometry,material);
    shadow.position.copy(mesh.position);
    shadow.position.z=.4;
    shadow.renderOrder=-1;
    return shadow;
  }

  return {ground,hair,illuminate,castShadow};
}
