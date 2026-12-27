"""Painting (already cut out, RGBA) -> textured GLB with Stable Fast 3D, on CPU, in under ~5 GB of memory:
the network is built empty ('meta') and each weight is read straight into place, one at a time."""
import sys, os, gc, torch
sys.path.insert(0, '/home/claude/sf3d/repo')
from PIL import Image
from omegaconf import OmegaConf
from safetensors import safe_open
import sf3d.models.tokenizers.image as tokimg
from sf3d.models.tokenizers.dinov2 import Dinov2Model, Dinov2Config
from sf3d.system import SF3D
from sf3d.utils import resize_foreground
torch.set_num_threads(2)
# DINOv2 and CLIP are only their shape here: their weights are inside model.safetensors (no extra download)
Dinov2Model.from_pretrained = classmethod(lambda cls, name, **k: cls(Dinov2Config.from_pretrained(name)))
import open_clip
_cm = open_clip.create_model_and_transforms
open_clip.create_model_and_transforms = lambda name, pretrained=None, **k: _cm(name, pretrained=None, device=torch.device('meta'), **k)
W = '/home/claude/sf3d/weights'
cfg = OmegaConf.load(f'{W}/config.yaml'); OmegaConf.resolve(cfg)
# query the surface grid in slices instead of all ~4 million points at once (that ran out of memory here)
from sf3d.models.utils import scale_tensor
def triplane_to_meshes(self, triplanes):
    """The surface: density sampled on a regular grid (in slices) and marching cubes, instead of the
    marching-tetrahedra helper, which needed more memory than this machine has."""
    import numpy as np
    from skimage.measure import marching_cubes
    from sf3d.models.mesh import Mesh
    for nm in ['image_estimator', 'global_estimator', 'post_processor', 'tokenizer']:
        m = getattr(self, nm, None)
        if m is not None:
            for p in m.parameters(): p.data = torch.empty(0)
    gc.collect(); ctypes.CDLL('libc.so.6').malloc_trim(0)
    R = int(os.environ.get('GRID', 200))
    lo, hi = self.bbox[0].float(), self.bbox[1].float()
    axis = [torch.linspace(float(lo[d]), float(hi[d]), R) for d in range(3)]
    meshes = []
    for i in range(triplanes.shape[0]):
        tp = triplanes[i]
        vol = np.empty((R, R, R), np.float32)
        for xi in range(R):
            yy, zz = torch.meshgrid(axis[1], axis[2], indexing='ij')
            pts = torch.stack([torch.full_like(yy, float(axis[0][xi])), yy, zz], -1).reshape(-1, 3)
            d = self.decoder(self.query_triplane(pts, tp), include=['density'])['density']
            vol[xi] = (d.reshape(R, R) - self.cfg.isosurface_threshold).numpy()
        v, f, _, _ = marching_cubes(vol, 0.0)
        v = torch.from_numpy(v.copy()).float() / (R - 1) * (hi - lo) + lo
        f = torch.from_numpy(f.copy()).long()
        # faces must face outwards
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        nrm = torch.cross(b - a, c - a, dim=-1); cen = (a + b + c) / 3 - v.mean(0)
        if (nrm * cen).sum() < 0: f = f[:, [0, 2, 1]]
        meshes.append(Mesh(v_pos=v, t_pos_idx=f))
        print('surface', v.shape[0], 'points', f.shape[0], 'faces', flush=True)
    return meshes
SF3D.triplane_to_meshes = triplane_to_meshes
with torch.device('meta'):
    model = SF3D(cfg)  # built empty: no memory until each real weight is put in place
with safe_open(f'{W}/model.safetensors', framework='pt') as f:
    for k in f.keys():
        t = f.get_tensor(k)
        if k.startswith(('image_tokenizer.', 'backbone.')): t = t.to(torch.bfloat16)
        model.load_state_dict({k: t}, strict=False, assign=True); del t
# anything not in the file (buffers built at init) is rebuilt on the CPU
# the few constants that are computed rather than stored: rebuild them for real
h = model.isosurface_helper
model.isosurface_helper = type(h)(h.resolution, h.tets_path)
tk = model.image_tokenizer
tk.image_mean = torch.as_tensor([0.485, 0.456, 0.406]).reshape(1, 1, 3, 1, 1)
tk.image_std = torch.as_tensor([0.229, 0.224, 0.225]).reshape(1, 1, 3, 1, 1)
clip = model.image_estimator.model
L = clip.attn_mask.shape[-1]; clip.attn_mask = torch.empty(L, L).fill_(float('-inf')).triu_(1)  # the text model's causal mask (unused for images)
left = [n for n, p in list(model.named_parameters()) + list(model.named_buffers()) if p.is_meta]
print('still empty:', left[:20], len(left), flush=True)
model.eval(); gc.collect()
# the two big transformers run in bfloat16 (half the memory): inputs in, outputs back to float32
def _cast(x, dt):
    if torch.is_tensor(x) and x.is_floating_point(): return x.to(dt)
    if isinstance(x, (list, tuple)): return type(x)(_cast(v, dt) for v in x)
    if isinstance(x, dict): return {k: _cast(v, dt) for k, v in x.items()}
    return x
def _half(mod):
    mod.to(torch.bfloat16); fwd = mod.forward
    def forward(*a, **k):
        return _cast(fwd(*_cast(a, torch.bfloat16), **_cast(k, torch.bfloat16)), torch.float32)
    mod.forward = forward
for nm in ['image_tokenizer', 'backbone']:
    _half(getattr(model, nm))
gc.collect()
import ctypes
ctypes.CDLL('libc.so.6').malloc_trim(0)  # give the freed float32 copies back to the system
print('loaded', 'params MB', sum(p.numel()*p.element_size() for p in model.parameters())//2**20, 'RSS MB', int(open('/proc/self/status').read().split('VmRSS:')[1].split()[0])//1024, flush=True)
import threading, resource, time as _t
def _rss():
    while True:
        print('RSS MB', open('/proc/self/status').read().split('VmRSS:')[1].split()[0] and int(open('/proc/self/status').read().split('VmRSS:')[1].split()[0])//1024, flush=True); _t.sleep(0.3)
if os.environ.get('MEMLOG'): threading.Thread(target=_rss, daemon=True).start()
# once the image is turned into its 3D code, the two big transformers are done: free them before building the mesh
_gsc = SF3D.get_scene_codes
def get_scene_codes(self, batch):
    r = _gsc(self, batch)
    for nm in ['image_tokenizer', 'backbone']:
        m = getattr(self, nm)
        for p in m.parameters(): p.data = torch.empty(0)
    gc.collect(); ctypes.CDLL('libc.so.6').malloc_trim(0)
    return r
SF3D.get_scene_codes = get_scene_codes
for meth in ['get_scene_codes', 'triplane_to_meshes', 'generate_mesh', 'prepare_image']:
    f0 = getattr(SF3D, meth)
    def wrap(*a, _f=f0, _n=meth, **k):
        print('>>', _n, flush=True); r = _f(*a, **k); print('<<', _n, flush=True); return r
    setattr(SF3D, meth, wrap)
for pair in sys.argv[1:]:
    src, out = pair.split(':')
    im = resize_foreground(Image.open(src).convert('RGBA'), 0.85)
    with torch.no_grad():
        mesh, _ = model.run_image([im], bake_resolution=int(os.environ.get('BAKE', 2048)), remesh='none', vertex_count=-1)
    mesh.export(out, include_normals=True); print('ok', out, flush=True)
