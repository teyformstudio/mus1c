from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from scipy.ndimage import distance_transform_edt, gaussian_filter

root=Path(__file__).resolve().parent
photo=Image.open(next((root.parent/'upload').glob('*.png'))).convert('RGB')
W,H=photo.size
# The front casing is a rectangle. Its four corners constrain camera pose.
points=np.array([[357,451],[1222,452],[1219,750],[357,706]],float)
def project(p):
    rot=Rotation.from_rotvec(p[:3]).as_matrix()
    corners=np.array([[-.39,p[6],0],[.39,p[6],0],[.39,0,0],[-.39,0,0]])
    q=corners@rot.T+p[3:6]
    return np.column_stack([W/2+p[7]*q[:,0]/-q[:,2],H/2-p[7]*q[:,1]/-q[:,2]])
fit=least_squares(lambda p:(project(p)-points).ravel(),[.08,-.3,0,.04,-.08,-1.7,.26,2000],
                 bounds=([-1,-1,-1,-2,-2,-6,.18,700],[1,1,1,2,2,-.1,.35,6000]),max_nfev=6000)
R=Rotation.from_rotvec(fit.x[:3]).as_matrix()
camera=-R.T@fit.x[3:6]
quat=Rotation.from_matrix(R.T).as_quat()
data={'width':W,'height':H,'focalPixels':float(fit.x[7]),'fov':float(np.degrees(2*np.arctan(H/(2*fit.x[7])))),
      'position':camera.tolist(),'quaternion':quat.tolist(),'referenceCorners':points.tolist(),
      'cornerFitPixels':float(np.sqrt(np.mean((project(fit.x)-points)**2))),
      'radioWidth':.78,'radioHeight':float(fit.x[6]),'radioDepth':.14}
(root/'src'/'calibration.json').write_text(json.dumps(data,indent=2))
photo.save(root/'public'/'reference.jpg',quality=98,subsampling=0)

def fill_regions(image,polygons,rectangles,blur=28,initial_mask=None,lines=[]):
    mask=initial_mask.copy() if initial_mask else Image.new('L',image.size)
    draw=ImageDraw.Draw(mask)
    for polygon in polygons:draw.polygon(polygon,fill=255)
    for rectangle in rectangles:draw.rectangle(rectangle,fill=255)
    for line,width in lines:draw.line(line,fill=255,width=width)
    # Include antialiased object rims, reflections and thin borders in the removal mask.
    # Otherwise the remaining edge becomes a second silhouette when the camera moves.
    from scipy.ndimage import binary_dilation
    mask=Image.fromarray((binary_dilation(np.asarray(mask)>0,iterations=8)*255).astype(np.uint8))
    arr=np.asarray(image).copy()
    m=np.asarray(mask)>0
    # Fill only occluded regions. All observed background pixels stay untouched.
    _,indices=distance_transform_edt(m,return_indices=True)
    filled=arr[tuple(indices)]
    for c in range(3):
        smooth=gaussian_filter(filled[:,:,c].astype(float),blur)
        arr[:,:,c][m]=smooth[m].astype(np.uint8)
    return Image.fromarray(arr)

arr=np.asarray(photo).astype(float);r,g,b=arr[:,:,0],arr[:,:,1],arr[:,:,2]
fg=((b<r*.77)&(r>5))|((b<g*.9)&(g>4))|(np.max(arr,axis=2)<24)
region=np.zeros((H,W),bool);region[:627,230:447]=True;region[:91,:429]=True
region[436:641,350:447]=False
fg&=region
from scipy.ndimage import binary_closing, binary_opening, label, binary_dilation
fg=binary_closing(fg,iterations=1)
labels,n=label(fg);sizes=np.bincount(labels.ravel());fg=sizes[labels]>9;fg[labels==0]=False
alpha=(fg.astype(np.uint8)*255)
foliage=photo.convert('RGBA');foliage.putalpha(Image.fromarray(alpha));foliage.save(root/'public'/'foliage.png')
plant_mask=Image.fromarray((binary_dilation(fg,iterations=2)*255).astype(np.uint8))
wall=fill_regions(photo,[[(0,89),(278,136),(371,162),(271,182),(0,121)],
                         [(143,205),(200,205),(214,290),(250,518),(221,605),(244,701),(89,701),(122,605),(93,518),(132,289)],
                         [(355,442),(1239,445),(1236,747),(1219,757),(350,711)],
                         [(1263,365),(1287,295),(1374,262),(1447,271),(1447,382)],
                         [(1320,653),(1447,649),(1447,701),(1317,686)]],
                        [(348,426,1269,765),(580,375,925,402),(580,375,601,446),(908,375,925,447),(1432,371,1447,662),
                         (1315,649,1447,702),(186,626,419,735),(1271,694,1438,760)],
                        24,plant_mask,lines=[([(840,249),(1049,439)],18)])
wall.save(root/'public'/'wall.jpg',quality=96,subsampling=0)
desk=fill_regions(photo,[[(355,442),(1239,445),(1236,747),(1219,754),(350,706)],
                         [(143,205),(200,205),(214,290),(250,518),(221,605),(244,701),(89,701),(122,605),(93,518),(132,289)],
                         [(189,639),(365,627),(419,642),(415,726),(190,727)],
                         [(1276,701),(1393,695),(1429,707),(1432,739),(1408,757),(1303,751),(1277,732)],
                         [(983,810),(1169,770),(1254,806),(1227,874),(1208,882),(983,848)],
                         [(1228,802),(1300,777),(1448,800),(1448,907),(1228,875)],
                         [(23,1086),(46,932),(67,917),(84,904),(117,907),(343,944),(576,981),(795,1014),(962,1030),(1003,1070),(997,1086)]],
                        [(0,0,W,627)],18)
desk.save(root/'public'/'desk.jpg',quality=96,subsampling=0)
# Neutral physical texture for surfaces unseen in the photograph.
grain=photo.crop((439,785,939,862)).resize((1024,256))
grain.save(root/'public'/'wood.jpg',quality=95)
photo.transform((512,512),Image.Transform.QUAD,(984,810,984,838,1220,864,1169,784),Image.Resampling.BICUBIC).save(root/'public'/'cd1.jpg',quality=96)
photo.crop((1267,801,1448,892)).resize((512,512),Image.Resampling.LANCZOS).save(root/'public'/'cd2.jpg',quality=96)

# Dense perforation map used by the independently shaded speaker grilles.
size=512
grille=Image.new('RGB',(size,size),(61,61,64))
gd=ImageDraw.Draw(grille)
for yy in range(-8,size+8,8):
 for xx in range(-8,size+8,8):
  x=xx+(4 if (yy//8)%2 else 0)
  gd.ellipse((x-2.8,yy-2.8,x+2.8,yy+2.8),fill=(7,7,8))
grille.save(root/'public'/'grille.png')
print(json.dumps(data,indent=2))
