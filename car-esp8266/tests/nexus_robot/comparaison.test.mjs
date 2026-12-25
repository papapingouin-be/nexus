// Le réseau et les blocs du firmware, comparés à ceux de RobotLab, décision par décision (emscripten requis).
//   node tests/nexus_robot/comparaison.test.mjs
import {createRequire} from 'node:module'; import {execFileSync} from 'node:child_process'; import {mkdirSync} from 'node:fs'; import path from 'node:path';
import {RACINE,moteur,reseauxLivres,interpreteurBlocs,textePolitique as texte} from '../../outils/robotlab.mjs';
const require=createRequire(import.meta.url),ICI=path.join(RACINE,'car-esp8266'),FW=path.join(ICI,'firmware/nexus_robot'),SORTIE=path.join(ICI,'outils/build/coeur.js');
mkdirSync(path.dirname(SORTIE),{recursive:true});
execFileSync('em++',['-Os','-std=gnu++17','-I',FW,path.join(ICI,'tests/nexus_robot/coeur.cpp'),path.join(FW,'politique.cpp'),path.join(FW,'programme.cpp'),'-o',SORTIE,'-sSINGLE_FILE=1','-sMODULARIZE=1','-sEXPORTED_RUNTIME_METHODS=cwrap'],{stdio:'inherit'});
const R=moteur(),ev=interpreteurBlocs(),m=await require(SORTIE)();
const w=(n,r,a)=>m.cwrap(n,r,a),num='number';
const pol_lire=w('pol_lire','string',['string']),mem_vider=w('mem_vider',null,[]),choisir=w('pol_choisir',num,[num,num,num]),pousser=w('mem_pousser',null,[num,num,num,num,num]),prog_lire=w('prog_lire','string',['string']),prog_exec=w('prog_exec',num,[num,num,num]);
let rnd=(s=>()=>((s=Math.imul(s^s>>>15,1|s),s^=s+Math.imul(s^s>>>7,61|s),(s^s>>>14)>>>0)/4294967296))(7);
// 1. réseaux : décisions identiques, sur des trajectoires complètes
const essais=[...reseauxLivres()];
// réseaux aléatoires de toutes tailles
for(const mode of [2,3])for(const history of [0,1,4])for(const [hidden,out] of [[4,9],[32,10]]){const n=mode*(history+1)+2;essais.push({config:{...R.defaults,mode,history,hidden},network:{n,h:hidden,out,w:Array.from({length:hidden*(n+1)+out*(hidden+1)},()=>(rnd()*2-1)*1.5)}})}
let tot=0,diff=0;
for(const p of essais){const e1=pol_lire(texte(p,'essai'));if(e1)throw Error(e1);const c={...R.defaults,...p.config};
 for(let s=0;s<6;s++){const e=R.make(c,300+s);mem_vider();while(!e.done){const a=R.choose(p.network,R.obs(e)).a,v=Math.max(-1,Math.min(1,e.speed/c.maxSpeed));const b=choisir(e.ldr[0],e.ldr[1],v);tot++;if(a!==b)diff++;pousser(e.ldr[0],e.ldr[1],v,R.actions[a][0]*100,R.actions[a][1]*100);R.step(e,R.actions[a])}}}
console.log('réseaux',essais.length,'décisions comparées',tot,'différentes',diff);
// 2. blocs : programmes aléatoires
const OPS={LT:'<',LTE:'<=',GT:'>',GTE:'>=',EQ:'=',NEQ:'!=',AND:'et',OR:'ou',ADD:'+',MINUS:'-',MULTIPLY:'*',DIVIDE:'/',POWER:'^'};
const ch=a=>a[Math.floor(rnd()*a.length)];
const num_=d=>d<=0||rnd()<.35?(rnd()<.5?{t:'sensor',v:ch(['left','right','speed'])}:{t:'num',v:Math.round(rnd()*220-60)}):{t:'op',v:ch(['ADD','MINUS','MULTIPLY','DIVIDE']),a:num_(d-1),b:num_(d-1)};
const bool_=d=>d<=0||rnd()<.5?{t:'op',v:ch(['LT','LTE','GT','GTE','EQ','NEQ']),a:num_(1),b:num_(1)}:rnd()<.2?{t:'not',a:bool_(d-1)}:rnd()<.15?{t:'bool',v:rnd()<.5}:{t:'op',v:ch(['AND','OR']),a:bool_(d-1),b:bool_(d-1)};
const bloc=d=>Array.from({length:Math.floor(rnd()*3)},()=>{const r=rnd();if(r<.55||d<=0)return{t:'motors',a:num_(2),b:num_(2)};if(r<.65)return{t:'stop'};return{t:'if',branches:Array.from({length:1+Math.floor(rnd()*3)},()=>({if:bool_(2),do:bloc(d-1)})),otherwise:bloc(d-1)}});
const ex=e=>e.t==='num'?String(e.v):e.t==='bool'?(e.v?'vrai':'faux'):e.t==='sensor'?{left:'g',right:'d',speed:'v'}[e.v]:e.t==='not'?'non '+ex(e.a):OPS[e.v]+' '+ex(e.a)+' '+ex(e.b);
const bl=b=>'( '+b.map(i=>i.t==='motors'?`m ${ex(i.a)} ${ex(i.b)}`:i.t==='stop'?'stop':`si ${i.branches.length} ${i.branches.map(x=>ex(x.if)+' '+bl(x.do)).join(' ')} ${bl(i.otherwise)}`).join(' ')+' )';
let t2=0,d2=0,refus=0;
for(let i=0;i<3000;i++){const p={body:bloc(3)};const er=prog_lire('NX-BLOCS 1\n'+bl(p.body));if(er){refus++;continue}for(let k=0;k<10;k++){const s={left:Math.round(rnd()*100),right:Math.round(rnd()*100),speed:Math.round(rnd()*100)};const a=ev(p,s).map(v=>v*100),r=prog_exec(s.left,s.right,s.speed),b=[Math.floor(r/1000)-100,r%1000-100];t2++;if(Math.abs(a[0]-b[0])>.51||Math.abs(a[1]-b[1])>.51){d2++;if(d2<4)console.log(JSON.stringify(p.body).slice(0,300),s,a,b)}}}
console.log('blocs : évaluations',t2,'différentes',d2,'refusés (trop longs)',refus);

if(diff||d2||!tot||!t2)process.exit(1);
