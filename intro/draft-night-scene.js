// Draft night: a cinematic camera move from behind the GM's chair to the
// war-room video wall. Real-time 3D (three.js) with physically based
// materials, soft shadows, screen light spill, depth of field, bloom and a
// film finish. Units are metres; +y is up and the video wall is toward -z.
//
// Source for assets/intro/draft-night-3d.js (built by build-intro.mjs).
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const DURATION=6.9;
const FONT='BarlowDraft, "Barlow Condensed", Impact, sans-serif';
const TABLE_Y=.76;
const SCREEN={x:0,y:1.99,z:-6.25,w:3.7,h:1.98};

const clamp01=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp01(x);return x*x*(3-2*x);};
const ease5=x=>{x=clamp01(x);return x*x*x*(x*(x*6-15)+10);};
const lerp=(a,b,t)=>a+(b-a)*t;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const UP=V(0,1,0);
const nextFrame=()=>new Promise(r=>requestAnimationFrame?requestAnimationFrame(()=>r()):setTimeout(r,0));

// ---------------------------------------------------------------- noise ---
function hash(x,y,s){
  let h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1442695041))|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x,y,px,py,s){
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const x0=((ix%px)+px)%px,x1=(x0+1)%px,y0=((iy%py)+py)%py,y1=(y0+1)%py;
  const a=hash(x0,y0,s),b=hash(x1,y0,s),c=hash(x0,y1,s),d=hash(x1,y1,s);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function fbm(x,y,px,py,oct,s){
  let sum=0,amp=.5,norm=0,f=1;
  for(let o=0;o<oct;o++){sum+=amp*noise(x*f,y*f,px*f,py*f,s+o*31);norm+=amp;amp*=.5;f*=2;}
  return sum/norm;
}

// Bakes albedo, tangent-space normal and roughness maps from a height field.
function bake(w,h,fn,strength=2){
  const H=new Float32Array(w*h),col=new Uint8ClampedArray(w*h*4),rgh=new Uint8ClampedArray(w*h*4),nrm=new Uint8ClampedArray(w*h*4);
  const o={h:0,r:1,g:1,b:1,m:.5};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    fn(x/w,y/h,o);
    const i=y*w+x,j=i*4;
    H[i]=o.h;col[j]=o.r*255;col[j+1]=o.g*255;col[j+2]=o.b*255;col[j+3]=255;
    rgh[j]=255;rgh[j+1]=o.m*255;rgh[j+2]=0;rgh[j+3]=255;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=(H[y*w+(x+1)%w]-H[y*w+(x-1+w)%w])*strength;
    const dy=(H[((y+1)%h)*w+x]-H[((y-1+h)%h)*w+x])*strength;
    const l=Math.hypot(dx,dy,1),j=(y*w+x)*4;
    nrm[j]=(-dx/l*.5+.5)*255;nrm[j+1]=(-dy/l*.5+.5)*255;nrm[j+2]=(1/l*.5+.5)*255;nrm[j+3]=255;
  }
  const make=(data,srgb)=>{
    const t=new THREE.DataTexture(new Uint8Array(data.buffer),w,h);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
    t.generateMipmaps=true;t.anisotropy=8;
    if(srgb)t.colorSpace=THREE.SRGBColorSpace;
    t.needsUpdate=true;return t;
  };
  return {map:make(col,true),normalMap:make(nrm,false),roughnessMap:make(rgh,false)};
}
const withRepeat=(set,x,y)=>{
  const out={};
  for(const [k,t] of Object.entries(set)){const c=t.clone();c.repeat.set(x,y);c.needsUpdate=true;out[k]=c;}
  return out;
};

// ------------------------------------------------------------- textures ---
async function bakeTextures(){
  const T={};
  // Book-matched walnut veneer; grain runs along v (the table's length).
  T.walnut=bake(512,1024,(u,v,o)=>{
    const warp=fbm(u*4,v*2,4,2,4,7);
    const ring=u*22+warp*3.2+fbm(u*2,v*1,2,1,3,19)*2;
    const band=Math.pow(Math.abs(Math.sin(ring*Math.PI)),.45);
    const pore=noise(u*260,v*26,260,26,3),fleck=fbm(u*40,v*6,40,6,3,41);
    const k=band*.6+fleck*.4,p=1-Math.max(0,pore-.8)*1.4;
    o.r=(.09+.26*k)*p;o.g=(.045+.12*k)*p;o.b=(.022+.055*k)*p;
    o.h=band*.5+fleck*.3+pore*.2;o.m=.5+fleck*.12+Math.max(0,pore-.8)*.6;
  },.5);
  await nextFrame();
  // Loop-pile carpet tiles, quarter-turned every 50 cm.
  T.carpet=bake(512,512,(u,v,o)=>{
    const qx=u<.5,qy=v<.5,turn=qx!==qy;
    const a=turn?v:u,b=turn?u:v;
    const rib=Math.sin(a*Math.PI*2*90)*.5+.5,tuft=noise(u*200,v*200,200,200,5);
    const tone=fbm(u*8,v*8,8,8,4,9);
    const seam=Math.min(Math.abs(u-.5),Math.abs(v-.5),u,v,1-u,1-v)<.004?.7:1;
    const k=(.82+.18*tone)*(.9+.1*rib)*(.92+.16*tuft)*seam;
    o.r=.16*k;o.g=.175*k;o.b=.205*k;o.h=rib*.35+tuft*.65;o.m=.97;
  },3);
  await nextFrame();
  // Twill suiting.
  T.twill=bake(256,256,(u,v,o)=>{
    const d=Math.sin((u+v)*Math.PI*2*48)*.5+.5,thread=noise(u*128,v*128,128,128,13);
    const k=.86+.1*d+.08*thread;
    o.r=o.g=o.b=k;o.h=d*.7+thread*.3;o.m=.85;
  },2.2);
  await nextFrame();
  // Pebbled leather.
  T.leather=bake(256,256,(u,v,o)=>{
    const n=fbm(u*18,v*18,18,18,3,23),cell=1-Math.pow(Math.abs(noise(u*36,v*36,36,36,29)-.5)*2,.6);
    const k=.9+.1*n;
    o.r=o.g=o.b=k;o.h=cell*.6+n*.4;o.m=.38+.25*(1-cell);
  },2.6);
  await nextFrame();
  // Brushed metal and matte plaster.
  T.brushed=bake(256,256,(u,v,o)=>{
    const n=noise(u*3,v*400,3,400,31);o.r=o.g=o.b=.92+.08*n;o.h=n;o.m=.22+.18*n;
  },.6);
  T.plaster=bake(256,256,(u,v,o)=>{
    const n=fbm(u*12,v*12,12,12,5,37);o.r=o.g=o.b=.9+.1*n;o.h=n;o.m=.88;
  },1.2);
  T.hair=bake(128,256,(u,v,o)=>{
    const n=noise(u*90,v*4,90,4,43);o.r=o.g=o.b=.8+.2*n;o.h=n;o.m=.45+.2*n;
  },1.5);
  return T;
}

function canvasTexture(w,h){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;
  return {canvas,c:canvas.getContext('2d'),tex};
}

// 2D helpers shared by every screen and printed surface.
function painter(c){
  const P={
    rect:(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);},
    ellipse:(x,y,rx,ry,col)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=col;c.fill();},
    grad:(x,y,u,v,...cols)=>{const g=c.createLinearGradient(x,y,u,v);cols.forEach((k,i)=>g.addColorStop(i/(cols.length-1),k));return g;},
    path:(d,col)=>{c.fillStyle=col;c.fill(new Path2D(d));},
    stroke:(d,col,w=1)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke(new Path2D(d));},
    panel:(x,y,w,h,r,col)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill();},
    text:(label,x,y,size,col='#ecf9ff',align='center',limit=1500,weight=700)=>{
      c.font=weight+' '+size+'px '+FONT;c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(label,x,y,limit);
    },
    glow:(x,y,r,col)=>{const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);},
    image:(img,cx,cy,maxW,maxH)=>{
      if(!img)return;
      const iw=img.naturalWidth||img.width||1,ih=img.naturalHeight||img.height||1,k=Math.min(maxW/iw,maxH/ih);
      c.drawImage(img,cx-iw*k/2,cy-ih*k/2,iw*k,ih*k);
    }
  };
  return P;
}

