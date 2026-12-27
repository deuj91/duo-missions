"""Fermer en glissant : une discussion glisse vers la droite et revient à la liste, la liste se ferme pareil,
une fiche se ferme en glissant vers le bas. Run after `npm run build`:  python3 test/swipe_close.py"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3969, "http://localhost:3969"
def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def swipe(page, x0, y0, x1, y1, steps=12):
    """A finger sliding (touch events), the way an iPhone does it."""
    await page.evaluate("""([x0, y0, x1, y1, steps]) => new Promise(done => {
      const el = document.elementFromPoint(x0, y0);
      const t = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(x0, y0)], changedTouches: [t(x0, y0)], bubbles: true, cancelable: true }));
      let i = 0;
      const go = () => {
        i++; const x = x0 + (x1 - x0) * i / steps, y = y0 + (y1 - y0) * i / steps;
        el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(x, y)], changedTouches: [t(x, y)], bubbles: true, cancelable: true }));
        if (i < steps) setTimeout(go, 16);
        else { el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(x, y)], bubbles: true, cancelable: true })); setTimeout(done, 400); }
      };
      setTimeout(go, 16);
    })""", [x0, y0, x1, y1, steps])

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "sa@sw.fr", "name": "Sacha", "password": "motdepasse1"})[1]["token"]
        b = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "sb@sw.fr", "name": "Bea", "password": "motdepasse1"})[1]["token"]
        api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, b)
        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR")
            await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            pg = await c.new_page(); errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            await pg.goto(URL); await pg.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await pg.goto(URL)
            await expect(pg.locator(".tabs")).to_be_visible(timeout=15000)

            print("• La discussion glisse vers la droite et se ferme")
            await pg.get_by_role("button", name=re.compile("^Messages")).first.click()
            chat = pg.get_by_test_id("chat")
            await expect(chat).to_be_visible()
            await swipe(pg, 120, 400, 140, 405)  # a small slide: it comes back
            await expect(chat).to_be_visible()
            await swipe(pg, 60, 400, 330, 410)
            await expect(chat).to_have_count(0)
            await swipe(pg, 50, 400, 330, 400)  # the list too

            print("• Un geste vertical (défiler) ne ferme pas")
            await pg.get_by_role("button", name=re.compile("^Messages")).first.click()
            await expect(chat).to_be_visible()
            await swipe(pg, 200, 500, 205, 250)
            await expect(chat).to_be_visible()
            await swipe(pg, 40, 300, 320, 300)
            await expect(chat).to_have_count(0)

            print("• On revient à la liste des discussions, qui se ferme pareil")
            hub = pg.get_by_role("dialog", name="Discussions")
            await expect(hub).to_be_visible()
            await swipe(pg, 50, 400, 330, 400)
            await expect(hub).to_have_count(0)

            print("• Une fiche se ferme en glissant vers le bas")
            await pg.get_by_test_id("people-btn").click(); await pg.get_by_test_id("open-nous").click()
            await pg.get_by_test_id("note-btn").click()
            nc = pg.get_by_test_id("note-compose")
            await expect(nc).to_be_visible()
            bb = await nc.bounding_box()
            await swipe(pg, 200, bb["y"] + 20, 200, bb["y"] + 400)
            await expect(nc).to_have_count(0)
            assert not errors, errors
            ok = True
            print("swipe_close OK")
            await br.close()
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
