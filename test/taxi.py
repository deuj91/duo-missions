"""Taxi: from « Je rentre » (Taxi mode) and from a mission's route, the ride apps of the place's country open.
Cyprus: Bolt + Cabcy (no Uber); France: Uber with the destination filled in, and Bolt. Run after `npm run build`:  python3 test/taxi.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3986, "http://localhost:3986"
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
            cm, moi = await phone("moi")
            await cm.grant_permissions(["geolocation", "clipboard-read", "clipboard-write"], origin=URL)
            opened = []
            await cm.route(re.compile(r"apps\.apple\.com|m\.uber\.com"), lambda r: (opened.append(r.request.url), r.fulfill(status=200, content_type="text/html", body="<p>app</p>"))[1])
            async def nomi(route):
                if "/reverse" in route.request.url: await route.fulfill(json={"address": {"house_number": "5", "road": "Odos Test", "city": "Nicosie"}, "display_name": "5, Odos Test, Nicosie"})
                else: await route.fulfill(json=[])
            await cm.route(re.compile(r"nominatim\.openstreetmap\.org"), nomi)
            await moi.goto(f"{URL}/demo?key=k"); await expect(moi.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token")
            assert api("PUT", "/api/me/home", {"lat": 35.1702, "lng": 33.3655}, mtok)[0] == 200
            s, z = api("POST", "/api/zones", {"name": "Hôtel Paris", "kind": "autre", "lat": 48.8606, "lng": 2.3376, "radius": 150}, mtok); assert s in (200, 201), z
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            menu = moi.locator("#people-menu")

            step("Je rentre en taxi à Nicosie : Bolt et Cabcy, pas d'Uber ; Bolt s'ouvre, l'adresse est copiée")
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Je rentre")).click()
            row = menu.locator(".taxirow")
            await expect(row).to_have_count(0)
            await menu.get_by_role("radio", name=re.compile("Taxi")).click()
            await expect(row).to_be_visible()
            await expect(row).to_contain_text("Uber n'existe pas à Chypre")
            names = [t.strip().split("\n")[0] for t in await row.locator(".taxi-app b").all_inner_texts()]
            assert names == ["Bolt", "Cabcy"], names
            async with moi.context.expect_page() as pg: await row.get_by_role("button", name=re.compile("Bolt")).click()
            await (await pg.value).close()
            assert any("apps.apple.com/app/id675033630" in u for u in opened), opened
            await expect(moi.locator(".toast", has_text="Bolt s'ouvre")).to_be_visible()
            clip = await moi.evaluate("navigator.clipboard.readText()")
            assert "Odos Test" in clip and "Maison" not in clip, clip  # the street address of home, not the word « Maison »

            step("Vers un lieu à Paris : Uber s'ouvre directement sur la course, destination remplie")
            await menu.get_by_role("radio", name=re.compile("Un autre lieu")).click()
            await menu.get_by_role("button", name=re.compile("Hôtel Paris")).click()
            names = [t.strip() for t in await row.locator(".taxi-app b").all_inner_texts()]
            assert names == ["Uber", "Bolt"], names
            await expect(row).not_to_contain_text("Chypre")
            opened.clear()
            async with moi.context.expect_page() as pg: await row.get_by_role("button", name=re.compile("Uber")).click()
            await (await pg.value).close()
            u = opened[0]
            assert u.startswith("https://m.uber.com/ul/?action=setPickup&pickup=my_location"), u
            assert "dropoff[latitude]=48.8606" in u.replace("%5B", "[").replace("%5D", "]") and "H%C3%B4tel%20Paris" in u, u
            await row.scroll_into_view_if_needed(); await moi.screenshot(path="/tmp/taxi1.png")
            await menu.get_by_role("button", name="Fermer").first.click() if await menu.get_by_role("button", name="Fermer").count() else None

            step("Depuis une mission à faire (Taxi ou autre appli) : les taxis sous les applis de navigation")
            cl, lea = await phone("léa")
            await lea.goto(f"{URL}/demo?key=k&as=lea"); await expect(lea.locator(".tabs")).to_be_visible()
            ltok = await lea.evaluate("localStorage.dm_token")
            s, m = api("POST", "/api/missions", {"title": "Prendre les fleurs", "category": "cafe", "lat": 35.1712, "lng": 33.3611, "points": 1}, ltok); assert s == 201, m
            await moi.goto(f"{URL}/?m={m['id']}"); await expect(moi.locator(".tabs")).to_be_visible()
            card = moi.locator(".mcard", has_text="Prendre les fleurs")
            await expect(card).to_be_visible(timeout=10000)
            await card.get_by_role("button", name="🚕 Taxi ou autre appli").click()
            await expect(card.locator(".taxirow")).to_be_visible()
            names = [t.strip() for t in await card.locator(".taxi-app b").all_inner_texts()]
            assert names == ["Bolt", "Cabcy"], names
            await card.locator(".taxirow").scroll_into_view_if_needed(); await moi.screenshot(path="/tmp/taxi2.png")

            assert not errors, errors
            ok = True
            print("taxi OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
