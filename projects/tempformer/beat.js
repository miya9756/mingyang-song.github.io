/* TempFormer — "The beat": the sliding-block schedule run on a picture, drawn as a machine.
 *
 * WHAT IS REAL HERE. Every pixel, glow and bar is computed from one small denoiser that runs in this
 * file: the painting held still for 24 frames, fresh Gaussian noise on each, one wavelet shrink per
 * frame, then the 5-in / 3-out sliding mix with a least-squares 3x5 table. It is a STAND-IN for the
 * network, wired like it (video_denoiser/train.py::recurrent_w_overlap, denoise.py's loop):
 *
 *   window k reads frames 2k..2k+4 and pours 2k+1, 2k+2, 2k+3; window k+1 pours 2k+3 again.
 *   propagation: window k's MIDDLE pour (2k+2) replaces window k+1's first inlet, the same frame.
 *   Overlap Loss: alpha * (last pour of k  -  first pour of k+1)^2, in the fit.
 *   delivered: the later window wins, so each window delivers 2k+1 and 2k+2.
 *
 * TO SHOW THE REAL NETWORK, replace what simulate() returns and touch nothing below it. Per step:
 * out[24] (delivered frames) and last[12] (each window's third pour), plus the noisy frames.
 *
 * The shot is still ON PURPOSE. With no motion there is nothing to align, so the frame-to-frame
 * change IS the flicker, and no caveat about optical flow is needed.
 */
'use strict';
{
const W=320,H=240,N=24,K=N/2,PX=W*H;
const SIGMA=.2;                      /* 51/255, the paper family's heaviest standard level */
const SHRINK=.9;                     /* wavelet threshold; lower leaves more residue to flicker */
const DRIFT=.2;                      /* the change per frame the table is fitted to expect, in sigmas */
const ALPHA=.2;                      /* where hand-over and inside-block change come out equal */
const STEPS=[
  {alpha:0,prop:false,name:'Blocks alone',
   say:'Each window averages its own five noisy frames, so its three outputs agree with each other and not with the next window’s. The picture holds for two frames, then jumps.'},
  {alpha:0,prop:true,name:'+ Propagation',
   say:'Each window now starts from the clean frame the last one made, so it inherits that window’s opinion. The jump shrinks, but the hand-over still stands out.'},
  {alpha:ALPHA,prop:true,name:'+ Overlap Loss',
   say:'The two versions of the shared frame are also trained to agree. In this stand-in that spreads the remaining change evenly, so there is no beat for the eye to catch; the paper’s network also gets steadier inside each block.'}];
const $=(id)=>document.getElementById(id);
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), mod=(a,n)=>((a%n)+n)%n;
const ease=(v)=>{v=clamp(v);return v*v*(3-2*v);}, seg=(p,a,b)=>ease((p-a)/(b-a));

/* ── the machine ───────────────────────────────────────────────────────────────────────────── */
function solve(M,r){
  const n=r.length,A=M.map((row,i)=>[...row,r[i]]);
  for(let c=0;c<n;c++){
    let p=c;for(let i=c+1;i<n;i++)if(Math.abs(A[i][c])>Math.abs(A[p][c]))p=i;
    [A[c],A[p]]=[A[p],A[c]];
    for(let i=c+1;i<n;i++){const f=A[i][c]/A[c][c];if(f)for(let j=c;j<=n;j++)A[i][j]-=f*A[c][j];}
  }
  const x=Array(n).fill(0);
  for(let i=n-1;i>=0;i--){let s=A[i][n];for(let j=i+1;j<n;j++)s-=A[i][j]*x[j];x[i]=s/A[i][i];}
  return x;
}
/* Least squares in closed form: squared error of both windows' outputs plus alpha times the squared
   gap at the shared frame, rows summing to 1. The assumed signal is a random walk of step DRIFT
   under noise of variance 1, so the covariances are known and nothing has to be sampled. Propagation makes an inlet a
   function of the table, so the chain is unrolled UNROLL windows back and iterated to a fixed point. */
