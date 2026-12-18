"""V7 features on two phones (demo couple): voice dictation, recurring mission won on arrival, reactions,
a date proposed from a place and accepted, the daily challenge, seasons and trophies.
Run after `npm run build`:  python3 test/features.py   (SHOTS=dir for screenshots)"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3984, "http://localhost:3984"
P = {"latitude": 35.1760, "longitude": 33.3600}       # where Moi sets the mission
LEA_FAR = {"latitude": 35.1690, "longitude": 33.3720}  # Léa, ~1.4 km away
VOICE = """window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onresult && this.onresult({ results: [[{ transcript: 'rapporter du pain frais pour ce soir' }]] }); this.onend && this.onend(); }, 300); }
  stop() { this.onend && this.onend(); } abort() {} };
window.SpeechRecognition = window.webkitSpeechRecognition;"""
errors = []

def api(method, path, body=None, token=None):
    req = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"content-type": "application/json", **({"authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def toast(page, text): await expect(page.locator(".toast", has_text=text).first).to_be_visible(timeout=8000)
async def tab(page, name):
    if name == "duo": await page.locator(".tabs .duo-tab").click()
    else: await page.locator(".tabs [role=tab]", has_text=name).click()
def step(t): print("•", t)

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
            async def phone(geo, who):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia",
                                           permissions=["geolocation"], geolocation=geo)
                await mock_ofm(ctx, mood_banner=(who == 'léa'))
                await ctx.route(re.compile(r"nominatim"), lambda r: r.fulfill(json={"display_name": "Rue Ledra, Nicosie", "address": {"road": "Rue Ledra", "city": "Nicosie"}}))
                await ctx.route(re.compile(r"commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                await ctx.add_init_script(VOICE)
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                return ctx, p
            ca, moi = await phone(P, "moi")
            cl, lea = await phone(LEA_FAR, "léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()

            step("Humeur du jour : Léa a mal à la tête, Moi reçoit une mission du cœur")
            bar = lea.locator(".moodbar")
            await expect(bar).to_contain_text("Comment te sens-tu aujourd'hui ?")
            await bar.get_by_role("radio", name=re.compile("Mal à la tête")).click()
            await expect(lea.get_by_test_id("heart-idea")).to_contain_text("Passer à la pharmacie pour Léa (test)")
            await bar.get_by_role("button", name="Autre idée").click()
            await expect(lea.get_by_test_id("heart-idea")).to_contain_text("Préparer une tisane à Léa (test)")
            await lea.screenshot(path=str(SHOTS / "f0-humeur.png"))
            await bar.get_by_role("button", name="Envoyer à Moi").click()
            await toast(lea, "Mission du cœur envoyée à Moi")
            await expect(bar).to_have_count(0)
            await toast(moi, "Mission du cœur de Léa (test)")
            await tab(moi, "duo")
            await expect(moi.get_by_test_id("their-mood")).to_contain_text("Mal à la tête")
            await tab(moi, "Missions")
            await moi.locator(".brief", has_text="Préparer une tisane").click()
            await expect(moi.locator(".mcard")).to_contain_text("Mission du cœur")
            await moi.locator(".mcard .x").click()

            step("Léa change d'humeur en écrivant librement : l'app comprend et propose")
            await tab(lea, "duo")
            await lea.get_by_test_id("my-mood").click()
            await bar.get_by_role("radio", name=re.compile("Autre")).click()
            await bar.locator("input").fill("je suis débordée au boulot")
            await expect(lea.get_by_test_id("heart-idea")).to_contain_text("massage")
            await bar.get_by_role("button", name="Juste partager mon humeur").click()
            await toast(moi, "Humeur de Léa (test) aujourd'hui")
            await tab(moi, "duo")
            await expect(moi.get_by_test_id("their-mood")).to_contain_text("je suis débordée au boulot")
            await expect(moi.get_by_test_id("mood-partner")).to_contain_text("je suis débordée au boulot")
            await expect(moi.get_by_test_id("mood-me")).to_contain_text("Pas encore donné")
            # the "Mood" card brings the question back
            await moi.locator(".moodcard").get_by_role("button", name="Donner mon mood").click()
            await moi.locator(".moodbar").get_by_role("radio", name=re.compile("En forme")).click()
            await moi.locator(".moodbar").get_by_role("button", name="Juste partager mon humeur").click()
            await expect(moi.get_by_test_id("mood-me")).to_contain_text("En forme")
            await expect(moi.locator(".moodcard")).to_contain_text("Changer mon mood")
            await moi.locator(".view.duo").screenshot(path=str(SHOTS / "f0-duo-humeur.png"))

            step("Mission dictée à la voix, répétée chaque semaine, réussie dès l'arrivée")
            await tab(moi, "Carte")
            await moi.click(".fab.add")
            await moi.get_by_role("button", name="Dicter la mission").click()
            await expect(moi.locator("#mt")).to_have_value("Rapporter du pain frais pour ce soir")
            await moi.locator(".opts label", has_text="Chaque semaine").click()
            await expect(moi.locator(".sheet.on")).to_contain_text("la suivante se créera toute seule")
            await moi.locator("label.check").click()
            await moi.get_by_role("button", name="Ma position").click()
            await moi.screenshot(path=str(SHOTS / "f1-creation.png"))
            await moi.get_by_role("button", name=re.compile("Envoyer la mission")).click()
            await toast(lea, "Nouvelle mission de Moi")
            await tab(lea, "Missions")
            await lea.locator(".brief", has_text="Rapporter du pain frais").click()
            await expect(lea.locator(".mcard .chips")).to_contain_text("Chaque semaine")
            await expect(lea.locator(".mcard .chips")).to_contain_text("Réussie dès l'arrivée")
            await lea.locator(".mcard .x").click()

            step("Léa arrive sur place : mission réussie toute seule, la suivante est prête")
            await tab(lea, "Carte")
            await cl.set_geolocation(P)
            await expect(lea.locator(".pass.on")).to_contain_text("Arrivé·e sur place", timeout=12000)
            await toast(moi, "est arrivé·e sur place")
            await tab(lea, "Missions")
            await expect(lea.locator(".brief", has_text="Rapporter du pain frais")).to_have_count(1)  # the next one (en cours)
            await lea.get_by_role("tab", name=re.compile("Passées")).click()
            await expect(lea.locator(".brief", has_text="Rapporter du pain frais")).to_have_count(1)  # the one won (passées)
            await lea.get_by_role("tab", name=re.compile("En cours")).click()
            await lea.screenshot(path=str(SHOTS / "f2-arrivee.png"))

            step("Réaction et petit mot sur la mission réussie")
            await tab(moi, "Missions")
            await moi.get_by_role("tab", name=re.compile("Passées")).click()
            done = moi.locator(".brief.past", has_text="Rapporter du pain frais")
            await done.click()
            await moi.locator(".mcard").get_by_role("button", name="Réagir ❤️").click()
            await toast(lea, "a réagi ❤️")
            await moi.locator(".mcard").get_by_role("button", name="Écrire un petit mot").click()
            await moi.locator(".mcard input[aria-label='Petit mot']").fill("Merci mon cœur !")
            await moi.locator(".mcard").get_by_role("button", name="Envoyer").click()
            await toast(lea, "« Merci mon cœur ! »")
            await lea.locator(".toast", has_text="« Merci mon cœur ! »").first.click()
            await expect(lea.get_by_test_id("their-reaction")).to_contain_text("Merci mon cœur !")
            await lea.locator(".mcard").get_by_role("button", name="Réagir 😍").click()
            await expect(moi.get_by_test_id("their-reaction")).to_contain_text("😍", timeout=8000)
            await moi.screenshot(path=str(SHOTS / "f3-reactions.png"))
            await moi.locator(".mcard .x").click(); await lea.locator(".mcard .x").click()

            step("La répétition s'arrête sur demande")
            await tab(moi, "Missions")
            await moi.get_by_role("tab", name=re.compile("En cours")).click()
            await moi.locator(".bsec", has_text="Chez Léa").locator(".brief", has_text="Rapporter du pain frais").click()
            await moi.locator(".mcard").get_by_role("button", name="Arrêter la répétition").click()
            await toast(moi, "Répétition arrêtée")
            await expect(moi.locator(".mcard .chips")).not_to_contain_text("Chaque semaine")
            await moi.locator(".mcard .x").click()

            step("Rendez-vous proposé depuis un bar de la carte, heure suggérée, accepté par Léa")
            await tab(moi, "Carte")
            await moi.evaluate("document.querySelector('.mapview .map')._map.jumpTo({center:[33.3655,35.1730], zoom:16})")
            await expect(moi.locator(".mapview .map")).to_have_attribute("data-places", re.compile(r"^[1-9]"), timeout=15000)
            await moi.wait_for_timeout(1200)
            pt = await moi.evaluate("(() => { const m = document.querySelector('.mapview .map')._map; const r = m.getContainer().getBoundingClientRect(); const q = m.project([33.3655,35.1735]); return {x: r.left + q.x, y: r.top + q.y}; })()")
            await moi.mouse.click(pt["x"], pt["y"])
            card = moi.locator(".placecard")
            await expect(card).to_contain_text("Bar Le Néon")
            await card.get_by_role("button", name=re.compile("Rendez-vous ici")).click()
            when = await moi.locator("#dwhen").input_value()
            assert re.search(r"T20:30$", when), when  # a bar: 20:30 suggested
            await moi.locator(".dateform input[aria-label='Petit mot']").fill("Un verre ce soir ?")
            await moi.screenshot(path=str(SHOTS / "f4-rdv.png"))
            await card.get_by_role("button", name="Envoyer la proposition").click()
            await toast(moi, "Proposition envoyée")
            await toast(lea, "te propose un rendez-vous")
            await lea.locator(".toast", has_text="te propose un rendez-vous").first.click()
            d = lea.get_by_test_id("date")
            await expect(d).to_contain_text("Bar Le Néon")
            await expect(d).to_contain_text("20:30")
            await expect(d).to_contain_text("« Un verre ce soir ? »")
            await d.get_by_role("button", name="J'accepte ✓").click()
            await expect(lea.locator(".pass.on")).to_contain_text("Rendez-vous accepté")
            await toast(moi, "a accepté")
            await tab(moi, "Brief")
            await expect(moi.get_by_test_id("date")).to_contain_text("C'est noté pour vous deux")
            await moi.get_by_test_id("date").get_by_role("button", name="Itinéraire").click()
            assert len(await moi.get_by_test_id("date").locator(".navapps a").all()) == 3
            await lea.screenshot(path=str(SHOTS / "f5-rdv-brief.png"))

            step("Défi du jour : je le relève en un geste, Moi valide, puis je peux aussi l'envoyer")
            ch = lea.locator(".challenge")
            mtok = await moi.evaluate("localStorage.dm_token"); ltok = await lea.evaluate("localStorage.dm_token")
            lea_id = api("GET", "/api/state", None, ltok)[1]["me"]["id"]
            await expect(ch).to_contain_text("Défi du jour")
            title = (await ch.locator("h3").inner_text()).strip()
            await expect(ch.get_by_role("button", name=re.compile("Le proposer"))).to_have_count(0)
            await ch.get_by_role("button", name="Je relève le défi").click()
            await expect(lea.locator("#mt")).to_have_count(0)  # no form to fill
            await toast(lea, "Défi relevé")
            await toast(moi, "relève le défi du jour")
            await tab(lea, "Brief")
            await expect(ch).to_contain_text("à toi de jouer")
            mid = next(m["id"] for m in api("GET", "/api/state", None, ltok)[1]["missions"] if m.get("challengeDay") and m["toUser"] == lea_id)
            assert api("POST", f"/api/missions/{mid}/done", {}, ltok)[0] == 200
            await expect(ch).to_contain_text("doit valider")
            assert api("POST", f"/api/missions/{mid}/validate", {}, mtok)[0] == 200
            await expect(ch).to_contain_text("Défi réussi 🎉")
            await lea.screenshot(path=str(SHOTS / "f6-defi.png"))
            await ch.get_by_role("button", name="ou l'envoyer à Moi").click()
            await toast(lea, "Défi envoyé")
            await expect(ch).to_contain_text("Aussi envoyé à Moi")
            assert any(m["title"].lower() == title.lower() and m["toUser"] != lea_id for m in api("GET", "/api/state", None, mtok)[1]["missions"])

            step("Saison du mois et nouveaux trophées")
            await tab(lea, "Progr")
            await expect(lea.get_by_test_id("season")).to_contain_text("2")  # the mission + the daily challenge
            await expect(lea.locator(".season")).to_contain_text("Saison de")
            names = await lea.locator(".ach b").all_inner_texts()
            for n in ("Champion de la semaine", "Champion du mois", "Rendez-vous galant", "Pile sur place", "Mots doux"):
                assert n in names, (n, names)
            await lea.screenshot(path=str(SHOTS / "f6-saison.png"), full_page=True)
            step("Photos de profil affichées telles quelles")
            await tab(moi, "duo")
            await moi.locator(".portrait.mine input[type=file]").set_input_files(str(Path(__file__).resolve().parent / "fixtures" / "lucas.jpg"))
            await expect(moi.locator(".portrait.mine .f-art img")).to_have_attribute("src", re.compile(r"^blob:"), timeout=10000)
            await moi.screenshot(path=str(SHOTS / "f7-duo.png"))
            ok = True
            await br.close()
    finally:
        srv.terminate()
    real = [e for e in errors if "Failed to load resource" not in e]
    print("erreurs :", real or "aucune")
    ok = ok and not real
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
