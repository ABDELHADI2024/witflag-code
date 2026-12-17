# WITFLAG CODE — MASTER BLUEPRINT V1.1

Date : 17 décembre 2026. Cahier des charges évolutif. Les exigences ci-dessous sont des cibles, non des preuves d'implémentation. Ne pas déclarer PASS sans test réel.

## Vision
Agent de coding autonome, multi-provider, simple à utiliser, concurrent d'OpenCode, Kilo Code, Claude Code, Cursor et Codex. Un moteur commun CLI/TUI et Desktop. Préserver les fonctions existantes. Auditer aussi Cline, Roo Code, Aider, Gemini CLI et Copilot avant de déclarer une parité. Distinguer existant, partiel, absent et non testé.

## Catalogue des 42 lots
| Lot | Exigences |
|---|---|
|01|Accueil : nouveau projet, ouvrir, importer GitHub, sessions, provider, modèle, marketplaces, settings, aide|
|02|CLI/TUI : commandes, arguments, help, mode interactif/non interactif/headless, JSON, CI, stdin/stdout/stderr, codes de sortie, signaux, autocomplétion, navigation, historique, diff, raccourcis, souris|
|03|Desktop : explorateur, conversation, tâches, agents, MCP, terminal, navigateur, settings|
|04|Providers universels : API key/OAuth, coffre, découverte automatique, test live, URL custom, local, comptes multiples, quotas, retry, diagnostics, déconnexion. OpenAI, Anthropic, Gemini, NVIDIA, OpenRouter, DeepSeek, Mistral, Groq, Together, AWS, Azure, Cloudflare, Hugging Face, Ollama, LM Studio, Cerebras, xAI|
|05|Sélection modèle : recherche, capacités, prix, contexte, vitesse, fallback autorisé, modèle par agent|
|06|Modes Chat, Plan lecture seule, Build, Review, Debug, Auto selon permissions|
|07|Task Agent : plan Basic/Medium/Thinking, édition, confirmation, suivi réel|
|08|Agents spécialisés : Task, Architect, Coding, Frontend, Backend, Database, Testing, Browser, Debug, Security, Review, Git, DevOps, Deployment, Research, Documentation, UI/UX, Performance, Migration, Supervisor (catalogue proposé)|
|09|Agents personnalisés : créer, éditer, dupliquer, importer/exporter, désactiver, supprimer, instructions, outils, modèle, budget|
|10|Orchestration parallèle : dépendances, isolation, worktrees, verrous, concurrence, conflits, communication, résultats|
|11|MCP multi-serveurs : STDIO, Streamable HTTP, SSE legacy, tools/resources/prompts, OAuth/API key, reconnexion, logs, permissions, configuration globale/projet|
|12|MCP Marketplace : recherche, installation, désinstallation, prérequis, provenance, permissions, versions, état ; GitHub, Supabase, Vercel, Playwright, Context7, Memory, Filesystem, Docker et autres selon disponibilité vérifiée|
|13|Fichiers/code : lecture, recherche texte/sémantique, indexation, AST, LSP, symboles, références, diagnostics, création, édition multi-fichiers, patch, diff, refactoring, exclusions, encodage|
|14|Terminal : PowerShell, CMD, Bash, Zsh, streaming, processus longs, timeout, exit codes, environnement protégé|
|15|Navigateur Chromium : headed/headless, profils isolés, navigation, clic, saisie, screenshots, accessibilité, console, réseau, responsive, onglets|
|16|Git : clone, branches, worktrees, commit, push, PR, CI/logs, conflits, tags, releases, protection|
|17|Sessions persistantes et reprise|
|18|Mémoire globale/projet/session/tâche/agent, contrôle utilisateur, local/distant|
|19|Contexte, tokens, compression, streaming|
|20|Checkpoints, annulation, restauration|
|21|Coûts input/output/cache/outils, budget par mission/agent/session, alertes|
|22|Modèles gratuits/économiques, quotas, partenariats 3–6 mois ou plus sans promesse non vérifiée|
|23|Permissions Read Only, Ask, Workspace, Auto, Custom ; sandbox et actions sensibles|
|24|Coffre natif, secrets jamais affichés dans logs|
|25|Protection contre instructions non fiables des fichiers/web/MCP|
|26|Autocorrection, diagnostic, retries bornés|
|27|Reprise après interruption, vérification état réel|
|28|Commandes : /help /connect /disconnect /providers /models /model /agents /agent create /agent edit /tasks /tasks edit /tasks confirm /tasks pause /tasks resume /tasks retry /mcp /marketplace /sessions /resume /compact /memory /checkpoint /restore /diff /undo /cost /budget /permissions /doctor /settings /export /update /exit ; harmoniser avec existant|
|29|Agent Marketplace communautaire, provenance et permissions|
|30|Extensions, skills, hooks, AGENTS.md, règles projet, versions|
|31|NPM, installation, mises à jour, distribution multiplateforme|
|32|Onboarding simple : langue, provider, modèle, projet, MCP, mission, confirmation, résultat|
|33|Performance, accessibilité, langues FR/EN/AR proposées, résilience, confidentialité, maintenance|
|34|Tests unitaires/intégration/E2E/live/installation vierge/sécurité/performance/concurrence/régression|
|35|Audit comparatif des concurrents et matrice de parité vérifiée|
|36|Site, documentation, exemples, communauté, feedback|
|37|Partenariats providers, consentement explicite pour toute utilisation des données d'entraînement|
|38|Modèle économique à décider : gratuit/pro/entreprise/hébergement optionnel|
|39|Défilement intelligent CLI/TUI et Desktop|
|40|Copie universelle CLI/TUI et Desktop|
|41|Ergonomie avancée commune|
|42|Ergonomie spécifique Desktop|