function fitTable(alpha,prop){
  const UNROLL=14,L=2*UNROLL+9,q=DRIFT*DRIFT;
  const C=Array.from({length:L},(_,i)=>Array.from({length:L},(_,j)=>Math.min(i,j)*q+(i===j?1:0)));
  const gram=(X,Y)=>{const XC=X.map(x=>C[0].map((_,j)=>{let s=0;for(let i=0;i<L;i++)if(x[i])s+=x[i]*C[i][j];return s;}));
    return XC.map(x=>Y.map(y=>{let s=0;for(let i=0;i<L;i++)s+=x[i]*y[i];return s;}));};
  let T=[0,1,2].map(()=>Array(5).fill(.2));
  for(let it=0;it<(prop?200:1);it++){
    let prev=null,b1,b2;
    for(let k=0;k<UNROLL;k++){
      const B=[0,1,2,3,4].map(j=>{const v=Array(L).fill(0);v[2*k+j]=1;return v;});
      if(prop&&prev)B[0]=prev;
      prev=B[0].map((_,i)=>B.reduce((s,b,j)=>s+T[1][j]*b[i],0)); b1=b2;b2=B;
    }
    const A1=gram(b1,b1),A2=gram(b2,b2),X=gram(b1,b2);
    const M=Array.from({length:18},()=>Array(18).fill(0)),r=Array(18).fill(0);
    const against=(b,t)=>b.map(v=>v.reduce((s,x,i)=>s+x*Math.min(i,t)*q,0));
    for(let i=0;i<3;i++){
      const c1=against(b1,2*(UNROLL-2)+1+i),c2=against(b2,2*(UNROLL-1)+1+i);
      for(let p=0;p<5;p++){
        for(let s=0;s<5;s++)M[5*i+p][5*i+s]+=(A1[p][s]+A2[p][s])/3;
        r[5*i+p]=(c1[p]+c2[p])/3; M[5*i+p][15+i]=M[15+i][5*i+p]=1;
      }
      r[15+i]=1;
    }
    for(let p=0;p<5;p++)for(let s=0;s<5;s++){
      M[10+p][10+s]+=2*alpha*A1[p][s]; M[p][s]+=2*alpha*A2[p][s];
      M[10+p][s]-=2*alpha*X[p][s];     M[p][10+s]-=2*alpha*X[s][p];
    }
    const w=solve(M,r),P=[0,1,2].map(i=>w.slice(5*i,5*i+5));
    const moved=Math.max(...P.flatMap((row,i)=>row.map((v,j)=>Math.abs(v-T[i][j]))));
    T=P; if(moved<1e-9)break;
  }
  return T;
}
/* A-trous shrink. Interleaved RGB, one shared gain per pixel per level so no colour is invented. */
function blur(src,dst,tmp,ch,st){
  const k0=.375,k1=.25,k2=.0625;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const a=Math.max(0,x-st),b=Math.min(W-1,x+st),c=Math.max(0,x-2*st),d=Math.min(W-1,x+2*st),o=y*W;
    for(let i=0;i<ch;i++)tmp[(o+x)*ch+i]=k0*src[(o+x)*ch+i]+k1*(src[(o+a)*ch+i]+src[(o+b)*ch+i])+k2*(src[(o+c)*ch+i]+src[(o+d)*ch+i]);
  }
  for(let y=0;y<H;y++){
    const a=Math.max(0,y-st)*W,b=Math.min(H-1,y+st)*W,c=Math.max(0,y-2*st)*W,d=Math.min(H-1,y+2*st)*W,o=y*W;
    for(let j=0;j<W*ch;j++)dst[o*ch+j]=k0*tmp[o*ch+j]+k1*(tmp[a*ch+j]+tmp[b*ch+j])+k2*(tmp[c*ch+j]+tmp[d*ch+j]);
  }
}
const LEVEL_SD=[.89,.2,.086,.041];   /* sd of unit white noise in each a-trous B3 band */
function shrink(src){
  const out=new Float32Array(PX*3),tmp=new Float32Array(PX*3),e=new Float32Array(PX),es=new Float32Array(PX);
  let c=Float32Array.from(src),b=new Float32Array(PX*3);
  for(let l=0;l<4;l++){
    blur(c,b,tmp,3,1<<l);
    for(let i=0;i<PX;i++){const m=(c[3*i]-b[3*i]+c[3*i+1]-b[3*i+1]+c[3*i+2]-b[3*i+2])/3;e[i]=m*m;}
    blur(e,es,tmp,1,1<<l);
    const t=(SHRINK*SIGMA*LEVEL_SD[l]*.577)**2;
    for(let i=0;i<PX;i++){const g=Math.max(0,(es[i]-t)/(es[i]+1e-9));
      for(let j=3*i;j<3*i+3;j++)out[j]+=g*(c[j]-b[j]);}
    [c,b]=[b,c];
  }
  for(let i=0;i<out.length;i++)out[i]+=c[i];
  return out;
}
const rms=(a,b)=>{let s=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i];s+=d*d;}return 255*Math.sqrt(s/a.length);};
function simulate(frames,{alpha,prop}){
  const T=fitTable(alpha,prop),out=Array(N),last=Array(K);
  const mix=(row,x)=>{const o=new Float32Array(PX*3),[a,b,c,d,e]=x,[p,q,r,s,t]=row;
    for(let i=0;i<o.length;i++)o[i]=p*a[i]+q*b[i]+r*c[i]+s*d[i]+t*e[i];return o;};
  /* twice round the loop: the first lap only brings the recurrence to its steady state, so the
     film has no beginning and the playback can wrap */
  let mid=null;
  for(let w=0;w<2*K;w++){
    const x=[0,1,2,3,4].map(j=>frames[(2*w+j)%N]);
    if(prop&&mid)x[0]=mid;
    const keep=w>=K,k=w%K;
    mid=mix(T[1],x);
    if(keep){out[(2*k+1)%N]=mix(T[0],x);out[(2*k+2)%N]=mid;last[k]=mix(T[2],x);}
  }
  const change=out.map((o,t)=>rms(o,out[mod(t-1,N)]));      /* from frame t-1 to t */
  const gap=last.map((o,k)=>rms(o,out[(2*k+3)%N]));         /* the two pours of frame 2k+3 */
  const mean=(a)=>a.reduce((s,v)=>s+v,0)/a.length;
  return {T,out,last,change,gap,hand:mean(change.filter((_,t)=>t%2)),inside:mean(change.filter((_,t)=>t%2===0))};
}
const rgba=(f,ref,gain)=>{                /* colour, plus |f-ref| in alpha when a reference is given */
  const o=new Uint8ClampedArray(PX*4);
  for(let i=0;i<PX;i++){const a=3*i,b=4*i;o[b]=255*f[a];o[b+1]=255*f[a+1];o[b+2]=255*f[a+2];
    o[b+3]=ref?255*gain*(Math.abs(f[a]-ref[a])+Math.abs(f[a+1]-ref[a+1])+Math.abs(f[a+2]-ref[a+2]))/3:255;}
  return o;};

/* ── the stage ─────────────────────────────────────────────────────────────────────────────── */
/* The scene is drawn in linear-ish display values into a float target, so a colour may exceed 1. ONLY
   light does: rims, cuts, differences. The pictures stay in 0..1 and never bloom, or the glow would
   stop meaning anything. uMir draws the same quad again as its reflection in the floor. */
const VS=`#version 300 es
precision highp float;
uniform vec3 uP,uU,uV,uX,uY,uZ; uniform vec4 uView; uniform vec2 uT,uTu,uTv; uniform vec2 uMir;
out vec2 vT; out vec2 vQ; out float vF;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vQ=q;vT=uT+q.x*uTu+q.y*uTv;
 vec3 p=uP+q.x*uU+q.y*uV;vF=1.;
 if(uMir.x>0.){vF=1.-(p.y-uMir.y)/.95;p.y=2.*uMir.y-p.y;}
 gl_Position=vec4(dot(p,uX)*uView.x+uView.z,dot(p,uY)*uView.y+uView.w,-dot(p,uZ)*.04,1.);}`;