// ------------------------------------------------------------ geometry ---
const geo={
  box:(w,h,d,r=0)=>r?new RoundedBoxGeometry(w,h,d,3,r):new THREE.BoxGeometry(w,h,d),
  cyl:(rt,rb,h,s=24,open=false)=>new THREE.CylinderGeometry(rt,rb,h,s,1,open),
  sphere:(r,ws=24,hs=16)=>new THREE.SphereGeometry(r,ws,hs)
};
function mesh(g,m,{x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1,cast=true,receive=true}={}){
  const o=new THREE.Mesh(g,m);
  o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.scale.set(sx,sy,sz);
  o.castShadow=cast;o.receiveShadow=receive;return o;
}
// A unit cylinder standing on its base, stretched between two points per frame.
function limbGeometry(rTop,rBottom){
  return new THREE.CylinderGeometry(rTop,rBottom,1,18,1,false).translate(0,.5,0);
}
function placeBetween(o,a,b){
  const d=b.clone().sub(a),len=d.length();
  o.position.copy(a);o.scale.set(1,len,1);o.quaternion.setFromUnitVectors(UP,d.divideScalar(len||1));
}
function solveTwoBone(S,H,l1,l2,pole){
  const d=H.clone().sub(S);let dist=d.length();
  const max=l1+l2-1e-4,min=Math.abs(l1-l2)+1e-4;
  dist=Math.min(max,Math.max(min,dist));d.setLength(dist);
  const hand=S.clone().add(d);
  const a=(l1*l1-l2*l2+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const dir=d.clone().normalize(),p=pole.clone().sub(S);
  p.sub(dir.clone().multiplyScalar(p.dot(dir))).normalize();
  return {elbow:S.clone().add(dir.multiplyScalar(a)).add(p.multiplyScalar(h)),hand};
}

// --------------------------------------------------------------- scene ---
function buildScene(T){
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x02050a);
  scene.fog=new THREE.FogExp2(0x060b14,.014);
  const dyn={};   // animated objects
  const M={};     // shared materials

  M.walnut=new THREE.MeshPhysicalMaterial({...withRepeat(T.walnut,1,2.6),normalScale:new THREE.Vector2(.35,.35),color:0x66574d,clearcoat:.22,clearcoatRoughness:.3,roughness:.62,envMapIntensity:.25});
  M.walnutPlain=new THREE.MeshPhysicalMaterial({...withRepeat(T.walnut,1,1),roughness:.55,clearcoat:.4,clearcoatRoughness:.2});
  M.carpet=new THREE.MeshStandardMaterial({...withRepeat(T.carpet,10,11),normalScale:new THREE.Vector2(.8,.8)});
  M.plaster=new THREE.MeshStandardMaterial({...withRepeat(T.plaster,4,2),color:0x161b22});
  M.ceiling=new THREE.MeshStandardMaterial({...withRepeat(T.plaster,6,6),color:0x0d1015});
  M.blackMetal=new THREE.MeshStandardMaterial({...withRepeat(T.brushed,2,2),color:0x15181c,metalness:.85,roughness:.38});
  M.steel=new THREE.MeshStandardMaterial({...withRepeat(T.brushed,1,1),color:0x9aa3ab,metalness:1,roughness:.28});
  M.chrome=new THREE.MeshStandardMaterial({color:0xd8dde2,metalness:1,roughness:.12});
  M.leather=new THREE.MeshPhysicalMaterial({...withRepeat(T.leather,3,3),normalScale:new THREE.Vector2(.45,.45),color:0x17191c,roughness:.5,sheen:.3,sheenColor:new THREE.Color(0x30343a),clearcoat:.25,clearcoatRoughness:.4});
  M.lacquer=new THREE.MeshPhysicalMaterial({color:0x07090c,roughness:.3,clearcoat:1,clearcoatRoughness:.06});
  M.plastic=new THREE.MeshPhysicalMaterial({color:0x111316,roughness:.42,clearcoat:.5,clearcoatRoughness:.25});
  M.glass=new THREE.MeshPhysicalMaterial({color:0x0b1622,roughness:.03,metalness:0,transparent:true,opacity:.16,depthWrite:false,envMapIntensity:1.4});
  M.suitGM=new THREE.MeshPhysicalMaterial({...withRepeat(T.twill,10,6),color:0x1a2230,roughness:.82,sheen:.7,sheenRoughness:.55,sheenColor:new THREE.Color(0x4a5d78),normalScale:new THREE.Vector2(.4,.4)});
  M.suitScout=new THREE.MeshPhysicalMaterial({...withRepeat(T.twill,10,6),color:0x2a2f37,roughness:.85,sheen:.6,sheenRoughness:.6,sheenColor:new THREE.Color(0x5a6270),normalScale:new THREE.Vector2(.4,.4)});
  M.shirt=new THREE.MeshPhysicalMaterial({...withRepeat(T.twill,6,6),color:0xd9e1e7,roughness:.72,sheen:.4,sheenColor:new THREE.Color(0xffffff),normalScale:new THREE.Vector2(.15,.15)});
  M.skinA=new THREE.MeshPhysicalMaterial({color:0xa27866,roughness:.55,sheen:.25,sheenRoughness:.5,sheenColor:new THREE.Color(0xd88a78),clearcoat:.06});
  M.skinB=new THREE.MeshPhysicalMaterial({color:0x7c5644,roughness:.55,sheen:.25,sheenRoughness:.5,sheenColor:new THREE.Color(0xd8907a),clearcoat:.06});
  M.hairDark=new THREE.MeshPhysicalMaterial({...withRepeat(T.hair,10,2),normalScale:new THREE.Vector2(.5,.5),color:0x1a130e,roughness:.72,sheen:.45,sheenRoughness:.5,sheenColor:new THREE.Color(0x5a4638),vertexColors:true});
  M.hairGrey=new THREE.MeshPhysicalMaterial({...withRepeat(T.hair,10,2),normalScale:new THREE.Vector2(.5,.5),color:0x4a4744,roughness:.72,sheen:.45,sheenRoughness:.5,sheenColor:new THREE.Color(0x9a948e),vertexColors:true});
  M.paper=new THREE.MeshStandardMaterial({color:0xaab0b5,roughness:.85});
  M.rubber=new THREE.MeshStandardMaterial({color:0x0a0a0b,roughness:.75});
  M.ceramic=new THREE.MeshPhysicalMaterial({color:0xf1f2f2,roughness:.25,clearcoat:1,clearcoatRoughness:.05});
  M.coffee=new THREE.MeshPhysicalMaterial({color:0x1a0c05,roughness:.08,clearcoat:1});
  const led=(hex,k)=>new THREE.MeshBasicMaterial({color:new THREE.Color(hex).multiplyScalar(k)});

  // ---- room shell ----
  const floor=mesh(new THREE.PlaneGeometry(10,11.4),M.carpet,{z:-1.5,rx:-Math.PI/2,cast:false});
  scene.add(floor);
  scene.add(mesh(new THREE.PlaneGeometry(10,11.4),M.ceiling,{y:3.6,z:-1.5,rx:Math.PI/2,cast:false}));
  scene.add(mesh(new THREE.PlaneGeometry(11.4,3.6),M.plaster,{x:-5,y:1.8,z:-1.5,ry:Math.PI/2,cast:false}));
  scene.add(mesh(new THREE.PlaneGeometry(11.4,3.6),M.plaster,{x:5,y:1.8,z:-1.5,ry:-Math.PI/2,cast:false}));
  scene.add(mesh(new THREE.PlaneGeometry(10,3.6),M.plaster,{y:1.8,z:4.2,ry:Math.PI,cast:false}));
  // Walnut slat walls near the windows.
  {
    const slat=new THREE.InstancedMesh(geo.box(.045,3.3,.05),M.walnutPlain,2*44);
    const m4=new THREE.Matrix4();let n=0;
    for(const side of [-1,1])for(let i=0;i<44;i++){
      m4.makeTranslation(side*4.96,1.75,-7+i*.085);slat.setMatrixAt(n++,m4);
    }
    slat.receiveShadow=true;scene.add(slat);
    for(const side of [-1,1])scene.add(mesh(geo.box(.02,.02,3.74),led(0xffc58a,2.2),{x:side*4.93,y:3.42,z:-5.13,cast:false}));
  }
  // Floor-to-ceiling glass with black mullions and a cove light along the head.
  scene.add(mesh(new THREE.PlaneGeometry(10,3.6),M.glass,{y:1.8,z:-7.2,cast:false,receive:false}));
  for(let x=-5;x<=5.01;x+=1.25)scene.add(mesh(geo.box(.06,3.6,.14),M.blackMetal,{x,y:1.8,z:-7.15,cast:false}));
  for(const y of [.12,3.32])scene.add(mesh(geo.box(10,.08,.16),M.blackMetal,{y,z:-7.13,cast:false}));
  scene.add(mesh(geo.box(10,.3,.5),M.ceiling,{y:3.45,z:-6.95,cast:false}));
  scene.add(mesh(geo.box(9.6,.018,.03),led(0x9edfff,5),{y:3.305,z:-6.72,cast:false}));
  // Ceiling: recessed cans and linear slots.
  for(const x of [-3.4,3.4])scene.add(mesh(geo.box(.05,.01,8.5),led(0xdbe9ff,1.6),{x,y:3.595,z:-2,cast:false}));
  for(const [x,z] of [[-2.2,-4.6],[2.2,-4.6],[-2.2,-1.8],[2.2,-1.8],[-2.2,1],[2.2,1],[-.36,1.42]]){
    scene.add(mesh(geo.cyl(.07,.07,.01,24),led(0xffe2bd,6),{x,y:3.595,z,cast:false}));
  }

  // ---- city beyond the glass ----
  scene.add(buildSkyline(dyn));

  // ---- video wall, credenza and truss ----
  scene.add(mesh(geo.box(8,.62,.55,.02),M.walnutPlain,{y:.31,z:-6.4}));
  scene.add(mesh(geo.box(8,.03,.56),M.lacquer,{y:.635,z:-6.4}));
  scene.add(mesh(geo.box(7.8,.012,.02),led(0x5fd2ff,3),{y:.02,z:-6.12,cast:false}));
  for(const x of [-1.45,1.45])scene.add(mesh(geo.box(.1,2.62,.1),M.blackMetal,{x,y:1.95,z:-6.42}));
  scene.add(mesh(geo.box(8.2,.16,.22,.01),M.blackMetal,{y:3.22,z:-6.3}));
  scene.add(mesh(geo.box(8.2,.03,.05),M.steel,{y:3.135,z:-6.18}));
  for(const x of [-3.9,-1.45,1.45,3.9])scene.add(mesh(geo.cyl(.008,.008,.3,6),M.steel,{x,y:3.45,z:-6.3,cast:false}));
  for(const side of [-1,1]){
    scene.add(mesh(geo.box(2.1,.02,.025),led(0xa3edff,5),{x:side*2.4,y:3.13,z:-6.17,cast:false}));
  }
  // Main screen.
  dyn.main=canvasTexture(1800,962);
  dyn.mainMat=screenMaterial(dyn.main.tex,1.0);
  scene.add(mesh(geo.box(SCREEN.w+.06,SCREEN.h+.06,.09,.012),M.lacquer,{y:SCREEN.y,z:SCREEN.z-.05}));
  scene.add(mesh(new THREE.PlaneGeometry(SCREEN.w,SCREEN.h),dyn.mainMat,{y:SCREEN.y,z:SCREEN.z,cast:false}));
  // Ticker under the main screen.
  dyn.ticker=canvasTexture(1756,144);
  scene.add(mesh(geo.box(3.76,.36,.07,.01),M.lacquer,{y:.84,z:-6.3}));
  scene.add(mesh(new THREE.PlaneGeometry(3.7,.3),screenMaterial(dyn.ticker.tex,.95),{y:.84,z:-6.262,cast:false}));
  // Side boards, angled toward the table and hung from the truss.
  dyn.boards=[];
  for(const side of [-1,1]){
    const board=canvasTexture(1056,970);dyn.boards.push(board);
    const g=new THREE.Group();g.position.set(side*2.95,2.02,-6.0);g.rotation.y=-side*.32;
    g.add(mesh(geo.box(1.51,1.39,.07,.01),M.lacquer,{z:-.04}));
    g.add(mesh(new THREE.PlaneGeometry(1.45,1.333),screenMaterial(board.tex,.9),{cast:false}));
    for(const x of [-.6,.6])g.add(mesh(geo.cyl(.004,.004,.5,4),M.steel,{x,y:.92,z:-.04,cast:false}));
    scene.add(g);
  }
  // Sign on the truss with a pulsing "live" lamp.
  {
    const sign=canvasTexture(900,150),P=painter(sign.c);
    P.rect(0,0,900,150,'#05101b');P.text('D R A F T    /    2 0 2 7',470,78,64,'#c7f4ff');
    sign.tex.needsUpdate=true;
    scene.add(mesh(geo.box(1.3,.24,.06,.01),M.lacquer,{y:3.22,z:-6.15}));
    scene.add(mesh(new THREE.PlaneGeometry(1.2,.2),new THREE.MeshBasicMaterial({map:sign.tex,color:new THREE.Color(1.6,1.6,1.6)}),{y:3.22,z:-6.118,cast:false}));
    dyn.liveLamp=mesh(geo.sphere(.022,16,12),led(0xff5a4c,6),{x:-.5,y:3.22,z:-6.11,cast:false});
    scene.add(dyn.liveLamp);
  }
  // Hanging pennants.
  dyn.pennants=[];
  for(const side of [-1,1]){
    const tex=canvasTexture(512,700);dyn.pennants.push(tex);
    const g=new THREE.PlaneGeometry(.95,1.3,10,14);
    const mat=new THREE.MeshPhysicalMaterial({map:tex.tex,normalMap:T.twill.normalMap,normalScale:new THREE.Vector2(.5,.5),roughness:.9,sheen:.6,sheenColor:new THREE.Color(0x88aacc),side:THREE.DoubleSide,alphaTest:.5});
    const p=mesh(g,mat,{x:side*3.95,y:2.72,z:-5.35,ry:-side*.18});
    p.userData.base=g.attributes.position.array.slice();p.userData.side=side;
    dyn.pennants.push(p);scene.add(p);
    scene.add(mesh(geo.cyl(.012,.012,1.05,8),M.steel,{x:side*3.95,y:3.38,z:-5.35,rz:Math.PI/2,ry:-side*.18,cast:false}));
    for(const dx of [-.45,.45])scene.add(mesh(geo.cyl(.003,.003,.22,4),M.steel,{x:side*3.95+dx*Math.cos(side*.18),y:3.49,z:-5.35+dx*Math.sin(side*.18),cast:false}));
  }

  // ---- conference table ----
  const table=new THREE.Group();
  table.add(mesh(geo.box(2.0,.055,5.4,.022),M.walnut,{y:TABLE_Y-.0275,z:-1.65}));
  table.add(mesh(geo.box(.4,.004,4.7),new THREE.MeshPhysicalMaterial({color:0x0a1826,roughness:.6,sheen:.4,sheenColor:new THREE.Color(0x1d3b55),envMapIntensity:.25}),{y:TABLE_Y+.001,z:-1.9}));
  for(const x of [-.205,.205])table.add(mesh(geo.box(.006,.003,4.7),led(0x5fd2ff,2.4),{x,y:TABLE_Y+.0015,z:-1.9,cast:false}));
  for(const z of [-.25,-3.05])table.add(mesh(geo.box(.9,.7,.55,.03),M.lacquer,{y:.36,z}));
  scene.add(table);

  // ---- chairs ----
  const chairs=[
    [-.36,1.62,0,.42],[1.24,-1.5,Math.PI/2,0],[-1.3,-.15,-Math.PI/2-.12,0],[-1.32,-1.35,-Math.PI/2+.08,0],
    [-1.3,-2.5,-Math.PI/2,0],[-1.33,-3.6,-Math.PI/2-.1,0],[1.32,-.2,Math.PI/2+.15,0],[1.3,-2.65,Math.PI/2-.05,0],[1.33,-3.7,Math.PI/2,0]
  ];
  for(const [x,z,ry,back] of chairs)scene.add(chair(M,{x,z,ry,back:back||.6}));

  // ---- props on the table ----
  dyn.console=phoneConsole(M,scene,dyn);
  dyn.monitor=canvasTexture(772,376);
  {
    const g=new THREE.Group();g.position.set(.62,TABLE_Y,-.35);g.rotation.y=-.38;
    g.add(mesh(geo.cyl(.11,.12,.012,32),M.blackMetal,{y:.006}));
    g.add(mesh(geo.box(.04,.22,.025,.008),M.blackMetal,{y:.12,z:.03}));
    g.add(mesh(geo.box(.64,.37,.025,.008),M.lacquer,{y:.36,z:.02}));
    g.add(mesh(new THREE.PlaneGeometry(.61,.297),screenMaterial(dyn.monitor.tex,1.0),{y:.36,z:.0331,cast:false}));
    scene.add(g);
  }
  // Folders with printed reports (textures filled per draft room at play).
  dyn.reports=[];
  [[-.6,.62,.18,0x1f5f82],[-.33,.3,-.1,0x2a4f6e],[-.05,.12,.12,0xb5733a]].forEach(([x,z,ry,cover],i)=>{
    const g=new THREE.Group();g.position.set(x,TABLE_Y,z);g.rotation.y=ry;
    g.add(mesh(geo.box(.235,.006,.31,.002),new THREE.MeshStandardMaterial({color:cover,roughness:.7}),{y:.003+i*.0005}));
    const sheet=canvasTexture(512,680);dyn.reports.push(sheet);
    g.add(mesh(geo.box(.215,.004,.28),[M.paper,M.paper,new THREE.MeshStandardMaterial({map:sheet.tex,color:0xc4c8cc,roughness:.85}),M.paper,M.paper,M.paper],{y:.0085+i*.0005,x:.004,z:-.004,ry:.02}));
    scene.add(g);
  });
  // Pen, mug with steam, commemorative puck.
  scene.add(mesh(geo.cyl(.0045,.0045,.14,12),M.lacquer,{x:-.2,y:TABLE_Y+.005,z:.62,rz:Math.PI/2,ry:.6}));
  scene.add(mesh(geo.cyl(.005,.005,.02,12),M.chrome,{x:-.255,y:TABLE_Y+.005,z:.66,rz:Math.PI/2,ry:.6}));
  dyn.mugLogo=canvasTexture(512,160);
  {
    const g=new THREE.Group();g.position.set(.42,TABLE_Y,.6);g.rotation.y=-.9;
    const profile=[[0,0],[.036,0],[.04,.004],[.041,.09],[.044,.095],[.04,.096],[.037,.092],[.036,.01],[0,.01]].map(([x,y])=>new THREE.Vector2(x,y));
    g.add(mesh(new THREE.LatheGeometry(profile,40),M.ceramic));
    g.add(mesh(geo.cyl(.0412,.0412,.05,40,true),new THREE.MeshPhysicalMaterial({map:dyn.mugLogo.tex,transparent:true,roughness:.25,clearcoat:1,clearcoatRoughness:.05}),{y:.05,ry:Math.PI}));
    g.add(mesh(geo.cyl(.036,.036,.002,32),M.coffee,{y:.078}));
    g.add(mesh(new THREE.TorusGeometry(.022,.0065,12,24,Math.PI*1.3),M.ceramic,{x:.045,y:.05,rz:-Math.PI*.65}));
    dyn.steam=steam();dyn.steam.position.set(0,.09,0);g.add(dyn.steam);
    scene.add(g);
  }
  dyn.puckTop=canvasTexture(256,256);
  scene.add(mesh(geo.cyl(.038,.038,.025,40),[M.rubber,new THREE.MeshStandardMaterial({map:dyn.puckTop.tex,roughness:.7}),M.rubber],{x:.24,y:TABLE_Y+.0125,z:.36,ry:.4}));
  // Tablets, notepads and water at the empty seats.
  for(const [x,z,ry] of [[-.72,-.15,.1],[-.7,-2.5,-.2],[.72,-2.65,.15],[-.74,-3.6,0],[.74,-.2,-.1]]){
    scene.add(mesh(geo.box(.17,.006,.24,.003),M.lacquer,{x,y:TABLE_Y+.003,z,ry}));
    scene.add(mesh(new THREE.PlaneGeometry(.155,.22),led(0x0d2a44,.6),{x,y:TABLE_Y+.0065,z,rx:-Math.PI/2,rz:ry,cast:false}));
    const bx=x+(x<0?.2:-.2);
    scene.add(mesh(geo.cyl(.032,.032,.2,24),new THREE.MeshPhysicalMaterial({color:0x8fb4c8,transparent:true,opacity:.32,roughness:.05,clearcoat:1}),{x:bx,y:TABLE_Y+.1,z:z+.15,cast:false}));
    scene.add(mesh(geo.cyl(.018,.018,.025,16),M.blackMetal,{x:bx,y:TABLE_Y+.2125,z:z+.15}));
  }

  // ---- the people ----
  dyn.gm=person(M,{suit:M.suitGM,skin:M.skinA,hair:M.hairDark});
  dyn.gm.group.position.set(-.36,.55,1.42);scene.add(dyn.gm.group);
  dyn.gmArms=arms(M.suitGM,M.skinA,M.shirt);scene.add(dyn.gmArms.group);
  dyn.scout=person(M,{suit:M.suitScout,skin:M.skinB,hair:M.hairGrey,glasses:true,face:true});
  dyn.scout.group.position.set(1.1,.55,-1.5);dyn.scout.group.rotation.y=Math.PI/2;scene.add(dyn.scout.group);
  dyn.scoutArms=arms(M.suitScout,M.skinB,M.shirt);scene.add(dyn.scoutArms.group);
  // Laptop in front of the scout lights his face from below.
  {
    const g=new THREE.Group();g.position.set(.66,TABLE_Y,-1.52);g.rotation.y=Math.PI/2;
    g.add(mesh(geo.box(.32,.012,.22,.004),M.steel,{y:.006}));
    const lid=new THREE.Group();lid.position.set(0,.012,-.11);lid.rotation.x=-.32;
    lid.add(mesh(geo.box(.32,.21,.006,.003),M.steel,{y:.105}));
    lid.add(mesh(new THREE.PlaneGeometry(.3,.19),led(0x9fd8ff,1.4),{y:.105,z:.0035,cast:false}));
    g.add(lid);scene.add(g);
    const fill=new THREE.PointLight(0x9fd0ff,.35,1.4,2);fill.position.set(.85,TABLE_Y+.2,-1.5);scene.add(fill);
  }

  // ---- pendant lights and atmosphere ----
  dyn.beams=[];
  for(const z of [.05,-1.65,-3.35]){
    scene.add(mesh(geo.cyl(.17,.19,.16,40,true),new THREE.MeshStandardMaterial({color:0x101215,metalness:.8,roughness:.35,side:THREE.DoubleSide}),{y:2.92,z,cast:false}));
    scene.add(mesh(geo.cyl(.165,.165,.004,40),led(0xffe0b8,1.7),{y:2.845,z,cast:false}));
    scene.add(mesh(geo.cyl(.004,.004,.6,4),M.steel,{y:3.3,z,cast:false}));
    const beam=lightCone(.17,1.2,2.84-TABLE_Y,new THREE.Color(0xffd8a8),.026);
    beam.position.set(0,(2.84+TABLE_Y)/2,z);scene.add(beam);dyn.beams.push(beam);
  }
  dyn.dust=dust();scene.add(dyn.dust);

  // ---- lights ----
  scene.add(new THREE.HemisphereLight(0x1c3050,0x0a0806,.5));
  const spot=(color,intensity,pos,target,angle,pen,shadow)=>{
    const l=new THREE.SpotLight(color,intensity,0,angle,pen,2);
    l.position.copy(pos);l.target.position.copy(target);scene.add(l,l.target);
    if(shadow){
      l.castShadow=true;l.shadow.mapSize.set(shadow,shadow);l.shadow.radius=5;l.shadow.blurSamples=16;
      l.shadow.bias=-.0003;l.shadow.normalBias=.02;l.shadow.camera.near=.3;l.shadow.camera.far=6;
    }
    return l;
  };
  dyn.keyLights=[
    spot(0xffd2a6,8,V(0,2.84,.05),V(0,TABLE_Y,.1),.62,.8,1024),
    spot(0xffd2a6,13,V(0,2.84,-1.65),V(0,TABLE_Y,-1.6),.62,.8,1024),
    spot(0xffd2a6,15,V(0,2.84,-3.35),V(0,TABLE_Y,-3.3),.62,.8,0)
  ];
  // Top light over the GM's chair, and a cool kicker that rims his shoulders.
  spot(0xffdcb8,28,V(-.36,3.55,1.42),V(-.36,.6,1.2),.42,.8,1024);
  spot(0x7fa8ff,70,V(-2.6,3.1,-2.4),V(-.3,1.2,1.4),.3,.9,0);
  spot(0x9ec4ff,40,V(2.4,3.2,-3.6),V(1.1,1.2,-1.5),.35,.9,0);
  spot(0xa9c8ff,30,V(1.8,2.9,-2.2),V(-.36,1.35,1.4),.22,.9,0);
  // Screen spill.
  RectAreaLightUniformsLib.init();
  dyn.screenLight=new THREE.RectAreaLight(0x3a8fe0,5,SCREEN.w,SCREEN.h);
  dyn.screenLight.position.set(0,SCREEN.y,SCREEN.z+.02);dyn.screenLight.lookAt(0,SCREEN.y,5);
  scene.add(dyn.screenLight);
  for(const side of [-1,1]){
    const l=new THREE.RectAreaLight(0x3f86c8,2.2,1.45,1.33);
    l.position.set(side*2.95,2.02,-5.98);l.rotation.y=-side*.32;l.lookAt(side*2.95-side*Math.sin(.32)*-5,2.02,-5.98+5*Math.cos(.32));
    scene.add(l);
  }
  dyn.ring=new THREE.PointLight(0xffb45a,0,.9,2);dyn.ring.position.set(.02,TABLE_Y+.12,.78);scene.add(dyn.ring);

  return {scene,dyn,M};
}

