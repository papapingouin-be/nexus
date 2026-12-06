from PIL import Image, ImageDraw, ImageFont
import os, shutil, glob
S='/root/work/cap/shots'; O='/root/work/img/out'; os.makedirs(O,exist_ok=True)
F=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf',30)
def ann(src,dst,marks,rects=(),crop=None,dir=S):
    im=Image.open(os.path.join(dir,src)).convert('RGB')
    k=im.width/1366 if im.width in (1366*2,1366) else im.width/1366
    d=ImageDraw.Draw(im)
    for (x0,y0,x1,y1) in rects:
        d.rounded_rectangle([x0*k,y0*k,x1*k,y1*k],radius=10*k/2,outline=(251,191,36),width=int(3*k/2)+1)
    for n,x,y in marks:
        r=21*k/2+6; cx,cy=x*k,y*k
        d.ellipse([cx-r-4,cy-r-4,cx+r+4,cy+r+4],fill=(255,255,255))
        d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(245,158,11))
        t=str(n); w=d.textlength(t,font=F); d.text((cx-w/2,cy-19),t,font=F,fill=(17,24,39))
    if crop: im=im.crop(tuple(int(c*k) for c in crop))
    im.save(os.path.join(O,dst),quality=90)
    return dst
A={}
A['inference']=ann('07-generation-fin.png','f-inference.jpg',[(1,158,36),(2,10,100),(3,275,100),(4,18,330),(5,165,330),(6,305,330),(7,650,330),(8,790,330),(9,1198,330),(10,12,600),(11,688,600),(12,14,712),(13,965,712),(14,818,36)])
A['pret']=ann('06-pret.png','f-pret.jpg',[(1,10,100),(2,215,152),(3,283,118),(4,742,118),(5,890,182)])
A['tirage']=ann('14-tirage-graine.png','f-tirage.jpg',[],crop=(785,190,1360,465))
A['tokbar']=ann('07-generation-fin.png','f-tokenizer-zoom.jpg',[],crop=(10,470,690,600))
A['exercice']=ann('51-ex-m06-graine.png','f-exercice.jpg',[(1,10,90),(2,315,75),(3,315,180),(4,315,265),(5,315,330),(6,798,95),(7,798,200),(8,798,500),(9,798,605),(10,14,712),(11,1080,712),(12,10,648)])
A['outils']=ann('31-outil-calcul.png','f-outils.jpg',[(1,12,150),(2,614,120),(3,120,300),(4,337,300),(5,553,300),(6,770,300),(7,987,300),(8,1203,300),(9,12,520),(10,688,520)])
A['index']=ann('24-recherche.png','f-index.jpg',[(1,10,150),(2,614,150),(3,190,296),(4,555,296),(5,905,296),(6,1213,296),(7,10,550),(8,690,550),(9,614,122)])
A['embedding']=ann('20-embedding.png','f-embedding.jpg',[(1,165,176),(2,387,176),(3,625,176),(4,890,176),(5,1085,176),(6,1272,176),(7,10,560),(8,690,560),(9,14,712)])
A['rag']=ann('25-rag.png','f-rag.jpg',[(1,16,515),(2,742,118),(3,698,644),(4,410,712),(5,577,712)])
A['circuit']=ann('41-circuit-rag.png','f-circuit.jpg',[(1,10,120),(2,620,120),(3,10,350),(4,10,600),(5,690,600),(6,14,712),(7,300,712),(8,1280,712)])
A['tools-inv']=ann('32-outil-invalide.png','f-outil-invalide.jpg',[],rects=[(453,300,655,385),(1105,300,1345,385)])
print(A)