const FS=`#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform float uLayer,uFrom,uClean; uniform int uMode; uniform vec4 uCol,uRim; uniform float uShade; uniform vec2 uMir;
in vec2 vT; in vec2 vQ; in float vF; out vec4 o;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
 float m=uMir.x>0.?uMir.x*pow(clamp(vF,0.,1.),1.6):1.,b=uMir.x>0.?1.5:0.;
 if(m<.004)discard;
 if(uMode==1){o=vec4(uCol.rgb,1.)*uCol.a*m;return;}
 if(uMode==4){float g=(1.-abs(2.*vQ.x-1.))*vQ.y;o=vec4(uCol.rgb*g*g,0.)*uCol.a*m;return;}                 /* a trail of light, additive */
 if(uMode==5){vec2 e=min(vQ,1.-vQ);float g=.10+.9*exp(-40.*min(e.x,e.y));o=vec4(uCol.rgb*g,0.)*uCol.a*m;return;}  /* the reading plane */
 vec4 t=texture(uTex,vec3(vT,uLayer),b);
 if(uMode==2){float d=smoothstep(.04,.75,t.a);o=vec4(vec3(.07,.035,.055)+uCol.rgb*d*2.6,1.)*uCol.a;}
 else if(uMode==3){float d=clamp(textureLod(uTex,vec3(vT,uLayer),3.).a*2.6-.12,0.,1.),c=1.-abs(2.*vQ.x-1.);
   o=vec4(uCol.rgb*(c*c+2.6*pow(c,14.)),.0)*(uCol.a*d);}
 else{vec3 c=t.rgb;
   /* a new frame arrives as noise and clears grain by grain, each grain flaring as it goes */
   if(uClean<1.){float h=hash(floor(vT*vec2(${W/2}.,${H/2}.))),e=uClean*1.25-h;vec3 n=texture(uTex,vec3(vT,uFrom)).rgb;
     c=mix(n,c,step(0.,e))+uCol.rgb*(1.-smoothstep(0.,.16,abs(e-.06)))*.8;}
   o=vec4(c*uShade,1.)*uCol.a;}
 if(uRim.a>0.){vec2 e=min(vQ,1.-vQ)/max(fwidth(vQ),1e-5);float r=1.-smoothstep(1.,2.2,min(e.x,e.y));o=mix(o,vec4(uRim.rgb,1.)*uCol.a,r*min(1.,uRim.a));}
 o*=m;
}`;
const LVS=`#version 300 es
precision highp float;
uniform vec3 uA,uB,uX,uY,uZ; uniform vec4 uView; uniform vec3 uPx;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
 vec2 a=vec2(dot(uA,uX)*uView.x+uView.z,dot(uA,uY)*uView.y+uView.w),b=vec2(dot(uB,uX)*uView.x+uView.z,dot(uB,uY)*uView.y+uView.w);
 vec2 d=normalize((b-a)*uPx.xy),n=vec2(-d.y,d.x)*uPx.z/uPx.xy;
 gl_Position=vec4(mix(a,b,q.x)+n*(q.y*2.-1.),-mix(dot(uA,uZ),dot(uB,uZ),q.x)*.04-.001,1.);}`;
const LFS=`#version 300 es
precision highp float; uniform vec4 uCol; out vec4 o; void main(){o=vec4(uCol.rgb,1.)*uCol.a;}`;
/* The noise that is taken out, leaving. Every grain is a function of its index and the clock, so the
   film can still be wound backwards. */
const GVS=`#version 300 es
precision highp float;
uniform vec3 uP,uX,uY,uZ; uniform vec4 uView; uniform float uGo,uDpr,uSeed; uniform vec3 uCol; out vec4 vC;
float h(float n){return fract(sin(n*12.9898+uSeed)*43758.5453);}
void main(){float i=float(gl_VertexID),a=h(i),b=h(i+.31),c=h(i+.57),d=h(i+.83);
 float t=clamp((uGo-a*.45)/.55,0.,1.),g=t*t;
 vec3 p=uP+vec3(.03,(b-.5)*1.,(.5-c)*1.3333);
 p+=vec3((.1+.62*d)*t,.22*t*(b-.2)-.75*g*(.4+d),(c-.5)*.7*t)+.05*t*vec3(sin(9.*t+i),cos(7.*t+i*1.7),sin(8.*t+i*2.3));
 vec3 n=vec3(h(i+1.1),h(i+2.2),h(i+3.3));
 vC=vec4(mix(n*n*2.2,uCol*1.5,.35)*(1.-t)*step(.001,uGo)*step(uGo,.999)*smoothstep(0.,.06,t),0.);
 gl_Position=vec4(dot(p,uX)*uView.x+uView.z,dot(p,uY)*uView.y+uView.w,-dot(p,uZ)*.04-.002,1.);
 gl_PointSize=(1.2+2.4*d*d)*uDpr*(1.-.4*t);}`;
