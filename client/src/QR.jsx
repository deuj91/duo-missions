import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

// A crisp vector QR code; the phone's camera opens the link it holds.
export default function QR({ value, size = 196, label }) {
  const { d, n } = useMemo(() => {
    const q = qrcode(0, 'M'); q.addData(value); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { d, n };
  }, [value]);
  return (
    <svg className="qr" width={size} height={size} viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label={label || 'QR code'} shapeRendering="crispEdges">
      <rect x="-3" y="-3" width={n + 6} height={n + 6} rx="2.5" fill="#fff" />
      <path d={d} fill="#140a30" />
    </svg>
  );
}
