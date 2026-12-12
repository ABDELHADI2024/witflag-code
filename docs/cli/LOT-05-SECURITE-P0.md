# LOT-05 — Sécurité P0 (2026-12-12, session 3)

Dépôt : ABDELHADI2024/witflag-code · Branche : `fix/lot-05-security-p0`
SHA de départ (`origin/main` vérifié `ls-remote`) :
`d63429a0e574dc1876cad4a1f0dccbd99902ad55` (= fin session 2, inchangé).
SHA final : HEAD de la branche après les commits ci-dessous (voir `git log`) ;
aucun merge sur `main` (instruction explicite requise).

Critères : `docs/cli/CHECKPOINT.md` (tâche LOT-05 session 2) + revue des
points d'entrée (secrets, sessions, accès fichiers/commandes, refus,
quota/audit). Chaque contrôle a été suivi de la commande CLI jusqu'au
stockage/provider/journal/terminal, avec fichier:ligne.

## P0 confirmés et corrigés

### P0-1 — Fuite de quota sur erreur provider (CONFIRMÉ → CORRIGÉ)
- Constat (probe CLI réelle, provider ollama injoignable) : quota initialisé
  à 100, `ask --reserve-tokens 50` en échec provider → restant = **50**.
  La réservation n'était jamais libérée ; chaque échec drainait le quota.
- Cause : `apps/cli/bin/witflag.mjs` (ancien `trackedRequest`) réservait,
  appelait `ask`, et ne réglait qu'en cas de succès complet.
- Correction : `runWithReservation()` dans `apps/cli/src/quota.mjs` —
  sur exception provider, `settle(id, 0)` libère la réservation et
  l'erreur d'origine est relancée. Usage absent après succès : réservation
  toujours conservée (fail-closed historique, comportement préservé).
  Dépassement (overrun) : comportement inchangé.
- Test : `apps/cli/test/quota.test.mjs` (+1) et e2e CLI
  `failed provider request releases its quota reservation...`
  (`apps/cli/test/cli.test.mjs`).

### P0-2 — `--audit-db` silencieusement ignoré par les requêtes provider (CONFIRMÉ → CORRIGÉ)
- Constat (probe) : `ask --audit-db PATH` (ainsi que chat/tui/team/code/
  inspect via la même fonction) ne créait **aucune** base d'audit.
- Correction : `trackedRequest` enveloppe chaque requête provider dans
  `auditedOperation('provider.request', …)` (`apps/cli/bin/witflag.mjs`) :
  entrées `started`/`returned`/`failed` cohérentes, sans contenu ni prompt.
  Sans `--audit-db`, comportement identique (aucun journal, par conception).
- Test : e2e CLI ci-dessus (lignes `started`+`failed`, même `id`,
  aucun modèle/contenu dans les lignes).

### P0-3 — Refus CLI (flags manquants) non audités (CONFIRMÉ → CORRIGÉ)
- Constat (probe) : `files create` sans `--allow-write` (idem replace/
  restore, `terminal run` sans `--allow-terminal`) refusait l'action
  **sans aucune entrée `denied`** — alors que les appels internes non
  approuvés sont audités (`auditOperation`). Parité CLI/interne absente.
- Correction : journalisation `denied` avant chaque refus de garde pour
  `native.files.create/replace/restore`, `native.terminal.run`,
  `native.git.commit`, `native.git.restore` quand `--audit-db` est fourni
  (`auditDenied()` dans `bin/witflag.mjs` ; callback `audit` existant pour
  la branche `files`). Messages d'erreur inchangés.
- Tests : e2e CLI `files create without --allow-write...` et
  `terminal run without --allow-terminal...` (fichier non créé,
  ligne `denied`, contenu absent du journal).

### P0-4 — Erreurs SQLite brutes sur base de sessions invalide (CONFIRMÉ → CORRIGÉ)
- Constat (probe) : `sessions list` sur fichier non-SQLite → stderr
  `file is not a database` ; sur un répertoire → `unable to open database
  file` (détails SQLite internes exposés).
- Correction : `openSessions()` (`apps/cli/src/sessions.mjs`) enveloppe
  l'ouverture + le schéma : toute erreur d'ouverture ressort en
  `Invalid session database`, générique, sans chemin ni détail SQLite.
  Compatibilité : les bases valides existantes s'ouvrent inchangées
  (tests sessions préexistants verts).
- Test : `apps/cli/test/sessions.test.mjs` (+1) : fichier garbage et
  répertoire → message générique exact.

## Contrôles vérifiés sans défaut P0 (preuves)

