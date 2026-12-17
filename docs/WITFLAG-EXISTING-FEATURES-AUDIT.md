# WITFLAG CODE — Audit des fonctionnalités existantes (Phase 00)

Date : 17 décembre 2026. HEAD audité : `main` @ `e7c4df7` (« docs: consolidate
Witflag CLI and Desktop master blueprint (42 lots) »). Méthode : clone frais
GitHub, `npm install --ignore-scripts`, `npm test`, lecture du code réel.
Une présence dans le code ne vaut pas VERIFIED sans test exécuté.

## Exécution de référence (machine Windows x64, Node 24.21.0)

- `npm install` : OK (448 packages, 16 vulnérabilités npm signalées : 13 modérées, 3 élevées — dette à traiter, pas bloquante pour l'audit).
- `npm test` (run 2) : **558 tests, 536 pass, 17 fail, 5 skipped** (120 s).
  - 16 échecs = `packages/browser/test/browser-integration.test.ts` : binaire
    Playwright Chromium absent de la machine (`npx playwright install` non
    exécuté) — échec d'environnement, pas un défaut code prouvé.
  - 1 échec = `apps/cli/test/mcp-live.test.mjs` : timeout MCP stdio (10 s) —
    flaky ou lenteur au premier run ; à re-exécuter isolément.
  - Le run 1 donnait 537 pass / 16 fail : le test MCP live est instable.
- `npm run build` (Desktop Vite) : OK (37,7 s, avertissement chunk > 500 kB préexistant).

## État des branches et PRs (API GitHub, 17/12/2026)

31 branches distantes. PRs ouvertes (8), toutes en chaîne non mergée vers `main`
sauf #21 (REA A01 → main) et #19 (fix/connect-provider-picker → main) :
#19 connect picker, #21 REA A01 agent-loop, #22 A02 work-modes, #23 A03
interactive-tools, #24 A04 durable-sessions, #25 A05 context-budget,
#26 B01 multi-mcp, #27 MCP Marketplace, #28 MCP Marketplace V2.
Aucune release GitHub publiée. Le travail des autres agents est préservé :
cette PR part de `main` et ne touche pas ces branches.

## Matrice des 42 lots (état vérifié sur `main`)

| Lot | État | Preuve / écart principal |
|---|---|---|
| 01 Accueil | PARTIAL | Home TUI (`interface.mjs` homeLines) + onboarding provider ; pas d'écran « nouveau projet / importer GitHub » complet |
| 02 CLI/TUI | PARTIAL | TUI plein écran, palette, pickers, streaming ; pas de souris avant cette PR, pas de mode headless/JSON documenté dans le TUI |
| 03 Desktop | PARTIAL | Electron+React/Monaco (`apps/desktop`) : explorer, éditeur, onglets, panels ; moteur séparé du CLI (à unifier) |
| 04 Providers | EXISTING/VERIFIED (partiel) | Catalogue 288 providers, `/connect` masqué + validation live (`provider-catalog.mjs`, tests verts) ; OAuth non vérifié |
| 05 Sélection modèle | EXISTING | Picker `/models` filtrant, fallback NVIDIA sans clé ; prix/capacités affichés : non vérifié |
| 06 Modes de travail | PARTIAL | Chat + `/code` ; Plan/Review/Debug/Auto : PR #22 non mergée |
| 07 Task Agent | PARTIAL (CLI livré) | Plan Basic/Medium/Thinking, édition/confirmation, persistance dans le CLI (`task-agent.mjs`, `/tasks *`) ; **exécution réelle via inspectAgent et parallèle coordonné ajoutés (Mission 3)** ; panneau latéral TASKS dans la sidebar TUI. Desktop panneau tâches : à faire. |
| 08 Agents spécialisés | PARTIAL | `packages/agents` (profiles, mailbox, parallel, supervision) testé ; catalogue 20 rôles du blueprint non exposé en UI |
| 09 Agents personnalisés | PARTIAL | Définitions/assignment testés (`packages/agents`) ; UI create/edit/import absente du CLI |
| 10 Orchestration parallèle | PARTIAL | `parallel.ts`, worktrees (`git.mjs`) ; conflits/verrous UI non vérifiés |
| 11 MCP multi-serveurs | PARTIAL | Client MCP stdio (`mcp.mjs` + fixture), test live flaky ; HTTP/SSE, OAuth, reconnexion : PR #26 non mergée |
| 12 MCP Marketplace | MISSING (sur main) | PRs #27/#28 ouvertes, non mergées |
| 13 Fichiers/code | EXISTING (partiel) | read/write/edit/search, index contexte (`context-*.mjs`), symboles ; LSP/AST sémantique : non vérifié |
| 14 Terminal | PARTIAL | `terminal.mjs` + process-host ; streaming/timeout testés partiellement |
| 15 Navigateur | PARTIAL | `packages/browser` complet en tests unitaires ; tests réels bloqués (Playwright absent) → NOT TESTED live |
| 16 Git/GitHub | EXISTING (partiel) | `git.mjs`, `github.mjs`, checkpoints ; PR #19 et workflows CI présents |
| 17 Sessions | EXISTING | `sessions.mjs`, reprise testée (`sessions.test.mjs`) ; durable cross-restart : PR #24 |
| 18 Mémoire | PARTIAL | `context-memory`, `packages/context` testés ; contrôle utilisateur complet non vérifié |
| 19 Contexte | EXISTING (partiel) | `context-budget`, compaction tests ; PR #25 non mergée |
| 20 Checkpoints | EXISTING | `git-checkpoints.mjs`, `restore.mjs` testés |
| 21 Coûts/budgets | PARTIAL | `packages/persistence/budget`, `quota.mjs` testés ; alertes temps réel UI non vérifiées |
| 22 Modèles éco/quotas | BLOCKED | Aucun partenariat/quota gratuit confirmé — ne rien inventer (blueprint §NPM) |
| 23 Permissions/sandbox | PARTIAL | Approvals diff dans le TUI, `approval.mjs`, policy pkg ; sandbox OS non vérifié |
| 24 Coffre secrets | EXISTING | Vault natif Windows/Linux (`vault-windows.mjs`), clés masquées, jamais rendues — tests verts |
| 25 Protection instructions | PARTIAL | `terminalText` sanitise l'affichage ; filtrage instructions web/MCP non audité ligne à ligne |
| 26 Autocorrection | PARTIAL | Retries provider bornés (`ask.mjs`) ; boucle autocorrection agent non vérifiée |
| 27 Reprise interruption | PARTIAL | Sessions + `packages/recovery` testés ; reprise Build interrompu : PR #24 |
| 28 Commandes CLI | PARTIAL | `/help /connect /models /model /providers /login /code /sessions /sidebar /clear /exit /status` ; manquent `/tasks* /mcp /marketplace /memory /checkpoint /compact /cost /doctor /settings /export /update…` (voir tracker) |
| 29 Agent Marketplace | MISSING | `packages/marketplace` = squelette testé, pas de marketplace communautaire |
| 30 Extensions/skills/hooks | PARTIAL | `packages/extensions`, `plugins`, `plugins2` testés ; hooks/skills UI non vérifiés |
| 31 NPM/distribution | PARTIAL | `@witflag/cli` 0.1.2 `private:true`, workflow publish présent ; **non publié** (aucune release, `private:true`) — ne pas annoncer |
| 32 Onboarding | PARTIAL | Provider picker + clé masquée + découverte auto au 1er lancement ; étapes langue/projet/MCP du blueprint absentes |
| 33 Exigences non fonct. | PARTIAL | i18n/a11y/perf packages testés ; FR/EN/AR complets non vérifiés |
| 34 Tests/validation | PARTIAL | 558 tests, CI multi-workflows ; live Playwright/MCP instables ou absents localement |
| 35 Comparaison concurrents | MISSING → fait dans cette PR | Voir `WITFLAG-COMPETITOR-MATRIX.md` |
| 36 Doc/communauté | PARTIAL | README + docs/cli LOT-* ; site/exemples/feedback absents |
| 37 Partenariats providers | BLOCKED | Aucun accord confirmé |
| 38 Modèle économique | BLOCKED | Décision commerciale non prise |
| 39 Défilement intelligent | VERIFIED (CLI) | Scrollbar proportionnelle, molette, drag pressé/clic piste, PgUp/PgDn, /top, /bottom, follow suspendu — `apps/cli/src/scroll.mjs` + tests verts (clipboard-scroll.test.mjs) |
| 40 Copie universelle | VERIFIED (CLI+Desktop) | `[Copy response]` sous chaque réponse, `/copy [last|code|N|conversation]`, Ctrl+Y, presse-papiers OS réel — `apps/cli/src/clipboard.mjs` + tests verts ; Desktop boutons Copy — build vert, runtime Electron NOT TESTED |
| 41 Ergonomie avancée | PARTIAL | Sidebar toggle, palette ; recherche conversation/bookmark absents |
| 42 Ergonomie Desktop | PARTIAL | Panels redimensionnables/rétractables, onglets ; drag&drop fichiers, plein écran non vérifiés |

## Défauts confirmés dans cette PR (corrigés)

- Aucun mécanisme de copie dans le TUI (Lot 40) — bouton absent, donc aucun
  risque de faux « Copied », mais exigence critique non tenue.
- La conversation TUI ne défilait pas : `lines.slice(-bodyRows)` forçait le
  bas en permanence, impossible de relire l'historique pendant le streaming
  (Lot 39, SCR-009/015).

## BLOCKED externes (documentés, pas contournés)

- `gh` CLI absent de la machine : PR créée via l'API GitHub scriptée (voir §Publication du tracker) ou à créer manuellement si le token manque les droits `pull_requests:write`.
- Playwright Chromium non installé : tests navigateur live NOT TESTED.
- Publication NPM : paquet `private:true`, aucune release — décision de publication requise du mainteneur.
