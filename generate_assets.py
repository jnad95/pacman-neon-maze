#!/usr/bin/env python3
import math
import os
import random
import struct
import zlib

random.seed(11)
ASSET_DIR = os.path.join(os.path.dirname(__file__), "assets")
os.makedirs(ASSET_DIR, exist_ok=True)

def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))

def lerp(a, b, t):
    return a + (b - a) * t

def mix(c1, c2, t):
    return tuple(clamp(lerp(a, b, t)) for a, b in zip(c1, c2))

def write_png(path, w, h, pixels):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            r, g, b, a = pixels[y * w + x]
            raw.extend([clamp(r), clamp(g), clamp(b), clamp(a)])
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    out = bytearray(b"\x89PNG\r\n\x1a\n")
    out.extend(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
    out.extend(chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
    out.extend(chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(out)

def blank(w, h, color=(0,0,0,0)):
    return [color for _ in range(w*h)]

def set_px(px, w, h, x, y, color):
    if 0 <= x < w and 0 <= y < h:
        px[y*w+x] = color

def get_px(px, w, h, x, y):
    if 0 <= x < w and 0 <= y < h:
        return px[y*w+x]
    return (0,0,0,0)

def blend_px(px, w, h, x, y, color):
    if not (0 <= x < w and 0 <= y < h):
        return
    br,bg,bb,ba = get_px(px,w,h,x,y)
    sr,sg,sb,sa = color
    sa_f = sa/255.0; ba_f = ba/255.0
    out_a = sa_f + ba_f*(1-sa_f)
    if out_a <= 0:
        set_px(px,w,h,x,y,(0,0,0,0)); return
    out_r = (sr*sa_f + br*ba_f*(1-sa_f))/out_a
    out_g = (sg*sa_f + bg*ba_f*(1-sa_f))/out_a
    out_b = (sb*sa_f + bb*ba_f*(1-sa_f))/out_a
    set_px(px,w,h,x,y,(clamp(out_r),clamp(out_g),clamp(out_b),clamp(out_a*255)))

def fill_circle(px,w,h,cx,cy,r,color_fn):
    for y in range(int(cy-r-2), int(cy+r+2)):
        for x in range(int(cx-r-2), int(cx+r+2)):
            dx,dy=(x+0.5-cx)/r,(y+0.5-cy)/r
            d=math.sqrt(dx*dx+dy*dy)
            if d<=1.0:
                c=color_fn(dx,dy,d)
                if c: blend_px(px,w,h,x,y,c)

def fill_ellipse(px,w,h,cx,cy,rx,ry,color_fn):
    for y in range(int(cy-ry-2), int(cy+ry+2)):
        for x in range(int(cx-rx-2), int(cx+rx+2)):
            dx,dy=(x+0.5-cx)/rx,(y+0.5-cy)/ry
            d=math.sqrt(dx*dx+dy*dy)
            if d<=1.0:
                c=color_fn(dx,dy,d)
                if c: blend_px(px,w,h,x,y,c)

def draw_shadow(px,w,h,cx,cy,rx,ry,alpha=90):
    fill_ellipse(px,w,h,cx,cy,rx,ry, lambda dx,dy,d:(10,10,10,clamp(alpha*(1-d*d))))

def make_floor():
    w=h=32
    px=blank(w,h)
    for y in range(h):
        for x in range(w):
            n = math.sin(x*0.4)*4 + math.cos(y*0.35)*4 + (random.random()-0.5)*10
            base = 28 + n
            # dark stone floor with subtle blue tint
            r=clamp(base*0.8)
            g=clamp(base*0.85)
            b=clamp(base*1.15 + 8)
            # grout lines
            if x % 16 == 0 or y % 16 == 0:
                r=clamp(r-8); g=clamp(g-8); b=clamp(b-6)
            # speckles
            if random.random() < 0.03:
                r=clamp(r+12); g=clamp(g+12); b=clamp(b+15)
            px[y*w+x]=(r,g,b,255)
    write_png(os.path.join(ASSET_DIR,'floor.png'),w,h,px)

def make_wall():
    w=h=32
    px=blank(w,h)
    # deep blue stone wall block
    for y in range(h):
        for x in range(w):
            n=(random.random()-0.5)*12
            r=clamp(18+n)
            g=clamp(28+n*0.8)
            b=clamp(78+n*0.6)
            px[y*w+x]=(r,g,b,255)
    # inner panel
    for y in range(2,h-2):
        for x in range(2,w-2):
            n=(random.random()-0.5)*10
            dx = min(x-2, w-3-x) / 13
            dy = min(y-2, h-3-y) / 13
            edge = min(dx,dy)
            glow = 18 * (1-edge)
            r=clamp(20+glow*0.4+n)
            g=clamp(45+glow*0.8+n)
            b=clamp(120+glow+n)
            px[y*w+x]=(r,g,b,255)
    # neon border highlight
    for i in range(2,w-2):
        for y in (2,3,h-4,h-3):
            blend_px(px,w,h,i,y,(90,170,255,180))
        for x in (2,3,w-4,w-3):
            blend_px(px,w,h,x,i,(70,140,240,160))
    # corner glow
    for (cx,cy) in [(3,3),(28,3),(3,28),(28,28)]:
        for y in range(cy-2,cy+3):
            for x in range(cx-2,cx+3):
                d=math.sqrt((x-cx)**2+(y-cy)**2)
                if d<3: blend_px(px,w,h,x,y,(140,210,255,clamp(120-d*30)))
    # texture noise
    for _ in range(60):
        x,y=random.randint(4,27),random.randint(4,27)
        blend_px(px,w,h,x,y,(120,180,255,random.randint(10,35)))
    write_png(os.path.join(ASSET_DIR,'wall.png'),w,h,px)

def make_pellet():
    w=h=32
    px=blank(w,h,(0,0,0,0))
    fill_circle(px,w,h,16,16,4.5, lambda dx,dy,d:(255,235,190,clamp(255*(1-d*d*0.2))))
    fill_circle(px,w,h,15,15,2.2, lambda dx,dy,d:(255,255,245,clamp(220*(1-d))))
    write_png(os.path.join(ASSET_DIR,'pellet.png'),w,h,px)

def make_power_pellet():
    w=h=32
    px=blank(w,h,(0,0,0,0))
    draw_shadow(px,w,h,17,19,8,4,alpha=60)
    fill_circle(px,w,h,16,16,8.5, lambda dx,dy,d: (
        clamp(255-20*d), clamp(210-30*d + max(0,-dy-dx)*40), clamp(120-20*d), 255))
    fill_circle(px,w,h,14,14,4.5, lambda dx,dy,d:(255,255,230,clamp(200*(1-d))))
    # glow ring
    for y in range(h):
        for x in range(w):
            dx,dy=(x-16)/10.0,(y-16)/10.0
            d=math.sqrt(dx*dx+dy*dy)
            if 0.75<d<1.05:
                blend_px(px,w,h,x,y,(255,200,120,clamp(90*(1-abs(d-0.9)*6))))
    write_png(os.path.join(ASSET_DIR,'power.png'),w,h,px)

def make_pacman(frame=0):
    # frame 0: open, 1: mid, 2: closed-ish
    w=h=64
    px=blank(w,h,(0,0,0,0))
    draw_shadow(px,w,h,33,50,18,7,alpha=95)
    # mouth angle
    mouth = [0.95, 0.45, 0.12][frame]
    direction = 0.0 # facing right, rotation applied in game
    cx,cy,r=31,32,20
    for y in range(h):
        for x in range(w):
            dx,dy=x+0.5-cx,y+0.5-cy
            d=math.sqrt(dx*dx+dy*dy)
            if d>r: continue
            ang = math.atan2(dy,dx)
            # mouth wedge facing right
            if abs(ang) < mouth and frame != 2:
                # inner mouth shading
                if d > r-4:
                    blend_px(px,w,h,x,y,(60,35,10,255))
                continue
            if frame == 2 and abs(ang) < 0.12 and d > r-6:
                blend_px(px,w,h,x,y,(80,45,10,255))
                continue
            nx,ny=dx/r,dy/r
            light=max(0, 1-math.sqrt((nx+0.35)**2 + (ny+0.35)**2)*1.1)
            shade=d/r
            rr=clamp(255 - shade*20 + light*10)
            gg=clamp(210 - shade*35 + light*20)
            bb=clamp(40 - shade*10)
            # subtle texture
            t = math.sin((x+y)*0.4)*2 + (random.random()-0.5)*4
            px[y*w+x]=(clamp(rr+t),clamp(gg+t),clamp(bb+t*0.3),255)
    # rim highlight
    for y in range(h):
        for x in range(w):
            dx,dy=x+0.5-cx,y+0.5-cy
            d=math.sqrt(dx*dx+dy*dy)
            if r-2 < d <= r:
                ang=math.atan2(dy,dx)
                if frame==2 or abs(ang) >= mouth:
                    blend_px(px,w,h,x,y,(255,245,150,120))
    # eye
    ex,ey=36,20
    fill_circle(px,w,h,ex,ey,3.2, lambda dx,dy,d:(35,25,15,255))
    fill_circle(px,w,h,ex+0.8,ey-0.8,1.1, lambda dx,dy,d:(255,255,255,220))
    write_png(os.path.join(ASSET_DIR,f'pacman_{frame}.png'),w,h,px)

def make_ghost(color_name, rgb, frightened=False, eyes_only=False):
    w=h=64
    px=blank(w,h,(0,0,0,0))
    draw_shadow(px,w,h,32,52,17,6,alpha=90)
    if not eyes_only:
        base = (60,80,255) if frightened else rgb
        # body dome
        for y in range(10,50):
            for x in range(10,54):
                dx=(x-32)/22.0
                dy=(y-28)/20.0
                # dome top + rectangular bottom
                in_dome = (dx*dx + dy*dy <= 1.0 and y <= 34) or (abs(x-32) <= 22 and 34 < y <= 44)
                if not in_dome: continue
                nx,ny=dx, (y-28)/22.0
                light=max(0, 1-math.sqrt((nx+0.35)**2 + (ny+0.4)**2)*1.1)
                shade = max(0, dy)*25
                rr=clamp(base[0] + light*35 - shade + (random.random()-0.5)*6)
                gg=clamp(base[1] + light*35 - shade + (random.random()-0.5)*6)
                bb=clamp(base[2] + light*30 - shade + (random.random()-0.5)*6)
                px[y*w+x]=(rr,gg,bb,245)
        # wavy bottom
        for x in range(10,54):
            wave = int(3 * math.sin((x-10)/43*math.pi*4) )
            y0 = 44 + wave
            for y in range(44, 52):
                if y < y0:
                    dx=(x-32)/22.0
                    ny=(y-28)/22.0
                    light=max(0, 1-math.sqrt((dx+0.35)**2 + (ny+0.4)**2)*1.1)
                    rr=clamp(base[0] + light*25 + (random.random()-0.5)*6)
                    gg=clamp(base[1] + light*25 + (random.random()-0.5)*6)
                    bb=clamp(base[2] + light*20 + (random.random()-0.5)*6)
                    px[y*w+x]=(rr,gg,bb,245)
        # highlight rim
        for y in range(12,48):
            for x in range(12,52):
                if px[y*w+x][3] > 0:
                    # edge-ish
                    near_edge = any(get_px(px,w,h,x+dx,y+dy)[3]==0 for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)))
                    if near_edge and y < 40:
                        blend_px(px,w,h,x,y,(255,255,255,60))
        # frightened mouth
        if frightened:
            for i in range(8):
                x = 20 + i*4
                y = 40 + (2 if i%2==0 else -1)
                blend_px(px,w,h,x,y,(220,220,255,220))
                blend_px(px,w,h,x,y+1,(220,220,255,180))

    # eyes (white)
    for ex,ey in [(24,30),(40,30)]:
        fill_ellipse(px,w,h,ex,ey,6,7, lambda dx,dy,d:(245,245,255,255))
    # pupils
    pupil_off = (0,2) if frightened else (2,1)
    for ex,ey in [(24,30),(40,30)]:
        pxp,pyp = ex+pupil_off[0], ey+pupil_off[1]
        fill_circle(px,w,h,pxp,pyp,3.2, lambda dx,dy,d:(40,60,180,255))
        fill_circle(px,w,h,pxp+0.8,pyp-0.8,1.0, lambda dx,dy,d:(255,255,255,230))

    name = f'ghost_{color_name}.png'
    if frightened: name = 'ghost_frightened.png'
    if eyes_only: name = 'ghost_eyes.png'
    write_png(os.path.join(ASSET_DIR,name),w,h,px)

def make_fruit(cherry=False):
    w=h=64
    px=blank(w,h,(0,0,0,0))
    draw_shadow(px,w,h,32,52,16,6,alpha=85)
    if cherry:
        for cx,cy in [(24,38),(40,36)]:
            fill_circle(px,w,h,cx,cy,10, lambda dx,dy,d: (
                clamp(180-60*d + max(0,-dx-dy)*70),
                clamp(30 + 15*(1-d)),
                clamp(45 + 20*(1-d)), 255))
            fill_circle(px,w,h,cx-3,cy-3,3.5, lambda dx,dy,d:(255,200,200,clamp(170*(1-d))))
        # stems
        for i in range(18):
            t=i/17
            x=int(24 + t*8); y=int(28 - t*16)
            blend_px(px,w,h,x,y,(90,140,50,255))
            x2=int(40 - t*8); y2=int(26 - t*14)
            blend_px(px,w,h,x2,y2,(90,140,50,255))
        # leaf
        for y in range(8,18):
            for x in range(30,42):
                dx=(x-36)/6.0; dy=(y-13)/4.5
                if abs(dx)+abs(dy)*0.9<=1.0:
                    blend_px(px,w,h,x,y,(70,160,55,255))
        name='cherry.png'
    else:
        # strawberry
        fill_ellipse(px,w,h,32,36,14,16, lambda dx,dy,d: (
            clamp(210-60*d + max(0,-dx-dy)*60),
            clamp(45 + 20*(1-d)),
            clamp(55 + 20*(1-d)), 255))
        for i in range(20):
            a=i*2*math.pi/20
            for r in [0.35,0.6,0.82]:
                sx=int(32+math.cos(a+r)*r*10)
                sy=int(36+math.sin(a+r)*r*11)
                blend_px(px,w,h,sx,sy,(255,235,120,220))
        # leaves on top
        for leaf in range(5):
            a = -math.pi/2 + (leaf-2)*0.45
            for t in range(10):
                tt=t/9
                x=int(32+math.cos(a)*tt*10)
                y=int(22+math.sin(a)*tt*6 - (1-abs(leaf-2)/2)*3)
                blend_px(px,w,h,x,y,(60,150,50,255))
                blend_px(px,w,h,x,y+1,(50,130,40,255))
        fill_circle(px,w,h,31,20,3.5, lambda dx,dy,d:(255,220,180,clamp(180*(1-d))))
        name='strawberry.png'
    write_png(os.path.join(ASSET_DIR,name),w,h,px)

def main():
    make_floor()
    make_wall()
    make_pellet()
    make_power_pellet()
    for i in range(3): make_pacman(i)
    make_ghost('red',(235,70,70))
    make_ghost('pink',(255,150,190))
    make_ghost('cyan',(80,230,230))
    make_ghost('orange',(255,170,70))
    make_ghost('frightened',(60,80,255), frightened=True)
    make_ghost('eyes',(255,255,255), eyes_only=True)
    make_fruit(cherry=True)
    make_fruit(cherry=False)
    print('generated', len(os.listdir(ASSET_DIR)), 'assets')

if __name__ == '__main__':
    main()
