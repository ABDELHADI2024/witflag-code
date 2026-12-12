// LOT 15 — i18n/l10n: ICU-style messages, plural, RTL, locale formats
export type Messages = Record<string, string | Record<string, string>>;

export function t(messages: Messages, locale: string, key: string, vars: Record<string, string | number> = {}, count?: number): string {
  const pack = messages[locale] ?? messages["en"] ?? {};
  let template: string;
  const raw = typeof pack === "string" ? undefined : (pack as Record<string, unknown>)[key];
  if (count !== undefined && raw && typeof raw === "object" && !Array.isArray(raw)) {
    const forms = raw as Record<string, string>;
    const cat = new Intl.PluralRules(locale).select(count);
    template = forms[cat] ?? forms.other ?? key;
  } else {
    let resolved: unknown = raw;
    if (resolved === undefined || typeof resolved !== "string") {
      const dot = key.split(".");
      let cur: unknown = pack;
      for (const k of dot) cur = (cur as Record<string, unknown>)?.[k];
      resolved = cur;
    }
    template = typeof resolved === "string" ? resolved : key;
  }
  return template.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
}

export function isRTL(locale: string): boolean {
  return ["ar", "he", "fa", "ur"].some((l) => locale.startsWith(l));
}

export function formatDate(ts: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(ts);
}
export function formatNumber(n: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(n);
}
export function formatCurrency(n: number, locale: string, currency: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(n);
}

export const supportedLocales = ["en", "fr", "es", "de", "ar", "he", "zh", "ja", "pt", "it"] as const;
