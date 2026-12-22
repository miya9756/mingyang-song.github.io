// All joints use the original print's top-left origin, with Y down.
// Shoulder and hip landmarks are from two rotated pose fits, adjusted at
// the overlapping sleeves. The inverted figure has its own breathing axis.
import * as THREE from '../vendor/three.webgpu.min.js';

const {smoothstep: smooth, lerp} = THREE.MathUtils;
const tau = 2*Math.PI;
const upright = {
  shoulders: [[558,214],[705,330]], hips: [[433,429],[503,498]],
  head: [747,166,156,121], neck: [666,227], period: 4.85, lift: 3.7
};
const inverted = {
  shoulders: [[724,594],[836,643]], hips: [[795,443],[853,479]],
  head: [718,698,112,100], neck: [768,609], period: 5.36, lift: 2.9
};

function midpoint([[ax,ay],[bx,by]]) {
  return new THREE.Vector2((ax+bx)/2, (ay+by)/2);
}

function ellipse(x,y,cx,cy,rx,ry) {
  return Math.hypot((x-cx)/rx, (y-cy)/ry);
}

// Blend the waist, rib cage, collar, and skull in the figure's local frame.
// The waist is pinned. Near the eyes the entire head moves rigidly.
function bindBody({shoulders,hips,head,neck,period,lift}) {
  const waist = midpoint(hips);
  const spine = midpoint(shoulders).sub(waist);
  const height = spine.length();
  spine.normalize();
  const width = Math.hypot(shoulders[1][0]-shoulders[0][0],shoulders[1][1]-shoulders[0][1]);
  const across = new THREE.Vector2(-spine.y,spine.x);
  function weights(x,y) {
    const dx=x-waist.x, dy=y-waist.y;
    const u=(dx*across.x+dy*across.y)/width;
    const v=(dx*spine.x+dy*spine.y)/height;
    const skull=1-smooth(ellipse(x,y,...head),.77,1.17);
    const chest=smooth(v,.14,.83)*(1-smooth(v,1.03,1.39))*(1-smooth(Math.abs(u),.49,.86));
    const ribs=chest*(1-skull);
    return {
      rise: ribs,
      spread: ribs*u*(1-smooth(v,.77,1.14)),
      head: skull,
      neckX: (x-neck[0])*skull,
      neckY: (y-neck[1])*skull
    };
  }
  function motion(t) {
    // A slightly shorter inhalation leads the neck and ends in a soft pause.
    const cycle=t*tau/period;
    const breath=Math.sin(cycle)+.115*Math.sin(2*cycle);
    const follow=Math.sin(cycle-.26)+.09*Math.sin(2*cycle-.52);
    const nod=.006*follow;
    const rise=lift*breath, travel=lift*.58*follow;
    return {
      cycle, x:spine.x*rise, y:spine.y*rise,
      expandX:across.x*rise*.85, expandY:across.y*rise*.85,
      headX:spine.x*travel, headY:spine.y*travel,
      sin:Math.sin(nod), cos:Math.cos(nod)-1
    };
  }
  return {weights,motion};
}

const first=bindBody(upright), second=bindBody(inverted);

// Affine displacement of a rotation around a fixed joint, in image space.
// Expressing the transform as an offset lets adjacent bones share vertices.
function rotation(x,y,angle) {
  const c=Math.cos(angle)-1, s=Math.sin(angle);
  return {c,s,dx:-c*x+s*y,dy:-s*x-c*y};
}

function addBody(p,w,m) {
  p.x+=w.rise*m.x+w.spread*m.expandX+w.head*m.headX+w.neckX*m.cos-w.neckY*m.sin;
  p.y+=w.rise*m.y+w.spread*m.expandY+w.head*m.headY+w.neckX*m.sin+w.neckY*m.cos;
}

function turn(p, x, y, r, weight) {
  p.x+=(r.c*x-r.s*y+r.dx)*weight;
  p.y+=(r.s*x+r.c*y+r.dy)*weight;
}

// Attach a bone at the displaced end of its parent. Absolute angles let
// the hand and the two shins trail the chest without accumulating a bend.
function joint(parent,x,y,angle) {
  const r=rotation(x,y,angle);
  r.dx+=parent.c*x-parent.s*y+parent.dx;
  r.dy+=parent.s*x+parent.c*y+parent.dy;
  return r;
}

