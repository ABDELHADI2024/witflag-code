# LOT-06-SPEC — Modes de travail

## 1. Exigences (cahier des charges maître, Lot 06)
Modes Chat, Plan lecture seule, Build, Review, Debug, Auto selon permissions.

## 2. Objectif utilisateur
Permettre à l'utilisateur de choisir le mode de travail adapté à sa tâche, avec différents niveaux d'autonomie et de permission.

## 3. Architecture
- `apps/cli/src/interface.mjs` : modes gérés via `/code`, `/tasks`, et le work mode
- `apps/cli/src/agent.mjs` : `inspectAgent` avec approbations par outil (edit/create/terminal/browser/MCP)
- `packages/policy/src/index.ts` : politiques de permission

## 4. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-06-01 | Mode Chat (lecture + écriture assistée) | FAIT | `/ask`, `/chat`, `inspectAgent` |
| MT-06-02 | Mode Build (édition avec approbation) | FAIT | `/code` avec approveEdit/approveCreate |
| MT-06-03 | Mode Plan (lecture seule) | FAIT | `/tasks new` (génération de plan sans exécution) |
| MT-06-04 | Mode Review/Debug | PARTIAL | inspectAgent avec outils read/inspect |

## 5. Preuves
- PR #22 (work modes) : mergé dans la consolidation
