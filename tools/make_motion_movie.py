#!/usr/bin/env python3
"""ShweQuiz movie-frame motion builder (Yan approved demo v2 edges 2026-12-18).
Drawn frames only — NO morph/warp interpolation (morph caused blur+dizziness).
Pipeline reused from movie-frame-build-v2.py: bg-field matte, shadow suppression,
interior fill, ~1px AA edge, color decontamination, one scale per sheet,
integer offsets, premultiplied Lanczos downscale.
Output: assets/js/motion.js  (window.SQ_MOTION, same player API)
Frame 260x338 (display 66-210px CSS -> supersampled, sharp edges)."""
import numpy as np, os, io, base64, json
from PIL import Image
from scipy import ndimage

BASE = os.path.expanduser('~/workspace/shwequiz/')
REPO = BASE + 'quiz-repo/'
FW, FH, TARGET_H = 260, 338, 304
BASE_Y = FH - 10

SHEETS = {
 'host_wave_a':'media-generation-animation-frame-sheet-of-the-e-0-41e118ac-5de1-4a07-90d1-14aa729ac206.webp',
 'host_wave_b':'media-generation-continue-this-exact-animation-0-907f5594-1993-428d-b30b-f924d49052ab.webp',
 'host_talk_a':'media-generation-animation-frame-sheet-of-the-e-0-c7f1a683-110d-46bf-b16f-5fd5248450e7.webp',
 'host_talk_b':'media-generation-continue-this-exact-animation-0-5925c3e3-484c-47e8-b738-3b9c5f5a7989.webp',
 'taikpon_celeb_a':'media-generation-animation-frame-sheet-of-the-f-0-8b3bd0aa-2d01-46ad-91e6-da27a1f1c97c.webp',
 'taikpon_celeb_b':'media-generation-continue-this-exact-animation-0-d1c0ec8c-b7de-43eb-bc4d-7675956096dd.webp',
 'acheik_celeb':'media-generation-animation-frame-sheet-of-the-s-0-0c8b67e0-18f8-45e0-bc36-d832460a72f7.webp',
 'modern_celeb':'media-generation-animation-frame-sheet-of-the-t-0-2cf0f27a-44cd-4f49-b2c9-117bde2d07e8.webp',
 'shan_celeb':'media-generation-animation-frame-sheet-of-the-f-0-2b36e099-a8fc-4aa3-a0ec-9e27412edcad.webp',
 'golden_celeb':'media-generation-animation-frame-sheet-of-the-f-0-d904e9e4-fd0d-4e8a-b026-b85c38e42915.webp',
 'host_wave_c':'media-generation-same-exact-chibi-female-host-p-0-38795d2e-ad43-42d6-93af-5390748814e7.webp',
 'host_wave_d':'media-generation-same-exact-chibi-female-host-p-0-df45dc82-671a-4b4b-8910-80b1a6143f6c.webp',
 'host_talk_c':'media-generation-same-exact-chibi-female-host-p-0-cc91fb4e-f6cd-462c-92e5-e7b01dd10193.webp',
 'host_talk_d':'media-generation-same-exact-chibi-female-host-p-0-60a8e7e8-6a27-444f-9b3e-8a4ed2bb5e2b.webp',
 # v31 idle sheets (8 drawn frames each: breathing/blink/sway) + glasses celebrate
 'host_idle':'idle-v31/host-idle-sheet.webp',
 'taikpon_idle':'idle-v31/taikpon-idle-sheet.webp',
 'acheik_idle':'idle-v31/acheik-idle-sheet.webp',
 'modern_idle':'idle-v31/modern-idle-sheet.webp',
 'shan_idle':'idle-v31/shan-idle-8f.webp',
 'golden_idle':'idle-v31/golden-idle-8f.webp',
 'glasses_idle':'idle-v31/glasses-idle-8f.webp',
 'glasses_celeb':'idle-v31/glasses-celebrate-8f.webp',
}

def bg_field(a):
    small = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((290,136))).astype(np.float32)
    h,w,_ = small.shape; yy,xx = np.mgrid[0:h,0:w]; x = xx/w*2-1; y = yy/h*2-1
    feats = [np.ones_like(x),x,y,x*x,y*y,x*y]
    F = np.stack([f.ravel() for f in feats],1)
    mask = np.zeros((h,w),bool); mask[:2]=mask[-2:]=True; mask[:,:2]=mask[:,-2:]=True
    coef,_,_,_ = np.linalg.lstsq(F[mask.ravel()], small.reshape(-1,3)[mask.ravel()], rcond=None)
    bg = (F@coef).reshape(h,w,3)
    return np.asarray(Image.fromarray(np.clip(bg,0,255).astype(np.uint8)).resize((a.shape[1],a.shape[0]),Image.BILINEAR)).astype(np.float32)

