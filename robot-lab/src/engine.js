/* NEXUS RobotLab V2: pure JS, CPU, all lengths in metres, time in seconds. */
const RobotLab=(()=>{
const clip=(x,a,b)=>Math.max(a,Math.min(b,x)),dt=.05,TAU=Math.PI*2;
function rng(seed){let s=seed>>>0;s=Math.imul(s^(s>>>16),0x45d9f3b);s=Math.imul(s^(s>>>16),0x45d9f3b);s=(s^(s>>>16))>>>0;return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}}
function gauss(r){return Math.sqrt(-2*Math.log(Math.max(1e-10,r())))*Math.cos(TAU*r())}
const defaults={wheelbase:.12,track:.07,wheel:.03,sensorGap:.034,sensorAhead:.020,lineWidth:.009,maxSteer:40,maxSpeed:.22,noise:.025,spring:66,force:45,damping:13,marks:4,mode:2,history:2,hidden:12,seed:42};
const actions=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,0],[0,1],[1,-1],[1,0],[1,1]];
function makeTrack(custom=null){
 let pts=[],add=(x,y)=>pts.push({x,y});const xl=.21,xr=.681,cy=.21,r=.165;
 for(let i=0;i<80;i++)add(xl+(xr-xl)*i/80,cy-r);
 for(let i=0;i<80;i++){let a=-Math.PI/2+Math.PI*i/80;add(xr+r*Math.cos(a),cy+r*Math.sin(a))}
 for(let i=0;i<100;i++){let u=i/100;add(xr-(xr-xl)*u,cy+r-.035*Math.sin(Math.PI*u)**2)}
 for(let i=0;i<80;i++){let a=Math.PI/2+Math.PI*i/80;add(xl+r*Math.cos(a),cy+r*Math.sin(a))}
 if(custom){pts=custom.points.map(p=>({x:p.x,y:p.y}));}const width=custom?.width||.891,height=custom?.height||.42;let len=0;const seg=pts.map((p,i)=>{let q=pts[(i+1)%pts.length],dx=q.x-p.x,dy=q.y-p.y,l=Math.hypot(dx,dy),s={...p,dx,dy,l,start:len,h:Math.atan2(dy,dx)};len+=l;return s});
 // Dense spatial cache of nearby segments, exact projection at queries.
 const res=.012, nx=Math.ceil((width+.3)/res),ny=Math.ceil((height+.3)/res), ox=-.15,oy=-.15, grid=Array.from({length:nx*ny},()=>[]);
 for(let i=0;i<seg.length;i++){let s=seg[i],xmin=Math.max(0,Math.floor((Math.min(s.x,s.x+s.dx)-.09-ox)/res)),xmax=Math.min(nx-1,Math.floor((Math.max(s.x,s.x+s.dx)+.09-ox)/res)),ymin=Math.max(0,Math.floor((Math.min(s.y,s.y+s.dy)-.09-oy)/res)),ymax=Math.min(ny-1,Math.floor((Math.max(s.y,s.y+s.dy)+.09-oy)/res));for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++)grid[y*nx+x].push(i)}
 const all=seg.map((_,i)=>i);
 function near(x,y){let gx=Math.floor((x-ox)/res),gy=Math.floor((y-oy)/res),ids=gx>=0&&gx<nx&&gy>=0&&gy<ny?grid[gy*nx+gx]:all;if(!ids.length)ids=all;let best=1e9,pos=0,h=0;for(let i of ids){let s=seg[i],t=clip(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.l*s.l),0,1),d=(x-s.x-t*s.dx)**2+(y-s.y-t*s.dy)**2;if(d<best){best=d;pos=s.start+s.l*t;h=s.h}}return {d:Math.sqrt(best),pos,h}}
 function at(u){u=((u%len)+len)%len;let s=seg.find(x=>u<x.start+x.l)||seg.at(-1),v=(u-s.start)/s.l;return{x:s.x+s.dx*v,y:s.y+s.dy*v,h:s.h}}
 return {pts,seg,len,near,at,width,height,meta:custom?.meta||{id:"legacy",cols:3,rows:1,stepX:.297,stepY:.42,start:{x:.32,y:.045}},startDist:custom?.startDist??.18};
}
const track=makeTrack();function setTrack(custom){Object.assign(track,makeTrack(custom));return track}
function make(c,seed=1,random=true){let r=rng(seed),p=track.at(random?r()*track.len:track.startDist),d=c.wheelbase+c.sensorAhead,h=p.h+(random?(r()-.5)*.24:0),side=random?(r()-.5)*.025:0;let e={c,r,x:p.x-d*Math.cos(h)-Math.sin(h)*side,y:p.y-d*Math.sin(h)+Math.cos(h)*side,h,v:0,angle:0,av:0,roll:0,cmd:[0,0],history:[],t:0,total:0,distance:0,progress:0,lastProgress:track.near(p.x,p.y).pos,done:false,ldr:[1,1],speed:0,mark:0,encoderDistance:0,lastPulse:0,pulseCount:0,reason:'',error:0};sense(e);return e}
function sense(e){let c=e.c,d=c.wheelbase+c.sensorAhead,a=Math.cos(e.h),b=Math.sin(e.h),vals=[];for(let q of [-c.sensorGap/2,c.sensorGap/2]){let x=e.x+d*a-q*b,y=e.y+d*b+q*a,n=track.near(x,y),z=clip((n.d-c.lineWidth/2+.006)/.012,0,1);vals.push(clip(.06+.88*z+gauss(e.r)*c.noise,0,1))}e.ldr=vals;return vals}
function obs(e){let c=e.c,now=[...e.ldr.map(x=>2*x-1),...(c.mode===3?[clip(e.speed/c.maxSpeed,-1,1)]:[])],h=[];for(let i=0;i<c.history;i++)h.push(...(e.history[i]||now));return [...now,...h,...e.cmd]}
function step(e,a,limit=24,free=false){if(e.done)return 0;let c=e.c,old=[...e.ldr.map(x=>2*x-1),...(c.mode===3?[clip(e.speed/c.maxSpeed,-1,1)]:[])];e.history.unshift(old);e.history.length=Math.min(e.history.length,c.history);let u=clip(a[0],-1,1),v=clip(a[1],-1,1);e.cmd=[u,v];e.v+=(c.maxSpeed*u-e.v)*.20;e.av+=dt*(c.force*v-c.spring*e.angle-c.damping*e.av);e.angle+=dt*e.av;let bound=c.maxSteer*Math.PI/180;if(Math.abs(e.angle)>bound){e.angle=clip(e.angle,-bound,bound);e.av=0}
 e.h+=dt*e.v*Math.tan(e.angle)/c.wheelbase;e.x+=dt*e.v*Math.cos(e.h);e.y+=dt*e.v*Math.sin(e.h);e.roll+=dt*e.v/(c.wheel/2);e.distance+=Math.abs(e.v)*dt;e.t+=dt;
 let pulses=Math.floor(e.distance/(Math.PI*c.wheel/c.marks));if(pulses>e.pulseCount){let delta=pulses-e.pulseCount,elapsed=e.t-e.lastPulse;e.speed=Math.min(c.maxSpeed*1.5,delta*Math.PI*c.wheel/c.marks/Math.max(dt,elapsed));e.lastPulse=e.t;e.pulseCount=pulses;e.encoderDistance=pulses*Math.PI*c.wheel/c.marks}if(e.t-e.lastPulse>Math.max(.5,Math.PI*c.wheel/c.marks/Math.max(.02,c.maxSpeed*.3)))e.speed=0;e.mark=(e.roll*c.marks/TAU%1+1)%1<.18?1:0;
 let d=c.wheelbase+c.sensorAhead,n=track.near(e.x+d*Math.cos(e.h),e.y+d*Math.sin(e.h)),dp=n.pos-e.lastProgress;if(dp>track.len/2)dp-=track.len;if(dp< -track.len/2)dp+=track.len;e.lastProgress=n.pos;e.progress+=dp;e.error=n.d;
 let reward=25*dp-.12*(n.d/.025)**2-.025*(1-Math.cos(e.h-n.h))-.003*v*v;
 if((!free&&n.d>.065)||e.x<-.05||e.x>track.width+.05||e.y<-.05||e.y>track.height+.05){reward-=2;e.done=true;e.reason=free?'Limite de zone':'Ligne perdue'}if(!free&&e.progress>=track.len){reward+=5;e.done=true;e.reason='Tour terminé'}if(e.t>=Math.min(180,Math.max(limit,track.len/Math.max(.05,c.maxSpeed)*2.5))){e.done=true;e.reason='Temps écoulé'}
 e.total+=reward;sense(e);return reward}
