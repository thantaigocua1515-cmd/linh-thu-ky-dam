import sys
from PIL import Image, ImageDraw
f=sys.argv[1]; x0,y0,x1,y1=map(int,sys.argv[2:6]); sc=int(sys.argv[6]) if len(sys.argv)>6 else 14
im=Image.open(f).convert('RGBA').crop((x0,y0,x1,y1))
w,h=im.size; o=Image.new('RGBA',(w*sc+30,h*sc+20),(255,255,255,255))
bg=Image.new('RGBA',im.size,(200,200,210,255)); bg.alpha_composite(im)
o.paste(bg.resize((w*sc,h*sc),Image.NEAREST),(30,20))
d=ImageDraw.Draw(o)
for i in range(w+1):
  d.line([(30+i*sc,20),(30+i*sc,20+h*sc)],fill=(0,0,0,60) if (x0+i)%5 else (255,0,0,255))
  if (x0+i)%5==0 and i<w: d.text((30+i*sc+1,4),str(x0+i),fill=(255,0,0))
for j in range(h+1):
  d.line([(30,20+j*sc),(30+w*sc,20+j*sc)],fill=(0,0,0,60) if (y0+j)%5 else (255,0,0,255))
  if (y0+j)%5==0 and j<h: d.text((2,20+j*sc+1),str(y0+j),fill=(255,0,0))
o.save(sys.argv[7] if len(sys.argv)>7 else 'g.png')
