# LOT-42-SPEC — Ergonomie Desktop / Panneau latéral TASKS détaillé

## 1. Exigences (cahier des charges maître, Lot 42)
Panneau latéral Tasks affichant : tâches totales, terminées, en cours, restantes, sous-agents responsables, progression réelle, erreurs, blocages. Boutons fonctionnels Edit, Confirm, Pause, Resume, Retry, Cancel selon l'état de chaque tâche. Développement/réduction de chaque tâche pour consulter ses détails. Même exigences CLI/TUI et Desktop.

## 2. Objectif utilisateur
Permettre à l'utilisateur de consulter et piloter le Task Agent depuis un panneau latéral : voir l'état de chaque tâche, qui est responsable, où en est la progression, et agir (éditer, confirmer, démarrer, pauser, reprendre, relancer, annuler).

## 3. Architecture
- `apps/cli/src/task-agent.mjs` : `planProgress`, `renderTaskPlan`, `createParallelTaskRunner` (pause/resume/retry/cancel), `addTask/editTask/deleteTask/confirmPlan`.
- `apps/cli/src/interface.mjs` : nouveau mode d'affichage `tasks-panel` (écran plein écran TUI), navigation clavier/souris, boutons d'action par état.
- `apps/desktop/src/main.tsx` : panneau Tasks existant (à adapter avec les mêmes données).

## 4. Écrans concernés
- TUI : écran "Task Agent" plein écran (mode `tasks-panel`), accessible via `/tasks panel`.
- Desktop : panneau latéral Tasks (adaptation ultérieure).

## 5. Contrat de l'écran Task Agent (TUI)
### Nom : Task Agent
### Objectif : gestion et suivi des tâches
### Point d'entrée : commande `/tasks panel` (ou touche dédiée)
### Navigation : sidebar → écran plein écran ; retour avec Esc
### Wireframe (adapté TUI) :
```
+---------------- TASK AGENT ----------------+
| Plan: Build my app · Medium · confirmed    |
| Progress: 2/5 (40%)                        |
|                                            |
| 01. ✓ Analyze project   (planner)          |
|      deps: none                            |
|      objective: map the repository         |
| 02. ▶ Build backend    (executor) · RUNNING|
|      deps: t1                              |
|      [Pause] [Cancel]                      |
| 03. ○ Create database  (architect) · PENDING|
|      deps: t2                              |
|      [Start when ready]                    |
| 04. ✗ Write tests      (tester) · FAILED   |
|      deps: t2                              |
|      error: connection refused             |
|      [Retry] [Cancel]                      |
| 05. ○ Write docs       (documentation)     |
|      deps: t4                              |
|      [Blocked: t4 failed]                  |
|                                            |
| Actions: [Edit] [Confirm] [Start]          |
| Esc: return to conversation                |
+--------------------------------------------+
```
### États de tâche et boutons disponibles
| État | Boutons | Raccourci |
|---|---|---|
| Pending | Edit, Confirm (si plan draft), Start (si plan confirmé) | E, C, S |
| Running | Pause, Cancel | P, X |
| Paused | Resume, Cancel | R, X |
| Succeeded | (aucun) | — |
| Failed | Retry, Cancel | R, X |
| Blocked | (aucun, message dépendance) | — |
| Cancelled | (aucun) | — |

### Données affichées
- Plan : id, niveau (basic/medium/thinking), statut, progression (succeeded/total, percent).
- Par tâche : numéro, marqueur d'état, id, titre, agent, dépendances, objectif (medium+), résultat attendu (medium+), micro-tâches (thinking), fichiers (thinking), outils (thinking), risques (thinking), validation (thinking), erreur si échec.

### Interactions
- Clavier : flèches haut/bas pour sélectionner une tâche ; 'e' Edit ; 'c' Confirm ; 's' Start ; 'p' Pause ; 'r' Resume ; 'x' Cancel ; 'y' Retry ; Esc retour.
- Souris (SGR) : clic sur une tâche pour la sélectionner ; clic sur un bouton d'action pour l'exécuter.
- Développement/réduction : touche 'd' ou clic sur la ligne de tâche pour afficher/masquer les détails.

## 6. Décomposition LOT → MISSION → TÂCHE → MICRO-TÂCHE → ACTION → TEST → PREUVE

### MISSION : Panneau latéral TASKS détaillé (Lot 42)

