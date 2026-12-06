const fs=require('fs');const f=require('./frags.json');
const codeish=t=>/^[\w.\-:\/#\[\]=*>@$]+$/.test(t)&&!/[A-ZÀ-Ý]/.test(t[0]) ; // identifiant en minuscule
const isUI=o=>{const t=o.t.replace(/\s+/g,' ').trim(); if(!/\p{L}/u.test(t))return false;
 if(/^(text|application)\//.test(t)||/^nexus[.\-]/.test(t)||/^https?:/.test(t)||/\.(onnx|json|js|mjs|wasm|txt|md)$/.test(t))return false;
 if(/=>|function |\breturn\b|;\s*\w+\s*\(|^\s*[.#][\w-]+[\s,>]/.test(t))return false;
 if(o.src==='html')return true;
 if(/[  ]/.test(o.t.replace(/^\s+|\s+$/g,'x'))||/^[  ]|[  ]$/.test(o.t)) return !/^[\w\-]+( [\w\-]+)*$/.test(t)||/[A-Z]/.test(t)||t.split(' ').length>1&&!/^[a-z\-]+( [a-z\-]+)+$/.test(t)? true : true;
 if(/[à-ÿÀ-ÝœŒ«»…’]/.test(t))return true;
 if(codeish(t))return false;
 return /^[A-ZÀ-Ý][a-zà-ÿ]/.test(t)||/[A-Z]{2,}/.test(t)&&/[a-z]/.test(t);
};
const ui=new Map(),rest=new Map();
for(const o of f){const t=o.t.replace(/\s+/g,' ').trim();const m=isUI(o)?ui:rest;if(!m.has(t))m.set(t,[]);m.get(t).push(o.src+' '+o.ctx);}
for(const t of ui.keys())rest.delete(t);
console.log('ui',ui.size,'chars',[...ui.keys()].join('').length,'rest',rest.size);
fs.writeFileSync('ui.json',JSON.stringify([...ui].map(([t,s])=>({t,s:s.slice(0,3)})),null,0));
fs.writeFileSync('rest.txt',[...rest].map(([t,s])=>JSON.stringify(t)+'\t'+s.slice(0,2).join(',')).join('\n'));
