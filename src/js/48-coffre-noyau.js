// NEXUS 6.2 · Coffre de secrets : noyau de chiffrement (sans interface).
// Phrase de passe -> PBKDF2-SHA-256 -> clé AES-GCM 256 bits. Un sel et un IV
// aléatoires par écriture. La phrase de passe n'est jamais stockée.
const VAULT_FORMAT = 'nexus-vault';
const VAULT_VERSION = 1;
const VAULT_ITER = 310000;
const VAULT_AAD = new TextEncoder().encode(VAULT_FORMAT + ':' + VAULT_VERSION);

function vaultB64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function vaultUnb64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
async function vaultKey(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256'},
    base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
// Retourne le texte JSON du fichier .nxvault.
async function vaultEncrypt(pass, secrets) {
  if (typeof pass !== 'string' || pass.length < 8) throw new Error('phrase de passe : au moins 8 caractères');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await vaultKey(pass, salt, VAULT_ITER);
  const plain = new TextEncoder().encode(JSON.stringify({secrets}));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: VAULT_AAD}, key, plain));
  return JSON.stringify({format: VAULT_FORMAT, version: VAULT_VERSION, kdf: 'PBKDF2-SHA-256', iter: VAULT_ITER,
    salt: vaultB64(salt), iv: vaultB64(iv), data: vaultB64(ct)}, null, 2);
}
// Lève une erreur si la phrase est fausse ou si le fichier est altéré.
async function vaultDecrypt(pass, text) {
  const f = JSON.parse(text);
  if (f.format !== VAULT_FORMAT || f.version !== VAULT_VERSION) throw new Error('fichier non reconnu');
  const key = await vaultKey(pass, vaultUnb64(f.salt), f.iter);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: vaultUnb64(f.iv), additionalData: VAULT_AAD}, key, vaultUnb64(f.data));
  } catch (e) {
    throw new Error('phrase de passe incorrecte ou fichier altéré');
  }
  return JSON.parse(new TextDecoder().decode(plain)).secrets;
}
