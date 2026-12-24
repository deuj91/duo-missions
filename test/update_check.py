"""An app left open while a new version goes online must offer the update. Run after `npm run build`."""
import asyncio, json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parent.parent
PORT, URL = 3993, "http://localhost:3993"
def start(dbdir):
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": dbdir, "JWT_SECRET": "x", "DATABASE_URL": ""}
    p = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); return p
        except Exception: time.sleep(0.2)
async def main():
    dbdir = tempfile.mkdtemp(); bj = ROOT / "dist" / "build.json"; original = bj.read_text()
    srv = start(dbdir); ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw); p = await br.new_page(locale="fr-FR")
            await p.goto(URL); await p.wait_for_timeout(1500)
            same = await p.locator(".toast", has_text="Nouvelle version").count()
            print("même version : notification affichée ?", bool(same))
            # a new version goes online (deploy = new build + server restart)
            bj.write_text(json.dumps({"build": "nouvelle-version-test"}))
            srv.terminate(); srv.wait(10); srv = start(dbdir)
            await p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")  # the phone comes back to the app
            await p.locator(".toast.tap", has_text="Nouvelle version disponible").wait_for(timeout=8000)
            print("nouvelle version en ligne : « Nouvelle version disponible » affichée")
            ok = not same
            await br.close()
    finally:
        bj.write_text(original); srv.terminate()
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
