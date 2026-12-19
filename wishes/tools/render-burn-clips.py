#!/usr/bin/env python3
"""Render alpha-channel fluid footage for the nightly burn's fire moments.

Usage: python3 tools/render-burn-clips.py flare|poof|smoke   (run from wishes/)
Requires numpy and ffmpeg with libvpx-vp9. Output lands in the current
directory; the committed clips in public/burn/ came from this script.

Three clips, VP9 + alpha (yuva420p), straight RGBA frames piped to ffmpeg:
  flare — the strike's spark burst (radial streaks advected outward)
  poof  — the ignition billow (volumetric radial bloom, hot -> cool smoke)
  smoke — the plume (turbulence advected upward, swaying centerline)

Every clip is temporally supersampled (subframes averaged per output
frame = motion blur), so nothing steps. Deterministic: seeded noise.
"""
import subprocess
import sys

import numpy as np

FPS = 30


def perm_table(seed):
    rng = np.random.default_rng(seed)
    p = rng.permutation(256).astype(np.int64)
    return np.concatenate([p, p])


PERM = perm_table(20261219)


def _hash(px, py, pz):
    return PERM[(PERM[(PERM[px & 511] + py) & 511] + pz) & 511] / 255.0


def vnoise3(x, y, z):
    """3D value noise, vectorized over equal-shape float arrays."""
    xi, yi, zi = (np.floor(a).astype(np.int64) for a in (x, y, z))
    xf, yf, zf = x - xi, y - yi, z - zi
    u = xf * xf * (3 - 2 * xf)
    v = yf * yf * (3 - 2 * yf)
    w = zf * zf * (3 - 2 * zf)
    c000 = _hash(xi, yi, zi)
    c100 = _hash(xi + 1, yi, zi)
    c010 = _hash(xi, yi + 1, zi)
    c110 = _hash(xi + 1, yi + 1, zi)
    c001 = _hash(xi, yi, zi + 1)
    c101 = _hash(xi + 1, yi, zi + 1)
    c011 = _hash(xi, yi + 1, zi + 1)
    c111 = _hash(xi + 1, yi + 1, zi + 1)
    x00 = c000 + (c100 - c000) * u
    x10 = c010 + (c110 - c010) * u
    x01 = c001 + (c101 - c001) * u
    x11 = c011 + (c111 - c011) * u
    y0 = x00 + (x10 - x00) * v
    y1 = x01 + (x11 - x01) * v
    return y0 + (y1 - y0) * w


def fbm(x, y, z, octaves=5):
    total = np.zeros_like(x)
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        total += amp * vnoise3(x, y, z)
        norm += amp
        x, y, z = x * 2.03 + 7.7, y * 2.01 + 3.1, z * 1.97 + 1.3
        amp *= 0.55
    return total / norm


def ease_out(t):
    return 1 - (1 - t) ** 2


def clamp01(a):
    return np.clip(a, 0, 1)


def frame_rgba(rgb, alpha):
    # Straight (unmultiplied) RGB: browsers composite VP9 alpha as
    # straight, so premultiplying here would darken twice. Chroma-bleed
    # halos are prevented by the density hard-floor instead.
    return (
        np.concatenate([rgb, alpha[..., None]], axis=-1)
        .reshape(-1)
        .astype(np.uint8)
        .tobytes()
    )


# — flare: the strike's spark burst ————————————————————————————————


def smoothstep(lo, hi, x):
    t = clamp01((x - lo) / (hi - lo))
    return t * t * (3 - 2 * t)


