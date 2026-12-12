# LOT-02 — CLI/TUI : commandes `github` et `mission` (2026-12-12, session 5)

Dépôt : ABDELHADI2024/witflag-code
SHA de départ : `5f913e6fb451dcf12938fa090f5bffac4dd83ba3` (`origin/main`,
vérifié `ls-remote`, inchangé depuis la contre-vérification).
Branche : `feat/lot-02-cli-tui`, PR ouverte vers `main` (revue ;
merge uniquement sur instruction explicite).
SHA final : HEAD de la branche après les commits ci-dessous (`git log`).

## Autopsie préalable

- Aucune intégration GitHub dans le dépôt (zéro occurrence
  `api.github.com`/`octokit` dans `apps/cli` et `packages/`) : la commande
  `github` est donc construite sur les conventions existantes —
  transport injectable et lectures bornées (`models.mjs`), résolution
  de secret environment-first (`credentials.mjs`), gardes
  `--allow-read`/`--allow-write` + confirmation TTY (`git.mjs`,
  `files`), audit `started/returned/failed` + refus `denied` (LOT-05).
- `MissionStore` (`packages/persistence/src/mission-store.ts`) exposait
  déjà `savePlan/recordTransition/recordResult/load/latest` ; il
  manquait `list()` (ajouté, métadonnées seules) et l'annulation
  (client CLI `apps/cli/src/mission.mjs`, une seule écriture atomique).
- Chat/TUI existants (`chat`, `tui`, `tui-status`, `tui-stream`, tests
  associés) : parcours inchangés dans ce lot ; aucun sélecteur
  `github`/`mission` n'existe dans le contrat TUI actuel (écart
  documenté ci-dessous, non bloquant pour le périmètre CLI).

## Matrice des commandes livrées

| Commande | Args requis | Effet | Permissions | Sortie |
|---|---|---|---|---|
| `github status` | `--repo OWNER/NAME` | `GET /repos/{owner}/{repo}` | `--allow-read` ; token env optionnel | JSON {full_name, default_branch, open_issues_count, pushed_at, html_url} |
| `github pr list` | `--repo OWNER/NAME` | `GET /repos/{o}/{r}/pulls?state=open` | `--allow-read` ; token optionnel | JSON [{number,title,state,head_ref,html_url}] |
| `github pr view N` | numéro entier > 0 | `GET /repos/{o}/{r}/pulls/{n}` | `--allow-read` ; token optionnel | JSON {number,title,state,head_ref,base_ref,additions,deletions,html_url} |
| `github pr comment N TEXT` | numéro + texte ≤ 64 Kio | `POST /repos/{o}/{r}/issues/{n}/comments` | `--allow-write` **+ TTY + confirmation explicite** ; token **requis** | JSON {id, html_url} |
| `mission list` | `--workspace`, `--mission-db` | lecture catalogue | — | JSON [{mission,revision,state,updatedAt}] |
| `mission show ID` | id | `MissionStore.load` | — | JSON mission complète (plan/tâches/événements) ; inconnu → erreur avant tout effet |
| `mission latest` | — | `MissionStore.latest` | — | JSON ; absent → `No mission found` |
| `mission cancel ID` | id | tâches pending/running → `cancelled` via `recordResult` (écriture unique) | `--allow-write` ; audit `native.mission.cancel` | JSON mission relue ; inconnue/terminée → erreur avant écriture, état inchangé |

Choix consignés (détails ordinaires absents du dépôt) : token GitHub
résolu depuis `GITHUB_TOKEN` puis `GH_TOKEN` (environnement uniquement —
le Vault existant est scopé aux providers du catalogue) ; lectures
anonymes autorisées sans token, écriture refusée sans token **avant**
tout appel réseau ; dépôt explicite via `--repo` (pas de parsing de
`git remote`, cohérent avec les options explicites du CLI) ; erreurs
HTTP génériques `GitHub request failed (HTTP n)` sans corps ni token.

## Garde-fous prouvés (tests, transport simulé)

- `apps/cli/test/github.test.mjs` (6 tests, vrai module `github.mjs`,
  transport capturant) : en-tête Bearer exact et absence d'en-têtes
  sensibles dans les sorties ; lecture anonyme sans token ; commentaire
  **sans token refusé avant tout appel transport** (drapeau vérifié) ;
  POST exact `{body}` ; 401 avec corps écho → message générique sans
  secret ; repo/numéro/token invalides rejetés avant transport.
