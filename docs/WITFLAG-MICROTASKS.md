# WITFLAG CODE — Micro-tâches (contrat §19)

## MT-39/40-01 — Scrollbar conversation TUI (Lot 39)
- État initial : MISSING (seul le panneau diff défilait).
- Fichiers : `apps/cli/src/scroll.mjs` (nouveau), `apps/cli/src/interface.mjs`.
- Tests positifs : géométrie proportionnelle, `offsetForTrackRow`, PgUp×8 → `line-01` visible ; wheel-up déplace ; clic piste x=mainCols jump ; `/bottom` → dernière ligne.
- Tests négatifs : offset clampé (négatif, > max) ; souris ignorée en dialogues.
- Non-régression : suites `interface*.test.mjs` vertes (46 tests avec le nouveau fichier).
- Résultat : FAIT dans cette PR.

## MT-39/40-02 — Copie universelle CLI (Lot 40)
- État initial : MISSING (aucun bouton, aucun presse-papiers).
- Fichiers : `apps/cli/src/clipboard.mjs` (nouveau), `interface.mjs`.
- Tests positifs : texte exact (Unicode/indentation) vers clip.exe/pbcopy/wl-copy/xclip ; `/copy` après scroll copie la dernière réponse complète ; `/copy code` ; Ctrl+Y.
- Tests négatifs : outil absent → erreur explicite ; spawn status≠0 → erreur ; TUI n'affiche jamais « Copied ✓ » sur échec.
- Smoke réel : copie Windows `clip.exe` relue par `Get-Clipboard` (contenu conforme, CRLF appliqué par l'OS).
- Résultat : FAIT dans cette PR.

## MT-40-03 — Copie Desktop (Lots 40/42)
- État initial : MISSING (aucun bouton dans `main.tsx`).
- Fichiers : `apps/desktop/src/main.tsx`.
- Tests : build Vite vert ; parcours Electron/clipboard NOT TESTED (pas d'exécution Electron dans `npm test` racine ; `test:electron` existe — à lancer en CI).
- Résultat : FAIT (code), NOT TESTED (runtime Electron).

## MT-07 Task Agent CLI (LOT 07) — FAIT dans la mission 2
- État initial : PARTIAL (packages/missions existant, aucun Task Agent dans le CLI).
- Fichiers : apps/cli/src/task-agent.mjs (nouveau), apps/cli/src/interface.mjs (commandes /tasks), tests task-agent(.|-tui).test.mjs.
- Contrat : plan Basic/Medium/Thinking modifiable (add/edit/desc/delete/reorder/regenerate), confirmation explicite requise avant start, pause Ctrl+T, resume, retry, cancel ; progression calculée sur les états réels (packages/core readyTasks/blockedTasks), sous-agent par tâche affiché.
- Limites assumées : génération via le provider actif (JSON validé, échec explicite) ; exécution = un appel provider par tâche (pas encore l'agent /code par tâche) ; pas de panneau tâches latéral (rendu en messages + statut temps réel).
- Résultat : 11 tests ajoutés verts ; non-régression interface*.

## Backlog (prochaines micro-tâches, non démarrées)
- MT-07 Task Agent CLI : brancher `packages/missions` sur le TUI (niveaux, édition, confirm, pause/retry) — dépend de la chaîne PR #21/#22.
- MT-02 headless/JSON : auditer `bin/witflag.mjs`, ajouter `--json` si absent.
- MT-15 browser live : installer Playwright en CI, rendre les 16 tests navigateur verts ou les skipper proprement hors CI.
- MT-11 MCP live flaky : isoler la cause du timeout 10 s (`mcp-live.test.mjs`).
