export type AppEvent =
  | { type: "view"; view: string }
  | { type: "file"; name: string }
  | { type: "notify"; level: "info" | "error" | "success"; message: string }
  | { type: "theme"; theme: "dark" | "light" };

export type EventHandler = (event: AppEvent) => void;

export class EventBus {
  private handlers = new Map<string, Set<EventHandler>>();
  on(type: string, handler: EventHandler): () => void {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type)!.add(handler);
    return () => this.handlers.get(type)?.delete(handler);
  }
  emit(event: AppEvent): void {
    const set = this.handlers.get(event.type);
    if (set) for (const h of set) { try { h(event); } catch { /* isolate */ } }
    const all = this.handlers.get("*");
    if (all) for (const h of all) { try { h(event); } catch { /* isolate */ } }
  }
}

export interface AppSettings {
  theme: "dark" | "light";
  fontSize: number;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  accessibility: { highContrast: boolean; reducedMotion: boolean; fontScale: number };
}

export const defaultSettings: AppSettings = {
  theme: "dark",
  fontSize: 14,
  tabSize: 2,
  wordWrap: false,
  minimap: true,
  accessibility: { highContrast: false, reducedMotion: false, fontScale: 1 },
};

const SETTINGS_KEY = "witflag-settings-v1";

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...defaultSettings };
    const parsed = JSON.parse(raw);
    return { ...defaultSettings, ...parsed, accessibility: { ...defaultSettings.accessibility, ...(parsed.accessibility || {}) } };
  } catch {
    return { ...defaultSettings };
  }
}

export function saveSettings(settings: AppSettings): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}

export interface Notification {
  id: string;
  level: "info" | "error" | "success";
  message: string;
  timestamp: number;
}

export class NotificationCenter {
  private items: Notification[] = [];
  private listeners = new Set<(items: Notification[]) => void>();
  push(level: Notification["level"], message: string): string {
    const id = crypto.randomUUID();
    this.items = [{ id, level, message, timestamp: Date.now() }, ...this.items].slice(0, 50);
    this.emit();
    return id;
  }
  dismiss(id: string): void {
    this.items = this.items.filter((n) => n.id !== id);
    this.emit();
  }
  list(): readonly Notification[] { return [...this.items]; }
  subscribe(listener: (items: Notification[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private emit(): void { const items = this.list(); for (const l of this.listeners) l(items); }
}

export interface Shortcut {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  action: string;
  description: string;
}

export const defaultShortcuts: readonly Shortcut[] = [
  { key: "p", ctrl: true, action: "quick-open", description: "Quick open file" },
  { key: "l", ctrl: true, action: "chat", description: "Open AI chat" },
  { key: "s", ctrl: true, action: "save", description: "Save file" },
  { key: "b", ctrl: true, action: "toggle-sidebar", description: "Toggle sidebar" },
  { key: "f", ctrl: true, action: "search", description: "Search" },
  { key: "Enter", ctrl: true, action: "send-chat", description: "Send chat message" },
  { key: "Escape", action: "close-panel", description: "Close panel / cancel" },
];

export function matchShortcut(shortcuts: readonly Shortcut[], e: KeyboardEvent): Shortcut | undefined {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return shortcuts.find(
    (s) => s.key.toLowerCase() === key.toLowerCase() &&
      !!s.ctrl === (e.ctrlKey || e.metaKey) &&
      !!s.shift === e.shiftKey &&
      !!s.alt === e.altKey
  );
}

export function applyAccessibility(settings: AppSettings, root: HTMLElement): void {
  root.dataset.theme = settings.theme;
  root.style.fontSize = `${14 * settings.accessibility.fontScale}px`;
  root.classList.toggle("high-contrast", settings.accessibility.highContrast);
  root.classList.toggle("reduced-motion", settings.accessibility.reducedMotion);
}