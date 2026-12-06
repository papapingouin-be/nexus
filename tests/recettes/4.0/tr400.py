# Traductions en-GB des textes ajoutés en 4.0 (fragments reconnus par nexusI18nCore)
T = r'''
ouverture impossible|cannot open
Par défaut|Default
la copie relue diffère de l'original|the copy read back differs from the original
Base v1 trouvée : sauvegarde complète avant la migration v1 → v2…|v1 base found: full backup before the v1 → v2 migration…
migration suspendue : la sauvegarde a échoué (|migration suspended: the backup failed (
). La base v1 n'est pas modifiée.|). The v1 base is not modified.
Sauvegarde v1 vérifiée :|v1 backup verified:
document(s),|document(s),
passage(s), somme de contrôle|passage(s), checksum
(base «|(base «
Migration v1 → v2 :|Migration v1 → v2:
document(s) et|document(s) and
passage(s) placés dans « Par défaut » · somme|passage(s) placed in « Default » · sum
= sauvegarde|= backup
≠ sauvegarde|≠ backup
Base vectorielle rechargée :|Vector base reloaded:
collection(s),|collection(s),
Sauvegarde v1 exportée (format v1, lisible par la 3.12) :|v1 backup exported (v1 format, readable by 3.12):
, somme|, sum
Sauvegarde v1 exportée :|v1 backup exported:
passages, somme de contrôle|passages, checksum
Restauration refusée : la sauvegarde vient d'un autre encodeur (|Restore refused: the backup comes from another encoder (
) que la base actuelle. Un seul encodeur par base.|) than the current base. One encoder per base.
Restauration v1 ·|v1 restore ·
Restauration impossible :|Restore failed:
Sauvegarde v1 restaurée dans «|v1 backup restored into «
passages, somme|passages, sum
nom vide|empty name
nom trop long (60 caractères au plus)|name too long (60 characters at most)
une collection porte déjà ce nom|a collection already has this name
Collection non créée :|Collection not created:
Collection créée ·|Collection created ·
Renommage refusé :|Rename refused:
Renommage impossible :|Rename failed:
Collection renommée · «|Collection renamed · «
Suppression impossible :|Deletion failed:
Collection supprimée ·|Collection deleted ·
passage(s) et leurs vecteurs|passage(s) and their vectors
Collection «|Collection «
» supprimée (|» deleted (
passages).|passages).
Supprimer la collection|Delete the collection
document(s) ·|document(s) ·
passage(s) ·|passage(s) ·
vecteur(s) ·|vector(s) ·
Les textes, passages et vecteurs de cette collection seront effacés de la base vectorielle. La bibliothèque de textes (onglet Documents) n'est pas touchée.|The texts, passages and vectors of this collection will be erased from the vector base. The text library (Documents tab) is not touched.
Supprimer définitivement|Delete permanently
Renommer la collection|Rename the collection
Renommer|Rename
Déplacement refusé : «|Move refused: «
» contient déjà ce texte (même SHA-256).|» already contains this text (same SHA-256).
Déplacement impossible :|Move failed:
Déplacé ·|Moved ·
passages) : «|passages): «
Collection exportée ·|Collection exported ·
Collection importée|Imported collection
ce fichier n'est pas un index NEXUS|this file is not a NEXUS index
version de format|format version
non prise en charge (attendu 1 ou 2)|not supported (1 or 2 expected)
signature d'encodeur absente|encoder signature missing
encodeur différent de celui de la base (|encoder differs from the base's (
…) : un seul encodeur par base|…): one encoder per base
vecteur de|vector of
valeurs pour une dimension|values for a dimension of
somme de contrôle des vecteurs différente (|vector checksum differs (
collection de destination impossible à créer|cannot create the destination collection
Importé dans «|Imported into «
doublon(s) ignoré(s)|duplicate(s) ignored
document(s) rejeté(s) (texte altéré : SHA-256 différent)|document(s) rejected (altered text: SHA-256 differs)
· somme de contrôle|· checksum
· encodeur|· encoder
Import refusé :|Import refused:
Retiré de «|Removed from «
et ses|and its
Effacement impossible :|Erase failed:
Base vectorielle vidée (|Vector base emptied (
document(s)) ; les collections restent, vides|document(s)); the collections remain, empty
Base vidée :|Base emptied:
document(s) et leurs passages effacés. Les collections restent (vides).|document(s) and their passages erased. The collections remain (empty).
Charger un encodeur avant de réindexer.|Load an encoder before reindexing.
Réindexation d'une seule collection refusée : l'encodeur chargé n'est pas celui de la base. Un seul encodeur par base : réindexer toute la base.|Reindexing a single collection refused: the loaded encoder is not the base's encoder. One encoder per base: reindex the whole base.
Réindexation de|Reindexing
document(s) avec|document(s) with
· découpage|· chunking
Bibliothèque ·|Library ·
document(s) rechargé(s) depuis IndexedDB «|document(s) reloaded from IndexedDB «
Bibliothèque · persistance indisponible :|Library · persistence unavailable:
Bibliothèque · écriture impossible :|Library · write failed:
Bibliothèque · suppression impossible :|Library · deletion failed:
Modifier le texte|Edit the text
Le texte modifié remplace le texte extrait dans la bibliothèque. Les collections déjà indexées ne changent pas : réindexer pour en tenir compte.|The edited text replaces the extracted text in the library. Collections already indexed do not change: reindex to take it into account.
Documents ·|Documents ·
· texte modifié à la main ·|· text edited by hand ·
exporté en texte (|exported as text (
disponible|available
sélectionné|selected
chargé|loaded
prêt|ready
incompatible|incompatible
dans la base vectorielle, non cochée : ignorée par la recherche|in the vector base, not ticked: ignored by the search
cochée ; encodeur non chargé (vue Embedding) : pas encore interrogeable|ticked; encoder not loaded (Embedding view): not yet searchable
cochée ; encodeur en RAM et compatible ; LLM non chargé|ticked; encoder in RAM and compatible; LLM not loaded
cochée ; encodeur et LLM prêts : interrogée à la prochaine question|ticked; encoder and LLM ready: searched at the next question
l'encodeur chargé n'est pas celui de la base : ignorée|the loaded encoder is not the base's encoder: ignored
Aucune collection de destination : en créer une.|No destination collection: create one.
Base incompatible :|Incompatible base:
» contient déjà ce texte (|» already contains this text (
Indexé dans «|Indexed into «
document(s) indexé(s) dans «|document(s) indexed into «
aucune collection de destination|no destination collection
passage(s) → collection|passage(s) → collection
déjà dans la collection (même contenu) :|already in the collection (same content):
Indexation ·|Indexing ·
passages)|passages)
Choisir ou créer une collection de destination.|Choose or create a destination collection.
· bibliothèque|· library
Aucun texte : cocher un document de la bibliothèque (SOURCE) ou « Texte saisi ».|No text: tick a library document (SOURCE) or « Typed text ».
Rien à chercher : collection vide.|Nothing to search: empty collection.
aucune collection sélectionnée (Ressources du modèle)|no collection selected (Model resources)
collection(s) sélectionnée(s) vide(s)|selected collection(s) empty
hors top-k|outside top-k
Aucune collection : Embedding → mode Production → créer une collection.|No collection: Embedding → Production mode → create a collection.
RAG :|RAG:
(génération sans documents tant que ce n'est pas résolu).|(generation without documents until this is resolved).
collection(s) interrogée(s) avant la génération.|collection(s) searched before generation.
Aucune collection sélectionnée : génération sans recherche.|No collection selected: generation without search.
collection(s) ·|collection(s) ·
sélectionnée(s) ·|selected ·
outil(s) proposé(s)|tool(s) offered
flux RAG et OUTILS : visibles pendant les traitements réels|RAG and TOOLS flows: visible during real processing
désactivé dans Outils|disabled in Tools
proposé · demande|offered · ask
proposé · auto|offered · auto
non proposé|not offered
appel(s) exécuté(s) dans cette session|call(s) executed in this session
fonctions JavaScript locales : simulation de la forme MCP, pas un serveur MCP|local JavaScript functions: simulation of the MCP form, not an MCP server
Aucun outil proposé au modèle.|No tool offered to the model.
FLUX RAG|RAG FLOW
dernier run|last run
encodeur doc.|doc. encoder
collections actives|active collections
recherche · classement|search · ranking
passages retenus|passages kept
contexte du LLM|LLM context
FLUX OUTILS|TOOLS FLOW
proposition d'appel|call proposal
validation · autorisation|validation · authorisation
outil local|local tool
retour au contexte|back to the context
message « tool »|« tool » message
bibliothèque : présent|library: present
bibliothèque : source supprimée (connaissance conservée)|library: source deleted (knowledge kept)
Collection ·|Collection ·
Nature|Nature
× 4 o (float32) =|× 4 B (float32) =
Texte conservé|Text kept
Encodeur (commun à la base)|Encoder (common to the base)
dim · SHA-256|dim · SHA-256
Identifiant|Identifier
Créée|Created
Modifiée|Modified
Créée par la migration v1 → v2 :|Created by the v1 → v2 migration:
passage(s) repris de l'index 3.x.|passage(s) taken from the 3.x index.
Collection vide.|Empty collection.
Dernière recherche RAG dans cette collection|Last RAG search in this collection
Aucune.|None.
Gérer dans Embedding|Manage in Embedding
Outil ·|Tool ·
proposé au modèle|offered to the model
simulation MCP|MCP simulation
: fonction JavaScript locale, sans réseau ; NEXUS reprend seulement la forme d'un appel d'outil (nom, schéma JSON, arguments, résultat). Ce n'est pas un serveur MCP.|: local JavaScript function, no network; NEXUS only reproduces the form of a tool call (name, JSON schema, arguments, result). It is not an MCP server.
Fonction|Function
Schéma d'entrée|Input schema
Arguments d'exemple|Example arguments
Règle d'autorisation|Authorisation rule
limite :|limit:
appel(s) par question|call(s) per question
à changer dans la vue Outils|change it in the Tools view
Historique d'exécution|Execution history
Aucun appel dans cette session.|No call in this session.
Atelier des outils (vue Outils)|Tools workshop (Tools view)
bibliothèque ou texte saisi|library or typed text
texte + vecteur + métadonnées|text + vector + metadata
non enregistré|not saved
mode Expérimentation|Experimentation mode
aucune collection|no collection
créer une collection|create a collection
enregistrement(s)|record(s)
écriture IndexedDB…|writing IndexedDB…
déjà dans la collection (même contenu)|already in the collection (same content)
② DÉCOUPAGE|② CHUNKING
③ VECTORISATION|③ VECTORISATION
④ INDEXATION|④ INDEXING
⑤ DESTINATION|⑤ DESTINATION
▶ Indexer|▶ Index
▶ Indexer dans|▶ Index into
déjà dans la collection, rien de nouveau|already in the collection, nothing new
◇ Expérimentation|◇ Experimentation
observer et comparer · rien n'est enregistré|observe and compare · nothing is saved
◆ Production|◆ Production
enregistrer dans une collection|save into a collection
Déjà indexé dans :|Already indexed in:
caractères ·|characters ·
· ◆ indexé dans :|· ◆ indexed in:
Tout|All
Aucun|None
Bibliothèque vide : onglet Documents|Empty library: Documents tab
Onglet Documents : transformer un fichier en texte|Documents tab: turn a file into text
Texte prêt :|Text ready:
Collections : mode Production|Collections: Production mode
Encodeur chargé :|Encoder loaded:
RAG possible :|RAG possible:
collection(s) sélectionnée(s) dans Inférence|collection(s) selected in Inference
RAG : aucune collection sélectionnée dans Inférence|RAG: no collection selected in Inference
car. · chev.|char. · overl.
Choisir une source (mode Production) ou un document d'une collection : ses passages apparaissent ici.|Choose a source (Production mode) or a document of a collection: its passages appear here.
unité réelle : caractères (le découpage compte des caractères ; l'encodeur compte ensuite des tokens)|real unit: characters (chunking counts characters; the encoder then counts tokens)
chevauchement moyen|average overlap
chevauchement|overlap
passage courant|current passage
découpage enregistré dans|chunking saved in
calculé par|computed by
déplacer…|move…
Aucune collection.|No collection.
dernier enregistrement écrit|last record written
chaque passage est enregistré avec son texte (positions), son vecteur et ses métadonnées (document, collection, rang, tokens).|each passage is saved with its text (positions), its vector and its metadata (document, collection, rank, tokens).
Sauvegarde avant migration v1 → v2 :|Backup before the v1 → v2 migration:
migration vérifiée|migration verified
migration ≠ sauvegarde|migration ≠ backup
Base créée en v2 : aucune migration nécessaire.|Base created in v2: no migration needed.
toutes les collections|all collections
coll. ·|coll. ·
doc. ·|doc. ·
un seul encodeur pour toute la base|one encoder for the whole base
encodeur non fixé|encoder not set
Passages enregistrés :|Saved passages:
Passages enregistrés : cliquer un document dans l'arbre de la destination|Saved passages: click a document in the destination tree
Recherche d'essai (rien n'est envoyé au LLM) : la requête est encodée par le même encodeur, puis comparée aux passages de la portée choisie (produit scalaire de vecteurs normalisés = cosinus).|Test search (nothing is sent to the LLM): the query is encoded by the same encoder, then compared with the passages of the chosen scope (dot product of normalised vectors = cosine).
INDEXATION|INDEXING
passages encodés|passages encoded
document(s) ajouté(s), en attente|document(s) added, waiting
caractères · texte prêt|characters · text ready
· erreur :|· error:
retiré de la bibliothèque|removed from the library
(sa connaissance reste indexée dans :|(its knowledge remains indexed in:
Vider la bibliothèque|Empty the library
document(s) seront retirés de la bibliothèque de textes.|document(s) will be removed from the text library.
Les collections de la base vectorielle ne sont pas touchées : ce qui a été indexé reste disponible pour le RAG.|The collections of the vector base are not touched: what has been indexed remains available for RAG.
Documents · bibliothèque vidée (|Documents · library emptied (
PDF (texte)|PDF (text)
pdf.js · extraction|pdf.js · extraction
page PDF sans texte|PDF page without text
DOMParser · extraction|DOMParser · extraction
lecture directe UTF-8|direct UTF-8 reading
page(s)|page(s)
TEXTE|TEXT
active(s) ·|active ·
prévue(s)|planned
Prévu, non implémenté : convertir en texte ou en PDF|Planned, not implemented: convert to text or PDF
Ajouter trois textes fictifs à la bibliothèque|Add three fictitious texts to the library
· les pages sans texte sont lues par OCR|· pages without text are read by OCR
▣ implémenté|▣ implemented
┅ prévu, non implémenté|┅ planned, not implemented
▢ outil à charger (Téléchargement)|▢ tool to load (Download)
prêt(s) ·|ready ·
IndexedDB «|IndexedDB «
non persistant :|not persistent:
modifié à la main|edited by hand
Retraiter depuis la source (remplace le texte modifié)|Reprocess from the source (replaces the edited text)
Retraiter depuis la source|Reprocess from the source
Indexé dans :|Indexed in:
Bibliothèque vide. Choisir une source à gauche.|Empty library. Choose a source on the left.
en cours ·|running ·
branche réellement prise|branch actually taken
IndexedDB · visible dans Embedding|IndexedDB · visible in Embedding
● enregistré|● saved
bibliothèque IndexedDB|IndexedDB library
mémoire de la page|page memory
visible dans Embedding|visible in Embedding
visible(s) dans Embedding|visible in Embedding
créé|created
indexé|indexed
⇢ Ouvrir dans Embedding|⇢ Open in Embedding
Sélectionner un document « texte prêt » pour voir ses métadonnées.|Select a « text ready » document to see its metadata.
Documents ne fait que produire du texte. Le découpage, la vectorisation et l'indexation se font dans Embedding (mode Production).|Documents only produces text. Chunking, vectorisation and indexing are done in Embedding (Production mode).
La bibliothèque est enregistrée dans ce navigateur (IndexedDB « nexus-library ») : elle reste après un rechargement.|The library is saved in this browser (IndexedDB « nexus-library »): it remains after a reload.
Bibliothèque non persistante :|Library not persistent:
◈ RESSOURCES DU MODÈLE|◈ MODEL RESOURCES
CONNAISSANCES · RAG|KNOWLEDGE · RAG
OUTILS · SIMULATION MCP|TOOLS · MCP SIMULATION
▤ BIBLIOTHÈQUE DE TEXTES · persistante|▤ TEXT LIBRARY · persistent
▦ TRAITEMENT · fichier → conversion → texte → bibliothèque|▦ PROCESSING · file → conversion → text → library
2 · CONVERSION|2 · CONVERSION
4 · BIBLIOTHÈQUE|4 · LIBRARY
ⓘ MÉTADONNÉES · UTILISATION|ⓘ METADATA · USE
Bureautique|Office
Page web (URL)|Web page (URL)
⇢ CHAÎNE · ① SOURCE → ② DÉCOUPAGE → ③ VECTORISATION → ④ INDEXATION → ⑤ DESTINATION|⇢ CHAIN · ① SOURCE → ② CHUNKING → ③ VECTORISATION → ④ INDEXING → ⑤ DESTINATION
① SOURCE · bibliothèque de textes|① SOURCE · text library
③ MOTEUR · ressources|③ ENGINE · resources
non mesurable dans le navigateur|not measurable in the browser
✂ ② DÉCOUPAGE · avant la vectorisation|✂ ② CHUNKING · before vectorisation
méthode|method
unité : caractères|unit: characters
⛁ ④ INDEXATION · ⑤ DESTINATION · base vectorielle|⛁ ④ INDEXING · ⑤ DESTINATION · vector base
＋ Créer la collection|＋ Create the collection
Encodeur de la base|Base encoder
⇣ Exporter la destination|⇣ Export the destination
↻ Tout réindexer|↻ Reindex all
Vider la base|Empty the base
top 5 · cosinus · rien n'est envoyé au LLM|top 5 · cosine · nothing is sent to the LLM
Collections interrogées :|Collections searched:
(à cocher dans Ressources du modèle)|(tick them in Model resources)
outil non proposé au modèle (décoché dans Ressources du modèle)|tool not offered to the model (unticked in Model resources)
Mode Production : les textes cochés sont découpés, vectorisés et enregistrés dans la collection de destination|Production mode: the ticked texts are chunked, vectorised and saved into the destination collection
aucune collection sélectionnée (Inférence → Ressources du modèle)|no collection selected (Inference → Model resources)
Vider la base vectorielle|Empty the vector base
Découpage des documents (vue Embedding)|Document chunking (Embedding view)
Collections sélectionnées pour le RAG (Inférence)|Collections selected for RAG (Inference)
Collection de destination (Embedding)|Destination collection (Embedding)
Vue Documents : transformer des fichiers en texte (exemple : dossier|Documents view: turn files into text (example: folder
). Vue Embedding, mode Production : choisir les textes et une collection.|). Embedding view, Production mode: choose the texts and a collection.
enregistrement IndexedDB. Exporter, réimporter une collection.|IndexedDB record. Export, re-import a collection.
chosen mode:|chosen mode:
mode choisi :|chosen mode:
Passages|Passages
'''
PAIRS = [l.split('|', 1) for l in T.strip().split('\n') if '|' in l]
PAIRS += [
 ["Mode Expérimentation : rien n'est enregistré", "Experimentation mode: nothing is saved"],
 ["La bibliothèque de textes n'est pas touchée.", "The text library is not touched."],
 ["passage(s) seront effacés de toutes les collections (les collections restent, vides).", "passage(s) will be erased from all collections (the collections remain, empty)."],
 ["Observer le découpage, l'encodage de chaque passage, l'enregistrement IndexedDB. Exporter, réimporter une collection.", "Observe the chunking, the encoding of each passage, the IndexedDB record. Export, re-import a collection."],
 ["Corpus d'exemple", "Example corpus"],
 ["corpus d'exemple intégré (fictif)", "built-in example corpus (fictitious)"],
 ["téléchargement d'une page", "download of a page"],
 ["Prérequis : encodeur chargé, corpus-rag indexé dans une collection (vue Embedding, mode Production) et cochée dans Inférence, LLM chargé.", "Prerequisites: encoder loaded, corpus-rag indexed into a collection (Embedding view, Production mode) and ticked in Inference, LLM loaded."],
]
if __name__ == '__main__':
    import json, re, unicodedata
    out = {}
    for fr, en in PAIRS:
        s = unicodedata.normalize('NFKD', fr).encode('ascii', 'ignore').decode().lower()
        k = 'ui4.' + (re.sub(r'[^a-z0-9]+', '_', s).strip('_')[:40] or 'x')
        b = k; i = 2
        while k in out: k = b + '_' + str(i); i += 1
        out[k] = [fr, en]
    json.dump(out, open('src400/i18n.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(len(out))
