"""Livraison 27.2 (site et applis) : versions, note courte et chaînes de compilation. Relançable sans doublon.
Plus de Patch Notes publiques (26 décembre 2026) : seules les notes internes des paquets, exigées par les scripts, sont remplies."""
import json, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
V, W, A, CODE, DATE = '27.2', '0.19.0', '0.12.0', 41, '31 décembre 2026'
OV, OW, OA, OC = '27.1.3', '0.18.3', '0.11.3', 40
TITLE = 'Plus de lumière.'
pts = ['Surlignage des paroles plus lumineux et plus net, surtout sur les featurings.', 'Titres bonus en bas de chaque album officiel, que tu peux proposer.', 'Les musiques importées affichent tout de suite leur nouvelle synchronisation.', 'Atelier : rouvre un morceau synchronisé et refais seulement les phrases ratées.']
def rd(p): return (R / p).read_bytes().decode('utf8')
def wr(p, t): (R / p).write_bytes(t.encode('utf8'))
body = '\n'.join('- ' + x for x in pts) + '\n'
wr(f'work/desktop-app/NOTES-{V}.md', f'# {V} · Windows {W}\n\n{body}'); wr(f'work/android-app/NOTES-{A}.md', f'# {V} · Android {A}\n\n{body}')
for p, l in [('work/desktop-app/patch-notes.json', f'{V} · Windows {W}'), ('work/android-app/patch-notes.json', f'{V} · Android {A}')]:
    wr(p, json.dumps([[l, DATE, TITLE, pts]] + [x for x in json.loads(rd(p)) if x[0] != l], ensure_ascii=False, indent=2) + '\n')
def sub(p, pairs):
    s = rd(p)
    for a, b in pairs:
        if b in s: continue
        assert s.count(a) == 1, (p, a); s = s.replace(a, b)
    wr(p, s)
sub('work/desktop-app/release.json', [(f'"releaseId": "{OV}"', f'"releaseId": "{V}"'), (f'"desktopVersion": "{OW}"', f'"desktopVersion": "{W}"')])
sub('work/desktop-app/package.json', [(f'"version": "{OW}"', f'"version": "{W}"')])
sub('work/android-app/release.json', [(f'"version": "{OA}"', f'"version": "{A}"'), (f'"versionCode": {OC}', f'"versionCode": {CODE}'), (f'"releaseId": "{OV}"', f'"releaseId": "{V}"')])
for p in ['.github/workflows/v27-1-3-validation.yml', '.github/workflows/v27-1-3-promote.yml', '.github/workflows/android-27-1-3-build.yml', '.github/scripts/promote-v27-1-3.py']:
    wr(p.replace('27-1-3', '27-2'), rd(p).replace('27-1-3', '27-2').replace(OV, V).replace(OW, W).replace(OA, A))
print('ok')