## NPM et systèmes
Package cible @witflag/cli ; npm install -g @witflag/cli ; npx ; commande witflag. Publication automatisée, versions stable/beta/nightly, rollback, dépendances, provenance/signature, licence/README/métadonnées, credentials protégés, désinstallation propre. Vérifier publication réelle avant annonce.
Windows x64/ARM64 (PowerShell, Windows Terminal, CMD selon capacités, WSL), Linux x64/ARM64 (Bash/Zsh), macOS Intel/Apple Silicon. Coffres Credential Manager, Secret Service, Keychain. Desktop EXE/MSI, AppImage/DEB/RPM, DMG/PKG : formats cibles à valider. Tests sur chaque OS et architecture supportée ; ne pas confondre cible et support démontré.

## Design CLI/TUI validé
Lancer witflag dans PowerShell ou terminal Linux/macOS ; interface textuelle plein écran, sans navigateur obligatoire. Clavier et souris, fallback clavier, adaptation à la largeur. Palette proposée : fond #101318, panneaux #171D26, accent #2DD4BF, succès #4ADE80, traitement #FBBF24, erreur #F87171, texte #E2E8F0, secondaire #94A3B8, bordure #334155. Thèmes clair/sombre/personnalisables.
Les wireframes suivants sont des contrats de disposition, pas des captures du produit.

