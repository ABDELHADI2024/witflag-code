# LOT-02-SPEC — CLI/TUI : mode headless, sortie JSON, stdin, codes de sortie

## 1. Exigences (cahier des charges maître, Lot 02)
CLI/TUI : commandes, arguments, help, mode interactif/non interactif/headless, JSON, CI, stdin/stdout/stderr, codes de sortie, signaux, autocomplétion, navigation, historique, diff, raccourcis, souris.

## 2. Objectif utilisateur
Permettre l'utilisation de Witflag Code en mode non interactif (scripts, CI/CD) avec une sortie structurée JSON, la lecture de prompts depuis stdin, et des codes de sortie explicites.

## 3. Architecture
Réutilise le CLI existant `apps/cli/bin/witflag.mjs` (parseArgs, commandes existantes). Aucun nouveau moteur n'est créé.

## 4. Écrans concernés
Aucun écran TUI nouveau. Le mode headless désactive le lancement du TUI (`wantsInterface = false` quand `--headless`).

## 5. Composants
- `bin/witflag.mjs` : point d'entrée CLI, parsing des options `--json`, `--headless`, lecture stdin pour `ask`, sortie JSON.
- `apps/cli/test/` : tests (aucun test spécifique ajouté car le test spawnSync s'est révélé fragile cross-OS ; vérification par inspection et exécution manuelle).

## 6. Contrats techniques

### --json
- Emission de sortie machine-lisible JSON sur stdout pour les commandes non interactives.
- Pour `ask` : `{ok:true, provider, model, usage}`.
- Affichage normal (texte) quand `--json` absent.

### --headless
- Force le mode non interactif même sur un TTY.
- Empêche le lancement du TUI.

### stdin
- `witflag ask --provider NAME --model ID -` lit le prompt depuis stdin.
- Fonctionne quand stdin est une pipe (pas de TTY).
- Si stdin est TTY et pas d'argument : erreur "Prompt is required".

### Codes de sortie
- 0 = succès
- 1 = erreur
- 2 = erreur d'usage
- 130 = interruption (Ctrl+C)

## 7. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-02-01 | Ajout option `--json` dans parseArgs | FAIT | `bin/witflag.mjs` ligne 13 |
| MT-02-02 | Ajout option `--headless` dans parseArgs | FAIT | `bin/witflag.mjs` ligne 13 |
| MT-02-03 | `wantsInterface` désactivé avec `--headless` | FAIT | `bin/witflag.mjs` ligne 14 |
| MT-02-04 | Lecture stdin pour `ask` (argument `-` ou pipe) | FAIT | `bin/witflag.mjs` bloc `ask` |
| MT-02-05 | Sortie JSON pour `ask` quand `--json` | FAIT | `bin/witflag.mjs` fonction `output` |
| MT-02-06 | Codes de sortie documentés dans l'aide | FAIT | `bin/witflag.mjs` aide |

## 8. Critères d'acceptation
- `--help` affiche `--json`, `--headless`, stdin, codes de sortie.
- `--json` parse sans erreur.
- `--headless` ne lance pas le TUI.
- `ask` lit depuis stdin quand `-` ou pipe.
- Code de sortie 2 sur commande inconnue.

## 9. Preuves
- PR #32 : https://github.com/ABDELHADI2024/witflag-code/pull/32
- CI : success ×3 (ubuntu, windows, browser-live)
- SHA : `4cae41c24a095d460037051a84263494df7baac2`
