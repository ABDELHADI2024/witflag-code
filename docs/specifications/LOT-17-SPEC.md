# LOT-17-SPEC — Sessions persistantes

## 1. Exigences (cahier des charges maître, Lot 17)
Sessions persistantes et reprise.

## 2. Objectif utilisateur
Permettre de sauvegarder et restaurer des sessions de travail, y compris après interruption.

## 3. Architecture
- `apps/cli/src/sessions.mjs` : gestion des sessions (list, load, save)
- `apps/cli/src/interface.mjs` : commande `/sessions`, reprise dans le TUI
- `packages/persistence/src/session-contract.ts` : contrat de session
- `apps/desktop/src/main.tsx` : `conversationLoad`, `conversationSave` via IPC

## 4. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-17-01 | Sauvegarde de session | FAIT | `sessions.mjs`, `conversationSave` |
| MT-17-02 | Chargement de session | FAIT | `conversationLoad`, `/sessions` |
| MT-17-03 | Liste des sessions | FAIT | `sessions.list()`, `/sessions` |
| MT-17-04 | Reprise après interruption | PARTIAL | PR #24 (durable-sessions) |

## 5. Preuves
- PR #24 (durable-sessions) : mergé dans la consolidation
- `apps/cli/test/sessions.test.mjs` : tests verts
