"""Construit un PACK DE TEST pour la recette de NEXUS (aucun lien avec SmolLM2).

- tokenizer BPE byte-level entraîné sur un petit corpus, avec les tokens spéciaux
  <|endoftext|>, <|im_start|>, <|im_end|> et le gabarit de conversation ChatML ;
- décodeur causal miniature à POIDS ALÉATOIRES écrit directement en ONNX
  (embedding, L blocs attention GQA + MLP, normalisations RMS, tête de sortie),
  avec entrées/sorties au format attendu par Transformers.js (past_key_values.i.key/value,
  present.i.key/value, logits).
Les noms de fichiers reprennent ceux du pack SmolLM2 135M afin de tester le chemin réel.
"""
import json, os, sys
import numpy as np
import onnx
from onnx import helper as h, TensorProto as TP, numpy_helper as nh
from tokenizers import Tokenizer, models, trainers, pre_tokenizers, decoders, processors

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

# ---------- tokenizer ----------
corpus = [
    "Explain how a relay works in three simple sentences.",
    "A relay is an electrically operated switch. A small current moves a lever that closes a circuit.",
    "The transformer reads tokens, computes attention and predicts the next token.",
    "Bonjour, ceci est un modèle de test à poids aléatoires. Il ne comprend rien.",
    "Le cache K/V mémorise les clés et les valeurs de chaque couche.",
    "What is the capital of France? Paris is the capital of France.",
] * 50
tok = Tokenizer(models.BPE())
tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
tok.decoder = decoders.ByteLevel()
specials = ["<|endoftext|>", "<|im_start|>", "<|im_end|>"]
trainer = trainers.BpeTrainer(vocab_size=600, special_tokens=specials,
                              initial_alphabet=pre_tokenizers.ByteLevel.alphabet())
tok.train_from_iterator(corpus, trainer)
tok.post_processor = processors.ByteLevel(trim_offsets=False)
tok.save(os.path.join(out, "tokenizer.json"))
V = tok.get_vocab_size()
eos = tok.token_to_id("<|im_end|>")
bos = tok.token_to_id("<|im_start|>")

chat_template = ("{% for message in messages %}{% if loop.first and messages[0]['role'] != 'system' %}"
                 "{{ '<|im_start|>system\\nYou are a helpful AI assistant named SmolLM, trained by Hugging Face<|im_end|>\\n' }}"
                 "{% endif %}{{'<|im_start|>' + message['role'] + '\\n' + message['content'] + '<|im_end|>' + '\\n'}}"
                 "{% endfor %}{% if add_generation_prompt %}{{ '<|im_start|>assistant\\n' }}{% endif %}")
added = {str(tok.token_to_id(s)): {"content": s, "lstrip": False, "normalized": False, "rstrip": False,
                                   "single_word": False, "special": True} for s in specials}
json.dump({"added_tokens_decoder": added, "additional_special_tokens": ["<|im_start|>", "<|im_end|>"],
           "bos_token": "<|im_start|>", "eos_token": "<|im_end|>", "pad_token": "<|im_end|>",
           "unk_token": "<|endoftext|>", "chat_template": chat_template, "clean_up_tokenization_spaces": False,
           "model_max_length": int(os.environ.get("NP", 512)), "tokenizer_class": "GPT2Tokenizer"},
          open(os.path.join(out, "tokenizer_config.json"), "w"), indent=1)

# ---------- modèle ----------
L, Hd, H, Hkv, D, F, P = int(os.environ.get("NL", 2)), 64, 4, 2, 16, 128, int(os.environ.get("NP", 512))
cfg = {"architectures": ["LlamaForCausalLM"], "model_type": "llama", "hidden_size": Hd,
       "num_hidden_layers": L, "num_attention_heads": H, "num_key_value_heads": Hkv, "head_dim": D,
       "intermediate_size": F, "max_position_embeddings": P, "vocab_size": V, "bos_token_id": bos,
       "eos_token_id": eos, "pad_token_id": eos, "tie_word_embeddings": False, "torch_dtype": "float32",
       "_nexus_note": "PACK DE TEST NEXUS - poids aleatoires - pas SmolLM2"}
