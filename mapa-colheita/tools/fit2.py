import sys; sys.path.insert(0,'/tmp/pdfwork/libs')
import pdfplumber, math, json, numpy as np
import xml.etree.ElementTree as ET
from scipy.spatial import cKDTree
pg=pdfplumber.open('/tmp/pdfwork/a3.pdf').pages[0]
NS='{http://www.opengis.net/kml/2.2}'
root=ET.parse('/root/.claude/uploads/0c18c9d8-dc56-510f-bf85-8e4c17359084/e107637b-LAGOA_FORMOSA.kml').getroot()
kml=[]
for pm in root.iter(NS+'Placemark'):
    d={s.get('name'):s.text for s in pm.iter(NS+'SimpleData')}
    c=pm.find('.//'+NS+'outerBoundaryIs//'+NS+'coordinates').text.split()
    pts=[tuple(map(float,x.split(',')[:2])) for x in c]
    kml.append((d['talhao'],pts))
def merc(lng,lat):
    return (lng*111319.49, math.log(math.tan(math.pi/4+math.radians(lat)/2))*6378137)
K=[(n,np.array([merc(*p) for p in pts])) for n,pts in kml]
outs=[o for o in pg.curves if str(o.get('stroking_color'))=='(0.0941, 0.1373, 0.1098)' and not o.get('fill')]
P=[np.array(o['pts']) for o in outs]
allP=np.vstack(P); allK=np.vstack([k for _,k in K])
# alinhamento inicial por bbox (y invertido)
def bb(a): return a.min(0),a.max(0)
(pl,ph),(kl,kh)=bb(allP),bb(allK)
s=((ph[0]-pl[0])/(kh[0]-kl[0])+(ph[1]-pl[1])/(kh[1]-kl[1]))/2
# modelo: x = s*X + tx ; y = -s*Y + ty
def apply(T,A): return np.c_[T[0]*A[:,0]+T[2], -T[0]*A[:,1]+T[3]]
T=[s,0,pl[0]-s*kl[0], ph[1]+s*kl[1]]
for it in range(30):
    tree=cKDTree(allP); tk=apply(T,allK)
    d,idx=tree.query(tk)
    m=d<np.percentile(d,80)
    A=allK[m]; B=allP[idx[m]]
    # mínimos quadrados: x=s*X+tx ; y=-s*Y+ty  => s comum
    n=len(A)
    M=np.zeros((2*n,3)); v=np.zeros(2*n)
    M[:n,0]=A[:,0]; M[:n,1]=1; v[:n]=B[:,0]
    M[n:,0]=-A[:,1]; M[n:,2]=1; v[n:]=B[:,1]
    sol=np.linalg.lstsq(M,v,rcond=None)[0]
    T=[sol[0],0,sol[1],sol[2]]
tk=apply(T,allK); d,_=cKDTree(allP).query(tk)
print('escala pt/m',T[0],'m/pt',1/T[0],'erro mediano pt',np.median(d),'p95',np.percentile(d,95),'max',d.max())
# por talhão
for n,k in K:
    dd,_=cKDTree(allP).query(apply(T,k)); print(n,round(float(np.median(dd)),3),round(float(dd.max()),2))
json.dump({'T':T},open('/tmp/pdfwork/T.json','w'))
