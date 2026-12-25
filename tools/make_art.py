#!/usr/bin/env python3
"""Crank Before Rain art: original PIL-drawn sprites only.

Storm-dusk Anatolian town: slate sky, warm stone streets,
lit windows, terracotta roofs, the blue pool house. Item
icons (wrench, lamp, rope, hammer, saw, bucket, crank,
pliers, key) drawn from simple shapes. No AI images.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art")
os.makedirs(ART, exist_ok=True)
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
INK = (38, 34, 44)
CREAM = (250, 240, 214)
GOLD = (246, 198, 74)

SPRITES = []


def save(img, name):
    img.save(os.path.join(ART, name))
    SPRITES.append(name[:-4])
    print(name, img.size)


def background():
    W, H = 1136, 640
    img = Image.new("RGB", (W, H), (52, 66, 92))
    d = ImageDraw.Draw(img, "RGBA")
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)],
               fill=(int(44 + 30 * t), int(58 + 34 * t),
                     int(86 + 30 * t)))
    rng = random.Random(38)
    # storm clouds
    for cx, cy, s in [(150, 46, 130), (430, 30, 170),
                      (740, 52, 150), (1020, 36, 160)]:
        for dx, dy, r in [(-70, 8, 52), (0, -12, 68),
                          (72, 10, 50), (20, 16, 56)]:
            d.ellipse([cx + dx * s // 130 - r * s // 130,
                       cy + dy - r * s // 170,
                       cx + dx * s // 130 + r * s // 130,
                       cy + dy + r * s // 170],
                      fill=(58, 68, 92, 235))
        d.ellipse([cx - s // 2, cy + 6, cx + s // 2, cy + 34],
                  fill=(46, 56, 80, 200))
    # distant hills
    d.polygon([(0, 300), (180, 190), (360, 280), (560, 175),
               (760, 275), (950, 195), (1136, 285),
               (1136, 640), (0, 640)], fill=(74, 92, 104))
    d.polygon([(0, 380), (240, 285), (480, 365), (720, 280),
               (960, 360), (1136, 300), (1136, 640), (0, 640)],
              fill=(96, 104, 92))
    # town ground
    d.rectangle([0, 430, W, H], fill=(128, 112, 88))
    for _ in range(260):
        x, y = rng.uniform(0, W), rng.uniform(435, H)
        r = rng.uniform(2, 7)
        d.ellipse([x - r, y - r / 2, x + r, y + r / 2],
                  fill=(110, 96, 74, 120))
    # far rooftops silhouette with lit windows
    x = -20
    while x < W:
        w = rng.randint(70, 130)
        h = rng.randint(46, 96)
        base = 448
        d.rectangle([x, base - h, x + w, base],
                    fill=(88, 78, 86))
        d.polygon([(x - 6, base - h), (x + w // 2, base - h - 30),
                   (x + w + 6, base - h)], fill=(122, 72, 58))
        for _ in range(rng.randint(1, 3)):
            wx = x + rng.randint(10, max(11, w - 24))
            wy = base - h + rng.randint(12, max(13, h - 24))
            d.rectangle([wx, wy, wx + 11, wy + 14],
                        fill=(255, 206, 110, 220))
        x += w + rng.randint(4, 26)
    # faint rain streaks
    for _ in range(150):
        x, y = rng.uniform(0, W), rng.uniform(0, H - 30)
        d.line([(x, y), (x - 5, y + 22)],
               fill=(190, 215, 240, 70), width=2)
    save(img, "background.png")


def title():
    W, H = 860, 230
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([6, 6, W - 6, H - 6], 26,
                        fill=(24, 34, 56, 238),
                        outline=GOLD, width=5)
    # rain streaks inside
    rng = random.Random(7)
    for _ in range(60):
        x, y = rng.uniform(20, W - 20), rng.uniform(16, H - 40)
        d.line([(x, y), (x - 4, y + 18)],
               fill=(150, 190, 230, 90), width=2)
    words = [("CRANK", GOLD), ("BEFORE", CREAM),
             ("RAIN", (140, 205, 240))]
    fs = 92
    while fs > 20:
        font = ImageFont.truetype(SERIF, fs)
        total = sum(d.textbbox((0, 0), w, font=font)[2]
                    for w, _c in words) + 44
        if total <= W - 70:
            break
        fs -= 4
    x = (W - total) // 2
    for w, col in words:
        d.text((x, 78), w, font=font, anchor="lm", fill=col,
               stroke_width=3, stroke_fill=INK)
        x += d.textbbox((0, 0), w, font=font)[2] + 22
    sub = ImageFont.truetype(BOLD, 30)
    d.text((W // 2, 168), "one borrowed tool at a time",
           font=sub, anchor="mm", fill=(214, 226, 240))
    save(img, "title.png")


def house(name, wall, roof, kind="house"):
    W, H = 150, 140
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([14, H - 18, W - 14, H - 2], fill=(0, 0, 0, 70))
    d.rounded_rectangle([24, 52, W - 24, H - 12], 6, fill=wall,
                        outline=INK, width=4)
    d.polygon([(12, 56), (W // 2, 10), (W - 12, 56)],
              fill=roof, outline=INK)
    d.line([(12, 56), (W // 2, 10), (W - 12, 56)], fill=INK,
           width=4)
    # door
    d.rounded_rectangle([W // 2 - 15, 88, W // 2 + 15, H - 12],
                        8, fill=(92, 60, 40), outline=INK,
                        width=3)
    d.ellipse([W // 2 + 5, 106, W // 2 + 12, 113], fill=GOLD)
    # lit windows
    for wx in (36, W - 58):
        d.rounded_rectangle([wx, 68, wx + 22, 92], 4,
                            fill=(255, 210, 110), outline=INK,
                            width=3)
        d.line([(wx + 11, 68), (wx + 11, 92)], fill=INK,
               width=2)
    if kind == "workshop":
        # gear sign
        cx, cy, r = W // 2, 40, 17
        for a in range(0, 360, 45):
            x = cx + (r + 5) * math.cos(math.radians(a))
            y = cy + (r + 5) * math.sin(math.radians(a))
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=GOLD,
                      outline=INK, width=2)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GOLD,
                  outline=INK, width=3)
        d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7],
                  fill=(24, 34, 56), outline=INK, width=2)
    elif kind == "pool":
        # blue pool oval in front + wave
        d.ellipse([16, H - 34, W - 16, H - 6],
                  fill=(64, 170, 220), outline=INK, width=3)
        for wx in (38, 68, 98):
            d.arc([wx, H - 30, wx + 26, H - 12], 180, 360,
                  fill=(230, 248, 255), width=3)
        d.rectangle([W // 2 - 4, 14, W // 2 + 4, 44], fill=INK)
        d.polygon([(W // 2 + 4, 14), (W // 2 + 34, 22),
                   (W // 2 + 4, 32)], fill=(232, 102, 76),
                  outline=INK)
    save(img, name)


def player():
    W, H = 96, 118
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([16, H - 14, W - 16, H - 2], fill=(0, 0, 0, 80))
    # legs + boots
    d.rectangle([34, 84, 45, 106], fill=(52, 58, 84))
    d.rectangle([52, 84, 63, 106], fill=(52, 58, 84))
    d.rounded_rectangle([28, 103, 48, 112], 4, fill=INK)
    d.rounded_rectangle([50, 103, 70, 112], 4, fill=INK)
    # yellow rain coat
    d.polygon([(30, 44), (66, 44), (72, 90), (24, 90)],
              fill=(246, 190, 56), outline=INK)
    d.line([(48, 46), (48, 88)], fill=(196, 140, 30), width=3)
    for y in (58, 72):
        d.ellipse([44, y, 52, y + 8], fill=INK)
    # arms
    d.line([(32, 50), (16, 74)], fill=(246, 190, 56), width=11)
    d.line([(64, 50), (80, 72)], fill=(246, 190, 56), width=11)
    d.ellipse([9, 68, 23, 82], fill=(238, 190, 150),
              outline=INK, width=2)
    d.ellipse([73, 66, 87, 80], fill=(238, 190, 150),
              outline=INK, width=2)
    # head + hat
    d.ellipse([32, 12, 64, 46], fill=(238, 190, 150),
              outline=INK, width=3)
    d.ellipse([40, 28, 45, 34], fill=INK)
    d.ellipse([52, 28, 57, 34], fill=INK)
    d.arc([40, 30, 56, 44], 15, 165, fill=INK, width=2)
    d.polygon([(26, 18), (70, 18), (60, 2), (36, 2)],
              fill=(52, 120, 130), outline=INK)
    d.rectangle([22, 16, 74, 22], fill=(40, 96, 106),
                outline=INK, width=2)
    save(img, "player.png")


def item_icon(idx):
    W = H = 104
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    steel = (176, 188, 200)
    dark = (96, 106, 120)
    if idx == 1:  # wrench
        d.line([(34, 78), (66, 42)], fill=steel, width=17)
        d.line([(34, 78), (66, 42)], fill=dark, width=5)
        d.ellipse([56, 14, 94, 52], fill=steel, outline=INK,
                  width=4)
        d.polygon([(74, 8), (98, 20), (80, 40), (64, 30)],
                  fill=(0, 0, 0, 0))
        d.ellipse([68, 26, 84, 42], fill=(24, 34, 56),
                  outline=INK, width=3)
        d.ellipse([24, 68, 46, 90], fill=steel, outline=INK,
                  width=4)
    elif idx == 2:  # lamp
        d.arc([36, 4, 68, 34], 180, 360, fill=INK, width=5)
        d.polygon([(34, 30), (70, 30), (78, 48), (26, 48)],
                  fill=(52, 58, 66), outline=INK)
        d.rounded_rectangle([30, 46, 74, 88], 8,
                            fill=(255, 214, 110), outline=INK,
                            width=4)
        d.ellipse([42, 56, 62, 80], fill=(255, 244, 190))
        d.rectangle([26, 86, 78, 96], fill=(52, 58, 66),
                    outline=INK, width=3)
    elif idx == 3:  # rope coil
        for r, col in [(38, (196, 158, 96)), (28, (216, 178, 112)),
                       (18, (196, 158, 96))]:
            d.ellipse([52 - r, 52 - r, 52 + r, 52 + r],
                      outline=col, width=11)
            d.ellipse([52 - r, 52 - r, 52 + r, 52 + r],
                      outline=(140, 108, 60), width=2)
        d.line([(78, 76), (96, 94)], fill=(196, 158, 96),
               width=10)
    elif idx == 4:  # hammer
        d.line([(36, 88), (62, 44)], fill=(150, 104, 62),
               width=15)
        d.rounded_rectangle([38, 16, 92, 44], 6, fill=steel,
                            outline=INK, width=4)
        d.polygon([(38, 16), (16, 26), (38, 44)], fill=dark,
                   outline=INK)
    elif idx == 5:  # saw
        d.polygon([(14, 70), (78, 30), (86, 46), (30, 84)],
                  fill=steel, outline=INK)
        for i in range(7):
            x, y = 22 + i * 9, 78 - i * 5
            d.polygon([(x, y), (x + 7, y - 3), (x + 3, y + 7)],
                      fill=dark)
        d.rounded_rectangle([72, 22, 98, 58], 8,
                            fill=(150, 104, 62), outline=INK,
                            width=4)
        d.rounded_rectangle([79, 31, 91, 49], 5,
                            fill=(24, 34, 56))
    elif idx == 6:  # bucket
        d.arc([24, 16, 80, 58], 180, 360, fill=dark, width=5)
        d.polygon([(24, 40), (80, 40), (72, 92), (32, 92)],
                  fill=(64, 150, 190), outline=INK)
        d.rectangle([24, 40, 80, 52], fill=(120, 200, 235),
                    outline=INK, width=3)
        d.line([(36, 58), (40, 86)], fill=(180, 228, 250),
               width=5)
    elif idx == 7:  # crank
        d.ellipse([14, 38, 50, 74], fill=GOLD, outline=INK,
                  width=4)
        d.ellipse([26, 50, 38, 62], fill=(24, 34, 56),
                  outline=INK, width=3)
        d.line([(44, 48), (74, 24)], fill=steel, width=13)
        d.line([(74, 24), (74, 52)], fill=steel, width=13)
        d.rounded_rectangle([62, 46, 88, 66], 9,
                            fill=(196, 84, 60), outline=INK,
                            width=4)
    elif idx == 8:  # pliers
        d.line([(38, 88), (58, 44)], fill=(196, 84, 60),
               width=13)
        d.line([(68, 88), (52, 44)], fill=(196, 84, 60),
               width=13)
        d.polygon([(46, 48), (38, 14), (52, 10), (58, 42)],
                  fill=steel, outline=INK)
        d.polygon([(60, 48), (70, 14), (56, 10), (50, 42)],
                  fill=dark, outline=INK)
        d.ellipse([47, 40, 61, 54], fill=GOLD, outline=INK,
                  width=3)
    elif idx == 9:  # key
        d.ellipse([16, 30, 56, 70], outline=GOLD, width=13)
        d.ellipse([16, 30, 56, 70], outline=(160, 116, 30),
                  width=3)
        d.line([(50, 58), (88, 84)], fill=GOLD, width=13)
        d.line([(76, 76), (86, 64)], fill=GOLD, width=10)
        d.line([(86, 84), (96, 72)], fill=GOLD, width=10)
    save(img, "item%d.png" % idx)


def misc():
    # panel
    img = Image.new("RGBA", (640, 470), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([4, 4, 636, 466], 24,
                        fill=(24, 34, 56, 242), outline=GOLD,
                        width=4)
    save(img, "panel.png")
    # star
    img = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    pts = []
    for i in range(10):
        r = 42 if i % 2 == 0 else 18
        a = -math.pi / 2 + i * math.pi / 5
        pts.append((48 + r * math.cos(a), 48 + r * math.sin(a)))
    d.polygon(pts, fill=(255, 255, 255), outline=INK)
    save(img, "star.png")
    # lock
    img = Image.new("RGBA", (80, 96), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.arc([18, 8, 62, 56], 180, 360, fill=(210, 218, 228),
          width=11)
    d.rounded_rectangle([10, 40, 70, 90], 10, fill=GOLD,
                        outline=INK, width=4)
    d.ellipse([33, 56, 47, 70], fill=INK)
    d.rectangle([37, 64, 43, 80], fill=INK)
    save(img, "lock.png")
    # check
    img = Image.new("RGBA", (80, 80), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([6, 6, 74, 74], fill=(96, 190, 130), outline=INK,
              width=4)
    d.line([(22, 42), (36, 56), (60, 26)], fill=(255, 255, 255),
           width=9)
    save(img, "check.png")
    # rain drop particle
    img = Image.new("RGBA", (28, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.line([(20, 4), (10, 38)], fill=(255, 255, 255), width=6)
    save(img, "particle.png")
    # clock
    img = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([8, 8, 88, 88], fill=CREAM, outline=INK, width=5)
    for a in range(0, 360, 30):
        x1 = 48 + 32 * math.cos(math.radians(a))
        y1 = 48 + 32 * math.sin(math.radians(a))
        x2 = 48 + 38 * math.cos(math.radians(a))
        y2 = 48 + 38 * math.sin(math.radians(a))
        d.line([(x1, y1), (x2, y2)], fill=INK, width=3)
    d.line([(48, 48), (48, 24)], fill=INK, width=6)
    d.line([(48, 48), (66, 58)], fill=(196, 84, 60), width=6)
    d.ellipse([42, 42, 54, 54], fill=INK)
    save(img, "clock.png")
    # cloud
    img = Image.new("RGBA", (220, 110), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    for cx, cy, r in [(60, 70, 38), (110, 52, 46), (162, 70, 36)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r],
                  fill=(70, 82, 108, 235))
    d.rectangle([34, 66, 188, 96], fill=(58, 70, 96, 235))
    save(img, "cloud.png")


def main():
    background()
    title()
    house("workshop.png", (214, 188, 150), (150, 84, 58),
          "workshop")
    house("pool.png", (190, 222, 235), (52, 120, 150), "pool")
    house("house1.png", (232, 210, 180), (178, 84, 62))
    house("house2.png", (206, 222, 198), (96, 130, 96))
    house("house3.png", (238, 220, 196), (120, 92, 150))
    house("house4.png", (222, 202, 188), (84, 110, 150))
    player()
    for i in range(1, 10):
        item_icon(i)
    misc()
    with open(os.path.join(ART, "atlas.atlas"), "w") as f:
        for name in SPRITES:
            f.write('images {\n  image: "/art/%s.png"\n}\n'
                    % name)
        f.write("margin: 2\nextrude_borders: 2\n")
    print("art done:", len(SPRITES), "sprites")


if __name__ == "__main__":
    main()
