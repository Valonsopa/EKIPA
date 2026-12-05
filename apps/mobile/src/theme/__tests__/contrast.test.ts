import { BACKDROP_PALETTE, BACKDROP_STATIC, backdropAlpha, color, gradient, textColor } from "../tokens";

/**
 * Contrast (WCAG 2.x) for the dark glass scheme. Translucent colours are blended over what they really sit on:
 * the base `bg` under the brightest sport-colour wash the live backdrop can show. Text must reach 4.5, UI
 * boundaries and graphics 3.0.
 */

type Rgba = { r: number; g: number; b: number; a: number };

function parse(value: string): Rgba {
  const hex = /^#([0-9A-Fa-f]{6})$/.exec(value);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(value);
  if (rgba) return { r: +rgba[1], g: +rgba[2], b: +rgba[3], a: rgba[4] === undefined ? 1 : +rgba[4] };
  throw new Error(`Cannot read colour ${value}`);
}

/** The opaque colour `top` shows as when laid over the opaque colour `under`. */
function over(top: string, under: string): Rgba {
  const t = parse(top);
  const u = parse(under);
  return {
    r: Math.round(t.r * t.a + u.r * (1 - t.a)),
    g: Math.round(t.g * t.a + u.g * (1 - t.a)),
    b: Math.round(t.b * t.a + u.b * (1 - t.a)),
    a: 1,
  };
}

function css(c: Rgba): string {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(c: Rgba): number {
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

export function contrastRatio(fg: string, bg: string, under: string = color.bg): number {
  const back = over(bg, under);
  const front = over(fg, css(back));
  const [hi, lo] = [luminance(front), luminance(back)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const UI = 3.0;
const s = color.status;

/** The base under the sport wash at a given strength, for each sport colour. */
function washes(alpha: number): ReadonlyArray<readonly [string, string]> {
  const b = parse(color.bg);
  return [...BACKDROP_PALETTE, BACKDROP_STATIC].map((tint) => {
    const t = parse(tint);
    return [
      tint,
      css({ r: Math.round(t.r * alpha + b.r * (1 - alpha)), g: Math.round(t.g * alpha + b.g * (1 - alpha)), b: Math.round(t.b * alpha + b.b * (1 - alpha)), a: 1 }),
    ] as const;
  });
}

/** [name, background, what is under it]: every surface text can sit on. Headings sit on the strongest wash, cards on the softer one. */
const SURFACES: ReadonlyArray<readonly [string, string, string]> = [
  ["surface (inputs, dialogs)", color.surface, color.bg],
  ["base", "rgba(0,0,0,0)", color.bg],
  ...washes(backdropAlpha.card).flatMap(([tint, under]) => [
    [`glass on wash ${tint}`, color.glass, under] as const,
    [`sunken on wash ${tint}`, color.sunken, under] as const,
    [`bare wash ${tint}`, "rgba(0,0,0,0)", under] as const,
  ]),
];

describe("token contrast (WCAG 2.x, dark glass)", () => {
  const names = (Object.keys(textColor) as Array<keyof typeof textColor>).filter(
    (name) => name !== "textInverse" && name !== "onBrand",
  );
  const MATRIX = names.flatMap((name) => SURFACES.map(([surface, bg, under]) => [name, surface, textColor[name], bg, under] as const));

  it.each(MATRIX)("text colour %s is readable on %s", (_name, _surface, fg, bg, under) => {
    expect(contrastRatio(fg, bg, under)).toBeGreaterThanOrEqual(TEXT);
  });

  /** [description, foreground, background, threshold, under] */
  const PAIRS: ReadonlyArray<readonly [string, string, string, number, string]> = [
    ["white on the brand gradient, start", color.onBrand, gradient.brand[0], TEXT, color.bg],
    ["white on the brand gradient, end", color.onBrand, gradient.brand[1], TEXT, color.bg],
    ["white on the pressed gradient, start", color.onBrand, gradient.brandPressed[0], TEXT, color.bg],
    ["white on the pressed gradient, end", color.onBrand, gradient.brandPressed[1], TEXT, color.bg],
    ["dark on the green gradient, start", color.textInverse, gradient.green[0], TEXT, color.bg],
    ["dark on the green gradient, end", color.textInverse, gradient.green[1], TEXT, color.bg],
    ["dark on the pressed green, start", color.textInverse, gradient.greenPressed[0], TEXT, color.bg],
    ["dark on the pressed green, end", color.textInverse, gradient.greenPressed[1], TEXT, color.bg],
    ["white on live", s.live.on, s.live.fill, TEXT, color.bg],
    ["dark on confirmed", s.confirmed.on, s.confirmed.fill, TEXT, color.bg],
    ["white on destructive", s.error.on, s.error.fill, TEXT, color.bg],
    ["white on destructive pressed", s.error.on, s.error.fillPressed, TEXT, color.bg],
    ["inverse text on the selected chip", color.textInverse, color.text, TEXT, color.bg],
    ["inverse text on the pressed selected chip", color.textInverse, color.inkPressed, TEXT, color.bg],
    ["open fg on its tint", s.open.fg, s.open.tint, TEXT, color.surface],
    ["almostFull fg on its tint", s.almostFull.fg, s.almostFull.tint, TEXT, color.surface],
    ["full fg on its tint", s.full.fg, s.full.tint, TEXT, color.surface],
    ["cancelled fg on its tint", s.cancelled.fg, s.cancelled.tint, TEXT, color.surface],
    ["error fg on its tint", s.error.fg, s.error.tint, TEXT, color.surface],
    ["warning fg on its tint", s.warning.fg, s.warning.tint, TEXT, color.surface],
    ["success fg on its tint", s.success.fg, s.success.tint, TEXT, color.surface],
    ["info fg on its tint", s.info.fg, s.info.tint, TEXT, color.surface],
    ["text on the pressed brand tint", color.text, color.brand[50], TEXT, color.surface],
    ["link on the pressed brand tint", color.textLink, color.brand[50], TEXT, color.surface],
    ["focus ring vs surface", color.focus, color.surface, UI, color.bg],
    ["focus ring vs bg", color.focus, color.bg, UI, color.bg],
    ["interactive border vs surface", color.borderStrong, color.surface, UI, color.bg],
    ["interactive border vs bg", color.borderStrong, color.bg, UI, color.bg],
    ["open dot vs surface", s.open.dot, color.surface, UI, color.bg],
    ["almostFull dot vs surface", s.almostFull.dot, color.surface, UI, color.bg],
    ["full dot vs surface", s.full.dot, color.surface, UI, color.bg],
    ["error input border vs surface", s.error.fg, color.surface, UI, color.bg],
    ["selected chip vs surface", color.text, color.surface, UI, color.bg],
    ["brand gradient (button edge) vs bg", gradient.brand[0], color.bg, UI, color.bg],
  ];

  /** Screen titles and subtitles sit straight on the strongest wash, nothing else does. */
  const HEADINGS = (["text", "textSecondary"] as const).flatMap((name) =>
    washes(backdropAlpha.top).map(([tint, under]) => [name, tint, textColor[name], under] as const),
  );

  it.each(HEADINGS)("heading text %s is readable on the top of the %s wash", (_name, _tint, fg, under) => {
    expect(contrastRatio(fg, "rgba(0,0,0,0)", under)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(PAIRS)("%s meets its threshold", (_name, fg, bg, threshold, under) => {
    expect(contrastRatio(fg, bg, under)).toBeGreaterThanOrEqual(threshold);
  });

  it("keeps the divider decorative (never a control boundary)", () => {
    expect(contrastRatio(color.divider, color.surface)).toBeLessThan(UI);
  });
});
