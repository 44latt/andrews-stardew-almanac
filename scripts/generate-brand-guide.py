from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import landscape, letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader


ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "brand"
OUTPUT = BRAND / "andrews-stardew-almanac-brand-guide.pdf"
W, H = landscape(letter)

INK = HexColor("#09080b")
PANEL = HexColor("#141117")
PANEL_2 = HexColor("#1b161d")
CREAM = HexColor("#eadfd0")
MUTED = HexColor("#8d8389")
RED = HexColor("#c93645")
OXBLOOD = HexColor("#4b1118")
BURGUNDY = HexColor("#711d2a")
GREEN = HexColor("#668566")
GREEN_LIGHT = HexColor("#9cad91")
AMBER = HexColor("#d6a85e")
BLUE = HexColor("#6e9db4")
PURPLE = HexColor("#8d6c9f")
LINE = HexColor("#352d36")

DISPLAY = "PressStart2P"
MONO = "IBMPlexMono"
MONO_BOLD = "IBMPlexMono-SemiBold"


def register_fonts():
    pdfmetrics.registerFont(TTFont(DISPLAY, str(BRAND / "fonts/PressStart2P-Regular.ttf")))
    pdfmetrics.registerFont(TTFont(MONO, str(BRAND / "fonts/IBMPlexMono-Regular.ttf")))
    pdfmetrics.registerFont(TTFont(MONO_BOLD, str(BRAND / "fonts/IBMPlexMono-SemiBold.ttf")))


def image_size(path):
    reader = ImageReader(str(path))
    return reader, reader.getSize()


def draw_contain(c, path, x, y, width, height, anchor="center"):
    reader, (iw, ih) = image_size(path)
    scale = min(width / iw, height / ih)
    dw, dh = iw * scale, ih * scale
    dx = x + (width - dw) / 2
    dy = y + (height - dh) / 2
    if anchor == "left":
        dx = x
    c.drawImage(reader, dx, dy, dw, dh, preserveAspectRatio=True, mask="auto")


def draw_cover(c, path, x, y, width, height):
    reader, (iw, ih) = image_size(path)
    scale = max(width / iw, height / ih)
    dw, dh = iw * scale, ih * scale
    c.saveState()
    clip = c.beginPath()
    clip.rect(x, y, width, height)
    c.clipPath(clip, stroke=0, fill=0)
    c.drawImage(reader, x + (width - dw) / 2, y + (height - dh) / 2, dw, dh, preserveAspectRatio=True, mask="auto")
    c.restoreState()


def wrapped_lines(text, font, size, width):
    words = text.split()
    lines, current = [], ""
    for word in words:
        test = word if not current else current + " " + word
        if pdfmetrics.stringWidth(test, font, size) <= width:
            current = test
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def paragraph(c, text, x, y, width, size=8.5, leading=13, color=MUTED, font=MONO, max_lines=None):
    lines = wrapped_lines(text, font, size, width)
    if max_lines:
        lines = lines[:max_lines]
    c.setFont(font, size)
    c.setFillColor(color)
    for line in lines:
        c.drawString(x, y, line)
        y -= leading
    return y


def label(c, text, x, y, color=RED, size=6.5):
    c.setFillColor(color)
    c.setFont(MONO_BOLD, size)
    c.drawString(x, y, text.upper())


def title(c, text, x, y, size=18, color=CREAM):
    c.setFillColor(color)
    c.setFont(DISPLAY, size)
    c.drawString(x, y, text)


def card(c, x, y, width, height, stroke=LINE, fill=PANEL):
    c.setFillColor(fill)
    c.setStrokeColor(stroke)
    c.setLineWidth(0.8)
    c.rect(x, y, width, height, stroke=1, fill=1)


def page_base(c, number, section, accent=RED):
    c.setFillColor(INK)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setStrokeColor(HexColor("#151117"))
    c.setLineWidth(0.3)
    for x in range(24, int(W), 16):
        c.line(x, 0, x, H)
    for y in range(20, int(H), 16):
        c.line(0, y, W, y)
    c.setFillColor(accent)
    c.rect(24, H - 25, W - 48, 2, stroke=0, fill=1)
    label(c, f"{number:02d} / {section}", 40, H - 48, accent, 6.5)
    c.setFillColor(MUTED)
    c.setFont(MONO, 5.5)
    c.drawRightString(W - 40, 23, "ANDREW'S STARDEW ALMANAC / BRAND SYSTEM 2.1")