const GFS=`#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){vec2 q=gl_PointCoord*2.-1.;o=vC*smoothstep(1.,.4,dot(q,q));}`;
/* light: threshold, five halvings, back up with a tent, and one composite over the room */
const TVS=`#version 300 es
out vec2 vT; void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vT=q;gl_Position=vec4(q*2.-1.,0.,1.);}`;
const DFS=`#version 300 es
precision highp float; uniform sampler2D uS; uniform vec2 uE; uniform float uCut; in vec2 vT; out vec4 o;
vec3 s(vec2 d){vec3 c=texture(uS,vT+d*uE).rgb;return uCut>0.?max(c-uCut,0.):c;}
void main(){o=vec4((s(vec2(0))*4.+s(vec2(-1))+s(vec2(1))+s(vec2(1,-1))+s(vec2(-1,1)))/8.,1.);}`;
const UFS=`#version 300 es
precision highp float; uniform sampler2D uS; uniform vec2 uE; in vec2 vT; out vec4 o;
vec3 s(float x,float y){return texture(uS,vT+vec2(x,y)*uE).rgb;}
void main(){o=vec4((s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.)+2.*(s(-1.,1.)+s(1.,1.)+s(1.,-1.)+s(-1.,-1.)))/12.,1.);}`;
const CFS=`#version 300 es
precision highp float; uniform sampler2D uS,uB; uniform vec4 uLamp; uniform vec3 uBg; uniform vec2 uAsp; uniform float uGlow; in vec2 vT; out vec4 o;
void main(){vec4 c=texture(uS,vT);
 vec2 d=(vT-uLamp.xy*.5-.5)*uAsp;float pool=exp(-dot(d,d)*3.2);
 vec3 room=uBg*(.55+.75*vT.y)+mix(uBg,vec3(1.),.10)*pool*uLamp.w;
 vec3 v=room*(1.-c.a)+c.rgb+texture(uB,vT).rgb*uGlow;
 vec2 e=vT-.5;v*=1.-.55*dot(e,e);
 /* one code value of dither: the room is a very slow gradient and would band */
 v+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
 o=vec4(v,1.);}`;
/* World: x is time, y is up, z points at the viewer. The camera stands ahead of the film and to its
   side, so newer frames are nearer, and a solid run of frames shows its LONG side: one pixel column
   per frame, i.e. the time slice. Orthographic, so equal steps in time stay equal on screen and the
   bars can be compared; depth comes from the sway instead. */
