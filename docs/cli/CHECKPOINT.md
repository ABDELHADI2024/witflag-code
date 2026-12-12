# Checkpoint — 2026-12-12 (session 6, LOT-03)

Dépôt : ABDELHADI2024/witflag-code
Branche : `feat/lot-03-nvidia-nemotron` (PR de revue vers `main`)
Base : `222d934` — LOT-05 (PR #1), LOT-01 (PR #2), LOT-02 (PR #3)
intégrés sur `main` (CI verte sur `222d934` : 502/5/0 racine, 107/5/0 CLI).

## LOT-03 NVIDIA Nemotron — réalisé hors recette réelle (détail : `LOT-03-NVIDIA-NEMOTRON.md`)

- `packages/nvidia` existait (adaptateur dédié) mais NVIDIA était
  **inaccessible depuis la CLI** ; intégration livrée en réutilisant
  l'adaptateur : entrée catalogue `nvidia` (13e provider), fabrique
  `ask.mjs`, whitelist Vault Windows. Découverte, sessions et auth
  suivent automatiquement via le catalogue.
- **Variable exacte : `NVIDIA_API_KEY`** (env ou Vault via
  `auth login nvidia`). Modèle : ID exact retourné par
  `witflag models list --provider nvidia` (`[A-Za-z0-9._:/-]{1,256}` ;
  `candidateModels` pré-vérifiés dans `packages/nvidia`).
- Installation réelle prouvée : paquet packagé installé en préfixe
  vierge (`0.1.0`, `providers list` expose nvidia).
- Boucle agent démo complète en simulé à travers les vrais
  `ask`/`inspectAgent` (transport scripté) : lecture → proposition →
  approbation → modification → test vert, diff conservé au rapport.

## Validation locale (sur la branche)

- Ciblés nvidia/catalogue/credentials/sessions : **12 pass / 0 fail**
- `npm test` racine : **507 pass / 5 skipped / 0 fail** (502 + 5)
- Workspace CLI : **112 pass / 5 skipped / 0 fail** (107 + 5)
- Typecheck, doctor : PASS ; packaging PASS (220.1 kb)
- Live providers/Vault/GitHub : inchangés, **NOT TESTED**

## Recette réelle NVIDIA — résolue (tentatives 2–4, détail au rapport)

Cause racine double : le coffre Witflag contenait un **autre
credential** que la clé fonctionnelle d'OpenCode (empreintes
`len=203 sha=3b144444` vs `len=70 sha=32854b3c` ; la première
authentifie `/models` mais reçoit 403 sur l'inférence), et la
**rotation DPAPI Windows était cassée** (`File.Replace` avec backup
`$null` → exception ; corrigé avec backup temporaire valide +
régression double-`set` dans le test vault live gaté CI).
Clé fonctionnelle recopiée au coffre (empreinte vérifiée), puis
recette complète réelle sur `nvidia/nemotron-3.5-bolt-e4b` :
découverte, `ask` minimal, outil, boucle agent démo (lecture →
proposition → approbation → modification → test vert, diff au rapport).

## CI de branche

PR #4 de revue vers `main` (non mergée) :
https://github.com/ABDELHADI2024/witflag-code/pull/4
Sur le commit `c0dcbb6`, les quatre runs sont **success** :
- WITFLAG CLI (PR) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994151125
- WITFLAG CLI (dispatch) : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994148945
- Type audit : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994151969
- LOT 1 validation : https://github.com/ABDELHADI2024/witflag-code/actions/runs/48994154570

Commit docs final revérifié par dispatch sur son propre SHA avant le
verdict de session (un fichier ne peut pas contenir le hash du commit
qui le contient).

## Écarts restants

- Recette réelle NVIDIA/Nemotron : BLOCKED (clé absente) — voir ci-dessus.
- `mission resume` : NOT IMPLEMENTED (signalé LOT-02, non couvert ici).
- Entrées TUI `github`/`mission` : absentes du contrat actuel.
- Providers live 12→13 (nvidia inclus) et Vault live sur HEAD : NOT TESTED.
- Packages hors prompt (`che`, `plugins2`, `nvidia` specialist, `collective`…) :
  audit de frontières toujours ouvert.

## Stockage / nettoyage

Sources sous `T:\Agent code\witflag-code2` (hash vérifiés).
Préfixe d'installation propre, démo, cache Playwright et temporaire C
supprimés après publication. Clone `T:` BLOCKED côté git (AirLiveDrive).

## Verdict

**NEMOTRON — PARCOURS CODING VALIDÉ EN RÉEL** : les cinq étapes de la
recette passent en réel (modèle `nvidia/nemotron-3.5-bolt-e4b`,
clé du coffre, diff et test démo verts au rapport LOT-03).
PR prête à relire ; merge uniquement sur instruction explicite.
