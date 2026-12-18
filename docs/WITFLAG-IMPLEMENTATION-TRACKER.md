# WITFLAG CODE — Tracker d'implémentation

Base : `main` @ `e7c4df7`. Branche de consolidation : `feat/consolidation-mission06`. Voir `WITFLAG-EXISTING-FEATURES-AUDIT.md` pour les preuves.

## PRs auditées (17/12/2026)

| PR | Branche | Base | SHA | Mergeable | CI | Fichiers clés |
|---|---|---|---|---|---|---|
| #19 | fix/connect-provider-picker | main | 87d90a7d | dirty (non mergeable) | success ×3 | interface.mjs, cli.test.mjs, interface.test.mjs |
| #21 | feat/rea-a01-agent-loop | main | d0018928 | clean | success ×3 | agent.mjs, interface.mjs, tests |
| #22 | feat/rea-a02-work-modes | feat/rea-a01-agent-loop | 7e1e8db3 | clean | success ×3 | interface.mjs, interface.test.mjs |
| #23 | feat/rea-a03-interactive-tools | feat/rea-a02-work-modes | e6ad6c32 | clean | success ×3 | witflag.mjs, interface.mjs |
| #24 | feat/rea-a04-durable-sessions | feat/rea-a03-interactive-tools | b1e9321f | clean | success ×3 | witflag.mjs, interface.mjs, sessions.mjs |
| #25 | feat/rea-a05-context-budget | feat/rea-a04-durable-sessions | 54174e64 | clean | success ×3 | agent.mjs, chat.mjs, context-budget.mjs |
| #26 | feat/rea-b01-multi-mcp | feat/rea-a05-context-budget | 58c5098f | clean | success ×3 | agent.mjs, interface.mjs, mcp-hub.mjs, packages/mcp |
| #27 | feat/mcp-marketplace | feat/rea-b01-multi-mcp | e2abc7f3 | clean | success ×3 | interface.mjs, mcp-hub.mjs, mcp-market.mjs |
| #28 | feat/mcp-marketplace-v2 | feat/mcp-marketplace | 30834d2e | clean | success ×3 | interface.mjs, mcp-hub.mjs, mcp-market.mjs |
| #29 | feat/lot39-40-scroll-copy-cli | main | 24dfd980 | clean | success ×3 | clipboard.mjs, scroll.mjs, interface.mjs, desktop main.tsx |
| #30 | feat/lot07-task-agent-cli | feat/lot39-40-scroll-copy-cli | 413371e9 | clean | success ×3 | task-agent.mjs, interface.mjs, tests |
| #31 | feat/mission03-task-engine | feat/lot07-task-agent-cli | 61e88dd1 | clean | success ×3 | task-agent.mjs (parallel, locks), interface.mjs |
| #32 | feat/lot02-headless-json | main | 4cae41c2 | clean | success ×3 | witflag.mjs (--json, --headless, stdin) |
| #33 | feat/lot42-task-panel | feat/mission03-task-engine | 71da67e3 | clean | success ×3 | interface.mjs (tasks-panel), specs |

Aucune PR n'a été mergée dans `main` (décision mainteneur requise). Toute la consolidation est sur `feat/consolidation-mission06`.

## Matrice des 42 lots (état après Mission 6)