function limbs(b) {
  const follow=lag=>Math.sin(b.cycle-lag)+.085*Math.sin(2*(b.cycle-lag));
  const upper=rotation(836,622,.0064*follow(.32));
  upper.dx+=b.x*.90;
  upper.dy+=b.y*.90;
  const forearm=joint(upper,944,640,.0052*follow(.72));
  const hand=joint(forearm,1023,722,.009*follow(1.12));
  const thigh=rotation(858,406,.016*follow(.52));
  return {
    upper,forearm,hand,thigh,
    sleeve:rotation(866,287,.009*follow(.24)),
    shin:joint(thigh,1005,452,.012*follow(.97)),
    farShin:joint(thigh,1034,480,.006*follow(1.31))
  };
}

// Tapered strokes cover each limb up to its ink contour, then feather
// into the adjoining folds. This only runs when binding the mesh.
function limbWeights(x,y) {
  function stroke(ax,ay,ar,bx,by,br,edge) {
    const dx=bx-ax, dy=by-ay;
    const t=THREE.MathUtils.clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    const d=Math.hypot(x-ax-t*dx,y-ay-t*dy);
    const radius=lerp(ar,br,t);
    return 1-smooth(d,radius,radius+edge);
  }
  if(y>556) {
    const arm=Math.max(
      stroke(832,622,24,948,638,27,21),
      stroke(948,638,27,1023,722,21,20),
      stroke(1023,722,20,1051,751,19,20),
      stroke(1051,751,19,1090,758,11,17),
      stroke(1050,760,12,1088,783,6,14)
    )*smooth(x,799,856);
    if(arm>0) {
      // Exclude the straight book trim behind the cuff and the picture
      // frame beyond the fingertips from the sleeve's displacement.
      const line=y+.42*x;
      const book=smooth(line,1091,1113)*(1-smooth(x,964,987));
      const ink=(1-smooth(line,1244,1257))*(1-book);
      return {arm:arm*ink,elbow:smooth(x+.42*y,1180,1242),
        wrist:smooth(x+.8*y,1576,1619)};
    }
  }
  if(x>897 && y<550) {
    // Blend the bent knees into the hem. Pin both feet at the cropped
    // edge, leaving the crossing vines continuous with the background.
    const leg=Math.max(
      stroke(956,423,32,1005,452,48,24),
      stroke(1005,452,48,1149,214,25,23),
      stroke(1149,214,25,1200,146,19,20),
      stroke(1034,480,32,1184,351,30,22)
    )*smooth(x,912,961)*(1-smooth(x,1143,1200));
    if(leg>0)return {leg,knee:smooth(x-y*.55,739,793),
      far:smooth(x+y*.54,1288,1319)};
  }
  if(x>723 && y<606) {
    const sleeve=Math.max(stroke(779,534,22,797,422,28,21),
      stroke(797,422,28,863,302,22,20))*smooth(y,300,387)*(1-smooth(y,442,567));
    if(sleeve>0)return {sleeve};
  }
  return null;
}

function poseLimb(p,w,m) {
  const {x,y,limb:l}=w;
  if(l.arm) {
    turn(p,x,y,m.upper,l.arm*(1-l.elbow));
    turn(p,x,y,m.forearm,l.arm*(l.elbow-l.wrist));
    turn(p,x,y,m.hand,l.arm*l.wrist);
  } else if(l.leg) {
    turn(p,x,y,m.thigh,l.leg*(1-l.knee));
    turn(p,x,y,m.shin,l.leg*l.knee*(1-l.far));
    turn(p,x,y,m.farShin,l.leg*l.knee*l.far);
  } else if(l.sleeve)turn(p,x,y,m.sleeve,l.sleeve);
}

function bindVertex(x,y,part) {
  const depth=(1-smooth(ellipse(x,y,677,302,423,371),.32,1))+
    .58*(1-smooth(ellipse(x,y,744,642,238,214),.43,1));
  const w={x,y,depth:depth*smooth(Math.min(x,1200-x,y,849-y),0,50)};
  if(part==='flowers') {
    // The lower flower emerges behind the cuff on its own short stem.
    w.low=(1-smooth(x,290,370))*smooth(y,.38*x+65,.38*x+152);
    return w;
  }
  w.a=first.weights(x,y);
  w.b=second.weights(x,y);
  if(part==='curls') {
    w.outer=smooth(x,725,774)*(1-smooth(y,464,506));
    w.free=smooth(y,335,424);
    w.end=smooth(y,396,486);
  } else {
    w.limb=x>720?limbWeights(x,y):null;
    if(w.limb?.arm) {
      // Crossfade the torso and sleeve at the shoulder, never double lift.
      w.b.rise*=1-w.limb.arm;
      w.b.spread*=1-w.limb.arm;
    }
    w.temple=1-smooth(ellipse(x,y,619,173,43,59),.32,1.05);
    w.fringe=1-smooth(ellipse(x,y,712,242,41,33),.37,1);
    w.tuft=1-smooth(ellipse(x,y,697,577,54,63),.25,1.13);
    w.wisp=1-smooth(ellipse(x,y,829,632,34,59),.3,1.12);
  }
  return w;
}

