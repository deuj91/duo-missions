"""Favourite zones: Léa adds « Travail » where she is, leaves, comes back: Moi is told « arrivée au travail » and sees it in Mes proches.
Run after `npm run build`:  python3 test/zones.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3991, "http://localhost:3991"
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
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k", "ZONE_GAP_MS": "1500", "ASK_HOME_HOURS": "0-24"}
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
            api("PATCH", "/api/me", {"shareLocation": True, "gender": "f"}, ltok)
            await lea.reload(); await expect(lea.locator(".tabs")).to_be_visible()
            menu = moi.locator("#people-menu"); lm = lea.locator("#people-menu")

            step("Léa ajoute « Travail » là où elle est, Moi prévenu")
            await lea.get_by_test_id("people-btn").click()
            await lm.get_by_role("button", name=re.compile("Mes lieux")).click()
            await lm.get_by_role("button", name="+ Ajouter un lieu").click()
            await lm.get_by_role("radio", name=re.compile("Travail")).click()
            await expect(lm.get_by_label("Nom du lieu")).to_have_value("Travail")
            await lm.get_by_role("button", name=re.compile("J'y suis")).click()
            await expect(lm.locator(".zone-form")).to_contain_text("Ma position actuelle")
            await expect(lm.locator("label", has_text="Moi").locator("input")).to_be_checked()  # the partner by default
            await lm.get_by_label("Quand je pars").check()
            await lm.get_by_role("button", name="Ajouter ce lieu").click()
            await toast(lea, "Lieu ajouté 💼")
            await expect(lm.get_by_test_id("zone")).to_contain_text("arrivée et départ → Moi")
            await lea.screenshot(path=str(SHOTS / "zn1-lieux.png"))
            await lm.get_by_role("button", name="Fermer le menu").click()

            step("Elle part du travail le soir : « Tu rentres ? » ; un tap prévient Moi")
            api("PUT", "/api/me/home", {"lat": 35.20, "lng": 33.36}, ltok)
            await cl.set_geolocation({"latitude": 35.186, "longitude": 33.36})  # ~1,1 km
            await toast(moi, "a quitté le travail", timeout=30000)
            ask = lea.get_by_test_id("home-ask")
            await expect(ask).to_contain_text("Préviens Moi", timeout=15000)
            await lea.screenshot(path=str(SHOTS / "zn-ask-home.png"))
            await ask.get_by_role("button", name="Oui, je rentre").click()
            await toast(lea, "Bon retour 🏠", "Moi suit ton trajet")
            await toast(moi, "rentre 🏠", timeout=15000)
            lst = api("GET", "/api/state", None, ltok)[1]
            mine = [t for t in lst["circle"]["trips"] if t["by"] == lst["me"]["id"] and t["status"] == "active"]
            assert len(mine) == 1 and mine[0]["dest"]["name"] == "Maison", mine
            assert api("POST", f"/api/trips/{mine[0]['id']}/cancel", {}, ltok)[0] == 200

            step("Elle revient : « Léa est arrivée au travail »")
            await moi.wait_for_timeout(1700)
            await cl.set_geolocation({"latitude": 35.1761, "longitude": 33.3601})
            await toast(moi, "est arrivé·e au travail", timeout=30000)
            await moi.get_by_test_id("people-btn").click()
            await expect(menu.get_by_test_id("person-couple")).to_contain_text("💼 Au travail depuis")
            await moi.screenshot(path=str(SHOTS / "zn2-proches.png"))
            st = api("GET", "/api/state", None, mtok)[1]
            z = st["circle"]["zones"]["others"][0]
            assert z["inside"] is True and "lat" not in z, z  # never the address

            step("Modifier puis supprimer")
            await lea.get_by_test_id("people-btn").click()
            await lm.get_by_role("button", name=re.compile("Mes lieux")).click()
            await lm.get_by_role("button", name="Modifier Travail").click()
            await lm.get_by_role("radio", name=re.compile("Grande")).click()
            await lm.get_by_role("button", name="Enregistrer", exact=True).click()
            await toast(lea, "Lieu modifié")
            await lm.get_by_role("button", name="Supprimer Travail").click()
            await toast(lea, "Lieu supprimé")
            await expect(lm.get_by_test_id("zone")).to_have_count(0)

            assert not errors, errors
            ok = True
            print("zones OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