```text
01 ACCUEIL
+---------------- WITFLAG CODE ----------------+
|          Autonomous AI Coding Agent          |
| What do you want to build?                   |
| Build | Provider / Model                     |
| Connect Provider | Select Model              |
| Task Agent | Sub-agents | MCP Marketplace    |
| Settings | Sessions | Help                   |
| Ctrl+P Commands | Ctrl+M Models              |
+----------------------------------------------+

02 CODING
+ WITFLAG CODE ---------------- main/project --+
| YOU: mission                     ^ | TASKS    |
| AGENT: réponse en streaming      # | 2/5      |
| READ / EDIT / RUN / TEST          # | AGENTS   |
|                                 | | MCP      |
| [Copy response]                 v |          |
| [Top] [Bottom] [Copy last response]          |
| Ask Witflag...                               |
| Build / Medium | Model | Tokens | Esc Stop   |
+----------------------------------------------+

03 TASK AGENT
| Basic | Medium | Thinking |
| 01 Analyze project         |
| 02 Create database         |
| 03 Backend                 |
| 04 Frontend                |
| 05 Tests                   |
| [Add] [Delete] [Reorder]    |
| [Edit] [Confirm] [Cancel]   |

04 CONNECT PROVIDER
| Search...                  |
| > NVIDIA     Connected     |
| OpenAI / Anthropic / Gemini|
| OpenRouter / Local / Custom|
| Enter Select | Esc Back    |

05 SELECT MODEL
| Search...                  |
| Provider / Model           |
| Capabilities / Context     |
| Cost / Availability        |

06 MCP MARKETPLACE
| Search | All | Installed   |
| GitHub          Connected  |
| Supabase        Connected  |
| Vercel          [Install]  |
| Playwright      [Install]  |

07 AGENT MANAGER
| Core agents | Custom agents|
| Task Agent      Active     |
| Coding          Running    |
| Testing         Ready      |
| [Create] [Edit] [Configure]|

08 SETTINGS
| Categories | Values       |
| General    | Language     |
| Appearance | Theme        |
| Task Agent | Detail level |
| [Save] [Reset] [Back]      |

09 COMMAND PALETTE
| Search command...         |
| New session               |
| Switch model              |
| Tasks / Agents / MCP      |
| Settings / Doctor         |

10 PERMISSIONS
| Agent requests: command   |
| Scope and risk explanation |
| Allow once                |
| Always allow this project |
| Deny                      |

11 IDENTITY: palette above; readable contrast, semantic status.
12 NAVIGATION: responsive layout, keyboard/mouse, collapsible sidebar.
```

## Task Agent
Basic : titres courts. Medium : explication moyenne de chaque tâche. Thinking : micro-tâches, dépendances, outils, fichiers, risques, résultats attendus, critères de validation (pas de raisonnement privé).
Actions : ajouter, supprimer, réordonner, priorité, dépendances, éditer, régénérer, sauvegarder, confirmer, annuler, démarrer. Confirmation explicite du plan avant exécution quand requise.
Suivi temps réel : ID, titre, description, agent, priorité, dépendances, état, dates, historique, résultats, erreurs, fichiers, critères. Pending/Ready/Running/Paused/Blocked/Retrying/Testing/Passed/Failed/Cancelled/Skipped/Not tested. Progression calculée sur événements réels, pause/reprise/annulation/retry, modification contrôlée du plan, sauvegarde et rapport final.

## Settings (communs)
General (langue, démarrage), Appearance (thème, police, sidebar), Providers (comptes/API/OAuth), Models (défaut/fallback), Coding Agent (instructions/autonomie), Task Agent (niveau/confirmation/live), Sub-agents (concurrence/modèles), MCP Servers (démarrage/permissions), Terminal (shell/timeout/env), Browser (Chromium/profils), Workspace (indexation/exclusions), Git (branches/commits), Security (permissions/vault), Memory (rétention), Budget & Usage (tokens/coûts), Keyboard (raccourcis), Network (proxy/retry), Updates (canal), Privacy (télémétrie), Diagnostics (logs). Configuration globale/projet, validation, sauvegarde, reset, erreurs explicites.

## LOT 39 — Défilement obligatoire
- SCR-001 barre verticale visible ; SCR-002 molette ; SCR-003 cliquer-maintenir-glisser réellement le curseur ; SCR-004 flèches haut/bas ; SCR-005 Page Up/Down ; SCR-006 Top ; SCR-007 Bottom.
- SCR-008 suivi automatique des nouvelles réponses ; SCR-009 suspendre ce suivi lorsque l'utilisateur remonte ; SCR-010 revenir aux nouvelles réponses ; SCR-011 scroll horizontal du code.
- SCR-012 scroll indépendant tâches ; SCR-013 logs indépendants ; SCR-014 conserver position ; SCR-015 lire l'historique pendant exécution.
- Cliquer sur la piste de la barre déplace la position. Curseur proportionnel au contenu et à la fenêtre. Glissement continu et précis, pas une barre décorative ni un sélecteur de réponses. Recalcul au redimensionnement. Support souris terminal compatible et fallback clavier. Desktop : scrollbar native ou équivalente accessible.

