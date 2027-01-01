# Mini-police qui ne contient que « ⸬ » (absent de beaucoup de téléphones). Dessin original : quatre points.
import base64
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
def dot(p,x,y,r=78):
    k=r*.414
    p.moveTo((x+r,y))
    for a,b in (((x+r,y-k),(x+k,y-r)),((x-k,y-r),(x-r,y-k)),((x-r,y+k),(x-k,y+r)),((x+k,y+r),(x+r,y+k))): p.qCurveTo(a,b,{0:(x+r,y)}.get(1,None) or ((x,y-r) if b==(x+k,y-r) else (x-r,y) if b==(x-r,y-k) else (x,y+r) if b==(x-k,y+r) else (x+r,y)))
    p.closePath()
p=TTGlyphPen(None)
for x in (170,450):
    for y in (130,410): dot(p,x,y)
g=p.glyph(); e=TTGlyphPen(None).glyph()
f=FontBuilder(1000,isTTF=True); f.setupGlyphOrder(['.notdef','s']); f.setupCharacterMap({0x2E2C:'s'}); f.setupGlyf({'.notdef':e,'s':g})
f.setupHorizontalMetrics({'.notdef':(620,0),'s':(620,92)}); f.setupHorizontalHeader(ascent=800,descent=-200); f.setupNameTable({'familyName':'AU Signe','styleName':'Regular'}); f.setupOS2(sTypoAscender=800,sTypoDescender=-200,usWinAscent=800,usWinDescent=200); f.setupPost(keepGlyphNames=False)
f.save('/tmp/signe.ttf'); print(base64.b64encode(open('/tmp/signe.ttf','rb').read()).decode())