function screenMaterial(tex,intensity){
  return new THREE.MeshPhysicalMaterial({color:0x000000,roughness:.25,clearcoat:1,clearcoatRoughness:.06,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:intensity});
}

function buildSkyline(dyn){
  const g=new THREE.Group();
  const sky=canvasTexture(16,512),P=painter(sky.c);
  P.rect(0,0,16,512,P.grad(0,0,0,512,'#02050d','#08122a','#1a2a52','#5b4a6a','#c97a58','#2a2030'));
  sky.tex.needsUpdate=true;
  g.add(mesh(new THREE.PlaneGeometry(900,300),new THREE.MeshBasicMaterial({map:sky.tex,fog:false,depthWrite:false}),{y:-30,z:-220,cast:false,receive:false}));
  // Two depths of towers; lit windows push past the bloom threshold.
  const layers=[[-160,330,60,1.6,7,'#0b1424'],[-70,150,34,2.2,11,'#060d18']];
  dyn.beacons=[];
  for(const [z,width,height,gain,seed,tint] of layers){
    const W=2048,H=512,t=canvasTexture(W,H),c=t.c;
    c.clearRect(0,0,W,H);
    let x=0,i=0;
    while(x<W){
      const bw=40+hash(i,1,seed)*110,bh=H*(.25+.7*Math.pow(hash(i,2,seed),1.6));
      c.fillStyle=tint;c.fillRect(x,H-bh,bw,bh);
      c.fillStyle='rgba(120,160,210,.08)';c.fillRect(x+bw*.75,H-bh,bw*.25,bh);
      const warm=hash(i,3,seed)>.5;
      for(let wy=H-bh+8;wy<H;wy+=10)for(let wx=x+5;wx<x+bw-6;wx+=8){
        const r=hash(Math.floor(wx),Math.floor(wy),seed+i);
        if(r>.66){c.fillStyle=warm?(r>.9?'#ffe2b0':'#e9b276'):(r>.9?'#d9f0ff':'#8cb9d8');c.globalAlpha=.3+.6*hash(wx|0,wy|0,99);c.beginPath();c.arc(wx+2,wy+2,2.2,0,6.283);c.fill();}
      }
      c.globalAlpha=1;
      if(bh>H*.72&&hash(i,4,seed)>.4)dyn.beacons.push({u:(x+bw/2)/W,v:1-bh/H,z,width,height,seed:i});
      x+=bw+hash(i,5,seed)*14;i++;
    }
    t.tex.needsUpdate=true;
    const m=new THREE.MeshBasicMaterial({map:t.tex,transparent:true,fog:false,color:new THREE.Color(gain,gain,gain),depthWrite:false});
    g.add(mesh(new THREE.PlaneGeometry(width,height),m,{y:height/2-height*.72,z,cast:false,receive:false}));
  }
  // Aircraft warning lamps on the tallest towers.
  const lampMat=new THREE.MeshBasicMaterial({color:new THREE.Color(0xff3a2a).multiplyScalar(8),fog:false});
  dyn.lamps=dyn.beacons.slice(0,10).map(b=>{
    const s=b.width/2048*14;
    const l=mesh(geo.sphere(s*.5,8,6),lampMat.clone(),{x:(b.u-.5)*b.width,y:b.height/2-b.height*.72+(.5-b.v)*b.height+s,z:b.z+1,cast:false,receive:false});
    l.userData.seed=b.seed;g.add(l);return l;
  });
  return g;
}

