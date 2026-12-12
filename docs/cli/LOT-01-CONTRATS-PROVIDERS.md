# LOT-01 — Contrats providers (2026-12-12, session 4)

Dépôt : ABDELHADI2024/witflag-code
SHA de départ : `aabf87d` (tête validée de la PR #1 LOT-05, ouverte,
3 runs verts — `main` toujours à `d63429a`).
Branche : `fix/lot-01-provider-contracts`, PR ouverte avec
`fix/lot-05-security-p0` comme base (diff LOT-01 isolé ; aucun merge
sans instruction explicite).
SHA final : HEAD de la branche après les commits ci-dessous (`git log`).

Critères : prompt maître LOT-01 + revue registre → adaptateurs →
entrées CLI → tests. Les preuves utilisent le **transport HTTP simulé
injecté dans les vrais adaptateurs** (`transport` de `ask()`/adaptateurs),
avec capture de la requête envoyée et réponses SSE fixtures.

## Recomptage du catalogue

`apps/cli/src/provider-catalog.mjs` : **12 providers** (inchangé depuis
LOT-00) = 10 compatibles OpenAI + Anthropic natif + Gemini natif.
**Aucun alias** : l'ID canonique est la clé du catalogue ; tout ID
inconnu est rejeté (`Unsupported provider`, `ask.mjs:12`,
`models.mjs:5`, `credentials.mjs:4`). Aucun modèle par défaut :
`--model` requis ou valeur de configuration (`ask.mjs:13`, fail-closed).

## Matrice des providers (contrats prouvés)

Colonnes : Auth/config · Découverte · Requête+streaming · Usage ·
Outils/Vision · Tests simulés · Tests réels.

### Famille compatible (`packages/providers/src/compatible.ts`)
`openai` · `mistral` · `deepseek` · `groq` · `openrouter` · `together` ·
`fireworks` · `xai` (HTTPS, `Authorization: Bearer`, clé env
`<PROVIDER>_API_KEY` ou Vault — `credentials.mjs`) et
`ollama` (127.0.0.1:11434) · `lmstudio` (127.0.0.1:1234) locaux
anonymes (HTTP autorisé uniquement pour ces hôtes loopback avec
`allowAnonymous`, `compatible.ts:13-14`).

| Aspect | Contrat observé (preuve) |
|---|---|
| Découverte | `GET /models` dérivé de l'endpoint (`models.mjs:7`), Bearer si clé ; ollama/lmstudio sans en-tête (probe : URLs et headers capturés, 200 simulé → liste triée) |
| Streaming | SSE `data:` + terminateur **`[DONE]` requis** ; EOF sans `[DONE]` → `Incomplete stream` (test ajouté) ; annulation mid-stream propagée (`AbortError`, probe + test) |
| Usage | `usage.prompt_tokens/completion_tokens` du chunk final si présent ; **absent → `undefined`** (probe) → chat sans ligne tokens, quota LOT-05 conservé, aucun enregistrement usage fantôme |
| Outils | `tools`+`tool_choice:auto` envoyés si définis ; décodage fragments `tool_calls` indexés ; encodage historique `tool_calls`/`tool_call_id` appariés (probe + test) |
| Vision | `image_url` data-URI base64, PNG/JPEG/WebP validés (`validate.ts`) ; capacité `vision` déclarée par requête dans le registre |
| Erreurs | HTTP classé (`availability.ts`) en messages génériques ; corps jamais réémis ; 401 sans secret (probes LOT-05) |

### Famille Anthropic (`packages/providers/src/anthropic.ts`) — `anthropic`
| Aspect | Contrat observé |
|---|---|
| Auth | `x-api-key` + `anthropic-version: 2023-06-01`, HTTPS uniquement |
| Découverte | `/v1/models`, pagination `after_id` bornée (curseurs vus → arrêt, `partial:true`) — probe |
| Streaming | Événements `message_start/content_block_*/message_delta/message_stop` ; `message_stop` termine ; EOF avant → `Incomplete stream` |
| Usage | `input_tokens` (message_start) + `output_tokens` (message_delta) ; delta sans usage → **undefined** (probe e2e `ask`) |
| Outils | `tool_use`/`tool_result` appariés par `id`/`tool_use_id`, `input` parsé (probe + test) ; `tool_choice:auto` |
| Vision | `source.base64` par image (test préexistant) |
| Limites | `max_tokens: 8192` fixe (`anthropic.ts:30`) — limite documentée, pas un défaut |

