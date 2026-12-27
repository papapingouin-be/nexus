/* Atelier texte autonome : réutilise encEmbed, vecBars, vlPca, vlScore ; aucune écriture RAG. */
(() => {
 const example = ["Un relais électromagnétique commande l’ouverture et la fermeture d’un circuit électrique.", "La bobine d’un relais crée un champ magnétique qui actionne un contact.", "Un transformateur modifie la tension alternative par induction.", "La Terre tourne autour du Soleil en une année.", "Une planète orbite autour de son étoile sous l’effet de la gravité."].join("\n\n");
 const state = {texts:[], results:[], selected:0, projection:null, model:'', running:false, stale:false};
 const input=$('etText'), split=$('etSplit'), plot=$('etPlot'), run=$('etRun'), status=$('etStatus');
 const chunks=()=> (split.checked?input.value.split(/\n\s*\n/):[input.value]).map(t=>t.trim()).filter(Boolean);
 function updateControls(){
  const n=chunks().length;
  $('etCount').textContent=input.value.length+' caractères · '+n+' passage(s) · maximum 24';
  $('etModel').textContent=E.loaded?(packById(E.loaded)?.name||E.loaded)+' · '+(E.dev?.used||'local')+' · '+(packById(E.loaded)?.lang||''):'Encodeur non chargé';
  run.disabled=state.running||E.phase!=='ready'||!n||n>24;input.disabled=split.disabled=$('etExample').disabled=state.running;
  $('etConfig').disabled=state.running||encBusy()||X.busy;
  if(!E.loaded&&!state.results.length&&!state.running)status.textContent='Chargez MiniLM ou E5 dans Modèles et moteurs ; aucun résultat fictif.';
 }
 function invalidate(){state.stale=true; if(state.results.length)status.textContent='Document modifié : relancez l’encodage pour actualiser les résultats.';updateControls();}
 function svg(tag,attrs={},text=''){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(text)e.textContent=text;plot.append(e);return e}
 function draw(){
  plot.replaceChildren();for(let x=80;x<=560;x+=80)svg('line',{x1:x,x2:x,y1:30,y2:330,stroke:'#243844'});for(let y=60;y<=300;y+=60)svg('line',{x1:40,x2:600,y1:y,y2:y,stroke:'#243844'});
  svg('line',{x1:40,x2:600,y1:180,y2:180,stroke:'#6f9aa8'});svg('line',{x1:320,x2:320,y1:30,y2:330,stroke:'#6f9aa8'});svg('text',{x:550,y:173},'ACP 1');svg('text',{x:328,y:42},'ACP 2');
  const p=state.projection;
  if(!p||state.results.length<2){svg('text',{x:320,y:155,'text-anchor':'middle'},'Au moins deux passages pour une carte 2D');$('etVariance').textContent='';return;}
  p.coords.forEach((v,i)=>{const x=320+v[0]*245,y=180-v[1]*135;const c=svg('circle',{cx:x,cy:y,r:9,fill:i===state.selected?'#ffb347':'#39dcff',stroke:'#0b1720','stroke-width':2,'data-i':i});c.addEventListener('click',()=>select(i));svg('text',{x:x+12,y:y-9},'P'+(i+1));});
  $('etVariance').textContent=p.variance2==null?'Variance non définie (vecteurs identiques).':'Variance expliquée par les deux axes : '+fmt(p.variance2,1)+' % (ACP, non mesurée en 3D).';
 }
 function select(i){state.selected=i;renderResult()}
 function renderResult(){
  const rows=state.results, r=rows[state.selected], stats=$('etStats'), passages=$('etPassages'), detail=$('etDetails'), sim=$('etSimilar');stats.replaceChildren();passages.replaceChildren();detail.replaceChildren();sim.replaceChildren();
  if(!rows.length){detail.textContent='Aucun vecteur calculé.';draw();return;}
  for(const [name,value] of [['Vecteurs',rows.length],['Dimensions',r.dim],['Mémoire',bytes(rows.reduce((n,x)=>n+x.vec.byteLength,0))],['Modèle',state.model]]){const el=document.createElement('div');el.className='et-stat';const b=document.createElement('b');b.textContent=value;el.append(b,name);stats.append(el)}
  rows.forEach((row,i)=>{const b=document.createElement('button');b.textContent='P'+(i+1)+' · '+row.T+' tokens · '+state.texts[i];b.classList.toggle('on',i===state.selected);b.onclick=()=>select(i);passages.append(b);});
  const m=document.createElement('p');m.textContent='P'+(state.selected+1)+' · '+r.T+'/'+r.Tfull+' tokens'+(r.T<r.Tfull?' (tronqué)':'')+' · L2 = '+fmt(norm2(r.vec),5)+' · tokenizer '+fmt(r.ms.tok,2)+' ms · calcul '+fmt(r.ms.fwd,2)+' ms · pooling '+fmt(r.ms.pool,2)+' ms';detail.append(m);
  const bars=document.createElement('div');bars.className='vbars';bars.innerHTML=vecBars(r.vec);detail.append(bars);
  const raw=document.createElement('details'), summary=document.createElement('summary');summary.textContent='Voir les '+r.dim+' valeurs réelles';const pre=document.createElement('pre');pre.className='et-vector';pre.textContent=Array.from(r.vec,(x,i)=>(i+1)+': '+x.toFixed(7)).join('  ·  ');raw.append(summary,pre);detail.append(raw);
  if(r.pieces){const tok=document.createElement('p');tok.className='mini';tok.textContent='Tokens : '+r.pieces.join(' | ');detail.append(tok)}
  const rank=document.createElement('div');rank.className='et-ranking';rank.append('Cosinus (dimensions complètes) : ');rows.map((o,i)=>({i,score:vlScore(r.vec,o.vec,'cos')})).filter(o=>o.i!==state.selected&&o.score!==null).sort((a,b)=>b.score-a.score).slice(0,5).forEach(o=>{const b=document.createElement('button');b.textContent='P'+(o.i+1)+' · '+fmt(o.score,3);b.onclick=()=>select(o.i);rank.append(b)});sim.append(rank);draw();
 }
 async function encode(){
  const texts=chunks();if(run.disabled||!texts.length||texts.length>24)return;state.running=true;state.stale=false;state.results=[];state.projection=null;renderResult();
  try{const model=packById(E.loaded);state.model=model?.name||E.loaded;encSetPhase('busy','ENCODAGE TEXTE');renderAll();const out=await encEmbed(texts,{role:'passage',detail:true,onItem:(r,k,n)=>{status.textContent='Passage '+k+' / '+n+' encodé.'}});if(out.length!==texts.length||!out.length)throw Error('Résultat incomplet');state.texts=texts;state.results=out;state.selected=0;state.projection=vlPca(vlNormalize(out.map((r,i)=>({id:i,text:texts[i],embedding:r.vec}))));status.textContent=out.length+' vecteurs réels · aucune indexation.';renderResult();}
  catch(e){status.textContent='Encodage impossible : '+e.message;state.results=[];state.projection=null;renderResult()}
  finally{state.running=false;if(E.loaded&&E.phase==='busy')encSetPhase('ready','PRÊT');renderAll();}
 }
 input.value=example;input.addEventListener('input',invalidate);split.onchange=invalidate;$('etExample').onclick=()=>{input.value=example;invalidate()};$('etConfig').onclick=()=>mmOpen('enc');run.onclick=encode;
 const baseRender=renderAll;renderAll=function(){baseRender();if(S.view==='embedtext')updateControls()};updateControls();renderResult();
})();
