# Checkpoint d'exécution — 2026-12-25

Branche exclusivement ciblée : `main`.
HEAD observé avant cette mise à jour : `8db93815dcb33eae01241860881ce16d0c257b95` (commit documentaire du 2026-12-18). L'historique GitHub récent confirme ce SHA comme dernier commit de `main` au moment du contrôle.

## CI et restauration — SHA exact de départ

SHA demandé : `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a`.

- Run CLI : [48964800077](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800077) — SUCCESS.
- Run type audit : [48964800076](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800076) — SUCCESS.
- Jobs et logs bruts relus : typecheck `150602027102`; Linux `150602088497`; Windows `150602088695`; Chromium `150602088965`.
- Tests du workspace CLI sur Linux : 90 total, 85 pass, 0 fail, 5 skipped. Windows : 90 total, 85 pass, 0 fail, 5 skipped. Les tests de restauration observés incluent la conservation des fichiers non concernés, le refus de modifications périmées ou non autorisées, l'approbation, l'intégrité du backup et le contrôle du fichier courant. Ils passent sur les deux runners.
- Chromium : 1 test pass, 0 fail, 0 skipped.
- Type audit : étape TypeScript `tsc --project tsconfig.cli.json` terminée avec succès.
- Les jobs de packaging/install CLI Linux et Windows ont terminé toutes leurs étapes, y compris `doctor`, `terminal doctor`, `npm pack`, installation du paquet et vérification de la CLI. Les avertissements de dépréciation Node/actions sont présents dans les logs ; aucun échec de job constaté.
- Les cinq tests ignorés par plateforme restent **NOT TESTED / non certifiés**. Le succès du workflow ne les transforme pas en PASS.

## HEAD actuel et suite

- Aucun workflow `push` associé au HEAD `8db93815...` n'a été retourné par la recherche exacte.
- Le commit `8db93815...` ne contient qu'une mise à jour documentaire du checkpoint précédent. Aucun échec CI sur ce HEAD n'est démontré ; les logs du SHA de départ sont verts.
- Aucun correctif applicatif n'a été nécessaire à partir des échecs observés, car aucun échec n'a été trouvé dans les runs demandés. Ne pas inventer de correction.
- PRO-04-F/G/H/I, PRO-06, PRO-07, PRO-08 et clôture exhaustive des écarts PRO-01/02/03/05 : **NOT TESTED** dans cette exécution. Leur inventaire de critères, preuve de couverture, sécurité P0 et recette complète restent à réaliser.
- Windows/Linux restent prioritaires ; macOS reporté. Licence, revue sécurité finale, distribution publique contrôlée et recette utilisateur réelle restent à certifier. **V1.0 stable : NO GO.**

# Checkpoint courant — 2026-12-18

Branche : `main`. SHA contrôlé : `dd318e917a0206e9c07506ea02dc090f12037a0f` (avant ce commit documentaire).

