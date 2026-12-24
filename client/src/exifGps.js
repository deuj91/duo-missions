/** Where a JPEG photo was taken, from its EXIF GPS tags ({ lat, lng } or null). Phones often strip it when a photo
 * leaves the gallery; then the caller uses the phone's position instead. Reads only the first 128 KB. */
export async function photoGps(file) {
  try {
    if (!file || !/jpe?g/i.test(file.type || file.name || '')) return null;
    const v = new DataView(await file.slice(0, 131072).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null;
    let o = 2;
    while (o + 4 < v.byteLength) {
      const mk = v.getUint16(o), len = v.getUint16(o + 2);
      if (mk === 0xffe1 && v.getUint32(o + 4) === 0x45786966) return readTiff(v, o + 10);
      if ((mk & 0xff00) !== 0xff00) return null;
      o += 2 + len;
    }
  } catch { /* not a readable photo */ }
  return null;
}

function readTiff(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
  const ifd0 = t + u32(t + 4);
  let gps = 0;
  for (let i = 0, n = u16(ifd0); i < n; i++) { const e = ifd0 + 2 + i * 12; if (u16(e) === 0x8825) gps = t + u32(e + 8); }
  if (!gps) return null;
  const tags = {};
  for (let i = 0, n = u16(gps); i < n; i++) {
    const e = gps + 2 + i * 12, tag = u16(e), type = u16(e + 2);
    if (tag === 1 || tag === 3) tags[tag] = String.fromCharCode(v.getUint8(e + 8));
    if ((tag === 2 || tag === 4) && type === 5) {
      const at = t + u32(e + 8), r = k => u32(at + k * 8) / (u32(at + k * 8 + 4) || 1);
      tags[tag] = r(0) + r(1) / 60 + r(2) / 3600;
    }
  }
  if (tags[2] == null || tags[4] == null) return null;
  const lat = tags[2] * (tags[1] === 'S' ? -1 : 1), lng = tags[4] * (tags[3] === 'W' ? -1 : 1);
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { lat, lng } : null;
}
