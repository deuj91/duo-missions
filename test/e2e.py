"""End-to-end test: two phones (Lucas & Léa) play a full game together against a real server.

Usage:  npm run build && python3 test/e2e.py
Needs `pip install playwright` + `playwright install chromium` (or CHROME=/path/to/chrome).
Map tiles and address search are served locally so the test runs offline.
E2E_DATABASE_URL=postgres://… runs it on a real PostgreSQL. Screenshots go to test/screens/.
"""
import asyncio, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm, REQUESTS as OFM_REQUESTS

ROOT = Path(__file__).resolve().parent.parent
HERE = Path(__file__).resolve().parent
PORT = 3999
URL = f"http://localhost:{PORT}"
SHOTS = Path(os.environ.get("SHOTS", HERE / "screens"))
FIX = HERE / "fixtures"
AXE = ROOT / "node_modules" / "axe-core" / "axe.min.js"
NICOSIA = {"latitude": 35.1725, "longitude": 33.3617}
LEA_POS = {"latitude": 35.1790, "longitude": 33.3700}
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
             user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
             locale="fr-FR", permissions=["geolocation", "notifications"], bypass_csp=os.environ.get("E2E_STRICT_CSP") != "1")

errors, a11y = [], []
TILE_HOSTS = set()
# E2E_STRICT_CSP=1 keeps the app's Content-Security-Policy on (exactly like production) and skips the accessibility checker,
# which can only be injected with the policy off.
STRICT = os.environ.get("E2E_STRICT_CSP") == "1"
step_no = 0

def step(msg):
    global step_no
    step_no += 1
    print(f"[{step_no:02}] {msg}", flush=True)

def start_server(dbdir):
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": dbdir, "JWT_SECRET": "e2e-secret", "DATABASE_URL": os.environ.get("E2E_DATABASE_URL", "")}
    p = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for _ in range(150):
        try:
            urllib.request.urlopen(URL + "/api/health", timeout=1)
            return p
        except Exception:
            time.sleep(0.2)
    print(p.stdout.read()); raise RuntimeError("server did not start")

async def fake_network(ctx):
    await mock_ofm(ctx)
    # any request to the old raster tile hosts would be a regression
    async def old(r):
        TILE_HOSTS.add(r.request.url.split("/")[2]); await r.abort()
    await ctx.route(re.compile(r"basemaps\.cartocdn\.com|tile\.openstreetmap\.org"), old)
    await ctx.route(re.compile(r"fonts\.(googleapis|gstatic)\.com"), lambda r: r.abort())
    async def nomi(route):
        u = route.request.url
        if "/reverse" in u:
            body = {"display_name": "Rue Ledra, Nicosie", "address": {"road": "Rue Ledra", "city": "Nicosie"}}
        else:
            body = [{"lat": "35.1801", "lon": "33.3655", "name": "Pressing Hudson", "display_name": "Pressing Hudson, Rue Hudson, Nicosie, Chypre",
                     "address": {"shop": "Pressing Hudson", "road": "Rue Hudson", "city": "Nicosie"}}]
        await route.fulfill(body=json.dumps(body), content_type="application/json", headers={"access-control-allow-origin": "*"})
    await ctx.route(re.compile(r"nominatim\.openstreetmap\.org"), nomi)

def watch(page, who):
    page.on("pageerror", lambda e: errors.append(f"{who} pageerror: {e}"))
    # "Failed to load resource" lines are the HTTP refusals this test provokes on purpose (wrong password, bad code, restart).
    page.on("console", lambda m: errors.append(f"{who} console: {m.text}") if m.type == "error" and "Failed to load resource" not in m.text else None)

