// LOT 9 — Plugin SDK: typed plugin interface, sandbox permissions, registry, signing hash
import {createHash} from "node:crypto";

export interface PluginManifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly permissions: readonly string[];
  readonly entry: string;
}

export interface Plugin {
  readonly manifest: PluginManifest;
  activate(ctx: PluginContext): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}

export interface PluginContext {
  readonly logger: { info(msg: string): void; error(msg: string): void };
  readonly permissions: readonly string[];
}

const VALID_PERMISSIONS = ["fs.read", "fs.write", "net", "exec", "ui", "storage"] as const;

export function validateManifest(m: unknown): string[] {
  const errors: string[] = [];
  if (!m || typeof m !== "object") return ["Manifest must be an object"];
  const mm = m as Record<string, unknown>;
  if (typeof mm.id !== "string" || !/^[a-z][a-z0-9-]{1,63}$/.test(mm.id)) errors.push("Invalid plugin id");
  if (typeof mm.name !== "string" || !mm.name.trim()) errors.push("Missing name");
  if (typeof mm.version !== "string" || !/^\d+\.\d+\.\d+$/.test(mm.version)) errors.push("Invalid semver version");
  if (!Array.isArray(mm.permissions)) errors.push("permissions must be an array");
  else for (const p of mm.permissions) if (!(VALID_PERMISSIONS as readonly string[]).includes(p)) errors.push(`Unknown permission: ${p}`);
  if (typeof mm.entry !== "string" || !mm.entry) errors.push("Missing entry");
  return errors;
}

export function signManifest(m: PluginManifest): string {
  return createHash("sha256").update(JSON.stringify(m)).digest("hex");
}

export class PluginRegistry {
  private plugins = new Map<string, { plugin: Plugin; signature: string; active: boolean }>();
  register(plugin: Plugin): string {
    const errors = validateManifest(plugin.manifest);
    if (errors.length) throw Error(`Invalid manifest: ${errors.join("; ")}`);
    const sig = signManifest(plugin.manifest);
    this.plugins.set(plugin.manifest.id, { plugin, signature: sig, active: false });
    return sig;
  }
  async activate(id: string, ctx: PluginContext): Promise<void> {
    const entry = this.plugins.get(id);
    if (!entry) throw Error("Unknown plugin");
    for (const p of entry.plugin.manifest.permissions) if (!ctx.permissions.includes(p)) throw Error(`Permission denied: ${p}`);
    await entry.plugin.activate(ctx);
    entry.active = true;
  }
  async deactivate(id: string): Promise<void> {
    const entry = this.plugins.get(id);
    if (entry?.active) { await entry.plugin.deactivate?.(); entry.active = false; }
  }
  isActive(id: string): boolean { return this.plugins.get(id)?.active ?? false; }
  signatureOf(id: string): string | undefined { return this.plugins.get(id)?.signature; }
  list(): readonly PluginManifest[] { return [...this.plugins.values()].map((p) => p.plugin.manifest); }
}
