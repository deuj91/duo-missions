"""« Je rentre » (live trip + arrival), « Bien arrivé·e », shared shopping list (couple and circle), circle polls,
light theme and the couple's colour. Run after `npm run build`:  python3 test/live.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3997, "http://localhost:3997"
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
            me_id = api("GET", "/api/state", None, mtok)[1]["me"]["id"]; lea_id = api("GET", "/api/state", None, ltok)[1]["me"]["id"]
            otok = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "oujdi@test.fr", "password": "motdepasse1", "name": "Oujdi"})[1]["token"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, mtok)[1]["code"]}, otok)[0] == 201
            oid = api("GET", "/api/state", None, otok)[1]["me"]["id"]
            st, g = api("POST", "/api/circles", {"name": "Potes", "emoji": "🍻", "members": [lea_id, oid]}, mtok); assert st == 201, g
            menu = moi.locator("#people-menu"); lm = lea.locator("#people-menu")
            cid = api("GET", "/api/state", None, mtok)[1]["couple"]["id"]

            step("Je rentre : Moi partage son trajet vers la maison, Léa le voit en direct puis « bien arrivé »")
            assert api("PUT", "/api/me/home", {"lat": 35.185, "lng": 33.37}, mtok)[0] == 200
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Je rentre")).click()
            await expect(menu.get_by_role("radio", name=re.compile("Maison"))).to_have_attribute("aria-checked", "true")
            await menu.get_by_role("radio", name=re.compile("Voiture")).click()
            await menu.get_by_role("button", name="Partager mon trajet").click()
            await toast(moi, "C'est parti")
            await expect(moi.locator(".tripbar").first).to_contain_text("Tu rentres")
            await toast(lea, "rentre 🏠", "Arrivée vers")
            await expect(lea.locator(".tripbar").first).to_contain_text("rentre")
            await moi.screenshot(path=str(SHOTS / "lv1-trajet.png")); await lea.screenshot(path=str(SHOTS / "lv1-trajet-lea.png"))
            await expect(moi.locator(".tripbar").first.get_by_role("button", name=re.compile("Arrivé"))).to_have_count(0)  # no button: only the GPS
            await lea.locator(".tripbar").first.get_by_role("button", name="Voir").click()
            await cm.set_geolocation({"latitude": 35.1851, "longitude": 33.3701})
            await toast(lea, "bien arrivé", timeout=40000)
            await expect(lea.locator(".tripbar.done").first).to_contain_text("bien arrivé")
            await expect(moi.locator(".tripbar:not(.done)")).to_have_count(0, timeout=15000)

            assert api("POST", f"/api/trips/{api('GET', '/api/state', None, mtok)[1]['circle']['trips'][0]['id']}/arrived", None, mtok)[0] == 403

            step("Trajet arrêté avant d'arriver : Léa voit « arrivée non confirmée »")
            await cm.set_geolocation({"latitude": 35.176, "longitude": 33.36})
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Je rentre")).click()
            await menu.get_by_role("button", name="Partager mon trajet").click()
            await toast(lea, "rentre 🏠")
            await expect(moi.locator(".tripbar").first).to_contain_text("Arrivée confirmée par GPS")
            await moi.locator(".tripbar").first.get_by_role("button", name="Arrêter").click()
            await toast(lea, "a arrêté son trajet", "non confirmée")
            await expect(lea.locator(".tripbar.warn").first).to_contain_text("a arrêté son trajet")

            step("Bien arrivé·e : un tap prévient le cercle")
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Bien arrivé")).click()
            await menu.get_by_label("Où es-tu arrivé·e").fill("au resto")
            await menu.locator("label", has_text="Potes").locator("input").check()
            await menu.get_by_role("button", name=re.compile("Prévenir")).click()
            await toast(lea, "bien arrivé", "au resto")

            step("Liste partagée du couple : Léa ajoute, Moi coche, en direct")
            try: await menu.get_by_role("button", name="Fermer le menu").click(timeout=3000)
            except Exception: pass  # the menu may have closed by itself after sending
            await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click(); await lea.get_by_test_id("people-btn").click(); await lea.get_by_test_id("open-nous").click()
            for p in (moi, lea): await p.get_by_role("button", name=re.compile("Liste de courses")).click()
            await lea.get_by_label("Ajouter à la liste du couple").fill("Lait")
            await lea.get_by_role("button", name="Ajouter", exact=True).click()
            item = moi.get_by_test_id("list-item").filter(has_text="Lait")
            await expect(item).to_contain_text("ajouté par")
            await item.locator("input").check()
            await expect(lea.get_by_test_id("list-item").filter(has_text="Lait")).to_contain_text("pris par")
            await lea.get_by_role("button", name=re.compile("Enlever ce qui est pris")).click()
            await expect(moi.get_by_test_id("list-item")).to_have_count(0)
            await lea.screenshot(path=str(SHOTS / "lv2-liste.png"))

            step("Sondage du cercle : 3 votes, le gagnant devient une activité")
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name="Sondages du cercle Potes").click()
            await menu.get_by_role("button", name=re.compile("Nouveau sondage")).click()
            await menu.get_by_label("Question").fill("Quel soir pour le resto ?")
            await menu.get_by_label("Choix 1", exact=True).fill("Vendredi"); await menu.get_by_label("Choix 2", exact=True).fill("Samedi")
            await menu.get_by_role("button", name=re.compile("Ajouter un choix")).click(); await menu.get_by_label("Choix 3", exact=True).fill("Dimanche")
            await menu.get_by_role("button", name="Lancer").click()
            await toast(moi, "Sondage lancé")
            await toast(lea, "nouveau sondage", "Quel soir")
            await menu.get_by_test_id("poll").get_by_role("button", name=re.compile("^Samedi")).click()
            await expect(menu.get_by_test_id("poll")).to_contain_text("1/3 ont voté")
            pid = api("GET", "/api/state", None, ltok)[1]["circle"]["polls"][0]["id"]
            await lea.get_by_test_id("people-btn").click()
            await lm.get_by_role("button", name="Sondages du cercle Potes").click()
            await lm.get_by_test_id("poll").get_by_role("button", name=re.compile("^Samedi")).click()
            await expect(lm.get_by_test_id("poll")).to_contain_text("2/3 ont voté")
            await moi.screenshot(path=str(SHOTS / "lv3-sondage.png"))
            assert api("POST", f"/api/polls/{pid}/vote", {"choice": 0}, otok)[0] == 200
            await toast(moi, "Sondage terminé", "Samedi")
            await expect(menu.get_by_test_id("poll")).to_contain_text("« Samedi » l'emporte")
            acts = api("GET", "/api/state", None, otok)[1]["circle"]["activities"]
            assert any("Samedi" in a["title"] for a in acts), acts

            step("Fond d'écran : un thème pour moi, puis une photo de la galerie pour nous deux")
            if await menu.get_by_role("button", name="Fermer le menu").is_visible(): await menu.get_by_role("button", name="Fermer le menu").click()
            await moi.get_by_role("button", name=re.compile("^Messages")).click()
            await moi.get_by_role("dialog", name="Discussions").get_by_test_id("conv").filter(has_text="Léa (test)").click()
            dlg = moi.get_by_role("dialog", name="Messages avec Léa (test)")
            await dlg.get_by_role("button", name="Fond d'écran de la discussion").click()
            # touching a theme applies it at once: no "Enregistrer" button any more
            await expect(dlg.locator(".wallpick").get_by_role("button", name="Enregistrer")).to_have_count(0)
            await dlg.get_by_role("radio", name="Galaxie").click()
            await expect(dlg.get_by_role("status")).to_contain_text("Appliqué")
            await dlg.get_by_role("button", name="Fermer le choix du fond").click()
            await expect(dlg.locator(".wallpick")).to_have_count(0)
            assert "galaxie.svg" in await dlg.evaluate("e => e.style.backgroundImage")  # kept after closing (the old crash spot)
            assert api("GET", "/api/state", None, mtok)[1]["circle"]["walls"][f"couple:{cid}"]["wall"] == "galaxie"
            # several quick taps: the last one wins; closing right away still keeps it
            await dlg.get_by_role("button", name="Fond d'écran de la discussion").click()
            await dlg.get_by_role("radio", name="Aurore").click(); await dlg.get_by_role("radio", name="Nuit étoilée").click()
            await dlg.get_by_label("Assombrir le fond").fill("40")
            await dlg.get_by_role("button", name="Terminé").click()
            await expect(dlg.locator(".wallpick")).to_have_count(0)
            w = api("GET", "/api/state", None, mtok)[1]["circle"]["walls"][f"couple:{cid}"]
            assert (w["wall"], w["dim"]) == ("nuit", 40), w
            assert "nuit.svg" in await dlg.evaluate("e => e.style.backgroundImage")
            await moi.screenshot(path=str(SHOTS / "lv5-fond-theme.png"))
            # a photo from the gallery, for both of us
            await dlg.get_by_role("button", name="Fond d'écran de la discussion").click()
            await dlg.get_by_label(re.compile("Aussi chez")).check()
            await dlg.get_by_label("Photo de la galerie").set_input_files(str(ROOT / "test" / "fixtures" / "lucas.jpg"))
            await expect(dlg.get_by_role("radio", name=re.compile("Ma photo"))).to_have_attribute("aria-checked", "true")
            await expect(dlg.get_by_role("status")).to_contain_text("aussi chez")
            await toast(lea, "a changé le fond de votre discussion")
            await dlg.get_by_role("button", name="Fermer le choix du fond").click()
            await until(moi, "() => document.querySelector('.chat').style.backgroundImage.includes('blob:')")
            await moi.screenshot(path=str(SHOTS / "lv5-fond-photo.png"))
            if await lm.get_by_role("button", name="Fermer le menu").is_visible(): await lm.get_by_role("button", name="Fermer le menu").click()
            await lea.get_by_role("button", name=re.compile("^Messages")).click()
            await lea.get_by_role("dialog", name="Discussions").get_by_test_id("conv").filter(has_text="Moi").first.click()
            await until(lea, "() => document.querySelector('.chat')?.style.backgroundImage.includes('blob:')")
            await lea.get_by_role("button", name="Retour aux discussions").click()
            await lea.get_by_role("button", name="Fermer les discussions").click()
            await dlg.get_by_role("button", name="Retour aux discussions").click()
            await moi.get_by_role("button", name="Fermer les discussions").click()

            step("Thème clair + couleur du couple (Léa la voit aussi)")
            await moi.get_by_role("button", name=re.compile("Réglages")).first.click()
            await moi.get_by_role("button", name=re.compile("Clair")).click()
            assert await moi.evaluate("document.documentElement.dataset.theme") == "light"
            await moi.get_by_role("radio", name="Menthe").click()
            assert await moi.evaluate("document.documentElement.dataset.accent") == "menthe"
            await lea.reload(); await expect(lea.locator(".tabs")).to_be_visible()
            for _ in range(40):
                if await lea.evaluate("document.documentElement.dataset.accent") == "menthe": break
                await lea.wait_for_timeout(250)
            assert await lea.evaluate("document.documentElement.dataset.accent") == "menthe"
            assert await lea.evaluate("document.documentElement.dataset.theme") == "dark"  # the theme is per person
            await moi.screenshot(path=str(SHOTS / "lv4-clair-reglages.png"))
            await moi.keyboard.press("Escape"); await moi.wait_for_timeout(300)
            await moi.screenshot(path=str(SHOTS / "lv4-clair.png"))
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            assert await moi.evaluate("document.documentElement.dataset.theme") == "light"
            await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click(); await moi.screenshot(path=str(SHOTS / "lv4-clair-duo.png"))
            await moi.get_by_test_id("people-btn").click(); await moi.screenshot(path=str(SHOTS / "lv4-clair-proches.png"))

            assert not errors, errors
            ok = True
            print("live OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