## LOT 40 — Copie obligatoire
- CPY-001 bouton Copy response SOUS chaque réponse, copie intégrale de cette réponse uniquement, même hors écran ; CPY-002 bloc code ; CPY-003 commande ; CPY-004 erreur ; CPY-005 logs ; CPY-006 rapport final ; CPY-007 tâches ; CPY-008 conversation entière (action distincte) ; CPY-009 sélection ; CPY-010 Markdown ; CPY-011 texte brut ; CPY-012 diff.
- CPY-013 Copied ✓ uniquement après succès ; CPY-014 raccourci configurable sans conflit Ctrl+C interruption ; CPY-015 Windows ; CPY-016 Linux X11/Wayland ; CPY-017 macOS ; CPY-018 fallback export/texte si clipboard indisponible.
- Copy last response copie réellement la dernière réponse de l'agent, jamais toute la conversation ni seulement la partie visible. Préserver lignes, Unicode, code, indentation. Ne pas inclure contrôles UI, séquences ANSI ou secrets masqués. Pendant streaming, copier le contenu disponible et indiquer son caractère incomplet. Erreur explicite si échec.

## LOT 41 — Ergonomie commune
Masquer sidebar, agrandir réponse, recherche conversation, réduire/développer logs, word wrap, souris, export réponse, bookmark, panneau terminal. Aucun bouton décoratif.

## LOT 42 — Desktop
```text
+ WITFLAG CODE | File Edit View Help -----------+
| Icons | Conversation              | Tasks    |
| Files | YOU / AGENT               | Progress |
| Chat  | Response                ^ | Agents   |
| Tasks | Code [Copy code]        # | MCP      |
| Agents| [Copy response]         v |          |
| MCP   | Ask Witflag...                       |
| Git   | Build / Thinking / Model             |
| Config+ TERMINAL | PROBLEMS | OUTPUT | LOGS -+
|       | PowerShell / Bash                    |
+-------+ main | Provider | Tokens | Status ---+
```
D42-01 explorateur fichiers ; 02 multi-onglets/sessions ; 03 panneaux redimensionnables à la souris ; 04 panneaux rétractables ; 05 éditeur code ; 06 diff avant/après ; 07 navigateur intégré ; 08 terminaux multiples ; 09 notifications ; 10 glisser-déposer fichiers/images ; 11 plein écran ; 12 synchronisation CLI/Desktop du même environnement (sessions, tâches, configuration, sans fuite de secrets).
Toutes les exigences des lots 39–41 s'appliquent aussi au Desktop. Un moteur Witflag Core partagé, interfaces séparées ; framework Desktop à déterminer. Pas de duplication du moteur ni divergence de permissions.

## Recette obligatoire
| Test | Attendu |
|---|---|
| Glisser le curseur vertical | Défilement continu réel |
| Cliquer piste / flèches / molette / clavier | Position correcte |
| Lire ancien message pendant streaming | Position stable |
| Revenir en bas | Reprise du suivi live |
| Copy sous ancienne réponse longue | Texte intégral exact de cette seule réponse |
| Copy last response après lecture historique | Dernière réponse uniquement |
| Copy code | Code exact sans décoration |
| Coller dans application externe | Identité du texte, Unicode et indentation |
| Clipboard indisponible | Erreur et fallback, pas de faux Copied |
| Redimensionner terminal/fenêtre | Layout et scroll adaptés |
| Modifier et confirmer plan | Plan sauvegardé puis exécution conforme |
| Agents parallèles | Isolation, dépendances et résultats réels |
| Installer sur OS vierge | Installation, lancement, update, désinstallation |
| CLI/Desktop même projet | État cohérent, permissions identiques |
Chaque écran, bouton, commande et interaction doit recevoir un ID, préconditions, action, résultat, états vide/chargement/erreur, tests positifs/négatifs et preuves. Aucun menu vide, bouton inerte, simulation présentée comme opérationnelle, faux PASS. Les tests non exécutés restent NOT TESTED.

