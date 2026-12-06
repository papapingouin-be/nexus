import re,sys
css=open(sys.argv[1],encoding='utf-8').read()
css=css[:css.find('@media')]
css=re.sub(r'/\*.*?\*/','',css,flags=re.S)
SVG=re.compile(r'\.(cnt|cns|cp|ctl|cft)\b|svg|\.fly|\.t\b|\.t\.|\.wb|\.chip small|#langSel|#devSel|footer')
out=[]
for m in re.finditer(r'([^{}]+)\{([^{}]*)\}',css):
    sel,dec=m.group(1).strip(),m.group(2)
    f=re.search(r'font(?:-size)?\s*:[^;]*?(\d+(?:\.\d+)?)px',dec)
    if not f: continue
    px=float(f.group(1))
    if px>=11.5: continue
    sels=[x.strip() for x in sel.split(',') if not SVG.search(x)]
    if not sels: continue
    new = 12 if px>=10 else 11.5 if px>=9 else 10.5
    if px>=11: new=12.5
    out.append(','.join(sels)+'{font-size:%gpx}'%new)
print(len(out)); open(sys.argv[2],'w').write(' /* textes agrandis (au moins 11,5 px ; étiquettes OBS/EST/W : 10,5 px) */\n '+'\n '.join(out)+'\n .t,.wb{font-size:10px;line-height:14px}\n')
