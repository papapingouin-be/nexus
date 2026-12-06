"""Référence indépendante de NEXUS : tokenizers (Rust) + onnxruntime (Python) + numpy.
Mêmes fichiers que ceux donnés au navigateur. Usage : ref_embed.py DOSSIER FICHIER_ONNX MAXLEN PREFIXE < textes (1/ligne)  → JSON"""
import sys, json, numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
d, w, maxlen, prefix = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4] if len(sys.argv) > 4 else ''
tok = Tokenizer.from_file(d + '/tokenizer.json'); tok.enable_truncation(maxlen); tok.no_padding()
sess = ort.InferenceSession(d + '/' + w); names = [i.name for i in sess.get_inputs()]
out = []
raw = sys.stdin.read()
texts = json.loads(raw) if raw.lstrip().startswith('[') else [l.strip() for l in raw.split('\n') if l.strip()]
for line in texts:
    e = tok.encode(prefix + line); ids = np.array([e.ids], np.int64); m = np.array([e.attention_mask], np.int64)
    feeds = {'input_ids': ids, 'attention_mask': m}
    if 'token_type_ids' in names: feeds['token_type_ids'] = np.zeros_like(ids)
    H = sess.run(None, feeds)[0][0]
    p = (H * m[0][:, None]).sum(0) / max(m.sum(), 1e-9); v = p / np.linalg.norm(p)
    out.append({'text': line, 'ids': e.ids, 'vec': v.astype(float).tolist(), 'normPre': float(np.linalg.norm(p))})
print(json.dumps(out))
