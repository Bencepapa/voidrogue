"""The mannequin that shows how a walk goes, for whoever draws the figures. Run in the project's folder: python3 tools/walk_guide.py"""
import numpy as np
from PIL import Image, ImageDraw
S=256; SS=3; N=S*SS
RED,BLUE,GREY,HEAD=(226,58,50),(52,108,232),(150,154,162),(214,200,178)
R=lambda a:np.radians(a)
def swing(o,l,ang,out=0): # angle forward(+)
    return o+l*np.array([np.sin(R(out)),-np.cos(R(ang))*np.cos(R(out)),np.sin(R(ang))])
def body(pose):
    # x: its own LEFT is +x when it looks toward +z ; y up
    legL,kL,legR,kR,armL,armR,drop=pose; hip=np.array([0,.92-drop,0.]); parts=[]
    def cap(a,b,r1,r2,c): parts.append((np.array(a,float),np.array(b,float),r1,r2,c))
    chest=hip+[0,.42,.05]; cap(hip,chest,.15,.19,GREY); cap(chest+[-.2,.06,0],chest+[.2,.06,0],.1,.1,GREY)
    head=chest+[0,.34,.05]; cap(head,head+[0,.04,0],.15,.15,HEAD); cap(head+[0,0,.13],head+[0,0,.17],.05,.03,(40,40,46))
    for s,t,k,c in((1,legL,kL,RED),(-1,legR,kR,BLUE)):
        h=hip+[s*.13,0,0]; kn=swing(h,.44,t); an=swing(kn,.42,t-k); cap(h,kn,.1,.085,c); cap(kn,an,.085,.065,c)
        ft=np.array([0,0,1.]) if t-k>-15 else np.array([0,-.55,.83]); toe=an+ft*.2+[0,-.05,0]
        if t-k>12: toe=an+np.array([0,.06,.2])
        cap(an+[0,-.04,-.04],toe,.07,.06,tuple(int(v*.72) for v in c))
    for s,t,c in((1,armL,RED),(-1,armR,BLUE)):
        h=chest+[s*.27,.04,0]; el=swing(h,.3,t,s*10); ha=swing(el,.3,t+28,s*2); cap(h,el,.075,.065,c); cap(el,ha,.065,.055,c); cap(ha,ha,.075,.075,HEAD)
    return parts
# contact: heel down ahead, toe off behind; passing: one leg straight under the body, the other knee up beside it
POSES=[("IDLE",(4,4,-4,2,0,0,.02)),
 ("WALK 1: LEFT foot forward",(30,4,-24,16,-28,28,.075)),
 ("WALK 2: RIGHT leg swings past",(0,3,26,62,-4,4,.0)),
 ("WALK 3: RIGHT foot forward",(-24,16,30,4,28,-28,.075)),
 ("WALK 4: LEFT leg swings past",(26,62,0,3,4,-4,.0))]
VIEWS=[("FRONT",0),("3/4 FRONT",45),("SIDE",90),("3/4 BACK",135),("BACK",180)]
def draw(parts,yaw,tilt=14):
    # yaw 90: it looks to the LEFT of the picture
    c,s=np.cos(R(yaw)),np.sin(R(yaw)); ct,st=np.cos(R(tilt)),np.sin(R(tilt)); k=N/2.25
    img=np.full((N,N,3),255.); img[:]=(255,0,255); Z=np.full((N,N),-1e9)
    yy,xx=np.mgrid[0:N,0:N]
    def pr(p): x,y,z=p; X=x*c-z*s; Zz=x*s+z*c; return np.array([N/2+X*k, N*.9-(y*ct-Zz*st)*k, (Zz*ct+y*st)*k])
    for a,b,r1,r2,col in parts:
        A,B=pr(a),pr(b); d=B-A; L=max(1e-6,d[0]**2+d[1]**2); r1*=k;r2*=k
        t=np.clip(((xx-A[0])*d[0]+(yy-A[1])*d[1])/L,0,1) if L>1 else np.zeros((N,N)); r=r1+(r2-r1)*t
        dx,dy=xx-(A[0]+d[0]*t),yy-(A[1]+d[1]*t); q=r*r-dx*dx-dy*dy; m=q>0; h=np.sqrt(np.maximum(q,0)); z=A[2]+d[2]*t+h; w=m&(z>Z)
        nl=np.clip((-dx*.35-dy*.6+h*.72)/r,0,1); edge=h/r<.3
        for i in range(3): img[...,i][w]=(np.where(edge,.35,.45+.6*nl)*col[i])[w].clip(0,255)
        Z[w]=z[w]
    # (nearest shrink for the ground, so that the magenta stays clean)
    im=Image.fromarray(img.astype('uint8')); return im.resize((S,S),Image.NEAREST)
sheet=Image.new('RGB',(5*S,5*S),(255,0,255)); lab=Image.new('RGB',(5*S+230,5*S+34),(24,26,32)); d=ImageDraw.Draw(lab)
from PIL import ImageFont
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',15)
for r,(n,p) in enumerate(POSES):
    for c,(v,y) in enumerate(VIEWS): sheet.paste(draw(body(p),y),(c*S,r*S))
    t=n.split(': '); d.text((8,34+r*S+100),t[0],font=F,fill='white')
    if len(t)>1: d.text((8,34+r*S+124),t[1].replace(' foot forward',' foot\nforward').replace(' leg swings past',' leg\nswings past'),font=F,fill=(255,120,110) if 'LEFT' in t[1] else (120,160,255))
for c,(v,y) in enumerate(VIEWS): d.text((230+c*S+80,9),v,font=F,fill='white')
lab.paste(sheet,(230,34)); sheet.save('art/guide/walk_guide.png'); lab.save('art/guide/walk_guide_labelled.png')
