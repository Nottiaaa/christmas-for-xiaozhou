import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
const canvas=document.getElementById('scene'), mobile=()=>innerWidth<700, reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});}catch(e){document.querySelector('#fallback').classList.add('show');throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,mobile()?1.5:1.75));renderer.setClearColor(0x04060c);renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(43,1,.1,250), rig=new THREE.Group();scene.add(rig);
let seed=58432;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}const gauss=()=>Math.sqrt(-2*Math.log(Math.max(.00001,rand())))*Math.cos(rand()*Math.PI*2);const tau=2*Math.PI;
const uniforms={uTime:{value:0},uAspect:{value:1},uOrbit:{value:0},uGlow:{value:0},uArrival:{value:0}};
const skyMat=new THREE.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`
varying vec2 vUv;uniform float uTime,uAspect,uOrbit;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<6;i++){s+=a*noise(p);p=m*p*2.03+9.5;a*=.51;}return s;}
float stars(vec2 p,float density,float softness){p*=density;vec2 id=floor(p),f=fract(p)-.5;float k=hash(id);vec2 c=vec2(hash(id+13.3),hash(id+42.))-.5;float d=length(f-c*.72);return exp(-d*d*softness)*pow(k,8.);}
void main(){vec2 uv=vUv-.5;vec2 p=vec2(uv.x*uAspect,uv.y);p.x+=uOrbit*.027;float t=uTime*.008;float x=p.x*.86+p.y*.51;float y=-p.x*.51+p.y*.86;
vec2 q=vec2(x*2.6,y*5.5);float a=fbm(q+vec2(t,3.));float b=fbm(q*2.+vec2(a*4.,-a*3.));float n=fbm(q*5.+b*2.);float lane=y+.08*sin(x*4.)+.08*(a-.5);float band=exp(-pow(lane/.22,2.));float thin=exp(-pow((lane+.025)/.075,2.));
float dust=pow(clamp(a*.75+b*.5,0.,1.),2.4)*band;float cloud=pow(clamp((n*.75+b*.6)*1.25,0.,1.),4.)*band;float dark=1.-.7*thin*smoothstep(.35,.69,fbm(q*3.+2.));
vec3 col=vec3(.011,.018,.035)+vec3(.105,.15,.24)*dust*2.2*dark+vec3(.26,.185,.145)*cloud*dark*.68;col+=vec3(.10,.15,.27)*exp(-pow((y+.19)/.14,2.))*pow(a,3.);
float s=stars(p+vec2(.1,t*.02),220.,175.)*.58+stars(p,450.,315.)*.24+stars(p,90.,235.)*.62;float sd=stars(p+2.,290.,160.)*band*1.3;col+=vec3(.68,.76,.94)*(s+sd)+vec3(.96,.76,.51)*stars(p+6.,65.,265.)*.85;
col*=1.-.42*smoothstep(.32,1.3,length(p));col+=.018*(hash(gl_FragCoord.xy+floor(uTime*8.))-.5);
gl_FragColor=vec4(col,1.);}
`});const sky=new THREE.Mesh(new THREE.PlaneGeometry(2,2),skyMat);sky.frustumCulled=false;sky.renderOrder=-100;scene.add(sky);sky.visible=false;
function makePoints(data,kind){let g=new THREE.BufferGeometry();for(const [n,size] of [['position',3],['aColor',3],['aSize',1],['aAlpha',1],['aSeed',1]])g.setAttribute(n,new THREE.Float32BufferAttribute(data[n],size));let mat=new THREE.ShaderMaterial({uniforms:{uTime:uniforms.uTime,uGlow:uniforms.uGlow,uDpr:{value:renderer.getPixelRatio()},uKind:{value:kind},uArrival:uniforms.uArrival},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`
attribute vec3 aColor;attribute float aSize,aAlpha,aSeed;uniform float uTime,uGlow,uDpr,uKind,uArrival;varying vec3 vColor;varying float vAlpha,vSeed;
void main(){vec3 p=position;float drift=sin(uTime*.45+aSeed*19.);if(uKind<2.){p.x+=.024*drift;p.z+=.024*cos(uTime*.4+aSeed*14.);p*=1.+uGlow*.09*(.2+aSeed);}vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aSize*uDpr*14./max(2.,-mv.z),.6,118.);vAlpha=aAlpha*(.83+.17*sin(uTime*(.45+aSeed)+aSeed*83.))*(1.+uGlow*.65);if(uKind<2.)vAlpha*=smoothstep(0.,.16,uArrival-(position.y+2.8)/6.7*.82);vColor=aColor;vSeed=aSeed;}
`,fragmentShader:`varying vec3 vColor;varying float vAlpha,vSeed;uniform float uKind;void main(){vec2 p=gl_PointCoord-.5;float d=length(p);float halo=exp(-d*d*(uKind==1.?14.:22.));float core=exp(-d*d*115.);float f=uKind==1.?halo*(1.-smoothstep(.28,.5,d)):core*.8+halo*.24;if(uKind==3.){float cross=(exp(-abs(p.x)*110.)*exp(-abs(p.y)*9.)+exp(-abs(p.y)*110.)*exp(-abs(p.x)*9.));f=core+halo*.35+cross*.4;}if(d>.5)discard;gl_FragColor=vec4(vColor,f*vAlpha);}`});let p=new THREE.Points(g,mat);p.frustumCulled=false;return p;}
const data=()=>({position:[],aColor:[],aSize:[],aAlpha:[],aSeed:[]});function push(d,x,y,z,c,s,a){d.position.push(x,y,z);d.aColor.push(...c);d.aSize.push(s);d.aAlpha.push(a);d.aSeed.push(rand())}
const cold=[.47,.66,1], light=[.81,.88,1], warm=[1,.72,.37], white=[1,.93,.75], mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
function spiral(t,offset=0){let a=t*tau*5.3+offset;let r=2.72*Math.pow(t,.86)*(1+.06*Math.sin(t*31));return [r*Math.cos(a),3.55-6.25*t+.12*Math.sin(a),r*Math.sin(a)];}
const dust=data(),cloud=data(),trail=data(),spark=data();
const count=mobile()?29000:53000;for(let i=0;i<count;i++){let t=Math.pow(rand(),.78),angle=t*tau*5.3+gauss()*.44+(rand()<.13?Math.PI:0);let R=2.72*Math.pow(t,.86),r=R*(.88+gauss()*.16);if(rand()<.19)r*=rand();let x=r*Math.cos(angle),z=r*Math.sin(angle),y=3.55-6.25*t+gauss()*(.055+.17*t)+.13*Math.sin(angle);let c=mix(cold,light,rand());if(rand()<.32)c=mix(warm,white,rand());let alpha=.23+rand()*.68;let sz=1.05+Math.pow(rand(),4)*2.7;push(dust,x,y,z,c,sz,alpha);}
for(let i=0;i<(mobile()?2400:4300);i++){let t=Math.pow(rand(),.82),p=spiral(t,gauss()*.39);let spread=.07+.19*t;let c=rand()<.28?mix(warm,white,.2):mix(cold,[.28,.39,.78],rand());push(cloud,p[0]+gauss()*spread,p[1]+gauss()*spread*.55,p[2]+gauss()*spread,c,10+rand()*19,.026+rand()*.038);}
for(let i=0;i<(mobile()?8000:17000);i++){let t=Math.pow(rand(),.8),r=2.72*Math.pow(t,.86)*Math.sqrt(rand()),a=rand()*tau;let y=3.55-6.25*t;let brightness=.04+Math.pow(rand(),3)*.35;push(dust,r*Math.cos(a),y,r*Math.sin(a),mix(cold,white,rand()*.65),.7+rand()*1.1,brightness);}
for(let i=0;i<11800;i++){let t=rand();let p=spiral(t,.52);let R=Math.hypot(p[0],p[2]);let a=t*tau*5.3+.52;let k=.99+gauss()*.012;push(trail,(R*k+.13*t)*Math.cos(a),p[1]+gauss()*.025,(R*k+.13*t)*Math.sin(a),mix(warm,white,rand()),1.1+rand()*1.8,.32+rand()*.67);}
for(let i=0;i<165;i++){let t=rand(),p=spiral(t,.52);push(spark,...p,white,3+Math.pow(rand(),2)*10,.6+rand()*.5);}
const tree=new THREE.Group();rig.add(tree);tree.add(makePoints(cloud,1),makePoints(dust,0));
const orbitCurve=new THREE.CatmullRomCurve3(Array.from({length:800},(_,i)=>{const t=i/799,p=spiral(t,.52);let a=t*tau*5.3+.52;return new THREE.Vector3(p[0]+.13*t*Math.cos(a),p[1],p[2]+.13*t*Math.sin(a));}));
const coreTube=new THREE.Mesh(new THREE.TubeGeometry(orbitCurve,900,.009,5,false),new THREE.MeshBasicMaterial({color:0xffdca1,transparent:true,opacity:.76,depthWrite:false,blending:THREE.AdditiveBlending}));
const haloTube=new THREE.Mesh(new THREE.TubeGeometry(orbitCurve,900,.025,5,false),new THREE.MeshBasicMaterial({color:0xffd2a0,transparent:true,opacity:.11,depthWrite:false,blending:THREE.AdditiveBlending}));
const st=data();for(let i=0;i<(mobile()?3500:6500);i++){let a=rand()*tau,r=7+rand()*31,y=(rand()-.5)*38;push(st,r*Math.cos(a),y,r*Math.sin(a)-12,rand()<.11?white:light,.55+Math.pow(rand(),7)*4,.16+rand()*.62);}let starfield=makePoints(st,2);scene.add(starfield);
const top=data();push(top,0,3.82,0,white,100,1.0);push(top,0,3.82,0,warm,52,1.0);push(top,0,3.82,0,[1,1,1],21,1.0);const topStar=makePoints(top,3);tree.add(topStar);
const arch=data();for(let i=0;i<2200;i++){let a=rand()*tau,r=3.3+gauss()*.12;push(arch,r*Math.cos(a),-2.77+gauss()*.1,r*Math.sin(a),mix(cold,warm,rand()),.5+rand(),.1+rand()*.25);}tree.add(makePoints(arch,0));

 // World-space galaxy: fixed stars, inclined galactic disk, depth-separated dust.
 const galaxy=data(), haze=data();
 for(let i=0;i<(mobile()?22000:65000);i++){
   const a=rand()*tau, r=12+Math.pow(rand(),.65)*100;
   const y=gauss()*(2+r*.055), x=r*Math.cos(a), z=r*Math.sin(a);
   const c=mix([.48,.63,.9],[1,.83,.63],rand());
   push(galaxy,x,y,z,c,.7+Math.pow(rand(),8)*6,.25+rand()*.7);
 }
 const disk=makePoints(galaxy,2);disk.rotation.set(.28,0,.48);scene.add(disk);
 for(let i=0;i<(mobile()?900:2200);i++){
   const x=(rand()-.5)*160,z=(rand()-.5)*140,y=gauss()*3;
   const lane=Math.sin(x*.09+z*.05)*2;
   if(Math.abs(y-lane)<.9)continue;
   push(haze,x,y,z,mix([.22,.30,.46],[.54,.37,.24],rand()),35+rand()*65,.009+rand()*.024);
 }
 const nebula=makePoints(haze,1);nebula.rotation.copy(disk.rotation);nebula.material.uniforms.uArrival={value:1};scene.add(nebula);
 const path=new THREE.CatmullRomCurve3([
 new THREE.Vector3(-7,3,42),new THREE.Vector3(-3,1,35),new THREE.Vector3(3,-1,29),
 new THREE.Vector3(5,2,22),new THREE.Vector3(-4,3,15),new THREE.Vector3(-5,-1,8),
 new THREE.Vector3(-2,-3,3),new THREE.Vector3(...spiral(1,.52)),
 ...Array.from({length:180},(_,i)=>new THREE.Vector3(...spiral(1-(i+1)/180,.52))),
 new THREE.Vector3(0,3.82,0)
 ]);
 const N=1500, W=5, positions=new Float32Array((N+1)*W*3), uv=new Float32Array((N+1)*W*2), indices=[];
 const framesPath=path.computeFrenetFrames(N,false);
 for(let i=0;i<=N;i++){
 const p=path.getPointAt(i/N), n=framesPath.normals[i], b=framesPath.binormals[i];
 const twist=i*.026, width=.055+.025*Math.sin(i*.013);
 for(let j=0;j<W;j++){
 const v=j/(W-1)*2-1,k=i*W+j, off=v*width;
 positions.set([p.x+off*(n.x*Math.cos(twist)+b.x*Math.sin(twist)),p.y+off*(n.y*Math.cos(twist)+b.y*Math.sin(twist)),p.z+off*(n.z*Math.cos(twist)+b.z*Math.sin(twist))],k*3);
 uv.set([i/N,j/(W-1)],k*2);
 if(i<N&&j<W-1)indices.push(k,k+W,k+1,k+1,k+W,k+W+1);
 }}
 const ribbonGeo=new THREE.BufferGeometry();ribbonGeo.setAttribute('position',new THREE.BufferAttribute(positions,3));ribbonGeo.setAttribute('uv',new THREE.BufferAttribute(uv,2));ribbonGeo.setIndex(indices);
 const ribbonMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{head:{value:.035},clock:uniforms.uTime},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 v;uniform float head,clock;void main(){float edge=sin(v.y*3.14159);float strands=.55+.45*cos(v.y*32.+sin(v.x*90.-clock)*1.4);float reveal=1.-smoothstep(head-.008,head,v.x);float tail=smoothstep(0.,.04,v.x)*mix(.18,1.,smoothstep(head-.24,head,v.x));gl_FragColor=vec4(mix(vec3(.72,.38,.12),vec3(1.,.94,.76),edge),edge*strands*reveal*tail*.85);}`});
 const ribbon=new THREE.Mesh(ribbonGeo,ribbonMat);ribbon.frustumCulled=false;scene.add(ribbon);
 const flight=new THREE.CatmullRomCurve3([new THREE.Vector3(0,2,49),new THREE.Vector3(-2,1,39),new THREE.Vector3(3,2,31),new THREE.Vector3(7,3,23),new THREE.Vector3(2,2,16),new THREE.Vector3(-7,1,14),new THREE.Vector3(-3,1,16),new THREE.Vector3(0,0,16)]);
 const look=new THREE.Vector3();
 
let yaw=.06,targetYaw=.06,pitch=0,targetPitch=0,zoom=1,targetZoom=1,paused=reduced,drag=false,lastX=0,lastY=0,moved=false,pointers=new Map(),lastPinch=0,glow=0;
function size(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.fov=mobile()?54:44;camera.updateProjectionMatrix();uniforms.uAspect.value=w/h;rig.position.set(0,mobile()?1.0:.45,0);camera.position.set(0,0,mobile()?16:14.5);}
window.addEventListener('resize',size);size();
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);drag=true;lastX=e.clientX;lastY=e.clientY;moved=false;if(pointers.size===2){let [a,b]=[...pointers.values()];lastPinch=Math.hypot(a[0]-b[0],a[1]-b[1]);moved=true;}});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){let [a,b]=[...pointers.values()];let d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(lastPinch)targetZoom=THREE.MathUtils.clamp(targetZoom*d/lastPinch,.68,1.45);lastPinch=d;moved=true;return;}let dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>2)moved=true;targetYaw+=dx*.007;targetPitch=THREE.MathUtils.clamp(targetPitch+dy*.003,-.32,.35);lastX=e.clientX;lastY=e.clientY;});
function tap(e){const v=new THREE.Vector3(0,3.82,0);tree.localToWorld(v);v.project(camera);if(journey>=16&&Math.hypot((v.x-(e.clientX/innerWidth*2-1))*innerWidth/2,(v.y-(-e.clientY/innerHeight*2+1))*innerHeight/2)<48)glow=.35;}
canvas.addEventListener('pointerup',e=>{if(!moved&&pointers.size===1)tap(e);pointers.delete(e.pointerId);drag=pointers.size>0;lastPinch=0;if(drag){let p=[...pointers.values()][0];lastX=p[0];lastY=p[1];}});canvas.addEventListener('pointercancel',()=>{pointers.clear();drag=false;lastPinch=0});
canvas.addEventListener('wheel',e=>{e.preventDefault();targetZoom=THREE.MathUtils.clamp(targetZoom*Math.exp(-e.deltaY*.001),.68,1.45)},{passive:false});
const modal=document.querySelector('#dialog'),content=document.querySelector('#dialog-content');let previousFocus;function openDialog(html){previousFocus=document.activeElement;content.innerHTML=html;modal.classList.add('open');modal.querySelector('.close').focus();}function closeDialog(){modal.classList.remove('open');previousFocus?.focus();}modal.querySelector('.close').onclick=closeDialog;modal.onclick=e=>{if(e.target===modal)closeDialog()};document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDialog();if(modal.classList.contains('open'))return;if(e.key==='ArrowLeft')targetYaw-=.18;if(e.key==='ArrowRight')targetYaw+=.18;});
let timer;function toast(t){let n=document.querySelector('#notice');n.textContent=t;n.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>n.classList.remove('show'),2200);}
function wish(){glow=1;openDialog('<h2>小周，圣诞快乐。</h2><p>宇宙那么大，今天这片银河只为你亮起。</p><p style="color:#d8c199">Merry Christmas, Xiaozhou. ✧</p><button id="return-stars">回到银河</button>');document.querySelector('#return-stars').onclick=closeDialog;}document.querySelector('#wish').onclick=wish;
let motion=document.querySelector('#motion');function setMotion(){motion.textContent=paused?'继续旋转':'暂停旋转';motion.setAttribute('aria-pressed',String(paused));}motion.onclick=()=>{paused=!paused;setMotion()};setMotion();
const ring=new THREE.Group();scene.add(ring);const orbitDust=data();for(let i=0;i<(mobile()?1800:4200);i++){let a=rand()*tau,r=5.5+gauss()*.65;push(orbitDust,r*Math.cos(a),gauss()*.16,r*Math.sin(a),mix(cold,warm,rand()),.7+rand()*2,.08+rand()*.35);}ring.add(makePoints(orbitDust,2));ring.rotation.set(.45,0,-.24);ring.position.y=-1.6;let started=false;function begin(){started=true;}document.addEventListener('pointerup',begin,{once:true,capture:true});document.addEventListener('keydown',begin,{once:true,capture:true});let last=performance.now(),elapsed=0,journey=0,frames=0;
function animate(now){
 requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.05);last=now;
 if(!paused){elapsed+=dt;if(started)journey+=dt;}
 uniforms.uTime.value=elapsed;
 const t=reduced?30:journey, travel=THREE.MathUtils.smoothstep(t,0,15), arrival=THREE.MathUtils.smoothstep(t,13,25);
 uniforms.uArrival.value=arrival;tree.visible=t>=13;topStar.visible=t>=25;
 ribbonMat.uniforms.head.value=.035+.965*THREE.MathUtils.smoothstep(t,0,25);
 const pos=flight.getPointAt(THREE.MathUtils.smoothstep(t,0,28));camera.position.copy(pos);
 if(mobile())camera.position.z+=2*THREE.MathUtils.smoothstep(t,15,28);
 const lead=path.getPointAt(Math.min(1,ribbonMat.uniforms.head.value+.035));
 look.copy(lead).lerp(new THREE.Vector3(0,.45,0),THREE.MathUtils.smoothstep(t,10,22));
 camera.lookAt(look);
 if(t>=28){yaw+=(targetYaw-yaw)*.07;pitch+=(targetPitch-pitch)*.08;zoom+=(targetZoom-zoom)*.08;camera.position.set(Math.sin(yaw)*16/zoom,pitch*12,Math.cos(yaw)*16/zoom+(mobile()?2:0));camera.lookAt(0,.45,0);}
 rig.position.set(0,0,0);ring.visible=false;glow=Math.max(0,glow-dt*.35);uniforms.uGlow.value=glow;
 document.body.classList.toggle('arrived',t>=28);renderer.render(scene,camera);
 if(++frames===4){document.body.dataset.ready='true';document.body.dataset.particles=String(count);}
}
requestAnimationFrame(animate);canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('渲染已暂停，请刷新页面重试');});