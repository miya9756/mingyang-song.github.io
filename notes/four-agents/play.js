/* THE PLAYABLE FIGURE. One point of a real cloth, its row of numbers, and two players who guess along.

   cloth.bin is the table of one public archive of the Trajectory Encoder Agent (garment 22 of the ClothTransformer
   dataset, CC BY 4.0): 3616 points by 192 whole numbers, in the order in which the program reads them, so the
   neighbours of a point always come before it. The drawn motion is made from the first 16 columns of that table.

   The learner here is the article's idea at its smallest: four neighbours, and after every number a small
   least-squares fit of their weights to the numbers of the row read so far (equations 2 and 3 of the paper).
   Nothing is precomputed: every guess, score and total is worked out here. Without WebGL or without this script
   the four still pictures below the game stay open instead. */
(function(){
  'use strict';
  var box=document.getElementById('play'),still=document.getElementById('still');
  if(!box||!window.DecompressionStream||!window.fetch||!window.IntersectionObserver)return;
  var canvas=box.querySelector('canvas'),gl=canvas.getContext('webgl',{alpha:true,antialias:true});
  if(!gl)return;

  var one=function(s){return box.querySelector(s)},NS='http://www.w3.org/2000/svg';
  var GIVEN=3,ROUNDS=10,KEEP=.98,NEAR=4,NAMES='abcd',START=1172;
  var calm=matchMedia('(prefers-reduced-motion: reduce)');
  function el(tag,at,text){var e=document.createElementNS(NS,tag);for(var k in at)e.setAttribute(k,at[k]);if(text!=null)e.textContent=text;return e}
  function num(v){return String(v).replace('-','\u2212')}
  function big(v){return v.toLocaleString('en')}

  /* ---- the table ---- */
  var V,K,F,D,T,scale,curves,near,faces,W,unit;
  function read(buffer){
    var head=new Uint16Array(buffer,0,5);V=head[0];K=head[1];F=head[2];D=head[3];T=head[4];
    var at=10,bytes=new Uint8Array(buffer);
    scale=new Float32Array(buffer.slice(at,at+4*D));at+=4*D;
    curves=new Int16Array(buffer.slice(at,at+6*D*T));at+=6*D*T;
    function planes(n){var out=new Uint16Array(n);for(var i=0;i<n;i++)out[i]=bytes[at+i]|bytes[at+n+i]<<8;at+=2*n;return out}
    near=planes(V*NEAR);for(var i=0;i<V*NEAR;i++)near[i]=(i/NEAR|0)-near[i];
    faces=planes(3*F);for(var f=0,last=0;f<3*F;f++){var z=faces[f];last+=z&1?z+1>>1:-(z>>1);faces[f]=last}
    var coded=planes(V*K);W=new Int16Array(V*K);          // a column after the other
    unit=new Float64Array(K);
    for(var k=0;k<K;k++){
      var sum=0;
      for(var v=0;v<V;v++){
        var e=coded[k*V+v],m=free(v)?0:Math.floor(total(k,v)/NEAR+.5);
        W[k*V+v]=m+(e&1?e+1>>1:-(e>>1));
        if(!free(v))sum+=Math.abs(W[k*V+v]-total(k,v)/NEAR);
      }
      unit[k]=1/(sum/V+1);                                // brings the columns to one scale
    }
  }
  function free(v){return near[NEAR*v]===v}               // the first four points have no four neighbours
  function total(k,v){var s=0;for(var j=0;j<NEAR;j++)s+=W[k*V+near[NEAR*v+j]];return s}

  /* ---- the two players ---- */
  // What a miss costs in a simple code for whole numbers (Elias gamma): the larger the miss, the more bits.
  function bits(miss){return 2*(31-Math.clz32(miss>0?2*miss:1-2*miss))+1}

  function Learner(v){this.v=v;this.A=new Float64Array(NEAR*NEAR);this.b=new Float64Array(NEAR);this.w=new Float64Array(NEAR);this.k=0}
  Learner.prototype.guess=function(){                     // the plain average, and the average leaned by the weights
    var mean=total(this.k,this.v)/NEAR,g=mean;
    for(var j=0;j<NEAR;j++)g+=this.w[j]*(W[this.k*V+near[NEAR*this.v+j]]-mean);
    return [Math.round(mean),Math.round(g)];
  };
  Learner.prototype.trust=function(){                     // what each neighbour counts in the guess; they add up to 1
    var rest=1;for(var j=0;j<NEAR;j++)rest-=this.w[j];
    return Array.from(this.w,function(w){return w+rest/NEAR});
  };
  Learner.prototype.learn=function(){                     // the number is known now: fit the weights to all so far
    var k=this.k++,s=unit[k],mean=total(k,this.v)/NEAR,x=[],A=this.A,b=this.b,i,j;
    var y=(W[k*V+this.v]-mean)*s;
    for(j=0;j<NEAR;j++)x.push((W[k*V+near[NEAR*this.v+j]]-mean)*s);
    for(i=0;i<NEAR;i++){b[i]=b[i]*KEEP+x[i]*y;for(j=0;j<NEAR;j++)A[NEAR*i+j]=A[NEAR*i+j]*KEEP+x[i]*x[j]}
    if(this.k>=GIVEN)solve(A,b,1+.05*k,this.w);
  };
  var L=new Float64Array(NEAR*NEAR);
  function solve(A,b,ridge,w){                            // (A + ridge) w = b, by Cholesky
    var i,j,l,s;
    for(i=0;i<NEAR;i++)for(j=0;j<=i;j++){
      s=A[NEAR*i+j]+(i===j?ridge:0);
      for(l=0;l<j;l++)s-=L[NEAR*i+l]*L[NEAR*j+l];
      L[NEAR*i+j]=i===j?Math.sqrt(s):s/L[NEAR*j+j];
    }
    for(i=0;i<NEAR;i++){s=b[i];for(l=0;l<i;l++)s-=L[NEAR*i+l]*w[l];w[i]=s/L[NEAR*i+i]}
    for(i=NEAR-1;i>=0;i--){s=w[i];for(l=i+1;l<NEAR;l++)s-=L[NEAR*l+i]*w[l];w[i]=s/L[NEAR*i+i]}
  }

  /* ---- the game ---- */
  var who,game,phase,mine,score,trusts,rows,race=null,keys=false;    // phase: guess, seen, done, run, end
  var board=one('.board svg'),slide=one('.board input'),ask=one('.ask'),say=one('.say'),go=one('.go'),all=one('.all');
  var HIST=4,STEP=25,LIVE=HIST*STEP+62,LANE=23;

  function span(k,out){                                   // the piece of the number line that is drawn: it knows only the neighbours,
                                                          // and makes room on both sides for what is out already
    var lo=1/0,hi=-1/0;
    for(var j=0;j<NEAR;j++){var c=W[k*V+near[NEAR*who+j]];lo=Math.min(lo,c);hi=Math.max(hi,c)}
    var mid=(lo+hi)/2,half=1.25*Math.max(hi-lo,4);
    (out||[]).forEach(function(v){half=Math.max(half,Math.abs(v-mid))});
    return {lo:Math.floor(mid-half),hi:Math.ceil(mid+half)};
  }
  function x(s,v){return 100*Math.max(0,Math.min(1,(v-s.lo)/(s.hi-s.lo)))+'%'}

  function start(v){
    who=v;game=new Learner(v);rows=[];trusts=[game.trust()];score=[0,0,0];race=null;paint=null;
    for(var k=0;k<GIVEN;k++){rows.push(k);game.learn();trusts.push(game.trust())}
    phase='guess';next();
  }
  function next(){
    phase='guess';
    var s=span(game.k);
    slide.min=s.lo;slide.max=s.hi;mine=game.guess()[0];slide.value=mine;slide.disabled=false;
    slide.setAttribute('aria-label','Your guess for number '+(game.k+1)+'. The neighbours have '+[0,1,2,3].map(function(j){return NAMES[j]+' '+num(W[game.k*V+near[NEAR*who+j]])}).join(', ')+'.');
    one('#sofar').textContent=rows.slice(-HIST).map(function(q){return 'Number '+(q+1)+' was '+num(W[q*V+who])+', with '+[0,1,2,3].map(function(j){return NAMES[j]+' '+num(W[q*V+near[NEAR*who+j]])}).join(', ')}).join('. ')+'.';
    if(keys)slide.focus({preventScroll:true});
    say.textContent='Your marker starts at the plain average of the four.';
    go.textContent='Guess';all.hidden=true;draw();
  }
  function lock(){                                        // the truth comes out
    var k=game.k,truth=W[k*V+who],g=game.guess();
    last={k:k,truth:truth,mine:mine,same:g[0],learnt:g[1]};
    score[0]+=bits(truth-mine);score[1]+=bits(truth-g[0]);score[2]+=bits(truth-g[1]);
    game.learn();trusts.push(game.trust());rows.push(k);
    keys=document.activeElement===slide;slide.disabled=true;if(keys)go.focus({preventScroll:true});
    var played=game.k-GIVEN;
    say.textContent='It was '+num(truth)+'. You were '+Math.abs(truth-mine)+' off, same trust '+Math.abs(truth-g[0])+', the learner '+Math.abs(truth-g[1])+'.';
    if(played===ROUNDS){
      phase='done';
      var you=score[0],same=score[1],lea=score[2];
      say.textContent+=' Ten numbers: '+(you<same&&you<lea?'you win, with '+you+' bits.':you<lea?'you beat the learner.':you<same?'you beat the same trust for all, but not the learner.':you===same&&same<=lea?'nobody did better than you.':you===same?'a tie with the same trust; the learner did better.':you===lea?'a tie with the learner; the same trust did better.':'the other two did better this time.');
      go.textContent='Let them finish the row';
    }else{phase='seen';go.textContent='Next number'}
    draw();
  }
  var last,paint=null;
  function finish(){                                      // the two go on alone to the end of the row
    phase='run';race=performance.now();go.textContent='Skip';say.textContent='';
  }
  function hop(){
    var k=game.k,truth=W[k*V+who],g=game.guess();
    last={k:k,truth:truth,same:g[0],learnt:g[1]};
    score[1]+=bits(truth-g[0]);score[2]+=bits(truth-g[1]);
    game.learn();trusts.push(game.trust());rows.push(k);
    if(game.k===K)over();
  }
  function over(){
    phase='end';race=null;pressed=performance.now();
    var less=Math.round(1000*(1-score[2]/score[1]))/10;
    say.textContent='Numbers '+(GIVEN+1)+' to '+K+' of this row: '+big(score[1])+' bits with the same trust for all, '+big(score[2])+' for the learner, '+
      (less>0?less+'\u00a0% less.':less<0?-less+'\u00a0% more. It does not win everywhere.':'the same.');
    go.textContent='Play another point';all.hidden=false;draw();
  }
  function everyone(){                                    // the same race for every point of the cloth
    var began=performance.now(),a=0,b=0,won=0,lost=0,n=0;paint=new Float32Array(V);
    for(var v=0;v<V;v++){
      if(free(v))continue;
      var L1=new Learner(v),s=0,l=0;
      while(L1.k<K){
        if(L1.k>=GIVEN){var g=L1.guess(),t=W[L1.k*V+v];s+=bits(t-g[0]);l+=bits(t-g[1])}
        L1.learn();
      }
      a+=s;b+=l;n++;if(l<s)won++;else if(l>s)lost++;
      paint[v]=Math.max(-1,Math.min(1,(s-l)/s/.12));
    }
    var ms=Math.round(performance.now()-began);
    tally={n:n,same:a,learner:b,won:won,lost:lost,ms:ms};
    say.innerHTML='All '+big(n)+' points that have four neighbours: '+Math.round(a/8000)+' kB with the same trust for all, '+Math.round(b/8000)+' kB for the learner, '+
      (100*(1-b/a)).toFixed(1)+'\u00a0% less. Look at the cloth: <b class="win">blue</b> where the learner is ahead ('+Math.round(100*won/n)+'\u00a0%), <b class="lose">orange</b> where it is behind ('+Math.round(100*lost/n)+'\u00a0%). Your browser worked that out in '+(ms/1000).toFixed(1)+' s.';
    go.focus({preventScroll:true});all.hidden=true;upload(paint);far();
  }
  var tally;

  /* ---- the board: number lines. x is in percent, so it relays itself at any width ---- */
  function disc(x,y,j,r,g){g.appendChild(el('circle',{class:'p f'+NAMES[j],cx:x,cy:y,r:r}))}
  function draw(){
    if(!W)return;
    var open=phase==='guess',g=document.createDocumentFragment(),k=open?game.k:last.k,s=span(k,open?[]:[last.truth,last.same,last.learnt]),i,j;
    var old=rows.slice(0,open?rows.length:-1).slice(-HIST);
    for(i=0;i<old.length;i++){                            // the numbers before, each on its own line
      var q=old[i],t=span(q,[W[q*V+who]]),y=(HIST-old.length+i)*STEP+14;
      g.appendChild(el('line',{class:'gr',x1:0,x2:'100%',y1:y,y2:y}));
      g.appendChild(el('text',{class:'t',x:0,y:y-4},'number '+(q+1)));
      for(j=NEAR-1;j>=0;j--)disc(x(t,W[q*V+near[NEAR*who+j]]),y,j,4.5,g);
      truthMark(g,x(t,W[q*V+who]),y-8,y+8);
    }
    g.appendChild(el('line',{class:'ax',x1:0,x2:'100%',y1:LIVE,y2:LIVE}));
    g.appendChild(el('text',{class:'t',x:0,y:LIVE+17},num(s.lo)));
    g.appendChild(el('text',{class:'t e',x:'100%',y:LIVE+17},num(s.hi)));
    function val(j){return W[k*V+near[NEAR*who+j]]}
    var groups=[],up=0,seen=-1;                           // letters above their dots: one label where dots coincide,
    [0,1,2,3].sort(function(a,b){return val(a)-val(b)}).forEach(function(j){      // a second storey where two would meet
      var p=(val(j)-s.lo)/(s.hi-s.lo),l=groups[groups.length-1];
      if(l&&p-l.p<.018){l.t+=' '+NAMES[j]}else groups.push({p:p,t:NAMES[j],x:x(s,val(j))});
    });
    groups.forEach(function(l){
      up=seen>=0&&l.p-seen<.012*l.t.length+.045?(up+1)%3:0;seen=l.p;
      if(up)g.appendChild(el('line',{class:'gr',x1:l.x,x2:l.x,y1:LIVE-11-13*up,y2:LIVE-8}));
      g.appendChild(el('text',{class:'n m',x:l.x,y:LIVE-13-13*up},l.t));
    });
    for(j=NEAR-1;j>=0;j--)disc(x(s,val(j)),LIVE,j,7,g);
    if(open){
      var mx=x(s,mine),me=el('g',{class:'me'});
      me.appendChild(el('line',{x1:mx,x2:mx,y1:LIVE-34,y2:LIVE+30}));
      me.appendChild(el('circle',{cx:mx,cy:LIVE+40,r:11}));
      var pct=parseFloat(mx),right=pct>100-12000/(board.clientWidth||300);
      me.appendChild(el('text',{class:'n'+(right?' e':''),x:mx,dx:right?-18:18,y:LIVE+45},'your guess '+num(mine)));
      g.appendChild(me);
    }else{
      truthMark(g,x(s,last.truth),LIVE-46,LIVE+30+3*LANE);
      var tp=parseFloat(x(s,last.truth));
      g.appendChild(el('text',{class:'n halo '+(tp<12?'':tp>88?'e':'m'),x:x(s,last.truth),y:LIVE-51},'truth '+num(last.truth)));
      [['you',last.mine,'f0'],['same trust',last.same,'u'],['learner',last.learnt,'fl']].forEach(function(r,i){
        var y=LIVE+36+i*LANE;
        if(r[1]==null)return;
        var a=x(s,r[1]),b=x(s,last.truth),off=Math.abs(r[1]-last.truth),pa=parseFloat(a);
        g.appendChild(el('line',{class:'miss',x1:a,x2:b,y1:y,y2:y}));
        g.appendChild(el('circle',{class:'p '+r[2],cx:a,cy:y,r:6}));
        // the label stands on the side away from the truth, else beyond the truth, else on the bar itself
        var text=r[0]+(off?', '+off+' off':', exact'),need=100*(6.3*text.length-6)/(board.clientWidth||300),lo=Math.min(pa,tp),hi=Math.max(pa,tp);
        var left=lo>need,beside=hi<100-need,side=pa<tp?(left?-1:beside?1:0):(beside?1:left?-1:0);
        g.appendChild(el('text',{class:'t halo'+(side<0?' e':side?'':' m'),x:(side<0?lo:side?hi:(lo+hi)/2)+'%',dx:13*side,y:y+4.5},text));
      });
    }
    board.replaceChildren(g);
    ask.textContent=phase==='guess'?'Number '+(k+1)+': where does it lie?':'Number '+(k+1)+' of '+K;
    meters();chart();
  }
  function truthMark(g,x,a,b){g.appendChild(el('line',{class:'tr',x1:x,x2:x,y1:a,y2:b}))}

  function meters(){                                      // bits so far
    var most=Math.max(score[0],score[1],score[2],60),alone=phase==='run'||phase==='end';
    box.querySelectorAll('.score li').forEach(function(li,i){
      li.querySelector('i').style.width=100*score[i]/most+'%';
      li.querySelector('b').textContent=big(score[i])+(i===0&&alone?' for 10':'');
      li.classList.toggle('past',i===0&&alone);
    });
  }

  var graph=one('.chart');
  function chart(){                                       // the learner's trust, number by number
    var n=trusts.length,top=Math.max(16,n),lo=-.5,hi=1,h=118,g=document.createDocumentFragment(),j;
    function X(i){return 100*i/top}
    function Y(t){return 6+h*(hi-Math.max(lo,Math.min(hi,t)))/(hi-lo)}
    [[1,'1'],[.5,'0.5'],[0,'0'],[-.5,'\u22120.5']].forEach(function(r){
      g.appendChild(el('line',{class:r[0]?'gr':'ax',x1:0,x2:'100%',y1:Y(r[0]),y2:Y(r[0])}));
      g.appendChild(el('text',{class:'t e',x:-8,y:Y(r[0])+4.5},r[1]));
    });
    var inner=el('svg',{class:'lines',width:'100%',height:h+12,viewBox:'0 0 100 '+(h+12),preserveAspectRatio:'none'});
    for(j=NEAR-1;j>=0;j--){
      var d='M0 '+Y(trusts[0][j]).toFixed(1);
      for(var i=1;i<n;i++)d+='H'+X(i).toFixed(2)+'V'+Y(trusts[i][j]).toFixed(1);
      inner.appendChild(el('path',{class:'l l'+NAMES[j],d:d+'H'+X(n).toFixed(2),'vector-effect':'non-scaling-stroke'}));
    }
    g.appendChild(inner);
    var now=trusts[n-1],ys=[0,1,2,3].sort(function(a,b){return now[b]-now[a]}),y=-1e9;
    ys.forEach(function(j){y=Math.max(y+13,Y(now[j])+4.5);g.appendChild(el('text',{class:'n',x:X(n)+'%',dx:7,y:y},NAMES[j]))});
    graph.replaceChildren(g);
    graph.setAttribute('aria-label','What each neighbour counts for in the learner\u2019s guess now: '+now.map(function(t,j){return NAMES[j]+' '+num(t.toFixed(2))}).join(', ')+'.');
  }

  /* ---- hands ---- */
  var pad=one('.board');
  function put(e){
    var r=board.getBoundingClientRect(),s=span(game.k);
    mine=Math.round(s.lo+Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*(s.hi-s.lo));slide.value=mine;draw();
  }
  pad.addEventListener('pointerdown',function(e){if(phase!=='guess'||e.button)return;pad.setPointerCapture(e.pointerId);pad.drag=true;pad.was=mine;put(e)});
  pad.addEventListener('pointermove',function(e){if(pad.drag&&phase==='guess')put(e)});
  pad.addEventListener('pointerup',function(){pad.drag=false});
  pad.addEventListener('pointercancel',function(){         // the finger was scrolling the page: give the guess back
    if(pad.drag&&phase==='guess'){mine=pad.was;slide.value=mine;draw()}pad.drag=false;
  });
  slide.addEventListener('input',function(){mine=+slide.value;draw()});
  slide.addEventListener('keydown',function(e){            // an arrow moves the marker by a hundredth of the line; with shift, by one
    var way={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(!way)return;
    e.preventDefault();slide.value=mine+way*(e.shiftKey?1:Math.max(1,Math.round((slide.max-slide.min)/100)));mine=+slide.value;draw();
  });
  var pressed=0;                                          // one press is one step: not a double click, not a key held down
  one('form').addEventListener('keydown',function(e){if(e.key==='Enter'&&e.repeat)e.preventDefault()});
  one('form').addEventListener('submit',function(e){
    e.preventDefault();
    if(!game||performance.now()-pressed<400)return;
    pressed=performance.now();
    if(phase==='guess')lock();
    else if(phase==='seen')next();
    else if(phase==='done')finish();
    else if(phase==='run'){while(phase==='run')hop()}
    else another();
  });
  all.addEventListener('click',everyone);
  function another(){var v;do v=4+Math.floor(Math.random()*(V-4));while(free(v));choose(v)}
  one('.other').addEventListener('click',another);
  one('.view').addEventListener('click',function(){close?far():closer()});
  one('.run').addEventListener('click',function(){moving=!moving;label()});
  function label(){one('.run').textContent=moving?'Pause':'Play';one('.view').textContent=close?'Whole cloth':'Close up'}
  function choose(v){start(v);upload(null);closer()}

  /* ---- the cloth ---- */
  var P,N,shown,paintBuffer,pos,nor,lines=0,prog,at={};
  var time=0,moving=!calm.matches,close=true,cam={yaw:0,pitch:0,zoom:1,x:0,y:0,z:0},aim={yaw:0,pitch:0,zoom:1};
  function shader(type,text){var s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);gl.attachShader(prog,s)}
  function buffer(kind,data,use){var b=gl.createBuffer();gl.bindBuffer(kind,b);gl.bufferData(kind,data,use);return b}
  function build(){
    prog=gl.createProgram();
    shader(gl.VERTEX_SHADER,'attribute vec3 p,n;attribute float w;uniform mat3 R;uniform vec3 c;uniform vec2 s;uniform float lift;varying vec3 m;varying float q;'+
      'void main(){vec3 v=R*(p-c);m=R*n;q=w;gl_Position=vec4(v.xy*s,-v.z*.8-lift,1.);}');
    shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform vec3 cloth,win,lose,seam;uniform float line;varying vec3 m;varying float q;'+
      'void main(){if(line>0.){gl_FragColor=vec4(seam*line,line);return;}vec3 u=normalize(m);if(u.z<0.)u=-u;float l=.5+.5*max(dot(u,normalize(vec3(-.45,.55,.75))),0.);'+
      'vec3 k=mix(cloth,q>0.?win:lose,min(abs(q),1.)*.85);gl_FragColor=vec4(k*l,1.);}');
    gl.linkProgram(prog);gl.useProgram(prog);
    ['R','c','s','lift','cloth','win','lose','seam','line'].forEach(function(n){at[n]=gl.getUniformLocation(prog,n)});
    P=new Float32Array(3*V);N=new Float32Array(3*V);
    pos=buffer(gl.ARRAY_BUFFER,P,gl.DYNAMIC_DRAW);nor=buffer(gl.ARRAY_BUFFER,N,gl.DYNAMIC_DRAW);
    paintBuffer=buffer(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);
    at.tri=buffer(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);
    var seen=new Set(),edge=[];
    for(var i=0;i<faces.length;i+=3)for(var j=0;j<3;j++){
      var a=faces[i+j],b=faces[i+(j+1)%3],key=a<b?a*V+b:b*V+a;
      if(!seen.has(key)){seen.add(key);edge.push(a,b)}
    }
    lines=edge.length;at.seg=buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(edge),gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    shown=new Float32Array(V*D);
    for(var v=0;v<V;v++)for(var d=0;d<D;d++)shown[v*D+d]=W[d*V+v]*scale[d];
  }
  function upload(p){paint=p;gl.bindBuffer(gl.ARRAY_BUFFER,paintBuffer);gl.bufferData(gl.ARRAY_BUFFER,p||new Float32Array(V),gl.STATIC_DRAW)}
  canvas.addEventListener('webglcontextlost',function(e){e.preventDefault()});   // the browser may take it away and give it back
  canvas.addEventListener('webglcontextrestored',function(){if(W){build();upload(paint)}});
  var mix=null;
  function pose(t){                                       // every point at time t, from the first D columns
    var f=Math.min(T-1.001,Math.max(0,t)),i=Math.floor(f),u=f-i,d,v,a;mix=mix||new Float32Array(3*D);
    for(d=0;d<D;d++)for(a=0;a<3;a++){var q=3*(d*T+i)+a;mix[3*d+a]=curves[q]*(1-u)+curves[q+3]*u}
    for(v=0;v<V;v++){
      var x0=0,y0=0,z0=0,o=v*D;
      for(d=0;d<D;d++){var w=shown[o+d];x0+=w*mix[3*d];y0+=w*mix[3*d+1];z0+=w*mix[3*d+2]}
      P[3*v]=x0;P[3*v+1]=y0;P[3*v+2]=z0;
    }
    N.fill(0);
    for(var k=0;k<faces.length;k+=3){
      var A=3*faces[k],B=3*faces[k+1],C=3*faces[k+2];
      var ax=P[B]-P[A],ay=P[B+1]-P[A+1],az=P[B+2]-P[A+2],bx=P[C]-P[A],by=P[C+1]-P[A+1],bz=P[C+2]-P[A+2];
      var nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
      N[A]+=nx;N[A+1]+=ny;N[A+2]+=nz;N[B]+=nx;N[B+1]+=ny;N[B+2]+=nz;N[C]+=nx;N[C+1]+=ny;N[C+2]+=nz;
    }
  }
  function turn(){var a=Math.cos(cam.yaw),b=Math.sin(cam.yaw),c=Math.cos(cam.pitch),d=Math.sin(cam.pitch);
    return [a,0,-b, -b*d,c,-a*d, b*c,d,a*c]}              // rows of the view's rotation
  function look(R,v){var X=P[3*v]-cam.x,Y=P[3*v+1]-cam.y,Z=P[3*v+2]-cam.z;
    return [R[0]*X+R[1]*Y+R[2]*Z,R[3]*X+R[4]*Y+R[5]*Z,R[6]*X+R[7]*Y+R[8]*Z]}
  var FAR=1.62,HOME={yaw:.5,pitch:.35};
  function far(){close=false;aim.zoom=FAR;aim.yaw=near2(HOME.yaw,cam.yaw);aim.pitch=HOME.pitch;label()}
  function near2(a,b){return a+2*Math.PI*Math.round((b-a)/(2*Math.PI))}
  function closer(){                                      // fly to the point and look at it from straight above
    close=true;
    var n=[N[3*who],N[3*who+1],N[3*who+2]],l=Math.hypot(n[0],n[1],n[2])||1;      // the normals point out of the shirt: look from outside
    n=n.map(function(a){return a/l});
    aim.yaw=near2(Math.atan2(n[0],n[2]),cam.yaw);aim.pitch=Math.max(-1.5,Math.min(1.5,Math.atan2(n[1],Math.hypot(n[0],n[2]))));
    var r=0;for(var j=0;j<NEAR;j++){var q=near[NEAR*who+j];r=Math.max(r,Math.hypot(P[3*q]-P[3*who],P[3*q+1]-P[3*who+1],P[3*q+2]-P[3*who+2]))}
    aim.zoom=.5/r;label();
  }

  var stage=one('.stage'),over2=one('.stage svg'),tint=null,tinted=0;
  function colours(now){                                  // the page's own colours, asked again now and then for the theme switch
    if(tint&&now-tinted<300)return;
    tinted=now;var c=getComputedStyle(box);
    tint={};['cloth','win','lose','seam'].forEach(function(n){
      var h=c.getPropertyValue('--g-'+n).trim();tint[n]=[1,3,5].map(function(i){return parseInt(h.substr(i,2),16)/255});
    });
  }
  function frame(now,dt){
    if(moving){time+=dt;}
    var lap=T/22,u=time/lap%2;pose((u<1?u:2-u)*(T-1));
    var ease=calm.matches?1:1-Math.exp(-dt*4.5),f=close?1:0;
    cam.yaw+=(aim.yaw-cam.yaw)*ease;cam.pitch+=(aim.pitch-cam.pitch)*ease;
    cam.zoom*=Math.pow(aim.zoom/cam.zoom,ease);
    grip+=(f-grip)*ease;cam.x=P[3*who]*grip;cam.y=P[3*who+1]*grip;cam.z=P[3*who+2]*grip;
    var w=stage.clientWidth,h=stage.clientHeight,r=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)}
    gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    var R=turn(),m=Math.min(w,h),sx=cam.zoom*m/w,sy=cam.zoom*m/h;
    gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,P);gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(gl.getAttribLocation(prog,'p'),3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,nor);gl.bufferSubData(gl.ARRAY_BUFFER,0,N);
    var a=gl.getAttribLocation(prog,'n');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,paintBuffer);a=gl.getAttribLocation(prog,'w');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,1,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(gl.getAttribLocation(prog,'p'));
    gl.uniformMatrix3fv(at.R,false,[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]]);
    gl.uniform3f(at.c,cam.x,cam.y,cam.z);gl.uniform2f(at.s,sx,sy);
    colours(now);['cloth','win','lose','seam'].forEach(function(n){gl.uniform3fv(at[n],tint[n])});
    gl.uniform1f(at.line,0);gl.uniform1f(at.lift,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,at.tri);gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
    gl.uniform1f(at.line,.12+.7*grip);gl.uniform1f(at.lift,.0015);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,at.seg);gl.drawElements(gl.LINES,lines,gl.UNSIGNED_SHORT,0);
    marks(R,w,h,sx,sy);
  }
  var grip=0;
  function marks(R,w,h,sx,sy){                            // the point, its neighbours, and how far each is trusted
    var g=document.createDocumentFragment(),t=trusts[trusts.length-1],j;
    function at2(v){var p=look(R,v);return [(1+p[0]*sx)*w/2,(1-p[1]*sy)*h/2]}
    var c=at2(who);
    if(grip>.35){
      var q=[];for(j=0;j<NEAR;j++)q.push(at2(near[NEAR*who+j]));
      for(j=NEAR-1;j>=0;j--)g.appendChild(el('line',{class:'l l'+NAMES[j]+(t[j]<0?' neg':''),x1:c[0],y1:c[1],x2:q[j][0],y2:q[j][1],style:'stroke-width:'+(1.5+9*Math.min(1,Math.abs(t[j]))).toFixed(1)}));
      for(j=NEAR-1;j>=0;j--){
        g.appendChild(el('circle',{class:'p f'+NAMES[j],cx:q[j][0],cy:q[j][1],r:7}));
        var ux=q[j][0]-c[0],uy=q[j][1]-c[1],l=Math.hypot(ux,uy)||1;
        g.appendChild(el('text',{class:'n m',x:q[j][0]+17*ux/l,y:q[j][1]+17*uy/l+5},NAMES[j]));
      }
    }
    if(!paint||grip>.35)g.appendChild(el('circle',{class:'p f0',cx:c[0],cy:c[1],r:8}));
    over2.replaceChildren(g);
  }
  var hold=null;
  stage.addEventListener('pointerdown',function(e){if(e.button||!e.isPrimary)return;hold={x:e.clientX,y:e.clientY,yaw:aim.yaw,pitch:aim.pitch,far:false};stage.setPointerCapture(e.pointerId)});
  stage.addEventListener('pointermove',function(e){
    if(!hold||!e.isPrimary)return;
    var dx=e.clientX-hold.x,dy=e.clientY-hold.y;if(Math.hypot(dx,dy)>6)hold.far=true;
    if(hold.far){cam.yaw=aim.yaw=hold.yaw-dx*.009;cam.pitch=aim.pitch=Math.max(-1.5,Math.min(1.5,hold.pitch+dy*.009))}
  });
  stage.addEventListener('pointerup',function(e){if(hold&&!hold.far&&e.isPrimary)pick(e);hold=null});
  stage.addEventListener('pointercancel',function(){hold=null});
  function pick(e){                                       // the front-most point within reach of the finger
    var r=stage.getBoundingClientRect(),w=r.width,h=r.height,m=Math.min(w,h),px=e.clientX-r.left,py=e.clientY-r.top,R=turn(),best=-1,z=-1e9;
    var reach=Math.max(9,.6*cam.zoom*m/2*.011),k=2/(cam.zoom*m),x0=(px-w/2)*k,y0=(h/2-py)*k,Q=[],v,f;
    for(v=0;v<V;v++)Q.push(look(R,v));
    for(f=0;f<faces.length;f+=3){                         // the triangle under the finger that lies in front: its nearest corner
      var c=[faces[f],faces[f+1],faces[f+2]],s=c.map(function(a,i){var p=Q[a],q=Q[c[(i+1)%3]];return (p[0]-x0)*(q[1]-y0)-(q[0]-x0)*(p[1]-y0)}),sum=s[0]+s[1]+s[2];
      if(!sum||s.some(function(a){return a*sum<0}))continue;
      var deep=(Q[c[2]][2]*s[0]+Q[c[0]][2]*s[1]+Q[c[1]][2]*s[2])/sum;if(deep<=z)continue;
      z=deep;best=c.filter(function(a){return !free(a)}).sort(function(a,b){return Math.hypot(Q[a][0]-x0,Q[a][1]-y0)-Math.hypot(Q[b][0]-x0,Q[b][1]-y0)})[0];
    }
    if(!(best>=0))for(v=0;v<V;v++){                       // beside the cloth: the front-most point within reach
      var d=Math.hypot(Q[v][0]-x0,Q[v][1]-y0)/k;
      if(!free(v)&&d<reach&&Q[v][2]>z){z=Q[v][2];best=v}
    }
    if(best===who&&phase!=='end')closer();else if(best>=0)choose(best);
  }

  var seen=false,then=0,asked=false;
  function tick(now){
    asked=false;if(!seen||document.hidden)return;
    var dt=Math.min(.1,(now-then)/1000||0);then=now;
    if(phase==='run'){
      // 179 numbers in about seven seconds; without motion, at once
      var due=calm.matches?K:ROUNDS+GIVEN+Math.floor((now-race)/39);
      var before=game.k;while(phase==='run'&&game.k<due)hop();
      if(game.k!==before)draw();
    }
    if(!gl.isContextLost())frame(now,dt);
    wake();
  }
  function wake(){if(!asked&&seen){asked=true;requestAnimationFrame(tick)}}
  document.addEventListener('visibilitychange',wake);

  function load(){
    fetch('cloth.bin').then(function(r){
      if(!r.ok)throw new Error(r.status);
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(function(b){
      read(b);build();pose(0);who=START;cam.zoom=aim.zoom=FAR;cam.yaw=aim.yaw=HOME.yaw;cam.pitch=aim.pitch=HOME.pitch;
      start(START);closer();box.classList.remove('wait');
      new IntersectionObserver(function(e){seen=e[e.length-1].isIntersecting;then=performance.now();wake()}).observe(box);
    }).catch(function(e){box.hidden=true;still.open=true;if(window.console)console.warn('The playable figure could not start:',e)});
  }
  box.hidden=false;still.open=false;
  addEventListener('beforeprint',function(){still.open=true});addEventListener('afterprint',function(){still.open=box.hidden});
  var soon=new IntersectionObserver(function(e){if(e.some(function(a){return a.isIntersecting})){soon.disconnect();load()}},{rootMargin:'900px'});
  soon.observe(box);
  box.game={state:function(){return {who:who,phase:phase,k:game&&game.k,score:score,trust:trusts&&trusts[trusts.length-1],last:last,tally:tally,near:near&&Array.from(near.subarray(NEAR*who,NEAR*who+NEAR))}}};
})();