def flare_frame(t, size):
    """One flare frame: a hot flash core + SPARSE radial spark streaks —
    noise advected along the radius (real outward motion), thresholded
    hard so distinct sparks fly against dark gaps, never a solid ball."""
    n = size
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float64)
    X = (xs - n / 2) / (n / 2)
    Y = (ys - n / 2) / (n / 2)
    r = np.sqrt(X * X + Y * Y)
    ang = np.arctan2(Y, X)

    R = 0.14 + 0.52 * ease_out(t)  # the sparks' expanding shell
    # spark streaks: noise advected along the radius, thresholded hard
    # so sparks are sparse — bright strands with dark sky between them
    streak = fbm(np.cos(ang) * 2.6 + 11, np.sin(ang) * 2.6 + 5, r * 6.5 - t * 7.0, 5)
    sparks = smoothstep(0.50, 0.80, streak)
    band = np.exp(-((r - R) ** 2) / (2 * 0.11 ** 2))
    sparks = sparks * band * (1 - 0.45 * t) * 1.5
    # the initial flash: a small hot core that dies fast, plus a faint
    # dying ember glow — tight, so the sky between sparks stays dark
    flash = np.exp(-((r / 0.15) ** 2)) * (1 - t) ** 2.4
    glow = np.exp(-((r / 0.22) ** 2)) * (1 - t) ** 1.4 * 0.16
    density = clamp01(sparks + flash + glow)
    # everything fades before the frame edge — no visible square boundary
    density = density * np.exp(-r * 1.15)
    # hard floor: near-zero density is zero, keeping the sky truly black
    density = np.where(density < 0.035, 0, density)
    alpha = clamp01(density ** 1.1 * (1 - t * 0.35))

    heat = clamp01(density * 2.6)
    # hot white-gold core -> orange sparks
    warm = np.stack(
        [
            255 * heat + 205 * (1 - heat),
            240 * heat + 118 * (1 - heat),
            178 * heat + 38 * (1 - heat),
        ],
        axis=-1,
    )
    rgb = clamp01(warm / 255) * 255
    return frame_rgba(rgb, alpha * 255)


# — poof: the ignition billow ———————————————————————————————————————


def poof_frame(t, size):
    """One poof frame: an expanding volumetric billow with structural
    holes — the turbulence shapes the cloud (no saturated ball), hot
    gold at first, resolving into a thinning cool wisp that hands off
    to the plume."""
    n = size
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float64)
    X = (xs - n / 2) / (n / 2)
    Y = (ys - n / 2) / (n / 2) + 0.30 * ease_out(t)  # the billow rises
    r = np.sqrt(X * X + Y * Y)

    R = 0.24 + 0.58 * ease_out(min(1, t * 1.15))
    env = np.exp(-((r / R) ** 2) * 2.6)  # soft radial falloff, no ring
    # large-scale billow (the cloud's lobes) + a medium curl for texture
    billow = smoothstep(0.26, 0.78, fbm(X * 2.2 + 31, Y * 2.2 + 17, t * 1.7 + 3, 5))
    curl = smoothstep(0.34, 0.86, fbm(X * 4.6 + 53, Y * 4.6 - t * 1.2 + 43, t * 2.1 + 7, 4))
    density = clamp01(env * (0.18 + 0.62 * billow + 0.30 * curl) * 1.05)
    fade = np.where(t < 0.55, 1.0, clamp01(1 - (t - 0.55) / 0.45) ** 1.5)
    alpha = clamp01(density ** 1.35 * fade * 0.92)

    # heat lives in the first half: the bloom is born hot, then cools
    core_glow = np.exp(-((r / 0.22) ** 2)) * (1 - t) ** 1.1
    heat = clamp01(density * 1.7 * max(0.0, 1 - t / 0.5) + core_glow * 1.6)
    # cool smoke (violet-gray) -> warm orange -> hot gold-white
    cool = np.stack(
        [np.full_like(r, 92), np.full_like(r, 96), np.full_like(r, 142)],
        axis=-1,
    )
    warm = np.stack(
        [255 * np.ones_like(heat), 168 * np.ones_like(heat), 72 * np.ones_like(heat)],
        axis=-1,
    )
    hot = np.stack(
        [255 * np.ones_like(heat), 238 * np.ones_like(heat), 176 * np.ones_like(heat)],
        axis=-1,
    )
    rgb = cool + (warm - cool) * clamp01(heat * 1.5)[..., None]
    rgb = rgb + (hot - rgb) * clamp01(heat - 0.55)[..., None].clip(0, 1) * 2
    return frame_rgba(clamp01(rgb / 255) * 255, alpha * 255)


