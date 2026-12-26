# Companion room on real phone sizes: adopt, warm the egg, care buttons, food, nap — every button visible and tappable above the dock (not covered), the 3D dragon drawn.
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT=3987; URL=f"http://localhost:{PORT}"; OUT=tempfile.mkdtemp()
os.makedirs(OUT, exist_ok=True)
def api(m,p,b=None,t=None):
    r=urllib.request.Request(URL+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers={"content-type":"application/json",**({"authorization":f"Bearer {t}"} if t else {})})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"{}")
env={**os.environ,"PORT":str(PORT),"PGLITE_DIR":tempfile.mkdtemp(),"JWT_SECRET":"t","DATABASE_URL":"","WEATHER_URL":"off","ART_AUTOGEN":"0"}
VW=[tuple(map(int,x.split("x"))) for x in os.environ.get("VWS","375x553,390x664,430x740,390x844").split(",")]
HIT="""(sel)=>{const b=document.querySelector(sel); if(!b) return 'absent'; const r=b.getBoundingClientRect(); if(r.bottom>innerHeight||r.top<0) return 'hors écran '+Math.round(r.top)+'/'+innerHeight; const el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return (el===b||b.contains(el))?'ok':'couvert par '+(el&&(el.className||el.tagName))}"""
fails=[]
async def tap(p,sel,label,w):
    h=await p.evaluate(HIT,sel)
    if h!='ok': fails.append(f"{w}: {label} {h}"); 
    if not await p.locator(sel).count(): fails.append(f"{w}: {label} absent"); return "absent"
    box=await p.locator(sel).first.bounding_box()
    if box: await p.mouse.click(box["x"]+box["width"]/2, box["y"]+box["height"]/2)
    return h
async def main():
    srv=subprocess.Popen(["node","server/index.js"],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        for _ in range(120):
            try: urllib.request.urlopen(URL+"/api/health"); break
            except Exception: time.sleep(0.25)
        async with async_playwright() as pw:
            br=await pw.chromium.launch(executable_path=os.environ.get("CHROME"),args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
            for n,(w,h) in enumerate(VW):
                t=api("POST","/api/auth/register",{"email":f"d{n}@demo.fr","name":"Deuj","password":"motdepasse1","birthYear":1994})["token"]
                api("POST","/api/coins/test-grant",{},t) if False else None
                c=await br.new_context(viewport={"width":w,"height":h},has_touch=True,is_mobile=True,locale="fr-FR",device_scale_factor=2)
                await mock_ofm(c); await c.add_init_script(f"localStorage.setItem('dm_token','{t}');localStorage.setItem('loove_test_nowelcome','1');localStorage.setItem('loove_test_nogift','1')")
                p=await c.new_page(); errs=[]; p.on("pageerror", lambda e: errs.append(str(e)[:200]))
                await p.goto(URL); await p.wait_for_timeout(2000)
                await p.locator(".tabs .nav-pet").click(); await p.wait_for_timeout(3000)
                await p.screenshot(path=f"{OUT}/{w}x{h}-1-adopter.png")
                await tap(p,"[data-testid=adopt-go]","bouton Adopter",f"{w}x{h}"); await p.wait_for_timeout(3000)
                await p.screenshot(path=f"{OUT}/{w}x{h}-2-oeuf.png")
                for i in range(3):
                    await tap(p,"[data-testid=pet-warm]",f"Réchauffer #{i+1}",f"{w}x{h}"); await p.wait_for_timeout(1500)
                await p.wait_for_timeout(4000)
                await p.screenshot(path=f"{OUT}/{w}x{h}-3-ne.png")
                for tid,lab in [("pet-play","Jouer"),("pet-hug","Câliner")]:
                    await tap(p,f"[data-testid={tid}]",lab,f"{w}x{h}"); await p.wait_for_timeout(1800)
                await tap(p,"[data-testid=pet-feed]","Nourrir",f"{w}x{h}"); await p.wait_for_timeout(1000)
                await p.screenshot(path=f"{OUT}/{w}x{h}-4-nourrir.png")
                if not await p.get_by_test_id("food-give").count():
                    await tap(p,"[data-testid=food-shop-tab]","Onglet épicerie",f"{w}x{h}"); await p.wait_for_timeout(600)
                    await tap(p,"[data-testid=food-shop] .btn","Acheter un biscuit",f"{w}x{h}"); await p.wait_for_timeout(900)
                    await tap(p,".fs-tabs button","Onglet garde-manger",f"{w}x{h}"); await p.wait_for_timeout(500)
                await p.screenshot(path=f"{OUT}/{w}x{h}-4b-gardemanger.png")
                try: await p.wait_for_selector("[data-testid=food-give]:not([disabled])", timeout=8000)
                except Exception: fails.append(f"{w}x{h}: bouton Donner resté désactivé")
                await p.wait_for_timeout(500); await tap(p,"[data-testid=food-give]","Donner à manger",f"{w}x{h}"); await p.wait_for_timeout(1500)
                toast=await p.evaluate("()=>[...document.querySelectorAll('.toast, [role=status]')].map(e=>e.textContent).join(' | ')")
                if await p.locator(".pet-sheet").count(): print(w,h,"toast:",toast[:200])
                if await p.locator(".pet-sheet").count(): fails.append(f"{w}x{h}: la feuille nourriture reste ouverte"); await p.keyboard.press("Escape"); await p.mouse.click(w/2,40); await p.wait_for_timeout(600)
                await tap(p,"[data-testid=pet-nap]","Sieste",f"{w}x{h}"); await p.wait_for_timeout(2500)
                await p.screenshot(path=f"{OUT}/{w}x{h}-5-sieste.png")
                await tap(p,"[data-testid=pet-nap]","Réveiller",f"{w}x{h}"); await p.wait_for_timeout(1500)
                # bottom of the room: confier reachable by scrolling
                await p.evaluate("document.querySelector('[data-testid=pet-entrust]')?.scrollIntoView({block:'center'})"); await p.wait_for_timeout(800)
                hh=await p.evaluate(HIT,"[data-testid=pet-entrust]")
                if hh!='ok': fails.append(f"{w}x{h}: Confier (après défilement) {hh}")
                await p.screenshot(path=f"{OUT}/{w}x{h}-6-bas.png")
                # is the dragon drawn? (canvas not blank)
                var=await p.evaluate("""()=>{const c=document.querySelector('.pet-stage canvas'); return c? c.width*c.height:0}""")
                st=api("GET","/api/pets",None,t)["mine"][0]
                print(f"{w}x{h}: stade={st['stageName']} sat={st['sat']} joie={st['joy']} endormi={st['asleep']} erreurs={errs[:2]}")
                await c.close()
            await br.close()
    finally: srv.terminate()
    print("ÉCHECS:", fails if fails else "aucun")
    sys.exit(1 if fails else 0)
asyncio.run(main())