export function motionAt(time,tilt) {
  const a=first.motion(time), b=second.motion(time);
  const wind=time*tau/6.2;
  const breeze=.82*Math.sin(wind)+.18*Math.sin(2.3*wind);
  const sway=.086*breeze+tilt.x*.0008;
  // The long lock follows the head, then its tip catches up. The outer
  // loop hangs from a different point and has a shorter pendulum period.
  const swing=.050*Math.sin(wind-.62)+.012*Math.sin(2.25*wind-.95)+a.x*.003;
  const wave=.057*Math.sin(wind-.28)+.013*Math.sin(2.25*wind-.56)+a.x*.004;
  return {
    a,b,tilt,limbs:limbs(b),
    bouquet:rotation(374,282,sway),
    low:rotation(292,299,.096*Math.sin(wind-.29)+.016*Math.sin(2.3*wind-.65)),
    curl:rotation(767,312,swing), outer:rotation(784,315,wave),
    tip:rotation(704,444,.057*Math.sin(wind-1.36)+.018*Math.sin(2.25*wind-1.67)),
    temple:rotation(654,121,.044*Math.sin(wind-.35)),
    fringe:rotation(758,202,.054*Math.sin(wind-.82)),
    tuft:rotation(654,656,.058*Math.sin(wind-.91)+b.y*.006),
    wisp:rotation(803,690,.053*Math.sin(wind-.13))
  };
}

function poseVertex(p,w,m,part) {
  const {x,y}=w;
  p.x=m.tilt.x*w.depth;
  p.y=-m.tilt.y*w.depth;
  if(part==='flowers') {
    // All vertices of a flower share one rotation. No radial expansion.
    turn(p,x,y,m.bouquet,1-w.low);
    turn(p,x,y,m.low,w.low);
    return;
  }
  addBody(p,w.a,m.a);
  addBody(p,w.b,m.b);
  if(part==='curls') {
    p.x=lerp(p.x,m.tilt.x*.98+m.a.headX,w.free);
    p.y=lerp(p.y,-m.tilt.y*.98+m.a.headY,w.free);
    turn(p,x,y,m.curl,w.free*(1-w.outer));
    turn(p,x,y,m.outer,w.free*w.outer);
    turn(p,x,y,m.tip,w.end*(1-w.outer));
  } else {
    if(w.limb)poseLimb(p,w,m.limbs);
    turn(p,x,y,m.temple,w.temple);
    turn(p,x,y,m.fringe,w.fringe);
    turn(p,x,y,m.tuft,w.tuft);
    turn(p,x,y,m.wisp,w.wisp);
  }
}

// Bind once, then reuse the vertex buffer for each frame. The ground and
// curl roots use the same skinning to keep the hairline attached on tilt.
export function makeRig([left,top,width,height],part) {
  const spacing=part==='ground'?7:4;
  const geo=new THREE.PlaneGeometry(width,height,Math.ceil(width/spacing),Math.ceil(height/spacing));
  const pos=geo.getAttribute('position');
  pos.setUsage(THREE.DynamicDrawUsage);
  const rest=pos.array.slice();
  const weights=[];
  const offset={x:0,y:0};
  for(let i=0;i<pos.count;i++) {
    weights.push(bindVertex(left+width/2+rest[3*i],top+height/2-rest[3*i+1],part));
  }
  function pose(motion) {
    for(let i=0;i<pos.count;i++) {
      poseVertex(offset,weights[i],motion,part);
      pos.array[3*i]=rest[3*i]+offset.x;
      pos.array[3*i+1]=rest[3*i+1]-offset.y;
    }
    pos.needsUpdate=true;
  }
  return {geo,pose};
}
