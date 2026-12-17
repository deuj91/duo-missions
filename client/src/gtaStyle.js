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
  // two painting passes: smooth flat areas like a painted key art, edges kept
  const r = Math.max(2, Math.round(Math.min(w, h) / 120));
  const k1 = kuwahara(px, w, h, r);
  // soften the little square blocks the filter leaves: light 3×3 blur, half strength
  const flat = new Uint8ClampedArray(k1.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) {
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) { sum += k1[(yy * w + xx) * 4 + c]; n++; }
      }
      flat[i + c] = k1[i + c] * 0.5 + (sum / n) * 0.5;
    }
    flat[i + 3] = 255;
  }
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * flat[i * 4] + 0.587 * flat[i * 4 + 1] + 0.114 * flat[i * 4 + 2];
  const out = new Uint8ClampedArray(px.length);
  const cx = w / 2, cy = h / 2, maxd = Math.hypot(cx, cy);
  const curve = v => 255 / (1 + Math.exp(-(v / 255 - 0.5) * 4.6));
  const post = v => { const s = 255 / 7; return v * 0.7 + Math.round(v / s) * s * 0.3; };
  for (let y = 0; y < h; y++) {
    // Vice-City sunset: pink-orange glow from the top of the picture
    const glow = Math.max(0, 1 - y / (h * 0.55)) * 0.26;
    const gR = 255, gG = 120 + 60 * (y / h), gB = 170 - 90 * (y / h);
    for (let x = 0; x < w; x++) {
      const p = y * w + x, i = p * 4;
      let R = flat[i], G = flat[i + 1], B = flat[i + 2];
      const l = 0.299 * R + 0.587 * G + 0.114 * B;
      R = l + (R - l) * 1.42; G = l + (G - l) * 1.42; B = l + (B - l) * 1.42;
      R = post(curve(clamp(R))); G = post(curve(clamp(G))); B = post(curve(clamp(B)));
      // split toning: violet shadows, peach highlights
      const t = clamp(0.299 * R + 0.587 * G + 0.114 * B) / 255;
      const tr = 90 + (255 - 90) * t, tg = 40 + (175 - 40) * t, tb = 140 + (130 - 140) * t;
      R = R * 0.78 + tr * 0.22; G = G * 0.78 + tg * 0.22; B = B * 0.78 + tb * 0.22;
      // screen blend of the sunset glow
      if (glow > 0) {
        R = R + (255 - R) * (gR / 255) * glow; G = G + (255 - G) * (gG / 255) * glow; B = B + (255 - B) * (gB / 255) * glow;
      }
      // fine ink outlines
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const L = (dx, dy) => lum[(y + dy) * w + x + dx];
        const gx = -L(-1, -1) - 2 * L(-1, 0) - L(-1, 1) + L(1, -1) + 2 * L(1, 0) + L(1, 1);
        const gy = -L(-1, -1) - 2 * L(0, -1) - L(1, -1) + L(-1, 1) + 2 * L(0, 1) + L(1, 1);
        const e = Math.hypot(gx, gy);
        if (e > 90) { const k = Math.max(0.45, 1 - (e - 90) / 220); R *= k; G *= k * 0.97; B *= k * 1.04; }
      }
      const v = 1 - 0.22 * Math.pow(Math.hypot(x - cx, y - cy) / maxd, 2);
      out[i] = clamp(R * v); out[i + 1] = clamp(G * v); out[i + 2] = clamp(B * v); out[i + 3] = 255;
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