function chair(M,{x,z,ry,back}){
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;
  g.add(mesh(geo.box(.52,.09,.5,.035),M.leather,{y:.48}));
  const bh=back;
  g.add(mesh(geo.box(.5,bh,.08,.035),M.leather,{y:.55+bh/2,z:.25,rx:.1}));
  g.add(mesh(geo.box(.08,.3,.03,.01),M.blackMetal,{y:.5,z:.29,rx:.1}));
  for(const s of [-1,1]){
    g.add(mesh(geo.box(.03,.22,.04,.01),M.blackMetal,{x:s*.28,y:.6,z:.02}));
    g.add(mesh(geo.box(.06,.025,.26,.012),M.plastic,{x:s*.28,y:.72,z:.0}));
  }
  g.add(mesh(geo.cyl(.024,.024,.3,16),M.chrome,{y:.27}));
  g.add(mesh(geo.cyl(.035,.035,.12,16),M.plastic,{y:.38}));
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5,cx=Math.sin(a)*.16,cz=Math.cos(a)*.16;
    g.add(mesh(geo.box(.04,.03,.32,.01),M.chrome,{x:cx,y:.08,z:cz,ry:a}));
    g.add(mesh(geo.sphere(.025,12,8),M.plastic,{x:Math.sin(a)*.31,y:.028,z:Math.cos(a)*.31}));
  }
  return g;
}

function phoneConsole(M,scene,dyn){
  const g=new THREE.Group();g.position.set(.02,TABLE_Y,.8);
  g.add(mesh(geo.box(.27,.05,.21,.012),M.plastic,{y:.025}));
  const deck=new THREE.Group();deck.position.set(.04,.052,.0);deck.rotation.x=.16;g.add(deck);
  const keyMat=new THREE.MeshPhysicalMaterial({color:0x2a2e33,roughness:.45,clearcoat:.4});
  for(let r=0;r<4;r++)for(let k=0;k<3;k++)deck.add(mesh(geo.box(.026,.008,.02,.003),keyMat,{x:.0+k*.034,y:.004,z:-.05+r*.03,cast:false}));
  dyn.lineLeds=[];
  for(let r=0;r<4;r++){
    const led=mesh(geo.box(.006,.004,.006),new THREE.MeshBasicMaterial({color:new THREE.Color(0x203040)}),{x:-.045,y:.006,z:-.05+r*.03,cast:false});
    deck.add(led);dyn.lineLeds.push(led);
  }
  dyn.consoleDisplay=new THREE.MeshBasicMaterial({color:new THREE.Color(0x0c1a26)});
  deck.add(mesh(geo.box(.1,.003,.03),dyn.consoleDisplay,{x:.034,y:.005,z:-.088,cast:false}));
  // Cradle and handset.
  g.add(mesh(geo.box(.07,.02,.2,.008),M.plastic,{x:-.095,y:.055}));
  scene.add(g);
  const hs=new THREE.Group();
  hs.add(mesh(geo.box(.15,.024,.042,.011),M.plastic));
  hs.add(mesh(geo.box(.055,.032,.052,.014),M.plastic,{x:.085,y:-.01}));
  hs.add(mesh(geo.box(.055,.032,.052,.014),M.plastic,{x:-.085,y:-.01}));
  hs.add(mesh(geo.cyl(.018,.018,.004,20),M.lacquer,{x:.088,y:-.026,cast:false}));
  scene.add(hs);dyn.handset=hs;
  dyn.cradle={pos:V(-.075,TABLE_Y+.087,.8),quat:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0,0,-1),V(0,1,0),V(1,0,0)))};
  dyn.cordAnchor=V(-.1,TABLE_Y+.03,.9);
  dyn.cord=mesh(new THREE.BufferGeometry(),M.plastic,{cast:true});scene.add(dyn.cord);
  return g;
}

function person(M,{suit,skin,hair,glasses,face}){
  const group=new THREE.Group();
  // Seated legs.
  for(const s of [-1,1]){
    group.add(mesh(limbGeometry(.07,.08),suit,{x:s*.1,y:0,z:0,rx:-Math.PI/2+.05}).translateY(0));
    const thigh=group.children[group.children.length-1];thigh.scale.y=.44;
    const shin=mesh(limbGeometry(.05,.06),suit,{x:s*.11,y:-.03,z:-.42,rx:Math.PI});shin.scale.y=.46;group.add(shin);
    group.add(mesh(geo.box(.1,.08,.26,.03),M.lacquer,{x:s*.11,y:-.5,z:-.5}));
  }
  const torso=new THREE.Group();group.add(torso);
  // Jacket body: sloped shoulders into the neck, with soft fabric folds.
  const prof=[[.001,-.05],[.15,-.04],[.163,.06],[.168,.2],[.183,.34],[.198,.45],[.205,.5],[.196,.545],[.172,.578],[.14,.6],[.108,.618],[.088,.636],[.08,.656],[.075,.676],[.001,.68]].map(([r,y])=>new THREE.Vector2(r,y));
  torso.add(mesh(wrinkle(new THREE.LatheGeometry(prof,56),.0035,7),suit,{sx:1.1,sz:.64}));
  for(const s of [-1,1]){
    torso.add(mesh(wrinkle(geo.sphere(.074,28,18),.002,11),suit,{x:s*.192,y:.525,sy:.92,sz:.9}));
  }
  // Shirt front and tie in the jacket's V, seen when someone faces camera.
  {
    const v=new THREE.Shape();v.moveTo(-.055,0);v.lineTo(.055,0);v.lineTo(0,-.2);v.closePath();
    torso.add(mesh(new THREE.ShapeGeometry(v),M.shirt,{y:.668,z:-.056,rx:.4,ry:Math.PI,cast:false}));
    const tie=new THREE.Shape();tie.moveTo(-.011,0);tie.lineTo(.011,0);tie.lineTo(.02,-.17);tie.lineTo(0,-.19);tie.lineTo(-.02,-.17);tie.closePath();
    torso.add(mesh(new THREE.ShapeGeometry(tie),new THREE.MeshPhysicalMaterial({color:0x5a1a22,roughness:.5,sheen:.6,sheenColor:new THREE.Color(0xa04050)}),{y:.662,z:-.06,rx:.4,ry:Math.PI,cast:false}));
  }
  // Centre back seam and the jacket hem.
  torso.add(mesh(geo.box(.003,.5,.003),new THREE.MeshStandardMaterial({color:0x07090d,roughness:.9}),{y:.3,z:.124,rx:.02,cast:false}));
  // Shirt collar and the jacket's rolled collar at the nape.
  torso.add(mesh(geo.cyl(.063,.068,.05,32,true),M.shirt,{y:.672,z:.004}));
  const neck=new THREE.Group();neck.position.set(0,.645,.0);torso.add(neck);
  neck.add(mesh(geo.cyl(.056,.064,.12,20),skin,{y:.05}));
  const head=new THREE.Group();head.position.set(0,.07,-.012);head.scale.setScalar(.9);neck.add(head);
  head.add(mesh(geo.sphere(.1,48,36),skin,{y:.1,sx:.88,sy:1.1,sz:1.04}));
  head.add(mesh(hairGeometry(face?.72:.95,face?7:3),hair,{y:.1,sx:.88,sy:1.1,sz:1.04}));
  for(const s of [-1,1])head.add(mesh(geo.sphere(.03,20,14),skin,{x:s*.087,y:.09,z:.006,sx:.42,sy:1.15,sz:.72,rz:-s*.12,ry:s*.25}));
  head.add(mesh(geo.box(.11,.05,.06,.02),skin,{y:.035,z:-.06}));
  if(face){
    head.add(mesh(new THREE.ConeGeometry(.016,.048,16),skin,{y:.085,z:-.112,rx:-Math.PI/2-.25}));
    head.add(mesh(geo.sphere(.012,12,10),skin,{y:.066,z:-.122,sx:1.6,sy:.8}));
    head.add(mesh(geo.box(.12,.016,.03,.008),skin,{y:.125,z:-.095}));
    head.add(mesh(geo.box(.04,.005,.01,.002),new THREE.MeshStandardMaterial({color:0x5a3428,roughness:.6}),{y:.038,z:-.108,cast:false}));
    head.add(mesh(geo.box(.1,.045,.07,.022),skin,{y:.03,z:-.062}));
  }
  if(glasses){
    const frame=new THREE.MeshStandardMaterial({color:0x111111,metalness:.6,roughness:.3});
    const lens=new THREE.MeshPhysicalMaterial({color:0x9ec8ff,transparent:true,opacity:.18,roughness:.02,clearcoat:1});
    for(const s of [-1,1]){
      head.add(mesh(new THREE.TorusGeometry(.021,.0025,6,24),frame,{x:s*.035,y:.11,z:-.114,sx:1.25,sy:.85,cast:false}));
      head.add(mesh(new THREE.CircleGeometry(.021,20),lens,{x:s*.035,y:.11,z:-.114,sx:1.25,sy:.85,cast:false}));
      head.add(mesh(geo.box(.003,.003,.11),frame,{x:s*.062,y:.112,z:-.06,cast:false}));
    }
    head.add(mesh(geo.box(.018,.003,.003),frame,{y:.113,z:-.115,cast:false}));
  }
  const shoulderL=new THREE.Object3D();shoulderL.position.set(-.2,.52,0);torso.add(shoulderL);
  const shoulderR=new THREE.Object3D();shoulderR.position.set(.2,.52,0);torso.add(shoulderR);
  return {group,torso,neck,head,shoulderL,shoulderR};
}

