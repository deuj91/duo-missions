"""Balisou sans couple : deux amis s'envoient une mission (carte, missions, « Nous »), un nouveau venu seul
voit l'app complète et un + qui invite. Run after `npm run build`:  python3 test/friends.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3973, "http://localhost:3973"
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
                                           permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36}, accept_downloads=True)
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            s, r = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "sam@amis.fr", "name": "Sam", "password": "motdepasse1"}); stok = r["token"]
            s, r = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "tom@amis.fr", "name": "Tom", "password": "motdepasse1"}); ttok = r["token"]
            s, r = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "solo@amis.fr", "name": "Solo", "password": "motdepasse1"}); otok = r["token"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, stok)[1]["code"]}, ttok)[0] in (200, 201)
            async def open_as(tok, name):
                c, p = await phone(name)
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{tok}')"); await p.goto(URL)
                await expect(p.locator(".tabs")).to_be_visible(timeout=15000)
                return p
            sam = await open_as(stok, "sam"); tom = await open_as(ttok, "tom")

            step("Sans couple : l'app complète ; le duo est l'ami ; « Nous » montre le duo d'amis")
            await expect(sam.locator(".duo-title .dt-name")).to_have_text("Sam & Tom")
            await sam.get_by_test_id("people-btn").click(); await sam.get_by_test_id("open-nous").click()
            await expect(sam.locator(".friend-duo")).to_be_visible()
            await expect(sam.get_by_role("button", name=re.compile("Former mon couple"))).to_be_visible()
            await sam.locator(".tabs [role=tab]", has_text="Carte").click()

            step("Sam envoie une mission à Tom depuis la carte")
            await sam.get_by_role("button", name="Nouvelle mission").click()
            sheet = sam.locator(".sheet.on")
            await expect(sheet).to_contain_text("Pour Tom")
            await sam.fill("#mt", "Rapporter des croissants")
            await sam.get_by_role("button", name="Ma position").click()
            await sam.get_by_role("button", name=re.compile("Envoyer la mission à Tom")).click()
            await expect(sam.locator(".toast", has_text="Mission envoyée à Tom")).to_be_visible()
            await sam.wait_for_timeout(400)
            assert await sam.locator(".toast.bad, .toast.err, .toast[data-kind=bad]").count() == 0 and "is not defined" not in await sam.locator("body").inner_text()
            await sam.screenshot(path="/tmp/friends_sam.png")

            step("Tom la voit, la fait ; Sam valide ; Tom gagne le point")
            await tom.locator(".tabs [role=tab]", has_text="Missions").click()
            row = tom.locator(".brief", has_text="Rapporter des croissants")
            await expect(row).to_contain_text("À faire pour Sam", timeout=10000)
            await row.click()
            await tom.locator(".mcard").get_by_role("button", name="C'est fait !").click()
            await tom.locator(".mcard").get_by_role("button", name="Envoyer sans photo").click()
            await sam.locator(".tabs [role=tab]", has_text="Missions").click()
            await sam.locator(".bsec", has_text="À valider par toi").locator(".brief", has_text="Rapporter des croissants").click()
            await sam.locator(".mcard").get_by_role("button", name=re.compile("Valider")).click()
            await expect(sam.locator(".pass.on")).to_contain_text("Tom gagne")
            await tom.locator(".tabs [role=tab]", has_text="Missions").click()
            await tom.get_by_role("tab", name=re.compile("Passées")).click()
            await expect(tom.locator(".brief", has_text="Rapporter des croissants")).to_contain_text("Réussie", timeout=10000)
            await tom.locator(".brief", has_text="Rapporter des croissants").click()
            async with tom.expect_download() as dl:
                await tom.get_by_test_id("share-mission").click()
            d = await dl.value
            await d.save_as("/tmp/share_story.png")
            from PIL import Image
            im = Image.open("/tmp/share_story.png"); assert im.size == (1080, 1920), im.size
            await expect(tom.locator(".toast", has_text="Image enregistrée")).to_be_visible()
            await tom.locator(".mcard").get_by_role("button", name="Fermer la mission").click()

            step("« Votre semaine » : la carte dans Nous, puis le récap en story ; une notification l'ouvre directement")
            await sam.get_by_test_id("people-btn").click(); await sam.get_by_test_id("open-nous").click()
            wk = sam.get_by_test_id("week-recap")
            await expect(wk).to_contain_text("1 mission réussie")
            await expect(sam.locator(".pass.on")).to_have_count(0, timeout=10000)
            await wk.click()
            st = sam.get_by_test_id("recap-story")
            await expect(st.locator(".st-big")).to_have_text("1")
            await expect(st).to_contain_text("mission réussie ensemble")
            await sam.screenshot(path="/tmp/recap1.png")
            await sam.keyboard.press("ArrowRight")
            await expect(st).to_contain_text("Tom mène la semaine")
            await sam.wait_for_timeout(900); await sam.screenshot(path="/tmp/recap2.png")
            await sam.keyboard.press("ArrowRight")
            await expect(st).to_contain_text("Rapporter des croissants")
            await sam.wait_for_timeout(900); await sam.screenshot(path="/tmp/recap3.png")
            await sam.keyboard.press("ArrowRight")
            await expect(st).to_contain_text("On remet ça")
            await st.get_by_role("button", name="Envoyer une mission à Tom").click()
            await expect(sam.locator(".sheet.on")).to_contain_text("Pour Tom")
            await sam.keyboard.press("Escape")
            await sam.goto(URL + "/?recap=1")
            await expect(sam.get_by_test_id("recap-story")).to_be_visible(timeout=15000)
            await sam.get_by_role("button", name="Fermer le récap").click()
            await expect(sam.get_by_test_id("recap-story")).to_have_count(0)

            step("« Pense à toi » 💓 : Sam l'envoie depuis Nous, Tom le reçoit et le renvoie")
            await sam.get_by_test_id("people-btn").click(); await sam.get_by_test_id("open-nous").click()
            await sam.get_by_test_id("think").click()
            await expect(sam.get_by_test_id("think")).to_contain_text("Envoyé 💓")
            got = tom.get_by_test_id("think-in")
            await expect(got).to_contain_text("Sam pense à toi", timeout=10000)
            await tom.screenshot(path="/tmp/think.png")
            await got.get_by_role("button", name="Renvoyer 💓").click()
            await expect(sam.get_by_test_id("think-in")).to_contain_text("Tom pense à toi", timeout=10000)
            await sam.get_by_test_id("think-in").click()
            await expect(sam.get_by_test_id("think-in")).to_have_count(0)

            step("Mission mystère : Tom ne voit que « Mission mystère », l'ouvre ; Sam est prévenu, puis relance")
            await sam.locator(".tabs [role=tab]", has_text="Carte").click()
            await sam.get_by_role("button", name="Nouvelle mission").click()
            await sam.fill("#mt", "Acheter des fleurs")
            await sam.locator(".sheet.on .check.mystery input").check()
            await sam.get_by_role("button", name="Ma position").click()
            await sam.get_by_role("button", name=re.compile("Envoyer la mission à Tom")).click()
            await expect(sam.locator(".toast", has_text="Mission envoyée à Tom")).to_be_visible()
            await tom.locator(".tabs [role=tab]", has_text="Missions").click()
            await tom.get_by_role("tab", name=re.compile("En cours|À faire")).first.click()
            row = tom.locator(".brief", has_text="Mission mystère")
            await expect(row).to_be_visible(timeout=10000)
            await expect(tom.locator(".brief", has_text="Acheter des fleurs")).to_have_count(0)
            await row.click()
            card = tom.locator(".mystery-card")
            await expect(card).to_contain_text("Sam t'a préparé une surprise")
            await tom.screenshot(path="/tmp/mystery.png")
            await card.get_by_role("button", name="Découvrir la mission").click()
            await expect(tom.locator(".mcard h3")).to_have_text("Acheter des fleurs")
            await expect(sam.locator(".toast", has_text="a découvert ta mission mystère")).to_be_visible(timeout=10000)
            await sam.locator(".tabs [role=tab]", has_text="Missions").click()
            await sam.locator(".brief", has_text="Acheter des fleurs").click()
            await expect(sam.get_by_test_id("mystery-state")).to_contain_text("Découverte à")
            await sam.locator(".mcard").get_by_role("button", name="Relancer Tom 👀").click()
            await expect(sam.locator(".toast", has_text="Relance envoyée")).to_be_visible()
            await expect(sam.locator(".mcard").get_by_role("button", name=re.compile("Relancé·e à"))).to_be_disabled()
            await expect(tom.locator(".toast", has_text="Sam te relance 👀")).to_be_visible(timeout=10000)
            await sam.locator(".mcard").get_by_role("button", name="Fermer la mission").click()

            step("Un nouveau venu seul : carte, missions, « Nous » qui invite ; le + invite")
            solo = await open_as(otok, "solo")
            await expect(solo.locator(".duo-title .dt-name")).to_have_text("Solo")
            await solo.get_by_test_id("people-btn").click(); await solo.get_by_test_id("open-nous").click()
            await expect(solo.locator(".noduo")).to_contain_text("Balisou se joue à deux")
            await solo.screenshot(path="/tmp/friends_solo.png")
            await solo.locator(".tabs [role=tab]", has_text="Carte").click()
            await solo.get_by_role("button", name="Inviter un proche").click()
            await expect(solo.locator("#people-menu h2")).to_have_text("Inviter des proches")
            await solo.locator("#people-menu").get_by_role("button", name="Fermer le menu").click()
            # forming a couple opens, and can be left
            await solo.get_by_test_id("people-btn").click(); await solo.get_by_test_id("open-nous").click()
            await solo.get_by_role("button", name="Former mon couple").click()
            await expect(solo.locator(".tabs")).to_have_count(0)

            assert not errors, errors
            ok = True
            print("friends OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
