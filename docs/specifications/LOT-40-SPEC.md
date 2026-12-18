# LOT-40-SPEC — Copie universelle (CLI/TUI + Desktop)

## 1. Exigences (cahier des charges maître, Lot 40)
Bouton Copy response sous chaque réponse de l'agent. Copie réellement l'intégralité de cette réponse, y compris parties hors écran. Jamais toute la conversation à la place de la réponse sélectionnée.
- Copy last response, Copy code, Copy command, Copy error, Copy logs, Copy tasks, Copy report, Copy diff, Copy selection, Copy conversation.
- Copy last response cible toujours la dernière réponse réelle, indépendamment du scroll.
- Préserver texte, lignes, Unicode, indentation.
- Afficher Copied uniquement après succès réel.
- Support presse-papiers Windows, Linux, macOS.
- S'applique à CLI/TUI et Desktop.

## 2. Objectif utilisateur
Permettre à l'utilisateur de copier exactement une réponse d'agent (ou un bloc de code) pour la coller dans une application externe.

## 3. Architecture
- `apps/cli/src/clipboard.mjs` : `copyToClipboard`, `clipboardCommand`, `extractCodeBlocks`, `assistantResponses`, `copyLastResponse`, `copyResponseAt`, `copyLastCodeBlock`.
- `apps/cli/src/interface.mjs` : `[Copy response]` sous chaque réponse, `/copy`, Ctrl+Y, `doCopy`.
- `apps/desktop/src/main.tsx` : boutons Copy response / Copy code (navigator.clipboard + fallback textarea).

## 4. Écrans concernés
- TUI : chaque réponse d'assistant (bouton [Copy response]).
- Desktop : panneau de conversation (boutons Copy response / Copy code).

## 5. Contrats techniques

### copyToClipboard(text, opts)
Écrit `text` verbatim (pas de trim, pas de décoration) dans le presse-papiers OS via clip.exe (Win32), pbcopy (macOS), wl-copy/xclip (Linux). Lance `spawnSync`. Résout seulement si exit 0. Sinon throw Error (pas de faux succès).

### extractCodeBlocks(text)
Extrait les blocs ```lang … ``` verbatim.

### assistantResponses(messages)
Retourne les textes des réponses d'assistant dans l'ordre.

## 6. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-40-01 | Presse-papiers OS réel (clip.exe/pbcopy/wl-copy/xclip) | FAIT | clipboardCommand |
| MT-40-02 | Copie verbatim sans trim/décoration | FAIT | copyToClipboard |
| MT-40-03 | Échec → erreur explicite, pas de faux Copied | FAIT | copyToClipboard throws |
| MT-40-04 | [Copy response] sous chaque réponse | FAIT | interface.mjs messageLines |
| MT-40-05 | /copy [last|code|N|conversation] | FAIT | interface.mjs |
| MT-40-06 | Ctrl+Y = dernière réponse indépendamment du scroll | FAIT | interface.mjs |
| MT-40-07 | Desktop Copy response / code | FAIT | desktop main.tsx |

## 7. Critères d'acceptation
- Coller dans application externe → identité du texte, Unicode, indentation.
- Copy last response → dernière réponse réelle, pas tout l'historique.
- Copied ✓ uniquement après succès réel.
- Clipboard indisponible → erreur et fallback, pas de faux Copied.
- Support Windows (smoke réel vérifié), Linux/macOS (unitaire).

## 8. Preuves
- PR #29 : https://github.com/ABDELHADI2024/witflag-code/pull/29
- Tests : clipboard-scroll.test.mjs — verts.
- Smoke réel Windows : `clip.exe` → `Get-Clipboard` OK.
