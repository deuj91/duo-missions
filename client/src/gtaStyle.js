// "Game art" portrait: turns a photo into an illustrated look (painted flat areas, ink outlines, warm sunset grading).
// Runs on the phone, on a copy: the original photo is never changed and the effect can be switched off.

const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Kuwahara filter (r = radius) with summed-area tables: painterly flat areas that keep the edges sharp. */
function kuwahara(src, w, h, r) {
  const n = (w + 1) * (h + 1);
  const S = [new Float64Array(n), new Float64Array(n), new Float64Array(n)], Q = new Float64Array(n);
  for (let y = 0; y < h; y++) {
    let a = 0, b = 0, c = 0, q = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, R = src[i], G = src[i + 1], B = src[i + 2];
      const L = 0.299 * R + 0.587 * G + 0.114 * B;
      a += R; b += G; c += B; q += L * L;
      const k = (y + 1) * (w + 1) + x + 1, up = y * (w + 1) + x + 1;
      S[0][k] = S[0][up] + a; S[1][k] = S[1][up] + b; S[2][k] = S[2][up] + c; Q[k] = Q[up] + q;
    }
  }
  const L1 = new Float64Array(n); // luminance sums for the variance
  for (let y = 0; y < h; y++) {
    let l = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      l += 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      const k = (y + 1) * (w + 1) + x + 1;
      L1[k] = L1[y * (w + 1) + x + 1] + l;
    }
  }
  const box = (T, x0, y0, x1, y1) => T[(y1 + 1) * (w + 1) + x1 + 1] - T[y0 * (w + 1) + x1 + 1] - T[(y1 + 1) * (w + 1) + x0] + T[y0 * (w + 1) + x0];
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = Infinity, br = 0, bg = 0, bb = 0;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x0 = Math.max(0, dx < 0 ? x - r : x), x1 = Math.min(w - 1, dx < 0 ? x : x + r);
        const y0 = Math.max(0, dy < 0 ? y - r : y), y1 = Math.min(h - 1, dy < 0 ? y : y + r);
        const cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        const m = box(L1, x0, y0, x1, y1) / cnt;
        const v = box(Q, x0, y0, x1, y1) / cnt - m * m;
        if (v < best) { best = v; br = box(S[0], x0, y0, x1, y1) / cnt; bg = box(S[1], x0, y0, x1, y1) / cnt; bb = box(S[2], x0, y0, x1, y1) / cnt; }
      }
      const i = (y * w + x) * 4;
      out[i] = br; out[i + 1] = bg; out[i + 2] = bb; out[i + 3] = 255;
    }
  }
  return out;
}

/** The whole effect on raw RGBA pixels (exported for tests). */
export function stylizePixels(px, w, h) {
  const flat = kuwahara(px, w, h, Math.max(2, Math.round(Math.min(w, h) / 110)));
  // luminance of the painted image, for the outlines
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * flat[i * 4] + 0.587 * flat[i * 4 + 1] + 0.114 * flat[i * 4 + 2];
  const out = new Uint8ClampedArray(px.length);
  const cx = w / 2, cy = h / 2, maxd = Math.hypot(cx, cy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x, i = p * 4;
      let r = flat[i], g = flat[i + 1], b = flat[i + 2];
      // punchier colours: saturation + S-curve contrast
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * 1.45; g = l + (g - l) * 1.45; b = l + (b - l) * 1.45;
      const curve = v => 255 / (1 + Math.exp(-(v / 255 - 0.5) * 5.5));
      r = curve(clamp(r)); g = curve(clamp(g)); b = curve(clamp(b));
      // cel shading: soft posterisation
      const post = v => { const s = 255 / 6; const q = Math.round(v / s) * s; return v * 0.45 + q * 0.55; };
      r = post(r); g = post(g); b = post(b);
      // sunset grading: purple shadows, peach highlights
      const t = clamp(0.299 * r + 0.587 * g + 0.114 * b) / 255;
      r = r * 0.8 + (59 + (255 - 59) * t) * 0.2; g = g * 0.8 + (29 + (178 - 29) * t) * 0.2; b = b * 0.8 + (110 + (122 - 110) * t) * 0.2;
      // ink outlines (Sobel)
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const L = (dx, dy) => lum[(y + dy) * w + x + dx];
        const gx = -L(-1, -1) - 2 * L(-1, 0) - L(-1, 1) + L(1, -1) + 2 * L(1, 0) + L(1, 1);
        const gy = -L(-1, -1) - 2 * L(0, -1) - L(1, -1) + L(-1, 1) + 2 * L(0, 1) + L(1, 1);
        const e = Math.hypot(gx, gy);
        if (e > 70) { const k = Math.max(0.25, 1 - (e - 70) / 160); r *= k; g *= k; b *= k * 1.05; }
      }
      // vignette
      const v = 1 - 0.28 * Math.pow(Math.hypot(x - cx, y - cy) / maxd, 2);
      out[i] = clamp(r * v); out[i + 1] = clamp(g * v); out[i + 2] = clamp(b * v); out[i + 3] = 255;
    }
  }
  return out;
}

const cache = new Map();
/** Image URL → stylised JPEG data URL (cached). */
export function gtaPortrait(url, size = 480) {
  if (cache.has(url)) return cache.get(url);
  const job = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, w, h);
        const data = g.getImageData(0, 0, w, h);
        data.data.set(stylizePixels(data.data, w, h));
        g.putImageData(data, 0, 0);
        resolve(c.toDataURL('image/jpeg', 0.9));
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('image illisible'));
    img.src = url;
  });
  cache.set(url, job);
  job.catch(() => cache.delete(url));
  return job;
}
