# LOT-12-SPEC — MCP Marketplace

## 1. Exigences (cahier des charges maître, Lot 12)
MCP Marketplace : recherche, installation, désinstallation, prérequis, provenance, permissions, versions, état.

## 2. Objectif utilisateur
Découvrir, installer et gérer des serveurs MCP depuis une place de marché communautaire.

## 3. Architecture
- `apps/cli/src/mcp-market.mjs` : marketplace MCP (ajouté dans PR #27)
- `apps/cli/src/mcp-hub.mjs` : hub avec installation/désinstallation
- `apps/cli/src/interface.mjs` : fonction `marketplace()` pour le TUI

## 4. Micro-tâches
| ID | Description | État | Résultat réel |
|---|---|---|---|
| MT-12-01 | Recherche dans le marketplace | FAIT | `marketplace()` dans interface.mjs |
| MT-12-02 | Installation de serveur MCP | FAIT | `mcp-hub.mjs` |
| MT-12-03 | Désinstallation | FAIT | `mcp-hub.mjs` |
| MT-12-04 | Provenance et permissions | PARTIAL | PR #27 (guided installs) |

## 5. Preuves
- PR #27, #28 (MCP Marketplace, V2) : mergés dans la consolidation
