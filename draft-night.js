// Draft night intro. The film is a real-time 3D scene (built from
// intro/draft-night-scene.js into assets/intro/draft-night-3d.js by
// `npm run build:intro`), loaded on demand. Browsers without WebGL 2, or a
// scene that fails or takes too long to load, get the 2D canvas film below.
let draftNight3D=null,webgl2Support=null;
// preloadDraftNight() fetches the scene and bakes its textures (CPU only);
// preloadDraftNight(true) also builds and warms the GPU stage so the film
// starts on the first frame.
function preloadDraftNight(gpu=false){
  if(webgl2Support===null){
    try{webgl2Support=!!document.createElement('canvas').getContext('webgl2');}catch{webgl2Support=false;}
  }
  if(!draftNight3D&&webgl2Support){
    draftNight3D=import('/assets/intro/draft-night-3d.js?v=2')
      .then(m=>m.prepare().then(()=>m))
      .catch(()=>{draftNight3D=null;return null;});
  }
  if(gpu&&draftNight3D)draftNight3D.then(m=>m?.warm().catch(()=>{}));
  return draftNight3D||Promise.resolve(null);
}
// Plays the intro in `dialog` and calls onEnd when the film finishes.
// Returns a function that stops it early.
function playDraftNight(dialog,reduced,room,onEnd){
  const stage=dialog.querySelector('.gm-stage'),call=dialog.querySelector('.draft-call');
  let stop=null,cancelled=false,fallen=false;
  const end=()=>{if(!cancelled)onEnd?.();};
  function fallback(){
    if(cancelled||fallen||stop)return;
    fallen=true;stage.classList.remove('night-3d');dialog.classList.add('night-2d');
    const halt=playDraftNight2D(dialog,reduced,room),timer=setTimeout(end,reduced?1800:6900);
    stop=()=>{clearTimeout(timer);halt();};
  }
  stage.classList.add('night-3d');
  call.textContent='Draft night  /  2027';
  const timeout=setTimeout(fallback,6000);
  preloadDraftNight().then(async scene=>{
    if(cancelled||fallen)return;
    if(!scene){clearTimeout(timeout);return fallback();}
    try{
      const halt=await scene.play({container:stage,room,reduced,caption:call,onEnd:end,
        brandSrc:document.querySelector('.brand-logo')?.src||'assets/netprospect-logo.png'});
      clearTimeout(timeout);
      if(cancelled||fallen){halt();return;}
      stop=halt;
    }catch{
      clearTimeout(timeout);fallback();
    }
  });
  return ()=>{
    cancelled=true;clearTimeout(timeout);stop?.();
    stage.classList.remove('night-3d');dialog.classList.remove('night-2d');call.textContent='';
  };
}