### Famille Gemini (`packages/providers/src/gemini.ts`) — `gemini`
| Aspect | Contrat observé |
|---|---|
| Auth | `x-goog-api-key` en **en-tête** (jamais en query : endpoint construit sans clé, `gemini.ts:22,26`) |
| Découverte | `/v1beta/models`, filtre `generateContent`, pagination `pageToken` bornée — probe |
| Streaming | `:streamGenerateContent?alt=sse` ; `finishReason` termine ; champ `error` → erreur |
| Usage | `usageMetadata.prompt/candidatesTokenCount` si présents, sinon undefined |
| Outils | `function_declarations` ; décodage `functionCall` (**id inventé `gemini_<uuid>` si absent** — cohérent en aller-retour interne, comportement live **indéterminé**) |
| Vision | `inline_data{mime_type,data}` (test préexistant) |
| **Fichiers outils** | **`functionResponse.response` forcé en objet Struct — voir écart GEMINI-1 corrigé ci-dessous** |

## Écart confirmé et corrigé

### GEMINI-1 — Résultat d'outil non-objet rejeté par l'API Gemini (CORRIGÉ)
- **Constat** (probe via le vrai adaptateur, requête capturée) : pour un
  résultat d'outil chaîne (cas le plus fréquent : `read_file` de l'agent),
  l'adaptateur envoyait
  `"functionResponse":{"response":"raw file content string result"}` —
  une **chaîne JSON**, alors que l'API Gemini exige un `Struct` (objet).
  Conséquence utilisateur : tout flux agent Gemini échoue au **2ᵉ tour**
  dès qu'un outil retourne du texte (400 côté provider).
- **Attendu** : `response` toujours un objet ; résultat déjà objet =
  inchangé (vérifié en probe), scalaire/tableau/null enveloppé.
- **Correction** (`gemini.ts:12`, fonction `encode`) : tout résultat
  parsé non-objet (ou tableau/null) est enveloppé en `{content: …}`
  avant émission. Le cas non-JSON était déjà enveloppé.
- **Tests** : `packages/providers/test/native-adapters.test.ts` —
  continuité Gemini (chaîne, objet, tableau, non-JSON), continuité
  Anthropic (`tool_use`/`tool_result`), continuité Compatible
  (`tool_calls`/`tool_call_id`), + terminaison `[DONE]`/annulation
  Compatible. Familles providers ciblées : **23 pass / 0 fail**.

## Écarts documentés (non bloquants, comportement volontaire ou indéterminé)

