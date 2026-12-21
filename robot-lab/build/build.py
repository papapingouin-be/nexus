#!/usr/bin/env python3
"""Atelier robot 1.0 : assemble src/ en un fichier HTML autonome dans dist/.
Les quatre blocs (style, moteur, visualiseur 3D, application) sont remplacés à leur place dans index.html.
Aucune ressource externe : le fichier s'ouvre directement dans le navigateur."""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
DIST = ROOT.parent / 'dist'   # dist/ du dépôt : le fichier autonome y est livré
OUT = DIST / 'robot-lab-atelier-v1.0.html'
BLOCKS = {'STYLE': 'style.css', 'ENGINE': 'engine.js', 'VIEWER': 'viewer.js', 'APP': 'app.js'}

def main():
    html = (SRC / 'index.html').read_text(encoding='utf-8')
    for tok, name in BLOCKS.items():
        marker = '@@' + tok + '@@'
        if html.count(marker) != 1:
            sys.exit('marqueur ' + marker + ' attendu une fois')
        html = html.replace(marker, (SRC / name).read_text(encoding='utf-8'))
    if '@@' in html:
        sys.exit('marqueur non remplacé')
    DIST.mkdir(exist_ok=True)
    OUT.write_text(html, encoding='utf-8', newline='')
    print('OK', OUT, len(html.encode('utf-8')), 'octets')

if __name__ == '__main__':
    main()
