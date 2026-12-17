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
| 03 Desktop | PARTIAL | Electron + React + Monaco, panneau TASKS ajouté |
| 04 Providers | EXISTING/VERIFIED (partiel) | Catalogue 288 providers, `/connect` masqué + validation live |
| 05 Sélection modèle | EXISTING | Picker `/models` filtrant, fallback NVIDIA |
| 06 Modes de travail | PARTIAL | Chat + `/code` ; Plan/Review/Debug/Auto (PR #22) |
| 07 Task Agent | VERIFIED (CLI) | Basic/Medium/Thinking, exécution réelle via inspectAgent, parallèle, verrous |
| 08 Agents spécialisés | PARTIAL | 8 rôles dans packages/agents, outils par rôle |
| 09 Agents personnalisés | PARTIAL | Définitions/assignment testés ; UI create/edit absente |
| 10 Orchestration parallèle | VERIFIED | createParallelTaskRunner, FileLockManager, dépendances |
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
| 34 Tests/validation | PARTIAL | 616 tests, 595 pass, 16 fail (Playwright env), 5 skipped |
| 35 Comparaison concurrents | VERIFIED | WITFLAG-COMPETITOR-MATRIX.md |
| 36 Doc/communauté | PARTIAL | README + docs/cli LOT-* |
| 37 Partenariats providers | BLOCKED | Aucun accord confirmé |
| 38 Modèle économique | BLOCKED | Décision commerciale non prise |
| 39 Défilement intelligent | VERIFIED (CLI) | Scrollbar proportionnelle, molette, drag, PgUp/PgDn, /top, /bottom |
| 40 Copie universelle | VERIFIED (CLI+Desktop) | `[Copy response]`, `/copy`, Ctrl+Y, presse-papiers OS réel |
| 41 Ergonomie avancée | PARTIAL | Sidebar toggle, palette |
| 42 Ergonomie Desktop | PARTIAL | Panneau TASKS latéral ajouté, panels redimensionnables |

## Mission 6 (17/12/2026) — Consolidation + Desktop TASKS

- Consolidation des PR #21→#33 sur `feat/consolidation-mission06` (sauf #19 dirty)
- Conflits résolus sur `apps/cli/src/interface.mjs` (chaîne A vs chaîne B)
- Desktop : IPC `task:plan-*` ajoutés dans main.cjs, méthodes dans preload.cjs, panneau TASKS UI dans main.tsx
- Build Desktop : Vite + esbuild réussit
- Tests CLI : 616 tests, 595 pass, 16 fail (Playwright env uniquement), 5 skipped
- Spécifications créées : docs/specifications/LOT-02, LOT-03, LOT-06, LOT-07, LOT-08, LOT-10, LOT-11, LOT-12, LOT-17, LOT-19, LOT-39, LOT-40, LOT-42

## Ordre des chantiers suivants

1. Merger la chaîne PR #21→#28 dans `main` (décision mainteneur)
2. Merger la chaîne PR #29→#33 dans `main` (décision mainteneur)
3. Merger PR #32 (headless/JSON) dans `main` (décision mainteneur)
4. Panneau TASKS Desktop avancé (détails développables, événements temps réel)
5. Lot 31 : décider la publication NPM (`private:true`)
6. Browser live : `npx playwright install` en CI
