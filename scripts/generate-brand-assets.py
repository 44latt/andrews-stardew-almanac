from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "brand"
FONTS = BRAND / "fonts"

INK = "#09080B"
CREAM = "#F1E7D5"
RED = "#D13D4C"
AMBER = "#D6A85E"
GREEN = "#91A777"
MUTED = "#746B72"


def font(name: str, size: int):
    return ImageFont.truetype(str(FONTS / name), size)


def generate():
    source = Image.open(BRAND / "logo-mark-illustrated.png").convert("RGB")

    icon = source.resize((512, 512), Image.Resampling.LANCZOS)
    icon = icon.filter(ImageFilter.UnsharpMask(radius=0.65, percent=115, threshold=2))
    icon.save(BRAND / "logo-mark-illustrated-512.png", optimize=True, quality=94)

    favicon = icon.resize((64, 64), Image.Resampling.LANCZOS)
    favicon = favicon.filter(ImageFilter.UnsharpMask(radius=0.45, percent=135, threshold=1))
    favicon.save(BRAND / "favicon-64.png", optimize=True)

    canvas = Image.new("RGB", (1800, 720), INK)
    mark = source.resize((680, 680), Image.Resampling.LANCZOS)
    canvas.paste(mark, (20, 20))
    draw = ImageDraw.Draw(canvas)

    display = font("PressStart2P-Regular.ttf", 58)
    mono_bold = font("IBMPlexMono-SemiBold.ttf", 22)
    mono = font("IBMPlexMono-Regular.ttf", 15)
    x = 770
    draw.text((x, 146), "ANDREW'S", font=display, fill=CREAM)
    draw.text((x, 238), "STARDEW", font=display, fill=CREAM)
    draw.text((x, 330), "ALMANAC", font=display, fill=RED)
    draw.rectangle((x, 438, 1660, 443), fill=AMBER)
    draw.text((x, 482), "A QUIET COMPANION FOR LIFE IN THE VALLEY.", font=mono_bold, fill=GREEN)
    draw.text((x, 548), "ILLUSTRATED PRIMARY LOCKUP  /  MASTER ARTWORK", font=mono, fill=MUTED)

    canvas.save(BRAND / "logo-primary-illustrated-dark.png", optimize=True, quality=95)


if __name__ == "__main__":
    generate()
