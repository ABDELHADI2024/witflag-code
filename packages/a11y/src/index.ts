// LOT 14 — Accessibility: WCAG 2.1 checks
export interface A11yViolation { readonly rule: string; readonly severity: "error" | "warning"; readonly message: string; readonly element?: string }
export interface A11yResult { readonly violations: readonly A11yViolation[]; readonly score: number }

export function checkContrast(fg: string, bg: string): number {
  const lum = (c: string) => {
    const m = c.replace("#", "");
    const r = parseInt(m.slice(0, 2), 16) / 255, g = parseInt(m.slice(2, 4), 16) / 255, b = parseInt(m.slice(4, 6), 16) / 255;
    const f = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const l1 = lum(fg), l2 = lum(bg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export function checkImageAlts(images: readonly { src: string; alt?: string }[]): A11yViolation[] {
  return images.filter((i) => !i.alt || !i.alt.trim()).map((i) => ({ rule: "img-alt", severity: "error", message: `Image missing alt: ${i.src}`, element: i.src }));
}

export function checkHeadingOrder(headings: readonly number[]): A11yViolation[] {
  const v: A11yViolation[] = [];
  let prev = 0;
  for (const h of headings) {
    if (prev && h > prev + 1) v.push({ rule: "heading-order", severity: "warning", message: `Heading level skips from h${prev} to h${h}` });
    prev = h;
  }
  return v;
}

export function checkFocusable(el: { tag: string; tabindex?: number; disabled?: boolean }): A11yViolation[] {
  const interactive = ["a", "button", "input", "select", "textarea"];
  if (el.disabled) return [];
  if (interactive.includes(el.tag.toLowerCase())) return [];
  if (el.tabindex !== undefined && el.tabindex >= 0) return [{ rule: "focusable", severity: "warning", message: `Non-interactive element ${el.tag} is focusable` }];
  return [];
}

export function evaluateA11y(opts: { contrastFg: string; contrastBg: string; images: readonly { src: string; alt?: string }[]; headings: readonly number[] }): A11yResult {
  const violations: A11yViolation[] = [];
  const ratio = checkContrast(opts.contrastFg, opts.contrastBg);
  if (ratio < 4.5) violations.push({ rule: "contrast", severity: "error", message: `Contrast ratio ${ratio.toFixed(2)} < 4.5` });
  violations.push(...checkImageAlts(opts.images), ...checkHeadingOrder(opts.headings));
  const score = Math.max(0, 100 - violations.filter((v) => v.severity === "error").length * 20 - violations.filter((v) => v.severity === "warning").length * 5);
  return { violations, score };
}
