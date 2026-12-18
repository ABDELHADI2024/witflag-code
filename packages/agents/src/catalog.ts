import type {Role} from "./index.ts";

export interface SpecializedAgent {
  readonly id: string;
  readonly role: Role;
  readonly specialty: string;
  readonly description: string;
  readonly tools: readonly string[];
}

/** Canonical catalog shared by the CLI and the Desktop. Never duplicate this list. */
export const SPECIALIZED_AGENTS: readonly SpecializedAgent[] = Object.freeze([
  {id:"task-agent",role:"planner",specialty:"task",description:"Decomposes goals into ordered task plans and tracks execution.",tools:["read","find_context","refresh_context"]},
  {id:"architect-agent",role:"architect",specialty:"system",description:"Designs system architecture, data models, and API contracts.",tools:["read","find_context","inspect_symbols"]},
  {id:"coding-agent",role:"executor",specialty:"backend",description:"Writes, edits, and refactors code across the workspace.",tools:["read","edit","create","terminal"]},
  {id:"frontend-agent",role:"executor",specialty:"frontend",description:"Builds user interfaces and frontend components.",tools:["read","edit","create"]},
  {id:"backend-agent",role:"executor",specialty:"backend",description:"Implements server-side logic, databases, and integrations.",tools:["read","edit","create","terminal"]},
  {id:"database-agent",role:"executor",specialty:"database",description:"Designs schemas, migrations, and data access layers.",tools:["read","edit","create"]},
  {id:"testing-agent",role:"tester",specialty:"unit",description:"Writes and executes test suites and validates their results.",tools:["read","terminal","find_context"]},
  {id:"browser-agent",role:"browser",specialty:"navigation",description:"Navigates the web, captures evidence, and extracts data.",tools:["read","inspect_page","find_context"]},
  {id:"debug-agent",role:"debugger",specialty:"error",description:"Diagnoses failures, traces root causes, and applies fixes.",tools:["read","edit","terminal","find_context"]},
  {id:"security-agent",role:"reviewer",specialty:"security",description:"Audits permissions, secrets, and dependency risks.",tools:["read","find_context"]},
  {id:"review-agent",role:"reviewer",specialty:"code",description:"Reviews code changes for quality, correctness, and style.",tools:["read","find_context"]},
  {id:"git-agent",role:"executor",specialty:"devops",description:"Manages branches, commits, and repository operations.",tools:["read","terminal"]},
  {id:"devops-agent",role:"executor",specialty:"devops",description:"Handles CI/CD, deployment, and infrastructure.",tools:["read","terminal"]},
  {id:"deployment-agent",role:"executor",specialty:"devops",description:"Orchestrates releases and production rollouts.",tools:["read","terminal"]},
  {id:"research-agent",role:"browser",specialty:"research",description:"Gathers information from the web and documents findings.",tools:["read","inspect_page","find_context"]},
  {id:"documentation-agent",role:"documentation",specialty:"technical",description:"Writes and maintains project documentation.",tools:["read","create"]},
  {id:"uiux-agent",role:"executor",specialty:"uiux",description:"Improves user experience and interface design.",tools:["read","edit","create"]},
  {id:"performance-agent",role:"tester",specialty:"performance",description:"Profiles and optimizes application performance.",tools:["read","terminal","find_context"]},
  {id:"migration-agent",role:"executor",specialty:"devops",description:"Handles data and code migrations between systems.",tools:["read","edit","create","terminal"]},
  {id:"supervisor-agent",role:"reviewer",specialty:"compliance",description:"Validates results, detects conflicts, and produces final reports.",tools:["read","find_context","refresh_context"]},
] as const);