// Short haircut: a skull-hugging shell whose thickness tapers to zero along
// an irregular hairline (low at the nape, above the ears, higher at the brow).
function hairGeometry(front,seed){
  const g=new THREE.SphereGeometry(1,64,48),p=g.attributes.position,d=V(),col=[];
  for(let i=0;i<p.count;i++){
    d.fromBufferAttribute(p,i).normalize();
    const theta=Math.acos(Math.max(-1,Math.min(1,d.y))),phi=Math.atan2(d.z,d.x);
    const z=d.z,limit=(z<0?lerp(1.38,front,Math.pow(-z,1.3)):lerp(1.38,2.0,Math.pow(z,1.1)))
      +(noise((phi+Math.PI)*6,0,38,1,seed)-.5)*.09;
    const t=theta/limit;
    const tuft=fbm((phi+Math.PI)*3,theta*3,19,10,3,seed+5);
    const thick=(.007+.004*tuft+.006*Math.max(0,.6-t))*(1-ease((t-.62)/.4));
    p.setXYZ(i,...d.multiplyScalar(t>1.02?.097:.1+thick).toArray());
    // Faded edge: hair thins to stubble over the skin near the hairline.
    const fade=ease((t-.6)/.42);
    col.push(lerp(1,1.9,fade),lerp(1,1.75,fade),lerp(1,1.6,fade));
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.computeVertexNormals();return g;
}

// Small fabric folds: displace vertices along their normals with noise.
function wrinkle(g,amp,freq){
  const p=g.attributes.position,n=g.attributes.normal,v=V(),m=V();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);m.fromBufferAttribute(n,i);
    const k=Math.sin(v.y*freq*9+Math.sin(v.x*freq*4)*1.5)*.5+noise(v.x*freq*6+40,v.y*freq*8+40,4096,4096,77)-.5;
    p.setXYZ(i,...v.addScaledVector(m,k*amp).toArray());
  }
  g.computeVertexNormals();return g;
}

function hand(skin){
  const g=new THREE.Group();
  g.add(mesh(geo.box(.08,.026,.09,.012),skin,{z:.0}));
  g.add(mesh(geo.sphere(.03,16,12),skin,{z:.035,sx:1.3,sy:.45,sz:1}));
  const fingers=[];
  for(let i=0;i<4;i++){
    const f=new THREE.Group();f.position.set(-.028+i*.019,0,-.044);
    const len=[.068,.078,.074,.06][i],a=len*.52,b=len-a;
    f.add(mesh(new THREE.CapsuleGeometry(.0088,a-.012,6,12).translate(0,a/2,0),skin,{rx:-Math.PI/2}));
    const tip=new THREE.Group();tip.position.z=-a+.004;f.add(tip);f.userData.tip=tip;
    tip.add(mesh(new THREE.CapsuleGeometry(.0078,b-.01,6,12).translate(0,b/2,0),skin,{rx:-Math.PI/2}));
    f.add(mesh(geo.sphere(.0095,10,8),skin,{z:-.002,sy:.8}));
    g.add(f);fingers.push(f);
  }
  const thumb=new THREE.Group();thumb.position.set(-.04,-.004,.01);thumb.rotation.set(0,.7,0);
  thumb.add(mesh(new THREE.CapsuleGeometry(.0095,.04,6,12).translate(0,.03,0),skin,{rx:-Math.PI/2}));
  g.add(thumb);
  return {group:g,fingers,thumb};
}

function arms(suit,skin,shirt){
  const group=new THREE.Group();
  const sleeve=(rt,rb)=>wrinkle(new THREE.CylinderGeometry(rt,rb,1,24,14,false).translate(0,.5,0),.003,5);
  const side=watch=>{
    const upper=mesh(sleeve(.05,.058),suit),fore=mesh(sleeve(.042,.05),suit);
    const elbow=mesh(wrinkle(geo.sphere(.05,22,14),.002,9),suit),cuff=mesh(limbGeometry(.04,.041),shirt);
    const h=hand(skin);
    group.add(upper,fore,elbow,cuff,h.group);
    let w=null;
    if(watch){
      w=new THREE.Group();
      w.add(mesh(geo.cyl(.0405,.0405,.014,28,true),new THREE.MeshStandardMaterial({color:0x2a2420,roughness:.6,side:THREE.DoubleSide}),{cast:false}));
      const face=new THREE.Group();face.position.z=.043;face.rotation.x=Math.PI/2;w.add(face);
      face.add(mesh(geo.cyl(.016,.016,.008,32),new THREE.MeshStandardMaterial({color:0xc8ccd0,metalness:1,roughness:.18})));
      face.add(mesh(geo.cyl(.013,.013,.0085,32),new THREE.MeshPhysicalMaterial({color:0x0c1420,roughness:.05,clearcoat:1}),{y:.0005,cast:false}));
      group.add(w);
    }
    return {upper,fore,elbow,cuff,hand:h,watch:w};
  };
  return {group,L:side(true),R:side(false)};
}
function poseArm(arm,shoulder,wrist,pole,hand,curl){
  const {elbow,hand:w}=solveTwoBone(shoulder,wrist,.3,.27,pole);
  placeBetween(arm.upper,shoulder,elbow);
  arm.elbow.position.copy(elbow);
  const dir=w.clone().sub(elbow).normalize();
  const cuffStart=w.clone().addScaledVector(dir,-.03);
  placeBetween(arm.fore,elbow,cuffStart);
  placeBetween(arm.cuff,cuffStart,w.clone().addScaledVector(dir,.005));
  if(arm.watch){arm.watch.position.copy(w).addScaledVector(dir,-.045);arm.watch.quaternion.setFromUnitVectors(UP,dir);}
  arm.hand.group.position.copy(hand.pos);arm.hand.group.quaternion.copy(hand.quat);
  arm.hand.fingers.forEach((f,i)=>{f.rotation.x=-curl*(.8+i*.06)-.06;f.userData.tip.rotation.x=-curl*(.95+i*.05)-.1;});
  arm.hand.thumb.rotation.x=-curl*.9;
}

function lightCone(rTop,rBottom,height,color,strength){
  const mat=new THREE.ShaderMaterial({
    uniforms:{color:{value:color},strength:{value:strength}},
    vertexShader:`varying vec3 vN;varying vec3 vV;varying float vH;varying float vD;
      void main(){vH=uv.y;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 color;uniform float strength;varying vec3 vN;varying vec3 vV;varying float vH;varying float vD;
      void main(){float rim=pow(clamp(abs(dot(normalize(vN),normalize(vV))),1e-4,1.),2.2);float h=clamp(vH,1e-4,1.);float a=rim*pow(h,1.3)*smoothstep(0.,.08,h)*smoothstep(.8,2.6,vD)*strength;gl_FragColor=vec4(max(vec3(0.),color*a),1.);}`,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide
  });
  const m=new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBottom,height,48,1,true),mat);
  m.renderOrder=5;return m;
}

