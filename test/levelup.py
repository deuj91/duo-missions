"""Level up: 3 missions won → « Complice » : the padlock shakes, breaks, the new level shows; once only; replay from Progrès.
Run after `npm run build`:  python3 test/levelup.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3988, "http://localhost:3988"
errors = []

def step(t): print("•", t)

def api(method, path, body=None, token=None):
    req = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"content-type": "application/json", **({"authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def until(page, js, timeout=15000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if await page.evaluate(js): return
        await page.wait_for_timeout(200)
    raise AssertionError(f"jamais vrai : {js}")

async def toast(page, *subs, timeout=8000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if any(all(x in t for x in subs) for t in await page.evaluate("window.__toasts || []")): return
        await page.wait_for_timeout(150)
    raise AssertionError(f"pas de toast {subs}: {await page.evaluate('window.__toasts || []')}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            async def phone(who):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia",
                                           permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36})
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            cm, moi = await phone("moi"); cl, lea = await phone("léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token"); ltok = await lea.evaluate("localStorage.dm_token")
            st = api("GET", "/api/state", None, ltok)[1]; lid = st["me"]["id"]
            earned = (st.get("balances") or {}).get(lid, {}).get("earned", 0)
            assert earned < 3, earned
            assert await lea.evaluate(f"localStorage.getItem('loove_level_{lid}')") == "1"  # remembered silently, no animation the first time
            await expect(lea.get_by_test_id("levelup")).to_have_count(0)

            step("Léa réussit des missions jusqu'au niveau 2 : le cadenas tremble, se brise, « Complice » apparaît")
            for i in range(3 - earned):
                s1, m = api("POST", "/api/missions", {"title": f"Mission {i}", "category": "cafe", "lat": 35.1765, "lng": 33.3606, "points": 1}, mtok); assert s1 == 201, m
                assert api("POST", f"/api/missions/{m['id']}/done", {}, ltok)[0] == 200
                assert api("POST", f"/api/missions/{m['id']}/validate", {}, mtok)[0] == 200
            lu = lea.get_by_test_id("levelup")
            await expect(lu).to_be_visible(timeout=15000)
            await expect(lu).to_have_class(re.compile("shake"))
            await lea.wait_for_timeout(700); await lea.screenshot(path=str(SHOTS / "lu1-tremble.png"))
            await expect(lu).to_have_class(re.compile("break"), timeout=3000)
            await lea.wait_for_timeout(250); await lea.screenshot(path=str(SHOTS / "lu2-casse.png"))
            await expect(lu).to_have_class(re.compile("reveal"), timeout=3000)
            await expect(lu.locator(".lu-text")).to_contain_text("Niveau 2 franchi")
            await expect(lu.locator("h2")).to_have_text("Complice")
            await expect(lu).to_contain_text(re.compile(r"«\s*Partenaire de choc\s*», à 10\smissions"))
            await lea.wait_for_timeout(800); await lea.screenshot(path=str(SHOTS / "lu3-niveau.png"))
            await lu.get_by_role("button", name="Continuer").click()
            await expect(lu).to_have_count(0)

            step("Une seule fois : pas de nouvelle animation au rechargement ; « Revoir » dans Progrès ; un tap passe l'animation")
            await lea.reload(); await expect(lea.locator(".tabs")).to_be_visible(); await lea.wait_for_timeout(1500)
            await expect(lu).to_have_count(0)
            await lea.get_by_test_id("people-btn").click(); await lea.get_by_test_id("open-nous").click()
            await lea.get_by_test_id("parcours-succes").click()
            await lea.get_by_role("button", name="Revoir le passage de niveau").click()
            await expect(lu).to_be_visible()
            await lu.click(position={"x": 30, "y": 30})  # a tap skips straight to the new level
            await expect(lu).to_have_class(re.compile("reveal"))
            await lu.click(position={"x": 30, "y": 30})
            await expect(lu).to_have_count(0)
            await expect(moi.get_by_test_id("levelup")).to_have_count(0)  # Moi didn't level up

            assert not errors, errors
            ok = True
            print("levelup OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