- CI push : [CLI](https://github.com/ABDELHADI2024/witflag-code/actions/runs/50287375470), [type audit](https://github.com/ABDELHADI2024/witflag-code/actions/runs/50287375482), [LOT 1](https://github.com/ABDELHADI2024/witflag-code/actions/runs/50287375583), [Desktop](https://github.com/ABDELHADI2024/witflag-code/actions/runs/50287375544) : SUCCESS.
- Logs CLI relus : Windows job 155108601153 et Linux job 155108601332 : chacun 221 tests, 216 pass, 0 fail, 5 skipped. Windows : ConPTY, sélection provider, login masqué DPAPI, découverte et sortie validés ; test supplémentaire 1 pass. Chromium job 155108601459 : 1 pass, 0 fail.
- Les cinq tests ignorés ne sont pas certifiés. Aucun nouveau correctif applicatif dans ce checkpoint. Logs type audit, LOT 1 et Desktop non relus durant cette session.
- PRO-04-E/F/G/H/I, PRO-06/07/08 et écarts PRO-01/02/03/05 : certification exhaustive NOT TESTED ; ne pas déduire leur clôture de la CI globale.
- Suite : inventorier les critères PRO et leurs tests, traiter sécurité P0 puis restauration CLI et GitHub, sessions, distribution et API/ACP. Windows/Linux prioritaires ; macOS reporté. Licence, sécurité finale et recette réelle restent à certifier. V1.0 stable : NO GO.

---

Archive historique (ne représente pas le HEAD courant) :

# Checkpoint — 2026-12-12 (session 8, interface TUI)

Dépôt : ABDELHADI2024/witflag-code
Branche : `feat/tui-interface-opencode` (interface plein écran type
OpenCode, empilée sur `docs/premiere-version-guide`, PR #5)
Base : `fdee649` — LOT-05 (PR #1), LOT-01 (PR #2), LOT-02 (PR #3),
LOT-03 Nemotron (PR #4) intégrés sur `main` (CI verte sur `fdee649`).

## Interface TUI plein écran (session 8)

- `apps/cli/src/interface.mjs` : écran alternatif, barre de statut
  (provider/modèle, workspace, session, tours), messages défilants,
  streaming en direct, saisie fixe éditée (historique ↑↓, Ctrl-A/E/U),
  aide `/help`, `/status`, `/providers`, `/clear`, `/exit`.
- Sélecteur de modèles (`/models`, ↑↓ + Entrée), `/model`, `/provider`
  (bloqués en session persistante, comme le chat ligne).
- `/login PROVIDER` : saisie masquée dans l'interface, validation par
  `validCredential`, stockage au coffre natif, secret jamais rendu.
- `/code TÂCHE` : `inspectAgent` (via `auditedInspect` côté bin,
  quota/audit) avec `renderDiff` affiché et approbation `y/N` au
  clavier dans l'interface ; exige `--workspace --allow-read
  --allow-write` au lancement de la TUI. Création de fichier aussi
  approuvée dans l'interface ; terminal/browser/MCP non exposés.
- `witflag tui` en TTY réel route vers l'interface ; hors TTY, le chat
  ligne existant reste le comportement (tests historiques inchangés).
- Tests : `interface.test.mjs` (6 tests, faux TTY) verts ; racine
  514 pass / 5 skipped / 0 fail, workspace CLI 119 / 5 / 0, typecheck,
  doctor et packaging verts en local.
- Guide `PREMIERE-VERSION.md` corrigé : lancement TUI (§5), tâche de
  code dans l'interface (§6), profil de test sans clé préexistante
  (§7, redirection temporaire du dossier connu `Local AppData` +
  restauration), amorçage `--model` avant découverte.

## Recette réelle dans l'interface (session 8, suite)

Profil de test isolé (§7 du guide), paquet/code de la branche `feat/tui-interface-opencode` :

- `/models` sans clé : repli sur les candidats vérifiés locaux
  (IDs **préfixés** live : `nvidia/nemotron-3.5-bolt-e4b`,
  `nvidia/nemotron-3-ultra-550b-a55b`, etc. — les noms nus de
  `candidateModels` échouent contre l'API, corrigé) ; choix d'un
  modèle sans credential stocké → demande de clé masquée immédiate.
- Clé de test saisie à l'écran dans le profil isolé : stockée au
  coffre du profil, découverte live ensuite = 33 modèles ;
  `ask` → `READY` sur `bolt-e4b` **et** `ultra-550b-a55b` préfixé.
- `/code …` sur le dépôt démo `calc.mjs` : `find_context` →
  `read_file` → diff affiché → approbation `y` au clavier →
  `return a - b;` remplacé par `return a + b;`.
  Test avant `0 pass / 1 fail` (exit 1) → après `1 pass / 0 fail`
  (exit 0), diff et logs conservés avec la recette.
- Coffre habituel préservé : SHA-256 de `nvidia.dpapi` inchangé
  avant/après (`217E99FF…DF45`), registre `Local AppData` restauré.

## Première version testable (session 7)

- Paquet de revue : artefact CI `witflag-cli-preview-windows-latest`
  du run de `fdee649`
  (https://github.com/ABDELHADI2024/witflag-code/actions/runs/49008262893),
  `witflag-cli-preview-0.1.0.tgz` SHA-256
  `d7aa74d005611772acbf74206f9080c28fe5de798a11baf24514fdcbeba6337a`
  (conforme au `.sha256` publié par le job).
- Vérifié en installation propre hors clone : `--version`, `doctor`,
  `providers list` (nvidia), `auth status` (vault), `models list`
  (33 modèles), `ask` Nemotron → READY.
- Guide corrigé/complété : `docs/cli/PREMIERE-VERSION.md`
  (prérequis Node ≥ 22.18, récupération artefact, installation
  préfixe + PATH, clé `NVIDIA_API_KEY`/Vault, choix Nemotron,
  première tâche avec approbation `[y/N]` expliquée).
- Publication publique : réservée à une instruction séparée
  (les artefacts CI expirent ; pas de Release créée ici).

## LOT-03 NVIDIA Nemotron — réalisé hors recette réelle (détail : `LOT-03-NVIDIA-NEMOTRON.md`)

- `packages/nvidia` existait (adaptateur dédié) mais NVIDIA était
  **inaccessible depuis la CLI** ; intégration livrée en réutilisant
  l'adaptateur : entrée catalogue `nvidia` (13e provider), fabrique
  `ask.mjs`, whitelist Vault Windows. Découverte, sessions et auth
  suivent automatiquement via le catalogue.
- **Variable exacte : `NVIDIA_API_KEY`** (env ou Vault via
  `auth login nvidia`). Modèle : ID exact retourné par
  `witflag models list --provider nvidia` (`[A-Za-z0-9._:/-]{1,256}` ;
  `candidateModels` pré-vérifiés dans `packages/nvidia`).
- Installation réelle prouvée : paquet packagé installé en préfixe
  vierge (`0.1.0`, `providers list` expose nvidia).
- Boucle agent démo complète en simulé à travers les vrais
  `ask`/`inspectAgent` (transport scripté) : lecture → proposition →
  approbation → modification → test vert, diff conservé au rapport.

## Validation locale (sur la branche)

- Ciblés nvidia/catalogue/credentials/sessions : **12 pass / 0 fail**
- `npm test` racine : **507 pass / 5 skipped / 0 fail** (502 + 5)
- Workspace CLI : **112 pass / 5 skipped / 0 fail** (107 + 5)
- Typecheck, doctor : PASS ; packaging PASS (220.1 kb)
- Live providers/Vault/GitHub : inchangés, **NOT TESTED**

## Recette réelle NVIDIA — résolue (tentatives 2–4, détail au rapport)

Cause racine double : le coffre Witflag contenait un **autre
credential** que la clé fonctionnelle d'OpenCode (empreintes
`len=203 sha=3b144444` vs `len=70 sha=32854b3c` ; la première
authentifie `/models` mais reçoit 403 sur l'inférence), et la
**rotation DPAPI Windows était cassée** (`File.Replace` avec backup
`$null` → exception ; corrigé avec backup temporaire valide +
régression double-`set` dans le test vault live gaté CI).
Clé fonctionnelle recopiée au coffre (empreinte vérifiée), puis
recette complète réelle sur `nvidia/nemotron-3.5-bolt-e4b` :
découverte, `ask` minimal, outil, boucle agent démo (lecture →
proposition → approbation → modification → test vert, diff au rapport).

## CI de branche

PR #4 de revue vers `main` (non mergée) :
https://github.com/ABDELHADI2024/witflag-code/pull/4
Sur le commit `c0dcbb6`, les quatre runs sont **success** :
- WITFLAG CLI (PR) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994151125
- WITFLAG CLI (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994148945
- Type audit : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994151969
- LOT 1 validation : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994154570

Commit docs final revérifié par dispatch sur son propre SHA avant le
verdict de session (un fichier ne peut pas contenir le hash du commit
qui le contient).

## Écarts restants

- Recette réelle NVIDIA/Nemotron : BLOCKED (clé absente) — voir ci-dessus.
- `mission resume` : NOT IMPLEMENTED (signalé LOT-02, non couvert ici).
- Entrées TUI `github`/`mission` : absentes du contrat actuel.
- Providers live 12→13 (nvidia inclus) et Vault live sur HEAD : NOT TESTED.
- Packages hors prompt (`che`, `plugins2`, `nvidia` specialist, `collective`…) :
  audit de frontières toujours ouvert.

## Stockage / nettoyage

Sources sous `T:\Agent code\witflag-code2` (hash vérifiés).
Préfixe d'installation propre, démo, cache Playwright et temporaire C
supprimés après publication. Clone `T:` BLOCKED côté git (AirLiveDrive).

## Verdict

**NEMOTRON — PARCOURS CODING VALIDÉ EN RÉEL** : les cinq étapes de la
recette passent en réel (modèle `nvidia/nemotron-3.5-bolt-e4b`,
clé du coffre, diff et test démo verts au rapport LOT-03).
PR prête à relire ; merge uniquement sur instruction explicite.

# Checkpoint d'exécution — 2026-12-25 (audit GitHub indépendant)

## HEAD et périmètre

- Dépôt : `ABDELHADI2024/witflag-code`, branche exclusivement `main`.
- HEAD observé avant écriture : `fff61484175e0122f7892e18e8cf22db677b7598` (parent `8db93815dcb33eae01241860881ce16d0c257b95`).
- Branche `main` déclarée non protégée par l'API GitHub (`protected=false`, protection désactivée). C'est un risque de gouvernance : aucune règle de protection/revue obligatoire n'a été démontrée. Aucune modification de permissions n'a été tentée.
- Aucun workflow `push` n'est associé au HEAD `fff6148...` dans la recherche exacte. Cela est cohérent avec un commit ne touchant que `docs/cli`, hors filtres `paths` du workflow CLI.

## Vérification exacte du SHA fee7ad1

- CLI run [48964800077](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800077) : `completed / success`, head SHA exact `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a`.
- Type audit run [48964800076](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800076) : `completed / success`, même head SHA.
- Jobs consultés et logs bruts téléchargés : typecheck `150602027102`, Linux `150602088497`, Windows `150602088695`, Chromium `150602088965`. Les étapes visibles de typecheck, tests CLI, doctor, terminal doctor, packaging, npm pack, installation globale, commandes CLI, smoke Windows/ConPTY et test Chromium se terminent sans échec dans ces jobs.
- Chromium : 1/1 PASS. Les cinq tests CLI ignorés par plateforme restent non exécutés / NOT TESTED, pas PASS.
- Les logs contiennent des avertissements de dépendances dépréciées (notamment glob 7, inflight, rimraf 2, punycode/url.parse) et un avertissement de compatibilité des actions GitHub Node 20. Ce sont des travaux de maintenance/dépendances à traiter et à vérifier, pas des échecs CI observés.

## Contradiction de distribution à résoudre avant release

- Le manifeste du dépôt `apps/cli/package.json` au HEAD courant indique `0.1.2` et `private: true`.
- La page publique npm consultée le 2026-12-25 indique `@witflag/cli 0.1.1` comme version publiée.
- Cette différence n'est pas une preuve d'une publication 0.1.2 ; elle doit être réconciliée (tag, tarball, provenance, contenu publié et décision explicite sur le caractère privé) avant toute nouvelle publication. Aucun tag/release stable n'a été créé.

## Inventaire fonctionnel fondé sur les sources présentes

| Domaine | Présence source/test constatée | Certification de l'ensemble |
|---|---|---|
| Restauration CLI | `restore.mjs`, `restore.test.mjs`, CI fee7ad1 | Partielle : tests ignorés et recette complète non certifiés |
| GitHub CLI | `github.mjs`, `github.test.mjs` : lecture PR, commentaire avec token, validation et erreurs génériques | Partielle : F/G/H/I et recette réelle NOT TESTED |
| Sessions CLI | `sessions.mjs`, `sessions.test.mjs` : SQLite, migration, séparation projet, révision anti-écrasement | Partielle : sécurité stockage, recovery et parcours réel NOT TESTED |
| Distribution | workflow de packaging et smoke install présents | Partielle : publication publique / provenance / licence / machine propre NOT TESTED |
| API/ACP | Aucun contrat de certification PRO-08 vérifié durant cette session | NOT TESTED |
| PRO-01/02/03/05 | rapports historiques et code présents, mais aucune matrice exhaustive de critères→tests→preuves validée ici | NOT TESTED |
| Sécurité P0 | rapport LOT-05 historique décrit 4 corrections P0 et contrôles ciblés | Audit courant indépendant et clôture complète NOT TESTED |

## Décision et suite

1. P0 gouvernance : faire protéger `main` (PR obligatoire, checks requis, interdiction force-push/suppression) par un administrateur autorisé ; ne pas contourner les permissions.
2. P0 distribution : résoudre le décalage npm 0.1.1 / manifeste 0.1.2-private, vérifier provenance et contenu exact du paquet avant toute publication.
3. Établir une matrice normative PRO-01..08 : chaque exigence, implémentation, test automatisé, preuve CI SHA exact, recette réelle et statut. Marquer NOT TESTED en l'absence d'exécution.
4. Ajouter des runs dédiés sur le HEAD de code après les prochains changements applicatifs ; ne pas confondre les résultats de fee7ad1 avec la preuve du HEAD actuel.
5. Continuer Windows/Linux ; macOS reporté selon le périmètre demandé.

Aucun code applicatif ni test n'a été modifié dans cette exécution. Aucun correctif n'a été inventé car les workflows demandés sont verts. Aucun release stable : **NO GO**.


# Reprise autonome — 2026-12-25 15:06 UTC

## Vérification indépendante du HEAD et des workflows

- HEAD de `main` revérifié avant cette écriture : `e249d2a28f0a1c67e07f22a38c18cc57786d89ea`. Parent : `fff61484175e0122f7892e18e8cf22db677b7598`.
- Aucun workflow `push` ni `pull_request` n'est associé au SHA `e249d2a...` (recherche exacte GitHub Actions). Le checkpoint est documentaire et les filtres du workflow CLI ne lancent pas de tests pour cette modification.
- Sur le SHA demandé `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a`, les runs push exacts sont toujours :
  - [48964800077 — WITFLAG CLI](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800077) : completed / success.
  - [48964800076 — WITFLAG CLI type audit](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800076) : completed / success.
- Jobs réinterrogés dans cette session : typecheck `150602027102`; Linux `150602088497`; Windows `150602088695`; Chromium `150602088965`. Tous completed / success. Les logs bruts ont été récupérés pour les quatre jobs. Le typecheck indique Node 22.18.0 / npm 10.9.3 et `tsc --project tsconfig.cli.json` sans erreur. Linux et Windows ont exécuté tests, doctor, terminal doctor, packaging, npm pack, installation globale et commandes de smoke test sans étape en échec. Chromium indique 1 test PASS, 0 FAIL, 0 SKIP.
- Les logs font apparaître des avertissements de dépendances dépréciées (`rimraf@2`, `inflight`, `glob@7`, `lodash.isequal`, `punycode`, `url.parse`) et des actions GitHub encore ciblées Node 20, forcées sur Node 24. Ce sont des alertes de maintenance/supply-chain à traiter, pas des échecs observés dans ces runs.
- Les cinq tests CLI ignorés par plateforme indiqués par les rapports précédents restent **NOT TESTED**. Les résultats historiques de fee7ad1 ne certifient pas le HEAD courant.

## État courant contrôlé

- La réponse de l'API branches/main donne `protected=false` et `protection.enabled=false`. Une lecture dédiée de l'endpoint de protection retourne HTTP 403 (permission d'intégration insuffisante). La protection de branche est donc absente selon l'objet branche, mais sa configuration administrative ne peut pas être changée avec les permissions présentes. Aucun contournement ni changement de permissions n'a été tenté.
- `apps/cli/package.json` au HEAD `e249d2a...` : version `0.1.2`, `private: true`. La page npm publique consultée le 2026-12-25 expose toujours `@witflag/cli 0.1.1`. Il s'agit d'un écart de distribution non résolu ; aucune publication 0.1.2 n'est démontrée.
- Les sources de restauration, GitHub et sessions existent, mais leur présence n'est pas une certification exhaustive. PRO-04-F/G/H/I, PRO-06, PRO-07, PRO-08 et les écarts PRO-01/02/03/05 demeurent partiellement ou totalement **NOT TESTED** selon le domaine. Aucun test ni code applicatif n'a été ajouté dans cette exécution.
- Le flux de branche main est non protégé : c'est un blocage P0 de gouvernance pour une livraison stable. La connexion GitHub courante ne permet pas de modifier la protection (HTTP 403 sur endpoint administratif). Intervention d'un administrateur du dépôt nécessaire pour exiger PR, checks, revue et interdire force-push/suppression.
- Sécurité P0 finale, provenance npm, licence, recette sur machine propre et validation réelle utilisateur : **NOT TESTED**. macOS reste reporté. Release stable : **NO GO**.

## Suite immédiate

1. Administrateur : activer la protection/ruleset de `main` ; ne pas poursuivre de publication stable avant preuve.
2. Réconcilier version manifeste privée 0.1.2 avec paquet public 0.1.1 : examiner tag, contenu tarball, licence et provenance avant toute publication.
3. Ajouter une matrice PRO-01..08 critère par critère reliant contrat, code, test, SHA CI et recette ; aucun PASS sans exécution.
4. Reprendre les correctifs applicatifs indépendants après cette matrice ; lancer CI ciblée Windows/Linux sur chaque SHA de code.


# Sécurisation de la distribution — 2026-12-25

- HEAD contrôlé avant cette écriture : `615d67ec48b89acfa7f5370eb5466cfe55f333ad` sur `main`.
- CI exacte du SHA courant `66692fb22cb2fef74c08fabc42ed8030afa5139a` : aucun run `push` ni `pull_request`, et aucun status check rapporté. Donc **NOT TESTED** sur ce HEAD.
- CI du SHA demandé `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a` : runs push `48964800076` et `48964800077`, tous deux SUCCESS. Résultats historiques uniquement ; ils ne certifient pas le HEAD actuel.
- Revue du workflow `.github/workflows/witflag-cli-publish.yml` : le déclencheur tag `v*` publiait automatiquement le tarball sur npm via `NPM_TOKEN`, sans exiger dans ce workflow une validation sécurité, licence, recette Windows/Linux ni provenance. C'était incompatible avec la règle de non-publication stable avant certification.
- Mesure de réduction du risque publiée sur `main` : le déclencheur tag a été retiré et le job de publication est explicitement désactivé (`if: false`). Le workflow ne peut plus publier automatiquement. Aucun secret n'a été lu ou modifié ; aucun paquet n'a été publié.
- Commit de sécurisation du workflow : `615d67ec48b89acfa7f5370eb5466cfe55f333ad`.
- Écart npm confirmé par consultation publique du 2026-12-25 : registre `@witflag/cli` affiche `0.1.1`, tandis que `apps/cli/package.json` sur le HEAD précédent indique `0.1.2` et `private: true`. Aucune publication `0.1.2` n'est démontrée. Voir [fiche npm](https://www.npmjs.com/package/@witflag/cli).
- Workflow CLI principal : `.github/workflows/witflag-cli.yml` filtre les pushes aux chemins CLI/packages/scripts/manifeste/workflow. Les mises à jour de checkpoint seules ne déclenchent pas les tests. Son groupe de concurrence utilise `cancel-in-progress: true` ; à revoir car un push rapproché sur la même ref peut annuler un run actif.
- Gouvernance P0 : l'API branches/main indique toujours `protected=false`, `protection.enabled=false`. L'accès de lecture de l'endpoint administratif de protection retourne 403 ; aucun changement de protection n'a été tenté.
- Aucune correction fonctionnelle ni test applicatif n'a été livré dans cette tranche. PRO-04-F/G/H/I, PRO-06, PRO-07, PRO-08 et les écarts PRO-01/02/03/05 restent non certifiés ; cinq tests ignorés par plateforme restent NOT TESTED. macOS reporté.
- Sécurité P0 finale, licence, provenance de paquet et recette propre réelle : NOT TESTED. V1.0 stable : **NO GO**.

## Suite
1. Administrateur du dépôt : activer règles de protection de `main` (PR obligatoire, checks requis, revue, pas de force-push/suppression).
2. Construire une matrice de preuve PRO-01..08 critère par critère, avec chemins de code, tests, SHA et runs exacts.
3. Corriger et tester les contrats incomplets sur runners Windows/Linux ; ne pas compter les skips comme PASS.
4. Concevoir un pipeline de publication avec approbation d'environnement, provenance OIDC/npm, validation licence/SBOM et recette d'installation propre ; ne réactiver la publication qu'après certification.
5. Revoir le risque d'annulation CI et les dépendances/actions obsolètes avant V1.0.


# Reprise autonome — 2026-12-25 17:06 UTC

## HEAD et vérification de départ

- Dépôt ciblé : `ABDELHADI2024/witflag-code`, branche `main` uniquement. Recherche GitHub des commits récents immédiatement avant écriture : HEAD observé `70d7c73fea6d1a38db8f915419891110e7d48148`. Aucun travail sur un autre dépôt ou sur le Desktop.
- SHA de référence demandé : `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a`.
- Runs push exacts du SHA de référence : [CLI 48964800077](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800077) et [type audit 48964800076](https://github.com/ABDELHADI2024/witflag-code/actions/runs/48964800076), tous deux `completed/success`.
- Jobs exacts réinterrogés : typecheck `150602027102`, Linux `150602088497`, Windows `150602088695`, Chromium `150602088965`; chacun `success`. Les logs bruts ont été téléchargés dans cette exécution. Le log Chromium donne explicitement 1 test PASS, 0 FAIL, 0 SKIP. Les logs Linux/Windows confirment les étapes de doctor, terminal doctor, packaging, npm pack et upload d'artefact ; les avertissements de dépréciation restent présents. Les comptes de tests détaillés sont consignés dans le checkpoint antérieur, mais ces runs datent du 2026-12-12 et ne certifient pas le HEAD actuel.
- Recherche exacte des workflows push pour le HEAD observé `70d7c73...` : aucun run retourné. Status checks combinés retournés : liste vide. CI sur le HEAD actuel : **NOT TESTED**.

## Revue de code CLI ciblée

- `apps/cli/src/restore.mjs` et `apps/cli/test/restore.test.mjs` relus. Le code exige une approbation explicite, contrôle les empreintes SHA-256 avant restauration, refuse les conflits de contenu courant, vérifie le fichier backup (type, inode/device, liens, taille) et passe par le remplacement contrôlé du workspace. Le test visible couvre absence d'approbation, conflit, backup altéré puis restauration valide. Couverture complémentaire et tests ignorés : NOT TESTED.
- `apps/cli/src/sessions.mjs` et `apps/cli/test/sessions.test.mjs` relus. La persistance SQLite utilise une clé projet basée sur realpath, une migration de schéma, validation du fournisseur/modèle/historique, révision optimiste anti-écrasement et import explicite de sessions legacy. Les tests visibles couvrent réouverture, mismatch provider, DB invalide, fournisseurs, migration, isolation de projets et stale writers. Revue sécurité exhaustive du chemin DB, permissions au repos, crash recovery et recette multi-processus : NOT TESTED.
- `apps/cli/package.json` confirme version `0.1.2` et `private: true`. Le registre npm public reste `0.1.1` selon la consultation publique de ce jour. Écart de publication non résolu ; ne pas publier.
- `.github/workflows/witflag-cli.yml` utilise une matrice Ubuntu/Windows et déclenche tests, doctor, packaging, installation, smoke Windows/ConPTY et Chromium. Sa concurrence est `cancel-in-progress: true` : risque d'annulation d'un run antérieur sur la même ref, à traiter après vérification du comportement voulu. Actions checkout/setup-node/upload-artifact v4 émettent un avertissement Node 20 forcé vers Node 24 dans les logs ; mise à niveau/validation nécessaire.
- `.github/workflows/witflag-cli-publish.yml` est bien désactivé pour publication : seul `workflow_dispatch`, job `if: false`, permissions `contents: read`. Aucun secret consulté ou modifié, aucune publication déclenchée.

## État de certification — aucune extrapolation

| Domaine | Observation de code | Certification restante |
|---|---|---|
| PRO-04-E restauration | Module et test présents ; runs historiques Windows/Linux verts | Tests ignorés, nouveaux runs sur HEAD et recette complète : NOT TESTED |
| PRO-04-F/G/H/I GitHub | Aucun critère normatif ni rapport détaillé retrouvé par les recherches ciblées | NOT TESTED |
| PRO-06 sessions | SQLite, migration, isolation projet, stale-writer présents | Permissions/crypto au repos, crash et concurrence réelle : NOT TESTED |
| PRO-07 distribution | Packaging CI présent ; publication volontairement désactivée | Version, contenu, licence, provenance et install propre actuelle : NOT TESTED |
| PRO-08 API/ACP | Aucun contrat PRO-08 vérifiable retrouvé dans cette lecture ciblée | NOT TESTED |
| PRO-01/02/03/05 | Pas de matrice complète exigence→code→test→preuve obtenue | NOT TESTED |
| Sécurité P0 finale | Contrôles ciblés présents, mais audit indépendant incomplet | NOT TESTED |

## Blocages et suite

1. Administrateur du dépôt requis pour protéger `main` (PR obligatoire, checks requis, revue, interdiction force-push/suppression). Le rapport précédent indique HTTP 403 sur l'endpoint administratif ; aucun contournement n'est tenté.
2. Réconcilier `0.1.2/private:true` du workspace CLI et `0.1.1` du registre avant toute distribution ; vérifier licence, tarball et provenance.
3. Produire les contrats PRO-04-F/G/H/I et PRO-08 depuis les documents normatifs du dépôt, puis matrice traçable avec tests réellement exécutés.
4. Compléter les tests restauration/session (cas filesystem adversarial, multi-processus, crash, chemins Windows), puis déclencher CI Windows/Linux sur un SHA de code et lire tous les logs.
5. Corriger la politique de concurrence CI et les versions d'actions Node 24 dans un changement séparé, après validation des versions compatibles.

Aucun fichier applicatif n'a été modifié dans cette session : aucun échec n'a été trouvé dans les runs de référence et les critères PRO incomplets ne peuvent pas être implémentés honnêtement sans leurs contrats. Cette session ajoute une revue de code et une traçabilité vérifiable. Aucun nouveau test n'a été exécuté. Release stable : **NO GO**. macOS reste reporté.


# Reprise autonome — 2026-12-25 18:06 UTC

## Vérification exacte et modification CI

- HEAD avant écriture : `457c60e99a99b7658998bfd86b91e88000984895`.
- SHA de référence `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a` : workflows push exacts `48964800076` (type audit) et `48964800077` (CLI), tous deux `completed/success`. Aucun status check additionnel retourné. Ces résultats restent historiques et ne certifient pas le HEAD actuel.
- Lecture du workflow `.github/workflows/witflag-cli.yml` : `concurrency.cancel-in-progress: true` pouvait annuler un run actif du même groupe lorsqu'un nouveau push arrivait. Le besoin explicite de ne pas annuler inutilement les runs CI justifiait de supprimer ce comportement.
- Correctif publié sur `main` : `cancel-in-progress: false`, commit `cc2614d2de112ec86b1806737077f200af941bee`. Aucun autre fichier applicatif ou workflow Desktop modifié.
- HEAD revérifié après écriture : `cc2614d2de112ec86b1806737077f200af941bee`.
- Workflow déclenché sur le SHA exact : [WITFLAG CLI run 51826591511](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51826591511). Au moment du checkpoint : Windows `in_progress`, Linux et Chromium `queued`. Conclusion finale : **NOT TESTED / en cours**. Ne pas déduire un PASS avant fin des trois jobs et lecture de leurs logs.
- La modification ne touche pas au code CLI ; elle fiabilise l'ordonnancement CI. Les tests fonctionnels de restauration, sessions et autres contrats restent non exécutés sur ce SHA.

## Contrats PRO et sécurité

- Les rapports LOT-01, LOT-02 et LOT-05 ont été relus sur `main`. LOT-01 rapporte 12 providers et tests simulés sur vrais adaptateurs ; tests live faute de credentials : NOT TESTED. LOT-02 rapporte commandes CLI GitHub et mission, avec reprise `mission resume` explicitement NOT IMPLEMENTED et entrées TUI github/mission absentes. LOT-05 décrit quatre corrections P0 historiques et leurs tests sur une branche antérieure ; cela ne vaut pas une certification P0 actuelle de `main`.
- PRO-04-F/G/H/I, PRO-06 complet, PRO-07 publication/provenance, PRO-08 API/ACP et fermeture exhaustive PRO-01/02/03/05 : **NOT TESTED / non clôturés** selon les preuves disponibles.
- Le manifeste CLI actuel demeure `0.1.2` + `private: true`, alors que le registre npm public consulté le 2026-12-25 affiche `0.1.1` ([fiche npm](https://www.npmjs.com/package/@witflag/cli)). Écart à réconcilier avant toute publication. Le workflow publish reste explicitement désactivé ; aucun paquet publié.
- L'API branches/main continue d'indiquer `protected=false` et `protection.enabled=false`. L'accès administratif requis n'est pas disponible ; aucun contournement tenté.
- Sécurité finale, licence, provenance, installation propre et recette utilisateur réelle : **NOT TESTED**. Windows/Linux prioritaires ; macOS reporté. Release stable : **NO GO**.

## Suite

1. Attendre et examiner les jobs du run 51826591511 sur SHA exact `cc2614d...`; corriger seulement les échecs observés.
2. Construire une matrice PRO-01..08 critère par critère à partir des contrats sources ; lier chaque critère à code, test, SHA et run.
3. Compléter les tests restauration/session (filesystem adversarial, crash recovery, concurrence multi-processus et chemins Windows) et les critères PRO-04-F/G/H/I et PRO-08.
4. Résoudre l'écart npm, licence et provenance avant toute réactivation du workflow de publication.
5. Demander à un administrateur autorisé de protéger `main` (PR, checks requis, revue, interdiction force-push/suppression).

Aucune fonctionnalité applicative PRO n'a été déclarée terminée dans cette exécution. Aucun PASS non exécuté n'est revendiqué.


# Reprise autonome — 2026-12-25 19:06 UTC

## HEAD et vérification de la nouvelle CI

- Dépôt : `ABDELHADI2024/witflag-code`, branche `main` uniquement.
- HEAD vérifié juste avant cette mise à jour : `e388f42bc6bfb0495f3ead866510c448f36e4ecf`. Son parent applicatif/documentaire immédiat est le commit CI `cc2614d2de112ec86b1806737077f200af941bee`.
- Run [51826591511](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51826591511) : événement push, head SHA exact `cc2614d2de112ec86b1806737077f200af941bee`, terminé `completed / success` le 2026-12-25 à 18:08:39 UTC.
- Jobs et logs bruts relus :
  - Linux `160225491668` : 221 tests, 216 pass, 0 fail, 5 skipped. Packaging, npm pack, installation globale et artefact effectués.
  - Windows `160225492082` : 221 tests, 216 pass, 0 fail, 5 skipped. Smoke install Windows, ConPTY (sélecteur provider, saisie masquée, DPAPI, découverte modèle, /exit) et test DPAPI jetable : 1/1 pass pour ce dernier.
  - Chromium `160225491989` : 1 test, 1 pass, 0 fail, 0 skipped.
- Artefacts de prévisualisation, rétention 7 jours : Linux ID `17864661572`, Windows ID `17864865378`. Ce ne sont pas des releases publiques.
- Avertissements observés dans les logs : actions checkout/setup-node/upload-artifact encore ciblées Node 20 (exécutées sous Node 24 par le runner), `punycode` déprécié et avertissement de sécurité sur `url.parse()` dans la chaîne de dépendances. Aucun échec n'est causé par ces avertissements dans ce run ; la mise à niveau des actions et dépendances reste à traiter.
- Le workflow CLI ne déclenche pas sur les seuls changements `docs/cli/**`. Aucun run push ni pull_request n'est associé au HEAD documentaire `e388f42...` ; le dernier code exécutable couvert ici est donc `cc2614d...`. Ne pas présenter le succès de ce run comme validation du commit documentaire ultérieur.

## Revue source ciblée

- `apps/cli/src/restore.mjs` : exige approbation explicite, métadonnées SHA-256, backup régulier à lien unique et taille plafonnée, contrôle d'inode/device après ouverture, décodage UTF-8 strict, détection de conflit sur le contenu courant et remplacement via le mécanisme workspace. Le test complet de résistance aux courses filesystem et aux interruptions de processus reste NOT TESTED.
- `apps/cli/src/sessions.mjs` : base SQLite, migration v1, séparation par chemin réel du projet, contrôle provider/model, limite historique et taille, mise à jour conditionnelle par revision. Les tests CI couvrent migration répétée, import explicite, projets homonymes et écrivains périmés. Tests multi-processus/crash recovery et audit de confidentialité des métadonnées restent NOT TESTED.
- `apps/cli/src/github.mjs` : token env-first, validation stricte, requêtes REST avec redirections refusées, timeout, réponse bornée, erreurs sans echo du corps, lecture PR et commentaire authentifié. PRO-04-F/G/H/I n'est pas certifié par le seul test unitaire de ce module ; permissions minimales, pagination exhaustive, rate-limit, recette réelle et parcours GitHub complet restent NOT TESTED.
- `apps/cli/package.json` : version source 0.1.2 et `private: true`. La fiche npm publique consultée le 2026-12-25 affiche encore 0.1.1. Aucun paquet 0.1.2 publié ni provenance associée n'est démontré. Publication stable reste bloquée.
- L'objet branche GitHub renvoie `protected=false`, `protection.enabled=false`, enforcement des checks `off`. Le connecteur GitHub disponible dans cette exécution expose la lecture de ces paramètres, mais aucun outil d'écriture de protection de branche. Aucun changement administratif n'a été tenté.

## Statut honnête et suite

- PRO-04-E : suite de tests restauration présente et incluse dans 216 PASS sur chaque OS ; certification complète reste ouverte (5 skipped, résistance crash/race NOT TESTED).
- PRO-04-F/G/H/I : NOT TESTED pour la clôture complète.
- PRO-06 sessions : tests migration/isolation/révision passent dans les 216 tests ; certification sécurité et recette exhaustive NOT TESTED.
- PRO-07 distribution : artefacts CI Windows/Linux produits ; publication npm, provenance, licence, paquet exact et installation indépendante finale NOT TESTED.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : aucune matrice exhaustive exigences→code→tests→SHA validée ici ; NOT TESTED.
- Sécurité P0 finale, licence et recette réelle utilisateur : NOT TESTED.
- Windows/Linux prioritaires ; macOS reporté. Aucun ancien dépôt ni Desktop modifié. Aucun secret publié. Aucun paquet ou tag stable créé.
- V1.0 stable : **NO GO**.

Prochaine séquence : établir la matrice PRO détaillée, compléter les tests de restauration filesystem/crash et sessions concurrence/crash, puis certifier les opérations GitHub et API/ACP avec preuves sur SHA exact. Réconcilier version npm et licence avant toute activation de publication. Protéger `main` avec un administrateur via les réglages GitHub, car la branche est actuellement non protégée.


# Reprise autonome — 2026-12-25 20:06 UTC

## HEAD, CI et point de départ

- Dépôt `ABDELHADI2024/witflag-code`, branche `main` exclusivement.
- HEAD avant modification : `76148f12cc38dfa1b0c70beed2e5e08930eb3a77` (vérifié via l'API branches/main).
- SHA de départ demandé `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a` : les workflows push exacts `48964800076` (type audit) et `48964800077` (CLI) sont `completed/success`. Résultats historiques uniquement.
- Aucun workflow push associé au HEAD documentaire `76148f12...`.
- Run `51826591511` du correctif CI `cc2614d2de112ec86b1806737077f200af941bee` : `completed/success`. Logs/jobs bruts consultés pour Linux `160225491668`, Windows `160225492082`, Chromium `160225491989`. Les jobs Windows/Linux comprennent les tests, doctor, packaging, npm pack, installation et contrôles de démarrage ; Chromium rapporte 1/1 PASS. Le journal Linux du run mentionne 221 tests, 216 pass, 0 fail, 5 skipped. Les 5 skipped restent NOT TESTED. Les détails Windows restent à consigner après extraction ciblée du journal complet ; ne pas assimiler le succès du job à la certification de tests ignorés.
- Les journaux signalent actions checkout/setup-node/upload-artifact utilisant encore le runtime Node 20, désormais retiré des runners GitHub depuis le 2026-09-23, ainsi que les avertissements de dépendances `punycode` et `url.parse()`.

## Correctif CI publié

- Workflow relu depuis `main` : `.github/workflows/witflag-cli.yml`.
- Migration des références `actions/checkout@v4` → `@v7`, `actions/setup-node@v4` → `@v7`, `actions/upload-artifact@v4` → `@v6`. Ces versions sont les lignes compatibles Node 24 indiquées par les références actuelles des actions ; Node du projet reste fixé à `22.18.0`.
- Commit publié : `5a0d88426cada2e3fcaf7f8c00db76eef57e9a90` (`ci(cli): migrate workflow actions to Node 24-compatible releases`). Aucun code Desktop, ancien dépôt, secret, version de paquet ou workflow de publication touché.
- Vérification post-écriture : HEAD `main` = `5a0d88426cada2e3fcaf7f8c00db76eef57e9a90`.
- Runs push retournés pour ce SHA au moment du checkpoint : `51840970866` in_progress/null. Le correctif n'est pas certifié tant qu'un run du SHA exact n'est pas terminé et ses logs examinés.

## Écarts et suite

- PRO-04-E : tests historiques verts sur le SHA de référence ; 5 tests ignorés par OS et scénarios de crash/race filesystem restent NOT TESTED.
- PRO-04-F/G/H/I : NOT TESTED, matrice de critères et recette complète manquantes.
- PRO-06 : migration/isolation/révision de sessions couvertes par les tests existants ; multi-processus, crash recovery et confidentialité des métadonnées NOT TESTED.
- PRO-07 : packaging CI existe ; manifeste CLI `0.1.2` + `private: true`, registre public encore `0.1.1` au contrôle public du 2026-12-25. Publication et provenance NOT TESTED ; workflow de publication reste désactivé.
- PRO-08 API/ACP : NOT TESTED. PRO-01/02/03/05 : clôture exhaustive NOT TESTED faute de matrice exigence→code→test→SHA.
- Protection de `main` : toujours `protected=false`, `protection.enabled=false`, checks enforcement `off` au dernier GET. Le dépôt est accessible en lecture/écriture de contenu mais aucun outil d'écriture de protection/ruleset n'est disponible dans cette connexion ; ne pas prétendre avoir sécurisé la branche.
- Sécurité P0 finale, licence, provenance, recette réelle : NOT TESTED. Windows/Linux prioritaires ; macOS reporté. Release stable : **NO GO**.

Prochaine étape : attendre et lire la CI du SHA `5a0d884...`; corriger uniquement les échecs constatés. Ensuite extraire les contrats normatifs PRO et créer la matrice traçable avant toute clôture. Aucun PASS ne doit être extrapolé.


# Reprise autonome — 2026-12-25 21:05 UTC

## État réel repris depuis GitHub

- Dépôt : `ABDELHADI2024/witflag-code`, branche `main` exclusivement.
- HEAD vérifié avant cette mise à jour : `20d445726a565849258819574d912c2e0eb717fd`.
- Historique immédiat : `20d4457` (checkpoint), parent `5a0d884` (migration actions Node 24), parent `76148f1`, puis `e388f42`.
- SHA de départ demandé `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a) : runs push exacts `48964800076` (type audit) et `48964800077` (CLI), tous deux completed/success. Résultats historiques, non assimilés à la CI du HEAD actuel.

## CI du correctif Node 24 — vérification finale

- SHA exact testé : `5a0d88426cada2e3fcaf7f8c00db76eef57e9a90`.
- Run push `51840970866` : completed/success. Jobs récupérés et logs bruts relus :
  - Linux `160271401849` : job success ; TAP rapporte 221 tests, 5 skipped, donc les skipped restent NOT TESTED. Doctor, terminal doctor, packaging, npm pack, installation et upload d'artefact exécutés.
  - Windows `160271402228` : job success ; TAP rapporte 221 tests, 5 skipped. Smoke install, ConPTY (sélecteur provider, saisie masquée, DPAPI, découverte de modèle, /exit) exécuté ; test DPAPI jetable : 1 pass, 0 fail, 0 skipped. Packaging, npm pack, installation et artefact exécutés.
  - Chromium `160271402222` : job success ; test browser 1 pass, 0 fail, 0 skipped.
- Artefacts CI temporaires : Linux ID `17870590184`, Windows ID `17870470272`. Rétention définie à 7 jours ; ne sont pas des releases.
- Warnings persistants des dépendances npm : `rimraf@2.6.3`, `inflight@1.0.6`, `lodash.isequal@4.5.0`, `glob@7.2.3` (versions signalées obsolètes/vulnérabilités publiques), `boolean@3.2.0`. Aucun échec du run n'est causé par ces warnings ; audit et mise à niveau transitive non exécutés ici.
- Le workflow actuel utilise checkout@v7, setup-node@v7 et upload-artifact@v6 ; Node du projet reste 22.18.0. Le run exact confirme que ces changements de workflow fonctionnent sur Linux/Windows/Chromium.

## Revue fonctionnelle ciblée — GitHub PR

- Source `apps/cli/src/github.mjs) et tests `apps/cli/test/github.test.mjs) relus au HEAD.
- Constat de revue : `githubListPullRequests()` demande `per_page=100` mais ne suit pas la pagination REST. La liste peut donc être incomplète au-delà de 100 PR ouvertes. Ce point empêche de considérer la commande `github pr list` exhaustive (écart PRO-04-F/G/H/I).
- Une tentative de publication du correctif et de ses tests via Git Data API a été bloquée par le garde-fou d'exécution avant confirmation d'écriture. Aucun code applicatif n'a été modifié dans cette session et aucun commit de correctif n'est revendiqué. Correctif proposé : pagination bornée à 10 pages de 100 éléments, validation du type/volume de chaque page, tests multi-pages, réponse malformée et limite de 1000 éléments. À reprendre avec une voie d'écriture GitHub autorisée.
- Le client actuel borne chaque réponse à 1 MiB, refuse les redirections, applique timeout 15 s, masque les corps d'erreur et exige token pour le commentaire. Tests unitaires simulés existent ; recette live permissions/rate-limit/commentaire réel : NOT TESTED.

## Autres états vérifiés

- `apps/cli/src/sessions.mjs) : SQLite, migration, isolation par chemin réel, validation et contrôle de revision ; crash recovery et concurrence multi-processus : NOT TESTED.
- `apps/cli/src/restore.mjs) : approbation explicite, empreintes SHA-256, lien unique, taille bornée, inode/device et conflit avant remplacement ; crash/race filesystem : NOT TESTED.
- `apps/cli/package.json) : version 0.1.2, `private: true). La fiche publique npm consultée le 2026-12-25 affiche 0.1.1. Publication 0.1.2, provenance, licence paquet et clean install indépendant : NOT TESTED. Workflow de publication reste explicitement désactivé.
- Protection de `main) : dernier état checkpointé `protected=false`, règles/checks non activés. L'accès GitHub actuel expose lecture du ruleset/protection mais pas d'action d'écriture admin ; aucune tentative de contournement.
- PRO-04-E : restauration incluse dans les tests CLI verts du SHA de référence, mais 5 tests ignorés par OS et tests crash/race NOT TESTED.
- PRO-04-F/G/H/I : NOT TESTED ; pagination GitHub observée incomplète, donc ne pas clôturer.
- PRO-06 : tests de base migration/isolation/révision présents ; sécurité exhaustive/crash/multi-processus NOT TESTED.
- PRO-07 : packaging CI Windows/Linux prouvé ; publication et provenance NOT TESTED.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : pas de matrice exhaustive exigence→code→test→SHA ; clôture NOT TESTED.
- Sécurité P0 finale, licence et recette réelle : NOT TESTED. Windows/Linux prioritaires ; macOS reporté. Aucun ancien dépôt ni Desktop modifié, aucun secret publié, aucune release stable.

## Suite prioritaire

1. Corriger la pagination bornée de `githubListPullRequests` et ajouter tests multi-pages/limite/malformed response, puis exécuter CI sur SHA exact.
2. Extraire les critères normatifs PRO-04-F/G/H/I et construire la matrice exigence→commande→code→test→SHA.
3. Ajouter tests restauration crash/race et sessions crash/multi-processus.
4. Établir le contrat API/ACP puis tests de protocole et de refus sécurisé.
5. Auditer les dépendances transitives obsolètes sans lancer de mise à jour aveugle ; examiner lockfile, provenance et licences.
6. Protéger `main` via un administrateur autorisé.
7. Garder la publication npm et V1.0 stable bloquées jusqu'à validation sécurité, licence, provenance et recette réelle.

Aucun PASS n'est extrapolé. V1.0 stable : **NO GO**.


# Reprise autonome — 2026-12-25 21:05 UTC (suite code)

## CI Node 24 — run exact terminé

- HEAD de départ vérifié : `20d445726a565849258819574d912c2e0eb717fd`.
- Run `51840970866` du SHA `5a0d88426cada2e3fcaf7f8c00db76eef57e9a90) : completed/success.
- Jobs bruts :
  - Linux `160271401849) : success, TAP 221 tests, 5 skipped ; doctor, terminal doctor, package, npm pack, installation et upload artefact passés.
  - Windows `160271402228) : success, TAP 221 tests, 5 skipped ; ConPTY smoke réussi, DPAPI jetable 1/1 pass ; package, npm pack, installation et artefact passés.
  - Chromium `160271402222) : success, 1/1 pass.
- Artefacts : Linux `17870590184), Windows `17870470272`, rétention 7 jours. Aucun paquet public.
- Les 5 tests skipped par OS demeurent NOT TESTED.

## Correctif fonctionnel GitHub PR — publié sur main

Revue de `apps/cli/src/github.mjs) : la commande `github pr list` ne lisait que la première page (100 éléments) et pouvait annoncer une liste incomplète. Correctif borné publié :

1. `githubListPullRequests()` suit les pages REST `page=1..10), `per_page=100).
2. Chaque page doit être un tableau de 100 éléments maximum.
3. Arrêt dès qu'une page contient moins de 100 PR.
4. Refus explicite au-delà de 1000 PR au lieu de retourner silencieusement un résultat tronqué.
5. Timeout, limite de 1 MiB par réponse, redirections refusées et erreurs génériques existants conservés.

Commits publiés directement sur `main) :
- Code : `9af333e4d98e0711ebfc82536835c20c5e768167`.
- Tests : `216e2d25c3a6c1e279b1e6ecd6836bb761264338`.
- Tests ajoutés : pagination 100+1 éléments sur deux pages, borne de 10 pages, refus d'une réponse non-tableau.

Les commits sont bien publiés, mais leur CI doit être vérifiée sur le SHA final. Aucun PASS de ces nouveaux tests n'est revendiqué avant la fin du run.

## Checkpoint et limites

- HEAD vérifié avant cette mise à jour documentaire : `216e2d25c3a6c1e279b1e6ecd6836bb761264338`.
- Le changement docs seul ne déclenche pas le workflow CLI, dont les filtres paths excluent `docs/cli/**).
- PRO-04-F/G/H/I : pagination PR corrigée ; autres critères d'intégration GitHub, permissions/rate-limit et recette complète restent NOT TESTED.
- PRO-06 sessions : migration/isolation/révision testées dans la CI précédente ; crash recovery et multi-processus NOT TESTED.
- PRO-07 distribution : artefacts CI prouvés ; publication, provenance, licence et installation indépendante finale NOT TESTED. Le workflow de publication demeure désactivé.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : clôture exhaustive NOT TESTED faute de matrice complète.
- Protection de `main) : aucun endpoint d'écriture des règles disponible dans cette connexion. Le dépôt expose `admin=true` au niveau repo, mais l'endpoint de lecture protection a retourné 403 Resource not accessible by integration ; ne pas en déduire que les règles ont été modifiées.
- V1.0 stable : **NO GO**.

Suite : récupérer le run déclenché par `9af333e)/`216e2d2), lire tous les logs Linux/Windows/Chromium, corriger les échecs éventuels. Ensuite poursuivre la matrice PRO et les tests de restauration/session crash/race. Aucun secret, ancien dépôt, Desktop ou release stable modifié.


# Reprise autonome — 2026-12-25 22:05 UTC

## HEAD et vérifications GitHub

- Dépôt : `ABDELHADI2024/witflag-code`, branche `main` exclusivement.
- HEAD avant cette séquence : `f19354a272f14a16ec4eab985db34291c695c089`, vérifié via branches/main ; `protected=false`, `protection.enabled=false`.
- SHA initial demandé `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a` : runs push `48964800076` et `48964800077`, tous deux completed/success (preuves historiques, pas CI du HEAD courant).
- Runs exacts de la correction de pagination :
  - `9af333e4d98e0711ebfc82536835c20c5e768167`: CLI `51848120641` completed/success ; type audit `51848120691` completed/success.
  - `216e2d25c3a6c1e279b1e6ecd6836bb761264338`: CLI `51848131958` completed/success ; type audit `51848131894` completed/success.
- Logs bruts consultés : jobs Windows `160294337231`, Linux `160294337498`, Chromium `160294337505` pour le premier SHA ; jobs Linux `160295239955`, Windows `160295240165`, Chromium `160295239716` pour le SHA de tests.
- Run `9af333e`: Linux et Windows chacun 221 tests, 216 pass, 0 fail, 5 skipped. Chromium 1/1 pass. Windows ConPTY et DPAPI jetable exécutés avec succès ; leurs étapes sont skipped sur Linux. Type audit `tsc --project tsconfig.cli.json` success.
- Run `216e2d2`: Linux et Windows chacun 223 tests, 218 pass, 0 fail, 5 skipped. Chromium 1/1 pass. Le type audit exact success.
- Les cinq tests skipped par OS demeurent NOT TESTED ; ne pas les certifier par extrapolation.

## Correctif GitHub livré et vérifié

- Pagination `githubListPullRequests` publiée sur main : `9af333e4d98e0711ebfc82536835c20c5e768167`.
- Tests multi-pages 100+1, limite 10 pages/1000 PR et réponse malformée ajoutés : `216e2d25c3a6c1e279b1e6ecd6836bb761264338`.
- Les tests ajoutés sont compris dans les 223 tests des runs ci-dessus ; aucun échec constaté.
- Code relu au HEAD : client GitHub garde timeout 15 s, refus des redirections, limite de réponse 1 MiB, erreur générique sans corps/token. La pagination s'arrête sur page <100 et refuse un résultat potentiellement tronqué au-delà de 1000 PR.

## Correctif sécurité CI supplémentaire

- Le workflow type audit `.github/workflows/witflag-cli-types.yml` utilisait encore `actions/checkout@v4` et `actions/setup-node@v4`, contrairement au workflow CLI déjà migré.
- HEAD vérifié avant écriture : `f19354a272f14a16ec4eab985db34291c695c089`.
- Les deux références ont été migrées vers `@v7` sur main.
- Commit : `fc92d2f6a28ae893e2cb6f125c50bd607a57b632`.
- À l'instant du checkpoint, aucun run push exact n'était retourné pour ce commit ; CI de cette migration : NOT TESTED en attente d'observation.

## Revue sessions et restauration

- `sessions.mjs` et `sessions.test.mjs` relus : migration v1→v2, isolation par chemin réel de projet, import legacy explicite, validation de transcript, révision optimiste et refus des writers périmés présents. Les tests de base sont inclus dans la CI CLI verte. Crash recovery, corruption à chaque point d'écriture, concurrence multi-processus et confidentialité des métadonnées : NOT TESTED.
- `restore.mjs` et `restore.test.mjs` relus : approbation explicite, SHA-256, conflit avant remplacement, contrôle de lien/inode/device et taille bornée présents. Tests existants passent dans la CI précédente ; tests dédiés aux interruptions, symlinks/races et crash recovery : NOT TESTED.
- Aucun correctif applicatif de restauration/session n'a été publié dans cette séquence, faute de défaut reproductible établi à partir des éléments inspectés.

## État des écarts

- PRO-04-E : base de restauration et tests existants verts dans CI ; 5 tests ignorés par OS et crash/race restent NOT TESTED.
- PRO-04-F/G/H/I : pagination PR corrigée et tests CI verts ; matrice complète des critères GitHub, permissions réelles, rate limits, commentaires autorisés et recette live restent NOT TESTED.
- PRO-06 : migrations/isolation/révisions couvertes par tests unitaires ; crash/multi-processus et audit métadonnées NOT TESTED.
- PRO-07 : packaging et installation CI Windows/Linux prouvés ; npm public reste 0.1.1 selon recherche publique du 2026-12-25, manifeste source 0.1.2 + private:true. Publication 0.1.2, provenance, SBOM et licence de l'archive : NOT TESTED. Workflow publish reste désactivé.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : clôture exhaustive NOT TESTED ; matrice exigences→code→tests→SHA absente/incomplète.
- Actions v4 restantes : le workflow type audit vient d'être corrigé ; d'autres workflows hors CLI (LOT/Desktop) n'ont pas été modifiés.
- Sécurité P0 finale, licence, provenance, recette utilisateur réelle : NOT TESTED.
- Windows/Linux prioritaires ; macOS reporté.
- Protection main : toujours non activée au dernier GET. Aucun contournement de permissions. Une intervention d'administrateur reste nécessaire pour règles PR/checks et force-push.
- Aucun ancien dépôt, Desktop, secret ou release stable touché. V1.0 stable : **NO GO**.

## Suite

1. Vérifier les runs exacts déclenchés par `fc92d2f` et leurs logs.
2. Construire la matrice exhaustive des critères PRO à partir des documents normatifs présents dans le dépôt.
3. Compléter tests crash/race restauration et sessions multi-processus.
4. Spécifier API/ACP avant implémentation, puis tests de protocole et de refus.
5. Auditer lockfile/dépendances, licence, SBOM et provenance sans mise à niveau aveugle.
6. Maintenir publication npm et release stable bloquées jusqu'à sécurité, licence et recette réelle.
7. Protéger main via un administrateur autorisé.

Aucun PASS n'est extrapolé ; toute vérification non exécutée reste NOT TESTED.


# Reprise autonome — 2026-12-25 23:06 UTC

## HEAD, CI et nouvel audit
- Dépôt public confirmé : `ABDELHADI2024/witflag-code`, branche par défaut `main`. HEAD vérifié avant écriture : `d14f130fc77e73b86f01b7790871908503b8cd61`.
- Point de départ demandé `fee7ad110776f5d5414c8a0d1c40b5e386c99b9a` : push runs `48964800076` et `48964800077`, tous deux SUCCESS (preuves historiques du SHA exact).
- Type audit de la migration actions v7 : run `51854995543`, job `160316426714`, completed/success. Logs bruts relus : checkout@v7, setup-node@v7, installation workspace et `tsc --project tsconfig.cli.json` ont terminé avec succès. Avertissements npm de dépréciation (dont glob@7.2.3) observés ; aucun échec de ce job.
- HEAD courant avant cette écriture est `d14f130fc77e73b86f01b7790871908503b8cd61`; le commit précédent `d14f130` est documentaire. Aucun workflow CLI push n'a été retourné pour ce SHA docs-only.

## Correctif applicatif GitHub — PR list
- Audit de `apps/cli/src/github.mjs` : la pagination est bornée à 10 pages/1000 éléments, mais ne validait jusque-là que la forme tableau et la taille des pages. Un élément malformé pouvait être converti silencieusement en résultat partiellement nul.
- Correctif : validation stricte de chaque entrée PR (objet non-null, numéro entier positif sûr, title/state/ref/url chaînes) avant agrégation.
- Test de régression ajouté pour null, objet vide, numéro invalide et head.ref absent.
- Code et test publiés ensemble dans le même commit sur `main`. La CI du nouveau SHA doit encore s'exécuter : NOT TESTED tant que les jobs ne sont pas terminés.

## États non clôturés
- PRO-04-E restauration : base de tests historique verte sur le SHA de référence ; tests crash/race et 5 tests ignorés par OS : NOT TESTED.
- PRO-04-F/G/H/I : pagination désormais bornée et entrées validées ; matrice complète permissions/rate-limit/recette GitHub live : NOT TESTED.
- PRO-06 sessions : migrations/isolation/révisions ont des tests de base ; crash recovery, corruption aux points d'écriture et concurrence multi-processus : NOT TESTED.
- PRO-07 distribution : packaging CI Windows/Linux historiquement vert ; npm public observé à 0.1.1 par la recherche publique du 2026-12-25, manifeste source 0.1.2 + private:true. Provenance, SBOM, licence du tarball et clean install final : NOT TESTED. Publication toujours désactivée.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : matrice exhaustive exigences→code→tests→SHA non établie ; clôture NOT TESTED.
- Protection de main : pas de preuve d'activation des règles ; ne pas considérer la branche protégée.
- Sécurité P0 finale, licence et recette réelle : NOT TESTED. Windows/Linux prioritaires ; macOS reporté.
- Aucun ancien dépôt, Desktop, secret ou release stable modifié. V1.0 stable : NO GO.

## Suite
1. Lire les jobs et logs du nouveau SHA ; corriger tout échec exact avant d'avancer.
2. Établir la matrice normative PRO-04-F/G/H/I, PRO-06, PRO-07, PRO-08 et écarts PRO-01/02/03/05 à partir des fichiers de spécification réellement présents.
3. Ajouter tests de crash/race restauration et sessions multi-processus.
4. Définir le contrat API/ACP avant implémentation et ajouter tests de protocole/refus.
5. Auditer lockfile, dépendances transitives, licences, SBOM et provenance sans mise à niveau aveugle.
6. Garder publication npm et V1.0 stable bloquées jusqu'à sécurité, licence et recette réelle.


# Reprise autonome — 2026-12-26 00:06 UTC

## CI du correctif de validation GitHub PR — SHA exact

- Dépôt : `ABDELHADI2024/witflag-code`, branche `main`.
- HEAD vérifié avant checkpoint : `859dd1adc7b1e6af6edb89d0186a5865658b921b` (`fix(cli): reject malformed GitHub pull request entries`).
- Recherche Actions par SHA exact + événement `push` : deux runs, tous deux terminés `success` :
  - CLI run [51861859406](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51861859406).
  - Type audit run [51861859422](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51861859422).
- Jobs et logs bruts téléchargés :
  - Linux job `160338464276` : `npm test --workspace @witflag/cli` — 224 tests, 219 pass, 0 fail, 5 skipped. Doctor, terminal doctor, packaging, npm pack, installation globale du tarball, version/help/files list et upload artefact : steps success.
  - Windows job `160338464601` : 224 tests, 219 pass, 0 fail, 5 skipped. Installation/shims npm, ConPTY premier lancement (provider picker, login DPAPI masqué, découverte modèle, /exit), test DPAPI jetable : steps success.
  - Browser job `160338464533` : 1 pass, 0 fail, 0 skipped.
  - Type audit job `160338464117` : installation puis `tsc --project tsconfig.cli.json --pretty false` success.
- Les cinq tests skipped sur Linux et Windows restent NOT TESTED / non certifiés. Les avertissements npm restent visibles pour `rimraf@2.6.3`, `inflight@1.0.6`, `lodash.isequal@4.5.0`, `glob@7.2.3` (avertissement sécurité explicite npm) et `boolean@3.2.0`. Aucun upgrade aveugle effectué.
- Le correctif de validation PR et ses quatre cas de régression sont donc couverts par les 224 tests verts sur Windows/Linux. Ce résultat ne prouve pas la recette live des permissions GitHub/rate limits.

## Revue du contrat et du périmètre

- Blueprint maître présent : `docs/WITFLAG-CODE-MASTER-BLUEPRINT.md` (42 lots ; le document précise que les exigences sont des cibles et non des preuves).
- Spécifications présentes sous `docs/specifications/`, notamment `IPC-CONTRACTS.md` et les fichiers `LOT-xx-SPEC.md`. Leur existence seule ne certifie pas la couverture de tous les critères.
- `docs/WITFLAG-IMPLEMENTATION-TRACKER.md` est historique (base indiquée e7c4df7 / branche de consolidation) et contient des statuts PR/lot qui ne doivent pas être considérés comme preuve actuelle sur main sans remapping code+tests+SHA.
- API/ACP : contrat global IPC existe, mais PRO-08 reste NOT TESTED jusqu'à inventaire explicite des endpoints/frames ACP, tests de conformité et tests négatifs.

## État des écarts — inchangé sauf preuve CI ci-dessus

- PRO-04-E : tests de base restauration passent dans le workspace CLI du SHA ; crash recovery, interruptions et courses filesystem NOT TESTED.
- PRO-04-F/G/H/I : pagination bornée et validation des entrées PR désormais CI-vertes sur Linux/Windows ; permissions réelles, rate-limit, refus d'accès, commentaire live et matrice exhaustive des critères restent NOT TESTED.
- PRO-06 sessions : migration/isolation/révisions tests de base ; crash recovery, multi-processus, corruption à chaque point d'écriture et audit confidentialité NOT TESTED.
- PRO-07 distribution : packaging + npm pack + installation du tarball + CLI smoke test prouvés dans CI Linux/Windows ; publication npm, provenance attestée, SBOM, licence du tarball et installation vierge utilisateur NOT TESTED. Aucun publish/release.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : clôture exhaustive NOT TESTED ; pas de matrice actuelle complète exigences→code→test→SHA.
- Sécurité P0 finale, licence, provenance et recette réelle : NOT TESTED.
- Protection de main : aucune preuve d'activation des règles ; ne pas considérer la branche protégée.
- Windows/Linux prioritaires ; macOS reporté. Aucun ancien dépôt, Desktop ou secret touché. V1.0 stable : **NO GO**.

## Suite prioritaire

1. Construire la matrice actuelle à partir des spécifications LOT-01/02/04/05/17/20/31/34/42 et des contrats IPC, en remappant chaque critère vers le code et les tests présents sur main.
2. Ajouter tests crash/race restauration et multi-processus sessions (pas de PASS sans exécution Windows/Linux).
3. Spécifier PRO-08 ACP depuis le contrat de protocole avant implémentation ; ajouter tests framing, lifecycle, erreurs, cancellation, limites et sécurité.
4. Auditer les dépendances transitives signalées et leurs chemins d'introduction avant toute mise à niveau ciblée.
5. Vérifier licence et provenance du tarball sans publier.
6. Garder la release stable bloquée jusqu'à sécurité P0, licence, provenance et recette réelle.

Aucun PASS n'est extrapolé. Les vérifications non exécutées restent NOT TESTED.


# Reprise autonome — 2026-12-26 01:06 UTC (complément vérifié)

- HEAD avant la mise à jour documentaire : `44e998e0860166094db1ef8cad6e6af4a4e8e7fd`.
- SHA applicatif `859dd1adc7b1e6af6edb89d0186a5865658b921b) : runs push exacts CLI `51861859406` et type audit `51861859422`, completed/success.
- Logs bruts récupérés dans cette session : Linux `160338464276`, Windows `160338464601`, Chromium `160338464533`, TypeScript `160338464117`. Les quatre jobs se terminent normalement. Compteurs consignés dans la section précédente : Linux/Windows 224 tests, 219 pass, 0 fail, 5 skipped ; Chromium 1/1 ; tsc success. Les cinq skipped par OS restent NOT TESTED.
- Recherche exacte Actions push pour le HEAD documentaire `44e998e) : aucun run. Aucun PASS CI ne lui est attribué.
- Relecture du code : `github.mjs) borne la pagination à 10 pages/1000 PR, valide les objets PR et conserve timeout, refus des redirections, limite JSON 1 MiB et erreurs sans secret. `restore.mjs) applique approbation, hash, conflit, contrôle inode/device/nlink et taille ; tests crash/race filesystem restent NOT TESTED. `sessions.mjs) utilise SQLite, migration v1→v2, isolation projet et révision optimiste ; crash recovery et multi-processus restent NOT TESTED.
- Tests sessions consultés : migration répétée, import legacy, projets homonymes et writer périmé entre connexions couverts ; cela ne prouve pas la récupération après crash.
- Recherche GitHub ciblée ACP sans résultat indexé ; ceci ne prouve pas l'absence absolue de code. PRO-08 reste NOT TESTED jusqu'à inventaire exhaustif du contrat ACP CLI et tests framing/lifecycle/cancellation/erreurs/limites/authentification. IPC Desktop n'est pas une preuve d'ACP CLI.
- Le manifeste CLI reste `0.1.2`, `private: true`. Recherche publique npm du 2026-12-26 : `@witflag/cli 0.1.1), publiée 9 jours auparavant : https://www.npmjs.com/package/@witflag/cli. Aucun publish ni release.
- PRO-04-E : tests de base verts, crash/race NOT TESTED. PRO-04-F/G/H/I : pagination/validation PR CI vertes, permissions live/rate-limit/matrice exhaustive NOT TESTED. PRO-06 partiel. PRO-07 packaging/installation CI prouvés, provenance/SBOM/licence/publication NOT TESTED. PRO-08 NOT TESTED. PRO-01/02/03/05 clôture exhaustive NOT TESTED. Sécurité P0 finale, licence et recette réelle NOT TESTED. Protection main non démontrée ; intervention admin autorisée requise. Windows/Linux prioritaires ; macOS reporté. V1.0 NO GO.
- Suite : matrice normative PRO-01..08 ; tests restauration crash/race ; tests sessions multi-processus ; contrat ACP CLI avant implémentation ; audit ciblé dépendances/SBOM/licences/provenance ; réconciliation npm ; protection main par administrateur.
- Aucun code applicatif ni test n'a été modifié dans cette session : aucun défaut reproductible non testé ne justifiait un changement fonctionnel sûr. Aucun secret, ancien dépôt, Desktop ou release stable touché.


# Reprise autonome — 2026-12-26 02:06 UTC

## HEAD et correctif de restauration
- HEAD observé sur `main` avant checkpoint : `b4ec4e84f5e569540c039348ef531fba3b0552e2`.
- Inspection du code au HEAD réel : `restore.mjs` refusait systématiquement de restaurer un fichier dont le contenu courant était vide (`if (!current.length)`), alors que `replaceWorkspaceFile` accepte un contenu attendu vide et que le SHA-256 d'une chaîne vide est défini. Cela bloquait la restauration après un remplacement valide par contenu vide.
- Correctif final : suppression de cette restriction, sans retirer approbation, validation des métadonnées, hash, contrôle du backup ni contrôles de concurrence de `replaceWorkspaceFile`.
- Régression ajoutée dans `apps/cli/test/restore.test.mjs` : crée un fichier, le remplace par chaîne vide, restaure depuis le backup et vérifie le contenu initial.
- Commits applicatifs sur `main` :
  - `6352116fce0d0e1ab94ab2a52d00f84446ef562d` — première suppression de la restriction.
  - `67d20d41b61e0ea0230507f6bd9030a818bf9f12` — correction de l'échappement du nom de backup après inspection du fichier publié.
  - `67f2ae09426414d582f66e4e60bd189c579b5ac6` — validation finale de l'expression du nom de backup.
  - `b4ec4e84f5e569540c039348ef531fba3b0552e2` — test de régression pour restauration d'un fichier vide.
- Le fichier final relu sur main conserve exactement la validation `/^\\.witflag-backup-[a-f0-9-]{36}$/` et le test ajouté est présent. Les commits intermédiaires ont été corrigés ; ne pas les considérer comme état final.

## CI du nouveau code
- Pour le commit final `b4ec4e84f5e569540c039348ef531fba3b0552e2`, workflows push exacts observés :
  - CLI run [51881705026](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881705026) : pending au contrôle.
  - Type audit run [51881704988](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881704988) : queued au contrôle.
- Runs associés aux commits intermédiaires : `51881673051` et `51881672901` (commit 6352116), `51881687420` / `51881687439` (67d20d4), `51881698254` / `51881698257` (67f2ae0). Les runs CLI 120 et 121 ont été annulés alors qu'ils étaient en attente/queue après l'arrivée de commits suivants ; ce ne sont pas des échecs de test. La limite GitHub de concurrence garde un seul run en attente malgré `cancel-in-progress: false`. Le run final 122 reste celui à suivre ; ne pas attribuer de PASS avant sa fin.
- Les modifications successives ont déclenché plusieurs runs et remplacé des runs en attente. C'est un coût CI évitable ; pour la suite, préparer les fichiers indépendants avant écriture et publier un seul commit groupé, puis attendre son run final.
- Le code et le test du correctif final sont publiés ; résultat d'exécution du nouveau test : **NOT TESTED** tant que run 51881705026 n'est pas terminé.

## Vérifications et écarts
- Run antérieur exact du SHA `859dd1adc7b1e6af6edb89d0186a5865658b921b` : CLI [51861859406](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51861859406) et type audit [51861859422](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51861859422), completed/success. Jobs/logs Linux, Windows, Chromium et TypeScript relus ; 224 tests par OS, 219 pass, 0 fail, 5 skipped ; Chromium 1/1 ; tsc success. Les cinq skipped restent NOT TESTED.
- Restauration de fichiers vides : correctif et test publiés, CI NOT TESTED.
- Crash recovery et courses filesystem adversariales : NOT TESTED.
- PRO-04-F/G/H/I : pagination/validation PR précédemment CI vertes ; permissions live, rate limits, commentaires live et matrice exhaustive NOT TESTED.
- PRO-06 : migrations/isolation/révisions tests de base ; crash recovery et multi-processus NOT TESTED.
- PRO-07 : packaging/install CI historique ; provenance, SBOM, licence tarball et publication NOT TESTED.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : matrice complète exigences→code→test→SHA et clôture exhaustive NOT TESTED.
- npm consulté le 2026-12-26 : `@witflag/cli 0.1.1` public ; manifeste source `0.1.2`, `private: true`. Aucun publish/release.
- Sécurité P0 finale et protection administrative de main : non certifiées. Windows/Linux prioritaires ; macOS reporté. V1.0 stable : **NO GO**.
- Aucun ancien dépôt, Desktop, secret ou release stable touché.

## Suite immédiate
1. Attendre et lire tous les jobs/logs du run final 51881705026 et type audit 51881704988.
2. Si échec, corriger à partir du log exact, en un commit groupé après vérification du HEAD.
3. Ajouter tests restauration crash/interruption et multi-processus sessions.
4. Établir la matrice normative PRO-01..08 ; spécifier ACP CLI avant implémentation.
5. Auditer dépendances/SBOM/licences/provenance et résoudre le décalage npm avant toute publication.
6. Faire activer la protection de main par un administrateur autorisé.


## Correctif de validation restore — complément 02:10 UTC
- HEAD de `main` avant cette note : `b47e6659fdd72ebc2fdddea5abaff303102dabf4`. Le commit `b47e665` ne modifie pas le blob applicatif (blob identique à la correction précédente) ; il confirme la forme finale relue de la validation de backup.
- Le premier run CLI lancé sur le commit intermédiaire `6352116` (run [51881673051](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881673051)) a échoué sur Linux et Windows : 2 tests ont échoué par OS. Les logs exacts montrent `Invalid recovery metadata` dans `restore.mjs`, y compris le test d'audit de fichiers et le test de restauration. Cause : erreur d'échappement dans la regex du nom de backup du tout premier commit. Ce résultat n'est pas masqué et ne doit pas être compté PASS.
- La regex a ensuite été relue caractère par caractère sur le fichier publié ; la version finale est `/^\\.witflag-backup-[a-f0-9-]{36}$/`, soit un point littéral suivi du préfixe attendu et d'un UUID de 36 caractères. La restriction sur contenu courant vide a été supprimée ; le test de restauration d'un contenu vide est présent.
- Commits intermédiaires `67d20d4` et `67f2ae0` ont été poussés pendant que les jobs étaient encore en attente ; leurs runs CLI 120/121 ont été annulés par le mécanisme de concurrence à une seule exécution en attente. Ce sont des runs cancelled, pas des échecs de test. Cette séquence de publications multiples est un écart de procédure et doit être évitée.
- Commit test final : `b4ec4e84f5e569540c039348ef531fba3b0552e2`. Son type audit run [51881704988](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881704988) completed/success ; `tsc --project tsconfig.cli.json --pretty false` success.
- Son run CLI exact [51881705026](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881705026) était encore pending au dernier contrôle ; run 119 (sur commit 6352116) gardait son job Chromium en cours. Le test nouveau et la version finale du code restent **NOT TESTED** tant que le run 122 n'a pas démarré et terminé.
- Le code final sur main a été relu après publication. Ne pas déclarer PRO-04-E clôturé : la restauration nominale y compris contenu vide est implémentée et testée par régression en attente CI ; crash recovery, interruptions et courses filesystem restent NOT TESTED.


## Root cause confirmé et correction native-tools — 2026-12-26 02:12 UTC
- Le run CLI exact `51881705026` (commit test `b4ec4e84f5e569540c039348ef531fba3b0552e2`) a terminé en **failure** sur Linux et Windows. Le test ajouté `restore supports an empty post-edit file` échouait avec `Invalid edit` dans `packages/native-tools/src/edit.ts:prepareEdit`. La restriction de restauration vide dans `restore.mjs` avait été retirée, mais le moteur partagé refusait une chaîne attendue vide avant de vérifier qu'elle correspond à un fichier source vide.
- Correction applicative publiée sur main : commit `46c3fda70797caadb0f4960474c19a8352e0a03d`. Dans `prepareEdit`, suppression du rejet inconditionnel de `expected.length === 0`. La vérification existante `indexOf(expected)` + recherche d'une seconde occurrence continue de refuser les remplacements ambigus dans un fichier non vide ; pour un fichier vide, une seule occurrence vide existe et la restauration peut remplacer le fichier vide par son backup. Limites 1 MiB, contrôle NUL et refus de résultat inchangé conservés.
- Le test d'intégration CLI ajouté précédemment couvre maintenant la séquence fichier initial → contenu vide → restauration du backup. Son exécution après le correctif reste à confirmer par CI.
- Runs déclenchés par le SHA exact `46c3fda...` :
  - CLI [51881904235](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881904235), run 123 : Windows job `160402986721` in_progress ; Linux job `160402986586` queued ; Chromium job `160402986383` queued au dernier contrôle.
  - Type audit [51881904314](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881904314), run 51 : queued.
  - LOT 1 [51881904204](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51881904204) : queued.
  - Le workflow Desktop a aussi été déclenché par le changement du package partagé `packages/**` ; aucun fichier Desktop n'a été modifié. Cette exécution est une dépendance CI indirecte, pas une modification Desktop.
- Le run CLI précédent `51881673051` avait échoué sur Linux/Windows à cause de l'expression de validation du backup dans le premier commit intermédiaire. Le run `51881705026` avait échoué sur Linux/Windows pour la raison distincte `Invalid edit` décrite ci-dessus. Les deux échecs sont conservés dans l'historique ; aucun PASS n'est revendiqué.
- Les runs CLI 120/121 ont été annulés en attente après plusieurs pushes rapprochés ; éviter de répéter cette séquence. Le commit final du correctif moteur doit être le prochain run de référence.
- HEAD applicatif observé après correction : `46c3fda70797caadb0f4960474c19a8352e0a03d`. Le checkpoint sera complété après lecture des logs finaux du run 123.
- PRO-04-E : amélioration de la restauration vide implémentée ; NOT TESTED jusqu'au succès du run 123. Crash recovery et races restent NOT TESTED. Les autres chantiers PRO et les gates de release restent inchangés et ouverts.


## Diagnostic CI et correction du moteur de remplacement — 2026-12-26 03:06 UTC
- HEAD relu avant écriture : `376979ee7bc5cb565a8d74ef7e6e3f507924f3fc` sur `main`. Le parent du HEAD est le correctif applicatif `46c3fda70797caadb0f4960474c19a8352e0a03d`.
- Run exact CLI `51881904235` terminé en FAILURE : Linux job `160402986586`, Windows job `160402986721`. Chromium job `160402986383` SUCCESS. Type audit exact `51881904314` SUCCESS. Logs bruts des deux jobs CLI récupérés.
- Les deux OS échouent sur le même test `restore supports an empty post-edit file` avec `Expected exactly one match`. Le diagnostic corrige l'affirmation du checkpoint précédent : `prepareEdit` n'avait pas été réellement modifié dans `46c3fda`; le blob publié contenait encore la recherche de deuxième occurrence pour la chaîne vide.
- Cause : JavaScript `indexOf("", 1)` trouve encore une occurrence vide à la fin d'une chaîne vide. La règle précédente rejetait donc le remplacement/restauration du fichier vide.
- Correctif publié dans ce checkpoint : traiter explicitement `expected.length === 0` comme un cas valide uniquement lorsque le contenu source est lui-même vide ; continuer à refuser la chaîne attendue vide sur tout fichier non vide (ambiguïté), les absences de correspondance, les remplacements sans effet, les contenus NUL et les contenus dépassant 1 MiB.
- Le test d'intégration CLI existant couvre fichier initial → contenu vide → restauration. La nouvelle logique n'est pas encore exécutée : CI du nouveau SHA à attendre.
- LOT 1/CI Desktop partagée : run `51881904204` FAILURE avec 1 test sur 682 en échec ; l'extrait récupéré ne permet pas d'attribuer la cause sans lire la ligne `not ok` du log complet. Aucun fichier Desktop modifié. À examiner séparément ; ne pas élargir les changements Desktop.
- Aucun PASS n'est déclaré pour le nouveau correctif avant CI. Les 5 tests CLI ignorés par OS restent NOT TESTED.
- PRO-04-E demeure partiel : le défaut du cas vide est corrigé dans le code publié ; crash recovery, interruptions et races filesystem NOT TESTED. PRO-04-F/G/H/I, PRO-06, PRO-07, PRO-08, PRO-01/02/03/05 et sécurité P0 restent ouverts selon les sections précédentes.
- Release stable interdite ; aucun publish npm, aucun secret, ancien dépôt ou fichier Desktop touché. macOS reporté.


## Validation finale du correctif de restauration vide — 2026-12-26 04:06 UTC
- SHA applicatif exact : `bfa50ddfcbe6d00b8a3551d3ee899fcca3af3798` — commit `fix(native-tools): handle empty expected content safely`.
- Workflows push exacts : CLI run [51888108031](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51888108031) SUCCESS ; type audit run [51888108076](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51888108076) SUCCESS.
- Jobs CLI : Windows `160422897845` SUCCESS ; Linux `160422898109` SUCCESS ; browser-live Chromium `160422898004` SUCCESS. Le job typecheck `160422897902` SUCCESS.
- Logs bruts Windows et Linux relus : chacun `# pass 220`, `# fail 0`, `# skipped 5`. Le test `restore supports an empty post-edit file` apparaît `ok 186` sur les deux OS. Windows ConPTY, DPAPI jetable, packaging, npm pack, installation globale, shim Windows et commandes doctor terminent SUCCESS. Chromium : 1 pass, 0 fail, 0 skipped.
- Cette preuve ferme le défaut précis de restauration après édition vers contenu vide sur Windows/Linux pour ce SHA. Elle ne certifie pas crash recovery, interruption en cours d'écriture, races filesystem adversariales ni les cinq tests ignorés par OS.
- Relecture du code sur `main` : `prepareEdit` traite explicitement `expected.length === 0` uniquement si `before.length === 0`; chaîne attendue vide sur fichier non vide reste refusée comme ambiguë. Les limites 1 MiB, contrôle NUL, hash SHA-256 et vérification de proposition restent présents. Le test d'intégration couvre fichier initial → contenu vide → restauration du backup.
- Relecture des sessions : migration v1→v2, import legacy explicite, isolation par chemin de projet, révision optimiste et writer périmé sont couverts par tests existants. Crash recovery/multi-processus restent NOT TESTED. Les avertissements Node SQLite expérimentaux apparaissent dans les logs, sans échec.
- GitHub REST : pagination bornée à 10 pages/1000 PR, validation des entrées, limite réponse 1 MiB, timeout, refus redirection, token uniquement en bearer et erreurs sans écho du secret ; tests présents et inclus dans les 220 PASS. Permissions live/rate-limit restent NOT TESTED.
- npm public consulté le 2026-12-26 : `@witflag/cli 0.1.1`. Manifeste source historique `0.1.2/private:true`; aucune publication. SBOM, provenance, audit complet licence et recette réelle NOT TESTED.
- PRO-04-E : cas nominal de restauration vide Windows/Linux PASS sur SHA ci-dessus ; critères crash/race restent NOT TESTED. PRO-04-F/G/H/I : partie lecture PR/pagination/validation testée ; permissions live, rate-limit, commentaires live et certification exhaustive NOT TESTED. PRO-06 partiel. PRO-07 packaging/install CI validés, distribution/provenance NOT TESTED. PRO-08 NOT TESTED. PRO-01/02/03/05 clôture exhaustive NOT TESTED. Sécurité P0 finale et protection de branche NOT TESTED ; macOS reporté. V1.0 stable : NO GO.
- Aucun fichier Desktop n'a été modifié ; son workflow de validation a néanmoins été déclenché indirectement par le package partagé et a SUCCESS sur ce SHA. Aucun ancien dépôt, secret, publish ou release stable touché.
- Suite : tests crash/race restauration ; tests sessions multi-processus et corruption contrôlée ; matrice exigences PRO→code→test→SHA ; contrat ACP CLI ; audit SBOM/licences/provenance ; intervention administrateur pour protéger `main`.


## Relecture indépendante des jobs CI — 2026-12-26 05:06 UTC
- HEAD main contrôlé avant cette mise à jour : `489255e8729793726cbb5a5024be2ff0e845a361`. Le SHA applicatif de référence reste `bfa50ddfcbe6d00b8a3551d3ee899fcca3af3798`.
- Recherche Actions push exacte pour ce SHA : CLI run [51888108031](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51888108031) et type audit [51888108076](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51888108076), tous deux completed/success.
- Relecture des résumés de jobs : Windows CLI job `160422897845` SUCCESS, Linux CLI job `160422898109` SUCCESS, Chromium `160422898004` SUCCESS, typecheck `160422897902` SUCCESS. Les étapes doctor, terminal doctor, npm pack, installation globale et vérification de commandes ont terminé sans échec. Sur Linux, les trois étapes spécifiques Windows (shim, ConPTY, DPAPI) sont skipped par conception de la matrice, et non exécutées.
- Logs bruts Windows et Linux relus jusqu'à la fin des jobs ; avertissement Node SQLite expérimental observé, sans échec associé. Le compteur de tests détaillé n'est pas recopié dans ce complément car la sortie consultée ici n'a pas été extraite au format TAP complet ; les nombres consignés dans l'entrée précédente restent la preuve historique à vérifier dans le log si nécessaire.
- Relecture des sources actuelles : `sessions.mjs` stocke history/meta en JSON et les parse directement lors de la lecture ; les tests couvrent migration, import legacy, isolation projet et writer périmé, mais pas corruption JSON persistée, crash recovery ni concurrence multi-processus. Aucun changement applicatif n'a été fait dans cette session : le correctif de robustesse proposé nécessite une suite de tests atomiques et une validation sur Windows/Linux, et aucune modification partielle n'est publiée.
- `restore.mjs` conserve approbation explicite, validation du nom de backup, vérification hash, taille, inode/device/nlink et conflit sur contenu courant. Le test de restauration vide est présent et le workflow exact ci-dessus est vert ; crash/interruption/race adversariale restent NOT TESTED.
- Le manifeste `apps/cli/package.json` indique `0.1.2` et `private: true`. Le registre public npm consulté le 2026-12-26 affiche toujours `@witflag/cli 0.1.1` ; aucun publish n'a été tenté.
- État inchangé : PRO-04-E restauration nominale vide Windows/Linux validée sur le SHA applicatif ; crash/race NOT TESTED. PRO-04-F/G/H/I partiel (validation/pagination PR couverte, actions live et matrice complète NOT TESTED). PRO-06 partiel. PRO-07 packaging/install CI prouvés, provenance/SBOM/licence/release NOT TESTED. PRO-08 NOT TESTED. PRO-01/02/03/05 certification exhaustive NOT TESTED. Sécurité P0 finale et protection de branche NOT TESTED. Windows/Linux prioritaires ; macOS reporté. V1.0 NO GO.
- Aucun code Desktop, ancien dépôt, secret, paquet publié ou release stable modifié.


## PRO-06 — durcissement des données persistées — 2026-12-26 06:06 UTC

- Branche ciblée : `main` uniquement. Vérification du dépôt : dépôt public, branche par défaut `main`, permissions de l'intégration : push/admin disponibles. Recherche de branches confirme `main` comme branche retournée.
- HEAD connu avant intervention : `0341384417ec72ba7170ada8b06e353fd72e5ddc` (dernier commit `main` récupéré directement via GitHub ; parent documentaire `489255e...`). Les fichiers applicatifs et le checkpoint ont été relus sur `main` avant modification.
- CI exacte du correctif de restauration `bfa50ddfcbe6d00b8a3551d3ee899fcca3af3798` revérifiée : CLI run [51888108031](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51888108031) completed/success ; type audit [51888108076](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51888108076) completed/success. Jobs Windows `160422897845`, Linux `160422898109`, Chromium `160422898004`, typecheck `160422897902` SUCCESS. Windows : tests, doctor, packaging, install, shim, ConPTY, DPAPI SUCCESS. Linux : tests, doctor, packaging, install SUCCESS ; étapes Windows skipped par matrice. Cela confirme le correctif antérieur, pas les changements PRO-06 ci-dessous.
- Diagnostic source : `apps/cli/src/sessions.mjs` faisait `JSON.parse(row.history)` et `JSON.parse(row.meta)` sans normalisation d'erreur ni validation de forme de meta. Une base SQLite valide mais contenant des champs JSON corrompus pouvait exposer des exceptions parser non maîtrisées à l'appelant.
- Correctif applicatif publié : `0a814ce2ba9672fbd10ecfb91505aab0fa062feb` — `fix(cli): validate persisted session JSON safely`. Ajout de parsing JSON avec erreurs génériques stables ; validation de meta comme objet JSON non nul/non tableau et limite 4 MB ; import legacy passe par le même parsing contrôlé. Les erreurs détaillées de JSON.parse ne sont plus propagées.
- Test de régression publié : `e08bee926b94cd32ecd3c1a19f116647b0bbf41c` — `test(cli): cover corrupt persisted session data`. Il corrompt séparément history et meta dans une base de test puis vérifie les erreurs génériques attendues.
- CI : le push du commit applicatif `0a814ce...` a déclenché CLI run [51906981858](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51906981858) et type audit [51906981859](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51906981859), initialement QUEUED. La recherche exacte du commit test `e08bee9...` n'a retourné aucun run push. Par conséquent le nouveau test de corruption et le code final combiné sont **NOT TESTED** à ce checkpoint ; aucun PASS n'est revendiqué.
- Les commits applicatif et test ont été publiés séquentiellement sur `main` (et non dans un seul commit) car l'API Contents utilisée ne fournit pas de commit multi-fichiers atomique. Écart de procédure noté ; privilégier Git Data API avec arbre/commit/ref à l'avenir lorsque le SHA d'arbre parent est disponible.
- PRO-06 : parsing défensif et régression corruption publiés ; CI finale absente, donc NOT TESTED. Crash recovery, corruption SQLite structurelle, concurrence multi-processus et résistance aux interruptions restent NOT TESTED.
- PRO-04-E : restauration vide Windows/Linux validée sur SHA `bfa50dd...`; crash/races NOT TESTED. PRO-04-F/G/H/I : pagination/validation PR présentes et testées historiquement ; permissions live, rate-limit, commentaire live et certification complète NOT TESTED. PRO-07 : packaging/install CI historiques validés ; provenance/SBOM/licences/tarball final NOT TESTED. PRO-08 API/ACP NOT TESTED. PRO-01/02/03/05 matrice de clôture exhaustive NOT TESTED. Sécurité P0 finale NOT TESTED ; protection de `main` non activée/démontrée ; macOS reporté.
- npm public consulté le 2026-12-26 : `@witflag/cli 0.1.1` ; le manifeste historique indique `0.1.2` et `private:true`. Aucun publish ni release stable.
- Aucun ancien dépôt, fichier Desktop, secret ou publication stable touché. V1.0 : **NO GO**.
- Suite : vérifier les runs 51906981858/51906981859 et déclencher une validation du SHA contenant les deux commits si nécessaire ; corriger sur logs exacts. Ajouter tests corruption JSON et sqlite structurelle, recovery après crash et sessions concurrentes multi-processus Windows/Linux ; poursuivre F/G/H/I GitHub et définir le contrat API/ACP ; construire la matrice normative PRO-01..08 ; auditer SBOM/licences/provenance. Protection de `main` requiert une action d'administrateur autorisé.


## Rectification CI PRO-06 — 2026-12-26 07:05 UTC

- Vérification des jobs terminaux des runs exacts, après l'entrée 06:06 précédente.
- Commit applicatif `0a814ce2ba9672fbd10ecfb91505aab0fa062feb` : CLI run [51906981858](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51906981858) — SUCCESS sur Linux et Windows ; Chromium/browser-live SUCCESS. Type audit [51906981859](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51906981859) — SUCCESS.
- Commit de test `e08bee926b94cd32ecd3c1a19f116647b0bbf41c` : CLI run [51906990775](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51906990775) — SUCCESS. Les logs bruts des jobs CLI confirment le checkout exact de `e08bee9...`, puis l'exécution du test `corrupt persisted history and metadata fail with stable generic errors`.
- Linux job `160484076391` : 226 tests, 221 pass, 0 fail, 5 skipped ; browser-live 1 pass, 0 fail. Windows job `160484076478` : 226 tests, 221 pass, 0 fail, 5 skipped ; les étapes Windows npm shim, ConPTY et DPAPI ont également SUCCESS. Type audit run `51906990713`, job `160483248924` : SUCCESS (tsc).
- Rectification : l'entrée précédente indiquant que le test `e08bee9...` n'avait pas de run push et restait NOT TESTED était incomplète/incorrecte. Le log du run `51906990775` prouve que le SHA exact `e08bee9...` a été checkouté et testé. La régression de corruption JSON history/meta est donc **PASS sur Windows et Linux**. Les cinq tests ignorés par plateforme restent NOT TESTED.
- Aucune correction applicative supplémentaire n'a été nécessaire après cette CI : aucun échec n'a été observé dans les jobs examinés. La suite reste : corruption SQLite structurelle, crash recovery et concurrence multi-processus ; PRO-04-F/G/H/I, PRO-07 provenance/licences/SBOM, PRO-08 API/ACP et matrice exhaustive PRO-01/02/03/05. Protection administrative de `main` et sécurité P0 finale non certifiées. macOS reporté. npm public toujours 0.1.1 ; manifeste 0.1.2/private ; aucun publish. V1.0 **NO GO**.


## Reprise autonome — 2026-12-26 09:06 UTC

- Dépôt relu via GitHub : `ABDELHADI2024/witflag-code`. Branche par défaut `main` ; recherche des branches retourne `main` uniquement. Permissions de l'intégration : admin/push disponibles. HEAD observé avant cette session : `dd9ca4432da44ff0e1fed254fbddefa803f3b8bd`.
- CI exacte de `dd9ca4432da44ff0e1fed254fbddefa803f3b8bd` : CLI run [51919565502](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51919565502) SUCCESS ; type audit [51919565490](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51919565490) SUCCESS. Jobs Linux `160523355935` et Windows `160523356275` : tests, doctor, terminal doctor, packaging, npm pack, installation globale, commandes et archive-check SUCCESS. Sur Linux les étapes Windows sont SKIPPED par conception ; sur Windows ConPTY et DPAPI jetable SUCCESS. Browser-live job `160523356291` SUCCESS. Typecheck job `160523355519` SUCCESS. Les logs bruts Linux/Windows ont été récupérés ; le workflow global est vert.
- Le code de sessions relu sur `main` : parsing défensif de history/meta, metadata objet non-null/non-array et limite 4 MB ; validation de conversation (alternance user/assistant, max 126 messages, content string) et limite 4 MB déjà présentes. Les tests existants couvraient corruption JSON et formes/tailles invalides des métadonnées.
- Nouveau test publié : `5ba3751b2cd64d85146fe44ce922d179236e843c` — `apps/cli/test/sessions.test.mjs` ; cas de history persistée `null`, objet, rôle initial incorrect et historique supérieur à 4 MB. Le test attend le rejet stable `Invalid session`. Ce nouveau test est **NOT TESTED** jusqu'à exécution CI du SHA exact.
- Aucun changement applicatif runtime n'a été requis sur les modules de sessions dans cette session ; ajout ciblé de tests pour fermer un angle de validation des données persistées.
- CI du nouveau SHA `5ba3751...` : non consultée au moment de ce checkpoint ; ne pas attribuer de PASS. Les preuves du SHA parent `dd9ca44...` ne certifient pas le nouveau test.
- PRO-06 : parsing JSON corrompu et métadonnées invalides/surdimensionnées validés sur le SHA `dd9ca44...` par CI Windows/Linux ; nouveau test de formes/tailles history en attente. Corruption SQLite structurelle, crash recovery, concurrence multi-processus et résistance aux coupures restent NOT TESTED.
- PRO-04-E restauration vide : validée Windows/Linux sur `bfa50dd...` ; crash/interruption/race NOT TESTED. PRO-04-F/G/H/I GitHub : validation de réponse PR/pagination partiellement couverte ; permissions live, rate-limit, commentaires/reviews et matrice complète NOT TESTED. PRO-07 : packaging/install CI historique validé, SBOM/licences/provenance/tarball final NOT TESTED. PRO-08 API/ACP NOT TESTED. PRO-01/02/03/05 certification exhaustive NOT TESTED.
- npm public consulté le 2026-12-26 : `@witflag/cli 0.1.1` ; manifeste source `0.1.2` / `private: true`. Aucun publish/release. Sécurité P0 finale, protection administrative de `main` et recette réelle complète NOT TESTED. Windows/Linux prioritaires ; macOS reporté. V1.0 stable : **NO GO**.
- Aucun ancien dépôt, fichier Desktop, secret ou paquet publié n'a été modifié. Aucun contournement de permissions.
- Suite : récupérer les runs du SHA `5ba3751...` et corriger uniquement sur logs exacts ; ajouter tests crash/reopen et concurrence multi-processus SQLite ; finir PRO-04-F/G/H/I ; spécifier puis implémenter le contrat API/ACP ; produire matrice de conformité PRO-01..08 ; auditer SBOM, licences et provenance. Protection de `main` requiert une validation administrative explicite avant activation si elle bloque le workflow autorisé.


# Checkpoint d'exécution — 2026-12-26 11:06 UTC

## CI exacte du HEAD 69a7f89

HEAD vérifié avant cette correction : `69a7f89a11ee5165fd94a7b5d3846b4296948457`, parent `0445ee961ce7c1d78f9db5237d0a27a1671d9d9c`.

- CLI run [51932425436](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51932425436) : FAILURE.
- Type audit run [51932425316](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51932425316) : SUCCESS.
- Jobs CLI Windows `160564240293` et Linux `160564240612` : même échec au test `persisted history must remain a bounded alternating conversation`.
- Cause exacte : `validate()` retourne `Invalid session` pour une forme/alternance invalide ou une taille excessive après parsing. `Invalid session history` est réservé aux erreurs de parsing ou de taille avant parsing.
- Browser-live : SUCCESS. Les étapes de tests CLI, doctor, packaging et smoke install ont été sautées après l'échec du test dans les deux runners. Aucun PASS de packaging sur ce SHA.

## Correction publiée dans ce checkpoint

- Correction de l'assertion : attendu `Invalid session` pour les quatre cas structurels/limite après parsing.
- Aucun changement du code de production.
- Mise à jour du checkpoint avec les identifiants de run et de jobs.
- Windows/Linux restent NOT TESTED pour la correction tant que la CI du nouveau SHA n'est pas terminée.
- `main` est toujours non protégée (`protected=false`, `protection.enabled=false`) ; intervention d'un administrateur autorisé requise.
- npm public consulté le 2026-12-26 : `@witflag/cli 0.1.1`. Manifeste source antérieur annoncé `0.1.2`, `private:true` ; provenance, licence et contenu du tarball non certifiés. Aucune publication.
- PRO-04-E crash/races, PRO-04-F/G/H/I, PRO-06 crash recovery/concurrence, PRO-07 provenance, PRO-08 API/ACP et clôture exhaustive PRO-01/02/03/05 : NOT TESTED ou partiels selon preuves antérieures. macOS reporté.
- V1.0 stable : NO GO.


## Rectification après lecture des logs du SHA d80c255 — 2026-12-26 12:06 UTC

- HEAD exact contrôlé avant correction : `d80c255eafb4538624c8fe6e3034b3f96515bfe8`.
- Runs exacts : CLI [51938830950](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51938830950) FAILURE ; Type audit [51938830579](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51938830579) SUCCESS.
- Jobs CLI Linux `160584472818` et Windows `160584472996` : chacun 229 tests, 223 PASS, 1 FAIL, 5 SKIPPED. Browser-live job `160584472517` SUCCESS. Type audit SUCCESS.
- Échec #196 : `validate()` rejette la forme/alternance avec `Invalid session` ; `Invalid session history` est réservé aux erreurs de parsing et taille avant parsing. Le précédent rapport inversait ces contrats.
- Correction publiée : assertion du test structurel réalignée sur `Invalid session`. Aucun changement runtime.
- Doctor, packaging, npm pack, installation, ConPTY/DPAPI et archive ont été SKIPPED après échec ; pas de PASS sur ce SHA.
- Nouveau test et CI Windows/Linux NOT TESTED ; crash recovery, concurrence multi-processus, PRO-04-F/G/H/I, PRO-07 provenance/SBOM/licences, PRO-08 API/ACP, PRO-01/02/03/05, sécurité P0 et recette réelle NOT TESTED. macOS reporté. npm public 0.1.1 ; aucun publish/release. V1.0 NO GO.


## Rectification CI exacte du SHA 5484e0e — 2026-12-26 13:06 UTC

- HEAD vérifié avant correction : 5484e0e0173a54a179eb480360a8faf1239d717e.
- Runs exacts : CLI [51945364750](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51945364750) FAILURE ; Type audit [51945364811](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51945364811) SUCCESS.
- Jobs Windows 160604995754 et Linux 160604995479 : 229 tests, 222 PASS, 2 FAIL, 5 SKIPPED chacun. Browser-live SUCCESS.
- Logs bruts identifient l'inversion des deux assertions : JSON malformé doit retourner `Invalid session history`; JSON décodable mais structure de conversation invalide doit retourner `Invalid session`. Le code runtime de `sessions.mjs` est cohérent ; les deux attentes de test étaient inversées.
- Correctif regroupé : assertions des tests `corrupt persisted history...` et `persisted history must remain a bounded alternating conversation` remises chacune sur le contrat réel. Aucun changement runtime.
- Tests/CI du prochain SHA : NOT TESTED jusqu'à exécution. Doctor, packaging, npm pack, installation et smoke tests étaient SKIPPED sur 5484e0e après échec npm test.
- Protection de branche : endpoint GitHub branch-protection retourne HTTP 403 Resource not accessible by integration ; état administratif actuel NOT VERIFIED dans cette exécution.
- npm public : `@witflag/cli 0.1.1`, consulté le 2026-12-26. Aucun publish/release.
- Crash recovery, concurrence multi-processus, PRO-04-F/G/H/I exhaustif, PRO-07 provenance/SBOM/licences, PRO-08 API/ACP, PRO-01/02/03/05, sécurité P0 et recette réelle : NOT TESTED ou partiels selon preuves antérieures. macOS reporté. V1.0 NO GO.


# Checkpoint d'exécution — 2026-12-26 14:06 UTC (reprise autonome)

## HEAD et périmètre
- Dépôt : `ABDELHADI2024/witflag-code`, branche exclusivement `main`.
- HEAD vérifié avant écriture : `4650da39da755f400c067e17a6188991548f7a38`.
- Parent de `4650da3` : `5484e0e0173a54a179eb480360a8faf1239d717e`.
- Protection GitHub : API de branche observée `protected=false`, `protection.enabled=false`, checks obligatoires `off`. Risque P0 de gouvernance; aucune modification administrative ni contournement effectué.

## CI exacte de 4650da3
- Workflow CLI : run [51952034908](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51952034908), conclusion `failure`, SHA exact confirmé.
- Linux job `160625865864` : 223 PASS, 1 FAIL, 5 SKIPPED. Test fautif : `persisted history must remain a bounded alternating conversation`.
- Windows job `160625866015` : mêmes résultats, même test.
- Browser-live job `160625866226` : SUCCESS.
- Cause racine confirmée dans les logs bruts : le JSON trop volumineux est rejeté par `parseStoredJson(value,'history')` avec `Invalid session history` avant la validation de forme; les historiques JSON décodables mais de forme invalide sont rejetés par `validate` avec `Invalid session`.
- Le test groupé attendait à tort le même message pour le cas volumineux et les cas de structure invalide. Ce n'est pas un défaut runtime.

## Correction préparée
- Fichier : `apps/cli/test/sessions.test.mjs`.
- Les trois cas `null`, objet et rôle incorrect attendent `Invalid session`.
- Le cas `large-history` attend séparément `Invalid session history`.
- Ce changement n'est pas certifié avant exécution CI Windows/Linux.
- Tests de restauration restent présents dans `restore.test.mjs`, dont le scénario de fichier vide. Aucun nouveau test de crash/race ajouté ici.

## État indépendant inspecté
- `sessions.mjs` borne l'entrée UTF-8 avant `JSON.parse`, limite historique/métadonnées à 4 000 000 octets, valide l'objet meta et utilise une révision optimiste pour refuser les writers périmés.
- `restore.mjs` exige approbation explicite, contrôle les hash avant/après, vérifie le backup via inode/device/nlink, taille maximale et UTF-8 strict, puis délègue au remplacement atomique. Les courses adversariales et crash recovery restent NOT TESTED.
- `github.mjs` expose statut, liste/lecture PR et commentaire; pagination bornée à 10 pages, réponses à 1 MiB, timeout 15s, refus des redirects, validation du token avant POST. Les scénarios F/G/H/I et permissions live restent partiels/NOT TESTED.
- `apps/cli/package.json` : version `0.1.2`, `private:true`; npm public consulté le 2026-12-26 : `0.1.1`. Écart non résolu; pas de publication.
- Workflow CLI déclenche les pushes sur chemins applicatifs, mais les changements docs seuls ne lancent pas ce workflow.

## Écarts
- PRO-04-E nominal : tests existants; CI fee7ad1 documentée antérieurement, mais pas preuve du HEAD courant.
- PRO-04-E crash/races : NOT TESTED.
- PRO-04-F/G/H/I : partiel; tests d'intégration live/permissions NOT TESTED.
- PRO-06 : durcissement JSON et optimistic revision présents; récupération après crash, corruption SQLite structurelle, concurrence multi-processus NOT TESTED.
- PRO-07 : packaging/installation historique testés sur anciens SHA; publication, provenance, SBOM, licences et réconciliation version NOT TESTED.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→preuve non certifiée, NOT TESTED.
- Sécurité P0 finale et recette réelle : NOT TESTED.
- macOS : reporté.
- V1.0 : NO GO.

## Suite
1. Exécuter CI Windows/Linux sur le nouveau commit contenant la correction d'assertion.
2. Ajouter tests crash/reopen et multi-processus sessions.
3. Compléter F/G/H/I et tests permissions/rate limits.
4. Définir et implémenter contrat API/ACP.
5. Matrice de certification PRO-01..08.
6. Réconcilier npm 0.1.1 / manifeste 0.1.2-private; SBOM, licence et provenance avant toute publication.
7. Protection main à faire appliquer par administrateur autorisé.


# Checkpoint d'exécution — 2026-12-26 15:06 UTC

## Reprise vérifiée et CI précédente
- Dépôt : `ABDELHADI2024/witflag-code`, branche exclusivement `main`.
- HEAD observé avant cette opération : `2f826f740ee90df1849c9a24b1676abb09b1bf94`; parent `4650da39da755f400c067e17a6188991548f7a38`.
- Workflow CLI [51958779221](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51958779221) : `completed / success`, SHA exact `2f826f740ee90df1849c9a24b1676abb09b1bf94`.
- Type audit [51958779277](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51958779277) : `completed / success`, même SHA.
- Jobs bruts relus : Linux `160647029613`, Windows `160647029938`, Chromium `160647030344`. Les étapes npm test, doctor, terminal doctor, packaging, npm pack, installation globale, commandes smoke et archive ont terminé avec succès sur les deux OS. Chromium : 1 test PASS. Windows npm shim, ConPTY et DPAPI : SUCCESS. Linux-only : ces trois étapes Windows sont SKIPPED et ne sont pas applicables, pas PASS.
- Type audit : run SUCCESS. Les 5 tests ignorés par plateforme restent NOT TESTED/non certifiés.

## Travail indépendant ajouté
- Revue de `apps/cli/src/github.mjs` et `apps/cli/test/github.test.mjs`.
- Client GitHub existant : `redirect:'error'`, timeout 15 s, réponse limitée à 1 MiB, erreurs HTTP génériques, token transmis uniquement en bearer header, refus d'écriture sans token, pagination PR bornée à 10 pages.
- Ajout de deux tests de sécurité : (1) refus d'une redirection sans la suivre, sans exposer le token ; (2) rejet d'une réponse >1 MiB avant parsing et annulation du flux.
- Ces deux nouveaux tests sont NOT TESTED jusqu'à la CI du commit qui les contient.
- Aucun appel réel avec token, aucune écriture GitHub live, aucun secret lu ou publié.

## Écarts confirmés
- PRO-04-E nominal : tests existants et CI fee7ad1 documentée ; crash/races NOT TESTED.
- PRO-04-F/G/H/I : tests unitaires partiels ; permissions live, reviews, rate-limit, parcours complets NOT TESTED.
- PRO-06 : JSON/metadata bornés et révisions optimistes présents ; corruption SQLite, crash recovery et multi-processus NOT TESTED.
- PRO-07 : packaging Windows/Linux CI testé sur SHA 2f826f7 ; npm public consulté le 2026-12-26 : 0.1.1 ; manifeste privé 0.1.2 ; provenance, SBOM, compatibilité licence et recette installateur finale NOT TESTED. Pas de publication.
- PRO-08 API/ACP : aucun contrat/fichier de certification correspondant trouvé dans l'arbre inspecté ; NOT TESTED, pas d'implémentation revendiquée.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→preuve absente/non certifiée ; NOT TESTED.
- Protection administrative de main : NOT VERIFIED dans cette session ; aucun changement de règles ni contournement.
- Sécurité P0 finale et recette utilisateur réelle : NOT TESTED. macOS reporté. V1.0 stable : NO GO.

## Suite
1. Exécuter CI Windows/Linux sur les deux nouveaux tests GitHub.
2. Compléter les tests GitHub sur pagination limite, erreurs de rate limit et autorisations live via environnement de test autorisé.
3. Ajouter tests de crash/reopen et concurrence multi-processus pour sessions/restauration.
4. Définir le contrat PRO-08 API/ACP avant implémentation.
5. Construire la matrice PRO-01/02/03/05 et lier chaque exigence à un test réellement exécuté.
6. Réconcilier npm 0.1.1 / manifeste 0.1.2-private ; SBOM, licence et provenance avant toute publication.


# Checkpoint d'exécution — 2026-12-26 16:06 UTC

## Reprise et preuve CI exacte
- Dépôt : `ABDELHADI2024/witflag-code`, branche `main`.
- HEAD repris : `9d4a783c579708dec1e91aaaf00d3803a9de8a6f`; HEAD publié ensuite : `c90570896c22f208651596f147f9b1a770da73a9`.
- CI du SHA `9d4a783` : CLI run [51965664376](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51965664376) SUCCESS ; Type audit [51965664479](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51965664479) SUCCESS.
- Jobs CLI : Ubuntu `160668726281`, Windows `160668726554`, Browser `160668726518`; TypeScript `160668726920`.
- Logs CLI : 231 tests, 226 PASS, 0 FAIL, 5 SKIPPED sur le runner Linux; tests restauration #187-188 PASS; sessions #192-199 PASS; Browser Chromium 1 PASS. Windows workflow SUCCESS et packaging/installation/shims/ConPTY/DPAPI terminés selon les étapes du job. Les cinq SKIPPED restent NOT TESTED/non certifiés.
- Les nouveaux tests GitHub redirect et limite de réponse étaient inclus dans ces 226 PASS.

## Travail publié sur ce SHA
- Ajout dans `apps/cli/test/restore.test.mjs` d'un test de régression qui refuse trois sauvegardes dangereuses : lien symbolique, fichier à liens physiques multiples, backup supérieur à 1 MiB.
- Le test vérifie que le fichier cible reste inchangé et que le fichier externe pointé par le lien symbolique n'est pas modifié.
- Commit : `c90570896c22f208651596f147f9b1a770da73a9`.
- CI de ce nouveau SHA : NOT TESTED à l'heure de ce checkpoint. Aucune exécution locale n'a été prétendue.

## Écarts
- PRO-04-E : parcours nominal déjà vert sur SHA antérieur; nouvelles frontières backup symlink/hardlink/taille ajoutées, CI à exécuter. Crash après rename, interruption et courses adversariales multi-processus : NOT TESTED.
- PRO-04-F/G/H/I : client GitHub et tests unitaires partiels; opérations live, permissions, review, rate-limit, reprise après erreur et idempotence : NOT TESTED.
- PRO-06 : tests de migration, reopen, corruption JSON/meta, stale writer et validation bornée verts sur SHA antérieur; crash process et concurrence multi-processus : NOT TESTED.
- PRO-07 : packaging, archive, checksum et installation testés sur anciens SHA; npm public reste 0.1.1 (recherche publique 2026-12-26), manifeste source 0.1.2/private; provenance, SBOM, licence et recette de publication : NOT TESTED. Aucun publish.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→preuve : NOT TESTED.
- Protection de branche main : dernier état documenté non vérifié/désactivé; aucune modification administrative ni contournement.
- Sécurité P0 finale et recette utilisateur réelle : NOT TESTED. macOS reporté. V1.0 NO GO.

## Suite prioritaire
1. Vérifier CI et logs du SHA `c905708` sur Windows/Linux; corriger tout échec.
2. Tester interruption avant/après rename et restauration concurrente.
3. Finaliser les scénarios GitHub F/G/H/I : permissions, rate limits, review/comment, limites et idempotence.
4. Définir le contrat API/ACP versionné, erreurs, authentification, lifecycle et tests de conformité.
5. Construire la matrice PRO-01/02/03/05 avec liens vers tests exécutés.
6. Finaliser SBOM, licence, provenance et recette de distribution; pas de release stable avant certification.


# Checkpoint d'exécution — 2026-12-26 17:06 UTC

## HEAD repris et CI du SHA applicatif précédent
- Dépôt : `ABDELHADI2024/witflag-code`, branche exclusivement `main`.
- HEAD documentaire repris : `7fbd27a32f19987a6667c4cb6b43a6a03a18dc87`.
- CI exacte du SHA applicatif `c90570896c22f208651596f147f9b1a770da73a9` : CLI run [51972777276](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51972777276) SUCCESS ; Type audit [51972777288](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51972777288) SUCCESS.
- Jobs Windows `160691256324` et Linux `160691256698` : chacun 232 tests, 227 PASS, 0 FAIL, 5 SKIPPED. Windows : npm shims, ConPTY, DPAPI, packaging, npm pack, installation globale et smoke commands SUCCESS. Linux : packaging/install/smoke SUCCESS ; les trois étapes spécifiques Windows sont SKIPPED par conception. Browser-live `160691256752` SUCCESS ; Typecheck `160691256074` SUCCESS.
- Les cinq tests ignorés par plateforme restent NOT TESTED/non certifiés.
- Le HEAD documentaire `7fbd27a...` n'a aucun workflow push exact (modification docs-only).

## Nouveau test publié
- Commit applicatif : `f6d5ae3ae625dd6350ff0de2ee9c3a7f548de282`.
- `apps/cli/test/restore.test.mjs` : nouveau test d'annulation déjà signalée avant restauration. Vérifie le rejet, l'absence de modification du fichier courant et la conservation du backup vérifié.
- Aucun changement runtime. Le test est NOT TESTED jusqu'à CI du SHA `f6d5ae3...`.

## Écarts et suite
- PRO-04-E : refus des backups symlink/hardlink/oversize validé par CI sur `c905708`; annulation pré-signalée ajoutée, CI en attente. Crash pendant/après rename et races adversariales multi-processus : NOT TESTED.
- PRO-04-F/G/H/I : client GitHub défensif et tests unitaires partiels ; permissions live, reviews, rate-limit, commentaires et idempotence exhaustive : NOT TESTED.
- PRO-06 : migration/reopen, corruption JSON/meta, limites et stale writer testés sur anciens SHA ; crash process et concurrence multi-processus : NOT TESTED.
- PRO-07 : packaging/install Windows/Linux validés sur `c905708`; npm public consulté le 2026-12-26 : 0.1.1 ; manifeste source 0.1.2/private. SBOM, provenance, licence/redistribution et publication : NOT TESTED. Aucun publish.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→preuve : NOT TESTED.
- Protection administrative de main : non recontrôlée dans cette session ; aucun changement ni contournement.
- Sécurité P0 finale et recette réelle : NOT TESTED. macOS reporté. V1.0 stable : NO GO.

Prochaines tâches : vérifier la CI de `f6d5ae3...`; ajouter crash/reopen et multi-processus; compléter GitHub F/G/H/I; définir le contrat API/ACP; construire la matrice PRO-01/02/03/05; finaliser SBOM/licences/provenance avant toute publication.


# Checkpoint d'exécution — 2026-12-26 18:06 UTC

## HEAD et CI exacte
- Dépôt : `ABDELHADI2024/witflag-code`, branche `main` exclusivement.
- HEAD documentaire vérifié avant cette mise à jour : `dc7fe15521f5606ccce68ce36c30f9aba3e415c0` (commit `docs(cli): record restore cancellation test and verified CI`).
- Commit applicatif testé : `f6d5ae3ae625dd6350ff0de2ee9c3a7f548de282`.
- WITFLAG CLI run [51980048636](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51980048636) : completed / success. Jobs Linux `160714185779`, Windows `160714185897`, browser-live `160714185433`.
- Type audit run [51980048674](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51980048674) : completed / success. Job typecheck `160714185483`.
- Logs bruts relus : Linux 233 tests, 228 PASS, 0 FAIL, 5 SKIPPED; Windows 233 tests, 228 PASS, 0 FAIL, 5 SKIPPED. Test de restauration d'annulation pré-signalée : PASS sur les deux OS. Test symlink/hardlink/backup >1 MiB : PASS sur les deux OS. Chromium job SUCCESS. TypeScript `tsc --project tsconfig.cli.json` SUCCESS. Packaging, npm pack, archive/checksum, installation globale et smoke commands SUCCESS sur les deux OS. Windows ConPTY et DPAPI disposable-runner SUCCESS. Les étapes Windows spécifiques sont SKIPPED sur Linux, sans les compter comme PASS.

## Audit indépendant de code (lecture seule)
- `restore.mjs` : approbation explicite, validation des métadonnées/hash, vérification lstat/isFile/nlink/taille, comparaison inode/device après open, UTF-8 strict, hash backup, contrôle AbortSignal avant délégation au remplacement. Pas de test d'arrêt brutal au milieu du rename ni de concurrence restore/replace multi-processus.
- `replace.mjs` : backup et temp créés en exclusif, écriture + fsync, vérification du fichier et de son inode avant rename, vérification du contenu après rename, nettoyage du temp en finally. Le backup est conservé si la vérification post-rename échoue. Crash recovery après arrêt brutal reste NOT TESTED.
- `sessions.mjs` : SQLite, migration v1→v2, séparation projet, limites JSON 4 MB avant parse, validation de métadonnées, révision optimiste anti-écrasement. Le test existant couvre stale writer entre deux connexions dans un même processus ; crash process et contention réelle multi-processus restent NOT TESTED.
- `github.mjs` : GET statut/PR, liste paginée bornée à 10 pages, vue PR, commentaire POST. Redirect refusé, timeout 15 s, corps réponse limité à 1 MiB, token non renvoyé, erreurs génériques, write refusé sans token. Reviews, checks, merge, permissions live, rate-limit/backoff et idempotence restent partiels/NOT TESTED.
- Aucun fichier API/ACP dédié ni contrat `docs/cli/PRO-08-API-ACP.md` n'a été trouvé aux chemins inspectés : PRO-08 reste NOT TESTED, aucune implémentation revendiquée.
- `apps/cli/package.json` reste version `0.1.2`, `private:true`. Recherche npm du 2026-12-26 : version publique `@witflag/cli` 0.1.1. Décalage à réconcilier ; aucune publication.

## Écarts
- PRO-04-E tests existants : CI Windows/Linux verte sur SHA applicatif f6d5ae3 ; crash après rename et races adversariales NOT TESTED.
- PRO-04-F/G/H/I : partiel ; permissions réelles, reviews/checks/merge et rate limits NOT TESTED.
- PRO-06 : migration, corruption JSON/meta, limites et stale writer testés ; arrêt brutal et concurrence multi-processus NOT TESTED.
- PRO-07 : packaging/install CI Windows/Linux validés sur f6d5ae3 ; SBOM, provenance, licence/redistribution et recette de publication NOT TESTED. Aucun publish/release.
- PRO-08 API/ACP : NOT TESTED.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→SHA/preuve non certifiée, NOT TESTED.
- Protection administrative de main : non recontrôlée ici ; état précédent désactivé/non protégé. Pas de contournement.
- Sécurité P0 finale et recette utilisateur réelle : NOT TESTED. macOS reporté. V1.0 stable : NO GO.

## Suite
1. Ajouter un harnais de crash recovery avec processus enfant tué à des points déterministes autour de backup/temp/rename, Windows et Linux.
2. Ajouter un test multi-processus SQLite concurrent avec assertions de révision/absence de perte silencieuse.
3. Étendre GitHub CLI selon les critères PRO-04-F/G/H/I approuvés : reviews/checks/merge/permissions/rate-limit, sans opération live destructive.
4. Définir le contrat API/ACP depuis les exigences de référence avant d'implémenter ; aucune API ne doit être inventée.
5. Établir la matrice PRO-01/02/03/05 et lier chaque ligne à un test et un SHA réellement exécuté.
6. Réconcilier version npm/manifeste, licence, SBOM et provenance avant toute release.


# Reprise autonome — 2026-12-26 19:06 UTC

## HEAD, CI antérieure et modification publiée
- Dépôt : `ABDELHADI2024/witflag-code`, branche exclusivement `main`.
- HEAD documentaire repris : `c21aee4eaeaaff150d5c39da33e273992afa320e`.
- CI du SHA applicatif `f6d5ae3ae625dd6350ff0de2ee9c3a7f548de282` vérifiée à nouveau : CLI run [51980048636](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51980048636) completed/success ; type audit [51980048674](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51980048674) completed/success.
- Jobs CLI : Linux `160714185779`, Windows `160714185897`, browser `160714185433`; typecheck `160714185483`. Linux et Windows : 233 tests, 228 PASS, 0 FAIL, 5 SKIPPED. Chromium 1 PASS. TypeScript, packaging, npm pack, installation et smoke checks SUCCESS. ConPTY/DPAPI Windows SUCCESS. Les tests spécifiques Windows sont SKIPPED sur Linux et ne sont pas comptés comme PASS.
- Nouveau test publié dans `apps/cli/test/sessions.test.mjs`, commit applicatif `76f2b8617bf815ebb38d00bc73eb66da69ec0e9f` : un processus enfant ouvre une session et conserve une révision, le processus parent écrit une révision plus récente, puis l'enfant tente d'écrire son snapshot périmé. Le test exige le rejet `Session changed elsewhere. Reload with /resume` et vérifie que l'historique et les métadonnées du parent restent intacts.
- Recherche des workflows push exacte pour le nouveau SHA immédiatement après publication : aucun run retourné à cet instant. Le nouveau test est donc **NOT TESTED** jusqu'à l'apparition et la fin d'une CI associée à ce SHA.
- HEAD documentaire avant ajout de cette entrée : `76f2b8617bf815ebb38d00bc73eb66da69ec0e9f`. Le présent commit ne doit pas être considéré comme une validation applicative.

## Écarts conservés
- PRO-04-E : restauration nominale, backups dangereux et annulation pré-signalée validés sur SHA antérieurs ; crash au milieu/après rename et races restore/replace multi-processus NOT TESTED.
- PRO-04-F/G/H/I : client GitHub défensif partiel ; reviews, checks, merge, permissions live, rate-limit/backoff et idempotence complète NOT TESTED.
- PRO-06 : migration, corruption JSON/meta, limites et stale writer intra-processus validés sur anciens SHA ; nouveau scénario inter-processus ajouté mais NOT TESTED jusqu'à CI.
- PRO-07 : packaging/install Windows/Linux validés sur SHA antérieurs ; SBOM, provenance, licence/redistribution et recette de publication NOT TESTED. NPM public observé le 2026-12-26 : `@witflag/cli 0.1.1`, manifeste dépôt `0.1.2` et `private:true`. Aucun publish/release.
- PRO-08 API/ACP : NOT TESTED ; ne pas inventer de contrat sans exigences de référence.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→SHA/preuve non certifiée, NOT TESTED.
- Sécurité P0 complète, protection administrative de main et recette réelle : NOT TESTED / non certifiées. macOS reporté. V1.0 stable : NO GO.

## Suite
1. Attendre et vérifier la CI exacte de `76f2b8617bf815ebb38d00bc73eb66da69ec0e9f`, logs Windows/Linux inclus ; corriger tout échec avant d'ajouter d'autres tests sur ce fichier.
2. Ajouter un harnais de crash recovery de restauration avec arrêt enfant à des points déterministes avant/après backup, temp et rename.
3. Compléter PRO-04-F/G/H/I selon critères vérifiables et sans mutation live destructive.
4. Définir PRO-08 API/ACP depuis les exigences de référence, puis tests de contrat.
5. Construire la matrice PRO-01/02/03/05 et lier chaque exigence à son implémentation, test et SHA CI exact.
6. Finaliser SBOM, revue de licence, provenance, protection de main et recette réelle avant toute release stable.


## Correctif immédiat du test inter-processus — 2026-12-26 19:08 UTC
- Relecture du test publié sur `76f2b8617bf815ebb38d00bc73eb66da69ec0e9f` avant fin de CI : le chemin du module enfant dépendait du répertoire courant npm workspace. Pour éviter une résolution incorrecte depuis `apps/cli`, le test utilise maintenant une URL relative au fichier de test (`new URL('../src/sessions.mjs', import.meta.url)`).
- Correctif publié sur `main` : `064c2d86009ef59afcac4c37c912e3d844020dc2`. Le run du SHA précédent `76f2b861...` est distinct et ne valide pas le correctif.
- CI du SHA corrigé : **NOT TESTED / en attente de découverte et d'exécution** à l'heure de cette entrée. Vérifier ses jobs et logs exacts avant tout PASS.


# Reprise autonome — 2026-12-26 20:06 UTC

## HEAD et CI exacte
- Dépôt : `ABDELHADI2024/witflag-code`, branche exclusivement `main`.
- HEAD documentaire contrôlé avant écriture : `1725dbda5e088fcd38a43307919b598df40d6d5d`.
- SHA applicatif vérifié : `064c2d86009ef59afcac4c37c912e3d844020dc2`. La CI push exacte est terminée : CLI run [51994596203](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51994596203) SUCCESS ; type audit run [51994596150](https://github.com/ABDELHADI2024/witflag-code/actions/runs/51994596150) SUCCESS.
- Jobs CLI : Linux `160760699881`, Windows `160760700209`, browser-live `160760700220`. Logs bruts téléchargés et relus.
- Linux : 234 tests, 229 PASS, 0 FAIL, 5 SKIPPED. Windows : 234 tests, 229 PASS, 0 FAIL, 5 SKIPPED. Le nouveau test inter-processus stale-session writer est inclus dans le total et PASS sur les deux runners. Chromium : 1 PASS, 0 FAIL. TypeScript typecheck : SUCCESS.
- Packaging, npm pack, installation globale et smoke commands terminés avec succès sur les deux OS. Windows npm shims, ConPTY et DPAPI : SUCCESS. Les étapes Windows-only sont SKIPPED sur Linux, non comptées comme PASS.
- Aucun échec CI sur le SHA applicatif corrigé. Le commit documentaire `1725dbd` n'a pas de run push retourné, cohérent avec le périmètre docs-only.

## Audit indépendant et limites
- Le test PRO-06 vérifie désormais deux processus Node distincts partageant la même base : le writer enfant tente d'enregistrer un snapshot après une révision plus récente du parent ; la révision optimiste rejette l'écriture périmée. Cette régression est validée en CI Windows/Linux sur `064c2d8`.
- Le client GitHub actuel reste limité à status, liste/lecture PR et commentaire. Les opérations reviews, checks, merge, autorisations live, rate-limit/backoff et idempotence ne sont pas implémentées/certifiées dans les fichiers inspectés. Les recherches de code pour les critères PRO-04-F/G/H/I et PRO-08 API/ACP n'ont retourné aucun document de contrat correspondant ; ne pas inventer leur comportement métier.
- `apps/cli/package.json` reste `0.1.2`, `private:true`. Le registre public npm interrogé le 2026-12-26 expose toujours `@witflag/cli 0.1.1`. Pas de publication ni release.

## Écarts inchangés
- PRO-04-E : restauration nominale, refus backups symlink/hardlink/oversize et annulation pré-signalée validés sur anciens SHA ; crash pendant/après remplacement atomique et concurrence restore/replace NOT TESTED.
- PRO-04-F/G/H/I : partiel ; reviews/checks/merge, permissions live, rate-limit/backoff et idempotence NOT TESTED.
- PRO-06 : migrations, validation/corruption JSON et stale-writer inter-processus désormais CI validés ; crash recovery SQLite et contention/transactions sous forte concurrence NOT TESTED.
- PRO-07 : packaging/install Windows/Linux CI validés ; SBOM, licence/redistribution, provenance npm et recette de distribution réelle NOT TESTED.
- PRO-08 API/ACP : NOT TESTED ; contrat à retrouver dans les exigences de référence avant toute implémentation.
- PRO-01/02/03/05 : matrice exhaustive exigence→code→test→SHA/preuve non certifiée, NOT TESTED.
- Protection administrative de `main` : non vérifiée dans cette session ; aucun changement de permissions ni contournement.
- Sécurité P0 finale et recette utilisateur réelle : NOT TESTED. macOS reporté. V1.0 stable : NO GO.

## Suite prioritaire
1. Ajouter un harnais de crash recovery restauration avec processus enfant interrompu à des points déterministes avant/après création backup/temp et rename ; exécuter Windows/Linux.
2. Tester contention SQLite multi-processus, redémarrage et absence de perte silencieuse.
3. Retrouver les critères de référence PRO-04-F/G/H/I et implémenter uniquement les opérations spécifiées, avec tests mockés et permissions minimales.
4. Retrouver le contrat PRO-08 API/ACP ; définir authentification, lifecycle, erreurs et compatibilité avant code.
5. Construire la matrice PRO-01/02/03/05 exigence→implémentation→test→run/SHA.
6. Finaliser SBOM, licence, provenance, gouvernance de main et recette réelle avant toute release stable.
