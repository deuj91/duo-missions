"""Shared battery and SOS: battery seen by the partner, long press SOS, alarm screen, live bar, « je vais bien », SOS contacts.
Run after `npm run build`:  python3 test/sos.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3993, "http://localhost:3993"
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
            await cl.add_init_script("navigator.getBattery = () => Promise.resolve({ level: 0.4, charging: false, addEventListener() {} })")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token"); ltok = await lea.evaluate("localStorage.dm_token")
            menu = moi.locator("#people-menu"); lm = lea.locator("#people-menu")

            step("Batterie : Léa partage sa position, Moi voit « 🔋 40 % »")
            api("PATCH", "/api/me", {"shareLocation": True}, ltok)
            await lea.reload(); await expect(lea.locator(".tabs")).to_be_visible()
            for _ in range(60):
                b = (api("GET", "/api/state", None, mtok)[1].get("partner") or {}).get("battery")
                if b: break
                await moi.wait_for_timeout(500)
            assert b and b["level"] == 40, b
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            await moi.get_by_test_id("people-btn").click()
            await expect(menu.get_by_test_id("person-couple")).to_contain_text("🔋 40 %")
            await menu.get_by_role("button", name="Fermer le menu").click()

            step("SOS : un appui court ne déclenche rien")
            await lea.get_by_test_id("people-btn").click()
            sos = lm.get_by_role("button", name="SOS : maintenir 2 secondes")
            await sos.click()
            await toast(lea, "Maintiens le bouton SOS 2 secondes")
            assert not api("GET", "/api/state", None, mtok)[1]["circle"]["sos"]

            step("SOS par erreur : après l'appui long, 4 s pour annuler ; personne n'est prévenu")
            box = await sos.bounding_box()
            await lea.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            await lea.mouse.down(); await lea.wait_for_timeout(2400); await lea.mouse.up()
            arming = lm.get_by_role("button", name=re.compile("Alerte envoyée dans \\d secondes : annuler"))
            await expect(arming).to_be_visible()
            await lea.wait_for_timeout(700)  # a real thumb: the release of the long press itself never cancels (0.5 s guard)
            await arming.click()
            await toast(lea, "Alerte annulée", "Personne n'a été prévenu")
            await lea.wait_for_timeout(5000)
            await expect(moi.get_by_role("alertdialog")).to_have_count(0)
            await expect(lea.get_by_test_id("sos-mine")).to_have_count(0)

            step("SOS : appui long 2 s puis 4 s → Moi reçoit l'écran d'alerte")
            sos = lm.get_by_role("button", name="SOS : maintenir 2 secondes")
            box = await sos.bounding_box()
            await lea.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            await lea.mouse.down(); await lea.wait_for_timeout(2400); await lea.mouse.up()
            await toast(lea, "Alerte envoyée", "1 proche prévenu")
            alert = moi.get_by_role("alertdialog", name="SOS de Léa (test)")
            await expect(alert).to_be_visible(timeout=10000)
            await expect(alert).to_contain_text("Léa (test) a besoin d'aide")
            await expect(alert).to_contain_text("🔋 40 %")
            await expect(alert.get_by_role("link", name="📞 Appeler le 112")).to_have_attribute("href", "tel:112")
            await moi.screenshot(path=str(SHOTS / "sos1-alerte.png"))
            if await lm.get_by_role("button", name="Fermer le menu").is_visible(): await lm.get_by_role("button", name="Fermer le menu").click()
            await expect(lea.get_by_test_id("sos-mine")).to_contain_text("Alerte SOS en cours")
            await lea.screenshot(path=str(SHOTS / "sos2-moi.png"))
            await alert.get_by_role("button", name="J'ai vu, je m'en occupe").click()
            await expect(alert).to_have_count(0)
            bar = moi.get_by_test_id("sos")
            await expect(bar).to_contain_text("Léa (test) a besoin d'aide")
            await bar.get_by_role("button", name="Voir").click()
            await moi.screenshot(path=str(SHOTS / "sos3-barre.png"))
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            await expect(moi.get_by_role("alertdialog")).to_have_count(0)  # already seen: not again

            step("Dans Proches, le bouton SOS devient « Arrêter mon SOS » (jamais bloqué)")
            if not await lm.is_visible(): await lea.get_by_test_id("people-btn").click()
            await expect(lm.get_by_role("button", name="SOS en cours : arrêter mon alerte")).to_be_enabled()
            if await lm.get_by_role("button", name="Fermer le menu").is_visible(): await lm.get_by_role("button", name="Fermer le menu").click()

            step("Je vais bien : l'alerte se termine pour tout le monde")
            await lea.get_by_test_id("sos-mine").get_by_role("button", name="Je vais bien").click()
            await toast(moi, "✅ Léa (test) va bien")
            await expect(moi.get_by_test_id("sos")).to_contain_text("va bien")
            await expect(lea.get_by_test_id("sos-mine")).to_have_count(0)

            step("Fausse alerte : relancée puis annulée depuis la barre, Moi reçoit « Fausse alerte »")
            if await lm.get_by_role("button", name="Fermer le menu").is_visible(): await lm.get_by_role("button", name="Fermer le menu").click()
            tok = await lea.evaluate("localStorage.dm_token")
            await lea.evaluate("fetch('/api/sos',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+localStorage.dm_token},body:'{}'})")
            await expect(lea.get_by_test_id("sos-mine")).to_be_visible(timeout=10000)
            if await moi.get_by_role("alertdialog").count(): await moi.get_by_role("alertdialog").get_by_role("button", name="J'ai vu, je m'en occupe").click()
            await lea.get_by_test_id("sos-mine").get_by_role("button", name="Fausse alerte").click()
            await toast(lea, "Fausse alerte annulée")
            await expect(lea.get_by_test_id("sos-mine")).to_have_count(0)
            await toast(moi, "Fausse alerte : Léa (test) va bien")
            # pressed again on a stale screen: no error, it is already over
            sid = await lea.evaluate("fetch('/api/state',{headers:{authorization:'Bearer '+localStorage.dm_token}}).then(r=>r.json()).then(s=>s.circle.sos[0].id)")
            st = await lea.evaluate(f"fetch('/api/sos/{sid}/end',{{method:'POST',headers:{{authorization:'Bearer '+localStorage.dm_token}}}}).then(r=>r.status)")
            assert st == 200, st
            void = tok

            step("Réglages : contacts SOS et batterie")
            await lea.get_by_role("button", name="Réglages", exact=True).click()
            box = lea.get_by_role("region", name="SOS et batterie")
            await box.locator("label", has_text="Moi").locator("input").uncheck()
            await expect(box.get_by_role("alert")).to_contain_text("Personne n'est choisi")
            await box.locator("label", has_text="Moi").locator("input").check()
            await expect(box.get_by_role("alert")).to_have_count(0)
            await box.get_by_label(re.compile("Partager le niveau de ma batterie")).uncheck()
            for _ in range(30):
                if (api("GET", "/api/state", None, mtok)[1]["partner"] or {}).get("battery") is None: break
                await lea.wait_for_timeout(300)
            assert api("GET", "/api/state", None, mtok)[1]["partner"]["battery"] is None
            await lea.screenshot(path=str(SHOTS / "sos4-reglages.png"))

            assert not errors, errors
            ok = True
            print("sos OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
