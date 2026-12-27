# Spinning a companion with the finger keeps the same companion (no swipe to the next) and is not a cuddle.
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT=3996; URL=f"http://localhost:{PORT}"
def api(m,p,b=None,t=None):
    r=urllib.request.Request(URL+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers={"content-type":"application/json",**({"authorization":f"Bearer {t}"} if t else {})})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"{}")
env={**os.environ,"PORT":str(PORT),"PGLITE_DIR":tempfile.mkdtemp(),"JWT_SECRET":"t","DATABASE_URL":"","WEATHER_URL":"off","ART_AUTOGEN":"0"}
TOUCH="""(a)=>{const el=document.querySelector(a.sel);const mk=(type,x)=>{const t=new Touch({identifier:1,target:el,clientX:x,clientY:a.y});el.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[t],changedTouches:[t]}))};mk('touchstart',a.x0);mk('touchmove',(a.x0+a.x1)/2);mk('touchend',a.x1)}"""
async def drag(p, sel, x0, x1, y):
    await p.evaluate(TOUCH, {"sel": sel+" canvas", "x0": x0, "x1": x1, "y": y})
    await p.mouse.move(x0, y); await p.mouse.down()
    for k in range(1, 11): await p.mouse.move(x0+(x1-x0)*k/10, y); await p.wait_for_timeout(30)
    await p.mouse.up()
async def main():
    srv=subprocess.Popen(["node","server/index.js"],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    ok=True
    try:
        for _ in range(120):
            try: urllib.request.urlopen(URL+"/api/health"); break
            except Exception: time.sleep(0.25)
        t=api("POST","/api/auth/register",{"email":"g@demo.fr","name":"Deuj","password":"motdepasse1","birthYear":1994})["token"]
        async with async_playwright() as pw:
            br=await pw.chromium.launch(executable_path=os.environ.get("CHROME"),args=["--no-sandbox"])
            c=await br.new_context(viewport={"width":390,"height":844},has_touch=True,locale="fr-FR")
            await mock_ofm(c); await c.add_init_script(f"localStorage.setItem('dm_token','{t}');localStorage.setItem('loove_test_nowelcome','1');localStorage.setItem('loove_test_nogift','1')")
            p=await c.new_page(); reqs=[]; p.on("request", lambda r: reqs.append(r.url) if "/act" in r.url else None)
            await p.goto(URL); await p.wait_for_timeout(1500); await p.locator(".tabs .nav-pet").click(); await p.wait_for_timeout(3000)
            n0=await p.locator(".ad-card h2, .ad-card .ad-title, .ad-card b").first.inner_text()
            box=await p.locator(".ad-stage").bounding_box()
            await drag(p,".ad-stage", box["x"]+60, box["x"]+box["width"]-40, box["y"]+box["height"]/2); await p.wait_for_timeout(800)
            n1=await p.locator(".ad-card h2, .ad-card .ad-title, .ad-card b").first.inner_text()
            tab=await p.evaluate("document.querySelector('.tabs .on, .tabs [aria-current=page]')?.textContent||''")
            print("carrousel: avant", n0, "| après", n1, "| onglet", tab.strip()[:20]); ok &= n0==n1
            await p.locator(".ad-name").fill("Braisou"); await p.get_by_test_id("adopt-go").click(); await p.wait_for_timeout(2500)
            for i in range(3): await p.get_by_test_id("pet-warm").click(); await p.wait_for_timeout(1300)
            await p.wait_for_timeout(3000); reqs.clear()
            box=await p.locator(".pet-stage").bounding_box()
            await drag(p,".pet-stage", box["x"]+60, box["x"]+box["width"]-40, box["y"]+box["height"]/2); await p.wait_for_timeout(1500)
            still=await p.locator(".pet-stage").count()
            print("pièce: requêtes après glissé", reqs, "| toujours sur le compagnon", still); ok &= (not reqs) and still==1
            await br.close()
    finally: srv.terminate()
    print("OK" if ok else "ÉCHEC"); sys.exit(0 if ok else 1)
asyncio.run(main())
