"""« Je rentre » : choisir sa maison par adresse ou sur la carte (pas seulement la position actuelle), puis partir.
Run after `npm run build`:  python3 test/home_pick.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3990, "http://localhost:3990"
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
            # address search: no Google key in tests, so OpenStreetMap answers (a fake answer here)
            async def nomi(route):
                u = route.request.url
                if "/search" in u:
                    await route.fulfill(json=[{"osm_id": 1, "lat": "35.1702", "lon": "33.3655", "name": "", "display_name": "12, Odos Lilas, Strovolos, Nicosie, Chypre"}])
                elif "/reverse" in u:
                    await route.fulfill(json={"address": {"house_number": "5", "road": "Odos Test", "city": "Nicosie"}})
                else: await route.fulfill(json={})
            await cm.route(re.compile(r"nominatim\.openstreetmap\.org"), nomi)
            await cm.route(re.compile(r"tile\.openstreetmap\.org|arcgisonline"), lambda r: r.fulfill(status=200, content_type="image/png", body=b""))
            await moi.goto(f"{URL}/demo?key=k"); await expect(moi.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token")
            menu = moi.locator("#people-menu")
            home = lambda: api("GET", "/api/state", None, mtok)[1]["circle"]["home"]
            assert home() is None

            step("Pas de maison : on la choisit par adresse")
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Je rentre")).click()
            await expect(menu.get_by_text("Où est ta maison ?")).to_be_visible()
            await expect(menu.get_by_role("button", name="Partager mon trajet")).to_be_disabled()
            await menu.get_by_role("button", name="🔎 Une adresse").click()
            await menu.get_by_label("Chercher ta maison").fill("12 rue des Lilas Nicosie")
            await menu.get_by_role("button", name="Chercher").click()
            await expect(menu.locator(".placepick li")).to_contain_text("Odos Lilas")
            await menu.locator(".placepick li").first.get_by_role("button", name="Choisir").click()
            await expect(moi.locator(".toast", has_text="Maison enregistrée 🏠").first).to_contain_text("12 Odos Lilas")
            assert home() == {"lat": 35.1702, "lng": 33.3655}, home()
            await expect(menu.get_by_text("Maison enregistrée")).to_be_visible()
            await moi.screenshot(path=str(SHOTS / "hp1-adresse.png"))

            step("Modifier : un point sur la vraie carte de Balisou (le menu s'efface, on touche l'endroit)")
            await menu.get_by_role("button", name="modifier l'adresse").click()
            await menu.get_by_role("button", name="🗺️ Sur la carte").click()
            bar = moi.get_by_role("status", name="Choisir un point sur la carte")
            await expect(bar).to_contain_text("Touche la carte à l'endroit de ta maison")
            await expect(menu).to_be_hidden()  # out of the way, but still there
            await expect(moi.locator(".mappick")).to_have_count(0)  # no small separate map any more
            mapel = moi.locator(".mapview .map")
            box = await mapel.bounding_box()
            await moi.mouse.click(box["x"] + box["width"] * 0.6, box["y"] + box["height"] * 0.55)
            await expect(bar).to_contain_text("5 Odos Test, Nicosie")  # the street under the pin
            await expect(moi.locator(".pin.draft")).to_have_count(1)
            await moi.screenshot(path=str(SHOTS / "hp2-carte.png"))
            await bar.get_by_role("button", name="Valider ce point").click()
            await toast(moi, "Maison enregistrée 🏠")
            await expect(menu).to_be_visible()
            await expect(menu.get_by_text("Maison enregistrée")).to_be_visible()
            h = home()
            assert h != {"lat": 35.1702, "lng": 33.3655}, h

            step("Et on part : « Je rentre » vers cette maison")
            await menu.get_by_role("button", name="Partager mon trajet").click()
            await toast(moi, "C'est parti")
            t = api("GET", "/api/state", None, mtok)[1]["circle"]["trips"][0]
            assert (t["dest"]["lat"], t["dest"]["lng"]) == (h["lat"], h["lng"]), t

            step("La zone « Maison » suit la nouvelle adresse")
            st, z = api("POST", "/api/zones", {"kind": "maison", "name": "Maison", "lat": 35.0, "lng": 33.0, "people": []}, mtok)
            assert st == 201
            assert api("PUT", "/api/me/home", {"lat": 35.18, "lng": 33.37}, mtok)[0] == 200
            zz = api("GET", "/api/state", None, mtok)[1]["circle"]["zones"]["mine"][0]
            assert (zz["lat"], zz["lng"]) == (35.18, 33.37), zz

            step("Mes lieux : enregistrer un lieu trouvé ⭐, le revoir sur la carte, dans la recherche et dans Proches › Mes lieux")
            if await menu.get_by_role("button", name="Fermer le menu").is_visible(): await menu.get_by_role("button", name="Fermer le menu").click()
            api("PUT", "/api/me/home", {"lat": 35.176, "lng": 33.36}, mtok)
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            # the "maison" zone is on the map
            await expect(moi.get_by_role("button", name="Mon lieu : Maison")).to_be_visible()
            st, z = api("POST", "/api/zones", {"kind": "travail", "name": "Bureau", "lat": 35.172, "lng": 33.364, "people": []}, mtok)
            assert st == 201
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            await moi.get_by_role("button", name="Mon lieu : Bureau").click()
            card = moi.locator(".placecard")
            await expect(card).to_contain_text("Bureau")
            await expect(card.get_by_role("button", name="Enregistrer dans mes lieux")).to_have_count(0)  # already mine
            await card.get_by_role("button", name=re.compile("Fermer")).first.click()
            await moi.get_by_role("button", name="Rechercher un lieu autour de moi").click()
            await expect(moi.locator(".msquick.mine")).to_contain_text("💼 Bureau")
            await moi.locator(".msquick.mine .chip", has_text="Bureau").click()
            await expect(card).to_contain_text("Bureau")
            await moi.get_by_role("button", name="Fermer la recherche").click()
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("^Mes lieux")).click()
            await expect(menu.get_by_test_id("zone")).to_have_count(2)
            await expect(menu).to_contain_text("Adresse enregistrée")
            await moi.screenshot(path=str(SHOTS / "hp3-mes-lieux.png"))
            # in "je rentre": my places as one-tap destinations
            await menu.get_by_role("button", name="Fermer le menu").click()
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Je rentre")).click()
            await menu.get_by_role("radio", name=re.compile("Un autre lieu")).click()
            await menu.locator(".chip", has_text="Bureau").click()
            await expect(menu).to_contain_text("📍 Bureau")

            assert not errors, errors
            ok = True
            print("home_pick OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