def cutout(a):
    bg = bg_field(a)
    d = np.linalg.norm(a-bg,axis=2)
    ca = a/(a.sum(2,keepdims=True)+1e-6); cb = bg/(bg.sum(2,keepdims=True)+1e-6)
    cd = np.linalg.norm(ca-cb,axis=2)
    alpha = np.clip((d-15)/24,0,1)
    alpha[(cd<0.12)&(a.sum(2)<bg.sum(2))&(d<75)] = 0
    mask = alpha>0.4
    lab,n = ndimage.label(mask)
    sizes = ndimage.sum(mask,lab,range(1,n+1))
    big = np.isin(lab,[i+1 for i,s in enumerate(sizes) if s>20000])
    dist = ndimage.distance_transform_edt(~big)
    keep = np.isin(lab,[i+1 for i,s in enumerate(sizes) if s>400 and (s>20000 or dist[lab==i+1].min()<12)])
    alpha = np.where(keep,alpha,0)
    filled = ndimage.binary_fill_holes(ndimage.binary_closing(keep,iterations=3))
    interior = ndimage.binary_erosion(filled,iterations=3)
    alpha = np.maximum(alpha,interior.astype(np.float32))
    eroded = ndimage.binary_erosion(filled,iterations=2)
    band = ndimage.binary_dilation(eroded,iterations=1)
    a2 = np.clip((alpha-0.45)/0.35,0,1)
    alpha = np.where(eroded,1.0,np.where(band,a2,0.0)).astype(np.float32)
    aa = np.maximum(alpha,1e-3)[...,None]
    fg = np.clip((a-(1-alpha[...,None])*bg)/aa,0,255)
    fg = np.where(alpha[...,None]>0.02,fg,0)
    return np.dstack([fg,alpha*255]).astype(np.float32)

def figures(rgba, n=4):
    alpha = rgba[...,3]>40
    col = alpha.sum(0); w = len(col); bounds = [0]
    win = 140 if n == 4 else 70
    for q in range(1,n):
        lo,hi = int(w*q/n)-win, int(w*q/n)+win
        bounds.append(lo+int(np.argmin(col[lo:hi])))
    bounds.append(w)
    figs = []
    for i in range(n):
        sub = alpha[:,bounds[i]:bounds[i+1]]
        ys,xs = np.where(sub)
        figs.append((bounds[i]+xs.min(),ys.min(),bounds[i]+xs.max()+1,ys.max()+1))
    return figs

def place(crop, scale, jump_src=0):
    nw,nh = max(1,round(crop.shape[1]*scale)), max(1,round(crop.shape[0]*scale))
    pm = crop.copy(); pm[...,:3] *= pm[...,3:4]/255
    im = Image.fromarray(np.clip(pm,0,255).astype(np.uint8)).resize((nw,nh),Image.LANCZOS)
    arr = np.asarray(im).astype(np.float32)
    aa = np.maximum(arr[...,3:4]/255,1e-3)
    arr[...,:3] = np.clip(arr[...,:3]/aa,0,255); arr[...,3] = np.clip(arr[...,3],0,255)
    arr[arr[...,3]<8] = 0
    canvas = np.zeros((FH,FW,4),np.float32)
    dx = max(0,min(FW-nw,round(FW/2-nw/2)))
    dy = max(0,min(FH-nh,round(BASE_Y-nh-jump_src*scale)))
    canvas[dy:dy+nh,dx:dx+nw] = arr
    return canvas

_cache = {}
def sheet_frames(key, n=4):
    if key in _cache: return _cache[key]
    a = np.asarray(Image.open(BASE+SHEETS[key]).convert('RGB')).astype(np.float32)
    rgba = cutout(a); boxes = figures(rgba, n)
    floor = max(b[3] for b in boxes)
    ref = max(b[3]-b[1] for b in boxes if floor-b[3]<30)
    scale = TARGET_H/ref
    frames = [place(rgba[y0:y1,x0:x1], scale, max(0,floor-y1)) for (x0,y0,x1,y1) in boxes]
    print(key,'boxes',[(b[2]-b[0],b[3]-b[1]) for b in boxes],'scale',round(scale,3))
    _cache[key] = frames
    return frames

