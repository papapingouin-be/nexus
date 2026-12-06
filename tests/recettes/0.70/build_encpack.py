"""PACK DE TEST ENCODEUR pour la recette NEXUS (aucun lien avec E5 ni MiniLM).
Encodeur de type BERT miniature à POIDS ALÉATOIRES, écrit directement en ONNX
(embeddings mot+position+type, LayerNorm, L blocs attention bidirectionnelle + FFN GELU),
sortie last_hidden_state, et tokenizer Unigram/Metaspace avec la classe XLMRobertaTokenizer
(même famille que le tokenizer de multilingual-e5-small) : <s> … </s>.
Usage : build_encpack.py DOSSIER"""
import json, os, sys
import numpy as np, onnx
from onnx import helper as h, TensorProto as TP, numpy_helper as nh
from tokenizers import Tokenizer, models, trainers, pre_tokenizers, decoders, processors, normalizers
out = sys.argv[1]; os.makedirs(os.path.join(out, 'onnx'), exist_ok=True)
corpus = ["query: how does a relay work", "passage: A relay is an electrically operated switch.",
          "Un relais est un interrupteur commandé électriquement.", "Le chat dort sur le canapé.",
          "The greenhouse is watered every morning at six.", "La serre est arrosée chaque matin à six heures.",
          "Paris est la capitale de la France.", "Station Borealis has twelve staff members."] * 40
tok = Tokenizer(models.Unigram())
tok.normalizer = normalizers.NFKC()
tok.pre_tokenizer = pre_tokenizers.Metaspace()
tok.decoder = decoders.Metaspace()
tr = trainers.UnigramTrainer(vocab_size=300, special_tokens=["<s>", "<pad>", "</s>", "<unk>"], unk_token="<unk>")
tok.train_from_iterator(corpus, tr)
bos, eos = tok.token_to_id("<s>"), tok.token_to_id("</s>")
tok.post_processor = processors.TemplateProcessing(single="<s> $A </s>", pair="<s> $A </s> </s> $B </s>", special_tokens=[("<s>", bos), ("</s>", eos)])
tok.save(os.path.join(out, "tokenizer.json"))
V = tok.get_vocab_size()
json.dump({"tokenizer_class": "XLMRobertaTokenizer", "bos_token": "<s>", "eos_token": "</s>", "cls_token": "<s>", "sep_token": "</s>",
           "pad_token": "<pad>", "unk_token": "<unk>", "mask_token": "<unk>", "model_max_length": 512, "_nexus_note": "PACK DE TEST"},
          open(os.path.join(out, "tokenizer_config.json"), "w"), indent=1)
d, L, H, I, P = 32, 2, 2, 64, 512; Dh = d // H
json.dump({"architectures": ["BertModel"], "model_type": "bert", "hidden_size": d, "num_hidden_layers": L, "num_attention_heads": H,
           "intermediate_size": I, "vocab_size": V, "max_position_embeddings": P, "type_vocab_size": 2, "layer_norm_eps": 1e-12,
           "pad_token_id": tok.token_to_id("<pad>"), "_nexus_note": "PACK DE TEST NEXUS - encodeur a poids aleatoires - pas E5"},
          open(os.path.join(out, "config.json"), "w"), indent=1)
rng = np.random.default_rng(7); inits, nodes = [], []
def W(name, shape, std=0.3): inits.append(nh.from_array((rng.standard_normal(shape) * std).astype(np.float32), name)); return name
def C(name, arr, dt=np.float32): inits.append(nh.from_array(np.array(arr, dtype=dt), name)); return name
k = [0]
def N(op, ins, out=None, **kw):
    k[0] += 1; o = out or f"{op.lower()}_{k[0]}"; nodes.append(h.make_node(op, ins, [o], **kw)); return o
C("one", 1.0); C("half", 0.5); C("rs2", 1 / np.sqrt(2)); C("neg", -1e9); C("scale", 1 / np.sqrt(Dh))
C("i0", 0, np.int64); C("i1", 1, np.int64); C("ax12", [1, 2], np.int64)
C("shp_h", [0, 0, H, Dh], np.int64); C("shp_m", [0, 0, d], np.int64)
def LN(x, n): return N("LayerNormalization", [x, W(n + "_g", (d,), 0.1), W(n + "_b", (d,), 0.1)], epsilon=1e-12, axis=-1)
T = N("Gather", [N("Shape", ["input_ids"]), "i1"], axis=0)
pos = N("Range", ["i0", T, "i1"])
x = N("Add", [N("Add", [N("Gather", [W("wemb", (V, d)), "input_ids"]), N("Gather", [W("pemb", (P, d)), pos])]), N("Gather", [W("temb", (2, d)), "token_type_ids"])])
x = LN(x, "eln")
m = N("Cast", ["attention_mask"], to=TP.FLOAT)
bias = N("Unsqueeze", [N("Mul", [N("Sub", ["one", m]), "neg"]), "ax12"])
def heads(t): return N("Transpose", [N("Reshape", [t, "shp_h"])], perm=[0, 2, 1, 3])
for l in range(L):
    def lin(t, n, i, o): return N("Add", [N("MatMul", [t, W(f"{n}{l}_w", (i, o))]), W(f"{n}{l}_b", (o,), 0.05)])
    q, kk, v = heads(lin(x, "q", d, d)), heads(lin(x, "k", d, d)), heads(lin(x, "v", d, d))
    s = N("Add", [N("Mul", [N("MatMul", [q, N("Transpose", [kk], perm=[0, 1, 3, 2])]), "scale"]), bias])
    ctx = N("Reshape", [N("Transpose", [N("MatMul", [N("Softmax", [s], axis=-1), v])], perm=[0, 2, 1, 3]), "shp_m"])
    x = LN(N("Add", [lin(ctx, "o", d, d), x]), f"ln1_{l}")
    u = lin(x, "f1", d, I); g = N("Mul", [N("Mul", [u, "half"]), N("Add", ["one", N("Erf", [N("Mul", [u, "rs2"])])])])
    x = LN(N("Add", [lin(g, "f2", I, d), x]), f"ln2_{l}")
N("Identity", [x], "last_hidden_state")
ii = [h.make_tensor_value_info(n, TP.INT64, ["batch_size", "sequence_length"]) for n in ("input_ids", "attention_mask", "token_type_ids")]
oo = [h.make_tensor_value_info("last_hidden_state", TP.FLOAT, ["batch_size", "sequence_length", d])]
mdl = h.make_model(h.make_graph(nodes, "nexus_test_encoder", ii, oo, inits), opset_imports=[h.make_opsetid("", 17)]); mdl.ir_version = 8
onnx.checker.check_model(mdl)
onnx.save(mdl, os.path.join(out, "onnx", "model_quantized.onnx"))
import onnxruntime as ort
e = tok.encode("query: how does a relay work")
ids = np.array([e.ids], np.int64)
o = ort.InferenceSession(os.path.join(out, "onnx", "model_quantized.onnx")).run(None, {"input_ids": ids, "attention_mask": np.ones_like(ids), "token_type_ids": np.zeros_like(ids)})[0]
print("vocab", V, "tokens", e.tokens, "sortie", o.shape)