function dust(){
  const n=1600,pos=new Float32Array(n*3),seed=new Float32Array(n);
  for(let i=0;i<n;i++){
    pos[i*3]=(hash(i,1,5)-.5)*4.4;pos[i*3+1]=.3+hash(i,2,5)*2.9;pos[i*3+2]=-4.8+hash(i,3,5)*7.4;seed[i]=hash(i,4,5);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('seed',new THREE.BufferAttribute(seed,1));
  const mat=new THREE.ShaderMaterial({
    uniforms:{time:{value:0},scale:{value:600}},
    vertexShader:`attribute float seed;uniform float time;uniform float scale;varying float vB;
      void main(){vec3 p=position;
        p.y=.3+mod(p.y-.3+time*.012*(seed-.4),2.9);
        p.x+=sin(time*.35+seed*40.)*.05;p.z+=cos(time*.27+seed*31.)*.05;
        float zn=min(min(abs(p.z-.05),abs(p.z+1.65)),abs(p.z+3.35));
        float r=length(vec2(p.x,zn));float cone=.17+(2.84-p.y)*.5;
        float beam=(1.-smoothstep(cone*.55,cone,r))*step(p.y,2.84)*step(.76,p.y);
        float screen=(1.-smoothstep(-5.8,-2.5,p.z))*.35;
        vB=.05+beam*.8+screen;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((.0025+.003*seed)*scale/-mv.z,1.,24.);
        gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying float vB;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.1,d);gl_FragColor=vec4(max(vec3(0.),vec3(1.,.92,.8)*a*vB*.5),1.);}`,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  });
  const p=new THREE.Points(g,mat);p.frustumCulled=false;p.renderOrder=6;return p;
}

function steam(){
  const g=new THREE.Group();
  const mat=new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 uv=vUv;float y=uv.y;uv.x+=sin(y*6.+time*1.3)*.12*y;
        float v=n(vec2(uv.x*4.,y*3.-time*.9))*n(vec2(uv.x*7.+3.,y*5.-time*1.4));
        float a=v*smoothstep(0.,.15,y)*smoothstep(1.,.4,y)*smoothstep(.5,.15,abs(uv.x-.5));
        gl_FragColor=vec4(vec3(.85,.88,.92)*a*.35,1.);}`,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide
  });
  for(let i=0;i<2;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(.09,.2),mat);m.position.y=.1;m.rotation.y=i*Math.PI/2;g.add(m);}
  g.userData.mat=mat;return g;
}

// Environment for reflections: a dark box with the room's emitters.
function environment(renderer){
  const s=new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(12,4,14),new THREE.MeshBasicMaterial({color:0x07090d,side:THREE.BackSide})));
  const panel=(w,h,color,k,x,y,z,ry=0)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.y=ry;s.add(m);};
  panel(3.7,2,0x2f7fd0,2.2,0,.2,-6.5);
  panel(1.5,1.3,0x2f7fb0,1.6,-3,.2,-6.2);panel(1.5,1.3,0x2f7fb0,1.6,3,.2,-6.2);
  panel(11,3,0x1a2a4a,.6,0,0,-6.95);
  for(const z of [.05,-1.65,-3.35]){const m=new THREE.Mesh(new THREE.CircleGeometry(.2,24),new THREE.MeshBasicMaterial({color:new THREE.Color(0xffe0b8).multiplyScalar(8)}));m.position.set(0,1.98,z);m.rotation.x=Math.PI/2;s.add(m);}
  for(const x of [-3.4,3.4]){const m=new THREE.Mesh(new THREE.PlaneGeometry(.08,9),new THREE.MeshBasicMaterial({color:new THREE.Color(0xdbe9ff).multiplyScalar(3)}));m.position.set(x,1.98,-1);m.rotation.x=Math.PI/2;s.add(m);}
  const pm=new THREE.PMREMGenerator(renderer);
  const rt=pm.fromScene(s,.02);pm.dispose();
  return rt;
}

// --------------------------------------------------------- post effects ---
const DofShader={
  uniforms:{tDiffuse:{value:null},tDepth:{value:null},near:{value:.05},far:{value:300},focus:{value:2},aperture:{value:8},maxBlur:{value:14},texel:{value:new THREE.Vector2()}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`#include <packing>
    uniform sampler2D tDiffuse;uniform sampler2D tDepth;uniform float near,far,focus,aperture,maxBlur;uniform vec2 texel;varying vec2 vUv;
    float depthAt(vec2 uv){return -perspectiveDepthToViewZ(texture2D(tDepth,uv).x,near,far);}
    float coc(float z){return clamp(aperture*abs(1.-focus/z),0.,maxBlur);}
    const float GA=2.39996323;
    void main(){
      float cz=depthAt(vUv);float cs=coc(cz);
      vec3 col=texture2D(tDiffuse,vUv).rgb;float tot=1.;float radius=.6;float ang=0.;
      for(int i=0;i<84;i++){
        if(radius>=maxBlur)break;
        vec2 tc=vUv+vec2(cos(ang),sin(ang))*texel*radius;
        vec3 sc=texture2D(tDiffuse,tc).rgb;float sz=depthAt(tc);float ss=coc(sz);
        if(sz>cz)ss=clamp(ss,0.,cs*2.);
        float m=smoothstep(radius-.5,radius+.5,ss);
        col+=mix(col/tot,sc,m);tot+=1.;
        radius+=1.35/radius;ang+=GA;
      }
      gl_FragColor=vec4(col/tot,1.);
    }`
};
const GradeShader={
  uniforms:{tDiffuse:{value:null},time:{value:0},fade:{value:0},bars:{value:0},texel:{value:new THREE.Vector2()},aspect:{value:1.7}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D tDiffuse;uniform float time,fade,bars,aspect;uniform vec2 texel;varying vec2 vUv;
    float hash(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
    void main(){
      vec2 uv=vUv;
      if(uv.y<bars||uv.y>1.-bars){gl_FragColor=vec4(0.,0.,0.,1.);return;}
      vec2 d=uv-.5;float r2=dot(d,d);
      vec2 off=d*r2*.018;
      vec3 c=vec3(texture2D(tDiffuse,uv-off).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv+off).b);
      float l=dot(c,vec3(.2126,.7152,.0722));
      c=mix(c,c*vec3(.9,1.,1.1),(1.-l)*.45);
      c=mix(c,c*vec3(1.06,1.,.92),smoothstep(.35,1.,l)*.5);
      c=c*.975+vec3(.004,.008,.013);
      float v=length(d*vec2(aspect/1.6,1.));
      c*=mix(.42,1.,smoothstep(.85,.25,v));
      float g=hash(uv/texel*.5+fract(time*7.13)*vec2(91.,37.))-.5;
      c+=g*.04*(1.-l*.5);
      gl_FragColor=vec4(c*fade,1.);
    }`
};

// ------------------------------------------------------------ painting ---
function drawMain(main,room,img,t){
  const c=main.c,P=painter(c);
  c.setTransform(2,0,0,2,900,470);
  const {rect,text,glow,path,grad,ellipse}=P;
  rect(-450,-235,900,481,grad(-440,-220,440,230,'#0e4771','#0b2944','#081526'));
  glow(0,0,405,t>3.2?'#4dcdd14a':'#296dc969');
  for(let i=0;i<4;i++)path('M'+(190+36*i)+' -229 h25 l-220 475 h-25Z','#94eaff0b');
  rect(-450,-235,900,6,'#66e8ff');
  text('N E T P R O S P E C T     /     2 0 2 7',-410,-190,24,'#9ae6ff','left');
  glow(318,-192,46,'#4bffc990');ellipse(318,-192,7,7,'#45ecc5');text('LIVE',376,-190,25);
  rect(-410,-157,820,2,'#6cbdda52');
  if(t<3.2){
    rect(-157,-135,314,202,'#fff');
    P.image(img.brand,0,-34,300,196);
    text('DRAFT HEADQUARTERS',0,130,72);
    text('H O C K E Y    O P E R A T I O N S',0,199,23,'#a8dcf0');
  }else{
    const live=t>4.25,arrive=ease((t-3.2)/.55);
    text('ROUND  01     /     PICK  '+room.pick+(room.via?'    '+room.via.toUpperCase():''),0,-112,32,'#8cddff');
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      for(let i=0;i<14;i++)rect(125+i*20,-39,12,50,'#4ee5ff15');
      rect(113,-17,290*arrive,4,'#7ecadd91');c.restore();
    }
    if(img.crest){
      c.save();c.globalAlpha=.08;c.beginPath();c.rect(-450,-154,900,304);c.clip();
      P.image(img.crest,0,-14,560,512);c.restore();
      c.save();c.translate(0,-14);c.scale(.7+arrive*.3,.7+arrive*.3);
      c.shadowBlur=16;c.shadowColor='#000b';P.image(img.crest,0,0,140,128);c.restore();
    }else text('2027',0,-14,84);
    text(room.team.toUpperCase(),0,96,57,'white','center',770);
    rect(-450,150,900,94,live?'#48dec1':'#f6be5b');
    text(live?'ON THE CLOCK':'CALL CONNECTED',-400,197,52,'#052536','left');
    const left=Math.max(0,300-Math.floor(t-4.25));
    text(live?'0'+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'05:00',390,197,58,'#052536','right');
  }
  if(t>4.25)rect(-450,239,900*(1-(t-4.25)/300),5,'#e5ffff');
  const wipe=ease((t-2.94)/.54);
  if(wipe>0&&wipe<1)rect(-448+wipe*818,-229,80,470,'#95ecffcc');
  main.tex.needsUpdate=true;
}
function drawBoard(b,title,rows,t){
  const c=b.c,P=painter(c);c.setTransform(2,0,0,2,528,474);
  P.rect(-264,-237,528,485,'#0b233a');
  P.rect(-264,-237,528,64,'#16486b');P.text(title,-229,-205,32,'#d6f5ff','left');
  rows.slice(0,7).forEach((label,i)=>{
    const y=-141+i*56;
    if(!i)P.rect(-264,y-28,528,56,t>3.3?'#1b6b70':'#204462');
    P.text(String(i+1).padStart(2,'0'),-229,y,26,'#7dd9ff','left');
    P.text(label,-159,y,28,'#ecf8ff','left',390);
    P.rect(-230,y+27,460,1,'#36556c');
  });
  b.tex.needsUpdate=true;
}
function drawTicker(k,room,t){
  const c=k.c,P=painter(c);c.setTransform(2,0,0,2,878,72);
  P.rect(-439,-36,878,72,'#0e263a');
  const ready=t>3.25&&room.needs.length;
  P.text(ready?'TEAM NEEDS':'DRAFT ROOM',-295,3,30,'#8ecde4');P.rect(-167,-21,2,42,'#4889a2');
  P.text(ready?room.needs.join('     /     ').toUpperCase():'LINE  01   •   '+(t>1?'CONNECTING':'STANDBY'),62,3,32,ready?'#7cf3d8':'#f9cf83','center',436);
  k.tex.needsUpdate=true;
}
function drawMonitor(m,t){
  const c=m.c,P=painter(c);c.setTransform(2,0,0,2,386,536);
  P.rect(-193,-268,386,188,'#112f46');
  P.text('GM  /  DIRECT LINE',-164,-237,22,'#a6ddff','left');
  const calling=t>1&&t<3.2,signal=calling?'#ffc66a':t>=3.2?'#71f1cd':'#92b4cf';
  for(let i=-17;i<=17;i++){
    const size=calling?6+47*Math.abs(Math.cos(i*.47+t*5)*Math.cos(i*.12)):t>=3.2?6+20*Math.abs(Math.sin(i+t*10)):3;
    P.rect(i*9,-175-size/2,5,size,signal);
  }
  P.text(calling?'INCOMING CALL':t>=3.2?'LINE ACTIVE':'STANDBY',0,-115,25,signal);
  m.tex.needsUpdate=true;
}
function drawPennant(p,side,room,img){
  const c=p.c,P=painter(c);c.clearRect(0,0,512,700);
  c.save();c.translate(256,20);
  P.path('M-236 0 H236 V520 L0 660 L-236 520Z',P.grad(-230,0,236,560,'#1c537b','#0c2644','#194769'));
  P.stroke('M-212 20 H212 V500 L0 625 L-212 500Z','#68b8dc',8);
  if(side>0&&img.crest)P.image(img.crest,0,230,330,260);
  else{P.text('2027',0,220,170,'#fff');P.text('D R A F T',0,345,48,'#81e5ff');}
  P.text(side>0?'PICK  '+room.pick:'NETPROSPECT',0,450,54,'#d4f0ff');
  c.restore();p.tex.needsUpdate=true;
}
function drawReport(r,name,i){
  const c=r.c,P=painter(c);
  P.rect(0,0,512,680,'#eef1f2');
  for(let k=0;k<2200;k++){c.fillStyle='rgba(0,0,0,'+(hash(k,i,7)*.03)+')';c.fillRect(hash(k,1,i)*512,hash(k,2,i)*680,1.5,1.5);}
  P.rect(0,0,512,70,'#0d2a44');P.text('SCOUTING REPORT',30,36,30,'#e8f6ff','left');
  P.text('2027',482,36,30,'#7fd6ff','right');
  P.text(name||'PROSPECT',30,112,38,'#0d2a44','left',450);
  P.rect(30,138,452,2,'#9bb0bf');
  const labels=['SKATING','SHOOTING','HOCKEY IQ','COMPETE','PROJECTION'];
  labels.forEach((l,j)=>{
    const y=176+j*40;P.text(l,30,y,20,'#3c556a','left',0,600);
    P.rect(200,y-7,280,14,'#d5dee5');P.rect(200,y-7,280*(.45+.5*hash(j,i,3)),14,j%2?'#2b7fb0':'#1b5f8a');
  });
  for(let j=0;j<11;j++){const w=300+hash(j,i,11)*150;P.rect(30,400+j*22,w,6,'#b7c3cc');}
  c.save();c.translate(380,600);c.rotate(-.18);P.text('NP',0,0,46,'#c0392bcc');c.restore();
  r.tex.needsUpdate=true;
}
function drawMug(m,img){
  const c=m.c,P=painter(c);c.clearRect(0,0,512,160);
  if(img.brand)P.image(img.brand,256,80,170,120);
  m.tex.needsUpdate=true;
}
function drawPuck(p){
  const c=p.c,P=painter(p.c);
  P.rect(0,0,256,256,'#0b0b0c');
  for(let k=0;k<3000;k++){c.fillStyle='rgba(255,255,255,'+(hash(k,3,9)*.035)+')';c.fillRect(hash(k,1,9)*256,hash(k,2,9)*256,1,1);}
  c.strokeStyle='#c8a75a';c.lineWidth=5;c.beginPath();c.arc(128,128,96,0,Math.PI*2);c.stroke();
  P.text('2027',128,132,70,'#ddc78d');P.text('DRAFT',128,186,22,'#ddc78d');
  p.tex.needsUpdate=true;
}

