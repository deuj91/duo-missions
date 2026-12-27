"""Mon duo du moment : le titre en haut à gauche choisit le duo (mon couple ou un ami), qui est pris d'avance
pour les messages, « Je rentre » et le bouton + (activité). Run after `npm run build`:  python3 test/duo_pick.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3976, "http://localhost:3976"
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
            await moi.goto(f"{URL}/demo?key=k"); await expect(moi.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token")
            s, r = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "oujdi@test.fr", "name": "Oujdi", "password": "motdepasse1"}); otok = r["token"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, mtok)[1]["code"]}, otok)[0] in (200, 201)
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            title = moi.locator(".duo-title")

            step("Par défaut : mon couple ; un tap sur le titre ouvre le choix du duo")
            await expect(title.locator(".dt-name")).to_have_text("Moi & Léa (test)")
            await title.click()
            sheet = moi.locator(".sheet.on")
            await expect(sheet.get_by_role("radio")).to_have_count(2)
            await expect(sheet.get_by_role("radio", name=re.compile("Léa"))).to_have_attribute("aria-checked", "true")
            await moi.screenshot(path="/tmp/duo_pick.png")

            step("Je choisis Oujdi : le titre change, le + prépare une mission pour Oujdi")
            await sheet.get_by_role("radio", name=re.compile("Oujdi")).click()
            await expect(title.locator(".dt-name")).to_have_text("Moi & Oujdi")
            await expect(moi.locator(".toast", has_text="Duo : Moi & Oujdi")).to_be_visible()
            await moi.locator(".fab.add").click()
            await expect(moi.locator(".sheet.on")).to_contain_text("Pour Oujdi")
            await expect(moi.locator(".sheet.on").get_by_role("radio", name="Oujdi")).to_have_attribute("aria-checked", "true")
            await moi.keyboard.press("Escape")
            menu = moi.locator("#people-menu")

            step("« Nous » montre le duo avec Oujdi (actions, retour au couple)")
            await moi.get_by_test_id("people-btn").click(); await moi.get_by_test_id("open-nous").click()
            fd = moi.locator(".friend-duo")
            await expect(fd).to_be_visible()
            await expect(fd.locator(".pname").nth(1)).to_have_text("Oujdi")
            await expect(fd.get_by_role("button", name=re.compile("Revenir à mon couple"))).to_be_visible()
            await moi.screenshot(path="/tmp/duo_friend.png")
            await fd.get_by_role("button", name=re.compile("Proposer")).click()
            await expect(menu.locator("h2")).to_have_text("Proposer une activité")
            await menu.get_by_role("button", name="Fermer le menu").click()
            await moi.locator(".tabs [role=tab]", has_text="Carte").click()
            step("« Je rentre » : Oujdi est coché d'avance ; Messages ouvre la discussion avec Oujdi")
            await moi.get_by_test_id("people-btn").click()
            await menu.get_by_role("button", name=re.compile("Je rentre")).click()
            await expect(menu.locator("label", has_text="Oujdi").locator("input")).to_be_checked()
            await expect(menu.locator("label", has_text="Léa").locator("input")).not_to_be_checked()
            await menu.get_by_role("button", name="Fermer le menu").click()
            await moi.locator(".chatbtn").click()
            await expect(moi.locator(".chat")).to_contain_text("Oujdi")
            await moi.keyboard.press("Escape")

            step("Retenu après rechargement ; retour à mon couple : le + redevient « Nouvelle mission »")
            await moi.reload(); await expect(moi.locator(".tabs")).to_be_visible()
            await expect(title.locator(".dt-name")).to_have_text("Moi & Oujdi")
            await title.click()
            await moi.locator(".sheet.on").get_by_role("radio", name=re.compile("Léa")).click()
            await expect(title.locator(".dt-name")).to_have_text("Moi & Léa (test)")
            await expect(moi.get_by_role("button", name="Nouvelle mission")).to_be_visible()

            assert not errors, errors
            ok = True
            print("duo_pick OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
