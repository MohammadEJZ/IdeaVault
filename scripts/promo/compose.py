"""Compose the IdeaVault promo video (three language versions) from the CDP screencast.

Inputs : scripts/promo/raw/frame-*.jpg + scripts/promo/timeline.json
Outputs: docs/media/ideavault-promo-<lang>.mp4  (1920x1080, 30 fps, H.264)
"""
import json
import math
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageFilter
import arabic_reshaper
from bidi.algorithm import get_display
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[2]
PROMO = ROOT / "scripts" / "promo"
RAW = PROMO / "raw"
FONTS = PROMO / "fonts" / "fonts" / "ttf"
OUT = ROOT / "docs" / "media"
OUT.mkdir(parents=True, exist_ok=True)

W, H, FPS = 1920, 1080, 30
APP_W, APP_H = 1320, 860
APP_SCALE = 1340 / APP_W
VIEW_W, VIEW_H = int(APP_W * APP_SCALE), int(APP_H * APP_SCALE)
VIEW_X = (W - VIEW_W) // 2
VIEW_Y = 58

NAVY = (16, 20, 40)
NAVY_2 = (23, 30, 58)
INDIGO = (79, 107, 255)
AMBER = (245, 165, 36)
MUTED = (152, 162, 184)

FONT_REG = FONTS / "Vazirmatn-Regular.ttf"
FONT_BOLD = FONTS / "Vazirmatn-Bold.ttf"
FONT_BLACK = FONTS / "Vazirmatn-Black.ttf"

# Scene marks are recorded slightly after the UI has changed, so captions are advanced
# by this much to land on the same beat as the picture.
CAPTION_LEAD = 1200


def font(path, size):
    try:
        return ImageFont.truetype(str(path), size)
    except OSError:
        return ImageFont.truetype(str(FONT_REG), size)


def shape(text, rtl):
    if not rtl:
        return text
    return get_display(arabic_reshaper.reshape(text))


CAPTIONS = {
    "dashboard": {
        "fa": ("همه‌چیز در یک نگاه", "داشبورد، صندوق ورودی و ادامهٔ کارها"),
        "en": ("Everything at a glance", "Dashboard, inbox and where you left off"),
        "ar": ("كل شيء في لمحة", "لوحة البداية والوارد ومتابعة عملك"),
    },
    "browse": {
        "fa": ("ایده‌ها را ببینید، نه فقط بخوانید", "نمای گالری با تصویر کاور"),
        "en": ("See your ideas, not just read them", "Gallery view with cover images"),
        "ar": ("شاهد أفكارك لا تقرأها فقط", "عرض المعرض بصور الأغلفة"),
    },
    "editor": {
        "fa": ("بنویسید — فارسی، انگلیسی، عربی", "ویرایشگر Markdown با جهت هوشمند و تسک‌های متصل"),
        "en": ("Write in Persian, English or Arabic", "Markdown editor with smart direction and linked tasks"),
        "ar": ("اكتب بالفارسية أو الإنجليزية أو العربية", "محرر Markdown باتجاه ذكي ومهام مرتبطة"),
    },
    "tasks": {
        "fa": ("از ایده تا انجام", "برد کانبان با ورک‌فلو، متصل به ایده‌ها"),
        "en": ("From idea to done", "Kanban board with a workflow, linked to your ideas"),
        "ar": ("من الفكرة إلى الإنجاز", "لوحة كانبان بسير عمل مرتبط بأفكارك"),
    },
    "report": {
        "fa": ("خروجی حرفه‌ای", "PDF سه‌زبانه و Excel از هر انتخاب"),
        "en": ("Professional exports", "Three-language PDF and Excel for any selection"),
        "ar": ("تصدير احترافي", "PDF بثلاث لغات و Excel لأي تحديد"),
    },
    "settings": {
        "fa": ("همه‌چیز قابل تنظیم", "زبان، پوسته، ویرایشگر و پشتیبان‌گیری"),
        "en": ("Make it yours", "Language, theme, editor and backups"),
        "ar": ("كل شيء قابل للتخصيص", "اللغة والمظهر والمحرر والنسخ الاحتياطي"),
    },
    "english": {
        "fa": ("رابط سه‌زبانه", "انگلیسی، فارسی و عربی — با چیدمان راست‌به‌چپ"),
        "en": ("Three-language interface", "English, Persian and Arabic, with full RTL"),
        "ar": ("واجهة بثلاث لغات", "الإنجليزية والفارسية والعربية مع دعم كامل"),
    },
    "arabic": {
        "fa": ("رابط سه‌زبانه", "تنها با یک کلیک زبان را عوض کنید"),
        "en": ("Three-language interface", "Switch language in one click"),
        "ar": ("واجهة بثلاث لغات", "بدّل اللغة بنقرة واحدة"),
    },
    "end": {
        "fa": ("رایگان، محلی، مال خودتان", "نصب‌کنندهٔ ویندوز · سورس کامل در گیت‌هاب"),
        "en": ("Free, local, yours", "Windows installer · full source on GitHub"),
        "ar": ("مجاني، محلي، ملكك", "مثبّت ويندوز · المصدر الكامل على GitHub"),
    },
}

