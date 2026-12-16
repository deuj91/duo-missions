"""If the vector map cannot run on a phone, the app must switch to the simple map, keep working,
and report the problem to the server logs. Run after `npm run build`:  python3 test/fallback.py"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT = Path(__file__).resolve().parent.parent; HERE = Path(__file__).resolve().parent
PORT, URL = 3991, "http://localhost:3991"
CASES = {
    "téléphone sans WebGL 2": "HTMLCanvasElement.prototype.getContext = (o => function (t, ...a) { return t === 'webgl2' ? null : o.call(this, t, ...a); })(HTMLCanvasElement.prototype.getContext);",
    "moteur de carte qui ne charge pas": None,
}
async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    log = open(tempfile.mktemp(), "w+")
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT)
    ok = True
    try:
        for _ in range(150):
            try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
            except Exception: time.sleep(0.2)
        tile = (HERE / "osm-tile.png").read_bytes()
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            for name, script in CASES.items():
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                           permissions=["geolocation"], geolocation={"latitude": 35.1725, "longitude": 33.3640})
                await ctx.route(re.compile(r"tile\.openstreetmap\.org"), lambda r: r.fulfill(body=tile, content_type="image/png"))
                await ctx.route(re.compile(r"fonts\.(googleapis|gstatic)\.com|openfreemap"), lambda r: r.abort())
                if script: await ctx.add_init_script(script)
                else: await ctx.route(re.compile(r"/assets/MapView-.*\.js"), lambda r: r.abort())
                p = await ctx.new_page()
                errs = []
                p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(f"{URL}/demo?key=k")
                try:
                    await expect(p.locator(".map[data-engine='lite']")).to_be_attached(timeout=15000)
                    await expect(p.locator(".leaflet-marker-icon .pin")).to_have_count(5)
                    await expect(p.locator("text=OUPS")).to_have_count(0)
                    await p.locator(".tabs [role=tab]", has_text="Brief").click()
                    await p.locator(".brief").first.click()
                    await expect(p.locator(".mcard")).to_be_visible()
                    print(f"{name} : carte simple affichée, 5 missions, l'app reste utilisable")
                except Exception as e:
                    ok = False; print(f"{name} : ÉCHEC", str(e)[:300]); await p.screenshot(path=str(HERE / "screens" / "ECHEC-fallback.png"))
                await ctx.close()
            await br.close()
        time.sleep(0.5); log.seek(0); lines = [l for l in log.read().splitlines() if "[téléphone]" in l]
        print("erreurs remontées au serveur :", len(lines)); [print("  ", l[:220]) for l in lines]
        ok = ok and len(lines) >= 1
    finally:
        srv.terminate()
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
