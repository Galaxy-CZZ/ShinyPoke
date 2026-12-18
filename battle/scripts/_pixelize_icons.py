"""把 battle/item_icon/raw_icon 里的图标批量像素化成 32x32。

流程（和单个试验时一致）：
  1. 找主体彩色区域，裁掉外圈的浅灰圆角边框
  2. 从四角洪水填充去掉连通背景，保留内部白底
  3. 放大 3 倍锐化，再缩到 32x32
  4. 降色到 20 色，保留透明通道
  5. 输出 raw 名 + _pixel.png 到 pixel_icon/

用法:
    python battle\\scripts\\_pixelize_icons.py
"""

import io
import os
import sys
from collections import deque

try:
    from PIL import Image, ImageFilter, ImageEnhance
    import numpy as np
except ImportError:
    sys.exit("需要 Pillow 和 numpy")

BATTLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(BATTLE, "item_icon", "raw_icon")
OUT = os.path.join(BATTLE, "item_icon", "pixel_icon")

SIZE = 48           # 输出边长（图集按 48x48 网格重建，这里跟着放大）
COLORS = 28         # 调色板大小（48x48 能容纳更多层次）
SHARPEN = 1.0
CONTRAST = 1.25

# 判定背景：饱和度低 + 亮
BG_SAT = 42
BG_BRIGHT = 224


def crop_subject(im):
    """裁掉外框，只留主体+一圈留白"""
    a = np.array(im)
    rgb = a[:, :, :3].astype(int)
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    sat = mx - mn
    mask = (sat > 40) & (a[:, :, 3] > 100)

    if not mask.any():
        # 全灰的图（比如纯白商品），退回裁掉 12% 边框
        w, h = im.size
        d = int(min(w, h) * 0.12)
        return im.crop((d, d, w - d, h - d))

    ys, xs = np.where(mask)
    # pad 收得很小：原图外圈有一层浅灰圆角边框，pad 大了会把它一起裁进来，
    # 缩到 48x48 之后那圈就变成一圈白边。
    pad = 2
    l = max(0, xs.min() - pad)
    t = max(0, ys.min() - pad)
    r = min(im.width, xs.max() + pad)
    b = min(im.height, ys.max() + pad)

    side = max(r - l, b - t)
    cx = (l + r) // 2
    cy = (t + b) // 2
    l = max(0, cx - side // 2)
    t = max(0, cy - side // 2)
    r = min(im.width, l + side)
    b = min(im.height, t + side)
    cropped = im.crop((l, t, r, b))

    # 只留 1px 透明边，够防锯齿就行；留多了缩完是一圈明显的外框
    m = 1
    canvas = Image.new("RGBA", (cropped.width + m * 2, cropped.height + m * 2), (0, 0, 0, 0))
    canvas.paste(cropped, (m, m), cropped)
    return canvas


def cut_background(im):
    """从四角洪水填充，去掉连通的浅灰背景"""
    a = np.array(im).astype(int)
    h, w = a.shape[:2]
    rgb = a[:, :, :3]
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    sat = mx - mn
    bright = mx
    # 已经透明的地方也算「背景」—— 原图外圈常是 1~2px 透明，
    # 白底在那之内。不把透明区算进来，洪水填充就没有起点，白底永远去不掉。
    is_bg = ((sat < BG_SAT) & (bright > BG_BRIGHT)) | (a[:, :, 3] == 0)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for sx, sy in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        if is_bg[sy, sx]:
            q.append((sx, sy))
            visited[sy, sx] = True
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((nx, ny))

    a[:, :, 3][visited] = 0

    # 兜底：四角还有不透明残留时，把更大的亮度范围也当背景
    for threshold in (210, 225, 235, 245, 252):
        corners = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
        if all(a[y, x, 3] == 0 for x, y in corners):
            break
        loose = (sat < 55) & (bright > threshold)
        visited2 = np.zeros((h, w), dtype=bool)
        q2 = deque()
        for sx, sy in corners:
            if loose[sy, sx]:
                q2.append((sx, sy))
                visited2[sy, sx] = True
        while q2:
            x, y = q2.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and not visited2[ny, nx] and loose[ny, nx]:
                    visited2[ny, nx] = True
                    q2.append((nx, ny))
        a[:, :, 3][visited2] = 0

    return Image.fromarray(a.astype("uint8"), "RGBA")


def pixelize(im):
    big = im.resize((im.width * 3, im.height * 3), Image.LANCZOS)
    big = big.filter(
        ImageFilter.UnsharpMask(radius=3 * SHARPEN, percent=180, threshold=2)
    )
    resized = big.resize((SIZE, SIZE), Image.LANCZOS)
    rgb = ImageEnhance.Contrast(resized.convert("RGB")).enhance(CONTRAST)
    alpha = resized.split()[-1]
    q = rgb.quantize(colors=COLORS, method=Image.FASTOCTREE)
    out = q.convert("RGBA")
    out.putalpha(alpha.point(lambda v: 255 if v > 90 else 0))
    return out


def main():
    if not os.path.isdir(RAW):
        sys.exit("找不到 %s" % RAW)
    os.makedirs(OUT, exist_ok=True)

    files = [f for f in sorted(os.listdir(RAW)) if f.lower().endswith((".png", ".webp", ".jpg"))]
    print("待处理 %d 个图标" % len(files))

    ok = 0
    failed = []
    for f in files:
        try:
            im = Image.open(os.path.join(RAW, f)).convert("RGBA")
            im = crop_subject(im)
            im = cut_background(im)
            out = pixelize(im)

            stem = os.path.splitext(f)[0]
            dst = os.path.join(OUT, stem + "_pixel.png")
            out.save(dst)
            ok += 1
        except Exception as e:
            failed.append((f, str(e)))

    print("成功 %d 个 -> %s" % (ok, OUT))
    if failed:
        print("\n失败 %d 个:" % len(failed))
        for f, e in failed:
            print("  %-40s %s" % (f, e))


if __name__ == "__main__":
    main()
