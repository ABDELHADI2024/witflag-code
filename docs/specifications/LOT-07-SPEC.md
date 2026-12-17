# LOT-07-SPEC — Task Agent : Basic / Medium / Thinking + exécution réelle

## 1. Exigences (cahier des charges maître, Lot 07)
Task Agent : plan Basic/Medium/Thinking, édition, confirmation, suivi réel.
- Basic : liste courte des tâches à réaliser.
- Medium : explication intermédiaire de chaque tâche, avec objectif et résultat attendu.
- Thinking : décomposition détaillée en micro-tâches, dépendances, fichiers, outils, risques, méthodes et critères de validation. Ce n'est PAS l'affichage du raisonnement interne privé du modèle.
- Actions obligatoires : Edit, Confirm, Add, Delete, Reorder, Regenerate, Save, Cancel, Start, Pause, Resume, Retry.
- Le plan doit être modifiable avant confirmation.
- Pendant l'exécution : afficher les tâches réellement réalisées, en cours, bloquées, restantes.
- Afficher le sous-agent responsable de chaque tâche.
- Progression provenant des événements réels du moteur, jamais fictive.

## 2. Objectif utilisateur
Décomposer un objectif en tâches planifiées, les éditer, les confirmer, puis les exécuter réellement avec suivi de progression temps réel.

## 3. Architecture
- `packages/core/src/index.ts` : `validateGraph`, `readyTasks`, `blockedTasks` (validation du graphe de dépendances, détection des tâches prêtes/bloquées).
- `packages/agents/src/index.ts` : `profiles`, `toolsForRole`, `defaultCapabilities` (rôles et capacités par agent).
- `apps/cli/src/agent.mjs` : `inspectAgent` (moteur de coding unique : read/edit/create/terminal/browser/MCP avec approbations humaines).
- `apps/cli/src/task-agent.mjs` : gestion de plan, `createParallelTaskRunner`, `runTaskWithEngine`, `FileLockManager`.
- `apps/cli/src/interface.mjs` : commandes `/tasks *`, panneau latéral TASKS, Ctrl+T pause/resume.

## 4. Écrans concernés
- TUI : commande `/tasks`, panneau latéral TASKS dans la sidebar.

## 5. Contrats techniques

### Niveaux de plan
- Basic : id, title, agent, dependencies.
- Medium : + objective, expectedResult.
- Thinking : + microTasks, files, tools, risks, validation (exigés par validation).

### États de tâche
Pending, Running, Succeeded, Failed, Blocked, Cancelled.

### Transitions autorisées
pending → running/blocked/cancelled ; running → succeeded/failed/cancelled ; états finaux : succeeded, failed, blocked, cancelled.

### FileLockManager
Verrous exclusifs sur fichiers déclarés couvrant edit, create, terminal, MCP. Tâche sans fichier déclaré = exclusivité globale.

### runTaskWithEngine
Wrappe `inspectAgent` avec allowlists d'outils par rôle et verrous de fichiers. Retourne {status:'succeeded'|'failed', error?, result?}.

### createParallelTaskRunner
Tâches indépendantes en parallèle, dépendances respectées (readyTasks), maxConcurrent (défaut 3), pause/resume/retry/cancel, progression sur états réels.

## 6. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-07-01 | Plan Basic/Medium/Thinking validé (graphe, agents, états) | FAIT | task-agent.mjs |
| MT-07-02 | Edit/Add/Delete/Reorder/Regenerate avant confirmation | FAIT | task-agent.mjs + interface.mjs |
| MT-07-03 | Confirm puis Start/Pause/Resume/Retry/Cancel réels | FAIT | createTaskRunner + createParallelTaskRunner |
| MT-07-04 | Génération du plan par le provider | FAIT | /tasks new (JSON parsé+validé) |
| MT-07-05 | Persistance .witflag/tasks/*.json | FAIT | saveTaskPlan/loadTaskPlan |
| MT-07-06 | Exécution réelle via inspectAgent (read/edit/create/terminal/browser/MCP) | FAIT | runTaskWithEngine |
| MT-07-07 | Parallèle coordonné + dépendances | FAIT | createParallelTaskRunner |
| MT-07-08 | Verrous de fichiers (toutes voies de modification) | FAIT | FileLockManager |
| MT-07-09 | Panneau latéral TASKS temps réel | PARTIAL | sidebarLines (partiel, voir LOT-42) |

## 7. Critères d'acceptation
- Plan thinking exige microTasks + validation.
- Cycle/deps inconnus rejetés.
- Édition invalide la confirmation.
- Exécution séquentielle puis parallèle par dépendances.
- Échec bloque les dépendants.
- Progression calculée sur états réels.
- Pause entre tâches (Ctrl+T).
- Approbation humaine préservée pour chaque outil.

## 8. Preuves
- PR #30 : https://github.com/ABDELHADI2024/witflag-code/pull/30 (plan)
- PR #31 : https://github.com/ABDELHADI2024/witflag-code/pull/31 (exécution réelle + parallèle)
- Tests : task-agent.test.mjs (8), task-engine.test.mjs (8), task-agent-tui.test.mjs (3) — tous verts.

## Task Agent Desktop (Mission 07)

### Livré
- Vue dédiée « Task Agent » (TaskPanel) : création de plans Basic/Medium/Thinking, ajout de tâches
  (titre + agent), édition inline du titre, confirmation, démarrage, pause/reprise (redémarrage de
  l'exécuteur corrigé), annulation, retry, suppression (gate en deux temps), sauvegarde.
- Exécution réelle via provider synthétique (workspace.chat), progression issue des événements
  réels (task-started/task-updated/plan-*).
- Bugs corrigés : boucle infinie blockedTasks, task:plan-confirm (planId:id), refus des brouillons
  vides, resume ne relançant pas l'exécuteur, statut du plan non synchronisé avec l'UI.
- Persistance : plans dans userData/witflag-task-plans.json (auto-sauvegarde à chaque mutation +
  « Restore latest plan »).
- Exécution parallèle bornée (MAX_PARALLEL_TASKS=4), dépendances via readyTasks (Lot 10).

### Écarts documentés
- Reorder et Regenerate : IPC + store implémentés et testés (task-store.test.mjs), boutons UI
  Desktop non câblés.
- E17 pause : best effort (provider synthétique trop rapide pour attraper un plan running de
  manière fiable) ; machine à états couverte par tests unitaires.
- E18 retry : pas d'injection d'échec via l'UI avec le provider synthétique ; sémantique couverte
  par tests unitaires.

### Preuves
- E2E : plans Basic/Medium/Thinking créés, édités, confirmés, exécutés (2/2, 3/3), annulés,
  persistés après redémarrage — 24 PASS.