TITLE_FA = "ایده‌ها را ثبت کن. امکان‌ها را بساز."
TITLE_AR = "سجّل الأفكار. اصنع الإمكانات."
TITLE_EN = "Capture ideas. Build possibilities."


def fit_font(draw, text, path, size, max_width):
    while size > 16:
        f = font(path, size)
        if draw.textlength(text, font=f) <= max_width:
            return f
        size -= 2
    return font(path, size)


def gradient(size, top, bottom):
    w, h = size
    img = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        img.putpixel((0, y), tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return img.resize((w, h))


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return m


def load_logo(size):
    path = ROOT / "branding" / "png" / "ideavault-256.png"
    return Image.open(path).convert("RGBA").resize((size, size), Image.LANCZOS)


def title_card(t):
    """0 → 1 progress of the title animation."""
    card = gradient((W, H), (22, 28, 56), (10, 13, 28)).convert("RGBA")
    draw = ImageDraw.Draw(card)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([W // 2 - 480, -220, W // 2 + 480, 420], fill=(79, 107, 255, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    card = Image.alpha_composite(card, glow)
    draw = ImageDraw.Draw(card)

    rise = int(24 * (1 - min(1, t * 3)))
    logo = load_logo(148)
    card.alpha_composite(logo, (W // 2 - 74, 250 + rise))
    f_title = font(FONT_BLACK, 92)
    tw = draw.textlength("IdeaVault", font=f_title)
    draw.text(((W - tw) / 2, 424 + rise), "IdeaVault", font=f_title, fill=(255, 255, 255))
    f_sub = font(FONT_REG, 34)
    sw = draw.textlength(TITLE_EN, font=f_sub)
    draw.text(((W - sw) / 2, 540 + rise), TITLE_EN, font=f_sub, fill=(170, 182, 206))
    for i, (txt, rtl, y) in enumerate(
        [(TITLE_FA, True, 632), (TITLE_AR, True, 696)]
    ):
        if t > 0.12 + i * 0.12:
            f = font(FONT_BOLD, 30)
            s = shape(txt, rtl)
            w = draw.textlength(s, font=f)
            draw.text(((W - w) / 2, y + 10), s, font=f, fill=(196, 206, 228))
    return card


def chrome(app_img, caption, lang, progress):
    rtl = lang in ("fa", "ar")
    base = gradient((W, H), NAVY_2, NAVY).convert("RGBA")

    # window shadow + rounded app frame
    shadow = Image.new("RGBA", (VIEW_W + 80, VIEW_H + 80), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([20, 24, VIEW_W + 60, VIEW_H + 60], radius=26, fill=(0, 0, 0, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(22))
    base.alpha_composite(shadow, (VIEW_X - 40, VIEW_Y - 28))

    shot = app_img.convert("RGB").resize((VIEW_W, VIEW_H), Image.LANCZOS).convert("RGBA")
    mask = rounded_mask((VIEW_W, VIEW_H), 18)
    base.paste(shot, (VIEW_X, VIEW_Y), mask)
    d = ImageDraw.Draw(base)
    d.rounded_rectangle(
        [VIEW_X, VIEW_Y, VIEW_X + VIEW_W - 1, VIEW_Y + VIEW_H - 1],
        radius=18,
        outline=(255, 255, 255, 28),
        width=1,
    )

    if caption:
        title, sub = caption
        f_t = fit_font(d, shape(title, rtl), FONT_BOLD, 40, 1500)
        f_s = fit_font(d, shape(sub, rtl), FONT_REG, 27, 1500)
        ty = VIEW_Y + VIEW_H + 22
        t_text = shape(title, rtl)
        s_text = shape(sub, rtl)
        tw = d.textlength(t_text, font=f_t)
        sw = d.textlength(s_text, font=f_s)
        d.text(((W - tw) / 2, ty), t_text, font=f_t, fill=(255, 255, 255))
        d.text(((W - sw) / 2, ty + 56), s_text, font=f_s, fill=(168, 178, 200))

    # progress line
    d.rounded_rectangle([W / 2 - 300, H - 26, W / 2 + 300, H - 22], radius=2, fill=(255, 255, 255, 26))
    d.rounded_rectangle([W / 2 - 300, H - 26, W / 2 - 300 + 600 * progress, H - 22], radius=2, fill=INDIGO)
    return base


def end_card(lang, t):
    rtl = lang in ("fa", "ar")
    text = {
        "fa": ("ایده‌ولت", "رایگان، محلی، مال خودتان", "IdeaVault_1.0.0_x64-setup.exe"),
        "en": ("IdeaVault", "Free, local, yours", "IdeaVault_1.0.0_x64-setup.exe"),
        "ar": ("IdeaVault", "مجاني، محلي، ملكك", "IdeaVault_1.0.0_x64-setup.exe"),
    }[lang]
    card = gradient((W, H), (20, 26, 52), (9, 12, 26)).convert("RGBA")
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([W // 2 - 520, 120, W // 2 + 520, 760], fill=(79, 107, 255, 60))
    card = Image.alpha_composite(card, glow.filter(ImageFilter.GaussianBlur(110)))
    d = ImageDraw.Draw(card)
    logo = load_logo(120)
    card.alpha_composite(logo, (W // 2 - 60, 170))
    f1 = font(FONT_BLACK, 64)
    t0 = shape(text[0], rtl)
    w = d.textlength(t0, font=f1)
    d.text(((W - w) / 2, 312), t0, font=f1, fill=(255, 255, 255))
    f2 = font(FONT_BOLD, 42)
    s2 = shape(text[1], rtl)
    w2 = d.textlength(s2, font=f2)
    d.text(((W - w2) / 2, 408), s2, font=f2, fill=(190, 200, 224))
    f3 = font(FONT_REG, 28)
    line = "github.com/MohammadEJZ   ·   mj.emamjomeh1@gmail.com"
    w3 = d.textlength(line, font=f3)
    d.text(((W - w3) / 2, 520), line, font=f3, fill=(150, 162, 190))
    f4 = font(FONT_REG, 24)
    w4 = d.textlength(text[2], font=f4)
    d.rounded_rectangle([(W - w4) / 2 - 22, 588, (W + w4) / 2 + 22, 640], radius=12, outline=(79, 107, 255, 180), width=2)
    d.text(((W - w4) / 2, 598), text[2], font=f4, fill=(208, 216, 236))
    return card


def cursor_sprite():
    s = Image.new("RGBA", (34, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(s)
    pts = [(2, 2), (2, 32), (10, 24), (16, 40), (22, 37), (16, 22), (28, 21)]
    d.polygon(pts, fill=(255, 255, 255))
    d.line(pts + [pts[0]], fill=(20, 24, 40), width=2)
    return s


def main():
    data = json.loads((PROMO / "timeline.json").read_text())
    frames = data["frames"]
    frames.sort(key=lambda f: f["ts"])
    scenes = sorted(data["scenes"], key=lambda s: s["at"])
    cursor = sorted(data["cursor"], key=lambda c: c["at"])
    total = data["total"]
    logo_cursor = cursor_sprite()

    langs = ["fa", "en", "ar"]
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    procs = {}
    for lang in langs:
        out_file = OUT / f"ideavault-promo-{lang}.mp4"
        procs[lang] = subprocess.Popen(
            [
                ffmpeg, "-y", "-loglevel", "error",
                "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
                "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_file),
            ],
            stdin=subprocess.PIPE,
        )

    def scene_at(t_ms):
        current = None
        for s in scenes:
            if s["at"] <= t_ms:
                current = s
        return current

    def frame_at(t_ms):
        chosen = frames[0]
        for f in frames:
            if f["ts"] <= t_ms:
                chosen = f
            else:
                break
        return chosen

    def cursor_at(t_ms):
        if not cursor:
            return None
        if t_ms < cursor[0]["at"]:
            return None
        pos = (cursor[0]["x"], cursor[0]["y"])
        press = 0.0
        prev = cursor[0]
        for c in cursor:
            if c["at"] > t_ms:
                break
            if c.get("kind") == "click" and t_ms - c["at"] < 160:
                press = 1.0
            if c is not prev:
                span = max(1, c["at"] - prev["at"])
                local = min(1.0, (t_ms - prev["at"]) / span)
            else:
                local = 1.0
            ease = local * local * (3 - 2 * local)
            pos = (
                prev["x"] + (c["x"] - prev["x"]) * ease,
                prev["y"] + (c["y"] - prev["y"]) * ease,
            )
            prev = c
        # settle after the last waypoint
        if t_ms > prev["at"]:
            pos = (prev["x"], prev["y"])
        return (pos[0], pos[1], press)

    n_frames = int(total / 1000 * FPS) + 1
    title_ms = 3400
    end_start = max(title_ms + 1000, total - 4200)

    for i in range(n_frames):
        t = i / FPS * 1000
        progress = min(1.0, t / max(1, total))

        if t < title_ms:
            img = title_card(min(1.0, t / 900))
            # fade out at the end of the title card
            if t > title_ms - 400:
                a = (t - (title_ms - 400)) / 400
                img = Image.blend(img, gradient((W, H), NAVY_2, NAVY).convert("RGBA"), a * 0.55)
        elif t >= end_start:
            img = end_card("fa" if i % 1 == 0 else "fa", 1.0)
            local = (t - end_start) / max(1, total - end_start)
            if local < 0.25:
                img = Image.blend(gradient((W, H), NAVY_2, NAVY).convert("RGBA"), img, local / 0.25)
        else:
            scene = scene_at(t)
            name = scene["name"] if scene else "dashboard"
            app = Image.open(RAW / f"frame-{frame_at(t)['index']:05d}.jpg")
            cap = CAPTIONS.get(name, CAPTIONS["dashboard"])
            img = chrome(app, None, "fa", progress)

        # per-language caption + end card + cursor
        for lang in langs:
            if t < title_ms:
                frame = img
            elif t >= end_start:
                frame = end_card(lang, 1.0)
                if t - end_start < 320:
                    frame = Image.blend(gradient((W, H), NAVY_2, NAVY).convert("RGBA"), frame, (t - end_start) / 320)
            else:
                scene = scene_at(t + CAPTION_LEAD)
                name = scene["name"] if scene else "dashboard"
                cap = CAPTIONS.get(name, CAPTIONS["dashboard"])[lang]
                app = Image.open(RAW / f"frame-{frame_at(t)['index']:05d}.jpg")
                frame = chrome(app, cap, lang, progress)
                pos = cursor_at(t)
                if pos:
                    cx = VIEW_X + pos[0] * APP_SCALE
                    cy = VIEW_Y + pos[1] * APP_SCALE
                    scale = 1.0 - 0.12 * pos[2]
                    sprite = logo_cursor.resize(
                        (max(1, int(34 * scale)), max(1, int(44 * scale))), Image.LANCZOS
                    )
                    frame.alpha_composite(sprite, (int(cx), int(cy)))
            procs[lang].stdin.write(frame.convert("RGB").tobytes())

        if i % 60 == 0:
            print(f"frame {i}/{n_frames}", flush=True)

    for p in procs.values():
        p.stdin.close()
        p.wait()
    print("done", [str(OUT / f'ideavault-promo-{l}.mp4') for l in langs])


if __name__ == "__main__":
    main()