// The original 2D film: a camera move from the GM's chair to the wall clock.
// Scene coordinates are in millimetres, with +z facing the windows and +y up.
function playDraftNight2D(dialog,reduced,room){
  const canvas=dialog.querySelector('canvas'),c=canvas.getContext('2d');
  if(!c)return;
  const brand=document.querySelector('.brand-logo'),call=dialog.querySelector('.draft-call');
  const crest=new Image();
  if(room.crest)crest.src=room.crest;
  const start=performance.now(),pi=Math.PI;
  let frame,previous=-100;
  const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  function ellipse(x,y,rx,ry,color){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,pi*2);c.fillStyle=color;c.fill();
  }
  function grad(x,y,u,v,...colors){
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  }
  function path(data,color){c.fillStyle=color;c.fill(new Path2D(data));}
  function text(label,x,y,size,color='#ecf9ff',align='center',limit=1500){
    c.font='700 '+size+'px BarlowDraft, sans-serif';
    c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(label,x,y,limit);
  }
  function stroke(data,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(data));
  }
  function panel(x,y,w,h,r,color){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function glow(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');rect(x-r,y-r,2*r,2*r,g);
  }
  function paint(now){
    if(!dialog.open)return;
    frame=requestAnimationFrame(paint);
    if(now-previous<26)return;
    previous=now;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(devicePixelRatio,1600/w,1250/h);
    if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    }
    c.setTransform(scale,0,0,scale,0,0);
    const t=reduced?6.2:(now-start)/1000,move=ease((t-.35)/5.8),push=ease((t-3.5)/2.9);
    const narrow=w/h<1,focus=Math.min(h*1.21,w*(narrow?1.1:.91));
    const camX=-28+move*154,camZ=move*165+push*342,camY=20+push*68;
    const project=(x,y,z)=>{
      const k=focus/(z-camZ);
      return [w/2+(x-camX)*k+camX*focus/(1830-camZ),h*(narrow?.466:.488)-(y-camY)*k-push*.03*h,k];
    };
    function plane(x,y,z,draw){
      const [u,v,k]=project(x,y,z);
      c.save();c.translate(u,v);c.scale(k,k);draw();c.restore();
    }
    function surface(left,right,front,back,y,color){
      c.fillStyle=color;c.beginPath();
      for(const [x,z] of [[left,front],[right,front],[right,back],[left,back]]){
        const [u,v]=project(x,y,z);c.lineTo(u,v);
      }
      c.closePath();c.fill();
    }
    rect(0,0,w,h,grad(0,0,0,h,'#071122','#12304a','#061022'));
    // Night skyline, mullions and the reflection of the lights in the glass.
    // Two depths of towers move past the glass at different speeds.
    plane(0,0,5100,()=>{
      rect(-6900,-3200,13800,3900,grad(0,-3000,0,-750,'#071129','#31466c','#df9271'));
      glow(1180,-1770,1050,'#ffd99a65');
      for(let i=-23;i<=23;i++){
        const x=i*220,y=-1250+490*Math.sin(i*39);
        rect(x,y,211,1900,'#203653');
        for(let j=0;j<8;j++)rect(x+6,y+20+j*40,195,6,'#ffddaf44');
      }
    });
    plane(0,0,3900,()=>{
      for(let i=-16;i<=16;i++){
        const y=-740-640*(.5+.5*Math.sin(i*47)),x=i*190;
        rect(x,y,178,1400,'#081a30');rect(x+5,y-12,168,10,'#284560');
        rect(x+138,y,40,1400,'#041127');
        if(i%3===1||i===-2){
          rect(x+44,y-50,90,46,'#0f2441');rect(x+84,y-154,5,104,'#112641');
          ellipse(x+86,y-154,6,6,'#ff806a');
          glow(x+86,y-154,38,'rgba(255,76,55,'+(.48+.39*Math.sin(t*4+i))+')');
        }
        for(let j=0;j<22;j++)for(let l=0;l<5;l++){
          if(Math.sin(i*8+j*24+l*57)>.03)rect(x+l*32+12,y+20+j*30,15,10,l%2?'#efbf82bc':'#75adc78c');
        }
      }
    });
    plane(0,0,2150,()=>{
      for(let x=-3200;x<=3200;x+=320){rect(x,-1400,25,2200,'#071522');rect(x+23,-1400,2,2200,'#365771');}
      rect(-3600,-4250,7200,3190,'#061020');
      rect(-3600,-1060,7200,15,'#375a73');
      for(let i=-3;i<=3;i++){
        rect(i*710-268,-967,535,9,'#9edfff');
        glow(i*710,-970,380,'#9adfff30');
      }
      for(let i=-4;i<=4;i++){
        const x=i*640;
        path('M'+x+' -940 h80 l-310 880 h-80Z','#bce6ff0b');
        rect(x+48,-887,182,4,'#8bdcfa55');
      }
      rect(-3600,57,7200,710,'#0a1825');
      for(let x=-2800;x<=2800;x+=32)rect(x,60,5,690,'#152c3c');
    });
    // Suspended pennants fill the extra headroom on portrait screens.
    if(w/h<.66)for(const side of [-1,1])plane(side*461,1120,1950,()=>{
      rect(-162,-2600,7,2600,'#708996');rect(155,-2600,7,2600,'#708996');
      c.rotate(.013*Math.sin(t*1.2+side));
      path('M-177 0 H177 V325 L0 406 L-177 325Z',grad(-174,0,177,340,'#1c537b','#0c2644','#194769'));
      stroke('M-159 15 H159 V310 L0 383 L-159 310Z','#68b8dc',5);
      rect(-192,-12,384,12,'#9bb8cb');
      if(side>0&&crest.naturalWidth){
        const ratio=Math.min(254/crest.naturalWidth,190/crest.naturalHeight);
        const w=crest.naturalWidth*ratio,h=crest.naturalHeight*ratio;
        c.drawImage(crest,-w/2,141-h/2,w,h);
      }else{
        text('2027',0,154,123,'#fff');text('D R A F T',0,242,35,'#81e5ff');
      }
      text(side>0?'PICK  '+room.pick:'NETPROSPECT',0,294,37,'#d4f0ff');
    });
    // Steel channel above the video wall.
    plane(0,565,1930,()=>{
      rect(-1140,-38,2280,84,grad(0,-38,0,46,'#597388','#10283e','#030e1c'));
      for(let i=-20;i<=20;i++)rect(i*54,-20,45,4,'#061322');
      for(const side of [-1,1]){
        rect(side*695-305,13,610,6,'#a3edff');
        glow(side*695,18,220,'#64d3ff46');
      }
      panel(-168,-31,336,67,10,'#06111c');
      ellipse(-126,1,8,8,'#ff675e');glow(-126,1,58,'#ff644ca8');
      text('D R A F T    /    2 0 2 7',13,4,31,'#c7f4ff');
    });
    // Wall displays are separate from the desk and foreground character.
    plane(0,237,1830,()=>{
      rect(-473,-259,946,532,'#02060d');rect(-466,-252,932,516,'#355266');
      rect(-463,-249,926,510,'#06111f');
      rect(-450,-235,900,481,grad(-440,-220,440,230,'#0e4771','#0b2944','#081526'));
      glow(0,0,405,t>3.2?'#4dcdd14a':'#296dc969');
      for(let i=0;i<4;i++)path('M'+(190+36*i)+' -229 h25 l-220 475 h-25Z','#94eaff0b');
      for(let i=0;i<24;i++)rect(-450,-230+i*20,900,1,'#b9e5ff0a');
      rect(-450,-235,900,6,'#66e8ff');
      text('N E T P R O S P E C T     /     2 0 2 7',-410,-190,24,'#9ae6ff','left');
      glow(318,-192,46,'#4bffc990');ellipse(318,-192,7,7,'#45ecc5');text('LIVE',376,-190,25);
      rect(-410,-157,820,2,'#6cbdda52');
      if(t<3.2){
        rect(-157,-135,314,202,'#fff');
        if(brand?.naturalWidth)c.drawImage(brand,-150,-132,300,196);
        text('DRAFT HEADQUARTERS',0,130,72);
        text('H O C K E Y    O P E R A T I O N S',0,199,23,'#a8dcf0');
      }else{
        const live=t>4.25;
        const arrive=ease((t-3.2)/.55);
        text('ROUND  01     /     PICK  '+room.pick+(room.via?'    '+room.via.toUpperCase():''),0,-112,32,'#8cddff');
        for(const side of [-1,1]){
          c.save();c.scale(side,1);
          for(let i=0;i<14;i++)rect(125+i*20,-39,12,50,'#4ee5ff15');
          rect(113,-17,290*arrive,4,'#7ecadd91');c.restore();
        }
        if(crest.naturalWidth){
          const factor=Math.min(140/crest.naturalWidth,128/crest.naturalHeight);
          const cw=crest.naturalWidth*factor,ch=crest.naturalHeight*factor;
          c.save();c.globalAlpha=.08;
          c.beginPath();c.rect(-450,-154,900,304);c.clip();
          c.drawImage(crest,-cw*2,-ch*2,cw*4,ch*4);c.restore();
          c.save();c.translate(0,-14);c.scale(.7+arrive*.3,.7+arrive*.3);
          c.shadowBlur=16;c.shadowColor='#000b';
          c.drawImage(crest,-cw/2,-ch/2,cw,ch);c.restore();
        }else text('2027',0,-14,84);
        text(room.team.toUpperCase(),0,96,57,'white','center',770);
        rect(-450,150,900,94,live?'#48dec1':'#f6be5b');
        text(live?'ON THE CLOCK':'CALL CONNECTED',-400,197,52,'#052536','left');
        text(live?'04:5'+Math.max(0,9-Math.floor(t-4.25)):'05:00',390,197,58,'#052536','right');
      }
      if(t>4.25)rect(-450,239,900*(1-(t-4.25)/300),5,'#e5ffff');
      const wipe=ease((t-2.94)/.54);
      if(wipe>0&&wipe<1)rect(-448+wipe*818,-229,80,470,'#95ecffcc');
    });
    for(const side of [-1,1])plane(side*780,190,1880,()=>{
      rect(-275,-248,550,510,'#050d18');rect(-264,-237,528,485,'#0b233a');
      rect(-264,-237,528,64,'#16486b');text(side>0?'DRAFT ORDER':'SCOUTING BOARD',-229,-205,32,'#d6f5ff','left');
      const rows=side>0?room.order:room.board;
      rows.slice(0,7).forEach((label,i)=>{
        const y=-141+i*56;
        if(!i)rect(-264,y-28,528,56,t>3.3?'#1b6b70':'#204462');
        text(String(i+1).padStart(2,'0'),-229,y,26,'#7dd9ff','left');
        text(label,-159,y,28,'#ecf8ff','left',390);
        rect(-230,y+27,460,1,'#36556c');
      });
    });
    plane(0,-85,1830,()=>{
      rect(-447,-44,894,88,'#020b13');rect(-439,-36,878,72,'#0e263a');
      const ready=t>3.25&&room.needs.length;
      text(ready?'TEAM NEEDS':'DRAFT ROOM',-295,3,30,'#8ecde4');rect(-167,-21,2,42,'#4889a2');
      text(ready?room.needs.join('     /     ').toUpperCase():'LINE  01   •   '+(t>1?'CONNECTING':'STANDBY'),62,3,32,ready?'#7cf3d8':'#f9cf83','center',436);
    });
    // Perspective table, folders and centre console.
    const near=camZ+38;
    surface(-2100,2100,near,1760,-210,grad(0,h*.52,0,h,'#34495b','#142535','#050b13'));
    surface(-340,340,near,1755,-209,'#16334d');
    for(let i=-4;i<=4;i++)surface(i*398,i*398+3,near,1760,-208,'#070f1b');
    // The scout across the table looks up as the call connects.
    plane(785,-195,1330,()=>{
      const nod=ease((t-2.8)/1.1);
      path('M-150 0 L-124 -265 Q-95 -313 -20 -325 L83 -310 Q166 -283 206 -223 L220 0 Z',grad(-150,0,194,0,'#365368','#101828','#050c17'));
      path('M-82 -303 L-52 -146 L36 -305Z','#ccddeb');
      path('M-63 -297 L-28 -296 L-45 -274 L-43 -173 L-57 -146 L-66 -258 L-49 -275Z','#8d3941');
      path('M46 -310 L83 -273 L51 -251 L80 -232 L-57 -105Z','#26384a');
      c.save();c.translate(-24,-360);c.rotate(-.25+.3*nod);
      path('M-71 -52 Q-99 -21 -96 10 L-117 41 L-95 47 L-86 88 Q-73 104 -29 83 L9 102 L47 55 L68 -31 Z',grad(-100,13,55,13,'#bb8560','#89563f','#543525'));
      path('M-92 -47 Q-105 -132 -7 -132 Q113 -135 92 -4 L56 59 L26 24 Q2 10 -17 17 L-25 -39Z','#081420');
      path('M-89 -51 Q-63 -78 -27 -68 L-3 -47 L12 13 L-13 -12 L-27 -40Z','#374554');
      ellipse(6,33,13,19,'#ac7352');
      stroke('M-98 4 h38 l-4 28 h-26Z M-61 6 L-4 4','#03101b',6);
      stroke('M-91 10 h19 M-83 62 l23 1','#bddbe8',2);
      c.restore();
      path('M-210 15 L-292 -155 L-78 -155 L-23 15 Z','#060c14');
      stroke('M-290 -156 H-77 L-26 0','#7494ab',5);
      ellipse(-170,-71,12,14,'#558399');
      path('M183 -207 Q229 -148 156 -44 L-11 -2 L-39 -70 L72 -121 L104 -211Z','#16273b');
      path('M-11 -5 L-77 -12 L-100 -54 L-39 -70Z','#a26b51');
    });
    // Folders, scouting reports, the draft phone and its illuminated keys.
    for(let i=0;i<3;i++){
      const x=-260+205*i,z=820+i*22;
      surface(x-6,x+191,z-10,z+330,-206,'#091322');
      surface(x-3,x+187,z-6,z+328,-205,i===2?'#c17f42':'#4784a1');
      surface(x,x+182,z,z+320,-203,'#b3c6d0');
      surface(x+16,x+166,z+266,z+300,-202,'#183e5a');
      surface(x+16,x+56,z+207,z+250,-202,'#60859e');
      for(let j=0;j<10;j++)surface(x+(j<3?67:16),x+(j%3?158:132),z+237-j*21,z+242-j*21,-202,'#405e76');
    }
    surface(-180,128,1195,1440,-190,'#06111b');
    surface(-163,108,1365,1425,-189,t>3.2?'#47d5ba':'#d6a853');
    for(let i=0;i<6;i++)for(let j=0;j<4;j++){
      const x=-155+i*44,z=1208+j*36;
      surface(x,x+35,z,z+28,-187,'#4b6479');surface(x+4,x+26,z+14,z+19,-186,'#c2d9e5');
    }
    plane(403,-342,1310,()=>{
      rect(-90,-9,180,18,'#090e15');rect(-16,-108,32,106,'#090e15');
      rect(-202,-278,404,211,'#030b15');rect(-193,-268,386,188,'#112f46');
      text('GM  /  DIRECT LINE',-164,-237,22,'#a6ddff','left');
      const calling=t>1&&t<3.2;
      const signal=calling?'#ffc66a':t>=3.2?'#71f1cd':'#92b4cf';
      for(let i=-17;i<=17;i++){
        const size=calling?6+47*Math.abs(Math.cos(i*.47+t*5)*Math.cos(i*.12)):t>=3.2?6+20*Math.abs(Math.sin(i+t*10)):3;
        rect(i*9,-175-size/2,5,size,signal);
      }
      text(calling?'INCOMING CALL':t>=3.2?'LINE ACTIVE':'STANDBY',0,-115,25,signal);
    });
    plane(590,-195,1070,()=>{
      rect(-39,-94,78,94,'#091a2b');ellipse(0,-94,39,8,'#648390');ellipse(0,-94,35,6,'#0b0e18');
      ellipse(0,0,39,6,'#081322');rect(-43,-70,86,54,'#fff');
      if(brand?.naturalWidth)c.drawImage(brand,-39,-68,78,51);
    });
    plane(417,-203,950,()=>{
      ellipse(1,0,85,14,'#04111c99');
      rect(-54,-30,108,28,'#040a10');ellipse(0,-2,54,10,'#020810');
      ellipse(0,-30,54,12,'#2f4659');ellipse(0,-31,49,9,'#09121a');
      for(let x=-47;x<50;x+=7)rect(x,-19,2,12,'#364659');
      text('2027',0,-11,15,'#ddc78d');
    });
    // Over-the-shoulder GM. The handset and forearm pivot toward the ear.
    plane(narrow?-247:-265,-42,795,()=>{
      const lift=ease((t-1.42)/1.15),lean=lift*9;
      c.translate(-lean,Math.sin(t*2)*1.4);
      const jacket=grad(-250,0,238,120,'#040913','#101e30','#254461');
      path('M-92 -45 L-248 14 Q-302 36 -315 126 L-372 500 H350 L275 76 Q270 13 207 -4 L87 -48 Z',jacket);
      path('M-89 -68 L-71 -120 H68 L92 -58 L64 10 H-69Z','#9c6953');
      path('M-94 -54 L-80 -79 Q0 -49 82 -79 L100 -53 L89 2 H-88Z','#c9e1e6');
      path('M-126 -28 L-92 -62 Q0 -32 92 -62 L131 -28 L205 79 H-193Z','#18293d');
      c.save();c.translate(0,-152);c.rotate(lift*.09);
      ellipse(85,2,14,28,'#d2966e');ellipse(-87,2,13,28,'#ac755a');
      path('M-89 2 Q-120 -119 -28 -131 Q103 -150 94 -19 L79 52 L57 88 Q0 103 -54 86 L-83 50Z','#855441');
      path('M-89 10 Q-112 -40 -90 -91 Q-67 -147 6 -140 Q73 -141 96 -85 L105 -54 L91 -60 L81 16 L54 69 Q35 83 -52 70 L-79 28Z',grad(-92,-92,90,-52,'#050a11','#17202a','#353b41'));
      path('M-78 -106 Q0 -172 78 -105 Q51 -157 -17 -143 Q-58 -136 -78 -106Z','#608194');
      for(let j=0;j<10;j++)stroke('M'+(-70+j*8)+' '+(-103+j*.9)+' q70 -53 148 14',j%2?'#9acff41c':'#7c98ab21',1.3);
      for(let i=0;i<6;i++)path('M70 '+(-76+i*11)+' q10 -17 23 -20 l-3 6Z','#667a88');
      c.restore();
      const hx=258-lift*148,hy=145-lift*277;
      // Flexible handset cable, relaxed while the receiver is down.
      const cable='M'+(hx-12)+' '+(hy+61)+' C'+(hx+30)+' 330 410 312 312 156';
      stroke(cable,'#020912',6);stroke(cable,'#385166',1);
      stroke('M-238 10 Q-180 -18 -94 -48 M96 -47 L200 -6 Q260 15 259 72','#87c4e666',2);
      stroke('M-184 71 L-117 -21 L-74 -36 M102 -39 L147 -14 L197 73','#38526b',2);
      c.save();c.translate(hx,hy);c.rotate(.55*(1-lift)-.13);
      rect(-12,-78,24,164,'#060a10');
      for(const y of [-69,68]){
        panel(-23,y-23,42,48,7,grad(-20,0,20,0,'#172431','#020710','#203748'));rect(15,y-19,4,39,'#49758a');
        for(let n=-3;n<=3;n++)rect(-13,y+4*n,18,1,'#435565');
      }
      path('M-14 -40 Q-31 -28 -16 4 L-11 33 L9 65 L47 46 L39 -26 Q15 -52 -14 -40Z','#bb8162');
      for(let i=0;i<4;i++)rect(-16,-35+i*14,32,2,'#925c47');
      rect(3,47,47,23,'#dfeef5');
      c.restore();
      path('M'+hx+' '+(hy+67)+' l55 -17 L333 200 Q347 274 256 283 L165 220 Z',jacket);
      path('M-226 466 L-211 160 Q-205 106 -148 101 Q0 83 145 101 Q204 106 213 160 L225 466 Z',grad(0,90,0,450,'#304255','#0a1323','#050b15'));
      stroke('M-211 161 Q-206 111 -147 103 Q0 85 145 103 Q203 105 211 160','#6a8caa',2);
      c.setLineDash([5,4]);stroke('M-193 375 L-188 168 Q-181 125 -144 121 Q0 104 145 121 Q185 125 191 167 L196 375','#7691a285',1.3);c.setLineDash([]);
      for(let y=237;y<385;y+=47)stroke('M-185 '+y+' q184 -22 369 0','#354459',2);
      c.save();c.translate(narrow?0:-43,0);
      panel(-125,147,250,52,6,grad(-120,143,120,208,'#829db0','#344454','#88a5bc'));
      panel(-120,152,240,42,4,'#091625');
      text('GENERAL MANAGER',0,174,24,'#b7d4df');c.restore();
    });
    // Screen spill on the table and soft falloff around the camera.
    glow(w*.52,h*.36,Math.min(w,h)*.5,t>4.25?'#36e7c80e':'#66bdff09');
    const edge=c.createRadialGradient(w*.5,h*.45,w*.21,w*.5,h*.45,Math.hypot(w,h)*.58);
    edge.addColorStop(0,'transparent');edge.addColorStop(1,'#000714aa');rect(0,0,w,h,edge);
    const shade=c.createLinearGradient(0,h*.69,0,h);
    shade.addColorStop(0,'transparent');shade.addColorStop(1,'#010712ea');rect(0,h*.69,w,h*.31,shade);
    const caption=t<1.3?'Draft night  /  2027':t<3.25?'The league is calling.':t<4.3?'':'Make your pick.';
    if(call.textContent!==caption)call.textContent=caption;
    if(reduced&&brand.complete&&crest.complete)cancelAnimationFrame(frame);
  }
  frame=requestAnimationFrame(paint);
  return ()=>{cancelAnimationFrame(frame);call.textContent='';};
}
