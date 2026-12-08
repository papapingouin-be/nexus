#!/usr/bin/env python3
"""Génère test-chargement.html : un fichier autonome qui charge chaque modèle un par un
avec les mêmes fonctions de worker que NEXUS (copiées telles quelles depuis les sources)."""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'test-chargement.html'
TEMPLATE = ROOT / 'build' / 'test-chargement.template.html'

def extract(path, name):
    """Le corps d'une fonction de premier niveau se termine par une ligne « } » en colonne 0 (sources formatées)."""
    src = (ROOT / path).read_text(encoding='utf-8')
    start = src.index('function ' + name + '() {')
    m = re.compile(r'^\}$', re.M).search(src, start)
    if not m: sys.exit('fin de fonction introuvable : ' + name)
    return src[start:m.end()]

llm = extract('src/js/04-worker-inference.js', 'nexusWorker')
spec = extract('src/js/37-modeles-specialises.js', 'nexusSpecWorker')
html = TEMPLATE.read_text(encoding='utf-8')
html = html.replace('__SRC_LLM__', json.dumps(llm)).replace('__SRC_SPEC__', json.dumps(spec))
OUT.write_text(html, encoding='utf-8')
print('OK', OUT, len(html), 'octets')
