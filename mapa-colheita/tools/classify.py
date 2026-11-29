import sys; sys.path.insert(0,'/tmp/pdfwork/libs')
import json, math, numpy as np, cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
import xml.etree.ElementTree as ET
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
DPI=400; PX=DPI/72
img=np.array(Image.open('/tmp/pdfwork/page400.png').convert('RGB')).astype(np.int16)
T=json.load(open('/tmp/pdfwork/T.json'))['T']
leg={k:np.array(v) for k,v in json.load(open('/tmp/pdfwork/legend.json')).items()}
leg['DM 80179R']=leg.pop('DM'); leg['Olimpo']=np.array([round(c*255) for c in (0.2431,0.5569,0.5412)])
NS='{http://www.opengis.net/kml/2.2}'
root=ET.parse('/root/.claude/uploads/0c18c9d8-dc56-510f-bf85-8e4c17359084/e107637b-LAGOA_FORMOSA.kml').getroot()
geo={}
for pm in root.iter(NS+'Placemark'):
    d={s.get('name'):s.text for s in pm.iter(NS+'SimpleData')}
    c=pm.find('.//'+NS+'outerBoundaryIs//'+NS+'coordinates').text.split()
    pts=[tuple(map(float,x.split(',')[:2])) for x in c]
    if pts[0]==pts[-1]: pts=pts[:-1]
    geo.setdefault(d['talhao'],[])
    if pts not in geo[d['talhao']]: geo[d['talhao']].append(pts)
def merc(lng,lat): return (lng*111319.49, math.log(math.tan(math.pi/4+math.radians(lat)/2))*6378137)
def to_pt(lng,lat):
    X,Y=merc(lng,lat); return (T[0]*X+T[2], -T[0]*Y+T[3])
def from_pt(x,y):
    X=(x-T[2])/T[0]; Y=-(y-T[3])/T[0]
    lng=X/111319.49; lat=math.degrees(2*math.atan(math.exp(Y/6378137))-math.pi/2); return (lng,lat)
PLAN=json.load(open('/tmp/pdfwork/plan.json'))   # {talhao:{kml:[...],parts:[[cultivar,ha],...]}}
out={}
m_per_px=1/(T[0]*PX)
for tn,info in PLAN.items():
    polys=[]
    for kn in info['kml']:
        for ring in geo[kn]: polys.append(Polygon([to_pt(*p) for p in ring]).buffer(0))
    U=unary_union(polys)
    x0,y0,x1,y1=[int(v*PX) for v in U.bounds]; x0-=4;y0-=4;x1+=4;y1+=4
    H,W=y1-y0,x1-x0
    mask=np.zeros((H,W),np.uint8)
    for g in (U.geoms if hasattr(U,'geoms') else [U]):
        cv2.fillPoly(mask,[np.round((np.array(g.exterior.coords)*PX-[x0,y0])).astype(np.int32)],1)
        for h in g.interiors: cv2.fillPoly(mask,[np.round((np.array(h.coords)*PX-[x0,y0])).astype(np.int32)],0)
    # encolher p/ evitar contorno preto
    inner=cv2.erode(mask,np.ones((5,5),np.uint8))
    sub=img[y0:y1,x0:x1]
    cands=[c for c,_ in info['parts']]
    C=np.stack([leg[c] for c in cands])
    dist=np.linalg.norm(sub[:,:,None,:]-C[None,None,:,:],axis=3)
    cls=dist.argmin(2); mind=dist.min(2)
    good=(inner==1)&(mind<40)
    tot=good.sum()
    res=[]
    labels=np.full((H,W),255,np.uint8); labels[good]=cls[good]
    # preencher pixels não classificados (borda/anti-alias) com o vizinho mais próximo
    unk=(mask==1)&(~good)
    if unk.any() and good.any():
        dt,lab=cv2.distanceTransformWithLabels((~good).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        # mapa label->classe
        ys,xs=np.nonzero(good); lut={}
        zl=cv2.distanceTransformWithLabels((~good).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]
        for y,x in zip(ys,xs): lut[zl[y,x]]=cls[y,x]
        arr=np.vectorize(lambda l:lut.get(l,255))(zl[unk]) if unk.sum()<5_000_000 else None
        labels[unk]=arr
    regs={}
    for k,(c,ha) in enumerate(info['parts']):
        mk=((labels==k)&(mask==1)).astype(np.uint8)
        mk=cv2.morphologyEx(mk,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
        area_ha=mk.sum()*m_per_px**2/1e4
        cnts,_=cv2.findContours(mk,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
        shp=[]
        for ct in cnts:
            if cv2.contourArea(ct)*m_per_px**2/1e4<0.15: continue
            ap=cv2.approxPolyDP(ct,1.2,True)[:,0,:].astype(float)
            if len(ap)<3: continue
            pg_=Polygon([((x+x0)/PX,(y+y0)/PX) for x,y in ap]).buffer(0)
            shp.append(pg_)
        if shp:
            reg=unary_union(shp).buffer(0.25).intersection(U)  # +folga 0,25pt p/ não abrir fresta, recorta no KML
        else: reg=None
        regs[c]=reg
        print(f'{tn:24s} {c:10s} plano {ha:7.2f} ha | imagem {area_ha:7.2f} ha | cobertura boa {good.sum()/max(1,(inner==1).sum()):.2f}')
    out[tn]=regs
import pickle; pickle.dump(out,open('/tmp/pdfwork/regs.pkl','wb'))
