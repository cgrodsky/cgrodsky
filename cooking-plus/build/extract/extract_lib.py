"""Extraction helpers: cut items out of Cam's sheets, keep HIS pixels, alpha out the slot/background."""
import numpy as np
from PIL import Image
from collections import deque

def load(path): return Image.open(path).convert("RGBA")

def nonbg_mask(arr, dark_v=60, gray_tol=26):
    """True where a pixel is NOT the page background and NOT slot-gray (i.e. likely an item)."""
    r,g,b = arr[:,:,0].astype(int),arr[:,:,1].astype(int),arr[:,:,2].astype(int)
    mx=np.maximum(np.maximum(r,g),b); mn=np.minimum(np.minimum(r,g),b)
    val=mx; sat=mx-mn
    dark = val < dark_v                          # dark page bg
    gray = (sat < gray_tol)                       # low-saturation = slot gray / white-ish chrome
    return ~(dark | gray)

def flood_bg(crop, tol=42):
    """Remove background of a single-item crop by flooding from the 4 corners (keeps internal light/dark)."""
    a=np.array(crop); H,W=a.shape[:2]
    rgb=a[:,:,:3].astype(int)
    out=a.copy(); visited=np.zeros((H,W),bool); q=deque()
    seeds=[(0,0),(0,W-1),(H-1,0),(H-1,W-1),(0,W//2),(H-1,W//2),(H//2,0),(H//2,W-1)]
    for (y,x) in seeds:
        if not visited[y,x]:
            base=rgb[y,x]; visited[y,x]=True; q.append((y,x,tuple(base)))
    while q:
        y,x,base=q.popleft()
        if abs(int(rgb[y,x,0])-base[0])+abs(int(rgb[y,x,1])-base[1])+abs(int(rgb[y,x,2])-base[2])>tol: continue
        out[y,x,3]=0
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<H and 0<=nx<W and not visited[ny,nx]:
                visited[ny,nx]=True; q.append((ny,nx,base))
    return Image.fromarray(out,"RGBA")

def extract_colorful(crop, sat_th=34, val_min=48, min_area_frac=0.012):
    """Keep only colorful (item) pixels, fill interior holes (seeds/shine/white bands), drop gray chrome."""
    a=np.array(crop); rgb=a[:,:,:3].astype(int)
    mx=rgb.max(2); mn=rgb.min(2); sat=mx-mn; val=mx
    keep=(sat>sat_th)&(val>val_min); H,W=keep.shape
    # flood "background" through non-keep from the border; interior non-keep = holes to restore
    bgreach=np.zeros((H,W),bool); q=deque()
    for x in range(W):
        for y in (0,H-1):
            if not keep[y,x] and not bgreach[y,x]: bgreach[y,x]=True; q.append((y,x))
    for y in range(H):
        for x in (0,W-1):
            if not keep[y,x] and not bgreach[y,x]: bgreach[y,x]=True; q.append((y,x))
    while q:
        y,x=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<H and 0<=nx<W and not keep[ny,nx] and not bgreach[ny,nx]:
                bgreach[ny,nx]=True; q.append((ny,nx))
    final=keep | (~bgreach)
    # drop components below min area (chrome specks); keep multiple (e.g. two cherries)
    visited=~final; total=final.sum(); comps=[]
    ys,xs=np.where(final)
    for y0,x0 in zip(ys,xs):
        if visited[y0,x0]: continue
        q=deque([(y0,x0)]); visited[y0,x0]=True; pix=[(y0,x0)]
        while q:
            y,x=q.popleft()
            for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                ny,nx=y+dy,x+dx
                if 0<=ny<H and 0<=nx<W and not visited[ny,nx]:
                    visited[ny,nx]=True; q.append((ny,nx)); pix.append((ny,nx))
        comps.append(pix)
    out=a.copy(); out[:,:,3]=0
    for pix in comps:
        if len(pix) >= max(8,total*min_area_frac):
            for (y,x) in pix: out[y,x,3]=a[y,x,3] if a[y,x,3]>0 else 255
    return Image.fromarray(out,"RGBA")

def extract_dark_slot(crop, dark_v=80, gray_sat=44, min_area_frac=0.01):
    """For items in a DARK slot interior: flood-remove border-connected dark/low-sat bg; keep item (incl bright grays)."""
    a=np.array(crop); rgb=a[:,:,:3].astype(int); H,W=a.shape[:2]
    val=rgb.max(2); mn=rgb.min(2); sat=val-mn
    bgcand=(val<dark_v)&(sat<gray_sat)
    reach=np.zeros((H,W),bool); q=deque()
    for x in range(W):
        for y in (0,H-1):
            if bgcand[y,x] and not reach[y,x]: reach[y,x]=True; q.append((y,x))
    for y in range(H):
        for x in (0,W-1):
            if bgcand[y,x] and not reach[y,x]: reach[y,x]=True; q.append((y,x))
    while q:
        y,x=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<H and 0<=nx<W and bgcand[ny,nx] and not reach[ny,nx]:
                reach[ny,nx]=True; q.append((ny,nx))
    keep=~reach
    # drop small specks
    visited=~keep; total=keep.sum(); out=a.copy(); out[:,:,3]=0
    ys,xs=np.where(keep)
    for y0,x0 in zip(ys,xs):
        if visited[y0,x0]: continue
        q=deque([(y0,x0)]); visited[y0,x0]=True; pix=[(y0,x0)]
        while q:
            y,x=q.popleft()
            for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                ny,nx=y+dy,x+dx
                if 0<=ny<H and 0<=nx<W and not visited[ny,nx]:
                    visited[ny,nx]=True; q.append((ny,nx)); pix.append((ny,nx))
        if len(pix)>=max(10,total*min_area_frac):
            for (y,x) in pix: out[y,x,3]=a[y,x,3] if a[y,x,3]>0 else 255
    return Image.fromarray(out,"RGBA")

def extract_chroma(crop, neutral_tol=13, min_area_frac=0.01):
    """Remove border-connected NEUTRAL-gray bg (frame+interior+dark), keep chromatic + warm (cream) pixels."""
    a=np.array(crop); rgb=a[:,:,:3].astype(int); H,W=a.shape[:2]
    r,g,b=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
    neutral=(np.abs(r-g)<neutral_tol)&(np.abs(g-b)<neutral_tol)&(np.abs(r-b)<neutral_tol)
    reach=np.zeros((H,W),bool); q=deque()
    for x in range(W):
        for y in (0,H-1):
            if neutral[y,x] and not reach[y,x]: reach[y,x]=True; q.append((y,x))
    for y in range(H):
        for x in (0,W-1):
            if neutral[y,x] and not reach[y,x]: reach[y,x]=True; q.append((y,x))
    while q:
        y,x=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<H and 0<=nx<W and neutral[ny,nx] and not reach[ny,nx]:
                reach[ny,nx]=True; q.append((ny,nx))
    keep=~reach
    visited=~keep; total=keep.sum(); out=a.copy(); out[:,:,3]=0
    ys,xs=np.where(keep)
    for y0,x0 in zip(ys,xs):
        if visited[y0,x0]: continue
        q=deque([(y0,x0)]); visited[y0,x0]=True; pix=[(y0,x0)]
        while q:
            y,x=q.popleft()
            for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                ny,nx=y+dy,x+dx
                if 0<=ny<H and 0<=nx<W and not visited[ny,nx]:
                    visited[ny,nx]=True; q.append((ny,nx)); pix.append((ny,nx))
        if len(pix)>=max(10,total*min_area_frac):
            for (y,x) in pix: out[y,x,3]=a[y,x,3] if a[y,x,3]>0 else 255
    return Image.fromarray(out,"RGBA")

def trim(im):
    a=np.array(im); ys,xs=np.where(a[:,:,3]>16)
    if len(xs)==0: return im
    return im.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))

