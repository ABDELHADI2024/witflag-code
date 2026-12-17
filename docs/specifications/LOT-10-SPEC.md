# LOT-10-SPEC — Orchestration parallèle

## 1. Exigences (cahier des charges maître, Lot 10)
Orchestration parallèle : dépendances, isolation, worktrees, verrous, concurrence, conflits, communication, résultats.

## 2. Objectif utilisateur
Exécuter plusieurs tâches en parallèle tout en respectant leurs dépendances et en isolant les modifications concurrentes.

## 3. Architecture
- `packages/core/src/index.ts` : `validateGraph`, `readyTasks`, `blockedTasks`, `transition`
- `apps/cli/src/task-agent.mjs` : `createParallelTaskRunner`, `FileLockManager`
- `createParallelTaskRunner` : exécute les tâches indépendantes en parallèle (maxConcurrent configurable), respecte les dépendances via `readyTasks`, gère pause/resume/retry/cancel
- `FileLockManager` : verrous exclusifs sur fichiers déclarés couvrant edit, create, terminal, MCP

## 4. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-10-01 | Graphe des dépendances avec détection de cycles | FAIT | `validateGraph` dans packages/core |
| MT-10-02 | Tâches prêtes (dépendances satisfaites) | FAIT | `readyTasks` dans packages/core |
| MT-10-03 | Tâches bloquées | FAIT | `blockedTasks` dans packages/core |
| MT-10-04 | Exécution parallèle avec maxConcurrent | FAIT | `createParallelTaskRunner` |
| MT-10-05 | Verrous de fichiers exclusifs | FAIT | `FileLockManager` |

## 6. Preuves
- `apps/cli/test/task-engine.test.mjs` : 8 tests verts (dépendances, locks, pause, retry)

## Orchestration Desktop (Mission 07)

### Livré
- Runner parallèle borné dans le processus principal Desktop (runPlan/runTask) : jusqu'à
  MAX_PARALLEL_TASKS=4 tâches prêtes concurrentes, dépendances via readyTasks, pause/annulation
  stoppent la planification (les tâches en vol se terminent sans écraser l'état cancelled).
- Corrigé : exécution strictement séquentielle, resume ne relançant pas l'exécuteur, boucle
  infinie blockedTasks (détection des dépendances bloquées).
- CLI inchangé (createParallelTaskRunner + FileLockManager restent la référence TUI).

### Preuves
- task-store.test.mjs : graphe de dépendances, blocage, retry, progression (13 tests).
- E2E E16 : 3 tâches indépendantes exécutées et terminées (3/3) — 24 PASS.
