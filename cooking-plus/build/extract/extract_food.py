import numpy as np, os, sys; sys.path.insert(0,".")
import extract_lib as E
U="/root/.claude/uploads/ed15b2c2-effa-5f19-86f2-edd17c63320a"
os.makedirs("extracted/food",exist_ok=True)

im=E.load(f"{U}/288e1a27-image.jpg"); arr=np.array(im)
val=arr[:,:,:3].max(2)
mask=val>52                                   # frame + items (not dark page)

def bands(on, bridge=10, minlen=30):
    out=[]; H=len(on); i=0
    while i<H:
        if on[i]:
            j=i
            while j<H and (on[j] or np.any(on[j:j+bridge])): j+=1
            if j-i>=minlen: out.append((i,j))
            i=j
        else: i+=1
    return out

rowbands=bands(mask.sum(1)>mask.sum(1).max()*0.06)
print("row bands:",rowbands)

ROWS=[
 (["fried_egg","pancakes","fries","deviled_eggs","hot_sauce","bbq_sauce","ketchup","mustard","mayo_jar"]),
 (["seafood_boil","salmon","scallops","pizza_whole","pizza_bite","pizza_half","pizza_slice"]),
 (["fruit_punch","cola","limeade","salad"]),
]
allitems=[]; alllabels=[]
for (y0,y1),names in zip(rowbands,ROWS):
    strip=mask[y0:y1]
    cols=strip.sum(0); xon=np.where(cols>cols.max()*0.06)[0]; x0,x1=xon.min(),xon.max()
    n=len(names); cw=(x1-x0)/n
    for i,nm in enumerate(names):
        cx0=int(x0+i*cw); cx1=int(x0+(i+1)*cw); ins=int(cw*0.15)
        box=(cx0+ins,y0+6,cx1-ins,y1-6)
        crop=im.crop(box)
        dv=38 if nm=="cola" else 80            # cola is dark; only strip near-black for it
        cut=E.extract_dark_slot(crop,dark_v=dv)
        ic=E.fit16(cut,16); ic.save(f"extracted/food/{nm}.png")
        allitems.append(ic); alllabels.append(nm)
E.checker(allitems,alllabels,cols=9).save("extracted/food_sheet.png")
print("extracted",len(allitems),"food items")