def fit16(im, size=16):
    """Center an item into a size x size transparent canvas, preserving aspect."""
    im=trim(im); w,h=im.size; s=max(w,h)
    if s>size:
        nw,nh=max(1,round(w*size/s)),max(1,round(h*size/s)); im=im.resize((nw,nh),Image.LANCZOS)
    w,h=im.size; cv=Image.new("RGBA",(size,size),(0,0,0,0)); cv.alpha_composite(im,((size-w)//2,(size-h)//2))
    # harden alpha a touch (drop near-transparent fringe)
    a=np.array(cv); a[:,:,3]=np.where(a[:,:,3]<40,0,a[:,:,3]); return Image.fromarray(a,"RGBA")

def row_slots(arr, n, pad_frac=0.10):
    """Given a sheet that is one row of n evenly spaced item cells, return n (x0,y0,x1,y1) boxes."""
    m=nonbg_mask(arr); H,W=m.shape
    cols=m.sum(0); rows=m.sum(1)
    xcs=np.where(cols> cols.max()*0.04)[0]; ycs=np.where(rows> rows.max()*0.04)[0]
    x0,x1=xcs.min(),xcs.max(); y0,y1=ycs.min(),ycs.max()
    cw=(x1-x0)/n; boxes=[]
    for i in range(n):
        cx0=x0+i*cw; cx1=x0+(i+1)*cw; px=cw*pad_frac
        boxes.append((int(cx0+px),int(y0),int(cx1-px),int(y1+1)))
    return boxes

def checker(sheet_items, labels, cell=96, cols=None):
    cols=cols or len(sheet_items)
    rows=(len(sheet_items)+cols-1)//cols; pad=10; lab_h=18
    W=cols*(cell+pad)+pad; Hh=rows*(cell+pad+lab_h)+pad
    out=Image.new("RGBA",(W,Hh),(44,46,52,255)); from PIL import ImageDraw; d=ImageDraw.Draw(out)
    for i,(im,lb) in enumerate(zip(sheet_items,labels)):
        r,c=divmod(i,cols); x=pad+c*(cell+pad); y=pad+r*(cell+pad+lab_h)
        # checkerboard
        for yy in range(0,cell,12):
            for xx in range(0,cell,12):
                sh=(230,230,235,255) if ((xx//12+yy//12)%2==0) else (200,200,206,255)
                d.rectangle([x+xx,y+yy,x+xx+11,y+yy+11],fill=sh)
        big=im.resize((cell,cell),Image.NEAREST); out.alpha_composite(big,(x,y))
        d.text((x,y+cell+3),lb[:12],fill=(235,235,240,255))
    return out.convert("RGB")