json.dump(cfg, open(os.path.join(out, "config.json"), "w"), indent=1)
json.dump({"bos_token_id": bos, "eos_token_id": eos, "pad_token_id": eos},
          open(os.path.join(out, "generation_config.json"), "w"), indent=1)

rng = np.random.default_rng(1234)
inits, nodes = [], []
def W(name, shape, std):
    inits.append(nh.from_array((rng.standard_normal(shape) * std).astype(np.float32), name)); return name
def C(name, arr, dt=np.int64):
    inits.append(nh.from_array(np.array(arr, dtype=dt), name)); return name
cnt = [0]
def N(op, ins, outs=None, **kw):
    cnt[0] += 1
    outs = outs or [f"{op.lower()}_{cnt[0]}"]
    nodes.append(h.make_node(op, ins, outs, **kw)); return outs[0] if len(outs) == 1 else outs

C("eps", [1e-5], np.float32); C("two", [2.0], np.float32); C("neg", [-1e9], np.float32)
C("scale", [1.0 / np.sqrt(D)], np.float32)
C("shp_heads_q", [0, 0, H, D]); C("shp_heads_kv", [0, 0, Hkv, D]); C("shp_merge", [0, 0, H * D])
C("ax_last", [-1]); C("ax2", [2]); C("zero", 0); C("one", 1); C("shp_rep", [1, 1, H // Hkv, 1, 1])
C("shp_gqa", [0, H, -1, D])

def rms(x, g):
    sq = N("Pow", [x, "two"]); m = N("ReduceMean", [sq], axes=[-1], keepdims=1)
    r = N("Sqrt", [N("Add", [m, "eps"])]); return N("Mul", [N("Div", [x, r]), g])

inputs = [h.make_tensor_value_info("input_ids", TP.INT64, ["batch", "seq"]),
          h.make_tensor_value_info("attention_mask", TP.INT64, ["batch", "total"]),
          h.make_tensor_value_info("position_ids", TP.INT64, ["batch", "seq"])]
outputs = [h.make_tensor_value_info("logits", TP.FLOAT, ["batch", "seq", V])]

x = N("Gather", [W("embed", (V, Hd), 1.0), "input_ids"], axis=0)
x = N("Add", [x, N("Gather", [W("pos", (P, Hd), 0.3), "position_ids"], axis=0)])
for i in range(L):
    pk, pv = f"past_key_values.{i}.key", f"past_key_values.{i}.value"
    inputs += [h.make_tensor_value_info(pk, TP.FLOAT, ["batch", Hkv, "past", D]),
               h.make_tensor_value_info(pv, TP.FLOAT, ["batch", Hkv, "past", D])]
    outputs += [h.make_tensor_value_info(f"present.{i}.key", TP.FLOAT, ["batch", Hkv, "total", D]),
                h.make_tensor_value_info(f"present.{i}.value", TP.FLOAT, ["batch", Hkv, "total", D])]
    hn = rms(x, W(f"ln1_{i}", (Hd,), 0.0) if False else C(f"ln1_{i}", np.ones(Hd), np.float32))
    q = N("Transpose", [N("Reshape", [N("MatMul", [hn, W(f"wq{i}", (Hd, H * D), 0.15)]), "shp_heads_q"])], perm=[0, 2, 1, 3])
    k = N("Transpose", [N("Reshape", [N("MatMul", [hn, W(f"wk{i}", (Hd, Hkv * D), 0.15)]), "shp_heads_kv"])], perm=[0, 2, 1, 3])
    v = N("Transpose", [N("Reshape", [N("MatMul", [hn, W(f"wv{i}", (Hd, Hkv * D), 0.15)]), "shp_heads_kv"])], perm=[0, 2, 1, 3])
    kf = N("Concat", [pk, k], [f"present.{i}.key"], axis=2)
    vf = N("Concat", [pv, v], [f"present.{i}.value"], axis=2)
    # GQA : répétition des têtes K/V
    def rep(t):
        u = N("Unsqueeze", [t, "ax2"]); e = N("Expand", [u, "shp_rep"]); return N("Reshape", [e, "shp_gqa"])
    kr, vr = rep(kf), rep(vf)
    s = N("Mul", [N("MatMul", [q, N("Transpose", [kr], perm=[0, 1, 3, 2])]), "scale"])
    # masque causal : position de clé > position de requête
    total = N("Gather", [N("Shape", [kf]), "ax2"], axis=0)
    total_s = N("Squeeze", [total])
    kpos = N("Range", ["zero", total_s, "one"])
    qpos = N("Unsqueeze", [N("Unsqueeze", ["position_ids", C(f"ax1_{i}", [1])]), "ax_last"])
    mask = N("Greater", [kpos, qpos])
    s = N("Where", [mask, "neg", s])
    a = N("MatMul", [N("Softmax", [s], axis=-1), vr])
    a = N("Reshape", [N("Transpose", [a], perm=[0, 2, 1, 3]), "shp_merge"])
    x = N("Add", [x, N("MatMul", [a, W(f"wo{i}", (H * D, Hd), 0.15)])])
    hn2 = rms(x, C(f"ln2_{i}", np.ones(Hd), np.float32))
    up = N("MatMul", [hn2, W(f"wu{i}", (Hd, F), 0.15)])
    act = N("Mul", [up, N("Sigmoid", [up])])
    x = N("Add", [x, N("MatMul", [act, W(f"wd{i}", (F, Hd), 0.15)])])
xf = rms(x, C("lnf", np.ones(Hd), np.float32))
if os.environ.get("EOSBIAS"):
    bias = np.zeros(V, np.float32); bias[eos] = float(os.environ["EOSBIAS"]); inits.append(nh.from_array(bias, "eos_bias"))
    N("Add", [N("MatMul", [xf, W("lm_head", (Hd, V), 0.45)]), "eos_bias"], ["logits"])
else:
    N("MatMul", [xf, W("lm_head", (Hd, V), 0.45)], ["logits"])

g = h.make_graph(nodes, "nexus_test_decoder", inputs, outputs, inits)
m = h.make_model(g, opset_imports=[h.make_opsetid("", 17)], producer_name="nexus-testpack")
m.ir_version = 8
onnx.checker.check_model(m)
os.makedirs(os.path.join(out, "onnx"), exist_ok=True)
onnx.save(m, os.path.join(out, "onnx", "model_q4.onnx"))

# ---------- vérification ORT (python) : prefill puis decode avec cache ----------
import onnxruntime as ort
sess = ort.InferenceSession(os.path.join(out, "onnx", "model_q4.onnx"))
ids = np.array([tok.encode("Explain how a relay works").ids], dtype=np.int64)
feeds = {"input_ids": ids, "attention_mask": np.ones_like(ids), "position_ids": np.arange(ids.shape[1])[None]}
for i in range(L):
    feeds[f"past_key_values.{i}.key"] = np.zeros((1, Hkv, 0, D), np.float32)
    feeds[f"past_key_values.{i}.value"] = np.zeros((1, Hkv, 0, D), np.float32)
o = sess.run(None, feeds)
full = o[0]
# même calcul sans cache, puis en deux temps avec cache : les logits du dernier token doivent coïncider
n = ids.shape[1]
f1 = {"input_ids": ids[:, :-1], "attention_mask": np.ones((1, n - 1), np.int64), "position_ids": np.arange(n - 1)[None]}
for i in range(L):
    f1[f"past_key_values.{i}.key"] = np.zeros((1, Hkv, 0, D), np.float32)
    f1[f"past_key_values.{i}.value"] = np.zeros((1, Hkv, 0, D), np.float32)
o1 = sess.run(None, f1)
f2 = {"input_ids": ids[:, -1:], "attention_mask": np.ones((1, n), np.int64), "position_ids": np.array([[n - 1]])}
for i in range(L):
    f2[f"past_key_values.{i}.key"] = o1[1 + 2 * i]
    f2[f"past_key_values.{i}.value"] = o1[2 + 2 * i]
o2 = sess.run(None, f2)
diff = float(np.abs(o2[0][0, -1] - full[0, -1]).max())
print("vocab", V, "eos", eos, "logits", full.shape, "present", o[1].shape, "écart cache/sans cache", diff)
assert diff < 1e-4
