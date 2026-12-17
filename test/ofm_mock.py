"""Stands in for tiles.openfreemap.org in browser tests (the test machine has no internet):
the real Positron style, a TileJSON, and the vector tiles made by make_vtiles.mjs.
Labels are left out here only because their fonts are online-only."""
import json, re
from pathlib import Path

HERE = Path(__file__).resolve().parent
_style = json.loads((HERE / "ofm" / "positron.json").read_text().replace("__TILEJSON_DOMAIN__", "tiles.openfreemap.org"))
_style["layers"] = [l for l in _style["layers"] if l["type"] != "symbol"]
_style.pop("glyphs", None); _style.pop("sprite", None)
STYLE = json.dumps(_style)
TILEJSON = json.dumps({"tilejson": "3.0.0", "tiles": ["https://tiles.openfreemap.org/mock/{z}/{x}/{y}.pbf"], "minzoom": 0, "maxzoom": 14})
CORS = {"access-control-allow-origin": "*"}
REQUESTS = []

async def mock_ofm(ctx, mood_banner=False, match=False):
    if not mood_banner:  # other screens' tests: no daily mood card in the way
        await ctx.add_init_script("localStorage.setItem('loove_test_nomood', '1')")
    await ctx.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
    if not match:
        await ctx.add_init_script("localStorage.setItem('loove_test_nomatch', '1')")
    async def handle(route):
        url = route.request.url
        REQUESTS.append(url)
        if "/styles/" in url:
            return await route.fulfill(body=STYLE, content_type="application/json", headers=CORS)
        if url.rstrip("/").endswith("/planet"):
            return await route.fulfill(body=TILEJSON, content_type="application/json", headers=CORS)
        m = re.search(r"/mock/(\d+)/(\d+)/(\d+)\.pbf", url)
        if m:
            f = HERE / "vtiles" / m[1] / m[2] / f"{m[3]}.pbf"
            if f.exists():
                return await route.fulfill(body=f.read_bytes(), content_type="application/x-protobuf", headers=CORS)
            return await route.fulfill(status=204, headers=CORS)
        await route.fulfill(status=404, headers=CORS)
    await ctx.route(re.compile(r"tiles\.openfreemap\.org"), handle)