#### TÂCHE 1 : Écran Task Agent plein écran (TUI)
| Micro-tâche | Description | État | Fichiers | Critère |
|---|---|---|---|---|
| MT-42-1-1 | Mode d'affichage `tasks-panel` dans render() | À faire | interface.mjs | Rendu sans erreur |
| MT-42-1-2 | Affichage plan (niveau, statut, progression) | À faire | interface.mjs | Données correctes |
| MT-42-1-3 | Affichage liste tâches (état, id, titre, agent, deps) | À faire | interface.mjs | Toutes les tâches affichées |
| MT-42-1-4 | Développement/réduction détails par tâche (touche 'd') | À faire | interface.mjs | Détails affichés/masqués |
| MT-42-1-5 | Navigation clavier flèches pour sélectionner tâche | À faire | interface.mjs | Sélection se déplace |
| MT-42-1-6 | Retour à la conversation (Esc) | À faire | interface.mjs | Mode précédent restauré |

#### TÂCHE 2 : Boutons d'action par état de tâche
| Micro-tâche | Description | État | Fichiers | Critère |
|---|---|---|---|---|
| MT-42-2-1 | Bouton Edit sur tâche pending | À faire | interface.mjs | Ouvre édition titre |
| MT-42-2-2 | Bouton Confirm sur plan non confirmé | À faire | interface.mjs | Plan confirmé |
| MT-42-2-3 | Bouton Start sur plan confirmé | À faire | interface.mjs | Exécution lancée |
| MT-42-2-4 | Bouton Pause sur tâche running | À faire | interface.mjs | Tâche en pause |
| MT-42-2-5 | Bouton Resume sur tâche paused | À faire | interface.mjs | Tâche reprise |
| MT-42-2-6 | Bouton Retry sur tâche failed/blocked/cancelled | À faire | interface.mjs | Tâche réarmée |
| MT-42-2-7 | Bouton Cancel sur tâche running/paused | À faire | interface.mjs | Tâche annulée |

#### TÂCHE 3 : Interactions souris et clavier
| Micro-tâche | Description | État | Fichiers | Critère |
|---|---|---|---|---|
| MT-42-3-1 | Clic souris SGR sur tâche pour sélection | À faire | interface.mjs | Sélection mise à jour |
| MT-42-3-2 | Clic souris SGR sur bouton d'action | À faire | interface.mjs | Action exécutée |
| MT-42-3-3 | Raccourcis clavier E/C/S/P/R/X/y | À faire | interface.mjs | Action correspondante |

#### TÂCHE 4 : Tests réels
| Micro-tâche | Description | État | Fichiers | Critère |
|---|---|---|---|---|
| MT-42-4-1 | Test unitaire rendering mode tasks-panel | À faire | test file | Snapshot correct |
| MT-42-4-2 | Test TUI navigation + actions boutons | À faire | test file | Actions effectuent les opérations |
| MT-42-4-3 | Non-régression suites existantes | À faire | tous tests | 0 régression |

## 7. Critères d'acceptation
- Écran Task Agent affiche toutes les tâches avec état, agent, dépendances, progression.
- Chaque tâche développable affiche détails (objectif, micro-tâches, fichiers, outils, risques, validation, erreur).
- Boutons d'action adaptés à l'état de chaque tâche (pas de bouton inactif sans justification).
- Progression mise à jour en temps réel depuis les événements du moteur.
- Navigation clavier et souris fonctionnelles.
- Pas de régression sur les 586 tests existants.

## 8. Preuves attendues
- PR GitHub créée.
- CI verte (ubuntu, windows, browser-live).
- Tests TUI nouveaux verts.
- SHA distant vérifié identique au local.

## Ergonomie Desktop (Mission 07)

### Livré
- Moniteur latéral TASKS (Mission 06) préservé + vue complète « Task Agent » (création, édition,
  exécution, détails, actions temps réel).
- Gates de suppression inline en deux temps (agents + tâches) remplaçant window.confirm natif
  (non fiable sous automation, UX inférieure).
- Édition inline du titre de tâche (plus de window.prompt) dans la vue Task.
- Synchronisation temps réel du statut du plan (Start/Pause/Resume/Cancel reflètent l'état réel
  du runner).

### Écarts documentés
- Redimensionnement des panneaux (E23) : NON implémenté — panneau latéral à largeur fixe,
  panneaux bas à hauteur fixe. PanelResizer est un élément de structure cible.

### Preuves
- E2E : navigation, suppression en deux temps, édition inline, statuts temps réel — 24 PASS, 0 FAIL.