| # | Écart | Statut |
|---|---|---|
| DOC-1 | Compatible : flux sans `[DONE]` rejeté même si `finish_reason` reçu | Volontaire (détection de troncature) ; Ollama/LM Studio/OpenAI émettent `[DONE]` ; test épinglant ajouté |
| DOC-2 | Anthropic : `max_tokens` 8192 codé en dur | Limite déclarée ; aucun écart de contrat prouvé |
| DOC-3 | Gemini : `id` de `functionCall` inventé quand le provider n'en envoie pas | Indéterminé sans live ; aller-retour interne cohérent (même id émis en `functionCall` et `functionResponse`) |
| DOC-4 | Gemini : schémas d'outils riches (`additionalProperties:false`, `items`) envoyés tels quels en `function_declarations` | Indéterminé sans live (tolérance du sous-ensemble OpenAPI côté Gemini non prouvable hors ligne) |
| DOC-5 | Usage absent → `undefined` (chat muet, quota retenu LOT-05, pas d'enregistrement) | Contrat existant préservé et prouvé par probes |
| DOC-6 | Aucun alias d'ID, aucun modèle par défaut | Volontaire, fail-closed documenté ci-dessus |
| DOC-7 | `mistral` : aucun adaptateur dédié | Volontaire : compatible OpenAI standard (`api.mistral.ai/v1`), découvert/prouvé comme la famille |

## Sélection et configuration (preuves)

- Priorité : **flags CLI > workspace (`.witflag.json`) > global
  (`~/.witflag/config.json`)** — probe `loadConfig` (mistral du flag,
  modèle du workspace). Provider inconnu ou modèle invalide →
  rejet fail-closed avant tout appel (probe + LOT-05 P5).
- Sessions : validation des providers dérivée du catalogue (session 2) —
  les sessions créées pour les 12 providers restent compatibles ;
  provider inconnu rejeté (`Invalid session`).
- Locaux (Ollama/LM Studio) : sélectionnés comme tout provider via
  `--provider ollama --model <id découvert>` ; aucune clé requise ;
  serveur injoignable → erreur générique CLI, quota libéré (session 3).

## Erreurs (couverture)

Auth (401→`authentication`), permission (403), débit (429→`rate_limited`
+ `Retry-After`), quota (402/patterns→`quota_exhausted`), dispo (5xx),
modèle invalide (400→`unknown`, classification `availability.ts`),
réseau/timeout (signaux d'annulation propagés), flux malformé
(JSON/événements invalides rejetés par les décodeurs bornés).
Les identifiants restent absents des messages et des sorties structurées
(probes LOT-05 + LOT-01 : corps d'erreur écho simulé, aucun secret —
`classifyResponse` ne réémet jamais le corps).

## Validations exécutées (sur la branche)

| Commande | Résultat |
|---|---|
| Tests ciblés providers (native-adapters + providers + availability) | **23 pass / 0 fail** |
| `npm test` racine | **490 pass / 5 skipped / 0 fail** (495 tests) |
| `npm test --workspace @witflag/cli` | **95 pass / 5 skipped / 0 fail** |
| `tsc --project tsconfig.cli.json` | PASS |
| `witflag doctor` | PASS |
| `node scripts/package-cli.mjs` | PASS (199.0 kb) |
| `run-tests.mjs --list` | 151 fichiers (CLI toujours découverte) |

Écart vs baseline LOT-05 (486 pass) : **+4 tests** LOT-01
(continuité ×3 familles + terminaison/annulation) = 490, exact.
Les 5 skipped = live gatés (providers-live ×3, vault-live, browser-live
hors job dédié).

## Tests réels / live

Aucun credential dans l'environnement de cette session (vérifié :
`WITFLAG_LIVE_PROVIDERS` et les 10 clés provider absentes).
Donc, par provider : **NOT TESTED (live)** — raison : pas d'identifiant
dédié. Le test live existant (`providers-live.test.mjs`, texte+outils
pour openai/anthropic/gemini) reste gaté `WITFLAG_LIVE_PROVIDERS=1` +
clé + modèle par provider. Vault live : **NOT TESTED** (job CI vault
sur `main` uniquement, par conception). Couverture réelle de ce lot =
**simulée à travers les vrais adaptateurs** (requêtes capturées,
réponses SSE fixtures) — c'est le niveau de preuve exigé pour les
contrats hors live.

## CI

`lot1.yml` (vérifié) exécute : `npm ci`, Chromium, `npm test` racine,
build desktop, smoke Electron — **aucun** test provider live.
Il se déclenche en push sur `main`/`dev/...` ou en dispatch.
CI de cette branche : PR #2 (base `fix/lot-05-security-p0`) +
dispatches `witflag-cli.yml`, `witflag-cli-types.yml`, `lot1.yml`.
Sur le commit code+docs `d2e1549`, les quatre runs sont **success** :

- WITFLAG CLI (PR) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48984290313
- WITFLAG CLI (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48984292099
- Type audit (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48984293239
- LOT 1 validation (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48984295843

Le présent rapport est ensuite commité avec ces liens ; la CI du SHA
final incluant ce commit docs est revérifiée avant verdict (voir
`CHECKPOINT.md`).

## Verdict

**LOT-01 CLÔTURÉ — CONTRATS PROVIDERS VALIDÉS** : tous les critères
bloquants sont prouvés sur le SHA livré au niveau simulé-traversant-les-
vrais-adaptateurs (le niveau contractuel applicable sans credentials) ;
couverture live explicitement **NOT TESTED** faute d'identifiants
dédiés, sans autre blocage. GEMINI-1 corrigé ; DOC-1→7 documentés.

Prochaine étape : selon instruction — LOT-02 reste le chantier
fonctionnel suivant du prompt maître.
