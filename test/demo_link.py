"""Opens the secret demo link in a phone-sized browser (security policy ON) and checks the landing.
Run after `npm run build`:  python3 test/demo_link.py"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT = Path(__file__).resolve().parent.parent; HERE = Path(__file__).resolve().parent
PORT, URL = 3994, "http://localhost:3994"
async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k3y-demo"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    errs = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
            except Exception: time.sleep(0.2)
        tile = (HERE / "tile-day.png").read_bytes()
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            for who, name in (("", "Moi & Léa (test)"), ("&as=lea", "Léa (test) & Moi")):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                           permissions=["geolocation"], geolocation={"latitude": 35.1725, "longitude": 33.3640})
                await ctx.route(re.compile(r"tile\.openstreetmap\.org|cartocdn"), lambda r: r.fulfill(body=tile, content_type="image/png"))
                await ctx.route(re.compile(r"fonts\.(googleapis|gstatic)\.com"), lambda r: r.abort())
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errs.append(str(e)))
                p.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
                await p.goto(f"{URL}/demo?key=k3y-demo{who}")
                await expect(p.locator(".tabs .duo-tab")).to_have_text(name, timeout=10000)
                assert p.url.rstrip("/") == URL, f"l'adresse garde la session : {p.url}"
                await expect(p.locator(".leaflet-marker-icon .pin")).to_have_count(5)
                await p.screenshot(path=str(HERE / "screens" / f"demo{who.replace('&as=', '-') or '-moi'}.png"))
                print(f"lien démo {who or '(moi)'} : connecté en « {name} », 5 missions sur la carte, adresse nettoyée")
                await ctx.close()
            ctx = await br.new_context(); p = await ctx.new_page()
            r = await p.goto(f"{URL}/demo?key=faux")
            print("mauvaise clé →", r.status)
            await br.close()
    finally:
        srv.terminate()
    print("erreurs :", errs or "aucune")
asyncio.run(main())
