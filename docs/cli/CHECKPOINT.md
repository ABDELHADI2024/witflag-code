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

## Blocage recette réelle (unique prérequis manquant)

Aucune clé `NVIDIA_API_KEY` dans l'environnement de la session :
connexion NIM, appels d'outils réels et recette coding réelle sont
**BLOCKED** (refus propres vérifiés : `Set NVIDIA_API_KEY…`, exit 2).
Action : renseigner la variable + indiquer le modèle Nemotron exact,
puis rejouer le guide du rapport — aucun changement de code attendu.

## CI de branche

PR de revue vers `main` + dispatches `witflag-cli.yml`,
`witflag-cli-types.yml`, `lot1.yml`. Conclusions sur le SHA final :
voir rapport de session associé (un fichier ne peut pas contenir le
hash du commit qui le contient).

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

**LOT-03 NON CLÔTURÉ au sens « validé en réel »** : intégration livrée
et prouvée en simulé ; `NEMOTRON — PARCOURS CODING VALIDÉ EN RÉEL`
non déclaré faute de clé. PR prête à relire ; merge uniquement sur
instruction explicite.
