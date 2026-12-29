# 自制中性图标：渐变底 + 手机轮廓（无品牌资产）。maskable 版内容缩进中心 80% 安全区。
from PIL import Image, ImageDraw

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def make(size, path, inset=0.0):
    img = Image.new('RGB', (size, size))
    d = ImageDraw.Draw(img)
    top, bot = (56, 132, 246), (168, 85, 247)
    for y in range(size):
        d.line([(0, y), (size, y)], fill=lerp(top, bot, y / size))
    m = size * (0.22 + inset)          # 手机外框边距
    w, h = size - 2 * m, size * (0.72 - 2 * inset)
    x0, y0 = m, (size - h) / 2
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=w * 0.22, fill=(17, 20, 26))
    p = w * 0.09
    d.rounded_rectangle([x0 + p, y0 + p, x0 + w - p, y0 + h - p], radius=w * 0.16, fill=(125, 211, 252))
    iw = w * 0.34                      # 灵动岛药丸
    d.rounded_rectangle([(size - iw) / 2, y0 + p * 1.6, (size + iw) / 2, y0 + p * 1.6 + w * 0.09], radius=w * 0.045, fill=(17, 20, 26))
    img.save(path, optimize=True)
    print(path, size)

make(192, 'public/icons/icon-192.png')
make(512, 'public/icons/icon-512.png')
make(512, 'public/icons/icon-maskable-512.png', inset=0.10)
make(180, 'public/icons/apple-touch-icon.png')
