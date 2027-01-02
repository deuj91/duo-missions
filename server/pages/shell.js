// The public pages (privacy, terms) share this frame. Plain HTML, no script.
export const contactOf = (mail, other) => (mail ? `<a href="mailto:${mail}">${mail}</a>` : other);
export const shell = ({ lang, title, back, body }) => `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Balisou · ${title}</title><meta name="theme-color" content="#090c22">
<style>
body{margin:0;background:#090c22;color:#e9ebff;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif}
main{max-width:720px;margin:0 auto;padding:40px 22px 80px}
h1{font-size:34px;letter-spacing:-.02em;margin:0 0 4px;background:linear-gradient(180deg,#fff,#ff8ab8);-webkit-background-clip:text;background-clip:text;color:transparent}
h2{font-size:20px;margin:34px 0 8px;color:#fff}p,li{color:#c9cde8}a{color:#ff8ab8}.muted{color:#8f95c0;font-size:14px}
ul{padding-left:20px}li{margin:4px 0}
.back{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 12px) 18px 12px;background:rgba(9,12,34,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,.08)}
.back a{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:99px;background:linear-gradient(135deg,#ff3d8b,#c040e0);color:#fff;text-decoration:none;font-weight:700;font-size:15px}
</style></head><body><nav class="back"><a href="/">‹ ${back}</a></nav><main>
${body}
<p><a href="/">‹ ${back}</a></p>
</main></body></html>`;
