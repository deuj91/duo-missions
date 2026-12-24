"""Friends and circles on three phones: the people menu at the bottom (opens, closes by the cross, by a tap outside,
by the same button), the invitation link (new account → friends), frames by relation, several discussions,
mood per person and the MATCH animation (friends vs couple), activities for a person or a circle.
Run after `npm run build`:  python3 test/circle.py   (SHOTS=dir for screenshots)"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
AXE = ROOT / "node_modules" / "axe-core" / "axe.min.js"
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3994, "http://localhost:3994"
errors = []

def step(t): print("•", t)

async def audit(page, where):
    await page.wait_for_timeout(450)
    await page.add_script_tag(path=str(AXE))
    bad = await page.evaluate("""async () => {
        const r = await axe.run(document, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: true } } });
        return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    }""")
    assert not bad, f"accessibilité ({where}) : {bad}"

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
            async def phone(who, geo):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia", bypass_csp=True,
                                           permissions=["geolocation"], geolocation=geo)
                await mock_ofm(ctx, match=True)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""localStorage.setItem('loove_test_nogift', '1'); window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            cm, moi = await phone("moi", {"latitude": 35.176, "longitude": 33.36})
            cl, lea = await phone("léa", {"latitude": 35.169, "longitude": 33.372})
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()

            step("Le bouton « Mes proches » en bas : ouvre le menu ; × , un tap dehors et le même bouton le ferment")
            btn = moi.get_by_test_id("people-btn")
            menu = moi.locator("#people-menu")
            await expect(btn).to_be_visible()
            await btn.click()
            await expect(menu).to_have_class(re.compile(r"\bon\b"))
            await expect(menu.get_by_test_id("person-couple")).to_contain_text("Léa (test)")
            await expect(menu.locator("[data-testid=person-couple] .aframe.couple")).to_be_visible()
            await moi.screenshot(path=str(SHOTS / "ci1-menu.png"))
            await audit(moi, "menu des proches")
            await menu.get_by_role("button", name="Fermer le menu").click()
            await expect(menu).not_to_have_class(re.compile(r"\bon\b"))
            await btn.click(); await expect(menu).to_have_class(re.compile(r"\bon\b"))
            await moi.mouse.click(195, 90)  # outside, at the top
            await expect(menu).not_to_have_class(re.compile(r"\bon\b"))
            await btn.click(); await expect(menu).to_have_class(re.compile(r"\bon\b"))
            await btn.click(); await expect(menu).not_to_have_class(re.compile(r"\bon\b"))

            step("Lien d'invitation : Oujdi l'ouvre, crée son compte sans couple, accepte → amis des deux côtés")
            await btn.click()
            await menu.get_by_role("button", name=re.compile("Inviter des proches")).click()
            link = await menu.get_by_test_id("invite-link").inner_text()
            for _ in range(30):
                if "/i/" in link: break
                await moi.wait_for_timeout(100); link = await menu.get_by_test_id("invite-link").inner_text()
            assert re.search(r"/i/[A-Z0-9]{8}$", link), link
            await menu.get_by_role("button", name="Fermer le menu").click()
            co, ouj = await phone("oujdi", {"latitude": 35.18, "longitude": 33.37})
            await ouj.goto(link.replace("http://localhost:3994", URL))
            await expect(ouj.locator(".invited")).to_contain_text("Moi t'invite")
            await ouj.evaluate("localStorage.removeItem('loove_test_nowelcome')")
            await ouj.get_by_label("Prénom").fill("Oujdi")
            await ouj.select_option("#birth", "28"); await ouj.get_by_label("Mois de naissance").select_option("12"); await ouj.select_option("#birth-year", "1994")
            await expect(ouj.locator(".bp-sign")).to_contain_text("Capricorne")
            await ouj.get_by_label("Email").fill("oujdi@test.fr")
            await ouj.get_by_label("Mot de passe").fill("motdepasse1")
            await ouj.get_by_role("button", name=re.compile("Créer mon compte|Créer le compte|C'est parti")).click()
            step("Premier lancement : 3 cartes de bienvenue, puis l'invitation")
            wl = ouj.get_by_role("dialog", name="Des missions sur votre vraie ville")
            await expect(wl).to_be_visible()
            await audit(ouj, "bienvenue")
            await wl.get_by_role("button", name="Suivant").click()
            await expect(ouj.locator(".welcome h1")).to_have_text("Toujours là l'un pour l'autre")
            await ouj.locator(".welcome").get_by_role("button", name="Suivant").click()
            await ouj.locator(".welcome").get_by_role("button", name="Activer ma position").click()
            await expect(ouj.locator(".welcome").get_by_role("button", name="Position activée ✓")).to_be_visible()
            await ouj.locator(".welcome").get_by_role("button", name=re.compile("C'est parti")).click()
            await expect(ouj.locator(".welcome")).to_have_count(0)
            await expect(ouj.get_by_role("alertdialog")).to_contain_text("Moi t'invite")
            await ouj.get_by_role("button", name="Ajouter Moi").click()
            await toast(ouj, "amis")
            await expect(ouj.locator(".duo-title .dt-name")).to_have_text("Oujdi & Moi")  # no couple: his friend is his duo
            await audit(ouj, "accueil sans couple")
            await toast(moi, "Oujdi", "a rejoint")
            await btn.click()
            await expect(menu.get_by_test_id("person-friend")).to_contain_text("Oujdi")
            await expect(menu.locator("[data-testid=person-friend] .aframe.friend")).to_be_visible()
            await menu.get_by_role("button", name="Fermer le menu").click()

            step("Discussions : Oujdi écrit à Moi ; Moi voit la liste (couple + Oujdi) et lit")
            await ouj.get_by_role("button", name=re.compile("^Messages")).click()
            dl = ouj.get_by_role("dialog", name="Messages avec Moi")  # his duo is Moi: straight to the conversation
            await dl.get_by_role("textbox").fill("Salut ! Dispo ce soir ?")
            await dl.get_by_role("button", name="Envoyer", exact=True).click()
            await toast(moi, "Oujdi", "Dispo ce soir")
            await expect(moi.get_by_test_id("chat-unread")).to_have_text("1")
            await moi.get_by_role("button", name=re.compile("^Messages")).click()
            mh = moi.get_by_role("dialog", name="Discussions")
            convs = mh.get_by_test_id("conv")
            await expect(convs).to_have_count(2)
            await expect(convs.first).to_contain_text("Léa (test)")
            await expect(convs.nth(1)).to_contain_text("Dispo ce soir")
            await expect(convs.nth(1).locator(".badge")).to_have_text("1")
            await moi.wait_for_timeout(400); await moi.screenshot(path=str(SHOTS / "ci2-discussions.png"))
            await audit(moi, "liste des discussions")
            await convs.nth(1).click()
            md = moi.get_by_role("dialog", name="Messages avec Oujdi")
            await expect(md.get_by_test_id("msg-them")).to_contain_text("Dispo ce soir")
            await md.get_by_role("textbox").fill("Grave 😄")
            await md.get_by_role("button", name="Envoyer", exact=True).click()
            await expect(dl.get_by_test_id("msg-them")).to_contain_text("Grave", timeout=8000)
            await md.get_by_role("button", name="Retour aux discussions").click()
            await expect(mh.get_by_test_id("conv").nth(1).locator(".badge")).to_have_count(0)
            await mh.get_by_role("button", name="Fermer les discussions").click()
            await dl.get_by_role("button", name="Retour aux discussions").click()
            await ouj.get_by_role("button", name="Fermer les discussions").click()

            step("Humeur pour une personne : Moi « pas le moral » avec Oujdi, Oujdi « je suis mal » → MATCH entre amis")
            await btn.click()
            await menu.get_by_role("button", name="Mon humeur pour Oujdi").click()
            await menu.get_by_role("radio", name=re.compile("Pas le moral")).click()
            await menu.get_by_role("button", name="Partager").click()
            await toast(moi, "Humeur partagée", "Oujdi")
            await moi.keyboard.press("Escape")
            await ouj.get_by_role("button", name="Mes proches").first.click()
            om = ouj.locator("#people-menu")
            await om.get_by_role("button", name="Mon humeur pour Moi").click()
            await om.get_by_role("radio", name=re.compile("Autre")).click()
            await om.get_by_label("Mon humeur, en mots").fill("je suis mal")
            await om.get_by_role("button", name="Partager").click()
            mo = ouj.get_by_test_id("match")
            await expect(mo).to_be_visible(timeout=8000)
            await expect(mo).to_have_class(re.compile(r"\bfriend\b"))
            await expect(mo).to_contain_text("Même vibe")
            await expect(moi.get_by_test_id("match")).to_contain_text("Même vibe", timeout=8000)
            await ouj.wait_for_timeout(900)
            await ouj.screenshot(path=str(SHOTS / "ci3-match-amis.png"))
            await audit(ouj, "match entre amis")
            await mo.locator(".mf-ideas li").first.get_by_role("button", name="Proposer").click()
            await toast(ouj, "Activité proposée")
            await expect(mo).to_have_count(0)
            await moi.get_by_test_id("match").get_by_role("button", name="Plus tard").click()

            step("L'activité arrive chez Moi : il répond « J'en suis »")
            await toast(moi, "Oujdi te propose")
            await btn.click()
            act = menu.get_by_test_id("activity").first
            await expect(act).to_contain_text("Proposée par Oujdi")
            await act.get_by_role("button", name="J'en suis").click()
            await expect(act.get_by_role("button", name="J'en suis")).to_have_attribute("aria-pressed", "true")
            await toast(ouj, "Moi est partant")

            step("Un cercle avec Léa et Oujdi : sa discussion, et une activité pour tout le cercle")
            await menu.get_by_role("button", name="+ Nouveau cercle").click()
            await menu.get_by_label("Nom du cercle").fill("Team Nicosie")
            for n in ["Léa (test)", "Oujdi"]: await menu.locator(".pick label", has_text=n).click()
            await menu.get_by_role("button", name="Créer le cercle").click()
            cd = moi.get_by_role("dialog", name="Discussion Team Nicosie")
            await expect(cd).to_be_visible()
            await cd.get_by_role("textbox").fill("Plage dimanche ?")
            await cd.get_by_role("button", name="Envoyer", exact=True).click()
            await toast(lea, "Team Nicosie", "Plage dimanche")
            await toast(ouj, "Team Nicosie", "Plage dimanche")
            await cd.get_by_role("button", name="Retour aux discussions").click()
            await moi.get_by_role("button", name="Fermer les discussions").click()
            await btn.click()
            await menu.get_by_role("button", name="Proposer une activité au cercle Team Nicosie").click()
            await menu.locator(".opicks .chip", has_text="Plage").click()
            await menu.get_by_role("button", name="Proposer").click()
            await toast(lea, "Team Nicosie", "Moi te propose")
            await toast(ouj, "Team Nicosie", "Moi te propose")
            await moi.keyboard.press("Escape")

            step("Couple : même humeur → MATCH en version couple (cœurs)")
            await btn.click()
            await menu.get_by_role("button", name="Mon humeur pour Léa (test)").click()
            await menu.get_by_role("radio", name=re.compile("En forme")).click()
            await menu.get_by_role("button", name="Partager").click()
            await moi.keyboard.press("Escape")
            await lea.get_by_test_id("people-btn").click()
            lm = lea.locator("#people-menu")
            await lm.get_by_role("button", name="Changer").click()
            await lm.get_by_role("radio", name=re.compile("En forme")).click()
            await lm.get_by_role("button", name="Partager").click()
            mc = lea.get_by_test_id("match")
            await expect(mc).to_have_class(re.compile(r"\bcouple\b"), timeout=8000)
            await expect(mc).to_contain_text("C'est un match")
            await expect(moi.get_by_test_id("match")).to_have_class(re.compile(r"\bcouple\b"), timeout=8000)
            await lea.wait_for_timeout(1000)
            await lea.screenshot(path=str(SHOTS / "ci4-match-couple.png"))
            await audit(lea, "match du couple")
            await mc.get_by_role("button", name="Plus tard").click()
            await expect(mc).to_have_count(0)
            await lea.reload()
            await expect(lea.locator(".tabs")).to_be_visible()
            await lea.wait_for_timeout(800)
            await expect(lea.get_by_test_id("match")).to_have_count(0)

            assert not errors, errors
            ok = True
            print("circle OK")
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