def page_title(c, number, section, kicker, heading, body, accent=RED, heading_size=17):
    page_base(c, number, section, accent)
    label(c, kicker, 40, H - 75, accent)
    title(c, heading, 40, H - 108, heading_size)
    paragraph(c, body, 40, H - 132, W - 80, 8, 12, MUTED)


def bullet(c, x, y, heading, body, color=GREEN):
    c.setFillColor(color)
    c.rect(x, y - 4, 5, 5, stroke=0, fill=1)
    c.setFillColor(CREAM)
    c.setFont(MONO_BOLD, 7.5)
    c.drawString(x + 13, y, heading.upper())
    paragraph(c, body, x + 13, y - 16, 205, 7, 10.5, MUTED, max_lines=4)


def swatch(c, x, y, width, height, color, name, value, use):
    c.setFillColor(color)
    c.rect(x, y, width, height, stroke=0, fill=1)
    c.setFillColor(INK if color in (CREAM, AMBER, GREEN_LIGHT) else CREAM)
    c.setFont(MONO_BOLD, 6.5)
    c.drawString(x + 9, y + height - 17, name.upper())
    c.setFont(MONO, 6)
    c.drawString(x + 9, y + height - 31, value)
    c.drawString(x + 9, y + 11, use.upper())


def build():
    register_fonts()
    c = canvas.Canvas(str(OUTPUT), pagesize=(W, H), pageCompression=1)
    c.setTitle("Andrew's Stardew Almanac Brand Guide")
    c.setSubject("Brand system 2.1: illustrated identity, responsive logo family, color, type, voice, motion, and application")
    c.setAuthor("Andrew's Stardew Almanac")

    # 01 - Cover
    draw_cover(c, BRAND / "social-card.png", 0, 0, W, H)
    c.saveState()
    c.setFillColor(INK)
    c.setFillAlpha(0.87)
    c.rect(0, 0, 415, H, stroke=0, fill=1)
    c.restoreState()
    c.setFillColor(RED)
    c.rect(0, H - 4, W, 4, stroke=0, fill=1)
    label(c, "Brand guide / version 2.1 / July 2026", 42, H - 63, AMBER, 7)
    title(c, "ANDREW'S", 42, H - 128, 23)
    title(c, "STARDEW", 42, H - 176, 23)
    title(c, "ALMANAC", 42, H - 224, 23, RED)
    c.setFillColor(AMBER)
    c.rect(42, H - 250, 305, 2, stroke=0, fill=1)
    paragraph(c, "A detailed, game-adjacent field guide identity built around a welcoming farmhouse, layered valley hills, and the first light of a useful day.", 42, H - 281, 310, 9, 14, CREAM)
    label(c, "A quiet companion for life in the valley", 42, 78, GREEN_LIGHT, 7)
    c.setFillColor(MUTED)
    c.setFont(MONO, 6)
    c.drawString(42, 52, "ILLUSTRATED IDENTITY / RETRO INTERFACE / INDEPENDENT FAN PROJECT")
    c.showPage()

    # 02 - Foundation
    page_title(c, 2, "Brand foundation", "01 / Foundation", "A useful place to return to", "The brand should feel detailed enough to belong beside the valley, disciplined enough to guide real decisions, and quiet enough to stay open during a long play session.", RED)
    cards = [
        ("PURPOSE", "Make the game's many small decisions easier to understand, plan, and remember.", RED),
        ("PROMISE", "Put the right season, location, quantity, and condition in front of the player.", AMBER),
        ("POSITION", "A personal almanac with the polish of a public reference tool, never a generic dashboard.", GREEN),
        ("AUDIENCE", "Players who enjoy planning, completion, and calm progress without losing the spirit of discovery.", BLUE),
    ]
    x = 40
    for name, body, color in cards:
        card(c, x, 260, 168, 154, color)
        label(c, name, x + 14, 390, color)
        paragraph(c, body, x + 14, 360, 138, 8, 13, CREAM)
        x += 181
    label(c, "Brand personality", 40, 225, RED)
    words = [("CALM", "Never frantic"), ("PRECISE", "Never clinical"), ("NOSTALGIC", "Never dated"), ("CAPABLE", "Never boastful")]
    for i, (word, note) in enumerate(words):
        x = 40 + i * 181
        c.setFillColor(CREAM)
        c.setFont(MONO_BOLD, 9)
        c.drawString(x, 190, word)
        c.setFillColor(MUTED)
        c.setFont(MONO, 6.5)
        c.drawString(x, 173, note.upper())
    c.showPage()

    # 03 - Identity system
    page_title(c, 3, "Logo system", "02 / Identity", "One farmhouse, every scale", "The illustrated farmhouse is the identity everywhere. The horizontal lockup creates an immersive introduction; optimized crops preserve the same house, hills, sunrise, and palette in smaller interface placements.", RED)
    card(c, 40, 245, 712, 195, RED)
    draw_contain(c, BRAND / "logo-primary-illustrated-dark.png", 55, 258, 682, 165)
    label(c, "Illustrated primary lockup", 55, 260, AMBER)
    card(c, 40, 80, 450, 154, GREEN)
    draw_contain(c, BRAND / "logo-mark-illustrated.png", 54, 94, 130, 126)
    label(c, "Illustrated mark", 204, 201, GREEN)
    paragraph(c, "Use on covers, social cards, launch screens, editorial panels, and brand moments at 160 px or larger.", 204, 178, 255, 7.5, 11.5, CREAM)
    card(c, 510, 80, 242, 154, AMBER)
    draw_contain(c, BRAND / "logo-mark-illustrated-512.png", 524, 104, 95, 95)
    label(c, "Optimized emblem", 630, 201, AMBER)
    paragraph(c, "Use the responsive export for headers, app icons, avatars, and browser surfaces.", 630, 178, 104, 7, 10.5, CREAM)
    c.showPage()

    # 04 - Logo use
    page_title(c, 4, "Logo use", "03 / Usage", "Let the landscape breathe", "The illustrated mark is intentionally rich. Protect it with space, contrast, and a simple surrounding surface. Use the optimized export at interface sizes without changing the underlying identity.", AMBER)
    card(c, 40, 230, 350, 210, AMBER)
    label(c, "Clear space", 56, 412, AMBER)
    draw_contain(c, BRAND / "logo-mark-illustrated.png", 86, 268, 260, 128)
    c.setStrokeColor(AMBER)
    c.setDash(3, 3)
    c.rect(75, 260, 282, 146, stroke=1, fill=0)
    c.setDash()
    paragraph(c, "Keep at least one roof-peak of clear space on every side.", 56, 248, 300, 6.5, 10, MUTED)
    card(c, 410, 230, 342, 210, GREEN)
    label(c, "Minimum size", 426, 412, GREEN)
    draw_contain(c, BRAND / "logo-mark-illustrated.png", 426, 286, 135, 110)
    draw_contain(c, BRAND / "logo-mark-illustrated-512.png", 585, 306, 70, 70)
    c.setFillColor(CREAM)
    c.setFont(MONO_BOLD, 7)
    c.drawCentredString(494, 265, "160 PX+")
    c.drawCentredString(620, 265, "32-159 PX")
    paragraph(c, "Use supplied responsive exports. Never redraw a simpler logo.", 426, 246, 298, 6.3, 10, MUTED)
    card(c, 40, 79, 712, 140, RED)
    label(c, "Always", 56, 192, GREEN)
    bullet(c, 56, 165, "Use dark surfaces", "Near-black and oxblood give the light beam room to glow.", GREEN)
    bullet(c, 285, 165, "Preserve color", "Keep the cream house, green rear hill, and amber sun relationship.", GREEN)
    bullet(c, 514, 165, "Keep it intact", "Scale proportionally and use supplied assets.", GREEN)
    label(c, "Avoid", 56, 100, RED)
    c.setFillColor(MUTED)
    c.setFont(MONO, 6.5)
    c.drawString(110, 100, "RECOLORING PARTS / CROPPING THE SUN / ADDING AN UNDERLINE / PLACING OVER BUSY ART")
    c.showPage()

    # 05 - Color
    page_title(c, 5, "Color", "04 / Color", "Dark soil, seasonal signals", "Near-black and deep red remain the foundation. Evergreen separates the valley from the farmhouse, while amber carries sunlight, reward, and moments of emphasis.", RED)
    swatches = [
        (INK, "Orchard soil", "#09080B", "Primary background"),
        (OXBLOOD, "Night panel", "#4B1118", "Deep landscape"),
        (BURGUNDY, "Almanac red", "#711D2A", "Hills and depth"),
        (RED, "Harvest red", "#C93645", "Action and titles"),
        (CREAM, "Parchment cream", "#EADFD0", "Primary text"),
        (GREEN, "Moss green", "#668566", "Valley and success"),
        (AMBER, "Harvest gold", "#D6A85E", "Sun and rewards"),
        (BLUE, "River blue", "#6E9DB4", "Fishing and info"),
        (PURPLE, "Hill plum", "#8D6C9F", "People and collections"),
        (MUTED, "Fog", "#8D8389", "Secondary text"),
    ]
    for i, args in enumerate(swatches):
        col, row = i % 5, i // 5
        swatch(c, 40 + col * 143, 285 - row * 154, 127, 132, *args)
    card(c, 40, 61, 712, 48, RED)
    label(c, "Color ratio", 55, 91, RED)
    c.setFillColor(INK); c.rect(150, 78, 390, 12, stroke=0, fill=1)
    c.setFillColor(CREAM); c.rect(540, 78, 78, 12, stroke=0, fill=1)
    c.setFillColor(RED); c.rect(618, 78, 39, 12, stroke=0, fill=1)
    c.setFillColor(AMBER); c.rect(657, 78, 29, 12, stroke=0, fill=1)
    c.setFillColor(GREEN); c.rect(686, 78, 25, 12, stroke=0, fill=1)
    c.showPage()

    # 06 - Typography
    page_title(c, 6, "Typography", "05 / Type", "Retro in the hierarchy, modern in the reading", "Press Start 2P supplies identity and character. IBM Plex Mono carries navigation, data, instructions, and long-form explanation with clarity.", PURPLE)
    card(c, 40, 282, 712, 158, PURPLE)
    label(c, "Display / Press Start 2P", 56, 414, PURPLE)
    c.setFillColor(CREAM); c.setFont(DISPLAY, 25); c.drawString(56, 356, "SPRING 12")
    c.setFillColor(RED); c.setFont(DISPLAY, 10); c.drawString(56, 321, "PLAN THE DAY.")
    paragraph(c, "Use for brand signatures, page titles, compact dates, progress reveals, and key moments of delight. Do not use for paragraphs, long labels, or dense tables.", 420, 375, 300, 7.5, 12, MUTED)
    card(c, 40, 98, 712, 166, BLUE)
    label(c, "Interface / IBM Plex Mono", 56, 238, BLUE)
    c.setFillColor(CREAM); c.setFont(MONO_BOLD, 11); c.drawString(56, 199, "A seasonal field guide for crops, relationships,")
    c.drawString(56, 181, "bundles, fishing, and every day in the valley.")
    c.setFillColor(MUTED); c.setFont(MONO, 8); c.drawString(56, 148, "REGULAR 400 / BODY, DATA, NOTES")
    c.setFont(MONO_BOLD, 8); c.drawString(390, 148, "SEMIBOLD 600 / LABELS, NAVIGATION, ACTIONS")
    label(c, "Type scale", 56, 117, BLUE)
    c.setFillColor(MUTED); c.setFont(MONO, 6.5); c.drawString(150, 117, "32 / 24 / 18 / 14 / 12 / 10 / 8 PX")
    c.showPage()

    # 07 - Illustration language
    page_title(c, 7, "Illustration language", "06 / Graphics", "Detailed pixels, disciplined light", "The illustration system adds atmosphere without borrowing official game art. It should feel handcrafted, layered, and calm, with enough detail to reward a closer look.", GREEN)
    card(c, 40, 234, 712, 206, GREEN)
    draw_cover(c, BRAND / "social-card.png", 52, 246, 688, 180)
    items = [
        ("LIGHT", "One amber source. Beams guide the eye toward home or the next useful action."),
        ("TERRAIN", "Layer burgundy foreground hills against a darker evergreen rear hill."),
        ("DETAIL", "Use fine pixel clusters, field rows, foliage, and warm windows at large sizes."),
        ("SIMPLIFY", "Remove texture before shrinking. Never let realistic detail turn into noise."),
    ]
    for i, (head, body) in enumerate(items):
        x = 40 + (i % 2) * 361
        y = 210 - (i // 2) * 78
        card(c, x, y - 57, 342, 63, AMBER if i == 0 else GREEN)
        label(c, head, x + 12, y - 14, AMBER if i == 0 else GREEN)
        paragraph(c, body, x + 86, y - 13, 238, 6.7, 10, CREAM, max_lines=4)
    c.showPage()

    # 08 - Voice
    page_title(c, 8, "Voice", "07 / Voice", "Helpful, never hovering", "Write like a capable neighbor who keeps excellent notes. The voice should make a complicated game feel manageable without flattening its charm.", BLUE)
    traits = [
        ("CALM", "State what matters. Avoid urgency unless a date or season truly matters."),
        ("PRECISE", "Use exact seasons, times, locations, quantities, and conditions."),
        ("NEIGHBORLY", "Prefer plain language and gentle guidance over commands or gamer slang."),
        ("QUIETLY CONFIDENT", "Do not apologize for useful detail or call features experimental."),
    ]
    for i, (head, body) in enumerate(traits):
        x = 40 + (i % 2) * 361
        y = 330 - (i // 2) * 132
        card(c, x, y, 342, 104, BLUE if i % 2 == 0 else GREEN)
        label(c, head, x + 15, y + 78, BLUE if i % 2 == 0 else GREEN)
        paragraph(c, body, x + 15, y + 54, 310, 7.5, 12, CREAM)
    card(c, 40, 70, 712, 70, RED)
    label(c, "Message examples", 55, 116, RED)
    c.setFillColor(CREAM); c.setFont(MONO, 7)
    c.drawString(55, 94, "FAMILIAR:  A quiet companion for life in the valley.")
    c.drawString(405, 94, "EMPTY STATE:  Nothing is due today. The valley can wait.")
    c.showPage()

    # 09 - Digital application
    page_title(c, 9, "Digital application", "08 / Digital", "Brand moments, not constant decoration", "Use the full illustrated lockup at the entrance and the matching square emblem at deliberate interface anchors. Inside the product, let typography and seasonal color carry most of the experience.", RED)
    card(c, 40, 145, 430, 295, RED)
    c.setFillColor(INK); c.rect(54, 159, 402, 267, stroke=0, fill=1)
    draw_contain(c, BRAND / "logo-mark-illustrated.png", 70, 194, 150, 190)
    label(c, "Welcome back, farmer", 242, 365, AMBER)
    c.setFillColor(CREAM); c.setFont(DISPLAY, 12); c.drawString(242, 326, "SPRING 12")
    paragraph(c, "A seasonal field guide for the next useful day.", 242, 298, 180, 7.5, 12, MUTED)
    c.setFillColor(RED); c.rect(242, 243, 145, 34, stroke=0, fill=1)
    c.setFillColor(CREAM); c.setFont(MONO_BOLD, 7); c.drawCentredString(314, 256, "ENTER THE ALMANAC")
    card(c, 492, 145, 260, 295, GREEN)
    label(c, "Placement", 508, 414, GREEN)
    bullets = [
        ("Landing", "Illustrated mark or full lockup"),
        ("Header", "Illustrated emblem at 48-64 px"),
        ("Social", "Wide scene with readable title"),
        ("Panels", "Color and type before artwork"),
        ("Motion", "Slow light, short reveals"),
    ]
    yy = 382
    for head, body in bullets:
        c.setFillColor(AMBER); c.rect(508, yy - 3, 5, 5, stroke=0, fill=1)
        c.setFillColor(CREAM); c.setFont(MONO_BOLD, 7); c.drawString(522, yy, head.upper())
        c.setFillColor(MUTED); c.setFont(MONO, 6.5); c.drawString(522, yy - 15, body)
        yy -= 50
    c.showPage()

    # 10 - Motion and accessibility
    page_title(c, 10, "Motion and accessibility", "09 / Experience", "Smooth where it helps, still where it matters", "Motion can create the sense of arrival as the landscape wakes, but it should never delay a lookup or compete with information.", AMBER, 14)
    steps = [
        ("01", "REVEAL", "150-300 ms. Fade and rise 4-8 px for sections entering view."),
        ("02", "RESPOND", "120-180 ms. Use quick state and position changes for controls."),
        ("03", "ORIENT", "200-400 ms. Keep page transitions short and preserve context."),
        ("04", "REST", "Remove ambient motion from reading and data-heavy surfaces."),
    ]
    for i, (num, head, body) in enumerate(steps):
        x = 40 + i * 181
        card(c, x, 290, 168, 154, AMBER if i < 2 else GREEN)
        label(c, num, x + 14, 417, AMBER if i < 2 else GREEN)
        c.setFillColor(CREAM); c.setFont(MONO_BOLD, 8); c.drawString(x + 14, 387, head)
        paragraph(c, body, x + 14, 361, 138, 7, 11, MUTED)
    card(c, 40, 90, 712, 160, GREEN)
    label(c, "Accessibility baseline", 56, 222, GREEN)
    checks = [
        "Body copy at least 10 px in product UI; larger when practical.",
        "Cream on near-black for primary reading; test every accent combination.",
        "Focus states remain visible and are never replaced by motion alone.",
        "Honor prefers-reduced-motion and remove parallax or ambient loops.",
        "Do not place essential text inside the illustrated logo or social artwork.",
        "Provide meaningful alternative text when an illustration carries content.",
    ]
    for i, text in enumerate(checks):
        col, row = i % 2, i // 2
        x, y = 56 + col * 348, 188 - row * 36
        c.setFillColor(GREEN); c.rect(x, y - 3, 5, 5, stroke=0, fill=1)
        paragraph(c, text, x + 13, y, 310, 6.7, 9.5, CREAM, max_lines=2)
    c.showPage()

    # 11 - Quick reference
    page_title(c, 11, "Quick reference", "10 / Governance", "Keep it recognizable", "A short set of defaults keeps future pages, posts, and assets feeling like they came from the same almanac.", RED)
    card(c, 40, 164, 712, 276, RED)
    columns = [
        ("ALWAYS", GREEN, ["Lead with near-black and cream", "Use the illustrated farmhouse", "Keep the rear hill evergreen", "Use amber as light and reward", "Use supplied responsive exports"]),
        ("AVOID", RED, ["Official game sprites or logos", "Heavy scanlines on tool pages", "Unbalanced sun rays", "A red underline below the house", "Long paragraphs in the display face"]),
        ("FILES", AMBER, ["logo-mark-illustrated.png", "logo-mark-illustrated-512.png", "favicon-64.png", "logo-primary-illustrated-dark.png", "brand-tokens.css"]),
    ]
    for col, (head, color, entries) in enumerate(columns):
        x = 58 + col * 230
        label(c, head, x, 414, color)
        yy = 382
        for entry in entries:
            c.setFillColor(color); c.rect(x, yy - 3, 5, 5, stroke=0, fill=1)
            paragraph(c, entry, x + 14, yy, 190, 6.7, 10, CREAM, max_lines=2)
            yy -= 44
    draw_contain(c, BRAND / "logo-mark-illustrated.png", 42, 66, 90, 82)
    label(c, "A quiet companion", 148, 126, AMBER)
    c.setFillColor(RED); c.setFont(DISPLAY, 9); c.drawString(148, 96, "FOR LIFE IN THE VALLEY.")
    paragraph(c, "This identity is original fan-site artwork and uses no official Stardew Valley sprites or logos. Stardew Valley is the property of its respective rights holders; this project is unofficial and not endorsed by them.", 410, 126, 330, 6.5, 9.5, MUTED)
    c.showPage()

    c.save()
    print(OUTPUT)


if __name__ == "__main__":
    build()
