"""Render the silent, text-led Unboxed explainer. Requires Pillow and FFmpeg."""
from functools import lru_cache
from pathlib import Path
import math
import subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "media"
W, H, FPS, DURATION = 960, 540, 30, 27
INK, WHITE, GREEN, ORANGE = "#050805", "#f7faf6", "#56ff00", "#ff7200"
GRAY, EDGE, GRID, WELL = "#c0c7bf", "#495148", "#141a13", "#0b110a"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"

@lru_cache(maxsize=24)
def font(size, bold=False):
    return ImageFont.truetype(BOLD if bold else MONO, size)

def ease(x):
    x = min(max(x, 0), 1)
    return x*x*(3-2*x)

def step(t, start, end):
    return ease((t-start)/(end-start))

def mix(a, b, p):
    return a+(b-a)*p

def point(a, b, p):
    return tuple(mix(x,y,p) for x,y in zip(a,b))

def label(d, xy, text, size=17, fill=WHITE, bold=False, anchor="lt"):
    d.text(xy, text, fill=fill, font=font(size,bold), anchor=anchor)

def panel(d, x, y, w, h, tag, body, color=GREEN):
    d.rectangle((x,y,x+w,y+h), fill=WELL, outline=color, width=2)
    d.rectangle((x,y,x+4,y+h), fill=color)
    label(d,(x+18,y+13),tag,16,color,True)
    label(d,(x+18,y+39),body,24,WHITE,True)

def cube(d, x, y, s, color=GREEN):
    a=(x,y-s); b=(x+s,y-s*.45); c=(x,y+s*.1); e=(x-s,y-s*.45)
    d.line([a,b,c,e,a], fill=color, width=3)
    d.line([e,(e[0],y+s*.57),(x,y+s*1.12),(b[0],y+s*.57),b], fill=color, width=3)
    d.line([c,(x,y+s*1.12)], fill=color, width=3)

def trace(d, path, progress, color=GREEN):
    segments=[math.dist(a,b) for a,b in zip(path,path[1:])]
    if not segments: return
    left=sum(segments)*min(1,max(0,progress))
    for (a,b), length in zip(zip(path,path[1:]),segments):
        end=point(a,b,min(1,left/length))
        d.line([a,end],fill=color,width=3)
        if left <= length:
            x,y=end
            d.rectangle((x-4,y-4,x+4,y+4),fill=color)
            break
        left-=length

def scene(t):
    im=Image.new("RGB",(W,H),INK); d=ImageDraw.Draw(im)
    for x in range(0,W,24):
        d.line((x,145,x,437),fill=GRID)
    for y in range(145,438,24):
        d.line((0,y,W,y),fill=GRID)
    cube(d,63,33,12)
    label(d,(86,21),"unboxed.",22,WHITE,True)
    labels = ["THE PROBLEM","CAPTURE","FORK","REPLAY & VERIFY","TRY IT"]
    boundaries = [0,5,10,15,22,27]
    n = next(i for i in range(5) if boundaries[i] <= t < boundaries[i+1])
    local = t - boundaries[n]
    label(d,(912,25),f"0{n+1} / {labels[n]}",17,GREEN,True,"rt")
    d.line((48,60,912,60),fill=EDGE)
    headings = ["One shared test environment.","Pin the app and its state.","Fork the same checkpoint.","Replay one job in Fork A.","Try the live browser lab."]
    label(d,(48,83),headings[n],43,WHITE,True)
    if n==0:
        panel(d,318,234,324,88,"SHARED ENVIRONMENT","Same mutable state",ORANGE)
        for i,(tag,x,target) in enumerate([("DEV A",60,318),("DEV B",750,642)]):
            y=242; panel(d,x,y,150,78,tag,"WRITE",GRAY)
            start=(x+150 if i==0 else x,275)
            trace(d,[start,(target,275)],step(local,.28+i*.65,1.05+i*.65),ORANGE)
        if local>1.8: label(d,(480,355),"Your test can affect someone else’s.",25,ORANGE,True,"mt")
        footer="Shared UAT means shared changes."
    elif n==1:
        names=["APP","CONFIG","DATABASE","FILES"]
        for i,name in enumerate(names):
            p=step(local,.1+i*.23,1.45+i*.25)
            x=56+i*220; y=174
            d.rectangle((x,y,x+185,y+54),fill=WELL,outline=EDGE,width=2)
            label(d,(x+92,y+27),name,19,WHITE,True,"mm")
            trace(d,[(x+92,228),(x+92,257),(480,257),(480,284)],p)
        panel(d,280,285,400,86,"CP-001 / CHECKPOINT","Verified, read-only",GREEN)
        footer="Freeze a known-good starting point."
    elif n in (2,3):
        panel(d,52,237,251,92,"CP-001 / SOURCE","4 orders")
        for i,(tag,y) in enumerate([("FORK A",170),("FORK B",322)]):
            p=step(local,.18+i*.25,1.1+i*.25) if n==2 else 1
            base=[(303,280),(480,280),(480,y+42),(626,y+42)]
            trace(d,base,p,color=GREEN)
            if p>.64:
                changed=n==3 and local>=2.0 and i==0
                panel(d,626,y,282,84,tag,"5 orders" if changed else "4 orders",ORANGE if changed else GREEN)
        if n==3 and local>.3:
            label(d,(579,172),"REPLAY",21,ORANGE,True,"rt")
            trace(d,[(496,193),(570,193),(626,212)],step(local,.4,1.9),ORANGE)
        if n==3 and local>3.1:
            label(d,(52,365),"SOURCE UNCHANGED",18,GREEN,True)
            label(d,(520,386),"✓",32,GREEN,True)
        footer="Each fork is an independent, writable copy." if n==2 else "A changes. B and the original stay at four."
    else:
        cube(d,480,250,59)
        label(d,(480,348),"REAL SQLITE / WEBASSEMBLY",31,GREEN,True,"mt")
        label(d,(480,397),"Sample data. No login or server.",23,WHITE,False,"mt")
        footer="Create both forks → Replay order."
    d.rectangle((0,437,W,H),fill=INK)
    d.line((48,449,912,449),fill=EDGE)
    label(d,(48,468),footer,26,WHITE,True)
    d.rectangle((48,516,912,520),fill=EDGE)
    d.rectangle((48,516,48+864*t/DURATION,520),fill=GREEN)
    return im

def main():
    OUT.mkdir(exist_ok=True)
    scene(18.5).save(OUT / "unboxed-explainer-poster.jpg",quality=89,optimize=True)
    args=["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-preset","fast","-crf","20","-maxrate","1200k","-bufsize","1600k","-pix_fmt","yuv420p","-movflags","+faststart",str(OUT / "unboxed-explainer.mp4")]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as p:
        for i in range(DURATION*FPS):
            p.stdin.write(scene(i/FPS).tobytes())
        p.stdin.close()
        if p.wait():
            raise SystemExit(p.returncode)

if __name__ == "__main__":
    main()