- `apps/cli/test/mission.test.mjs` (3 tests) : `list()` métadonnées
  sans plan ni tâches ; annulation → tâches pending/running annulées,
  état `cancelled`, déjà-terminée et inconnue rejetées sans écriture ;
  bout-en-bout via le vrai `bin` (list/show/latest/cancel, état absent,
  refus sans `--allow-write` audité `denied` et état inchangé, base
  invalide → `Invalid mission database`).
- `apps/cli/test/cli.test.mjs` (+3) : `--help` liste github/mission ;
  lectures github sans `--allow-read` refusées avant réseau ;
  commentaire sans `--allow-write`/TTY refusé et audité (`denied`
  `github.pr.comment`).
- Régressions LOT-05 inchangées et vertes : `sessions list`,
  `quota init/status`, libération de quota sur erreur provider,
  `audit list` sans contenu sensible (suites quota/sessions/audit).

## Exemples exécutés (preuves locales)

- `witflag --help` → lignes `mission …` et `github …` présentes (test).
- `witflag github status --repo o/r` (sans `--allow-read`) → exit ≠ 0,
  `Explicit --allow-read required`, aucun appel réseau.
- `witflag github pr comment 7 hello --repo o/r --audit-db …` → refus,
  ligne d'audit `{tool:'github.pr.comment', status:'denied'}`.
- `witflag mission list/show/latest/cancel --workspace … --mission-db …`
  → parcours complet sur base temporaire (test) ; annulation refusée
  sans `--allow-write` avec audit `denied` et état `planned` inchangé.

## Validation exécutée (sur la branche)

| Commande | Résultat |
|---|---|
| Ciblés github/mission/cli | 23 pass / 0 fail |
| `npm test` racine | **502 pass / 5 skipped / 0 fail** (507 tests) |
| `npm test --workspace @witflag/cli` | **107 pass / 5 skipped / 0 fail** |
| `tsc --project tsconfig.cli.json` | PASS |
| `witflag doctor` / `terminal doctor` | PASS |
| `node scripts/package-cli.mjs` | PASS (217.5 kb) |
| `run-tests.mjs --list` | 153 fichiers (CLI toujours découverte) |

Écarts vs baselines `5f913e6` : racine 490 → **502** (+12 tests LOT-02 :
github 6, mission 3, cli 3) ; workspace 95 → **107** (mêmes +12) ;
skipped inchangés (5 live gatés — providers-live ×3, vault-live,
browser-live hors job dédié, toujours **NOT TESTED** en live).

## Écarts restants (isolés, non bloquants pour ce lot)

- **Reprise de mission (`mission resume`) : NOT IMPLEMENTED** — aucun
  moteur d'exécution de plan n'est branché en CLI à ce jour ;
  `mission show` expose l'état `interrupted` pour le futur LOT concerné.
- **Entrée TUI pour `github`/`mission` : absente** — le contrat TUI
  actuel (`chat`/`tui`, commandes slash) ne les expose pas ; parcours
  CLI couverts et testés, parcours TUI inchangés (tests existants verts).
- GitHub live : **NOT TESTED** (aucun token dédié dans l'environnement) ;
  providers live et Vault live : inchangés (NOT TESTED).

## CI

PR #3 vers `main` + dispatches `witflag-cli.yml`, `witflag-cli-types.yml`,
`lot1.yml` sur la branche (les workflows push ne couvrent pas cette
branche). Sur le commit code+docs `288b062`, les quatre runs sont
**success** :

- WITFLAG CLI (PR) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48989951275
- WITFLAG CLI (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48989948860
- Type audit (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48989951736
- LOT 1 validation (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48989954073

Le présent rapport est ensuite commité avec ces liens ; la CI du SHA
final incluant ce commit docs est revérifiée avant verdict.

## Verdict

**LOT-02 VALIDÉ SUR BRANCHE — PR PRÊTE À RELIRE** : commandes `github`
et `mission` disponibles depuis `--help`, garde-fous avant appel prouvés
par transport capturé et refus CLI audités, baselines dépassées sans
régression (502/107), CI de branche verte sur le SHA livré. Merge sur
`main` uniquement sur instruction explicite.

Prochaine étape : LOT-03 selon instruction.
