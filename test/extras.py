"""Forgotten password, photos / voice / reactions in the chat, memories album, block and unblock, report, delete the account.
Run after `npm run build`:  python3 test/extras.py   (SHOTS=dir for screenshots)"""
import asyncio, json, os, re, subprocess, tempfile, threading, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent
SHOTS = Path(os.environ.get("SHOTS", HERE / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3998, "http://localhost:3998"
errors, logs = [], []

def step(t): print("•", t)

def api(method, path, body=None, token=None):
    req = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"content-type": "application/json", **({"authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def toast(page, *subs, timeout=8000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if any(all(x in t for x in subs) for t in await page.evaluate("window.__toasts || []")): return
        await page.wait_for_timeout(150)
    raise AssertionError(f"pas de toast {subs}: {await page.evaluate('window.__toasts || []')}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k", "NODE_ENV": "test"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    threading.Thread(target=lambda: [logs.append(l) for l in srv.stdout], daemon=True).start()
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                           "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            async def phone(who):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia",
                                           permissions=["geolocation", "microphone"], geolocation={"latitude": 35.176, "longitude": 33.36})
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p

            step("Mot de passe oublié : e-mail, lien, nouveau mot de passe, connecté")
            st, b = api("POST", "/api/auth/register", {"email": "nina@test.fr", "password": "motdepasse1", "name": "Nina"})
            assert st == 201, b
            cn, nina = await phone("nina")
            await nina.goto(URL)
            await nina.get_by_role("tab", name="Se connecter").click()
            await nina.get_by_role("button", name="Mot de passe oublié ?").click()
            await nina.get_by_label("Email").fill("nina@test.fr")
            await nina.get_by_role("button", name="Envoyer le lien").click()
            await expect(nina.get_by_text("Si un compte existe")).to_be_visible()
            link = None
            for _ in range(40):
                link = next((re.search(r"(http\S+/reset\?t=\S+)", l).group(1) for l in logs if "/reset?t=" in l), None)
                if link: break
                await nina.wait_for_timeout(100)
            assert link, logs[-5:]
            await nina.goto(link.replace(re.match(r"https?://[^/]+", link).group(0), URL))
            await expect(nina.get_by_role("heading", name="Nouveau mot de passe")).to_be_visible()
            await nina.get_by_label("Nouveau mot de passe").fill("nouveaumdp1")
            await nina.get_by_label("Encore une fois").fill("nouveaumdp2")
            await nina.get_by_role("button", name="Enregistrer et me connecter").click()
            await expect(nina.get_by_role("alert")).to_contain_text("pas identiques")
            await nina.get_by_label("Encore une fois").fill("nouveaumdp1")
            await nina.get_by_role("button", name="Enregistrer et me connecter").click()
            await expect(nina.get_by_role("button", name=re.compile("Continuer sans couple"))).to_be_visible(timeout=10000)
            assert api("POST", "/api/auth/login", {"email": "nina@test.fr", "password": "nouveaumdp1"})[0] == 200
            assert "/reset" not in nina.url

            cm, moi = await phone("moi"); cl, lea = await phone("léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()

            step("Chat : une photo, une réaction, un vocal")
            async def open_couple(p, name):
                await p.get_by_role("button", name=re.compile("^Messages")).click()
                await p.get_by_role("dialog", name="Discussions").get_by_test_id("conv").filter(has_text=name).click()
                return p.get_by_role("dialog", name=f"Messages avec {name}")
            dm = await open_couple(moi, "Léa (test)")
            dl = await open_couple(lea, "Moi")
            await dm.locator("input[type=file]").set_input_files(str(HERE / "osm-tile.png"))
            await expect(dm.locator(".b-photo img")).to_be_visible(timeout=10000)
            await expect(dl.locator(".b-photo img")).to_be_visible(timeout=10000)
            ph = dl.get_by_test_id("msg-them").last
            box = await ph.bounding_box()
            await lea.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            await lea.mouse.down(); await lea.wait_for_timeout(650); await lea.mouse.up()  # a long press on the photo
            await expect(lea.locator(".lightbox")).to_have_count(0)
            await dl.get_by_role("toolbar", name="Réagir").get_by_role("button", name="Réagir ❤️").click()
            await expect(dm.locator(".reacts button", has_text="❤️")).to_be_visible(timeout=8000)
            await dm.get_by_role("button", name="Enregistrer un vocal").click()
            await expect(dm.get_by_role("status").filter(has_text="Enregistrement")).to_be_visible()
            await moi.wait_for_timeout(1600)
            await dm.locator(".rec-bar").get_by_role("button", name="Envoyer").click()
            await expect(dl.locator(".b-voice")).to_be_visible(timeout=10000)
            await expect(dl.locator(".b-voice button")).to_be_enabled(timeout=8000)
            await dl.locator(".b-voice").get_by_role("button", name="Écouter le vocal").click()
            await moi.screenshot(path=str(SHOTS / "ex1-chat-media.png"))

            step("Signaler un message depuis le chat (le partenaire n'est jamais bloqué)")
            await dl.get_by_test_id("msg-them").last.locator(".b-time").click()
            await dl.get_by_role("toolbar", name="Réagir").get_by_role("button", name="Signaler").click()
            rp = lea.get_by_role("dialog", name="Signaler Moi")
            await rp.get_by_role("radio", name="Autre").click()
            await rp.get_by_role("button", name="Signaler").click()
            await toast(lea, "Signalement envoyé")
            assert any("signalement" in l for l in logs), logs[-3:]
            await dm.get_by_role("button", name="Retour aux discussions").click(); await moi.get_by_role("button", name="Fermer les discussions").click()
            await dl.get_by_role("button", name="Retour aux discussions").click(); await lea.get_by_role("button", name="Fermer les discussions").click()

            step("Album souvenirs du couple : Moi ajoute une photo, Léa la voit")
            await moi.locator(".tabs .duo-tab").click()
            album = moi.locator(".fold", has_text="Souvenirs")
            await album.locator("input[type=file]").set_input_files(str(HERE / "osm-tile.png"))
            await album.get_by_label("Légende").fill("Notre coin préféré")
            await album.get_by_role("button", name="Ajouter aux souvenirs").click()
            await toast(moi, "Souvenir ajouté")
            await expect(album.locator(".al-tile")).to_have_count(1)
            await lea.locator(".tabs .duo-tab").click()
            la = lea.locator(".fold", has_text="Souvenirs")
            await expect(la.locator(".al-tile")).to_have_count(1, timeout=10000)
            await la.locator(".al-tile").click()
            await expect(lea.locator(".al-cap")).to_contain_text("Notre coin préféré")
            await lea.keyboard.press("Escape")

            step("Bloquer puis débloquer une amie (Nina)")
            mtok = await moi.evaluate("localStorage.dm_token")
            code = api("GET", "/api/invite", None, mtok)[1]["code"]
            ntok = await nina.evaluate("localStorage.dm_token")
            assert api("POST", "/api/friends", {"code": code}, ntok)[0] == 201
            await toast(moi, "Nina", "a rejoint")
            await moi.get_by_test_id("people-btn").click()
            menu = moi.locator("#people-menu")
            await menu.get_by_role("button", name="Plus d'options pour Nina").click()
            await menu.get_by_role("button", name="🚫 Bloquer").click()
            await menu.get_by_role("button", name="Bloquer", exact=True).click()
            await toast(moi, "Nina est bloqué")
            await expect(menu.get_by_test_id("person-friend")).to_have_count(0)
            await menu.get_by_role("button", name="Fermer le menu").click()
            assert api("POST", "/api/friends", {"code": code}, ntok)[0] == 403
            await moi.locator(".gear:not(.chatbtn)").click()
            sheet = moi.locator(".sheet.on")
            await expect(sheet.locator(".blocked")).to_contain_text("Nina")
            await sheet.locator(".blocked").get_by_role("button", name="Débloquer").click()
            await toast(moi, "Nina débloqué")
            await moi.keyboard.press("Escape")

            step("Nina supprime son compte")
            await nina.reload()
            await nina.get_by_role("button", name=re.compile("Continuer sans couple")).click()
            await nina.get_by_role("button", name="Réglages").click()
            await nina.get_by_role("button", name="Supprimer mon compte").click()
            await nina.get_by_label("Ton mot de passe pour confirmer").fill("mauvais")
            await nina.get_by_role("button", name="Supprimer définitivement").click()
            await expect(nina.get_by_role("alert")).to_contain_text("incorrect")
            await nina.get_by_label("Ton mot de passe pour confirmer").fill("nouveaumdp1")
            await nina.get_by_role("button", name="Supprimer définitivement").click()
            await expect(nina.get_by_role("tab", name="Se connecter")).to_be_visible(timeout=10000)
            assert api("POST", "/api/auth/login", {"email": "nina@test.fr", "password": "nouveaumdp1"})[0] == 401

            assert not errors, errors
            ok = True
            print("extras OK")
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