| Contrôle | Résultat | Preuve |
|---|---|---|
| Clé API absente des sorties (`auth status`, valeur invalide, `config show`, erreurs provider 401 avec corps écho, `listModels` 401) | PASS | probes avec secret factice unique `FAKESECRET-lot05-probe-9f3a51` : jamais présent ; erreurs génériques (`Provider failure: authentication`, `Model discovery HTTP 401`) |
| Vault : secret jamais en argv (stdin uniquement), stderr ignoré, erreurs génériques | PASS (revue) | `vault-windows.mjs:37,45`, `vault-linux.mjs:9,17` |
| `sessions list` : métadonnées seules (id/provider/model), aucun historique | PASS | `sessions.mjs` `list()` ; test session 2 |
| Symlinks/junctions : lecture et création hors workspace refusées | PASS | probes junction Windows : read refusé (aucune fuite), create `Unsupported directory`, rien écrit dehors ; `create.mjs:13`, `native.read` réelpath+lstat |
| Refus d'autorisation avant effet (agent, gateway, fichiers, terminal, git) | PASS | `agent.mjs:73-104` (résultat `denied`, aucun effet), `gateway/index.ts:23`, `auditOperation` ; tests préexistants |
| Configuration invalide/malveillante : fail-closed avant tout appel provider (champ `apiKey` rejeté, secret absent des sorties) | PASS | probe config ; `config.mjs:13,19` + `bin` exit 2 |
| Concurrence quota multi-processus (3 processus, réserve 60/100) | PASS | probe parallèle : 1 RESERVED, 2 REFUSED, restant 40 (`BEGIN IMMEDIATE` + `busy_timeout`, `quota.mjs:7,10`) |
| Processus enfants terminal/MCP : environnement vide, aucun secret hérité | PASS | `process-host.ts:44` (`env` passé = `{}`), `mcp.mjs:9` (`env:{}`) |
| Outils de contexte (index/search/symbols/refresh) : tout passe par `workspaceTools` (chemins sûrs + symlinks) | PASS (revue) | `context-*.mjs` → `workspace.mjs` → gateway + `safeRelative` |

## Validations exécutées (session 3, sur le SHA de la branche)

| Commande | Résultat |
|---|---|
| Tests ciblés (quota/sessions/cli) | 16 pass / 0 fail |
| `npm test` racine | **486 pass / 5 skipped / 0 fail** (491 tests) |
| `npm test --workspace @witflag/cli` | **95 pass / 5 skipped / 0 fail** (100 tests) |
| `tsc --project tsconfig.cli.json` | PASS (exit 0) |
| `witflag doctor` / `terminal doctor` | PASS |
| `node scripts/package-cli.mjs` | PASS (bundle 198.9 kb) |
| `node scripts/run-tests.mjs --list` | 151 fichiers (runner racine découvre toujours la CLI) |

Écart vs baseline session 2 (481 pass) : **+5 tests de régression LOT-05**
(quota +1, sessions +1, CLI +3) = 486, arithmétique exacte.
Les 5 skipped sont les tests live gatés par variables d'environnement
(3 fichiers : providers-live, vault-live, browser-live hors job dédié).

Couverture providers : tests **simulés** uniquement (transports mockés,
ollama injoignable en local) — providers live **NOT TESTED** (aucun
credential dédié). Vault live : **NOT TESTED** localement (mécanisme CI
`witflag-cli-vault.yml`, déclenché uniquement sur `main`/`feat/witflag-cli`
aux chemins vault — non applicable à cette branche, cf. CI ci-dessous).

## CI sur la branche

Les workflows du dépôt ne se déclenchent en `push` que sur `main` /
`feat/witflag-cli`. Pour cette branche : PR #1 créée pour revue
(https://github.com/ABDELHADI2024/witflag-code/pull/1, non mergée) +
`workflow_dispatch` des workflows CLI/type-audit sur la référence de
branche. Sur le commit code `cb6b98f` :

- WITFLAG CLI (événement PR) : **success** —
  https://github.com/ABDELHADI2024/witflag-code/actions/runs/48982048851
- WITFLAG CLI (dispatch branche) : **success** —
  https://github.com/ABDELHADI2024/witflag-code/actions/runs/48982056687
- WITFLAG CLI type audit (dispatch branche) : **success** —
  https://github.com/ABDELHADI2024/witflag-code/actions/runs/48982059305

Le présent rapport est ensuite commité tel quel ; la CI du SHA final
incluant ce commit docs est revérifiée avant verdict (voir checkpoint).

## Stockage / nettoyage

Sources sous `T:\Agent code\witflag-code2` (7 fichiers synchronisés,
contenu à vérifier par hash au push). Opérations techniques (install,
tests, packaging) dans un temporaire C supprimé après publication, cache
Playwright téléchargé pour les tests supprimé, probes supprimées.
État git du clone `T:` toujours **BLOCKED** par AirLiveDrive (détails
session 2) — GitHub fait foi.

## Verdict

**LOT-05 CLÔTURÉ — GO LOT-01** si la CI requise sur le SHA final de la
branche est verte (runs liés au checkpoint). Aucun P0 confirmé ne reste
ouvert : 4/4 corrigés avec tests de régression.

Prochaine étape : **LOT-01 — contrats providers**.