# — smoke: the plume ————————————————————————————————————————————————


def smoke_frame(t, w, h):
    """One plume frame: turbulence advected upward along a swaying
    centerline; the body swells as it climbs and dissolves at the top."""
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float64)
    X = (xs - w / 2) / (w / 2)  # -1..1
    Y = 1 - ys / h  # 0 at the bottom (the flame) .. 1 at the top

    sway = (
        0.16 * np.sin(Y * 5.3 - t * 4.2) * (0.22 + 0.78 * Y)
        + 0.05 * np.sin(Y * 11.0 + t * 2.1) * Y
    )
    rad = 0.05 + 0.34 * Y ** 0.9 + 0.03 * t
    body = np.exp(-((X - sway) ** 2) / (2 * rad ** 2))
    # two turbulence scales: large billows shape the body, a fine curl
    # field gives the surface its living texture — both advected UP
    billow = smoothstep(0.28, 0.72, fbm(X * 2.4 + 41, (1 - Y) * 2.1 - t * 2.5 + 9, t * 0.9 + 13, 4))
    curl = smoothstep(0.30, 0.80, fbm(X * 5.6 + 77, (1 - Y) * 4.6 - t * 3.4 + 27, t * 1.3 + 5, 4))
    density = clamp01(body * (0.30 + 0.52 * billow + 0.38 * curl))
    env = clamp01(Y * 9) * clamp01((1 - Y) * 3.2)  # emerges, then dissolves
    gfade = min(1, t / 0.10) * clamp01(1 - max(0, t - 0.82) / 0.18) ** 1.2
    alpha = clamp01((density * env) ** 1.05 * gfade * 0.88)

    lit = clamp01((1 - Y) * 2.6) * density * max(0, 1 - t * 2.2)  # firelight below, early
    base = 58 + 116 * density
    rgb = np.stack(
        [base + 60 * lit, base + 56 * lit, base + 62 * lit + 20 * density],
        axis=-1,
    )
    return frame_rgba(clamp01(rgb / 255) * 255, alpha * 255)


def render(name, frames_iter, w, h, count):
    cmd = [
        "ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
        "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
        "-crf", "24", "-b:v", "0",
        # without this the muxer drops the alpha plane (decodes yuv420p)
        "-metadata:s:v:0", "alpha_mode=1",
        name,
    ]
    with open(name + ".frames", "wb") as raw:
        for buf in frames_iter:
            raw.write(buf)
    subprocess.run(cmd, input=open(name + ".frames", "rb").read(), check=True)
    print(f"{name}: {count} frames @ {w}x{h}")


def supersample(fn, t, steps, *args):
    dt = 1 / (FPS * steps)
    # t never exceeds 1: fractional powers of a negative base would
    # turn complex (the last frame blurs backward over its subframes).
    t = min(1.0, t)
    acc = None
    for s in range(steps):
        buf = np.frombuffer(fn(min(1.0, t + s * dt), *args), dtype=np.uint8).reshape(-1)
        acc = buf.astype(np.float64) if acc is None else acc + buf
    return (acc / steps).astype(np.uint8).tobytes()


def main():
    which = sys.argv[1]
    if which == "flare":
        dur, size, sub = 0.9, 256, 4
        n = round(dur * FPS)
        render(
            "flare.webm",
            (
                supersample(flare_frame, i / (n - 1), sub, size)
                for i in range(n)
            ),
            size, size, n,
        )
    elif which == "poof":
        dur, size, sub = 1.7, 384, 4
        n = round(dur * FPS)
        render(
            "poof.webm",
            (
                supersample(poof_frame, i / (n - 1), sub, size)
                for i in range(n)
            ),
            size, size, n,
        )
    elif which == "smoke":
        dur, w, h, sub = 3.4, 288, 576, 3
        n = round(dur * FPS)
        render(
            "smoke.webm",
            (
                supersample(smoke_frame, i / (n - 1), sub, w, h)
                for i in range(n)
            ),
            w, h, n,
        )


if __name__ == "__main__":
    main()
