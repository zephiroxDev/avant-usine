"""Versions légères des pochettes animées officielles. Usage : python3 work/refonte-26/apercus.py  (lit la liste publique, fabrique celles qui manquent, complète v26/js/data/apercus.js)."""
import json, pathlib, re, subprocess, tempfile, urllib.request
R = pathlib.Path(__file__).resolve().parents[2]; D = R / 'v26/js/data/apercus.js'
api = (R / 'v26/js/core/api.js').read_text('utf8') + ''.join(p.read_text('utf8') for p in (R / 'v26/js/core').glob('config.js'))
url, key = re.search(r"url: '(https://[^']+)'", api)[1], re.search(r"key: '([^']+)'", api)[1]
q = urllib.request.Request(url + '/rest/v1/rpc/au_album_covers_28', b'{"p_action":"list"}', {'apikey': key, 'content-type': 'application/json', 'origin': 'https://zephiroxdev.github.io'})
rows = json.load(urllib.request.urlopen(q, timeout=30)); s = D.read_text('utf8')
for slug, r in rows.items():
    m = r.get('motion') or ''
    if not re.search(r'\.(mp4|webm)$', m, re.I) or f"'{m}'" in s: continue
    assert re.fullmatch(r'[a-z0-9-]+', slug) and "'" not in m
    name = f'apercu-{slug}.mp4'
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['curl', '-sfL', '-m', '300', '-o', t + '/a', m], check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t + '/a', '-an', '-vf', 'crop=min(iw\\,ih):min(iw\\,ih),scale=540:540:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '26', '-g', '60', '-movflags', '+faststart', str(R / 'v26/covers' / name)], check=True)
    s = s.replace('\n};', f"\n  '{m}': '{name}',\n}};", 1); print('fait', name)
D.write_text(s, 'utf8'); print('ok')
