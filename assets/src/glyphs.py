from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f=TTFont(r"C:\Windows\Fonts\NotoSerifSC-VF.ttf")
f=instantiateVariableFont(f,{"wght":900})
gs=f.getGlyphSet(); cmap=f.getBestCmap()
def path(ch,x,y,size,track=0):
    g=cmap[ord(ch)]; s=size/f['head'].unitsPerEm
    p=SVGPathPen(gs); gs[g].draw(TransformPen(p,(s,0,0,-s,x,y)))
    return p.getCommands(), gs[g].width*s
import json
out={}
for ch in "意会图鉴":
    d,w=path(ch,0,0,1000); out[ch]=(d,w)
json.dump(out,open("assets/src/glyphs.json","w"),ensure_ascii=False)
print({k:v[1] for k,v in out.items()})