const D=.62,SH=1,SW=4/3,TOP=.86,BOT=-.5,DIFF=-1.62;
const COL={A:[.52,.74,.90],B:[.92,.66,.42],hot:[1,.33,.47],ink:[.86,.92,.87],bg:[.055,.085,.07]};
/* without a float target a colour cannot pass 1, and clipping one channel at a time would change its hue */
let MAXLIT=99;
const lit=(c,g)=>{const m=Math.min(g,MAXLIT);return c.map(v=>v*m);},mix3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),FLOOR=BOT-SH/2-.015;
const GAP_GAIN=10;                   /* |difference| in the alpha channel, so 10 levels already read as light */
function makeStage(cv){
  const gl=cv.getContext('webgl2',{antialias:false,alpha:false});
  if(!gl)throw new Error('WebGL2 is not available');
  const prog=(v,f)=>{const p=gl.createProgram();
    for(const [ty,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(ty);gl.shaderSource(h,s);gl.compileShader(h);
      if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw new Error(gl.getProgramInfoLog(p));
    const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a]=gl.getUniformLocation(p,a);}
    return {p,u};};
  const Q=prog(VS,FS),L=prog(LVS,LFS),G=prog(GVS,GFS),DN=prog(TVS,DFS),UP=prog(TVS,UFS),CO=prog(TVS,CFS),vao=gl.createVertexArray();gl.bindVertexArray(vao);
  /* layers: 0..N-1 noisy, N..2N-1 delivered (alpha: change from the frame before),
     2N..2N+K-1 each window's last pour (alpha: gap to the next window's pour of that frame) */
  const tex=gl.createTexture(),levels=1+Math.floor(Math.log2(Math.max(W,H)));
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,levels,gl.RGBA8,W,H,2*N+K);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D_ARRAY,an.TEXTURE_MAX_ANISOTROPY_EXT,4);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  const put=(l,px)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,l,W,H,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(px.buffer));
  /* float targets are near universal; without them the scene still draws, only the light stays flat */
  const hdr=!!gl.getExtension('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float');
  MAXLIT=hdr?99:1;
  const FMT=hdr?gl.RGBA16F:gl.RGBA8,TY=hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,LEVELS=5;
  const samples=Math.min(4,...[gl.getInternalformatParameter(gl.RENDERBUFFER,FMT,gl.SAMPLES)].map(a=>a&&a.length?a[0]:0));
  let T=null;
  function targets(w2,h2){
    if(T&&T.w===w2&&T.h===h2)return;
    if(T){T.del.forEach(f=>f());}
    const del=[],flat=(a,b)=>{const x=gl.createTexture(),f=gl.createFramebuffer();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,x);
      gl.texImage2D(gl.TEXTURE_2D,0,FMT,a,b,0,gl.RGBA,TY,null);
      for(const [n,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,n,v);
      gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x,0);
      del.push(()=>{gl.deleteTexture(x);gl.deleteFramebuffer(f);});return {x,f,w:a,h:b};};
    const scene=flat(w2,h2),ms=gl.createFramebuffer(),rc=gl.createRenderbuffer(),rd=gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,ms);
    for(const [b,fm,at] of [[rc,FMT,gl.COLOR_ATTACHMENT0],[rd,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){gl.bindRenderbuffer(gl.RENDERBUFFER,b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,fm,w2,h2);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,b);}
    del.push(()=>{gl.deleteFramebuffer(ms);gl.deleteRenderbuffer(rc);gl.deleteRenderbuffer(rd);});
    const mips=[];for(let i=1;i<=LEVELS;i++)mips.push(flat(Math.max(1,w2>>i),Math.max(1,h2>>i)));
    T={w:w2,h:h2,scene,ms,mips,del};gl.activeTexture(gl.TEXTURE0);
  }
  let X,Y,Z;
  /* az and el are offsets in degrees; `aim` returns the point the camera turns about to the same pixel */
  function aim(az,el0){const th=(52+az)*Math.PI/180,el=(17+el0)*Math.PI/180,ct=Math.cos(th),st=Math.sin(th),ce=Math.cos(el),se=Math.sin(el);
    X=[st,0,-ct];Y=[-ct*se,ce,-st*se];Z=[ct*ce,se,st*ce];}
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  let view=[1,1,0,0],w=1,h=1,dpr=1;
  const project=(p)=>[(dot(p,X)*view[0]+view[2]+1)*w/2,(1-dot(p,Y)*view[1]-view[3])*h/2];
  function size(){
    w=cv.clientWidth;h=cv.clientHeight;dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(2.4e6/Math.max(1,w*h)));
    const W2=Math.max(1,Math.round(w*dpr)),H2=Math.max(1,Math.round(h*dpr));if(cv.width!==W2||cv.height!==H2){cv.width=W2;cv.height=H2;}
    targets(W2,H2);
    /* height sets the scale; a narrow stage stands further back and
       looks further left, because the bars under the finished block are what the figure is for */
    const narrow=w<620,s=h/(narrow?5.7:4.35);view=[2*s/w,2*s/h,narrow?.2:.04,narrow?.1:.06];
  }
  let mirror=0;                       /* >0 while the reflection is being drawn */
  function quad(P,U,V,o){
    const u=Q.u;gl.uniform3fv(u.uP,P);gl.uniform3fv(u.uU,U);gl.uniform3fv(u.uV,V);
    gl.uniform2fv(u.uT,o.t||[0,1]);gl.uniform2fv(u.uTu,o.tu||[1,0]);gl.uniform2fv(u.uTv,o.tv||[0,-1]);
    gl.uniform1i(u.uMode,o.mode||0);gl.uniform1f(u.uLayer,o.layer||0);gl.uniform1f(u.uShade,o.shade===undefined?1:o.shade);
    gl.uniform1f(u.uClean,o.clean===undefined?1:o.clean);gl.uniform1f(u.uFrom,o.from||0);gl.uniform2f(u.uMir,mirror,FLOOR);
    gl.uniform4fv(u.uCol,[...(o.col||[1,1,1]),o.a===undefined?1:o.a]);gl.uniform4fv(u.uRim,[...(o.rim||[0,0,0]),o.rim?(o.rimA||.9):0]);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  const sheet=(x,y,o,s=1)=>quad([x,y-SH*s/2,SW*s/2],[0,0,-SW*s],[0,SH*s,0],o);
  /* everything transparent is queued and drawn far to near; nearer means later in time */
  function draw(tau,S,bars,cam){
    aim(cam[0],cam[1]);size();
    /* `real` things have a reflection; light, glass and the bars under the floor do not */
    const k=Math.floor(tau),f=tau-k,q=[],lines=[],grains=[];
    const add=(z,fn,real)=>q.push([z,fn,real]);
    const film=2*(k-1)+2*seg(f,0,.2),xOf=(t)=>(t-film-2)*D;
    const who=(kk)=>mod(kk,2)?COL.B:COL.A,oL=(t)=>N+mod(t,N),lL=(kk)=>2*N+mod(kk,K);
    const rise=S.prop?seg(f,.22,.4):0,/* the shared frame is poured first and alone, so the pair can be compared with nothing around it */
      drop=seg(f,.4,.5),swap=seg(f,.75,.82),rest=seg(f,.74,.86),fuse=seg(f,.88,1);
    const scan=clamp((f-.2)/.2),sx=xOf(2*k)-.42*D+scan*4.84*D,flash=(x)=>scan>0&&scan<1?Math.exp(-(((x-sx)/(.45*D))**2)):0;
    /* the film going in */
    for(let t=2*k-4;t<=2*k+13;t++){
      const x=xOf(t);let a=1;
      if(t<2*k)a=1-seg(f,.0,.2)-(t<2*k-2?1:0);
      a*=1-clamp((x-4.2)/2.2);
      if(a<=.01)continue;
      const inside=t>=2*k&&t<=2*k+4,fed=S.prop&&(t===2*k?rise>=.98:t===2*k-2);
      add(x,()=>sheet(x,TOP,{layer:fed?oL(t):mod(t,N),a,shade:inside||t<2*k?1:.62,rim:fed?lit(COL.ink,1.25):inside?lit(who(k),.35+1.5*flash(x)):[.3,.36,.32],rimA:fed?1:.7}));
    }
    /* the window reads: a plane of its own light crosses the five frames, and each rim answers */
    if(scan>0&&scan<1)add(sx,()=>{gl.depthMask(false);quad([sx,TOP-.6,.76],[0,0,-1.52],[0,1.2,0],{mode:5,col:lit(who(k),1.5),a:Math.sin(Math.PI*scan)});gl.depthMask(true);});
    /* propagation: the last window's middle pour rises straight up into this window's first inlet */
    if(rise>0&&rise<.98){const x=xOf(2*k);const y=BOT+(TOP-BOT)*rise;
      add(x+.03,()=>{gl.depthMask(false);quad([x+.03,BOT-SH/2,SW/2],[0,0,-SW],[0,y-BOT+SH*.5,0],{mode:4,col:lit(COL.ink,.9),a:Math.sin(Math.PI*rise)});gl.depthMask(true);
        sheet(x+.03,y,{layer:oL(2*k),rim:lit(COL.ink,1.9),rimA:1});});}
    /* delivered frames: slabs that have fused into one block of video */
    const slab=(t,thick,a)=>{
      const x=xOf(t),kk=Math.floor((t-1)/2),c=who(kk),l=oL(t),y0=BOT-SH/2,z=SW/2,fade=a*(1-clamp((-x-6.2)/2));
      if(fade<=.01)return;
      add(x,()=>{
        if(thick>.004){
          quad([x-thick,y0,z],[thick,0,0],[0,SH,0],{layer:l,t:[.012,1],tu:[0,0],a:fade,shade:.96});
          quad([x-thick,y0+SH,z],[thick,0,0],[0,0,-SW],{layer:l,t:[0,.01],tu:[0,0],tv:[1,0],a:fade,shade:1.12});
          quad([x-thick,y0+SH+.012,z],[thick,0,0],[0,0,-.075],{mode:1,col:lit(c,1.25),a:fade});
        }
        sheet(x,BOT,{layer:l,a:fade,rim:c,rimA:.55});
      },true);
    };
    for(let t=2*k-22;t<=2*k;t++)slab(t,D,1);
    /* change across each cut between slabs: a glow on the block, a bar hanging below it */
    const bar=(t,g)=>{const x=xOf(t-1),fade=g*(1-clamp((-x-6.2)/2)),lv=bars[mod(t,N)]/S.full,hgt=lv*.86;
      if(fade<=.01)return;
      add(x+.01,()=>{gl.depthMask(false);
        quad([x-.17*D,BOT-SH/2,SW/2+.004],[.34*D,0,0],[0,SH,0],{mode:3,layer:oL(t),t:[.03,1],tu:[0,0],col:lit(COL.hot,1.25),a:fade});
        quad([x-.17*D,BOT+SH/2+.006,SW/2],[.34*D,0,0],[0,0,-SW],{mode:3,layer:oL(t),t:[0,.03],tu:[0,0],tv:[1,0],col:lit(COL.hot,1.25),a:fade});gl.depthMask(true);
        quad([x-.1*D,BOT-SH/2-.07-hgt*g,SW/2],[.2*D,0,0],[0,hgt*g,0],{mode:1,col:lit(COL.hot,.72+1.1*lv),a:fade});});};
    for(let t=2*k-20;t<=2*k;t++)bar(t,1);
    if(fuse>0){bar(2*k+1,fuse);bar(2*k+2,fuse);}
    /* this window's three pours, and the previous window's pour still standing at the shared frame */
    const xs=xOf(2*k+1),part=seg(f,.44,.54)*(1-swap),xa=xs-.12*D*part,xb=xs+.95*D*part;
    if(swap<1)add(xa,()=>sheet(xa,BOT,{layer:lL(k-1),a:1-swap,rim:lit(who(k-1),1.1),rimA:1}),true);
    /* when the two versions are forced into one, the jolt is as bright as they were far apart */
    const snap=Math.exp(-(((f-.8)/.028)**2))*clamp(2.2*S.gap[mod(k-1,K)]/S.full);
    if(f>.38&&f<.7)grains.push([xOf(2*k+1),(f-.38)/.32,1]);
    if(f>.72)for(const i of [2,3])grains.push([xOf(2*k+i),(f-.72)/.28,i]);
    for(let i=0;i<3;i++){
      const t=2*k+1+i,go=i?rest:drop,x=i?xOf(t):xb;
      if(go<=0)continue;
      if(i<2&&fuse>0)slab(t,D*fuse,1);
      else add(x+.02,()=>sheet(x,TOP+(BOT-TOP)*go,{layer:i===2?lL(k):oL(t),from:mod(t,N),clean:clamp(go*1.15),a:clamp(go*3),
        col:lit(who(k),1.3),rim:i?lit(who(k),1.1+1.1*Math.sin(Math.PI*go)):mix3(lit(who(k),1.1+1.1*Math.sin(Math.PI*go)),lit(COL.hot,1+4*S.gap[mod(k-1,K)]/S.full),snap),rimA:1}),true);
    }
    /* their difference, set down below the pair */
    const dv=seg(f,.53,.6)*(1-seg(f,.8,.88)),xd=(xa+xb)/2+.1;
    if(dv>0)add(xd,()=>sheet(xd,DIFF+.3*(1-seg(f,.53,.6)),{mode:2,layer:lL(k-1),col:COL.hot,a:dv,rim:lit(COL.hot,.5+1.4*S.gap[mod(k-1,K)]/S.full),rimA:.9},.85));
    /* the two positions of the window. Both ride on the film, so their overlap is visible */
    const box=(kk,a)=>{if(a<=.01)return;const x0=xOf(2*kk)-.42*D,x1=xOf(2*kk+4)+.42*D,y0=TOP-.6,y1=TOP+.6,z=.76,c=who(kk);
      const p=(i)=>[i&1?x1:x0,i&2?y1:y0,i&4?z:-z];
      add(-99,()=>{gl.depthMask(false);quad([x0,y0,-z],[x1-x0,0,0],[0,0,2*z],{mode:1,col:c,a:a*.2});quad([x0,y0,-z],[x1-x0,0,0],[0,y1-y0,0],{mode:1,col:c,a:a*.1});gl.depthMask(true);});
      for(const [i,j] of [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]])lines.push([p(i),p(j),lit(c,1.45),a]);};
    box(k-1,1-seg(f,.2,.42));box(k,seg(f,.04,.2));
    /* 1. the scene, reflection first, into the float target */
    gl.enable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER,T.ms);gl.viewport(0,0,T.w,T.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const P of [Q,L,G]){gl.useProgram(P.p);gl.uniform3fv(P.u.uX,X);gl.uniform3fv(P.u.uY,Y);gl.uniform3fv(P.u.uZ,Z);gl.uniform4fv(P.u.uView,view);}
    gl.useProgram(Q.p);gl.uniform1i(Q.u.uTex,0);q.sort((a,b)=>a[0]-b[0]);
    mirror=.34;for(const [,fn,real] of q)if(real)fn();mirror=0;gl.clear(gl.DEPTH_BUFFER_BIT);
    for(const [,fn] of q)fn();
    gl.useProgram(L.p);gl.uniform3f(L.u.uPx,T.w/2,T.h/2,.8*dpr);
    for(const [a,b,c,al] of lines){gl.uniform3fv(L.u.uA,a);gl.uniform3fv(L.u.uB,b);gl.uniform4f(L.u.uCol,...c,al);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
    gl.useProgram(G.p);gl.depthMask(false);gl.uniform1f(G.u.uDpr,dpr);gl.uniform3fv(G.u.uCol,who(k));
    for(const [x,go,sd] of grains){gl.uniform3f(G.u.uP,x,TOP-.35*clamp(go*1.6),0);gl.uniform1f(G.u.uGo,go);gl.uniform1f(G.u.uSeed,sd+mod(k,K)*3.1);gl.drawArrays(gl.POINTS,0,1500);}
    gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,T.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,T.scene.f);
    gl.blitFramebuffer(0,0,T.w,T.h,0,0,T.w,T.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    /* 2. what is brighter than white spills */
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.activeTexture(gl.TEXTURE1);
    const pass=(P,src,dst)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,dst.f);gl.viewport(0,0,dst.w,dst.h);gl.bindTexture(gl.TEXTURE_2D,src.x);
      gl.uniform1i(P.u.uS,1);gl.uniform2f(P.u.uE,.5/src.w,.5/src.h);gl.drawArrays(gl.TRIANGLES,0,3);};
    if(hdr){
      gl.useProgram(DN.p);T.mips.forEach((m,i)=>{gl.uniform1f(DN.u.uCut,i?0:1);pass(DN,i?T.mips[i-1]:T.scene,m);});
      gl.useProgram(UP.p);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      for(let i=LEVELS-1;i>0;i--)pass(UP,T.mips[i],T.mips[i-1]);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.BLEND);
    }
    /* 3. the room behind it, and out */
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,T.w,T.h);gl.useProgram(CO.p);
    gl.bindTexture(gl.TEXTURE_2D,T.scene.x);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,T.mips[0].x);
    gl.uniform1i(CO.u.uS,1);gl.uniform1i(CO.u.uB,2);gl.uniform1f(CO.u.uGlow,hdr?.55:0);gl.uniform3fv(CO.u.uBg,COL.bg);
    gl.uniform2f(CO.u.uAsp,w/h,1);const c=project([xOf(2*k+2),.1,0]);gl.uniform4f(CO.u.uLamp,c[0]/w*2-1,1-c[1]/h*2,0,.55);
    gl.drawArrays(gl.TRIANGLES,0,3);gl.activeTexture(gl.TEXTURE0);
    const shown=seg(f,.04,.2);
    return {w,h,k,f,
      box:{p:project([xOf(2*k)-.42*D,TOP+.6,.76]),a:shown},
      feed:{p:project([xOf(2*k),(TOP+BOT)/2,SW/2]),a:S.prop?seg(f,.2,.26)*(1-seg(f,.42,.48)):0},
      twin:{p:project([xb,BOT,-SW/2]),a:seg(f,.5,.56)*(1-seg(f,.71,.75))},
      diff:{p:project([xd,DIFF,-SW*.425]),a:dv},gap:S.gap[mod(k-1,K)],
      bars:{p:project([w<620?-2.6:-4.6,BOT-SH/2-1.22,SW/2]),a:1},
      done:{p:project([-6.6,BOT+SH/2,-SW/2]),a:1}};
  }
  return {draw,noisy(fr){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);fr.forEach((x,t)=>put(t,x));},
    /* `show` is what the colours come from (plain or exaggerated); the alpha is always the plain one */
    load(S,show){const pack=(o,ref,c)=>{const p=rgba(o,ref,GAP_GAIN);if(c)for(let i=0;i<PX;i++)for(let j=0;j<3;j++)p[4*i+j]=255*c[3*i+j];return p;};
      S.out.forEach((o,t)=>put(N+t,pack(o,S.out[mod(t-1,N)],show&&show.out[t])));
      S.last.forEach((o,i)=>put(2*N+i,pack(o,S.out[(2*i+3)%N],show&&show.last[i])));gl.generateMipmap(gl.TEXTURE_2D_ARRAY);},
    lost:()=>gl.isContextLost()};
}

