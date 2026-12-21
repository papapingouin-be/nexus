
/* GLB 2.0 viewer, WebGL2; no remote assets. */
function createStudio(canvas,b64){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL2 indisponible');
 const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),dv=new DataView(b.buffer),jl=dv.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(b.subarray(20,20+jl))),offset=20+jl+8;
 const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
 function mul(a,b){let c=Array(16).fill(0);for(let i=0;i<4;i++)for(let k=0;k<4;k++)for(let l=0;l<4;l++)c[i*4+k]+=a[l*4+k]*b[i*4+l];return c}
 function tr(x,y,z){let a=I();a[12]=x;a[13]=y;a[14]=z;return a}
 function quat([x,y,z,w]){return [1-2*y*y-2*z*z,2*x*y+2*z*w,2*x*z-2*y*w,0,2*x*y-2*z*w,1-2*x*x-2*z*z,2*y*z+2*x*w,0,2*x*z+2*y*w,2*y*z-2*x*w,1-2*x*x-2*y*y,0,0,0,0,1]}
 function ry(v){return quat([0,Math.sin(v/2),0,Math.cos(v/2)])}function rx(v){return quat([Math.sin(v/2),0,0,Math.cos(v/2)])}
 function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}

 const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,`#version 300 es
 in vec3 pos;in vec3 norm;uniform mat4 model;uniform vec3 rt,up,eye;uniform vec2 size;uniform vec2 offset2;out vec3 n;out float y;
 void main(){vec3 v=(model*vec4(pos,1)).xyz;y=v.y;v.y-=.022;n=mat3(model)*norm;gl_Position=vec4(vec2(dot(v,rt),dot(v,up))*size+offset2,-dot(v,eye)*4.,1.);}`));
 gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;in vec3 n;in float y;uniform vec3 color,eye;uniform vec2 surface;out vec4 outColor;
 void main(){vec3 N=normalize(n);if(dot(N,eye)<0.) N=-N;
 vec3 k=normalize(vec3(-.25,.84,-.63)),b=normalize(vec3(.6,.5,.75));
 float metal=surface.x,rough=surface.y;
 vec3 C=color*(.30+.7*max(dot(N,k),0.)+.19*max(N.y,0.))*(.65+.35*smoothstep(0.,.04,y));
 C+=vec3(.22,.6,1.)*pow(max(dot(b,N),0.),3.)*.28;
 vec3 refl=reflect(-eye,N);
 C+=vec3(.88,.96,1.)*(.018+metal*.45)*pow(max(0.,1.-abs(refl.y-.53)),7.);
 C+=vec3(.44,.81,.97)*pow(1.-clamp(dot(N,eye),0.,1.),4.)*.28;
 C+=vec3(1.,.94,.76)*pow(max(dot(N,normalize(eye+k)),0.),max(10.,130.*(1.-rough)))*(.25+.55*metal);
 C+=vec3(.16,.88,.92)*pow(max(dot(N,normalize(eye+b)),0.),36.)*.48;
 outColor=vec4(pow(max(C,vec3(0)),vec3(.49)),1.);}`));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 gl.useProgram(p);let pos=gl.getAttribLocation(p,'pos'),norm=gl.getAttribLocation(p,'norm'),model=gl.getUniformLocation(p,'model'),color=gl.getUniformLocation(p,'color'),aspect=gl.getUniformLocation(p,'aspect');
 function accessor(i){let a=j.accessors[i],v=j.bufferViews[a.bufferView],start=offset+(v.byteOffset||0)+(a.byteOffset||0),n=a.count*(a.type==='VEC3'?3:1),T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType];return {data:new T(b.buffer.slice(start,start+n*T.BYTES_PER_ELEMENT)),type:a.componentType,count:a.count}}
 function buf(target,data){let v=gl.createBuffer();gl.bindBuffer(target,v);gl.bufferData(target,data,gl.STATIC_DRAW);return v}
 const meshes=j.meshes.map(m=>m.primitives.map(a=>{let pi=accessor(a.attributes.POSITION),no=accessor(a.attributes.NORMAL),ix=accessor(a.indices);return {p:buf(gl.ARRAY_BUFFER,pi.data),n:buf(gl.ARRAY_BUFFER,no.data),i:buf(gl.ELEMENT_ARRAY_BUFFER,ix.data),count:ix.count,type:ix.type,surface:[j.materials[a.material].pbrMetallicRoughness.metallicFactor,j.materials[a.material].pbrMetallicRoughness.roughnessFactor],col:j.materials[a.material]?.pbrMetallicRoughness?.baseColorFactor?.slice(0,3)||[.7,.7,.7]}}));
 function draw(index,parent,f){let n=j.nodes[index],t=n.translation||[0,0,0],m=mul(tr(...t),quat(n.rotation||[0,0,0,1]));if(n.name==='RobotSuiveur')m=mul(m,ry(f.h*.25));if(/^steer_[LR]$/.test(n.name))m=mul(m,ry(-f.angle));if(/^(front|rear)_wheel_[LR]$/.test(n.name))m=mul(m,rx(-f.roll));if(n.name==='steering_rack')m=mul(m,tr(f.angle*.018,0,0));m=mul(parent,m);
 if(n.mesh!==undefined){gl.uniformMatrix4fv(model,false,m);for(let a of meshes[n.mesh]){gl.uniform3fv(color,a.col);gl.uniform2fv(gl.getUniformLocation(p,'surface'),a.surface);gl.bindBuffer(gl.ARRAY_BUFFER,a.p);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(pos);gl.bindBuffer(gl.ARRAY_BUFFER,a.n);gl.vertexAttribPointer(norm,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(norm);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,a.i);gl.drawElements(gl.TRIANGLES,a.count,a.type,0)}}for(let child of n.children||[])draw(child,m,f)}

 return function render(axes,sc,dx,dy,w,h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.useProgram(p);
 ['rt','up','eye'].forEach((name,i)=>gl.uniform3fv(gl.getUniformLocation(p,name),axes[i]));
 gl.uniform2f(gl.getUniformLocation(p,'size'),sc*2/w,sc*2/h);gl.uniform2f(gl.getUniformLocation(p,'offset2'),dx,dy);
 for(let idx of j.scenes[j.scene||0].nodes)draw(idx,I(),{h:0,angle:0,roll:0})}
}
function softwareStudio(canvas,b64){
 const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),dv=new DataView(b.buffer),jl=dv.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(b.subarray(20,20+jl))),offset=20+jl+8;
 const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
 function mul(a,b){let c=Array(16).fill(0);for(let i=0;i<4;i++)for(let k=0;k<4;k++)for(let l=0;l<4;l++)c[i*4+k]+=a[l*4+k]*b[i*4+l];return c}
 function tr(x,y,z){let a=I();a[12]=x;a[13]=y;a[14]=z;return a}
 function quat([x,y,z,w]){return [1-2*y*y-2*z*z,2*x*y+2*z*w,2*x*z-2*y*w,0,2*x*y-2*z*w,1-2*x*x-2*z*z,2*y*z+2*x*w,0,2*x*z+2*y*w,2*y*z-2*x*w,1-2*x*x-2*y*y,0,0,0,0,1]}
 function ry(v){return quat([0,Math.sin(v/2),0,Math.cos(v/2)])}function rx(v){return quat([Math.sin(v/2),0,0,Math.cos(v/2)])}
 function accessor(i){let a=j.accessors[i],v=j.bufferViews[a.bufferView],start=offset+(v.byteOffset||0)+(a.byteOffset||0),n=a.count*(a.type==='VEC3'?3:1),T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType];return {data:new T(b.buffer.slice(start,start+n*T.BYTES_PER_ELEMENT)),type:a.componentType,count:a.count}}
 // Le même GLB reste manipulable si le navigateur n’expose pas WebGL.
 const ctx=canvas.getContext('2d'),parts=[];
 function collect(id,parent){
  let node=j.nodes[id],mat=mul(parent,mul(tr(...(node.translation||[0,0,0])),quat(node.rotation||[0,0,0,1])));
  if(node.mesh!==undefined) for(let part of j.meshes[node.mesh].primitives){
   let positions=accessor(part.attributes.POSITION).data,normals=accessor(part.attributes.NORMAL).data,
   indices=accessor(part.indices).data,material=j.materials[part.material].pbrMetallicRoughness,albedo=material.baseColorFactor,amount=material.metallicFactor,
   len=positions.length,uv=new Float32Array(len),light=new Float32Array(len/3);
   for(let source of [positions,normals]){
    let add=source===positions?1:0;
    for(let i=0;i<len;i+=3){
     let x=source[i],y=source[i+1],z=source[i+2];
     for(let k=0;k<3;k++)source[i+k]=x*mat[k]+y*mat[k+4]+z*mat[k+8]+add*mat[k+12]
    }
   }
   parts.push({positions,normals,indices,albedo,amount,uv,light})
  }
  for(let child of node.children||[])collect(child,mat)
 }
 for(let root of j.scenes[j.scene||0].nodes)collect(root,I());
 let img,depth;
 return function render([r,u,eye],sc,dx,dy,w,h){
  let k=Math.min(1.45,Math.sqrt(2350000/(w*h)));sc*=k;w=Math.ceil(w*k);h=Math.ceil(h*k);
  if(!img||w!==img.width||h!==img.height){canvas.width=w;canvas.height=h;img=ctx.createImageData(w,h);depth=new Float32Array(w*h)}
  let pixels=img.data;pixels.fill(0);depth.fill(-10);
  for(let {positions:p,normals:n,indices:ix,albedo:rgb,amount,uv:q,light:l} of parts){
   for(let i=0;i<p.length;i+=3){
    let x=p[i],y=p[i+1]-.022,z=p[i+2];
    q[i]=(1+dx)*w/2+sc*(x*r[0]+y*r[1]+z*r[2]);
    q[i+1]=(1-dy)*h/2-sc*(x*u[0]+y*u[1]+z*u[2]);q[i+2]=x*eye[0]+y*eye[1]+z*eye[2];
    let d=n[i]*eye[0]+n[i+1]*eye[1]+n[i+2]*eye[2],f=d<0?-1:1;
    let sun=Math.max(0,f*(-.23*n[i]+.77*n[i+1]-.58*n[i+2])),side=Math.max(0,f*(.65*n[i]+.49*n[i+1]+.58*n[i+2]));
    l[i/3]=(.32+.74*sun+.24*side+.15*Math.max(0,f*n[i+1]))*(.69+.31*cl(p[i+1]/.04,0,1))+.7*amount*Math.pow(Math.max(0,1-Math.abs(2*d*n[i+1]-eye[1]-.51)),9)
   }
   let [red,green,blue]=rgb,shine=.012+.017*amount;
   for(let t=0;t<ix.length;t+=3){
    let ia=ix[t],ib=ix[t+1],ic=ix[t+2],a=3*ia,b=3*ib,c=3*ic,
    x0=q[a],y0=q[a+1],x1=q[b],y1=q[b+1],x2=q[c],y2=q[c+1],bx=x1-x0,by=y1-y0,cx=x2-x0,cy=y2-y0,
    area=bx*cy-cx*by;
    if(Math.abs(area)<.00001)continue;
    let startX=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),endX=Math.min(w-1,Math.floor(Math.max(x0,x1,x2))),
    startY=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),endY=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)));
    for(let y=startY;y<=endY;y++){
     for(let x=startX;x<=endX;x++){
      let beta=((x-x0)*cy-(y-y0)*cx)/area,gamma=((y-y0)*bx-(x-x0)*by)/area,alpha=1-beta-gamma;
      if(beta<0||gamma<0||alpha<0)continue;
      let pos=y*w+x,z=alpha*q[a+2]+beta*q[b+2]+gamma*q[c+2];if(z<=depth[pos])continue;
      depth[pos]=z;let val=alpha*l[ia]+beta*l[ib]+gamma*l[ic],spec=shine*val*val*val;
      pos*=4;pixels[pos]=255*Math.sqrt(red*val+spec*.7);pixels[pos+1]=255*Math.sqrt(green*val+spec);pixels[pos+2]=255*Math.sqrt(blue*val+spec*1.35);pixels[pos+3]=255
     }
    }
   }
  }
  ctx.putImageData(img,0,0)
 }
}
function initStudio(){
 const area=$('studio'),cn=$('model'),bg=$('floor'),over=$('leaders'),dots=$('marks'),tau=2*Math.PI;
 let yaw=1.02,tilt=.60,zoom=1,glDraw,rot=null,guide=true;
 try{glDraw=createStudio(cn,asset)}catch(e){try{glDraw=softwareStudio(cn,asset)}catch(f){$('modelFallback').hidden=false;dots.hidden=true;area.querySelectorAll('button').forEach(b=>b.disabled=true);return}}
 const {sin,cos}=Math,axis=(point,dir)=>point[0]*dir[0]+point[1]*dir[1]+point[2]*dir[2];
 function redraw(){
 let W=cn.clientWidth,H=cn.clientHeight;if(!W||!H)return;
 let dpr=Math.min(2,devicePixelRatio||1),w=Math.round(W*dpr),h=Math.round(H*dpr);
 let R=[-cos(yaw),0,sin(yaw)],U=[sin(yaw)*sin(tilt),cos(tilt),cos(yaw)*sin(tilt)],E=[-sin(yaw)*cos(tilt),sin(tilt),-cos(yaw)*cos(tilt)];
 let sc=Math.min(W/(W<590?.254:.346),(H-110)/(.154+.05*sin(tilt)))*zoom,xx=W*.5,yy=H*.49;
 const project=(x,y,z)=>{let v=[x,y-.022,z];return [xx+sc*axis(v,R),yy-sc*axis(v,U)]};
 glDraw([R,U,E],sc*dpr,0,.02,w,h);
 for(let elem of [bg,over]){elem.width=w;elem.height=h;elem.getContext('2d').scale(dpr,dpr)}
 let g=bg.getContext('2d'),front=over.getContext('2d');
 function line(a,b,color,lw=1){g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=color;g.lineWidth=lw;g.stroke()}
 for(let i=-42;i<=42;i++){let p=i*.012,col=i%5?'#5ea5cc1c':'#64cce82b';line(project(p,0,-.7),project(p,0,.7),col,.7);line(project(-.7,0,p),project(.7,0,p),col,.7)}
 let cc=project(0,0,0),radius=sc*.122;
 function ring(r,start,end,color,lineW){g.beginPath();g.ellipse(cc[0],cc[1],r,r*Math.max(.065,sin(tilt)),0,start,end);g.strokeStyle=color;g.lineWidth=lineW;g.stroke()}
 ring(radius,0,tau,'#4890aa80',.8);ring(radius*.945,0,tau,'#478eae4a',1);
 for(let off of [.06,Math.PI+.06]){g.shadowColor='#14f5d6';g.shadowBlur=10;ring(radius,off,off+.66,'#4bf2da',2);g.shadowBlur=0;ring(radius,off+1.6,off+2.42,'#4fa3bd',1.3)}
 for(let i=0;i<120;i++){let a=tau*i/120;line([cc[0]+radius*1.018*cos(a),cc[1]+radius*1.018*sin(a)*sin(tilt)],[cc[0]+radius*(i%5?1.029:1.05)*cos(a),cc[1]+radius*(i%5?1.029:1.05)*sin(a)*sin(tilt)],i%5?'#62b6d266':'#65cde8a3',1)}
 g.save();g.setTransform(dpr*R[0]*sc,-dpr*U[0]*sc,dpr*R[2]*sc,-dpr*U[2]*sc,dpr*cc[0],dpr*cc[1]);
 function shadow(x,z,rx,rz,a){g.save();g.translate(x,z);g.scale(rx,rz);let s=g.createRadialGradient(0,0,0,0,0,1);s.addColorStop(0,'rgba(0,3,7,'+a+')');s.addColorStop(.64,'rgba(0,3,7,'+a*.78+')');s.addColorStop(1,'#0000');g.fillStyle=s;g.fillRect(-1,-1,2,2);g.restore()}
 shadow(.007,.005,.075,.119,.92);for(let x of [-.049,.049])for(let z of[-.047,.056])shadow(x,z,.013,.024,1);g.restore();
 for(let [id,vec,dir,level] of [['pinL',[0,.006,-.07],-1,1],['pinS',[-.021,.04,-.048],-1,-1],['pinM',[-.01,.036,.056],1,-1]]){
 let el=$(id),[px,py]=project(...vec);el.hidden=!guide||W<565||tilt<.22||zoom>1.3||Math.abs(yaw-1.02)>.88;
 if(el.hidden)continue;
 let x=dir<0?W*.066:W*.934-el.offsetWidth,y=yy+level*Math.min(sc*.065,H*.255)-14;
 let ax=x+(dir<0?el.offsetWidth:0),ay=y+el.offsetHeight/2;
 el.style.left=x+'px';el.style.top=y+'px';front.strokeStyle='#80e5ddc9';front.lineWidth=1;front.beginPath();front.moveTo(px,py);front.lineTo(px+dir*Math.min(Math.abs(ay-py),Math.abs(px-ax)*.6),ay);front.lineTo(ax,ay);front.stroke();front.beginPath();front.arc(px,py,6,0,tau);front.fillStyle='#07303ad9';front.fill();front.stroke();front.beginPath();front.arc(px,py,2.4,0,tau);front.fillStyle='#6bffdf';front.fill()}
 }
 function activate(id){for(let n of ['angle','plan','profile'])$(n).setAttribute('aria-pressed',String(n===id))}
 function pose(id){yaw=id==='angle'?1.02:Math.PI/2;tilt=id==='plan'?Math.PI/2:id==='profile'?.11:.60;zoom=1;activate(id);redraw()}
 for(let id of ['angle','plan','profile'])$(id).onclick=()=>pose(id);
 $('home3d').onclick=()=>pose('angle');$('annotations').onclick=()=>{$('annotations').setAttribute('aria-pressed',String(guide=!guide));redraw()};
 function magnify(step){zoom=cl(zoom+step,.65,1.8);redraw()}
 $('more').onclick=()=>magnify(.13);$('less').onclick=()=>magnify(-.13);cn.onwheel=e=>{e.preventDefault();magnify(-Math.sign(e.deltaY)*.08)};
 cn.onpointerdown=e=>{cn.setPointerCapture(e.pointerId);rot=[e.clientX,e.clientY,yaw,tilt]};cn.onpointermove=e=>{if(!rot)return;activate('');yaw=rot[2]+(rot[0]-e.clientX)*.009;tilt=cl(rot[3]+(e.clientY-rot[1])*.007,.07,Math.PI/2);redraw()};cn.onlostpointercapture=()=>rot=null;
 $('expand').onclick=()=>{let on=area.classList.toggle('big');$('expand').title=on?'Réduire le modèle':'Agrandir le modèle';$('expand').setAttribute('aria-pressed',String(on))};
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&area.classList.contains('big'))$('expand').click()});
 new ResizeObserver(redraw).observe(area);document.fonts.ready.then(redraw);redraw()
}

;(()=>{
const all=(s,root=document)=>Array.from(root.querySelectorAll(s)),press=(b,v)=>b.setAttribute('aria-pressed',String(!!v)),listen=(id,fn)=>$(id).addEventListener('click',fn),plain=(id,s)=>$(id).textContent=s;
let page='Robot',visual='both',cam='overview',activeTab='body',confirmFn=null,pending=false,explicit=false,clipName='',historyList=[],chosen=null,serial=0,comparison=null,codeOpen=false,index=0,notes=''; 
const pages={Robot:'Robot',Designer:'Circuit',Manual:'Pilotage',Blocks:'Blockly',Train:'Entraînement',Data:'Analyse'};
const displayPrefs={Manual:'both',Blocks:'both',Train:'2d',Data:'2d'},cameraPrefs={Manual:'follow',Blocks:'follow',Train:'overview',Data:'overview'};
let direct=null;
const evaluateV6=evaluateProgram;
evaluateProgram=(program,robot)=>evaluateV6(mode==='program'&&direct?direct:program,robot);
const native={};for(const id of ['apply','applyCircuit','train','runProgram','runBefore','runPolicy','transferPolicy','demoPolicy','sendProgram','estop','restart','record','captureStop','replay','demoData','manualStop','tiltOff','resetBlocks'])native[id]=$(id).onclick;
const styler=el=>{el.style.setProperty('--pct',(100*(+el.value-Number(el.min))/(Number(el.max)-Number(el.min)||1))+'%')};
function ask(title,note,fn,yes='Continuer'){$('qtitle').textContent=title;$('qtext').textContent=note;plain('accept',yes);confirmFn=fn;$('question').showModal()}
$('cancel').onclick=()=>$('question').close();$('accept').onclick=()=>{$('question').close();confirmFn?.()};$('help').onclick=()=>$('guide').showModal();$('shut').onclick=()=>$('guide').close();
all('[data-file]').forEach(btn=>btn.onclick=()=>{let file=$(btn.dataset.file);file.value='';file.click()});
function fit(canvas){
 let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return null;let k=Math.min(devicePixelRatio||1,2);
 canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);let g=canvas.getContext('2d');g.scale(k,k);return {g,w,h}
}
function course(){
 let o=fit($('minimap'));if(!o)return;let {g,w,h}=o,T=R.track,sc=Math.min((w-26)/T.width,(h-20)/T.height),dx=(w-T.width*sc)/2,dy=(h-T.height*sc)/2;
 g.fillStyle='#1f3a49';for(let i=4;i<w;i+=10)for(let k=4;k<h;k+=10)g.fillRect(i,k,1,1);
 let draw=(col,size)=>{g.beginPath();T.pts.forEach(({x,y},i)=>g[i?'lineTo':'moveTo'](dx+x*sc,dy+y*sc));g.closePath();g.strokeStyle=col;g.lineWidth=size;g.lineJoin='round';g.stroke()};
 draw('#1a4851',5);draw('#54e2d3',1.8);
 let v=T.at(T.startDist);g.fillStyle='#f7c470';g.beginPath();g.arc(dx+sc*v.x,dy+sc*v.y,3,0,Math.PI*2);g.fill();
 plain('courseName',T.meta.id==='legacy'?'Boucle classique':'Circuit personnalisé');plain('courseInfo',fmt(T.len)+' m  ·  '+Math.round(T.width*1000)+' × '+Math.round(T.height*1000)+' mm')
}
function net(){
 let o=fit($('network'));if(!o)return;let{g,w,h}=o,N=+$('param_mode').value*(1+ +$('param_history').value)+2,counts=[N,+$('param_hidden').value,9],colors=['#54edd1','#70a7fa','#ffbd65'],last=[];
 plain('netInfo',N+' entrées → '+counts[1]+' neurones → 9 actions. Le PPO estime aussi la valeur de l’état.');
 counts.forEach((v,i)=>{let n=Math.min(11,Math.max(1,v)),a=[];for(let j=0;j<n;j++){let x=25+(w-50)*i/2,y=13+(h-44)*(j+.5)/n;a.push([x,y]);for(let p of last){g.beginPath();g.moveTo(...p);g.lineTo(x,y);g.strokeStyle='#699cc437';g.lineWidth=.85;g.stroke()}}g.fillStyle=colors[i];for(let p of a){g.beginPath();g.arc(...p,3.2,0,Math.PI*2);g.fill()}g.textAlign='center';g.font='11px Code';g.fillText(v,25+(w-50)*i/2,h-9);last=a})
}
function tab(key){
 activeTab=key;all('[data-cfg]').forEach(x=>x.hidden=x.dataset.cfg!==key);all('#cfgTabs [data-tab]').forEach(x=>press(x,x.dataset.tab===key));
 $('inspector').querySelector('.scroll').scrollTop=0;net()
}
all('[data-tab]').forEach(x=>x.onclick=()=>{tab(x.dataset.tab);if(x.classList.contains('hot')){if($('studio').classList.contains('big'))$('expand').click();let id=({pinS:'maxSteer',pinM:'maxSpeed',pinL:'sensorGap'})[x.id];$('param_'+id).focus()}});
const where={dimensions:['wheelbase','track','wheel'],drive:['maxSpeed','maxSteer'],spring:['spring','damping'],sensing:['sensorGap','sensorAhead','noise'],wheel:['marks'],widthLine:['lineWidth'],neural:['history','hidden','seed']},titles={wheel:'Diamètre des roues',track:'Voie',sensorGap:'Écart entre les LDR',sensorAhead:'Avance sur l’essieu',noise:'Bruit de mesure',spring:'Raideur relative',damping:'Amortissement',marks:'Repères par tour',history:'Historique des mesures',hidden:'Neurones cachés',seed:'Graine',maxSpeed:'Vitesse maximale',maxSteer:'Angle de braquage',lineWidth:'Largeur de ligne'};
$('sensing').append($('param_mode').parentElement);
$('param_lineWidth').title='Modifier le trait dans Circuit';
$('param_mode').options[0].text='2 LDR de ligne';
$('param_mode').options[1].text='2 LDR de ligne + vitesse de roue';
let cfgCheck=$('cfgState').innerHTML;
function changed(){return +$('param_mode').value!==c.mode||defs.some(([k,,,a,,,m])=>!$('param_'+k).value||Math.abs(+$('param_'+k).value*m-c[k])>.00000001)}
function mark(){
 pending=changed();$('apply').disabled=!pending||running;if(pending)plain('cfgState','Modifications en attente');else $('cfgState').innerHTML=cfgCheck;
 for(let [k] of defs){let range=$('slide_'+k);if(range){range.value=$('param_'+k).value;styler(range)}}net()
}
$('param_mode').onchange=mark;
for(let [k,name,def,min,max,step,m] of defs){
 let el=$('param_'+k),label=el.parentElement;let target=$(Object.keys(where).find(g=>where[g].includes(k)));
 let unit=m===.001?'mm':k==='maxSpeed'?'m/s':k==='maxSteer'?'°':'';
 let line=document.createElement('div');line.className='param';line.innerHTML='<div class="spaced"><label for="'+el.id+'">'+(titles[k]||name)+'</label><span class="valuebox"></span></div>';
 let box=line.querySelector('.valuebox');box.append(el);if(unit)box.append(unit);label.remove();
 if(k!=='seed'&&k!=='lineWidth'){let r=document.createElement('input');r.type='range';r.min=min;r.max=max;r.step=step;r.value=el.value;r.id='slide_'+k;r.setAttribute('aria-label',titles[k]||name);r.oninput=()=>{el.value=r.value;mark()};line.append(r)}
 el.oninput=mark;el.onchange=()=>{el.value=cl(el.value===''?def:step===1?Math.round(+el.value):+el.value,min,max);mark()};target.append(line)
}
$('resetConfig').onclick=()=>{for(const [k,,v] of defs)if(k!=='lineWidth')$('param_'+k).value=v;$('param_mode').value=2;mark();status('Valeurs par défaut dans les champs. Appliquer pour les utiliser.')};
function discard(){for(let [k,,,,,,m] of defs)$('param_'+k).value=Number((c[k]/m).toFixed(7));$('param_mode').value=c.mode;mark()}
const valuable=()=>Object.values(modelStore).some(m=>m.history.length>1)||!!esp.policy||!!esp.program;
function resetGuard(fn,note){if(valuable()||running)ask('Réinitialiser les modèles ?',note+' Exporte les poids à garder avant de continuer.',fn,'Appliquer');else fn()}
function syncPolicy(label=''){if(label)notes=label;if(!esp.policy)notes='';plain('policyInfo',esp.policy?'ESP virtuel · '+(notes||esp.policy.algorithm):'Aucun poids transféré.');$('runPolicy').disabled=!esp.policy}
$('apply').onclick=()=>resetGuard(()=>{finish();native.apply();discard();syncPolicy();status('Configuration appliquée')},'Modifier les paramètres réinitialise les modèles et les transferts virtuels.');
function sameCircuit(payload){
 return payload.geometry.meta.id===R.track.meta.id&&Math.abs(payload.design.line/1000-c.lineWidth)<1e-8
}
function showDraft(){
 if(page!=='Designer')return;
 try{
  let same=sameCircuit(CircuitDesigner.payload());
  plain('designerActive',same?'Circuit actif':'Brouillon · piste active inchangée');
  $('applyCircuit').lastChild.textContent=same?' Piloter sur ce circuit':' Utiliser ce circuit'
 }catch(e){plain('designerActive','Tracé à corriger')}
}
new MutationObserver(showDraft).observe($('designerMetrics'),{childList:true});
$('applyCircuit').onclick=()=>{
 let draft;
 try{draft=CircuitDesigner.payload()}catch(e){plain('designerWarnings',e.message);return}
 if(sameCircuit(draft)){go('Manual');return}
 let activate=()=>{finish();let prev=generation;native.applyCircuit();if(generation!==prev){syncPolicy();mark();go('Manual');status('Circuit activé · pilote avec les flèches.')}};
 if(Object.values(modelStore).some(m=>m.history.length>1)||esp.policy||running)resetGuard(activate,'Le changement de piste réinitialise les modèles IA et les poids transférés.');
 else activate()
};
listen('drawCircuit',()=>plain('drawHelp','Trace le circuit depuis le point vert de droite jusqu’au point vert de gauche.'));
for(let id of ['editCircuit','insertCircuit','presetCircuit','legacyCircuit'])listen(id,()=>plain('drawHelp',id==='insertCircuit'?'Clique sur la piste pour ajouter un point.':'Déplace les points bleus. La zone de départ verte reste fixe.'));
function updateCam(){for(let [id,v] of [['cameraOverview','overview'],['cameraTop','top'],['cameraFollow','follow']])press($(id),cam===v);$('camBar').hidden=visualMode==='2d'}
for(let [i,v] of [['cameraOverview','overview'],['cameraTop','top'],['cameraFollow','follow']])listen(i,()=>{cam=cameraPrefs[page]=v;updateCam()});
for(let i of ['viewBoth','view3D','view2D'])listen(i,()=>{visual=displayPrefs[page]=visualMode;if(visual!=='2d')scene3D?.preset(cam);updateCam()});
const simTitle={Manual:'Piste d’essai',Blocks:'Simulation',Train:'Simulation IA',Data:'Relecture'};
function saveSeries(title){
 if(!logs.length)return;
 if(title==='Acquisition')logs=logs.map((f,i)=>({...f,t:(i+1)*R.dt}));
 let last=historyList.find(e=>e.samples===logs);if(!last){last={...telemetry(),title:title+' · '+String(++serial).padStart(2,'0'),key:String(serial),origin:page,geom:activeCircuitData?.geometry||null};historyList.unshift(last);if(historyList.length>30)historyList.pop()}
 chosen=last;plain('sessionCount',historyList.length+' essai'+(historyList.length>1?'s':'')+' en session')
}
function finish(){
 if(!explicit&&clipName){recording=false;saveSeries(clipName);clipName=''}
}
function startSeries(t){if(explicit)return;finish();clipName=t;native.record();status(t+' · enregistrement')}
function stopNow(){finish();if(explicit){recording=false;saveSeries('Acquisition');explicit=false}if(running)native.estop();else {simStop();status('Robot immobilisé')}recording=false;held.clear();plain('recording','');mark();if(page==='Data'){lockCapture(false);listRuns()}if(page==='Train'){plain('previewStatus','Simulation arrêtée');plain('testNote','Teste un modèle pour enregistrer son parcours.')}}
$('estop').onclick=stopNow;
function simStop(){
 if(page==='Blocks'&&(mode==='program'||clipName))plain('programStatus',esp.program?'Un programme est disponible sur l’ESP virtuel.':'Aucun programme sur l’ESP virtuel.');
 finish();disableTilt();stopSim();direct=null;held.clear();all('[data-drive]').forEach(x=>x.classList.remove('held'))}
$('restart').onclick=()=>{simStop();native.restart();if(page==='Train')plain('previewStatus','Robot au départ');status('Robot au départ')};
$('manualStop').onclick=()=>{simStop();status('Robot immobilisé')};
$('tiltOff').onclick=()=>{simStop();status('Inclinaison désactivée')};
$('endDrive').onclick=()=>{simStop();go('Data')};
$('manualPower').oninput=()=>{plain('powerRead',$('manualPower').value+' %');styler($('manualPower'))};$('manualPower').oninput();
function prepareManual(){if(page==='Manual'&&mode!=='manual'){if(sim.done||sim.t>0)resetSim();startSeries('Pilotage')}}
document.addEventListener('keydown',e=>{if(page==='Manual'&&keymap[e.key]&&!['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName)&&!document.querySelector('dialog[open]'))prepareManual()},true);
all('[data-drive]').forEach(b=>b.addEventListener('pointerdown',prepareManual,true));
function tabsState(){for(let k in pages)press($('mode'+k),page===k)}
function toggleCode(on){codeOpen=on;$('codePanel').hidden=!on;$('simColumn').hidden=on;press($('seeCode'),on)}
$('seeCode').onclick=()=>toggleCode(!codeOpen);$('hideCode').onclick=()=>toggleCode(false);
const compactBlocks=window.matchMedia('(max-width:599px)');
let showTools=false;
function toolsForBlocks(show){
 if(!blockApi)return;
 let toolbox=blockApi.workspace.getToolbox();toolbox.clearSelection();toolbox.setVisible(show);press($('palette'),show);
 blockApi.resize()
}
$('palette').onclick=()=>{toolsForBlocks(showTools=!showTools);fitBlocks()};
compactBlocks.addEventListener('change',()=>{if(page==='Blocks'){toolsForBlocks(!compactBlocks.matches||showTools);requestAnimationFrame(fitBlocks)}});
function fitBlocks(){
 const ws=blockApi?.workspace;
 if(!ws||$('blocksPanel').hidden)return;
 blockApi.resize();ws.zoomToFit();ws.setScale(Math.max(.35,Math.min(1,ws.scale*(compactBlocks.matches?.84:.93))));ws.scrollCenter()
}
$('fitBlocks').onclick=fitBlocks;
function go(to,force=false){
 if(!force&&to===page)return;
 if(!force&&page==='Robot'&&pending){ask('Réglages en attente','Quitter le robot sans appliquer les modifications ? Les réglages actifs resteront utilisés.',()=>{discard();go(to,true)},'Quitter sans appliquer');return}
 if(explicit&&['Robot','Designer'].includes(to)){native.captureStop();saveSeries('Acquisition');explicit=false;lockCapture(false)}
 if(page==='Train'&&running){pauseTrain();status('Entraînement mis en pause')}
 if(page!==to){simStop();if(page==='Train'){plain('previewStatus','Test sur 4 départs');plain('testNote','Chaque test crée un essai dans Analyse.')}}
 page=to;document.body.dataset.page=to;$('visgrid').classList.remove('mismatch');
 if(to==='Blocks')$('runProgram').disabled=!esp.program;
 showMode(['Prog','Robot'].includes(to)?'Train':to);$('trainPanel').hidden=to!=='Train';
 $('robotPage').hidden=to!=='Robot';$('simPage').hidden=!simTitle[to];$('learningChart').hidden=to!=='Train';$('timeline').hidden=to!=='Data';$('devControl').hidden=to!=='Blocks';$('speedBox').hidden=['Manual','Data'].includes(to);$('restart').hidden=to==='Data';toggleCode(false);tabsState();
 $('mode'+to).scrollIntoView({block:'nearest',inline:'nearest'});window.scrollTo(0,0);
 if(to==='Robot'){course();mark()}
 if(to==='Designer'){CircuitDesigner.render();showDraft()}
 if(simTitle[to]){
  plain('simTitle',simTitle[to]);resetSim();
  if(to==='Data'){if(explicit){recording=false;explicit=false;saveSeries('Acquisition')}lockCapture(false);listRuns()}
  if(to==='Blocks'){let first=!blockApi;initBlockly();if(blockApi)toolsForBlocks(!compactBlocks.matches||showTools);if(first&&$('blocklyDiv').clientWidth<685)requestAnimationFrame(fitBlocks)}
  if(to==='Train'){refreshMetric();syncAlgo();syncPolicy();$('testNote').textContent='Chaque test crée un essai dans Analyse.'}
  visual=$('view3D').disabled?'2d':displayPrefs[to];setVisual(visual);
  cam=cameraPrefs[to];if(visual!=='2d')scene3D?.preset(cam);
  updateCam();
 }
 $('restart').disabled=false;
 if(to!=='Data')status('Prêt · '+pages[to]);requestAnimationFrame(redraw)
}
for(let n in pages)$('mode'+n).onclick=()=>go(n);all('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
$('resetBlocks').onclick=()=>ask('Restaurer le programme de départ ?', 'Les blocs en cours seront remplacés.',()=>native.resetBlocks(),'Restaurer');
$('sendProgram').onclick=()=>{native.sendProgram();$('runProgram').disabled=!esp.program;status($('programStatus').textContent)};
$('testBlocks').onclick=()=>{
 let p;try{p=program()}catch(e){plain('programStatus',e.message);return}
 simStop();resetSim();startSeries('Blockly');direct=p;mode='program';plain('runState','Test Blockly');plain('programStatus','Test des blocs en cours · ESP inchangé');status('Essai Blockly')
};
$('runProgram').onclick=()=>{if(!esp.program){native.runProgram();return}simStop();startSeries('Blockly · ESP');native.runProgram();plain('programStatus','Exécution du programme transféré sur l’ESP virtuel.')};
function syncAlgo(){let ppo=$('algorithm').value==='ppo';$('learning').hidden=!ppo;$('popLabel').firstElementChild.textContent=ppo?'Environnements':'Population';$('lr').value=c.lr;refreshMetric()}
$('algorithm').addEventListener('change',()=>{simStop();syncAlgo();plain('testNote','Chaque test crée un essai dans Analyse.');plain('previewStatus','Test sur 4 départs · '+$('algorithm').selectedOptions[0].textContent)});
$('train').onclick=()=>{
 if(running)return;
 for(let id of ['iterations','population','cpuThreads','showCars']){let el=$(id);el.value=cl(Math.round(+el.value||+el.defaultValue),+el.min,+el.max)}
 if(!workerReady||!selected()){status('Initialisation du moteur…');return}
 if($('algorithm').value==='ppo'&&+$('lr').value!==c.lr){resetGuard(()=>{simStop();native.apply();syncAlgo();syncPolicy();status('Mise à jour du taux PPO…');let start=Date.now(),g=generation;let timer=setInterval(()=>{if(generation!==g||page!=='Train'||$('algorithm').value!=='ppo'||Date.now()-start>5000){clearInterval(timer);return}if(workerReady&&selected()){clearInterval(timer);$('train').click()}},100)},'Changer le taux PPO réinitialise les deux modèles et les transferts virtuels.');return}
 simStop();native.train();plain('previewStatus','Calcul des premières trajectoires…');plain('testNote','Les tests individuels seront disponibles après la pause ou la fin du calcul.')
};
$('transferPolicy').onclick=()=>{native.transferPolicy();syncPolicy($('algorithm').selectedOptions[0].text+' · it. '+$('iter').textContent)};
$('demoPolicy').onclick=()=>{let old=esp.policy;native.demoPolicy();if(old!==esp.policy)syncPolicy('PPO démo · 500 it.');else plain('policyInfo',$('status').textContent)};
const importPolicyNative=$('importPolicy').onchange;$('importPolicy').onchange=async e=>{let old=esp.policy;await importPolicyNative(e);if(esp.policy!==old)syncPolicy('Import · '+esp.policy.algorithm)};
function testBrain(which){
 if(running)return;if(which!=='esp'&&!selected())return;if(which==='esp'&&!esp.policy)return;
 simStop();let algo=which==='esp'?esp.policy.algorithm:$('algorithm').value,t=(algo==='neuro'?'NE':'PPO')+' · '+({esp:'ESP',base:'initial',current:'it. '+$('iter').textContent})[which];startSeries(t);
 if(which==='current'){resetSim();activeModel=selected().model;mode='policy';plain('runState','Modèle actuel')}
 else if(which==='esp')native.runPolicy();else native.runBefore();
 plain('previewStatus','Essai individuel · '+t);plain('testNote','Essai enregistré dans Analyse');status('Test · '+t)
}
$('runBefore').onclick=()=>testBrain('base');$('currentTest').onclick=()=>testBrain('current');$('runPolicy').onclick=()=>testBrain('esp');
// Projection des séries sur le même tracé que la vue de dessus de la V6.
const drawOriginal=drawTrack;
let paths=new WeakMap();
function sensorXY(sample,config){
 const ahead=config.wheelbase+config.sensorAhead;
 return [sample.x+ahead*Math.cos(sample.h),sample.y+ahead*Math.sin(sample.h)]
}
function trajectory(run){
 if(paths.has(run))return paths.get(run);
 let line=new Path2D(),last=null;
 for(let f of run.samples){
  let [x,y]=sensorXY(f,run.config);
  if(!last||f.t<last.t||Math.hypot(f.x-last.x,f.y-last.y)>.07)line.moveTo(x,y);else line.lineTo(x,y);
  last=f
 }
 paths.set(run,line);return line
}
drawTrack=function(f,config=c,others=[]){
 let data=page==='Data'&&chosen&&!explicit&&logCircuitId===R.track.meta.id;
 drawOriginal(f,data?chosen.config:config,others);
 if(!data||!$('trace').checked||visualMode==='3d')return;
 let cn=$('track'),g=cn.getContext('2d'),w=cn.width,h=cn.height,T=R.track,
 scale=Math.min((w-12)/T.width,(h-12)/T.height);
 if(!(scale>0))return;
 g.save();g.translate((w-T.width*scale)/2,(h-T.height*scale)/2);g.scale(scale,scale);
 for(let [run,col,ref] of [[chosen,'#00b097',false],[comparison,'#e17b14',true]]){
  if(!run||run.circuitId!==T.meta.id)continue;
  g.lineCap='round';g.lineJoin='round';g.strokeStyle=col;g.lineWidth=2.3/scale;
  g.setLineDash(ref?[5/scale,5/scale]:[]);g.stroke(trajectory(run));
  let sample=ref?run.samples[mode==='replay'?Math.max(0,replayIndex-1):index]:f;
  if(sample){
   let [x,y]=sensorXY(sample,run.config);g.beginPath();g.arc(x,y,(ref?5:3.6)/scale,0,Math.PI*2);g.setLineDash([]);
   if(!ref){g.fillStyle=col;g.fill();g.strokeStyle='#035e55';g.lineWidth=1.2/scale}g.stroke()
  }
 }
 g.restore()
};
function entry(who,key,val){let a=document.createElement('div'),b=document.createElement('b');a.className='entry';a.append(key);b.textContent=val;a.append(b);who.append(a)}
function listRuns(){
 const select=$('chooseRun');select.replaceChildren();if(!chosen)select.add(new Option('Aucun essai',''));
 for(let h of historyList)select.add(new Option(h.title,h.key));select.value=chosen?.key||'';pickRun()
}
function pickRun(){
 mode='stop';index=0;comparison=null;chosen=historyList.find(e=>e.key===$('chooseRun').value)||null;
 let ref=$('compare');ref.replaceChildren(new Option('Sans comparaison',''));for(let rec of historyList)if(rec!==chosen)ref.add(new Option(rec.title,rec.key));
 let panel=$('runSummary');panel.replaceChildren();plain('diff','');$('compare').disabled=historyList.length<2;
 for(let id of ['csv','downloadData','replay','seek','signalChoice'])$(id).disabled=!chosen;
 $('retry').textContent=chosen?'Refaire un essai':'Passer au pilotage';
 $('seek').max=Math.max(0,(chosen?.samples.length||0)-1);$('seek').value=0;
 if(chosen){
  logs=chosen.samples;logConfig=chosen.config;logCircuitId=chosen.circuitId;loadedSource=chosen.source;logUpdate();
  let end=logs.at(-1),dx=logs.reduce((a,b)=>a+Math.abs(b.error),0)/logs.length;
  entry(panel,'Durée',fmt(logs.length*R.dt)+' s');entry(panel,'Progression',fmt(end.progress)+' m');entry(panel,'Écart moyen',fmt(dx*1000,1)+' mm');entry(panel,'Récompense',fmt(end.total));entry(panel,'Fin',String(end.reason||'Arrêt manuel').slice(0,55));
  let ok=logCircuitId===R.track.meta.id;$('replay').disabled=!ok;$('visgrid').classList.toggle('mismatch',!ok);
  if(!ok){plain('runState','Circuit différent');status('Le circuit de cet essai doit être activé pour la relecture.')}else status('Essai sélectionné · '+chosen.title);
 }else{
  plain('dataState','Lance un essai, charge la démo ou importe une série JSON.');plain('log','Aucune mesure.');status('Aucun essai enregistré')
 }
 position(0)
}
function position(idx,auto=false){
 if(!auto){mode='stop';plain('replay',idx<=0||idx>=logs.length-1?'Rejouer':'Reprendre')}index=Math.max(0,Math.min(idx,logs.length-1));$('seek').value=index;styler($('seek'));
 if(!chosen||!logs.length){plain('timestamp','0,00 s');plot();return}
 let z=logs[index];if(logCircuitId===R.track.meta.id){frame=z;plain('runState',auto?'Lecture':'Mesure '+(index+1)+' / '+logs.length)}
 plain('timestamp',fmt(z.t)+' s');plain('log',JSON.stringify(z,null,2));plot()
}
$('chooseRun').onchange=pickRun;
$('stepBack').onclick=()=>position(index-1);$('stepNext').onclick=()=>position(index+1);
$('trace').onchange=()=>drawTrack(frame);
$('compare').onchange=()=>{
 comparison=historyList.find(e=>e.key===$('compare').value);let diff=$('diff');diff.replaceChildren();
 if(comparison){let other=comparison.samples.at(-1),here=logs.at(-1);entry(diff,'Δ progression',fmt(here.progress-other.progress)+' m');entry(diff,'Δ récompense',fmt(here.total-other.total));if(comparison.circuitId!==chosen.circuitId)diff.append('Circuits différents.')}plot()
};
const channels={wheel:[['LDR roue',f=>f.mark*100]],angle:[['Angle',f=>f.angle*180/Math.PI]],ldr:[['LDR G',f=>f.ldr[0]*100],['LDR D',f=>f.ldr[1]*100]],err:[['Écart',f=>f.error*1000]],v:[['Vitesse',f=>f.v*100]],motors:[['Propulsion',f=>f.action[0]*100],['Direction',f=>f.action[1]*100]],score:[['Récompense',f=>f.total]]};
function plot(){
 let o=fit($('plot'));if(!o)return;let{g,w,h}=o,leg=$('legend');leg.replaceChildren();g.font='11px Code';g.fillStyle='#92aabb';
 if(!chosen||explicit){g.textAlign='center';g.fillText('Aucun signal enregistré',w/2,h/2);return}
 let lines=channels[$('signalChoice').value],n=Math.max(logs.length,comparison?.samples.length||0),lo=0,hi=0;
 for(let a of [logs,comparison?.samples||[]])for(let f of a)for(let [l,fn] of lines){let v=fn(f);lo=Math.min(lo,v);hi=Math.max(hi,v)}
 if(hi-lo<.001)hi=lo+1;
 let X=i=>46+(w-62)*i/Math.max(1,n-1),Y=y=>10+(h-33)*(hi-y)/(hi-lo);
 for(let i=0;i<4;i++){let y=lo+(hi-lo)*i/3;g.textAlign='right';g.fillText(y.toFixed(1),40,Y(y)+3);g.beginPath();g.strokeStyle='#25394b';g.moveTo(46,Y(y));g.lineTo(w-16,Y(y));g.stroke();let j=Math.round(i*(n-1)/3);g.textAlign=i===3?'right':'center';g.fillText((j*R.dt).toFixed(1)+'s',X(j),h-4)}
 for(let [k,series] of [logs,comparison?.samples].entries()){
  if(!series)continue;
  for(let [i,[lab,fn]] of lines.entries()){
   let col=(k?['#ffb75d','#cb9df4']:['#4beed1','#65abfc'])[i];g.strokeStyle=col;g.lineWidth=k?1.5:2;g.setLineDash(k?[4,4]:[]);g.beginPath();for(let j=0;j<series.length;j++){let v=fn(series[j]);g[j?'lineTo':'moveTo'](X(j),Y(v))}g.stroke();
   let e=document.createElement('span');e.style.color=col;e.textContent=lab+(k?' (réf.)':'')+' '+(series[index]?fmt(fn(series[index]),1):'—');leg.append(e)
  }
 }
 g.setLineDash([]);g.strokeStyle='#ebf7ff';g.lineWidth=1;g.beginPath();g.moveTo(X(index),3);g.lineTo(X(index),h-22);g.stroke()
}
$('signalChoice').onchange=plot;$('seek').oninput=e=>position(+e.target.value);
$('plot').onpointerdown=e=>{if(explicit||!chosen)return;let rect=e.target.getBoundingClientRect();position(Math.round((e.clientX-rect.x-46)/(rect.width-62)*(Math.max(logs.length,comparison?.samples.length||0)-1)))};
$('replay').onclick=()=>{
 if(mode==='replay'){mode='stop';position(index);return}
 if(explicit||!chosen||logCircuitId!==R.track.meta.id)return;native.replay();replayIndex=index===logs.length-1?0:index;plain('replay','Pause')
};
const capText=$('captureInfo').textContent;
function lockCapture(state){
 for(let id of ['csv','downloadData','replay','seek','signalChoice','chooseRun','compare','demoData','record'])$(id).disabled=state;
 document.querySelector('[data-file=importData]').disabled=state;$('captureStop').disabled=!state;
 plain('captureInfo',state?'Passe dans Pilotage, Blockly ou Entraînement. Le retour dans Analyse terminera la série.':capText);
 plain('captureStop',state?'Annuler':'Terminer')
}
$('record').onclick=()=>{if(explicit)return;mode='stop';explicit=true;native.record();lockCapture(true);status('Acquisition active · lance un essai dans Pilotage, Blockly ou Entraînement.');plain('retry','Passer au pilotage');plain('dataState','Nouvelle acquisition en attente');plain('timestamp','0,00 s');$('runSummary').replaceChildren();plain('diff','');$('seek').value=0;styler($('seek'));$('chooseRun').selectedIndex=-1;$('compare').selectedIndex=0;comparison=null;$('visgrid').classList.remove('mismatch');resetSim();plot()};
$('captureStop').onclick=()=>{if(!explicit)return;native.captureStop();saveSeries('Acquisition');explicit=false;lockCapture(false);listRuns()};
$('demoData').onclick=()=>{if(explicit)return;mode='stop';native.demoData();saveSeries('Démo simulée');listRuns()};
const importNative=$('importData').onchange;
$('importData').onchange=async e=>{if(explicit)return;let old=logs;await importNative(e);if(logs!==old){saveSeries('Import JSON');listRuns()}};
$('retry').onclick=()=>go(!explicit&&['Manual','Train','Blocks'].includes(chosen?.origin)?chosen.origin:'Manual');
$('csv').onclick=()=>{
 if(!chosen)return;
 const header='source;temps_s;ldr_g_pct;ldr_d_pct;capteur_roue;propulsion_pct;direction_pct;vitesse_m_s;vitesse_ldr_m_s;angle_deg;progression_m;ecart_mm;recompense;total';
 let rows=logs.map(f=>[loadedSource,...[f.t,f.ldr[0]*100,f.ldr[1]*100,f.mark,f.action[0]*100,f.action[1]*100,f.v,f.speed,f.angle*180/Math.PI,f.progress,f.error*1000,f.reward,f.total].map(v=>String(+v.toFixed(5)).replace('.',','))].join(';'));
 download('RobotLab-essai-'+chosen.key+'.csv','\ufeff'+[header,...rows].join('\r\n'),'text/csv;charset=utf-8')
};
function redraw(){
 if(page==='Robot'){course();net()}
 if(page==='Train')refreshMetric();if(page==='Blocks')blockApi?.resize();if(page==='Data')plot()
}
let prevRun=false,previewWasActive=false;
function tick(){
 if(clipName&&mode==='stop'){let msg=frame?.reason||'Terminé';finish();if(page==='Train')plain('previewStatus',msg+' · essai disponible dans Analyse');status(msg+' · essai disponible dans Analyse');if(page==='Blocks')plain('programStatus',msg+' · essai disponible dans Analyse')}
 if(page==='Manual'){
  if(mode==='manual'&&!clipName&&!explicit)startSeries('Pilotage');
  all('[data-drive]').forEach(x=>x.classList.toggle('held',held.has(x.dataset.drive)));
  plain('recTime',fmt(sim.t,1)+' s');$('endDrive').disabled=!(sim.t>0||chosen?.origin==='Manual'||explicit)
 }
 if(page==='Train'){
   $('speedBox').hidden=mode==='training';
   $('restart').hidden=mode==='training'||mode==='stop'&&!sim?.t;
   if(!running&&mode==='training')plain('runState',previewPaused?'Lecture en pause':'Lecture des essais');
   if(mode==='training'&&!previewWasActive)plain('runState','Entraînement en cours');
   previewWasActive=mode==='training';
   let test=mode==='policy';$('previewSpeed').parentElement.hidden=test;$('togglePreview').hidden=test;
   $('iterations').disabled=running;$('restart').disabled=running;
   if(prevRun&&!running)plain('testNote','Teste le modèle actuel pour enregistrer son parcours dans Analyse.');
   for(let id of ['runBefore','currentTest','transferPolicy','demoPolicy'])$(id).disabled=running||!selected();$('runPolicy').disabled=running||!esp.policy;
   $('togglePreview').disabled=!preview;$('togglePreview').textContent=previewPaused?'Reprendre':'Pause image';prevRun=running;
 }
 $('showTrace').hidden=page!=='Data'||visualMode==='3d'||!chosen||explicit||logCircuitId!==R.track.meta.id;
 if(page==='Data'){
  $('stepBack').disabled=explicit||!chosen||index<1;$('stepNext').disabled=explicit||!chosen||index>=logs.length-1;
  if(mode==='replay'||(!explicit&&frame===logs.at(-1)&&index!==logs.length-1))position(Math.max(0,replayIndex-1),mode==='replay');
  plain('replay',mode==='replay'?'Pause':index===0||index>=logs.length-1?'Rejouer':'Reprendre');
  $('record').disabled=explicit;$('captureStop').disabled=!explicit;$('demoData').disabled=explicit;
 }
 if(mode==='replay'&&page!=='Data')mode='stop';
 if(frame&&simTitle[page])plain('liveTime',fmt(frame.t)+' s');
 if(page==='Robot')$('apply').disabled=!pending||running;
 if(page==='Manual'&&mode!=='manual')all('[data-drive]').forEach(x=>x.classList.remove('held'));
 if(page==='Blocks')$('runProgram').disabled=!esp.program;
 if(visualMode==='2d')$('camBar').hidden=true;
 plain('recording',recording?'● '+logs.length+' mesures':'')
}
window.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')&&keymap[e.key])e.stopImmediatePropagation()},true);
window.addEventListener('blur',()=>{if(page==='Manual'){disableTilt();finish()}});
$('lr').addEventListener('change',()=>{$('lr').value=cl(+$('lr').value||.003,.0001,.02)});
all('button[title]').forEach(b=>{if(!b.textContent.trim())b.setAttribute('aria-label',b.title)});
for(let id of ['iterations','population','showCars','cpuThreads'])$(id).addEventListener('change',e=>{let el=e.target;el.value=cl(Math.round(+el.value||+el.defaultValue),+el.min,+el.max)});
document.querySelectorAll('details').forEach(box=>box.addEventListener('toggle',()=>{
 let parent=box.closest('.scroll');if(box.open&&parent&&parent.scrollHeight>parent.clientHeight+1)parent.scrollTop+=Math.max(0,Math.min(box.getBoundingClientRect().top-parent.getBoundingClientRect().top-9,box.getBoundingClientRect().bottom-parent.getBoundingClientRect().bottom+10))
}));
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(running)pauseTrain();if(mode==='manual')simStop()}});
$('simExtra').append($('learningChart'),$('timeline'),$('devControl'));
new ResizeObserver(redraw).observe(document.querySelector('main'));initStudio();go('Robot',true);tab('body');mark();syncPolicy();tick();setInterval(tick,90);
})();