## Roadmap
Fondations → providers → moteur coding → MCP → Task Agent → agents autonomes → mémoire/reprise → Desktop/extensions → validation multiplateforme → publication. Avant clôture : audit réel du dépôt et concurrents, matrice de traçabilité, contrats techniques fichier par fichier, tests et preuves. Les propositions de framework, raccourcis, catalogue agents et modèle économique restent à arbitrer. Ce document ne modifie pas le code applicatif.

## Protocole permanent de développement, publication et nettoyage local (17 décembre 2026)
Directive permanente ajoutée à la demande du mainteneur. Elle prime sur toute pratique antérieure contradictoire.

### GITHUB FIRST
GitHub est la source officielle et permanente du projet. Le PC local sert uniquement d'environnement temporaire de développement, de compilation et de test. Aucun développement ne doit rester exclusivement sur le disque local.

### Espace de travail temporaire
Chaque mission utilise un dossier temporaire unique, exclusivement réservé à cette mission, dont le chemin absolu est identifié dans le rapport. Le dépôt officiel y est cloné, l'origine Git vérifiée, les dépendances installées, les développements et tests réalisés. Ne jamais modifier ni supprimer les autres projets ou dossiers personnels présents sur le PC.

### Publication après chaque lot
Après chaque lot ou ensemble cohérent de micro-tâches : vérifier les fichiers modifiés ; vérifier l'absence de secrets ; exécuter les tests ; créer les commits ; pousser vers la branche distante ; vérifier le SHA distant ; créer ou actualiser la Pull Request ; vérifier les résultats GitHub Actions ; publier rapports et preuves ; actualiser le tracker des 42 lots. Ne pas attendre la fin des 42 lots. Respecter les protections de `main` et les autorisations de merge existantes. Préserver les PRs et branches d'autres agents ; ne pas merger sans décision du mainteneur.

### Nettoyage local automatique
À la fin de chaque mission, supprimer la copie locale temporaire uniquement après vérification de toutes les conditions : push réussi ; commits présents sur GitHub ; SHA local et distant identiques ; aucun fichier modifié non sauvegardé ; aucun fichier important non suivi ; rapports publiés ; aucun processus actif utilisant le dossier ; aucun autre agent utilisant ce dossier ; dossier exclusivement attribué à la mission ; aucun lien symbolique/jonction vers un autre dossier. Quitter le dossier avant suppression. Supprimer uniquement le clone temporaire de la mission, son `node_modules`, ses fichiers de compilation temporaires, ses caches propres et ses fichiers de test temporaires devenus inutiles. Ne jamais supprimer : fichiers personnels, autres projets, configurations globales, installations NPM globales, credentials GitHub, clés API, configurations MCP, fichiers locaux préexistants, branches distantes, données nécessaires à la reprise. Si une seule condition n'est pas satisfaite, ne pas supprimer et documenter le blocage.

### Rapport obligatoire de nettoyage
Branche GitHub ; SHA local ; SHA distant ; URL de la Pull Request ; résultat CI ; chemin du dossier temporaire ; taille avant suppression ; espace disque libéré ; confirmation de suppression vérifiée ; confirmation qu'aucun travail n'a été perdu. Statuts autorisés : `PUSH : PASS/FAIL`, `REMOTE VERIFICATION : PASS/FAIL`, `LOCAL CLEANUP : PASS/BLOCKED/NOT REQUIRED`. Ne jamais déclarer une suppression réussie sans vérifier que le dossier n'existe plus.
