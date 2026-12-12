# Première version testable — guide de démarrage (Windows)

Version : paquet `witflag-cli-preview-0.1.0.tgz` du commit `fdee649`
sur `main`. Parcours vérifié de bout en bout le 2026-12-12 depuis ce
paquet précis (artefact CI, préfixe propre, hors clone du dépôt).

## 0. Prérequis

- **Windows 10/11** (Linux : même commandes `npm`, binaire `witflag` sans `.cmd`).
- **Node.js ≥ 22.18** installé et visible dans le PATH
  (`node --version`). `witflag doctor` le vérifie et échoue sinon —
  installer Node.js LTS récent puis rouvrir le terminal.

## 1. Récupérer le paquet

Artefact de revue hébergé sur le workflow CI du commit `fdee649` :

- Run : https://github.com/ABDELHADI2024/witflag-code/actions/runs/49008262893
- Artefact Windows : `witflag-cli-preview-windows-latest`
  (contient `witflag-cli-preview-0.1.0.tgz` + `.sha256` + `archive-contents.txt`)
- SHA-256 attendu du `.tgz` :
  `d7aa74d005611772acbf74206f9080c28fe5de798a11baf24514fdcbeba6337a`
  (vérifier avec `Get-FileHash` après extraction de l'artefact).

> Alternative depuis les sources : `node scripts/package-cli.mjs`,
> puis dans `dist/witflag-cli/` : `npm pack`, puis installer le `.tgz`
> produit (mêmes commandes d'installation qu'au §2).

## 2. Installer (préfixe propre, hors clone)

```powershell
$prefix = "$env:LOCALAPPDATA\witflag-cli"
npm install --global --prefix $prefix --ignore-scripts --no-audit --no-fund .\witflag-cli-preview-0.1.0.tgz
& "$prefix\witflag.cmd" --version    # → 0.1.0
& "$prefix\witflag.cmd" doctor       # → Node.js …: PASS
```

Ajouter `$prefix` au PATH utilisateur pour appeler `witflag`
directement, ou utiliser le chemin complet comme ci-dessus.

## 3. Enregistrer sa propre clé NVIDIA

Deux voies (la variable d'environnement a priorité sur le coffre) :

```powershell
# Voie A — variable d'environnement (session)
$env:NVIDIA_API_KEY = "nvapi-..."

# Voie B — coffre Windows (DPAPI), saisie masquée, persiste entre sessions
& "$prefix\witflag.cmd" auth login nvidia
& "$prefix\witflag.cmd" auth status   # nvidia doit apparaître configured:true
```

```powershell
& "$prefix\witflag.cmd" providers list   # nvidia / adapter nvidia / credential NVIDIA_API_KEY
```

## 4. Choisir Nemotron et lancer la première requête

```powershell
& "$prefix\witflag.cmd" models list --provider nvidia
# relever un ID exact, ex. nvidia/nemotron-3.5-bolt-e4b (format accepté : [A-Za-z0-9._:/-]{1,256})

& "$prefix\witflag.cmd" ask --provider nvidia --model nvidia/nemotron-3.5-bolt-e4b "Reply with the word READY."
# → READY
```

Sans clé : échec propre (`Set NVIDIA_API_KEY in your environment or
configure a secure credential vault`) — revenir au §3.

## 5. Interface complète (terminal plein écran, type OpenCode)

```powershell
& "$prefix\witflag.cmd" tui --provider nvidia --model nvidia/nemotron-3.5-bolt-e4b --workspace . --allow-read --allow-write
```

Terminal **interactif** requis (refus propre hors TTY). L'écran affiche
en permanence le statut (provider/modèle, workspace, session, tours),
les messages avec réponses en streaming, et la ligne de saisie en bas.

| Touche / commande | Effet |
|---|---|
| texte + Entrée | envoyer au modèle (réponse en streaming) |
| `/login nvidia` | saisie **masquée** de la clé, stockée au coffre (Entrée = valider, Échap = annuler) |
| `/models` | sélecteur de modèle (taper pour filtrer, ↑↓ + Entrée) ; sans clé stockée, les candidats vérifiés locaux s'affichent et le choix déclenche la saisie masquée de la clé |
| `/model ID`, `/provider NOM ID` | changer de modèle/provider (hors session persistante) |
| `/status`, `/providers`, `/help`, `/clear` | informations / effacer |
| `/code TÂCHE` | lancer l'agent de code sur le workspace (voir §6) |
| `Ctrl-C` | annuler la requête en cours ; sur invite vide : quitter |
| `Échap` | annuler sélecteur/saisie/approbation en cours |

Note d'amorçage : la TUI exige un `--model` au lancement. Sur une
machine sans clé, lancez avec l'ID d'exemple du §4, faites
`/login nvidia` dans l'interface, puis `/models` pour choisir un ID
découvert sur votre compte.

## 6. Première tâche de code (dans l'interface, ou en ligne de commande)

Dans l'interface ouverte sur le dépôt à corriger (§5), tapez :

```text
/code Corrige le test en échec
```

ou, en ligne de commande directe (terminal interactif requis) :

```powershell
& "$prefix\witflag.cmd" code "Corrige le test en échec" --provider nvidia --model nvidia/nemotron-3.5-bolt-e4b --workspace . --allow-read --allow-write
```

L'agent lit les fichiers, le **diff s'affiche à l'écran**, et chaque
modification attend votre réponse explicite avant d'écrire : tapez
`y` pour appliquer, `N` (défaut, Entrée seule, ou Échap) pour refuser.
Le test du dépôt démo de la recette LOT-03 est passé de
`0 pass / 1 fail` à `1 pass / 0 fail` par ce parcours
(diff au rapport LOT-03).

## 7. Tester sur un profil sans clé préexistante (sans toucher son coffre)

Le coffre Windows vit dans `%LocalAppData%\WitflagCLI\*.dpapi`. Pour
recetter une première installation **sans** la clé de son compte
habituel, deux méthodes :

- **Compte/session Windows séparé** (méthode recommandée) : le nouveau
  profil n'a aucun fichier `.dpapi`.
- **Redirection temporaire du dossier connu** (avancé) : le coffre suit
  `[Environment]::GetFolderPath('LocalApplicationData')`, donc
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders`
  valeur `Local AppData`. Testée en recette : pointer cette valeur vers
  un dossier de profil de test pendant le test, puis la **restaurer
  avant de fermer** (un `finally` PowerShell, ou la commande de
  restauration ci-dessous si la fenêtre est fermée brutalement).
  Vérifier avant/après que le `.dpapi` habituel est inchangé
  (`Get-FileHash`) et que `auth status` affiche `configured:false`
  dans le profil de test.

```powershell
# restauration d'urgence (valeur d'origine habituelle)
Set-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' -Name 'Local AppData' -Value "$env:USERPROFILE\AppData\Local" -Type ExpandString
```

## Dépannage express

| Symptôme | Cause probable | Action |
|---|---|---|
| `doctor` FAIL | Node.js < 22.18 ou absent du PATH | Installer Node LTS ≥ 22.18, rouvrir le terminal |
| `Set NVIDIA_API_KEY…` | Aucune clé (ni env, ni coffre) | §3 (env ou `auth login nvidia`) |
| `GitHub …` / quota | Hors périmètre NVIDIA | Voir `witflag --help` (`quota`, `github`, `mission`) |
| `code` / `tui` refuse de démarrer | Terminal non interactif (pipe) | Ouvrir un vrai terminal Windows |
| `tui` exige `--model` au lancement | Aucun modèle courant avant découverte (qui exige une clé) | Lancer avec l'ID d'exemple du §4, puis `/login nvidia` + `/models` dans l'interface |
| Clé du compte habituel détectée en test | Profil non isolé (coffre lu dans `%LocalAppData%\WitflagCLI`) | §7 : profil Windows séparé ou redirection temporaire restaurée |