def cutout_light(a):
    """v31 idle sheets: near-white bg, figures fill frame (bg_field fit fails).
    Flood-fill background from cell borders: low-saturation bright pixels.
    Interior whites (eyes/shirt) survive because not border-connected."""
    mn = a.min(2); sat = a.max(2)-mn
    bg_like = (mn > 198) & (sat < 34)
    lab, n = ndimage.label(bg_like)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:,0], lab[:,-1]]))) - {0}
    bg = np.isin(lab, list(border))
    # alpha feather: distance from near-white bg colour
    d = np.linalg.norm(a - np.array([248.,247.,245.]), axis=2)
    alpha = np.clip((d-14)/30, 0, 1)
    alpha = np.where(bg, np.minimum(alpha, 0.15), alpha)
    mask = alpha > 0.4
    lab2, n2 = ndimage.label(mask)
    if n2:
        sizes = ndimage.sum(mask, lab2, range(1, n2+1))
        big = np.argmax(sizes) + 1
        dist = ndimage.distance_transform_edt(lab2 != big)
        keep = np.isin(lab2, [i+1 for i, sz in enumerate(sizes)
                               if i+1 == big or (sz > 120 and dist[lab2 == i+1].min() < 10)])
        alpha = np.where(keep, alpha, 0)
        filled = ndimage.binary_fill_holes(ndimage.binary_closing(keep, iterations=2))
        interior = ndimage.binary_erosion(filled, iterations=2)
        alpha = np.maximum(alpha, interior.astype(np.float32))
        eroded = ndimage.binary_erosion(filled, iterations=1)
        band = ndimage.binary_dilation(eroded, iterations=1)
        a2 = np.clip((alpha-0.45)/0.35, 0, 1)
        alpha = np.where(eroded, 1.0, np.where(band, a2, 0.0)).astype(np.float32)
    aa = np.maximum(alpha, 1e-3)[..., None]
    bgc = np.array([248., 247., 245.])
    fg = np.clip((a - (1-alpha[..., None])*bgc)/aa, 0, 255)
    fg = np.where(alpha[..., None] > 0.02, fg, 0)
    return np.dstack([fg, alpha*255]).astype(np.float32)

