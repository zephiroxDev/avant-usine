"""Livraison 27.0 : notes publiques, manifeste d'affiches, versions, chaînes de compilation. Relançable sans doublon."""
import json, pathlib, re, shutil
R = pathlib.Path(__file__).resolve().parents[3]; D = pathlib.Path(__file__).parent
V, W, A, CODE, TITLE, DATE = '27.0', '0.17.0', '0.10.0', 36, 'Comme du verre.', '24 décembre 2026'
OV, OW, OA = '26.5.2', '0.16.2', '0.9.2'
pts = [l.strip() for l in (D / 'points.txt').read_text('utf8').splitlines() if l.strip()]
def rd(p): return (R / p).read_bytes().decode('utf8')
def wr(p, t): (R / p).write_bytes(t.encode('utf8'))
labels = {'web-pc': V, 'web-mobile': V, 'desktop-pc': f'{V} · Windows {W}', 'android': f'{V} · Android {A}'}
for p in ['histories-17v01.js', 'work/experience-integration/histories-17v01.js']:
    s = rd(p)
    for k, l in labels.items():
        n = f'"{k}": ['; assert s.count(n) == 1, (p, k)
        i = s.index(n) + len(n); e = json.dumps([l, DATE, TITLE, pts], ensure_ascii=False)
        s = re.sub(r'(?<=' + re.escape(n) + r')\["' + re.escape(l) + r'", .*?\]\], ', '', s, count=1)
        s = s[:i] + e + ', ' + s[i:]
    wr(p, s)
body = '\n'.join('- ' + x for x in pts) + '\n'
wr('work/desktop-app/NOTES-27.0.md', f'# {V} · Windows {W} — {TITLE}\n\n{body}')
wr(f'work/android-app/NOTES-{A}.md', f'# {V} · Android {A} — {TITLE}\n\n{body}')
for p, l in [('work/desktop-app/patch-notes.json', labels['desktop-pc']), ('work/android-app/patch-notes.json', labels['android'])]:
    s = [x for x in json.loads(rd(p)) if x[0] != l]
    wr(p, json.dumps([[l, DATE, TITLE, pts]] + s, ensure_ascii=False, indent=2) + '\n')
m = 'work/experience-integration/promo-manifest.json'; j = json.loads(rd(m)); n = '27v00'
j['images'] = [{'id': n, 'patch': V, 'image': f'promo-{n}-public.png', 'original': f'promo-{n}-public.png', 'video': f'promo-{n}-public.mp4', 'animation': f'promo-{n}-public.mp4', 'title': TITLE, 'platforms': ['web-pc', 'web-mobile', 'desktop-pc', 'android'], 'filename': f'{V} image.png', 'videoFilename': f'{V} video.mp4'}] + [x for x in j['images'] if x['id'] != n]
wr(m, json.dumps(j, ensure_ascii=False, indent=2) + '\n')
def sub(p, pairs):
    s = rd(p)
    for a, b in pairs:
        if b in s: continue
        assert s.count(a) == 1, (p, a); s = s.replace(a, b)
    wr(p, s)
sub('work/desktop-app/release.json', [(f'"releaseId": "{OV}"', f'"releaseId": "{V}"'), (f'"desktopVersion": "{OW}"', f'"desktopVersion": "{W}"')])
sub('work/desktop-app/package.json', [(f'"version": "{OW}"', f'"version": "{W}"')])
sub('work/android-app/release.json', [(f'"version": "{OA}"', f'"version": "{A}"'), ('"versionCode": 35', f'"versionCode": {CODE}'), (f'"releaseId": "{OV}"', f'"releaseId": "{V}"')])
for p in ['.github/workflows/v26-5-2-validation.yml', '.github/workflows/v26-5-2-promote.yml', '.github/workflows/android-26-5-2-build.yml', '.github/scripts/promote-v26-5-2.py']:
    s = rd(p).replace('26-5-2', '27-0').replace(OV, V).replace(OW, W).replace(OA, A).replace(' (27.0 : vidéo Mon année, trophées, Atelier)', '')
    s = re.sub(r'# Déclenchée.*gh absent.*\n', '', s)
    wr(p.replace('26-5-2', '27-0'), s)
print('ok')