// -------------------------------------------------------------- module ---
let prepared=null;
export function prepare(){
  if(!prepared)prepared=(async()=>{
    const T=await bakeTextures();
    await nextFrame();
    return buildScene(T);
  })();
  return prepared;
}

function loadImage(src){
  return new Promise(resolve=>{
    if(!src)return resolve(null);
    const img=new Image();
    if(/^https?:/.test(src)&&new URL(src,location.href).origin!==location.origin)img.crossOrigin='anonymous';
    const done=ok=>{clearTimeout(timer);resolve(ok&&img.naturalWidth+img.naturalHeight>0?img:(ok?img:null));};
    const timer=setTimeout(()=>done(false),2500);
    img.onload=()=>done(true);img.onerror=()=>done(false);img.src=src;
  });
}

// Plays the scene on `canvas`. Resolves to a stop function once the first
// frame is ready; the film then runs for DURATION seconds and calls onEnd.
const PLACEHOLDER={pick:'01',team:'Draft HQ',crest:'',needs:['Centre'],via:'',board:['Prospect'],order:['TBD']};
// Builds the renderer, post chain and every GPU resource, then renders the
// film's key states once so shaders and textures are resident before the
// clock starts. A warmed stage begins playing on its first frame.
async function createStage(quality){
  let debug=window.__dnDebug;
  const tick=debug?.log?(l=>console.warn('dn',l,Math.round(performance.now()))):()=>{};
  tick('start');const {scene,dyn}=await prepare();tick('prepared');
  const canvas=document.createElement('canvas');
  canvas.className='draft-night-3d';canvas.setAttribute('aria-hidden','true');
  let room=PLACEHOLDER,img={},reduced=false,caption=null,onEnd=null,clock=null;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  const maxAniso=renderer.capabilities.getMaxAnisotropy();
  scene.traverse(o=>{for(const m of [].concat(o.material||[]))for(const k of ['map','normalMap','roughnessMap','emissiveMap'])if(m[k])m[k].anisotropy=Math.min(8,maxAniso);});

  const envRT=environment(renderer);tick('env');
  scene.environment=envRT.texture;scene.environmentIntensity=.55;

  // Room-specific surfaces.
  function paintRoom(){
  dyn.pennants.filter(p=>p.canvas).forEach((p,i)=>drawPennant(p,i?1:-1,room,img));
  dyn.reports.forEach((r,i)=>drawReport(r,room.board[i]||room.board[0],i));
  drawMug(dyn.mugLogo,img);drawPuck(dyn.puckTop);
  drawBoard(dyn.boards[0],'SCOUTING BOARD',room.board,0);
  drawBoard(dyn.boards[1],'DRAFT ORDER',room.order,0);
  }

  const camera=new THREE.PerspectiveCamera(34,1,.05,400);
  const size=new THREE.Vector2();
  const rt=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});
  rt.depthTexture=new THREE.DepthTexture(1,1);
  const composer=new EffectComposer(renderer,rt);
  composer.addPass(new RenderPass(scene,camera));
  const dof=new ShaderPass(DofShader);composer.addPass(dof);
  const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.38,.55,1.05);composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade=new ShaderPass(GradeShader);composer.addPass(grade);

  let baseFov=36,pixelRatio=quality??Math.min(window.devicePixelRatio||1,1.5),stopped=false;
  function resize(){
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
    const pr=Math.min(pixelRatio,Math.sqrt(2.1e6/(w*h)));
    renderer.setPixelRatio(pr);renderer.setSize(w,h,false);
    composer.setPixelRatio(pr);composer.setSize(w,h);
    renderer.getDrawingBufferSize(size);
    camera.aspect=w/h;
    // Keep at least ~56 degrees of horizontal view on narrow screens.
    const hHalf=Math.tan(THREE.MathUtils.degToRad(28));
    baseFov=Math.min(camera.aspect<1?64:78,Math.max(36,THREE.MathUtils.radToDeg(2*Math.atan(hHalf/camera.aspect))));
    camera.fov=baseFov;camera.updateProjectionMatrix();
    dof.uniforms.texel.value.set(1/size.x,1/size.y);
    dof.uniforms.maxBlur.value=Math.max(6,Math.round(size.y/1080*16));
    grade.uniforms.texel.value.set(1/size.x,1/size.y);
    grade.uniforms.aspect.value=camera.aspect;
    dyn.dust.material.uniforms.scale.value=size.y/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  }
  resize();
  addEventListener('resize',resize);

  // Camera rig.
  const P0=V(.0,1.37,2.42),P1=V(.24,1.46,.62);
  const P0n=V(-.2,1.4,2.55),P1n=V(.12,1.5,.7);
  const T0=V(.1,.62,-6.2),T1=V(.05,1.25,-6.2),focusPoint=V();
  const screenCenter=V(SCREEN.x,SCREEN.y-SCREEN.h*.2,SCREEN.z);
  function finalCamera(){
    const vHalf=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),hHalf=vHalf*camera.aspect;
    const bars=barsFor(camera.aspect);
    const visV=vHalf*(1-2*bars);
    // The screen sits slightly above centre, leaving the caption its own band.
    const lift=SCREEN.h*.2;
    const d=Math.max(SCREEN.w/2/.86/hHalf,(SCREEN.h/2+lift)/.86/visV);
    return V(0,SCREEN.y-lift,SCREEN.z+d);
  }
  const barsFor=a=>a>1.25?Math.max(0,(1-a/2.2)/2):0;

  const handsetPos=V(),handsetQuat=new THREE.Quaternion();
  const basis=(x,y,z)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
  // Receiver at the ear: earpiece up, mouthpiece forward, face toward the head.
  const earX=V(.08,.96,.3).normalize();
  const earQuat=(()=>{const z=earX.clone().cross(V(1,0,-.1).normalize()).normalize();return basis(earX,z.clone().cross(earX),z);})();
  // The palm sits on the back of the receiver with the wrist toward the mouthpiece.
  const tmp=V(),tmp2=V(),gripOffset=V(-.05,.032,0),gripQuat=basis(V(0,0,1),V(0,1,0),V(-1,0,0));
  const restHand={pos:V(-.1,TABLE_Y+.016,1.0),quat:new THREE.Quaternion().setFromEuler(new THREE.Euler(0,.35,0))};
  const leftHand={pos:V(-.5,TABLE_Y+.024,.86),quat:new THREE.Quaternion().setFromEuler(new THREE.Euler(0,-.25,0))};
  const scoutHands=[V(.66,TABLE_Y+.02,-1.33),V(.7,TABLE_Y+.02,-1.7)];

  function updateCord(){
    const a=dyn.cordAnchor,b=dyn.handset.localToWorld(tmp.set(-.11,-.005,0));
    const mid=a.clone().lerp(b,.5);mid.y=Math.max(TABLE_Y+.01,Math.min(a.y,b.y)-.12);
    const curve=new THREE.QuadraticBezierCurve3(a,mid,b);
    const len=curve.getLength(),turns=Math.max(18,len*110),N=Math.ceil(turns*10);
    const pts=[];const T=V(),Nn=V(),B=V();
    for(let i=0;i<=N;i++){
      const s=i/N,p=curve.getPoint(s);curve.getTangent(s,T);
      Nn.copy(Math.abs(T.y)>.9?V(1,0,0):UP).cross(T).normalize();B.copy(T).cross(Nn);
      const th=s*turns*Math.PI*2,r=.009;
      pts.push(p.addScaledVector(Nn,Math.cos(th)*r).addScaledVector(B,Math.sin(th)*r));
    }
    dyn.cord.geometry.dispose();
    dyn.cord.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),N,.0028,5,false);
  }

  function pose(t){
    // GM: lean in, reach, lift the receiver to the right ear.
    const reach=ease((t-1.0)/.42),lift=ease5((t-1.42)/1.15);
    const gm=dyn.gm;
    const breath=Math.sin(t*1.9)*.5+.5;
    gm.torso.rotation.set(-.16-reach*.06*(1-lift)-lift*.03+breath*.006,Math.sin(t*.6)*.008,lift*.03);
    gm.torso.scale.set(1+breath*.008,1+breath*.004,1+breath*.012);
    gm.neck.rotation.set(.05,-.05,0);
    gm.head.rotation.set(-.05+lift*.06+Math.sin(t*.9)*.012,-.12+lift*.05+Math.sin(t*.53+1)*.02,-lift*.14);
    gm.group.updateMatrixWorld(true);
    // Handset path.
    const ear=gm.head.localToWorld(tmp.set(.1,.085,.02));
    const earPos=ear.clone().addScaledVector(earX,-.085).add(tmp2.set(.012,0,0));
    const c0=dyn.cradle.pos,ctrl=c0.clone().add(V(-.06,.3,.18));
    const s=lift;
    handsetPos.set(0,0,0).addScaledVector(c0,(1-s)*(1-s)).addScaledVector(ctrl,2*s*(1-s)).addScaledVector(earPos,s*s);
    handsetQuat.copy(dyn.cradle.quat).slerp(earQuat,ease(s*1.15));
    dyn.handset.position.copy(handsetPos);dyn.handset.quaternion.copy(handsetQuat);
    dyn.handset.updateMatrixWorld(true);
    // Right hand: rests, reaches to the receiver, then carries it.
    const grip={pos:dyn.handset.localToWorld(gripOffset.clone()),quat:handsetQuat.clone().multiply(gripQuat)};
    const handR={pos:restHand.pos.clone().lerp(grip.pos,reach),quat:restHand.quat.clone().slerp(grip.quat,reach)};
    const wristR=handR.pos.clone().add(tmp.set(0,.006,.058).applyQuaternion(handR.quat));
    const sR=gm.shoulderR.getWorldPosition(V());
    poseArm(dyn.gmArms.R,sR,wristR,sR.clone().add(V(.6,-.6,.25)),handR,reach*.95+.05);
    const sL=gm.shoulderL.getWorldPosition(V());
    const wristL=leftHand.pos.clone().add(tmp.set(0,.006,.058).applyQuaternion(leftHand.quat));
    poseArm(dyn.gmArms.L,sL,wristL,sL.clone().add(V(-.7,-.5,.1)),leftHand,.25);
    updateCord();
    // Scout looks up from the laptop as the call connects.
    const nod=ease((t-2.8)/1.1),sc=dyn.scout;
    sc.torso.rotation.set(-.2+nod*.08+Math.sin(t*1.7+2)*.005,0,0);sc.torso.scale.set(1,1+Math.sin(t*1.7+2)*.004,1+Math.sin(t*1.7+2)*.01);
    sc.head.rotation.set(-.32+nod*.36-Math.sin(clamp01((t-3.6)/.5)*Math.PI)*.08,-nod*.75,0);
    sc.group.updateMatrixWorld(true);
    for(const [k,arm,hp,pole] of [[0,dyn.scoutArms.L,scoutHands[1],V(0,-1,-.6)],[1,dyn.scoutArms.R,scoutHands[0],V(0,-1,.6)]]){
      const sh=(k?sc.shoulderL:sc.shoulderR).getWorldPosition(V());
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,Math.PI/2+(k?-.3:.3),0));
      const w=hp.clone().add(tmp.set(0,.006,.058).applyQuaternion(q));
      poseArm(arm,sh,w,sh.clone().add(pole),{pos:hp,quat:q},.35);
    }
  }

  function frameAt(t){
    // Camera: slow dolly past the GM's shoulder, then a push into the wall.
    const move=ease5((t-.35)/5.8),push=ease((t-3.5)/2.9);
    // Starts a touch wide and tightens as it travels (a slow optical push).
    camera.fov=baseFov*lerp(1.2,1,ease(move*1.4));camera.updateProjectionMatrix();
    const narrow=camera.aspect<1;
    const pos=(narrow?P0n:P0).clone().lerp(narrow?P1n:P1,move);
    pos.lerp(finalCamera(),push);
    const target=T0.clone().lerp(T1,ease(move*1.3)).lerp(screenCenter,ease(push*1.1));
    const hand=1-push*.7;
    pos.x+=(Math.sin(t*1.3)*.004+Math.sin(t*2.9+1)*.0018)*hand;
    pos.y+=(Math.sin(t*1.7+2)*.003+Math.sin(t*3.7)*.001)*hand;
    target.x+=Math.sin(t*.8+.5)*.012*hand;target.y+=Math.sin(t*1.1)*.008*hand;
    if(debug?.cam){pos.set(...debug.cam);target.set(...debug.target);}
    camera.position.copy(pos);camera.lookAt(target);
    camera.rotateZ(Math.sin(t*.7)*.0035*hand);
    camera.updateMatrixWorld();

    pose(t);

    // Focus: on the receiver, rack to the wall as the call connects.
    const near=camera.position.distanceTo(dyn.handset.position);
    const far=camera.position.distanceTo(focusPoint.set(SCREEN.x,SCREEN.y,SCREEN.z));
    const rack=ease((t-2.45)/.8);
    dof.uniforms.focus.value=lerp(Math.max(.6,near),far,rack);
    dof.uniforms.aperture.value=debug?.noDof?0:lerp(8,7,push)*Math.min(size.x,size.y*1.4)/1080;
    dof.uniforms.tDepth.value=composer.readBuffer.depthTexture;
    dof.uniforms.near.value=camera.near;dof.uniforms.far.value=camera.far;

    // Lights and practicals.
    const calling=t>1&&t<1.42+.2,ringing=calling&&Math.sin(t*28)>0;
    dyn.ring.intensity=calling?(ringing?.5:.08):t>=3.2?.12:0;
    dyn.ring.color.set(t>=3.2?0x5fffd0:0xffb45a);
    dyn.consoleDisplay.color.set(calling?(ringing?0xffb45a:0x4a3010):t>=3.2?0x3fe0c0:0x1a3242).multiplyScalar(calling&&ringing?4:t>=3.2?2.5:1);
    dyn.lineLeds.forEach((l,i)=>l.material.color.set(i===0&&calling&&ringing?0xff9a30:i===0&&t>=3.2?0x40ffc0:0x182430).multiplyScalar(i===0?5:1));
    const sl=t<3.2?[.23,.55,.95]:t<4.25?[.95,.7,.3]:[.25,.9,.8];
    dyn.screenLight.color.setRGB(...sl);
    dyn.screenLight.intensity=(t<3.2?4:3.6)*(1+.12*Math.sin(t*2));
    dyn.liveLamp.material.color.setRGB(1,.35,.3).multiplyScalar(3+3*(.5+.5*Math.sin(t*4)));
    dyn.lamps.forEach(l=>l.material.color.setRGB(1,.22,.16).multiplyScalar(Math.max(0,Math.sin(t*2.6+l.userData.seed))*9));
    dyn.dust.material.uniforms.time.value=t;
    dyn.steam.userData.mat.uniforms.time.value=t;
    dyn.steam.lookAt(camera.position.x,dyn.steam.getWorldPosition(tmp).y,camera.position.z);
    dyn.pennants.filter(p=>p.isMesh).forEach(p=>{
      const a=p.geometry.attributes.position,b=p.userData.base;
      for(let i=0;i<a.count;i++){
        const y=b[i*3+1],x=b[i*3],k=(.65-y)/1.3;
        a.array[i*3+2]=b[i*3+2]+Math.sin(t*1.4+x*3+y*2+p.userData.side)*.025*k;
      }
      a.needsUpdate=true;p.geometry.computeVertexNormals();
    });

    // Screens.
    paintScreens(t);

    grade.uniforms.time.value=t;
    grade.uniforms.bars.value=barsFor(camera.aspect);
    grade.uniforms.fade.value=reduced?1:ease(.25+t/.6)*(1-ease((t-(DURATION-.55))/.55));
    composer.render();
    const cap=t<1.3?'Draft night  /  2027':t<3.25?'The league is calling.':t<4.3?'':'Make your pick.';
    if(caption&&caption.textContent!==cap)caption.textContent=cap;
  }

  let mainKey='',tickerKey='',boardKey='';
  function paintScreens(t){
    const wipe=ease((t-2.94)/.54),arrive=ease((t-3.2)/.55);
    const key=[t<3.2,t>4.25,Math.round(wipe*60),Math.round(arrive*40),Math.floor(t-4.25),Math.floor((t-4.25)*2)].join();
    if(key!==mainKey){mainKey=key;drawMain(dyn.main,room,img,t);}
    const tk=[t>1,t>3.25].join();if(tk!==tickerKey){tickerKey=tk;drawTicker(dyn.ticker,room,t);}
    const bk=String(t>3.3);if(bk!==boardKey){boardKey=bk;drawBoard(dyn.boards[0],'SCOUTING BOARD',room.board,t);drawBoard(dyn.boards[1],'DRAFT ORDER',room.order,t);}
    drawMonitor(dyn.monitor,t);
  }

  // Warm-up: draw placeholder surfaces and render the film's key states.
  await document.fonts?.load?.('700 40px BarlowDraft').catch(()=>{});
  paintRoom();
  await renderer.compileAsync?.(scene,camera).catch(()=>{});tick('compiled');
  for(const t of [0,2.2,3.4,4.6])frameAt(t);
  tick('warm');

  function dispose(){
    if(stopped)return;stopped=true;
    removeEventListener('resize',resize);
    composer.dispose?.();rt.dispose();envRT.dispose();
    renderer.dispose();renderer.forceContextLoss();
    canvas.remove();
  }

  // Starts the film in `container`; resolves to a stop function once the
  // first frame is on screen.
  async function begin(opts){
    ({reduced=false,caption=null,onEnd=null,clock=null}=opts);
    room=opts.room;if(opts.debug)debug=opts.debug;
    const [brand,crest]=await Promise.all([loadImage(opts.brandSrc),loadImage(room.crest)]);
    img={brand,crest};
    paintRoom();mainKey=tickerKey=boardKey='';
    opts.container.prepend(canvas);resize();
    let raf=0,t=reduced?6.2:0,last=null,slow=0,frames=0;
    frameAt(t);tick('first');
    function stop(){cancelAnimationFrame(raf);if(caption)caption.textContent='';dispose();}
    if(reduced){
      const timer=setTimeout(()=>{stop();onEnd?.();},1800);
      return ()=>{clearTimeout(timer);stop();};
    }
    if(clock){frameAt(clock());return Object.assign(stop,{frameAt});}
    function loop(now){
      if(stopped)return;
      raf=requestAnimationFrame(loop);
      // Film time advances by real time, but a stalled frame (tab switch,
      // GC) never makes the camera jump.
      const dt=last===null?0:Math.min(.05,(now-last)/1000);last=now;t+=dt;frames++;
      // Adaptive resolution, judged only after the first second and only on
      // sustained slowness, so the opening never drops to a blurry frame.
      if(frames>60){if(dt>.034)slow++;if(frames%30===0){if(slow>18&&pixelRatio>.75){pixelRatio*=.85;resize();}slow=0;}}
      if(debug?.log&&frames<40)tick('frame '+frames+' t='+t.toFixed(3)+' pr='+pixelRatio.toFixed(2));
      frameAt(Math.min(t,DURATION));
      if(t>=DURATION){stop();onEnd?.();}
    }
    raf=requestAnimationFrame(loop);
    return stop;
  }
  return {begin,dispose};
}

let warmStage=null,warmTimer=0;
// Builds and warms a stage ahead of time (call when the intro is likely).
// An unused warm stage releases its GPU context after two minutes.
export function warm(){
  if(!warmStage){
    warmStage=createStage().catch(e=>{warmStage=null;throw e;});
    clearTimeout(warmTimer);
    warmTimer=setTimeout(()=>{const w=warmStage;warmStage=null;w?.then(st=>st.dispose()).catch(()=>{});},120000);
  }
  return warmStage;
}
export async function play(opts){
  const pending=warmStage||warm();
  warmStage=null;clearTimeout(warmTimer);
  const stage=await pending;
  return stage.begin(opts);
}