def sheet_frames_light(key, n=8):
    if key in _cache: return _cache[key]
    a = np.asarray(Image.open(BASE+SHEETS[key]).convert('RGB')).astype(np.float32)
    cw = a.shape[1]//n
    cells = []
    for i in range(n):
        rgba = cutout_light(a[:, i*cw:(i+1)*cw])
        ys, xs = np.where(rgba[..., 3] > 40)
        cells.append((rgba, (xs.min(), ys.min(), xs.max()+1, ys.max()+1)))
    heights = sorted(b[3]-b[1] for _, b in cells)
    ref = heights[len(heights)//2]
    floor = max(b[3] for _, b in cells)
    scale = TARGET_H/ref
    frames = [place(rgba[y0:y1, x0:x1], scale, max(0, floor-y1))
              for rgba, (x0, y0, x1, y1) in cells]
    print(key, 'light boxes', [(b[2]-b[0], b[3]-b[1]) for _, b in cells], 'scale', round(scale, 3))
    _cache[key] = frames
    return frames


def pose_frame(path):
    """Existing transparent pose cutout -> normalized frame (uniform scale only)."""
    im = Image.open(REPO+path).convert('RGBA')
    arr = np.asarray(im).astype(np.float32)
    ys,xs = np.where(arr[...,3]>40)
    crop = arr[ys.min():ys.max()+1, xs.min():xs.max()+1]
    return place(crop, TARGET_H/crop.shape[0])

def pingpong(frames):
    return frames + frames[-2:0:-1]

def timeline24_host(frames16):
    # Yan: "24 frame သုံး" — 24-step timeline @24fps on ones.
    # 16 unique drawings + 8 holds (start anticipation x2, extreme holds
    # after each 4-frame group, settle x2). NO morph interpolation.
    idx = [0,0, 0,1,2,3,3, 4,5,6,7,7, 8,9,10,11,11, 12,13,14,15,15,15,15]
    assert len(idx) == 24, len(idx)
    return [frames16[i] for i in idx]

def timeline24_celeb4(f4):
    # 4 unique drawings on twos, ping-pong, x2 cycles = 24 steps @24fps
    cyc = [0,0,1,1,2,2,3,3,2,2,1,1]
    return [f4[i] for i in cyc*2]

def timeline24_celeb8(f8):
    # 8 unique drawings on twos forward (16) + last-4 reverse on twos (8) = 24
    idx = [i for i in range(8) for _ in (0,1)] + [i for i in (6,5,4,3) for _ in (0,1)]
    assert len(idx) == 24
    return [f8[i] for i in idx]

def timeline_idle8(f8):
    # v31 idle: 8 unique drawn frames, 32-step timeline @8fps = 4.0s loop.
    # Mostly neutral/breathing holds; blink (half->closed->half) brief at ~2s,
    # so blink repeats every ~4s naturally. NO morph, NO transform slide.
    idx = [0]*6 + [1]*4 + [6]*4 + [7]*2 + [0]*4 + [2,3,3,4] + [0]*4 + [5]*3 + [7]
    assert len(idx) == 32, len(idx)
    return [f8[i] for i in idx]

CHARS = ['taikpon','acheik','modern','shan','golden','glasses']
data = {}

# host: idle hold, wave 8f ping-pong, talk 8f ping-pong, celebrate hold
host_rows = [
    ('idle',      timeline_idle8(sheet_frames_light('host_idle',8)), True),
    ('wave',      timeline24_host(sheet_frames('host_wave_a')+sheet_frames('host_wave_b')+sheet_frames('host_wave_c')+sheet_frames('host_wave_d')), True),
    ('talk',      timeline24_host(sheet_frames('host_talk_a')+sheet_frames('host_talk_b')+sheet_frames('host_talk_c')+sheet_frames('host_talk_d')), True),
    ('celebrate', [pose_frame('assets/img/host-celebrate.webp')], True),
]
data['host'] = host_rows

for c in CHARS:
    if c == 'taikpon':
        allf = sheet_frames('taikpon_celeb_a')+sheet_frames('taikpon_celeb_b')
        celeb = [allf[i] for i in (4,0,1,5,6,2,3,7)]
        celeb = timeline24_celeb8(celeb)     # 24 steps @24fps then idle
    elif c == 'glasses':
        celeb = timeline24_celeb8(sheet_frames_light('glasses_celeb',8))  # v31 drawn sheet
    else:
        f4 = sheet_frames(c+'_celeb')
        celeb = timeline24_celeb4(f4)        # 24 steps @24fps then idle
    data[c] = [
        ('idle',      timeline_idle8(sheet_frames_light(c+'_idle',8)), True),
        ('think',     [pose_frame(f'assets/img/char-{c}-think.webp')], True),
        ('celebrate', celeb, True),
    ]

out = {}
for char, rows in data.items():
    # dedupe hold frames: store unique drawings only, seq.order maps timeline
    uniq_rows = []
    for name,frames,loop in rows:
        uniq, order = [], []
        for f in frames:
            for i,u in enumerate(uniq):
                if u is f: order.append(i); break
            else:
                order.append(len(uniq)); uniq.append(f)
        uniq_rows.append((name,uniq,order,loop))
    maxn = max(len(r[1]) for r in uniq_rows)
    sheet = Image.new('RGBA',(FW*maxn, FH*len(rows)),(0,0,0,0))
    seqs = {}
    for ri,(name,uniq,order,loop) in enumerate(uniq_rows):
        for ci,f in enumerate(uniq):
            sheet.paste(Image.fromarray(f.astype(np.uint8)),(ci*FW,ri*FH))
        seqs[name] = {'row':ri,'n':len(order),'fps':24 if len(order)>1 else 12,'loop':loop}
        if len(order) != len(uniq): seqs[name]['order'] = order
        if not loop: seqs[name]['then'] = 'idle'
    if char != 'host':
        seqs['thinkhold'] = dict(seqs['think'])
    buf = io.BytesIO(); sheet.save(buf,'WEBP',quality=82,method=4)
    uri = 'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()
    out[char] = {'fw':FW,'fh':FH,'seqs':seqs,'sheet':uri}
    print(char, sheet.size, len(buf.getvalue()), {k:v['n'] for k,v in seqs.items()})

header = ("/* ရွှေဉာဏ်စမ်း movie-frame motion — drawn frames only, NO morph "
          "(Yan approved demo v2 edges 2026-12-18; morph blur/dizziness removed).\n"
          "   24-frame timelines @24fps on ones (Yan: 24 frame): host wave/talk 16 unique drawings + 8 holds;\n"
          "   taikpon celebrate 8 unique on twos; other celebrate 4 unique on twos ping-pong x2.\n"
          "   v31 idle: host+6 contestants 8 unique drawn frames each (breathing/blink/sway),\n"
          "   32-step timeline @8fps = 4s loop, blink every ~4s. Glasses celebrate 8 drawn.\n"
          "   think single drawn pose hold; host celebrate pose hold.\n"
          "   Generator: tools/make_motion_movie.py */\n")
with open(REPO+'assets/js/motion.js','w') as fh:
    fh.write(header+'window.SQ_MOTION='+json.dumps(out,separators=(',',':'))+';\n')
print('motion.js bytes', os.path.getsize(REPO+'assets/js/motion.js'))