| Lot | État | Preuve / écart principal |
|---|---|---|
| 01 Accueil | PARTIAL | Home TUI + onboarding provider |
| 02 CLI/TUI | VERIFIED | `--json`, `--headless`, stdin, codes de sortie (PR #32) |
| 03 Desktop | VERIFIED (Mission 07) | Electron + React + Monaco ; preload SyntaxError corrigé, contrats TS stricts, vues Tasks/Agents séparées, smoke 12/12 + E2E 24 PASS |
| 04 Providers | EXISTING/VERIFIED (partiel) | Catalogue 288 providers, `/connect` masqué + validation live |
| 05 Sélection modèle | EXISTING | Picker `/models` filtrant, fallback NVIDIA |
| 06 Modes de travail | PARTIAL | Chat + `/code` ; Plan/Review/Debug/Auto (PR #22) |
| 07 Task Agent | VERIFIED (CLI+Desktop) | Basic/Medium/Thinking, exécution réelle ; Desktop : création/édition/confirmation/exécution/persistance (E2E) ; reorder/regenerate : IPC+store testés, boutons UI non câblés (écart documenté) |
| 08 Agents spécialisés | VERIFIED (CLI+Desktop) | 8 rôles packages/agents ; Desktop : Agent Manager avec catalogue canonique de 20 agents (SPECIALIZED_AGENTS), configuration, E2E |
| 09 Agents personnalisés | VERIFIED (Desktop) | Création/configuration/duplication/activation/suppression via UI (deux clics) ; import/export IPC validés + testés (UI non câblée, écart documenté) |
| 10 Orchestration parallèle | VERIFIED (CLI+Desktop) | createParallelTaskRunner + FileLockManager (CLI) ; Desktop : runner borné MAX_PARALLEL_TASKS=4, dépendances, pause/reprise sûrs (E2E) |
| 11 MCP multi-serveurs | PARTIAL | Client MCP stdio, hub MCP, marketplace (PR #26-28) |
| 12 MCP Marketplace | PARTIAL | mcp-market.mjs, recherche/installation |
| 13 Fichiers/code | EXISTING (partiel) | read/write/edit/search, index contexte, symboles |
| 14 Terminal | PARTIAL | terminal.mjs + process-host |
| 15 Navigateur | PARTIAL | packages/browser complet (tests unitaires), live NOT TESTED |
| 16 Git/GitHub | EXISTING (partiel) | git.mjs, github.mjs, checkpoints |
| 17 Sessions | EXISTING | sessions.mjs, reprise testée |
| 18 Mémoire | PARTIAL | context-memory, packages/context testés |
| 19 Contexte | EXISTING (partiel) | context-budget, compaction testés |
| 20 Checkpoints | EXISTING | git-checkpoints.mjs, restore.mjs testés |
| 21 Coûts/budgets | PARTIAL | persistence/budget, quota.mjs testés |
| 22 Modèles éco/quotas | BLOCKED | Aucun partenariat/quota gratuit confirmé |
| 23 Permissions/sandbox | PARTIAL | Approbations diff, policy pkg ; sandbox OS non vérifié |
| 24 Coffre secrets | EXISTING | Vault natif, clés masquées, jamais rendues |
| 25 Protection instructions | PARTIAL | Sanitisation affichage ; filtrage web/MCP non audité |
| 26 Autocorrection | PARTIAL | Retries provider bornés ; boucle autocorrection non vérifiée |
| 27 Reprise interruption | PARTIAL | Sessions + packages/recovery testés |
| 28 Commandes CLI | PARTIAL | `/help /connect /models /task* /mcp /marketplace /sessions /resume /compact /memory /checkpoint /restore /diff /undo /cost /budget /permissions /doctor /settings /export /update /exit` |
| 29 Agent Marketplace | MISSING | packages/marketplace = squelette |
| 30 Extensions/skills/hooks | PARTIAL | packages/extensions, plugins testés ; hooks UI non vérifiés |
| 31 NPM/distribution | PARTIAL | `@witflag/cli` 0.1.2 `private:true` ; non publié |
| 32 Onboarding | PARTIAL | Provider picker + clé masquée + découverte auto |
| 33 Exigences non fonct. | PARTIAL | i18n/a11y/perf testés ; FR/EN/AR non vérifiés |
| 34 Tests/validation | VERIFIED | 659 tests (616 référence + 43 Desktop), 653 pass, 0 fail, 6 skipped (5 live-gated + 1 lancement Electron gated) ; smoke 12/12 ; E2E 24 PASS ; CI verte |
| 35 Comparaison concurrents | VERIFIED | WITFLAG-COMPETITOR-MATRIX.md |
| 36 Doc/communauté | PARTIAL | README + docs/cli LOT-* |
| 37 Partenariats providers | BLOCKED | Aucun accord confirmé |
| 38 Modèle économique | BLOCKED | Décision commerciale non prise |
| 39 Défilement intelligent | VERIFIED (CLI) | Scrollbar proportionnelle, molette, drag, PgUp/PgDn, /top, /bottom |
| 40 Copie universelle | VERIFIED (CLI+Desktop) | `[Copy response]`, `/copy`, Ctrl+Y, presse-papiers OS réel |
| 41 Ergonomie avancée | PARTIAL | Sidebar toggle, palette |
| 42 Ergonomie Desktop | PARTIAL | Panneau TASKS latéral + vue Task Agent complète ; suppression en deux temps (gates inline) ; redimensionnement des panneaux NON implémenté (écart E23 documenté) |

## Mission 6 (17/12/2026) — Consolidation + Desktop TASKS

- Consolidation des PR #21→#33 sur `feat/consolidation-mission06` (sauf #19 dirty)
- Conflits résolus sur `apps/cli/src/interface.mjs` (chaîne A vs chaîne B)
- Desktop : IPC `task:plan-*` ajoutés dans main.cjs, méthodes dans preload.cjs, panneau TASKS UI dans main.tsx
- Build Desktop : Vite + esbuild réussit
- Tests CLI : 616 tests, 595 pass, 16 fail (Playwright env uniquement), 5 skipped
- Spécifications créées : docs/specifications/LOT-02, LOT-03, LOT-06, LOT-07, LOT-08, LOT-10, LOT-11, LOT-12, LOT-17, LOT-19, LOT-39, LOT-40, LOT-42

## Mission 07 (17/12/2026) — Correctif runtime Desktop + Task/Agent Manager

Branche : `feat/mission07-task-desktop` (base `feat/consolidation-mission06` @ 87baaf8).
Rapport complet : `docs/WITFLAG-MISSION-07-REPORT.md`. Matrice IPC : `docs/specifications/IPC-CONTRACTS.md`.

### Cause racine du « build vert, app morte »

- `preload.cjs` contenait une `SyntaxError` (`await` dans une flèche non-async, `browserNewTab`)
  introduite par le merge Mission 06 (87baaf8). Electron ne chargeait pas le preload →
  `window.witflag` inexistant → tout le renderer mort au runtime. Vite/esbuild ne compilent
  pas preload.cjs, d'où le build vert masquant l'app cassée.
- Méthode IPC Task/Agent absentes du preload (script `update_preload.py` écrit mais jamais exécuté).
- État React `agents`, fonction `agentDuplicate`, état `agentEditValue` référencés sans être définis
  (ReferenceError au runtime ; prouvés a posteriori par le typecheck introduit par la mission).
- `blockedTasks` (main.cjs) ajoutait l'identifiant de dépendance au lieu de celui de la tâche →
  boucle infinie dès qu'une tâche en attende dépendait d'une tâche échouée (scénario retry).
- `task:plan-confirm` émettait `planId:id` (variable inexistante) ; `task:plan-create` refusait les
  brouillons vides que l'UI crée ; `task:plan-resume ne relançait pas l'exécuteur (IIFE vide).
- `task:plan-save` passait par `missionSavePlan` (contrat Mission Plan incompatible) → échec systématique.

### Corrections livrées

- Contrats TypeScript stricts Desktop (`tsconfig.json`, `src/types/witflag.ts`, `typecheck` en CI) ;
  le typecheck détecte désormais les variables/fonctions/méthodes IPC manquantes.
- Stores purs testables : `task-store.cjs`, `agent-store.cjs` (+ 35 tests) ; matrice IPC exécutable
  (`ipc-contracts.test.mjs`) : preload ↔ main ↔ contrat TS ↔ usage renderer, parité capabilities.
- Registre d'agents persistant (`userData/witflag-agents.json`, durcissement type vault) ;
  persistance des plans (`userData/witflag-task-plans.json`) ; duplication à identifiant unique.
- Vues séparées Tasks (Task Agent) et Agents (Agent Manager) ; catalogue canonique `SPECIALIZED_AGENTS`
  (20 agents) importé de `packages/agents` (plus de duplication inline) ; bundle `agent-catalog.cjs`.
- Exécution parallèle bornée (MAX_PARALLEL_TASKS=4) ; gates de suppression en deux temps (plus de
  `window.confirm` natif, non fiable sous automation) ; édition inline des tâches.
- Lancement Electron Windows : normalisation `resolve()` des chemins + helper partagé
  (`tests/launch-helper.mjs`) — cause racine du timeout de handshake documentée par matrice A/B/C/D.
- Bundle : découpage vendor (vendor-monaco 3,4 Mo stable, vendor-react 217 Ko, app 66 Ko),
  langues lazy + worker préservés.

### Validation

- Suite : 659 tests, 653 pass, 0 fail, 6 skipped (5 live-gated + 1 lancement Electron gated).
- Smoke Electron : 12/12 PASS. E2E fonctionnel Mission 07 : 24 PASS, 0 FAIL, 3 non testés/non
  implémentés documentés (E17 pause best-effort, E18 retry sans injection d'échec, E23 redimensionnement).
- CI `WITFLAG Desktop` (typecheck, contrats, build, electron-windows) : verte sur la branche.

## Ordre des chantiers suivants

1. Merger la chaîne PR #21→#28 dans `main` (décision mainteneur)
2. Merger la chaîne PR #29→#33 dans `main` (décision mainteneur)
3. Merger PR #32 (headless/JSON) dans `main` (décision mainteneur)
4. Merger `feat/mission07-task-desktop` dans `main` (décision mainteneur)
5. Câblage UI reorder/regenerate (IPC+store déjà testés) et import/export agents
6. Redimensionnement des panneaux Desktop (Lot 42, écart E23)
7. Lot 31 : décider la publication NPM (`private:true`)
8. Browser live : `npx playwright install` en CI
