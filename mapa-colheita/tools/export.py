import sys; sys.path.insert(0,'/tmp/pdfwork/libs')
import json, math, pickle, csv
import xml.etree.ElementTree as ET
import openpyxl
exec(open('/tmp/pdfwork/classify.py').read().split("PLAN=json.load")[0].split("img=np.array")[0]) if False else None
T=json.load(open('/tmp/pdfwork/T.json'))['T']
def from_pt(x,y):
    X=(x-T[2])/T[0]; Y=-(y-T[3])/T[0]
    return (round(X/111319.49,6), round(math.degrees(2*math.atan(math.exp(Y/6378137))-math.pi/2),6))
regs=pickle.load(open('/tmp/pdfwork/regs.pkl','rb'))
legend=json.load(open('/tmp/pdfwork/legend.json')); legend['DM 80179R']=legend.pop('DM'); legend['Olimpo']=[round(c*255) for c in (0.2431,0.5569,0.5412)]
hexc=lambda c:'#%02X%02X%02X'%tuple(c)
# plano (ordem e nomes do PDF A3)
D=[("Palmeira 3A","03/11 a 04/11",[("Olimpo",186.00,None)],["Palmeira 3A"]),
("Palmeira 3B","02/11 a 03/11",[("8080",117.00,None)],["Palmeira 3B"]),
("Palmeira 1","01/11 a 02/11",[("8080",141.00,None)],["Palmeira 1"]),
("Palmeira 2","",[("Tormenta",105.00,"29/10 a 31/10"),("8080",52.00,"31/10 a 01/11")],["Palmeira 2"]),
("Curral","28/10 a 29/10",[("Hera",23.43,None),("80KA72",26.00,None),("Spartan",27.00,None),("Cobre",25.00,None),("Metice",18.00,None),("Ápice",22.58,None)],["Área do Curral"]),
("Talhão 82","12/11 a 13/11",[("C81",82.00,None)],["Área dos 82"]),
("Campo Novo","13/11 a 14/11",[("8381",9.69,None),("Agro 80",30.31,None)],["Campo Novo"]),
("Sede","11/11 a 12/11",[("8381",132.00,None)],["Área da Sede"]),
("Chapada","04/11 a 06/11",[("Olimpo",194.00,None)],["Chapada"]),
("Bica 1","13/11 a 14/11",[("C81",16.00,None),("Agro 80",126.00,None)],["Bica 01"]),
("Talhão 22","07/11 a 08/11",[("8372",22.00,None)],["Área dos 22"]),
("Bica 2","06/11 a 07/11",[("Olimpo",105.00,None)],["Bica 02"]),
("Campo Velho","11/11 a 12/11",[("C81",30.00,None)],["Campo Velho"]),
("Represa","07/11 a 09/11",[("DM 80179R",25.00,None)],["Área da Represa"]),
("Chap. Nelson","07/11 a 09/11",[("DM 80179R",165.00,None)],["Chapada do Nelson"]),
("Th Toninho","15/11 a 18/11",[("88022",170.00,None),("Agro 80",130.00,None),("77C10",85.00,None)],["Área do Toninho"]),
("Andropogon e Amendoim","18/11 a 19/11",[("534",17.35,None),("7681",16.00,None),("7781",16.00,None),("80111",17.89,None),("84141",17.64,None),("83022",15.46,None),("3810",15.00,None),("8349",17.00,None),("Bônus",28.00,None),("DM 78IX80R",3.00,None)],["Andropogon","Área do Amendoim"])]
print('total',round(sum(p[1] for d in D for p in d[2]),2))
# geo do KML (sem repetidos)
NS='{http://www.opengis.net/kml/2.2}'
root=ET.parse('/root/.claude/uploads/0c18c9d8-dc56-510f-bf85-8e4c17359084/e107637b-LAGOA_FORMOSA.kml').getroot()
geo={}
for pm in root.iter(NS+'Placemark'):
    d={s.get('name'):s.text for s in pm.iter(NS+'SimpleData')}
    c=pm.find('.//'+NS+'outerBoundaryIs//'+NS+'coordinates').text.split()
    pts=[[round(float(v),6) for v in x.split(',')[:2]] for x in c]
    if pts[0]==pts[-1]: pts=pts[:-1]
    g=geo.setdefault(d['talhao'],[])
    if pts not in g: g.append(pts)
seed={'v':1,'fazenda':'Lagoa Formosa','geo':[{'nome':n,'polys':[[r] for r in rs]} for n,rs in geo.items()],
 'plan':[],'alias':[],'regs':[],'cores':{}}
for tn,dt,parts,kmls in D:
    seed['plan'].append({'nome':tn,'parts':[{'c':c,'ha':h,'pl':(p or dt)} for c,h,p in parts]})
    for k in kmls: seed['alias'].append([k,tn])
    if len(parts)>1:
        for c,h,p in parts:
            reg=regs[tn][c]; rings=[]
            gs=list(reg.geoms) if hasattr(reg,'geoms') else [reg]
            for g in gs:
                if g.geom_type!='Polygon' or g.is_empty: continue
                g=g.simplify(0.22)
                if g.is_empty: continue
                rings.append([list(from_pt(x,y)) for x,y in list(g.exterior.coords)[:-1]])
            seed['regs'].append({'talhao':tn,'c':c,'rings':rings})
for c,v in legend.items(): seed['cores'][c]=hexc(v)
js=json.dumps(seed,ensure_ascii=False,separators=(',',':'))
print('seed bytes',len(js), 'regs pts',sum(len(r) for x in seed['regs'] for r in x['rings']))
open('/tmp/pdfwork/seed.json','w').write(js)
# planilhas de exemplo atualizadas (nomes do PDF A3)
ex='/home/user/Haras-olhos-d-gua-/mapa-colheita/exemplo/'
with open(ex+'plantio-lagoa-formosa-2026-27.csv','w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f,delimiter=';'); w.writerow(['Talhão','Cultivar','Hectares','Plantio'])
    for tn,dt,parts,_ in D:
        for c,h,p in parts: w.writerow([tn,c,str(h).replace('.',','),(p or dt)])
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Plantio'; ws.append(['Talhão','Cultivar','Hectares','Plantio'])
for tn,dt,parts,_ in D:
    for c,h,p in parts: ws.append([tn,c,h,p or dt])
wb.save(ex+'plantio-lagoa-formosa-2026-27.xlsx')
