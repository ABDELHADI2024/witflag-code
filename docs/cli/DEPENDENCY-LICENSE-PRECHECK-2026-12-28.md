# WITFLAG CLI — Dependency licence precheck

Date: 2026-12-28 01:06 UTC  
Repository: ABDELHADI2024/witflag-code  
Branch: main only  
Source HEAD inspected: eca0acde58fc307821017cff13fb3533f001cc7e  
Source lockfile blob: dd2aae7daa8475f331748c3684da1e41dfed04ca

## Scope and method

This is a reproducible metadata precheck from the committed root `package-lock.json`, not a legal opinion, complete SBOM, or release approval. The lockfile was parsed from the GitHub main branch. Entries below count installed lockfile package paths under `node_modules/`, excluding the 35 first-party `@witflag/*` workspace links. Nested copies count as separate install entries. This is a monorepo-wide inventory, not yet the CLI-only production dependency closure.

## Results

- External lockfile install entries inspected: **491**.
- Entries with a declared `license` field: **491 / 491**.
- Entries without a declared license field: **0 / 491**.
- First-party `@witflag/*` workspace entries excluded from this external count: **35**; their package manifests do not declare a license in the current lockfile.
- `apps/cli/package.json` declares no direct npm dependencies and is `private: true`, version `0.1.2`. This does not mean the CLI has no runtime dependencies: it imports first-party workspace modules, whose dependency closure must be traced separately.

### Declared license metadata counts

| Declared value | Install entries |
|---|---:|
| MIT | 406 |
| ISC | 43 |
| BSD-2-Clause | 7 |
| Apache-2.0 | 9 |
| BlueOak-1.0.0 | 9 |
| BSD-3-Clause | 11 |
| Python-2.0 | 1 |
| WTFPL OR ISC | 1 |
| WTFPL | 1 |
| 0BSD | 1 |
| (MIT OR CC0-1.0) | 1 |
| (WTFPL OR MIT) | 1 |
| **Total** | **491** |

## Findings requiring follow-up

1. The 35 first-party workspace package manifests currently have no license declaration in the lockfile. The root `LICENSE` states that the original WITFLAG source is proprietary and grants no general permission to use, reproduce, modify, distribute, sublicense, or commercially exploit it without prior written authorization. Confirm package-level policy and ensure published artefacts carry the intended terms.
2. The presence of a license string in package metadata is not proof that the corresponding licence text, notices, attribution, patent terms, or redistribution obligations have been satisfied.
3. The inventory includes the full monorepo lockfile, including Desktop and development dependencies. It must not be presented as the CLI runtime SBOM or used alone to clear CLI distribution.
4. A CLI-specific dependency closure, SPDX or CycloneDX SBOM, third-party notice bundle, licence-text verification, vulnerability audit, provenance attestation, and clean Windows/Linux installation acceptance remain **NOT TESTED**.
5. No package was published and no version, dependency, lockfile, or source manifest was changed.

## Release gate

**PRO-07 remains OPEN / NO GO.** Before any public CLI distribution, generate a CLI-only production SBOM from the resolved workspace dependency graph, verify all licence texts and notices, resolve proprietary first-party package terms, run vulnerability and signature/provenance checks, and perform clean-machine Windows/Linux installation tests. macOS remains deferred by project decision.

## Evidence links

- [Root package lock](https://github.com/ABDELHADI2024/witflag-code/blob/main/package-lock.json)
- [CLI package manifest](https://github.com/ABDELHADI2024/witflag-code/blob/main/apps/cli/package.json)
- [Root licence](https://github.com/ABDELHADI2024/witflag-code/blob/main/LICENSE)
- [Public npm package status](https://www.npmjs.com/package/%40witflag/cli)
- [npm provenance verification guidance](https://docs.npmjs.com/viewing-package-provenance/)
