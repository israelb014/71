"""Contact sheet: python3 scripts/sheet.py out.png img1 img2 ... (each scaled to height 700)"""
import sys
from PIL import Image
out, files = sys.argv[1], sys.argv[2:]
ims = []
for f in files:
    im = Image.open(f).convert('RGB')
    im = im.resize((int(im.width * 700 / im.height), 700))
    ims.append(im)
W = sum(i.width for i in ims) + 10 * (len(ims) + 1)
sheet = Image.new('RGB', (W, 720), (40, 40, 40))
x = 10
for i in ims:
    sheet.paste(i, (x, 10)); x += i.width + 10
sheet.save(out)
