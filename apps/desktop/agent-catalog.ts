// Bundled to agent-catalog.cjs by the desktop build (esbuild) so the main
// process validates agents against the COMMON engine catalog (packages/agents).
// The Desktop never defines its own roles, specialties or built-in agents.
export { profiles } from "../../packages/agents/src/index.ts";
export { SPECIALIZED_AGENTS } from "../../packages/agents/src/catalog.ts";