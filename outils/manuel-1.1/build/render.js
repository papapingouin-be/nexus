const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const p=await b.newPage({deviceScaleFactor:2,viewport:{width:1600,height:900}});
for(const f of fs.readdirSync('/root/work/diag/html').sort()){await p.goto('file:///root/work/diag/html/'+f);await p.waitForTimeout(300);await (await p.$('#d')).screenshot({path:'/root/work/diag/png/'+f.replace('.html','.png')});}
await b.close();})();
