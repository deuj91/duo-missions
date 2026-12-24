"""Nicknames (and the renamed person is told), circle settings (rename, ban, lift the ban), people you may know and
friend requests, invitations on each network. Run after `npm run build`:  python3 test/groups.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3999, "http://localhost:3999"
errors = []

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
            api("PATCH", "/api/me", {"gender": "f"}, ltok)
            # Oujdi: Moi's friend (by his link)
            otok = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "oujdi@test.fr", "password": "motdepasse1", "name": "Oujdi"})[1]["token"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, mtok)[1]["code"]}, otok)[0] == 201
            co, ouj = await phone("oujdi")
            await ouj.goto(URL); await ouj.evaluate(f"localStorage.setItem('dm_token', {json.dumps(otok)})"); await ouj.evaluate("localStorage.setItem('loove_solo', '1')"); await ouj.reload()
            await expect(ouj.locator(".tabs")).to_be_visible()  # no couple: the full app

            step("Renommer Léa en « Lyna » : partout chez Moi, et Léa reçoit le détail")
            btn = moi.get_by_test_id("people-btn"); menu = moi.locator("#people-menu")
            await btn.click()
            await menu.get_by_role("button", name="Plus d'options pour Léa (test)").click()
            await menu.get_by_role("button", name=re.compile("Renommer")).click()
            await menu.get_by_label("Surnom").fill("Lyna")
            await menu.get_by_role("button", name="Enregistrer").click()
            await toast(lea, "Moi vous a renommée en Lyna")
            await expect(menu.get_by_test_id("person-couple")).to_contain_text("Lyna (Léa (test))")
            await moi.screenshot(path=str(SHOTS / "gr1-surnom.png"))
            await menu.get_by_role("button", name="Fermer le menu").click()
            await expect(moi.locator(".duo-title")).to_contain_text("Lyna")
            await moi.get_by_role("button", name=re.compile("^Messages")).click()
            await expect(moi.get_by_role("dialog", name="Discussions").get_by_test_id("conv").first).to_contain_text("Lyna")
            await moi.get_by_role("button", name="Fermer les discussions").click()
            await expect(lea.locator(".duo-title")).not_to_contain_text("Lyna")  # only on Moi's phone

            step("Un cercle : renommé par un membre (tout le monde est prévenu), l'admin bannit puis lève le ban")
            st, b = api("POST", "/api/circles", {"name": "Potes", "emoji": "🍻", "members": [api("GET", "/api/state", None, ltok)[1]["me"]["id"], api("GET", "/api/state", None, otok)[1]["me"]["id"]]}, mtok)
            assert st == 201, b
            await toast(lea, "Nouveau cercle", "Potes")
            await lea.get_by_test_id("people-btn").click()
            lm = lea.locator("#people-menu")
            await lm.get_by_role("button", name="Réglages du cercle Potes").click()
            await expect(lm.get_by_role("button", name=re.compile("^Bannir"))).to_have_count(0)  # not the admin
            await lm.get_by_label("Nom du cercle").fill("Potes du jeudi")
            await lm.get_by_role("button", name="OK").click()
            await toast(lea, "Cercle mis à jour")
            await lm.get_by_role("button", name="Fermer le menu").click()
            await btn.click()
            await expect(menu.get_by_test_id("circle")).to_contain_text("Potes du jeudi")
            await menu.get_by_role("button", name="Réglages du cercle Potes du jeudi").click()
            await expect(menu.locator(".admin-tag")).to_have_text("tu es admin")
            await menu.get_by_role("button", name="Bannir Oujdi").click()
            await menu.get_by_role("button", name="Bannir", exact=True).click()
            await toast(moi, "Oujdi est banni")
            await toast(ouj, "plus dans le cercle", "Potes du jeudi")
            await expect(menu.locator(".members").last).to_contain_text("Oujdi")
            await moi.screenshot(path=str(SHOTS / "gr2-cercle.png"))
            st, s2 = api("GET", "/api/state", None, otok)
            assert not s2["circle"]["circles"], s2["circle"]["circles"]
            await menu.get_by_role("button", name="Lever le ban").click()
            await toast(moi, "Oujdi peut revenir")
            await menu.locator(".pick label", has_text="Oujdi").click()
            await menu.get_by_role("button", name="Ajouter au cercle").click()
            await toast(moi, "Ajouté")
            await menu.get_by_role("button", name="Fermer le menu").click()

            step("Suggestions et demande d'ami : Oujdi ajoute Léa (même cercle), Léa accepte")
            await ouj.get_by_role("button", name="Mes proches").first.click()
            om = ouj.locator("#people-menu")
            sug = om.get_by_test_id("suggestion").filter(has_text="Léa")
            await expect(sug).to_contain_text("Dans un de tes cercles")
            await sug.get_by_role("button", name="Ajouter").click()
            await expect(sug.get_by_role("button", name="Demandé ✓")).to_be_disabled()
            await toast(lea, "Oujdi veut t'ajouter")
            await lea.get_by_test_id("people-btn").click()
            await lm.get_by_test_id("request").get_by_role("button", name="Accepter").click()
            await toast(lea, "Oujdi et toi êtes amis")
            await toast(ouj, "Léa (test) a rejoint ton cercle")
            await expect(lm.get_by_test_id("person-friend")).to_contain_text("Oujdi")
            await lm.get_by_role("button", name="Fermer le menu").click()

            step("Inviter : boutons par réseau, et lien copié pour Instagram")
            await om.get_by_role("button", name="Fermer le menu").click()
            await ouj.get_by_role("button", name="Mes proches").first.click()
            await om.get_by_role("button", name=re.compile("Inviter des proches")).click()
            await expect(om.get_by_test_id("invite-link")).to_contain_text("/i/")
            nets = om.locator(".nets a")
            await expect(nets).to_have_count(8)
            href = await om.get_by_role("link", name="Inviter par WhatsApp").get_attribute("href")
            assert href.startswith("https://wa.me/?text=") and "%2Fi%2F" in href, href
            await expect(om.get_by_text("Retrouver tes contacts du téléphone")).to_be_visible()
            await ouj.screenshot(path=str(SHOTS / "gr3-partage.png"))

            assert not errors, errors
            ok = True
            print("groups OK")
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