async def shot(page, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    await page.wait_for_timeout(250)
    await page.screenshot(path=str(SHOTS / f"{name}.png"))

async def audit(page, where):
    """Automatic accessibility check (axe-core): serious and critical problems fail the test."""
    if STRICT: return
    await page.wait_for_timeout(350)  # let entrance animations (toasts fading in) finish: axe measures colours as drawn
    await page.add_script_tag(path=str(AXE))
    res = await page.evaluate("""async () => {
        const r = await axe.run(document, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: true } } });
        return r.violations.filter(v => ['serious', 'critical'].includes(v.impact))
          .map(v => ({ id: v.id, n: v.nodes.length, help: v.help, sample: v.nodes[0]?.target?.join(' ') }));
    }""")
    for v in res:
        a11y.append(f"{where}: {v['id']} ×{v['n']} — {v['help']} ({v['sample']})")

async def register(page, name, email, url=URL):
    await page.goto(url)
    await page.fill("#name", name)
    await page.select_option("#birth", "14"); await page.get_by_label("Mois de naissance").select_option("6")
    await page.fill("#email", email)
    await page.fill("#pw", "motdepasse1")
    await page.click("button[type=submit]")

async def toast(page, text):
    await expect(page.locator(".toast", has_text=text).first).to_be_visible(timeout=8000)

PAGES = {}
async def on_failure():
    """Screenshots of every phone and the last step, to diagnose a failure."""
    for e in errors[-6:]: print("   [échec] erreur navigateur :", e[:600])
    SHOTS.mkdir(parents=True, exist_ok=True)
    for who, pg in PAGES.items():
        try:
            await pg.screenshot(path=str(SHOTS / f"ECHEC-{who}.png"))
            print(f"   [échec] {who} : toasts={await pg.locator('.toast').all_inner_texts()} carte={await pg.locator('.mcard h3').all_inner_texts()}")
        except Exception as e:
            print("   [échec] capture impossible", who, e)

async def tab(page, name):
    if name == "duo":  # first tab, labelled with both first names (yours first)
        await page.locator(".tabs .duo-tab").click()
    else:
        await page.locator(".tabs [role=tab]", has_text=name).click()

async def main():
    dbdir = tempfile.mkdtemp(prefix="dm-e2e-")
    server = start_server(dbdir)
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            browser = await pw.chromium.launch(**kw)
            lc = await browser.new_context(**PHONE, geolocation=NICOSIA)
            ec = await browser.new_context(**PHONE, geolocation=LEA_POS)
            for c in (lc, ec): await fake_network(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            lucas, lea = await lc.new_page(), await ec.new_page()
            PAGES.update(lucas=lucas, lea=lea)
            watch(lucas, "Lucas"); watch(lea, "Léa")

            step("Lucas crée son compte et le couple")
            await lucas.goto(URL)
            await audit(lucas, "inscription")
            await register(lucas, "Lucas", "lucas@duo.test")
            await lucas.get_by_role("button", name="Créer notre couple").click()
            code = (await lucas.locator(".code").inner_text()).strip()
            assert re.fullmatch(r"[A-Z0-9]{6}", code), code
            await audit(lucas, "code du couple")
            await shot(lucas, "01-code-couple")

            step("Léa ouvre le lien d'invitation : le code est déjà rempli")
            await register(lea, "Léa", "lea@duo.test", f"{URL}/?code={code}")
            await expect(lea.locator("#code")).to_have_value(code)
            await lea.get_by_role("button", name="Rejoindre").click()
            await expect(lea.locator(".tabs")).to_be_visible()
            step("Lucas passe tout seul dans l'app (synchro en direct)")
            await expect(lucas.locator(".tabs")).to_be_visible(timeout=8000)
            await expect(lucas.locator(".duo-title .dt-name")).to_have_text("Lucas & Léa")

            step("Chacun ajoute sa photo de profil")
            await tab(lucas, "duo")
            await lucas.locator(".portrait.mine input[type=file]").set_input_files(str(FIX / "lucas.jpg"))
            await toast(lucas, "Photo de profil mise à jour")
            await lea.locator(".gear:not(.chatbtn)").click()
            await lea.locator(".sheet.on input[type=file]").set_input_files(str(FIX / "lea.jpg"))
            await toast(lea, "Photo de profil mise à jour")
            await expect(lea.locator(".sheet.on .avatar img")).to_be_visible()
            await expect(lea.locator(".sheet.on .setting", has_text="Sur l'écran verrouillé")).to_contain_text("Désactivées")
            await audit(lea, "réglages")
            await lea.locator(".sheet.on .x").click()
            await expect(lucas.locator(".portrait:not(.mine) img")).to_be_visible(timeout=8000)
            await expect(lucas.locator(".statsbar")).to_contain_text("Complicité0/4")
            await audit(lucas, "écran du duo")
            await shot(lucas, "02-duo")

            step("Lucas donne une mission avec échéance, placée en touchant la carte")
            await tab(lucas, "Carte")
            await lucas.click(".fab.add")
            await lucas.get_by_role("button", name="Lui apporter un café").click()
            await lucas.fill("#md", "Un americano glacé, s'il te plaît. Je suis tellement fatigué.")
            await lucas.locator(".more-opts > summary").click()
            await lucas.locator(".opts label", has_text="Dans 1 h").click()
            await expect(lucas.locator(".mapview .map[data-ready='1']")).to_be_attached(timeout=15000)
            await lucas.get_by_role("button", name="Toucher la carte").click()
            await expect(lucas.locator(".pickbar")).to_be_visible()
            await lucas.mouse.click(250, 420)
            await expect(lucas.locator(".place.set")).to_contain_text("Rue Ledra", timeout=5000)
            await audit(lucas, "nouvelle mission")
            await shot(lucas, "03-nouvelle-mission")
            await lucas.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await toast(lucas, "Mission envoyée à Léa")

            step("Léa reçoit la mission : balise avec distance, fiche avec échéance")
            await tab(lea, "Carte")
            await toast(lea, "Nouvelle mission de Lucas")
            await expect(lea.locator(".pin.pulse")).to_have_count(1)
            await expect(lea.locator(".pin-km")).to_have_text(re.compile(r"\d+ m|\d+,\d+ km"))
            await expect(lea.locator(".tabs .badge")).to_have_text("1")
            await lea.locator(".toast.tap", has_text="Lui apporter un café").click()
            card = lea.locator(".mcard")
            await expect(card).to_contain_text("Lui apporter un café")
            await expect(card).to_contain_text("Lucas appréciera ça")
            await expect(card).to_contain_text("Nouvelle mission")
            await expect(card).to_contain_text("1 pt")
            assert "$" not in await card.inner_text()
            await expect(card.locator(".due")).to_have_text(re.compile(r"(59|60) min|1 h 00"))
            await expect(card).to_contain_text("Rue Ledra")
            await card.get_by_role("button", name="Itinéraire").click()
            links = {await a.inner_text(): await a.get_attribute("href") for a in await card.locator(".navapps a").all()}
            assert set(links) == {"Waze", "Google Maps", "Plans"}, links
            assert links["Waze"].startswith("https://waze.com/ul?ll=") and links["Waze"].endswith("&navigate=yes"), links
            assert links["Google Maps"].startswith("https://www.google.com/maps/dir/?api=1&destination="), links
            assert links["Plans"].startswith("https://maps.apple.com/?daddr="), links
            await shot(lea, "04b-lea-itineraire")
            await card.get_by_role("button", name="Annuler").click()
            await audit(lea, "carte + fiche mission")
            await shot(lea, "04-lea-fiche-mission")

            step("Léa termine la mission avec une photo en preuve")
            await card.get_by_role("button", name="C'est fait !").click()
            await card.locator("input[type=file]").set_input_files(str(FIX / "proof.jpg"))
            await expect(card.locator(".preview")).to_be_visible()
            await shot(lea, "05-lea-preuve")
            await card.get_by_role("button", name="Envoyer avec la photo").click()
            await toast(lea, "Envoyée pour validation")
            await expect(lea.locator(".tabs .badge")).to_have_count(0)

            step("Lucas voit la photo, l'agrandit et valide")
            await toast(lucas, "Léa a terminé une mission")
            await tab(lucas, "Missions")
            await expect(lucas.locator(".bsec h3", has_text="À valider par toi")).to_be_visible()
            await audit(lucas, "brief")
            await shot(lucas, "06-lucas-brief")
            await lucas.locator(".brief", has_text="Lui apporter un café").click()
            await expect(lucas.locator(".mcard .proof img")).to_be_visible()
            await lucas.locator(".mcard .proof .photo").click()
            await expect(lucas.locator(".lightbox img")).to_be_visible()
            await lucas.locator(".lightbox").click()
            await lucas.locator(".mcard").get_by_role("button", name=re.compile("Valider")).click()
            await expect(lucas.locator(".pass.on")).to_contain_text("Léa gagne 1 pt")

            step("Léa : « Mission réussie ! », son argent et son premier succès")
            await expect(lea.locator(".pass.on")).to_contain_text("Mission réussie", timeout=8000)
            await shot(lea, "07-lea-mission-reussie")
            await toast(lea, "Succès débloqué : Premier pas")

            step("Mission 2 : adresse cherchée, Léa la fait sans photo, Lucas refuse")
            await tab(lucas, "Carte")
            await lucas.click(".fab.add")
            await lucas.fill("#mt", "Récupérer son pressing")
            await lucas.locator(".opts label", has_text="Pressing").click()
            await expect(lucas.locator(".sheet.on")).to_contain_text("+1 point si elle est réussie")
            await lucas.locator(".more-opts > summary").click()
            await lucas.locator(".opts label", has_text="Choisir…").click()
            await expect(lucas.locator("input[type=datetime-local]")).to_be_visible()
            await lucas.fill("input[type=search]", "pressing hudson")
            await lucas.get_by_role("button", name="Chercher", exact=True).click()
            await lucas.locator(".result", has_text="Pressing Hudson").click()
            await expect(lucas.locator(".place.set")).to_contain_text("Rue Hudson")
            await lucas.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await toast(lea, "Nouvelle mission de Lucas")
            await tab(lea, "Missions")
            await lea.locator(".brief", has_text="Récupérer son pressing").click()
            await lea.locator(".mcard").get_by_role("button", name="C'est fait !").click()
            await lea.locator(".mcard").get_by_role("button", name="Envoyer sans photo").click()
            await toast(lucas, "Léa a terminé une mission")
            await tab(lucas, "Missions")
            await lucas.locator(".brief", has_text="Récupérer son pressing").click()
            await lucas.locator(".mcard").get_by_role("button", name="Pas encore").click()
            await toast(lea, "Lucas n'a pas validé")

            step("Carte : plus de filtres, toutes les missions sont affichées ; crédits repliés dans un (i)")
            await lea.locator(".mcard .x").click()
            await expect(lea.locator(".mapbar .seg")).to_have_count(0)
            await expect(lea.locator(".pin-wrap .pin:not(.draft)")).to_have_count(1)
            await expect(lea.locator(".maplibregl-ctrl-attrib.maplibregl-compact-show, .leaflet-control-attribution:not(.folded)")).to_have_count(0)

            step("Léa partage sa position : Lucas la voit bouger en direct")
            await tab(lea, "Carte")
            await expect(lea.locator(".askshare")).to_have_count(0)  # the location is on by default for every account
            assert (await (await lea.request.get(f"{URL}/api/state", headers={"authorization": f"Bearer {await lea.evaluate('localStorage.dm_token')}"})).json())["me"]["shareLocation"]
            await tab(lucas, "Carte")
            if await lucas.locator(".mcard .x").count(): await lucas.locator(".mcard .x").click()
            await expect(lucas.locator(".askshare")).to_have_count(0)
            await expect(lucas.locator(".mate")).to_be_visible(timeout=8000)
            await expect(lucas.locator(".mate-tag")).to_contain_text("Léa · à l'instant")
            await expect(lucas.locator(".mate-face img")).to_be_visible()
            async def mate_pos():
                return await lucas.evaluate("() => { const e = document.querySelector('.mate-wrap'); const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }")
            await lucas.locator(".mate-btn").click()  # centre on Léa
            await lucas.wait_for_timeout(900)
            before = await mate_pos()
            # two quick moves: the second one lands inside the server's 4 s anti-burst window and must still arrive
            await ec.set_geolocation({"latitude": 35.1766, "longitude": 33.3655})
            await lea.wait_for_timeout(1200)
            await ec.set_geolocation({"latitude": 35.1772, "longitude": 33.3662})  # Léa walks ~300 m
            got = None
            for _ in range(75):
                await lucas.wait_for_timeout(200)
                got = await lucas.evaluate("""async () => (await (await fetch('/api/state', {headers:{authorization:'Bearer '+localStorage.getItem('dm_token')}})).json()).partner.location""")
                if got and abs(got["lat"] - 35.1772) < 1e-6: break
            assert got and abs(got["lat"] - 35.1772) < 1e-6, f"dernière position de Léa non reçue : {got}"
            moved = False
            for _ in range(25):
                if await mate_pos() != before: moved = True; break
                await lucas.wait_for_timeout(200)
            assert moved, "la pastille de Léa n'a pas bougé chez Lucas"

            step("La carte de Léa la suit toute seule ; elle reprend la main en la déplaçant")
            async def me_offset(page):
                return await page.evaluate("""() => { const m = document.querySelector('.mapview .map').getBoundingClientRect();
                    const me = document.querySelector('.me-wrap').getBoundingClientRect();
                    return Math.hypot(me.x + me.width / 2 - (m.x + m.width / 2), me.y + me.height / 2 - (m.y + m.height / 2)); }""")
            await expect(lea.locator(".ctl.locate")).to_have_attribute("aria-pressed", "true")
            await lea.locator(".ctl.locate").click()
            await lea.wait_for_timeout(1200)
            await ec.set_geolocation({"latitude": 35.1745, "longitude": 33.3700})
            await lea.wait_for_timeout(1800)
            off = await me_offset(lea)
            assert off < 40, f"la carte ne suit pas Léa (décalage {off:.0f} px)"
            box = await lea.locator(".mapview .map").bounding_box()
            cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2 + 60
            await lea.mouse.move(cx, cy); await lea.mouse.down(); await lea.mouse.move(cx + 120, cy - 80, steps=8)  # same way as her next move: the offsets add up; await lea.mouse.up()
            await expect(lea.locator(".ctl.locate")).to_have_attribute("aria-pressed", "false")
            await ec.set_geolocation({"latitude": 35.1735, "longitude": 33.3720})
            await lea.wait_for_timeout(1500)
            assert await me_offset(lea) > 60, "la carte ne devrait plus suivre après un déplacement manuel"
            await lea.locator(".ctl.locate").click()
            await expect(lea.locator(".ctl.locate")).to_have_attribute("aria-pressed", "true")
            await lea.wait_for_timeout(1500)
            assert await me_offset(lea) < 40

            step("Léa arrive au pressing : alerte d'arrivée, et trajet affiché")
            await ec.set_geolocation({"latitude": 35.18015, "longitude": 33.36555})
            await toast(lea, "Tu es arrivé·e sur place !")
            await lea.locator(".toast.tap", has_text="Récupérer son pressing").click()
            await expect(lea.locator(".mcard")).to_contain_text("Récupérer son pressing")
            await expect(lea.locator(".mcard .km")).to_have_text(re.compile(r"^(10|20) m$"))
            await ec.set_geolocation({"latitude": 35.1745, "longitude": 33.3700})
            await expect(lea.locator(".mapview .map[data-route='1']")).to_be_attached()
            await shot(lea, "10b-lea-trajet")
            await lea.locator(".mcard .x").click()
            await expect(lea.locator(".mapview .map[data-route='0']")).to_be_attached()

            step("Carte jour / nuit (menu Calques)")
            await lucas.locator(".ctl.layers").click()
            await lucas.locator(".mapctl .ctl[aria-label^='Style de carte']").click()
            await toast(lucas, "Carte : jour")
            await expect(lucas.locator(".mapview .map")).to_have_attribute("data-style", "day")
            await lucas.locator(".mapctl .ctl[aria-label^='Style de carte']").click()
            await toast(lucas, "Carte : nuit")
            await expect(lucas.locator(".mapview .map")).to_have_attribute("data-style", "night")
            await audit(lucas, "carte de nuit")
            await shot(lucas, "10c-lucas-nuit")
            await lucas.locator(".mapctl .ctl[aria-label^='Style de carte']").click()
            await toast(lucas, "automatique")
            await lucas.locator(".ctl.layers").click()

            step("Léa arrête de partager : elle disparaît de la carte de Lucas")
            await lea.locator(".gear:not(.chatbtn)").click()
            await lea.locator(".sheet.on .setting", has_text="Partager ma position").get_by_role("button", name="Arrêter").click()
            await toast(lea, "Position masquée")
            await lea.locator(".sheet.on .x").click()
            await expect(lucas.locator(".mate")).to_have_count(0, timeout=8000)

            step("Objectif du duo et boutique : Lucas propose, Léa débloque, Lucas offre")
            await tab(lea, "duo")
            await lea.get_by_role("button", name="Fixer un objectif").click()
            await lea.fill(".goalform input", "Week-end à Rome")
            await lea.select_option(".goalform select", "20")
            await lea.get_by_role("button", name="Enregistrer", exact=True).click()
            await expect(lea.locator(".goal")).to_contain_text("1 pt / 20 pts")
            await tab(lucas, "duo")
            await expect(lucas.locator(".goal")).to_contain_text("Week-end à Rome", timeout=8000)
            await expect(lucas.locator(".statsbar")).to_contain_text("Complicité1/4")
            # the shop is a card that opens (closed by default to keep the screen short)
            await lucas.locator(".fold-head", has_text="Boutique").click()
            await lea.locator(".fold-head", has_text="Boutique").click()
            await lucas.get_by_role("button", name="Ajouter 4 idées de récompenses").click()
            await expect(lucas.locator(".panel .item")).to_have_count(4)
            await lucas.fill(".panel input[aria-label='Nouvelle récompense']", "Un bisou surprise")
            await lucas.select_option(".panel select", "1")
            await lucas.get_by_role("button", name="Ajouter", exact=True).click()
            await expect(lucas.locator(".panel .item")).to_have_count(5)
            await expect(lea.locator(".panel .item")).to_have_count(5, timeout=8000)
            await expect(lea.locator(".panel .item", has_text="Massage").get_by_role("button")).to_be_disabled()
            await audit(lea, "écran du duo + boutique")
            await shot(lea, "08-lea-duo")
            await lea.locator(".panel .item", has_text="Un bisou surprise").get_by_role("button").click()
            await expect(lea.locator(".pass.on")).to_contain_text("Récompense débloquée")
            await expect(lea.locator(".statsbar")).to_contain_text("0 pt")
            await toast(lucas, "Léa a débloqué une récompense")
            await lucas.locator(".panel .item", has_text="Un bisou surprise").get_by_role("button", name="Offert").click()
            await expect(lea.locator(".panel .item", has_text="Profité")).to_be_visible(timeout=8000)

            step("Cagnotte : Lucas prépare un envoi de 60 € ; rien n'est crédité tant que Léa n'a pas confirmé")
            EUR = lambda txt: re.compile(re.escape(txt).replace(r"\ ", r"\s"))
            await lea.locator(".gear:not(.chatbtn)").click()
            await lea.fill("#prev", "https://revolut.me/lea_rev")
            await lea.fill("#ppp", "@leapp")
            await lea.get_by_role("button", name="Enregistrer mes comptes").click()
            await toast(lea, "Moyens de paiement enregistrés")
            await lea.locator(".sheet.on .x").click()
            await lucas.get_by_role("button", name="Ouvrir la cagnotte").click()
            sheet = lucas.locator(".sheet.on")
            await sheet.get_by_role("button", name="Envoyer à Léa").click()
            await lucas.fill("#wamount", "60")
            await sheet.get_by_label("Note").fill("Pull")
            await sheet.get_by_role("button", name=EUR("Continuer · 60 €")).click()
            tr = sheet.get_by_test_id("transfer")
            await expect(tr).to_contain_text(EUR("Tu envoies 60 € à Léa"))
            pay = {await a.inner_text(): await a.get_attribute("href") for a in await tr.locator(".paybtns a").all()}
            assert pay == {"Payer avec Revolut": "https://revolut.me/lea_rev", "Payer avec PayPal": "https://paypal.me/leapp/60.00EUR"}, pay
            await expect(sheet.get_by_test_id("pot-partner")).to_have_text(EUR("0 €"))
            await expect(sheet.get_by_test_id("wait-partner")).to_have_text(EUR("+60 € en attente"))
            await toast(lea, "Lucas t'envoie 60")
            await expect(lea.locator(".potpanel")).to_contain_text("1 transfert à traiter")
            await expect(lea.locator(".potpanel .pot").first).to_contain_text(EUR("0 €"))
            await audit(lucas, "cagnotte : transfert à faire")
            await shot(lucas, "08b-lucas-transfert")

            step("Lucas dit avoir envoyé ; Léa vérifie et confirme : l'argent arrive dans sa cagnotte")
            await tr.get_by_role("button", name="J'ai envoyé l'argent").click()
            await expect(tr).to_contain_text("en attente de la confirmation de Léa")
            await toast(lea, "Lucas t'a envoyé 60")
            await expect(lea.locator(".tabs .badge.money")).to_be_visible()
            await lea.get_by_role("button", name="Ouvrir la cagnotte").click()
            ls = lea.locator(".sheet.on")
            ltr = ls.get_by_test_id("transfer")
            await expect(ltr).to_contain_text(EUR("Lucas t'envoie 60 €"))
            await expect(ltr).to_contain_text("dit l'avoir envoyé")
            await audit(lea, "cagnotte : confirmer")
            await shot(lea, "08c-lea-confirme")
            await ltr.get_by_role("button", name="Je l'ai reçu ✓").click()
            await expect(ls.get_by_test_id("pot-me")).to_have_text(EUR("60 €"))
            await expect(ls.get_by_test_id("transfer")).to_have_count(0)
            await expect(lea.locator(".tabs .badge.money")).to_have_count(0)
            await toast(lucas, "Léa a bien reçu 60")
            await expect(sheet.get_by_test_id("pot-partner")).to_have_text(EUR("60 €"))
            await expect(sheet.locator(".tx").first).to_contain_text("Confirmé ✓")

            step("Un envoi raté : Léa dit « Pas reçu », rien n'est crédité et Lucas est prévenu")
            await sheet.get_by_role("button", name="Envoyer à Léa").click()
            await lucas.fill("#wamount", "15")
            await sheet.get_by_role("button", name=EUR("Continuer · 15 €")).click()
            await toast(lea, "Lucas t'envoie 15")
            await ls.get_by_test_id("transfer").get_by_role("button", name="Pas reçu").click()
            await toast(lucas, "Léa n'a pas reçu 15")
            await expect(sheet.get_by_test_id("pot-partner")).to_have_text(EUR("60 €"))
            await expect(sheet.locator(".tx.off").first).to_contain_text("Pas reçu ✗")
            await expect(ls.get_by_test_id("pot-me")).to_have_text(EUR("60 €"))
            await lea.locator(".sheet.on .x").click()
            await lucas.locator(".sheet.on .x").click()

            step("Mission avec budget : 25 € à envoyer, confirmés par Léa, puis payés avec la cagnotte (ticket en photo)")
            await tab(lucas, "Carte")
            await lucas.click(".fab.add")
            await lucas.fill("#mt", "Acheter un pull")
            await lucas.locator(".opts label", has_text="Courses").click()
            await lucas.locator(".more-opts > summary").click()
            await lucas.fill("#mb", "25,5x")
            await expect(lucas.locator(".sheet.on .err")).to_contain_text("Montant invalide")
            await expect(lucas.get_by_role("button", name=re.compile("Envoyer la mission"))).to_be_disabled()
            await lucas.fill("#mb", "25")
            await lucas.get_by_role("button", name="Ma position").click()
            await lucas.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await toast(lea, "Nouvelle mission de Lucas")
            await tab(lucas, "Missions")
            await lucas.locator(".brief", has_text="Acheter un pull").click()
            await expect(lucas.locator(".mcard .budget")).to_contain_text("à envoyer")
            await lucas.locator(".mcard .budget").get_by_role("button", name=re.compile("Envoyer l'argent")).click()
            sheet = lucas.locator(".sheet.on")
            await expect(sheet.get_by_test_id("transfer")).to_contain_text("Mission : Acheter un pull")
            await sheet.get_by_test_id("transfer").get_by_role("button", name="J'ai envoyé l'argent").click()
            await lucas.locator(".sheet.on .x").click()
            await toast(lea, "Lucas t'a envoyé 25")
            await tab(lea, "Missions")
            await lea.locator(".brief", has_text="Acheter un pull").click()
            card = lea.locator(".mcard")
            await expect(card.locator(".budget")).to_contain_text("confirme la réception")
            await card.locator(".budget").get_by_role("button", name=re.compile("Confirmer la réception")).click()
            await lea.locator(".sheet.on").get_by_test_id("transfer").get_by_role("button", name="Je l'ai reçu ✓").click()
            await expect(lea.locator(".sheet.on").get_by_test_id("pot-me")).to_have_text(EUR("85 €"))
            await lea.locator(".sheet.on .x").click()
            await tab(lea, "Missions")
            await lea.locator(".brief", has_text="Acheter un pull").click()
            await expect(card.locator(".budget")).to_contain_text("reçu dans ta cagnotte")
            await card.get_by_role("button", name="C'est fait !").click()
            await lea.fill("#spent", "90")
            await expect(card.locator(".spent")).to_contain_text(EUR("Ta cagnotte contient 85 €"))
            await expect(card.get_by_role("button", name=re.compile("Envoyer"))).to_be_disabled()
            await lea.fill("#spent", "24,90")
            await card.locator("input[type=file]").set_input_files(str(FIX / "proof.jpg"))
            await expect(card.locator(".preview")).to_be_visible()
            await shot(lea, "08d-lea-paie-avec-cagnotte")
            await card.get_by_role("button", name="Envoyer avec la photo").click()
            await toast(lea, "Envoyée pour validation")
            await tab(lea, "duo")
            await expect(lea.locator(".potpanel")).to_contain_text(EUR("60,10 €"))

            step("Léa note une dépense et rend le reste ; Lucas confirme le retour et voit tout l'historique")
            await lea.get_by_role("button", name="Ouvrir la cagnotte").click()
            ls = lea.locator(".sheet.on")
            await ls.get_by_role("button", name="J'ai dépensé").click()
            await lea.fill("#wamount", "70")
            await expect(ls.locator(".walletform")).to_contain_text(EUR("Pas plus de 60,10 €"))
            await lea.fill("#wamount", "10")
            await ls.get_by_label("Note").fill("Écharpe")
            await ls.get_by_role("button", name="Enregistrer").click()
            await toast(lea, "Dépense enregistrée")
            await toast(lucas, "Léa a utilisé sa cagnotte")
            await expect(ls.get_by_test_id("pot-me")).to_have_text(EUR("50,10 €"))
            await ls.get_by_role("button", name="Rendre de l'argent à Lucas").click()
            await lea.fill("#wamount", "50,10")
            await ls.get_by_role("button", name=re.compile("Continuer")).click()
            await expect(ls.get_by_test_id("pot-me")).to_have_text(EUR("0 €"))
            await ls.get_by_test_id("transfer").get_by_role("button", name="J'ai envoyé l'argent").click()
            await lea.locator(".sheet.on .x").click()
            await toast(lucas, "Léa te rend")
            await tab(lucas, "duo")
            await lucas.get_by_role("button", name="Ouvrir la cagnotte").click()
            sheet = lucas.locator(".sheet.on")
            await expect(sheet.get_by_test_id("transfer")).to_contain_text(EUR("Léa te rend 50,10 €"))
            await sheet.get_by_test_id("transfer").get_by_role("button", name="Je l'ai reçu ✓").click()
            await toast(lea, "Lucas a bien reçu 50,10")
            await expect(sheet.get_by_test_id("pot-partner")).to_have_text(EUR("0 €"))
            pull = sheet.locator(".tx", has_text="Mission : Acheter un pull").filter(has_text="dépensé")
            await expect(pull).to_contain_text(EUR("24,90 €"))
            await expect(pull.locator(".txphoto img")).to_be_visible()
            await expect(sheet.locator(".tx", has_text="Écharpe")).to_be_visible()
            await shot(lucas, "08e-lucas-historique")
            await pull.get_by_role("button", name=re.compile("Mission : Acheter")).click()
            await expect(lucas.locator(".mcard .budget")).to_contain_text(EUR("dépensé 24,90 €"))
            await lucas.locator(".mcard").get_by_role("button", name=re.compile("Valider")).click()
            await expect(lucas.locator(".pass.on")).to_contain_text("Léa gagne")
            await tab(lucas, "duo"); await tab(lea, "duo")

            step("Annuler une mission : Lucas en donne une, Léa l'annule, Lucas est prévenu ; mon avatar sur la carte")
            await tab(lucas, "Carte")
            await expect(lucas.locator(".me-wrap .me-face img")).to_be_visible()
            await expect(lucas.locator(".me-dot")).to_have_count(0)
            await lucas.click(".fab.add")
            await lucas.fill("#mt", "Passer à la pharmacie")
            await lucas.get_by_role("button", name="Ma position").click()
            await lucas.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await toast(lea, "Nouvelle mission de Lucas")
            await tab(lea, "Missions")
            await lea.locator(".brief", has_text="Passer à la pharmacie").click()
            await lea.locator(".mcard").get_by_role("button", name="Annuler la mission").click()
            await expect(lea.locator(".confirm")).to_contain_text("Lucas sera prévenu")
            await lea.locator(".confirm").get_by_role("button", name="Garder").click()
            await expect(lea.locator(".mcard")).to_contain_text("Passer à la pharmacie")
            await lea.locator(".mcard").get_by_role("button", name="Annuler la mission").click()
            await lea.locator(".confirm").get_by_role("button", name="Annuler la mission").click()
            await toast(lea, "Mission annulée")
            await toast(lucas, "Léa a annulé une mission")
            await expect(lea.locator(".brief", has_text="Passer à la pharmacie")).to_have_count(0)
            await tab(lucas, "Missions")
            await expect(lucas.locator(".brief", has_text="Passer à la pharmacie")).to_have_count(0)
            # the giver can cancel too
            await tab(lucas, "Carte")
            await lucas.click(".fab.add")
            await lucas.fill("#mt", "Mission de trop")
            await lucas.get_by_role("button", name="Ma position").click()
            await lucas.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await tab(lucas, "Missions")
            await lucas.locator(".brief", has_text="Mission de trop").click()
            await lucas.locator(".mcard").get_by_role("button", name="Annuler la mission").click()
            await lucas.locator(".confirm").get_by_role("button", name="Annuler la mission").click()
            await toast(lea, "Lucas a annulé une mission")
            await expect(lucas.locator(".brief", has_text="Mission de trop")).to_have_count(0)

            step("Progression : score de la semaine, rangs, compteurs, succès")
            await tab(lea, "Nous")
            fold = lea.locator("[data-fold=progress]")
            if await fold.get_attribute("class") and "open" not in await fold.get_attribute("class"): await fold.get_by_role("button", name=re.compile("Progrès et succès")).click()
            await expect(lea.get_by_test_id("week-me")).to_have_text("2")
            await expect(lea.get_by_test_id("week-partner")).to_have_text("0")
            await expect(lea.locator(".weekly")).to_contain_text("Tu mènes")
            names = await lea.locator(".ach.on b").all_inner_texts()
            assert "Premier pas" in names and "Éclair" in names, names
            await expect(lea.locator(".tile", has_text="Missions réussies")).to_contain_text("2")
            await audit(lea, "progression")
            await shot(lea, "09-lea-progression")

            step("Un lien de notification ouvre directement la mission")
            mid = await lucas.evaluate("""async () => (await (await fetch('/api/state', {headers:{authorization:'Bearer '+localStorage.getItem('dm_token')}})).json()).missions.find(m => m.title.includes('pressing')).id""")
            await lea.goto(f"{URL}/?m={mid}")
            try:
                await expect(lea.locator(".mcard")).to_contain_text("Récupérer son pressing")
            except Exception:
                await on_failure()
                print("   [échec] onglet:", await lea.evaluate("localStorage.getItem('dm_tab')"), "url:", lea.url,
                      "selected tab:", await lea.locator(".tabs [aria-selected=true]").all_inner_texts())
                raise
            assert lea.url.rstrip("/") == URL, lea.url

            step("Réglages : renommer, déconnexion, mauvais mot de passe, reconnexion")
            await lea.locator(".gear:not(.chatbtn)").click()
            await lea.fill("#pn", "Léa ❤")
            await lea.get_by_role("button", name="Enregistrer", exact=True).click()
            await expect(lucas.locator(".duo-title .dt-name")).to_have_text("Lucas & Léa ❤", timeout=8000)
            await lea.get_by_role("button", name="Se déconnecter").click()
            await lea.locator(".confirm").get_by_role("button", name="Me déconnecter").click()
            await expect(lea.locator("#email")).to_be_visible()
            await lea.get_by_role("tab", name="Se connecter").click()
            await lea.fill("#email", "LEA@duo.test")
            await lea.fill("#pw", "mauvais")
            await lea.click("button[type=submit]")
            await expect(lea.locator(".err")).to_contain_text("incorrect")
            await lea.fill("#pw", "motdepasse1")
            await lea.click("button[type=submit]")
            await expect(lea.locator(".tabs")).to_be_visible()

            step("Le serveur redémarre : données conservées, synchro qui reprend")
            server.terminate(); server.wait(10)
            server = start_server(dbdir)
            await lucas.reload()
            await tab(lucas, "Carte")
            await expect(lucas.locator(".pin-wrap .pin:not(.draft)")).to_have_count(1)
            await lea.wait_for_timeout(4500)  # EventSource reconnects by itself
            await lucas.click(".fab.add")
            await lucas.get_by_role("button", name="Rapporter des fleurs").click()
            await lucas.get_by_role("button", name="Ma position").click()
            await expect(lucas.locator(".place.set")).to_contain_text("Rue Ledra")
            await lucas.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await toast(lea, "Nouvelle mission de Lucas")
            await tab(lea, "Carte")
            await lea.locator(".toast.tap", has_text="Rapporter des fleurs").click()
            await expect(lea.locator(".mcard")).to_contain_text("Rapporter des fleurs")
            await shot(lea, "10-lea-carte-finale")

            step("Un code faux et un troisième compte sont refusés")
            tc = await browser.new_context(**PHONE, geolocation=NICOSIA); await tc.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            third = await tc.new_page()
            watch(third, "Intrus")
            await register(third, "Intrus", "intrus@duo.test")
            await third.fill("#code", "ZZZZZZ")
            await third.get_by_role("button", name="Rejoindre").click()
            await expect(third.locator(".err")).to_contain_text("introuvable")
            await third.fill("#code", code)
            await third.get_by_role("button", name="Rejoindre").click()
            await expect(third.locator(".err")).to_contain_text("complet")

            await browser.close()
    except Exception:
        print(f"ÉCHEC à l'étape {step_no}")
        await on_failure()
        raise
    finally:
        server.terminate()
        shutil.rmtree(dbdir, ignore_errors=True)

    bad = False
    tiles = [u for u in OFM_REQUESTS if "/mock/" in u]
    print(f"carte vectorielle : {len(tiles)} tuiles OpenFreeMap chargées")
    if TILE_HOSTS:
        bad = True; print("ERREUR : anciennes tuiles demandées à", sorted(TILE_HOSTS))
    if not tiles:
        bad = True; print("ERREUR : aucune tuile vectorielle chargée")
    if errors:
        bad = True; print("\nERREURS NAVIGATEUR :"); [print(" -", e) for e in errors]
    if a11y:
        bad = True; print("\nACCESSIBILITÉ :"); [print(" -", e) for e in sorted(set(a11y))]
    if bad: sys.exit(1)
    print(f"\nOK : {step_no} étapes réussies, aucune erreur navigateur, aucun problème d'accessibilité grave.")

asyncio.run(main())