/* ── the page around it ────────────────────────────────────────────────────────────────────── */
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const rnd=(a)=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const breathe=()=>new Promise(r=>setTimeout(r,0));
async function boot(){
  const status=$('btStatus'),stageEl=$('btStage'),film=$('btFilm'),pic=$('btPic'),ctx=pic.getContext('2d');
  /* without WebGL2 the clip, the steps and the bars still run; only the machine is missing */
  let stage=null,why='';
  try{stage=makeStage(film);}catch(e){console.warn(e);film.hidden=true;why='The 3D view needs WebGL2, which this browser did not provide. The clip below still plays.';}
  const img=new Image();img.src=film.dataset.src;await img.decode();
  /* the crop: the spire, the sky it stands in (flicker shows most on flat tone) and lit windows */
  const c2=document.createElement('canvas');c2.width=W;c2.height=H;
  const c2x=c2.getContext('2d',{willReadFrequently:true});c2x.imageSmoothingQuality='high';
  c2x.drawImage(img,78,208,533,400,0,0,W,H);
  const src=c2x.getImageData(0,0,W,H).data,clean=new Float32Array(PX*3);
  for(let i=0;i<PX;i++)for(let j=0;j<3;j++)clean[3*i+j]=src[4*i+j]/255;
  const r=rnd(20221024),noisy=[],frames=[];
  for(let t=0;t<N;t++){
    const x=new Float32Array(PX*3);
    for(let i=0;i<x.length;i+=2){const m=SIGMA*Math.sqrt(-2*Math.log(1-r())),a=6.283185307*r();x[i]=clean[i]+m*Math.cos(a);x[i+1]=clean[i+1]+m*Math.sin(a);}
    noisy.push(rgba(x));frames.push(shrink(x));
    status.textContent=`Denoising frame ${t+1} of ${N}…`;await breathe();
  }
  const sims=[];
  for(const s of STEPS){sims.push({...simulate(frames,s),prop:s.prop});await breathe();}
  const full=Math.max(...sims[0].change);sims.forEach(s=>{s.full=full;});
  const flat=sims.map(s=>s.out.map(o=>rgba(o)));
  /* the same pixels with their deviation from the clip's own mean multiplied, for the amplified view */
  const LOUD=4,big=sims.map(s=>{const m=new Float32Array(PX*3);for(const o of s.out)for(let i=0;i<m.length;i++)m[i]+=o[i]/N;
    const up=(o)=>o.map((v,i)=>m[i]+LOUD*(v-m[i]));return {out:s.out.map(up),last:s.last.map(up)};}),loud=big.map(s=>s.out.map(o=>rgba(o)));
  if(stage)stage.noisy(noisy);
  status.hidden=!!stage;status.textContent=why;stageEl.classList.add('ready');

  const st={i:0,tau:1.7,play:!calm.matches,fr:0,wipe:.5,dirty:true,seen:true,bars:sims[0].change.slice(),cam:[0,0],to:[0,0],age:0};
  const labels={box:$('btLBox'),feed:$('btLFeed'),twin:$('btLTwin'),diff:$('btLDiff'),bars:$('btLBars'),done:$('btLDone')};
  const blit=(px)=>ctx.putImageData(new ImageData(px,W,H),0,0);
  function picture(){
    const set=$('btLoud').checked?loud:flat,t=Math.floor(st.fr)%N,cut=Math.round(st.wipe*W);
    blit(set[st.i][t]);
    if(cut>0)ctx.putImageData(new ImageData(st.i?set[0][t]:noisy[t],W,H),0,0,0,0,cut,H);
  }
  function machine(){
    if(!stage||stage.lost())return;
    const L=stage.draw(st.tau,sims[st.i],st.bars,st.cam);
    for(const n in labels){const e=labels[n],{p,a}=L[n];e.style.opacity=a.toFixed(2);
      const w=e.offsetWidth,x=clamp(p[0],8,Math.max(8,L.w-w-8));e.style.transform=`translate(${x.toFixed(1)}px,${p[1].toFixed(1)}px)`;}
    const B=mod(L.k,2);labels.box.className='btl '+(B?'lB':'lA');$('btWho').textContent=B?'Window B':'Window A';
    $('btGap').textContent=L.gap.toFixed(1);
  }
  const paint=()=>{if(stage)stage.load(sims[st.i],$('btLoud').checked?big[st.i]:null);st.dirty=true;};
  function pick(i){
    st.i=i;const S=sims[i];paint();
    document.querySelectorAll('#btSteps button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
    $('btSay').textContent=STEPS[i].say;
    $('btLeft').textContent=i?'Blocks alone':'Noisy input';$('btRight').textContent=STEPS[i].name.replace('+ ','With ');
    for(const [n,v] of [['Hand',S.hand],['In',S.inside]]){$('bt'+n).textContent=v.toFixed(1);$('bt'+n+'Bar').style.setProperty('--p',(v/sims[0].hand).toFixed(4));}
  }
  const play=(on)=>{st.play=on;$('btPlay').textContent=on?'Pause':'Play';};
  document.querySelectorAll('#btSteps button').forEach((b,j)=>{b.onclick=()=>pick(j);b.disabled=false;});
  $('btPlay').onclick=()=>play(!st.play);$('btPlay').disabled=false;
  $('btLoud').onchange=paint;$('btLoud').disabled=false;
  const wipe=$('btWipe'),setWipe=()=>{st.wipe=+wipe.value/100;$('btFrame').style.setProperty('--w',st.wipe);st.dirty=true;};
  wipe.oninput=setWipe;setWipe();
  /* drag winds the film; a vertical swipe still scrolls the page (touch-action:pan-y) */
  let grab=null;
  film.onpointerdown=(e)=>{if(e.button)return;grab={x:e.clientX,tau:st.tau};film.setPointerCapture(e.pointerId);};
  film.onpointermove=(e)=>{if(grab){st.tau=grab.tau-(e.clientX-grab.x)/260;st.dirty=true;}};
  film.onpointerup=film.onpointercancel=()=>{grab=null;};
  film.onkeydown=(e)=>{const d={ArrowRight:.1,ArrowLeft:-.1}[e.key];if(d){e.preventDefault();play(false);st.tau+=d;st.dirty=true;}
    else if(e.key===' '){e.preventDefault();play(!st.play);}};
  new ResizeObserver(()=>{st.dirty=true;}).observe(film);
  new IntersectionObserver(es=>{st.seen=es[es.length-1].isIntersecting;}).observe($('btPanel'));
  calm.addEventListener('change',()=>{if(calm.matches)play(false);});
  /* the camera leans toward the pointer and drifts a little on its own; neither under reduced motion */
  $('btStage').onpointermove=(e)=>{if(calm.matches||e.pointerType==='touch')return;const b=film.getBoundingClientRect();
    st.to=[-4.6*((e.clientX-b.left)/b.width-.5),3.6*((e.clientY-b.top)/b.height-.5)];};
  $('btStage').onpointerleave=()=>{st.to=[0,0];};
  let was=performance.now(),shown=-1;
  const tick=(now)=>{
    const dt=clamp((now-was)/1000,0,.05);      /* never negative: a first rAF stamp can precede `was` */
    was=now;requestAnimationFrame(tick);
    if(!st.seen)return;
    if(st.play){if(!grab)st.tau+=dt/5.2;st.fr+=dt*12;}           /* 5.2 s a window; the clip at 12 fps */
    const fr=Math.floor(st.fr)%N;
    if(st.dirty||fr!==shown){picture();shown=fr;}
    let moving=st.play;
    if(!calm.matches){
      if(st.play)st.age+=dt;
      const e=1-Math.exp(-dt*4),want=[st.to[0]+1.2*Math.sin(st.age*.31),st.to[1]+.7*Math.sin(st.age*.23)];
      for(const i of [0,1]){const d=want[i]-st.cam[i];if(Math.abs(d)>.004){st.cam[i]+=d*e;moving=true;}}
    }
    /* the bars travel to their new heights, so a step is seen to change them */
    const goal=sims[st.i].change;
    for(let t=0;t<N;t++){const d=goal[t]-st.bars[t];if(d){st.bars[t]=calm.matches||Math.abs(d)<.01?goal[t]:st.bars[t]+d*(1-Math.exp(-dt*7));moving=true;}}
    if(st.dirty||moving)machine();
    st.dirty=false;
  };
  pick(0);play(st.play);requestAnimationFrame(tick);
  window.__beat={sims,st};             /* read by the headless check, and handy in a console */
}
boot().catch(e=>{console.warn(e);$('btStatus').hidden=false;
  $('btStatus').textContent='This figure could not start in this browser.';});
}
