"""Extract clean transparent 864x720 PNG sprites from solid blue (#0044FF) or green (#00FF00) chroma-key frames.

Uses exterior border flood-fill so interior blue/green details (like Nailoong's light-blue office ID
lanyard or sweat drop) are 100% preserved while exterior background is cleanly removed with despill.
"""
from collections import deque
from pathlib import Path
import sys
from PIL import Image, ImageFilter

TARGET_W = 864
TARGET_H = 720


def chroma_key_auto(img: Image.Image) -> Image.Image:
    """Remove exterior solid blue or green chroma-key background while preserving interior colors."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    src = rgb.load()

    corners = [src[4, 4], src[w - 5, 4], src[4, h - 5], src[w - 5, h - 5]]
    bg_r = sum(c[0] for c in corners) / 4.0
    bg_g = sum(c[1] for c in corners) / 4.0
    bg_b = sum(c[2] for c in corners) / 4.0
    is_green = bg_g > bg_b and bg_g > bg_r

    # Pass 1: Flood-fill from all 4 borders through pixels that clearly match the chroma background
    # (includes anti-aliased halo zone so outer edge pixels are marked as boundary)
    bg_mask = bytearray(w * h)  # 0 = interior foreground, 1 = definite bg, 2 = boundary transition
    q = deque()

    def is_bg_candidate(x: int, y: int) -> int:
        r, g, b = src[x, y]
        if is_green:
            excess = g - (r if r > b else b)
        else:
            excess = b - (r if r > g else g)
        dr = r - bg_r
        dg = g - bg_g
        db = b - bg_b
        dist2 = dr * dr + dg * dg + db * db
        if excess >= 64 or dist2 < 68 * 68:
            return 1
        if excess >= 8 or dist2 < 145 * 145:
            return 2
        return 0

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not bg_mask[idx]:
                cls = is_bg_candidate(x, y)
                if cls:
                    bg_mask[idx] = cls
                    if cls == 1:
                        q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not bg_mask[idx]:
                cls = is_bg_candidate(x, y)
                if cls:
                    bg_mask[idx] = cls
                    if cls == 1:
                        q.append((x, y))

    # Also seed enclosed pure chroma-key holes (e.g., gaps inside headphone arches)
    # without touching pale pastel interior colors like light-blue lanyards or sweat drops.
    for y in range(1, h - 1):
        row = y * w
        for x in range(1, w - 1):
            idx = row + x
            if not bg_mask[idx]:
                r, g, b = src[x, y]
                excess = (g - (r if r > b else b)) if is_green else (b - (r if r > g else g))
                dr, dg, db = r - bg_r, g - bg_g, b - bg_b
                if excess >= 145 and (dr * dr + dg * dg + db * db) < 48 * 48:
                    bg_mask[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not bg_mask[nidx]:
                    cls = is_bg_candidate(nx, ny)
                    if cls:
                        bg_mask[nidx] = cls
                        if cls == 1:
                            q.append((nx, ny))

    # Dilate boundary zone by 2px into foreground edges so edge spill is cleanly decontaminated
    edge_zone = bytearray(w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            if bg_mask[row + x] != 0:
                for dy in (-2, -1, 0, 1, 2):
                    ny = y + dy
                    if 0 <= ny < h:
                        nrow = ny * w
                        for dx in (-2, -1, 0, 1, 2):
                            nx = x + dx
                            if 0 <= nx < w and bg_mask[nrow + nx] == 0:
                                edge_zone[nrow + nx] = 1

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dst = out.load()

    low_t = 6.0 if is_green else 4.0
    high_t = 68.0
    inv_span = 1.0 / (high_t - low_t)

    for y in range(h):
        row = y * w
        for x in range(w):
            m = bg_mask[row + x]
            r, g, b = src[x, y]
            if m == 1:
                dst[x, y] = (0, 0, 0, 0)
            elif m == 0:
                if edge_zone[row + x]:
                    # Slight despill ONLY on the 2px exterior boundary rim
                    if is_green:
                        cap = (r if r > b else b) + 2
                        if g > cap:
                            g = cap
                    else:
                        cap = r if r > g else g
                        if b > cap:
                            b = cap
                dst[x, y] = (r, g, b, 255)
            else:
                # Boundary transition pixel connected to exterior background
                other_max = (r if r > b else b) if is_green else (r if r > g else g)
                excess = (g - other_max) if is_green else (b - other_max)
                dr = r - bg_r
                dg = g - bg_g
                db = b - bg_b
                bg_dist = (dr * dr + dg * dg + db * db) ** 0.5
                a_excess = 1.0 - (excess - low_t) * inv_span
                a_dist = (bg_dist - 62.0) / (145.0 - 62.0)
                alpha_f = min(a_excess, a_dist)
                if alpha_f <= 0.05:
                    dst[x, y] = (0, 0, 0, 0)
                    continue
                if alpha_f > 1.0:
                    alpha_f = 1.0
                inv_a = 1.0 / max(alpha_f, 0.30)
                fr = (r - (1.0 - alpha_f) * bg_r) * inv_a
                fg = (g - (1.0 - alpha_f) * bg_g) * inv_a
                fb = (b - (1.0 - alpha_f) * bg_b) * inv_a
                if is_green:
                    cap_g = max(fr, fb) * 0.94
                    if fg > cap_g:
                        fg = cap_g
                else:
                    cap_b = min(fr, fg) * 0.85 if (fr > 80 and fg > 60) else max(fr, fg) * 0.85
                    if fb > cap_b:
                        fb = cap_b
                dst[x, y] = (
                    max(0, min(255, int(fr))),
                    max(0, min(255, int(fg))),
                    max(0, min(255, int(fb))),
                    max(0, min(255, int(alpha_f * 255))),
                )

    r_ch, g_ch, b_ch, a_ch = out.split()
    a_choked = a_ch.filter(ImageFilter.MinFilter(3))
    a_smooth = a_choked.filter(ImageFilter.GaussianBlur(radius=0.65))
    return Image.merge("RGBA", (r_ch, g_ch, b_ch, a_smooth))


def fit_to_pet_canvas(rgba: Image.Image) -> Image.Image:
    """Center-crop 4:3 to 6:5 and resize uniformly to 864x720 preserving exact multi-frame alignment."""
    w, h = rgba.size
    crop_w = int(round(h * (TARGET_W / TARGET_H)))
    left = (w - crop_w) // 2
    cropped = rgba.crop((left, 0, left + crop_w, h))
    return cropped.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)


def main():
    if len(sys.argv) < 3:
        print("Usage: python3 art/extract_nailong.py <out_dir> name1=path1 [name2=path2 ...]")
        sys.exit(1)

    out_dir = Path(sys.argv[1])
    out_dir.mkdir(parents=True, exist_ok=True)

    for arg in sys.argv[2:]:
        name, src_path = arg.split("=", 1)
        im = Image.open(src_path)
        keyed = chroma_key_auto(im)
        fitted = fit_to_pet_canvas(keyed)
        out_path = out_dir / f"{name}.png"
        fitted.save(out_path, optimize=True)
        print(f"Saved {out_path} ({fitted.size})")


if __name__ == "__main__":
    main()
