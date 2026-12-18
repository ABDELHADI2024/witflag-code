# WITFLAG MISSION 07 — Rapport de mission

Date : 17/12/2026 — Branche : `feat/mission07-task-desktop` — Base : `feat/consolidation-mission06` @ `87baaf8`
Périmètre : correctif d'architecture Desktop, anomalies runtime M07-FIX-001→007, validation Electron réelle, publication GitHub.

## 1. Résumé exécutif

Le build Desktop « passait » depuis la Mission 06 alors que l'application était morte au runtime :
une `SyntaxError` dans `preload.cjs` empêchait Electron de charger le pont IPC (`window.witflag`
n'existait pas). La mission a corrigé la cause racine, les sept anomalies listées, huit bugs runtime
supplémentaires découverts par le diagnostic et le typecheck, extrait l'architecture monolithique en
composants typés, rendu la suite de tests Desktop exécutable en CI, et validé l'application réelle
(Electron + Playwright) : **smoke 12/12, E2E fonctionnel 24 PASS / 0 FAIL, suite 659 tests / 0 échec, CI verte**.

Aucune fonctionnalité existante n'a été supprimée. Aucune opération git destructive n'a été utilisée ;
tout le travail non publié de la Mission 07 a été préservé et intégré.

## 2. Causes racines identifiées (diagnostic §03)

| # | Cause | Fichier | Gravité |
|---|-------|---------|---------|
| 1 | `SyntaxError` : `await` dans une flèche non-async (`browserNewTab`) — introduite par le merge Mission 06 (87baaf8). Electron ne chargeait pas le preload ; `window.witflag` inexistant ; renderer intégralement mort. Vite/esbuild ne compilent pas preload.cjs → build vert masquant l'app cassée. | preload.cjs |Bloquant |
| 2 | Ponts IPC manquants : `taskPlanEdit/Delete/Reorder/Regenerate/Save`, `agentCreate/Edit/Duplicate/Configure/Enable/Delete/Import/Export/List/Message/Subscribe`, `onAgentEvent` — présents dans main.cjs, absents du preload (script `update_preload.py` écrit mais jamais exécuté). | preload.cjs |Bloquant |
| 3 | État `agents` référencé dans le JSX sans être défini (ReferenceError à l'affichage de la vue). | main.tsx |Bloquant |
| 4 | `agentDuplicate` appelé sans être défini. | main.tsx |Bloquant |
| 5 | `agentEditValue`/`setAgentEditValue` référencés sans être définis (formulation d'édition d'agent cassée). | main.tsx |Majeur |
| 6 | `blockedTasks` (main.cjs) ajoutait l'identifiant de la dépendance au lieu de celui de la tâche → **boucle infinie** dès qu'une tâche en attente dépendait d'une tâche échouée (scénario retry). | main.cjs |Bloquant |
| 7 | `task:plan-confirm` émettait `planId:id` (variable inexistante dans la portée) → ReferenceError à chaque confirmation. | main.cjs |Majeur |
| 8 | `task:plan-create` refusait les listes de tâches vides alors que l'UI crée des brouillons vides → « New plan » échouait systématiquement. | main.cjs |Majeur |
| 9 | `task:plan-resume` passait le plan en `running` sans relancer l'exécuteur (IIFE async vide) → reprise inactive. | main.cjs |Majeur |
| 10 | `??draft` (variable inexistante) dans le gestionnaire d'événements `plan-created` → ReferenceError à chaque création de plan. | main.tsx |Majeur |
| 11 | `task:plan-save` passait par `missionSavePlan` (contrat Mission Plan incompatible avec le format Task Plan) → « Save plan » échouait systématiquement. | main.cjs |Majeur |
| 12 | CSS invalide : `justifyContent:"spaceBetween"` (×2), `gap:6`/`margin-top:8` sans unité (×2). | main.tsx, style.css |Mineur |
| 13 | Lancement Electron Windows : chemin avec antislash final dans l'argument application → quoting Win32 corrompu → handshake Playwright impossible (timeout / « Process failed to launch »). Prouvé par matrice A/B/C/D (l'argument application est le facteur, pas le cwd). | tests/*.mjs |Bloquant (tests) |

Méthode : parseur TypeScript/TSX (`tsc --noEmit`) + `node --check` + matrice de diagnostic — pas de
comptage d'accolades Python (la méthode des scripts `diag_*.py`/`fix_ternary.py` laissés par la
session précédente ne distingue pas chaînes/commentaires/JSX ; ces scripts jetables ne sont pas
commités et seront supprimés au nettoyage).

## 3. Les sept anomalies M07-FIX — résolution

### M07-FIX-001 — Registre des agents
- Registre central identifié : `packages/agents/src/catalog.ts` (`SPECIALIZED_AGENTS`, 20 agents,
  « Never duplicate this list ») — commité (il était non suivi). Le duplicata inline `ALL_AGENTS`
  de main.tsx est supprimé ; le renderer importe le catalogue canonique ; le processus principal
  valide contre `profiles` via le bundle `agent-catalog.cjs` (esbuild).
- État React : `agents` (Map) hydraté via `agentList()` + tenu à jour par `onAgentEvent`/
  `agentSubscribe`, nettoyage au démontage, erreurs de chargement surfacées (`agentsError`),
  liste vide gérée (« Loading agents… »).
- Persistance après redémarrage : `userData/witflag-agents.json` (écriture atomique 0600,
  durcissement type vault : pas de lien symbolique, contrôle taille/nlink,rename temporaire),
  hydratation au démarrage, entrées corrompues ignorées. E2E E20 vérifie la persistance réelle
  (redémarrage avec profil isolé).
- Doublons : `agent:create` refuse un id existant ; la duplication alloue un id unique (suffixes
  -2, -3…). Aucun registre Desktop indépendant du moteur commun.

### M07-FIX-002 — Duplication des agents
Chaîne complète : AgentCard/« Your agents » → `onDuplicate` → preload `agentDuplicate` →
canal `agent:duplicate` → `AgentRegistry.duplicate` (agent-store.cjs) → persistance →
événement `agent-created` → rafraîchissement UI. Identifiant unique garanti côté moteur ;
configuration autorisée copiée ; **aucun secret** (les clés vivent dans le vault OS, hors
périmètre) ; **permissions jamais élargies** (copie verbatim + validation capabilities) ;
état runtime réinitialisé. Testée : agent du catalogue, personnalisé, inexistant (erreur),
désactivé (dupliqué en `idle`).

### M07-FIX-003 — Contrats IPC
Matrice exhaustive : `docs/specifications/IPC-CONTRACTS.md` (méthode React → preload → canal →
handler → moteur → paramètres → résultat → permissions → événements) + test exécutable
`apps/desktop/test/ipc-contracts.test.mjs` (9 tests) qui vérifie en continu : syntaxe des fichiers,
correspondance de chaque canal preload ↔ handler main, surface TypeScript = surface preload,
chaque appel renderer existe dans le preload, absence de fuite `ipcRenderer`, ensemble des
handlers non exposés = ensemble documenté, parité des capabilities avec `packages/policy`.
Aucune méthode exposée sans handler ; aucun handler sans validation (`trusted(e)` partout,
rôles/capacités/budget validés contre le moteur) ; `ipcRenderer` jamais exposé.

### M07-FIX-004 — CSS
`spaceBetween` → `space-between` (×2) ; `gap:6`/`margin-top:8` → px (×2, style.css) ; scan des
propriétés invalides ; nouvelles classes pour les vues extraites (palette existante respectée).
Alignements/espacements vérifiés visuellement via les captures E2E (docs/evidence/).

### M07-FIX-005 — Configuration des agents
`AgentEditor` : provider et modèle en champs **indépendants** ; au changement de provider,
catalogue de modèles rechargé (`providerCatalog`) ; modèle incompatible → Save bloqué + alerte ;
budget validé (entier ≥ 0, capability `spending.incur` requise) ; Save/Reset/Cancel testés ;
fermeture/réouverture via `key` (état réinitialisé par agent). La configuration enregistrée est
réellement lue par le registre (E20 vérifie provider/modèle persistés et relus).

### M07-FIX-006 — Navigation
Vues distinctes : **Tasks** (Task Agent : planification, confirmation, exécution, suivi) et
**Agents** (Agent Manager : catalogue, création, configuration, sous-agents). Chaque point
d'entrée testé (E02/E03) ; états préservés au changement de vue (état dans App, pas dans les vues).

### M07-FIX-007 — TypeScript et architecture
- `apps/desktop/tsconfig.json` (strict, jsx react-jsx, moduleResolution bundler, noEmit).
- `src/types/witflag.ts` : contrat complet `window.witflag` (WitflagApi) sourcé des packages
  partagés (Plan, Message, Role, Capability) — jamais redéfini. Types agents/tâches/plans/
  événements (AgentInstance, DesktopTask, DesktopTaskPlan, TaskEventData, AgentEventData…).
- Commande `typecheck` (workspace desktop + racine `typecheck:desktop`) + CI
  `.github/workflows/witflag-desktop.yml` (jobs typecheck, contracts, build, electron-windows).
- Détection réelle : les bugs #3/#4/#5 (variables/fonctions non définies) sont exactement ce que
  le typecheck signale — ils étaient invisibles au build esbuild/vite.
- Aucun `any`/`@ts-ignore` introduit pour contourner ; les `any` existants (catch, context) sont
  explicités progressivement (`unknown` + narrowing dans le code neuf).
- Architecture extraite (build + typecheck vérifiés à chaque étape) :
  `main.tsx` (entrée 4 lignes) → `App.tsx` (composition) → `components/agents/{AgentManager,
  AgentCard,AgentEditor}`, `components/tasks/{TaskPanel,TaskDetails,TaskActions}`,
  `types/`, `services/ipc.ts`, stores purs `task-store.cjs`/`agent-store.cjs`,
  bundle `agent-catalog.cjs`.

## 4. Bugs supplémentaires corrigés (hors liste initiale)

- `task:plan-start` séquentiel → runner parallèle borné (MAX_PARALLEL_TASKS=4) avec pause/annulation
  sûres et tâches en vol se terminant sans écraser l'état `cancelled` (E15/E16/E19).
- Statut du plan non synchronisé avec l'UI après start/pause/resume/cancel (boutons figés) →
  gestionnaire d'événements complet (y compris task-edited/deleted/reordered/plan-regenerated).
- `agent:import` acceptait toute définition non validée → validation complète.
- `agent:message` vers une cible désactivée → refus (E24).
- `window.confirm` natif (suppressions) → gates inline en deux temps (fiabilité automation + UX).
- Persistance des plans de tâches (store JSON + « Restore latest plan ») — E20.
- Lancement Electron Windows (normalisation `resolve()` + helper partagé `launch-helper.mjs`).

## 5. Validation technique (§05/§09)

| Validation | Résultat |
|---|---|
| `node --check` preload/main/stores | OK (inclus dans ipc-contracts.test.mjs) |
| Typecheck Desktop (`tsc --noEmit`, strict) | 0 erreur |
| Build Desktop (esbuild ×2 + vite) | OK — vendor-monaco 3355 Ko, vendor-react 217 Ko, app 66 Ko, langues lazy + worker préservés |
| Suite complète `npm test` | **659 tests, 653 pass, 0 fail, 6 skipped** (616 référence + 43 Desktop) |
| Tests Desktop (contrats IPC, task-store, agent-store, chemins, lancement) | 43 (35 stores/contrats + 7 chemins + 1 lancement gated) |
| Smoke Electron (`test:electron`) | **12/12 PASS**, 0 exception renderer |
| E2E fonctionnel Mission 07 | **24 PASS, 0 FAIL**, 3 non testés/non implémentés documentés |
| CI GitHub `WITFLAG Desktop` | **verte** (typecheck, contracts, build, electron-windows) sur la branche |

### Les 5 tests « previously ignored » — analyse individuelle

| Test | Gate | Analyse |
|---|---|---|
| browser-live « real Chromium reads local fixture » | `WITFLAG_BROWSER_TEST=1` | **Exécuté localement : PASS** (Chromium présent, fixture locale, 1,3 s) |
| providers-live « live openai/anthropic/gemini » (×3) | `WITFLAG_LIVE_PROVIDERS=1` + clés API + modèles | NOT TESTED : clés API réelles requises (indisponibles et non appropriées sans autorisation) ; non activées en CI (aucun secret) |
| vault-live « native vault … disposable credential » | `CI=true` + `WITFLAG_DISPOSABLE_VAULT=1` | NOT TESTED localement par conception : le test écrirait le credential DPAPI réel de l'utilisateur (fournisseur `gemini`) puis le supprimerait — destructif hors runner jetable. Couvert en CI (job Windows `witflag-cli.yml`, `WITFLAG_VAULT_TEST=1`) |

### Scénarios E2E non passés — blocage exact

- **E17 pause/reprise — NOT TESTED** : le provider synthétique règle un plan en quelques
  millisecondes ; la fenêtre « running » observable par l'UI est plus courte que le cycle
  clic→événement. La machine à états pause/resume est couverte par `task-store.test.mjs`
  (transitions, reprise d'exécution) et le redémarrage de l'exécuteur à la reprise par
  `beginPlanExecution`. Tentative réelle best-effort conservée dans le script.
- **E18 retry — NOT TESTED** : aucune injection d'échec n'existe via l'UI avec le provider
  synthétique (les tâches réussissent toujours). La sémantique retry (déblocage des dépendants,
  validation d'état) est couverte par `task-store.test.mjs`.
- **E23 redimensionnement des panneaux — NOT IMPLEMENTED** : aucune UI de redimensionnement
  n'existe dans le build actuel (panneau latéral largeur fixe, panneaux bas hauteur fixe).
  `PanelResizer` est un élément de structure cible, pas une régression.

## 6. Préservation des fonctionnalités (§08)

Conversation, streaming, providers, sélection modèles, sessions, terminal, explorateur, MCP,
marketplace, settings, copie réponse/dernière réponse, défilement, Task Agent, Agent Manager,
permissions, persistance, événements temps réel : **tous préservés**. Preuves : smoke 12/12
(éditeur, brouillon, recherche, mission, extensions, studio, mémoire, navigateur) + E2E
(copie E21, défilement E22) + suite 659/0. Le moniteur latéral TASKS (Mission 06) est conservé.

## 7. Analyse du bundle (§03)

- Taille initiale : chunk unique ~3,5 Mo (gzip ~935 Ko) — ~90 % monaco-editor.
- Dépendances dupliquées : aucune (react dédupliqué, monaco version unique).
- Imports inutilisés / code principal dans le renderer : non détecté (le workspace-host est bundlé
  séparément pour le processus principal).
- Chargement différé : les modes de langage étaient déjà découpés en chunks lazy préservés.
- Optimisation livrée (bénéfice mesurable, sans régression) : `manualChunks` → vendor-monaco
  3355 Ko (stable), vendor-react 217 Ko, index applicatif 66 Ko. Un changement de code applicatif
  n'invalide plus les caches multi-mégaoctets (66 Ko à recharger au lieu de ~3,5 Mo). Smoke
  éditeur/worker revalidé après découpage.
- Piste future (non livrée, risque fonctionnel) : import dynamique de Monaco au premier affichage
  de l'éditeur — réduirait la charge initiale mais change le comportement de chargement.

## 8. Publication GitHub First (§07)

- Commits incrémentaux sur `feat/mission07-task-desktop` (branche distante créée et suivie) :
  1. `42275b9` fix(desktop): preload.cjs SyntaxError + ponts IPC complets
  2. `7cf26c3` fix(desktop): stores task/agent, bugs runtime, persistance agents, parallélisme
  3. `b4280bf` fix(desktop): anomalies renderer, extraction Agent/Task, contrats TS
  4. `fd536c2` test(desktop): matrice contrats IPC, suites stores, workflow CI
  5. `baf2fd7` refactor(desktop): App.tsx + entrée allégée + services/ipc
  6. `02665a2` fix(tests): normalisation chemins Electron + helper partagé + CI Windows
  7. `3590b78` feat(desktop): persistance plans, gates suppression, polish Agent Manager
  8. `df10748` perf(desktop): découpage chunks vendor
- CI `WITFLAG Desktop` verte sur la branche (typecheck, contracts, build, electron-windows).
- Consolidation Mission 06 préservée (base de la branche, aucun réécritage destructif).
- Merge vers `main` : décision mainteneur (non effectuée — autorisations de merge respectées).

## 9. Nettoyage local sécurisé (§07/§6)

Scripts jetables de la session précédente (non commités, vestiges de diagnostic) :
`diag_progress.py`, `diag_task_actions.py`, `fix_ternary.py`, `pr_check.py`, `update_main_cjs.py`,
`update_main_tsx.py`, `update_preload.py` — leur intention est intégralement reprise dans le code
commité (stores, contrats, tests). Supprimés après vérification de la publication (voir rapport
de nettoyage en fin de session). Le dossier temporaire de la mission est conservé tant que la
publication n'est pas vérifiée.

## 10. Critères de clôture (§06)

| Critère | Statut |
|---|---|
| Sept anomalies corrigées et vérifiées | FAIT (§3) |
| Build passe | FAIT |
| Typecheck passe | FAIT (strict, 0 erreur) |
| Contrats IPC cohérents | FAIT (matrice + test exécutable) |
| Tasks et Agents séparés | FAIT (E02/E03) |
| Fonctionnalités existantes préservées | FAIT (smoke 12/12, suite 659/0) |
| Tests fonctionnels obligatoires réussis | FAIT (E2E 24 PASS ; 3 blocages documentés §5) |
| Résultats non testés explicitement documentés | FAIT (§5, results.json, captures) |
| Tracker des 42 lots actualisé | FAIT (WITFLAG-IMPLEMENTATION-TRACKER.md) |
| Travail publié sur GitHub | FAIT (branche + CI) |
| CI verte | FAIT |

**Mission 07 : complète.** Écarts résiduels documentés (reorder/regenerate UI, import/export UI,
E17/E18 best-effort, E23 redimensionnement) — aucun bloquant, tous listés au tracker.