"""Checks the service worker's lock-screen notification code with a real push event (Chrome DevTools).
Run after `npm run build`:  python3 test/push_sw.py
"""
import asyncio, json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT, URL = 3996, "http://localhost:3996"

def wait():
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); return
        except Exception: time.sleep(0.2)
    raise SystemExit("server did not start")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": ""}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    ok = True
    try:
        wait()
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(permissions=["notifications"], locale="fr-FR")
            page = await ctx.new_page()
            await page.goto(URL)
            await page.wait_for_function("navigator.serviceWorker.controller !== null || navigator.serviceWorker.ready", timeout=10000)
            await page.evaluate("navigator.serviceWorker.ready")
            cdp = await ctx.new_cdp_session(page)
            regs = []
            cdp.on("ServiceWorker.workerRegistrationUpdated", lambda e: regs.extend(e["registrations"]))
            await cdp.send("ServiceWorker.enable")
            for _ in range(50):
                if regs: break
                await asyncio.sleep(0.1)
            reg_id = regs[0]["registrationId"]
            payload = {"title": "Nouvelle mission de Lucas", "body": "Lui apporter un café · 1 pt", "kind": "mission_new", "id": "m-123"}
            await cdp.send("ServiceWorker.deliverPushMessage", {"origin": URL, "registrationId": reg_id, "data": json.dumps(payload)})
            notes = []
            for _ in range(50):
                notes = await page.evaluate("""async () => (await (await navigator.serviceWorker.ready).getNotifications())
                    .map(n => ({ title: n.title, body: n.body, tag: n.tag, data: n.data, icon: n.icon }))""")
                if notes: break
                await asyncio.sleep(0.1)
            print("notification affichée :", notes)
            n = notes[0] if notes else {}
            ok = (n.get("title") == "Nouvelle mission de Lucas" and n.get("body") == "Lui apporter un café · 1 pt"
                  and n.get("tag") == "m-m-123" and n.get("data", {}).get("id") == "m-123" and n.get("icon", "").endswith("/icon-192.png"))
            # a malformed push still shows something sensible
            await cdp.send("ServiceWorker.deliverPushMessage", {"origin": URL, "registrationId": reg_id, "data": "pas du json"})
            await asyncio.sleep(0.5)
            titles = await page.evaluate("async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => n.title + ' | ' + n.body)")
            print("après un message mal formé :", titles)
            ok = ok and any(t.startswith("Balisou | pas du json") for t in titles)

            # a new version is deployed while the app is open: it must offer a reload
            sw = ROOT / "dist" / "sw.js"
            original = sw.read_text()
            try:
                sw.write_text(original.replace("const CACHE = '", "const CACHE = 'next-"))
                await page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
                await page.locator(".toast.tap", has_text="Nouvelle version disponible").wait_for(timeout=10000)
                print("nouvelle version : proposition de rechargement affichée")
                async with page.expect_navigation():
                    await page.locator(".toast.tap", has_text="Nouvelle version disponible").click()
                print("rechargement effectué")
            except Exception as e:
                print("nouvelle version : ÉCHEC", e); ok = False
            finally:
                sw.write_text(original)
            await br.close()
    finally:
        srv.terminate()
    print("OK : notifications de l'écran verrouillé conformes" if ok else "ÉCHEC")
    raise SystemExit(0 if ok else 1)

asyncio.run(main())