function net(c,out,r){let n=c.mode*(c.history+1)+2,h=c.hidden,rand=()=>gauss(r)*.13;return {n,h,out,w:Array.from({length:h*(n+1)+out*(h+1)},rand)}}
function forward(m,o){let k=0,h=[];for(let j=0;j<m.h;j++){let v=m.w[k++];for(let i=0;i<m.n;i++)v+=m.w[k++]*o[i];h.push(Math.tanh(v))}let y=[];for(let j=0;j<m.out;j++){let v=m.w[k++];for(let i=0;i<m.h;i++)v+=m.w[k++]*h[i];y.push(v)}return {h,y}}
function soft(y){let m=Math.max(...y),p=y.map(v=>Math.exp(v-m)),s=p.reduce((a,b)=>a+b,0);return p.map(v=>v/s)}
function choose(m,o,random){let f=forward(m,o),p=soft(f.y.slice(0,9)),a=0;if(random){let q=random();for(;a<8&&q>p[a];a++)q-=p[a]}else a=p.indexOf(Math.max(...p));return {a,action:actions[a],log:Math.log(Math.max(1e-12,p[a])),value:f.y[9]||0,p}}
function evalModel(m,c,seeds,record=false){let res=seeds.map(seed=>{let e=make(c,seed);let frames=[];while(!e.done){let o=obs(e),a=choose(m,o).action,r=step(e,a);if(record)frames.push(snapshot(e,r,o))}return {reward:e.total,progress:e.progress,success:e.reason==='Tour terminé',frames,reason:e.reason}});return {reward:res.reduce((a,b)=>a+b.reward,0)/res.length,progress:res.reduce((a,b)=>a+b.progress,0)/res.length,success:res.filter(x=>x.success).length/res.length,episodes:record?res:undefined}}
function snapshot(e,reward=0,o=obs(e)){return {t:e.t,x:e.x,y:e.y,h:e.h,v:e.v,angle:e.angle,roll:e.roll,ldr:e.ldr.slice(),speed:e.speed,mark:e.mark,encoderDistance:e.encoderDistance,action:e.cmd.slice(),reward,total:e.total,progress:e.progress,error:e.error,obs:o,done:e.done,reason:e.reason}}
function neuro(c){let r=rng(c.seed),m=net(c,9,r),gen=0,train=[101,102,103,104,105,106,107,108],test=[901,902,903,904],baseline=evalModel(m,c,test),best=evalModel(m,c,train).reward,sigma=.25;
 function candidates(n){return Array.from({length:n},()=>({...m,w:m.w.map(x=>x+gauss(r)*sigma)}))}
 function select(v,scores){let b=m,score=best;scores.forEach((s,i)=>{if(s.reward>score){b=v[i];score=s.reward}});sigma=clip(sigma*(score>best?1.02:.97),.04,.35);m=b;best=score}
 function result(previews,stats={}){let p=previews[0];return {iteration:++gen,train:best,...evalModel(m,c,test),...stats,preview:{frames:p.frames,reason:p.reason,score:p.reward,cohort:previews,kind:"Neuroévolution · politique sélectionnée (essais reproduits)"}}}
 return {get model(){return m},baseline,step(){let v=candidates(16);select(v,v.map(x=>evalModel(x,c,train)));return result(evalModel(m,c,[train[gen%train.length]],true).episodes)},
 async stepParallel(pool,n,show){let v=candidates(n);let scores=await pool(v.map(model=>({type:"eval",model,seeds:train})));select(v,scores);let previews=await pool(Array.from({length:show},(_,i)=>({type:"eval",model:m,seeds:[100+gen*53+i],record:true})));return result(previews.map(x=>x.episodes[0]),{episodes:n*train.length+show+4,population:n})}}
}
function collectEpisode(m,c,seed,randomSeed){let e=make(c,seed),r=rng(randomSeed),ep=[],frames=[];while(!e.done&&ep.length<320){let o=obs(e),a=choose(m,o,r),rew=step(e,a.action);ep.push({o,a:a.a,log:a.log,v:a.value,r:rew,done:e.done});frames.push(snapshot(e,rew,o))}let gae=0,next=e.done?0:forward(m,obs(e)).y[9];for(let i=ep.length-1;i>=0;i--){let z=ep[i],mask=z.done?0:1;gae=z.r+.985*next*mask-z.v+.985*.95*mask*gae;z.adv=gae;z.ret=gae+z.v;next=z.v}return {ep,frames,score:e.total,reason:e.reason||"Rollout tronqué"}}
// PPO actor-critic, categorical policy, value baseline, GAE, clipped ratio objective, minibatch Adam.
function ppo(c){let r=rng(c.seed),m=net(c,10,r),iter=0,test=[901,902,903,904],baseline=evalModel(m,c,test),mm=m.w.map(()=>0),vv=mm.slice(),adam=0,rollout=0;
 function grad(g,o,f,dy){let base=m.h*(m.n+1),dh=Array(m.h).fill(0);for(let j=0;j<m.out;j++){let k=base+j*(m.h+1);g[k]+=dy[j];for(let i=0;i<m.h;i++){g[k+i+1]+=dy[j]*f.h[i];dh[i]+=dy[j]*m.w[k+i+1]}}for(let j=0;j<m.h;j++){let k=j*(m.n+1),d=dh[j]*(1-f.h[j]**2);g[k]+=d;for(let i=0;i<m.n;i++)g[k+i+1]+=d*o[i]}}
 function update(batch){let g=m.w.map(()=>0),loss=0;for(let z of batch){let f=forward(m,z.o),p=soft(f.y.slice(0,9)),ratio=Math.exp(Math.log(Math.max(1e-12,p[z.a]))-z.log),active=z.adv>=0?ratio<=1.2:ratio>=.8,coef=active?-z.adv*ratio:0,dy=p.map((q,i)=>coef*((i===z.a?1:0)-q));let ent=p.reduce((s,q)=>s-q*Math.log(Math.max(q,1e-12)),0);for(let i=0;i<9;i++)dy[i]+=.01*p[i]*(Math.log(Math.max(p[i],1e-12))+ent);dy.push(.5*(f.y[9]-z.ret));grad(g,z.o,f,dy);loss+=-Math.min(ratio*z.adv,clip(ratio,.8,1.2)*z.adv)+.25*(f.y[9]-z.ret)**2-.01*ent}
  adam++;let norm=Math.hypot(...g.map(x=>x/batch.length)),scale=Math.min(1,.7/Math.max(1e-9,norm));for(let i=0;i<g.length;i++){let v=g[i]/batch.length*scale;mm[i]=.9*mm[i]+.1*v;vv[i]=.999*vv[i]+.001*v*v;m.w[i]-=(c.lr||.003)*(mm[i]/(1-.9**adam))/(Math.sqrt(vv[i]/(1-.999**adam))+1e-8)}return loss/batch.length}
 function finish(samples){let buf=samples.flatMap(x=>x.ep),reward=samples.reduce((a,x)=>a+x.score,0),episodes=samples.length;let previews=samples.slice().sort((a,b)=>b.frames.length-a.frames.length).map(({frames,reason,score})=>({frames,reason,score}));let preview={...previews[0],cohort:previews,kind:"PPO · trajectoires réellement échantillonnées"};
 let avg=buf.reduce((s,z)=>s+z.adv,0)/buf.length,sd=Math.sqrt(buf.reduce((s,z)=>s+(z.adv-avg)**2,0)/buf.length+1e-8);for(let z of buf)z.adv=(z.adv-avg)/sd;
 let loss=0,n=0;for(let epoch=0;epoch<4;epoch++){for(let i=buf.length-1;i;i--){let j=Math.floor(r()*(i+1));[buf[i],buf[j]]=[buf[j],buf[i]]}for(let i=0;i<buf.length;i+=64){loss+=update(buf.slice(i,i+64));n++}}
 return {iteration:++iter,train:reward/episodes,loss:loss/n,...evalModel(m,c,test),preview,episodes:episodes+4,transitions:buf.length}}
 function task(){return {type:"collect",model:m,seed:1000+rollout++,randomSeed:Math.floor(r()*4294967296)}}
 return {get model(){return m},baseline,step(){let samples=[],len=0;while(len<640){let t=task(),x=collectEpisode(m,c,t.seed,t.randomSeed);samples.push(x);len+=x.ep.length}return finish(samples)},
 async stepParallel(pool,n,show){let samples=[],len=0;while(len<640||samples.length<n){let xs=await pool(Array.from({length:n},task));samples.push(...xs);len+=xs.reduce((a,x)=>a+x.ep.length,0)}let result=finish(samples);result.preview.cohort=result.preview.cohort.slice(0,show);return result}}
}
return {defaults,dt,track,setTrack,make,obs,step,snapshot,evalModel,choose,forward,collectEpisode,neuro,ppo,actions,clip};
})();
if(typeof module!=='undefined')module.exports=RobotLab;
