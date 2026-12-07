/**
 * Utilidades de color del sistema de diseño: validación de hexadecimales,
 * contraste WCAG y los tonos de marca que se derivan del color que elige el
 * cliente. Todo es puro: no toca el DOM.
 */

export type TemaColor = "claro" | "oscuro";

export interface TonosMarca {
  /** La marca ajustada para leerse sobre la superficie del tema. */
  primario: string;
  /** Color de texto legible encima de `primario`. */
  texto: string;
  /** Estado de cursor encima, con el texto todavía legible. */
  hover: string;
  /** Fondo sutil: la marca al 10% sobre la superficie del tema. */
  sutil: string;
}

/** Contraste mínimo de texto normal (WCAG AA). */
export const CONTRASTE_AA = 4.5;

/** Superficie de cada tema (contrato C5): fondo de tarjetas, tablas y paneles. */
export const SUPERFICIE_TEMA: Record<TemaColor, string> = {
  claro: "#ffffff",
  oscuro: "#15181e",
};

const TEXTO_CLARO = "#ffffff";
const TEXTO_OSCURO = "#000000";
const PROPORCION_SUTIL = 0.1;
const PASO_HOVER = 0.06;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

const PATRON_HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `true` si es un color `#rgb` o `#rrggbb`. */
export function esHexValido(hex: string): boolean {
  return PATRON_HEX.test(hex.trim());
}

/** Devuelve el hexadecimal en minúsculas y de seis dígitos. */
export function normalizarHex(hex: string): string {
  const limpio = hex.trim().toLowerCase();
  if (!esHexValido(limpio)) {
    throw new Error(`Color no válido: ${hex}`);
  }
  if (limpio.length === 4) {
    const [, r, g, b] = limpio;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return limpio;
}

function aRgb(hex: string): Rgb {
  const valor = normalizarHex(hex);
  return {
    r: parseInt(valor.slice(1, 3), 16),
    g: parseInt(valor.slice(3, 5), 16),
    b: parseInt(valor.slice(5, 7), 16),
  };
}

function aHex({ r, g, b }: Rgb): string {
  const canal = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, "0");
  return `#${canal(r)}${canal(g)}${canal(b)}`;
}

function rgbAHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return { h: h / 6, s, l };
}

function hslARgb({ h, s, l }: Hsl): Rgb {
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const tonoACanal = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: tonoACanal(p, q, h + 1 / 3) * 255,
    g: tonoACanal(p, q, h) * 255,
    b: tonoACanal(p, q, h - 1 / 3) * 255,
  };
}

function luminancia(hex: string): number {
  const lineal = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const { r, g, b } = aRgb(hex);
  return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b);
}

/** Razón de contraste WCAG entre dos colores (de 1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  const [claro, oscuro] = la > lb ? [la, lb] : [lb, la];
  return (claro + 0.05) / (oscuro + 0.05);
}

/** El color de texto (blanco o negro) que mejor se lee sobre ese fondo. */
export function contrasteSobre(hex: string): string {
  return contraste(hex, TEXTO_CLARO) >= contraste(hex, TEXTO_OSCURO)
    ? TEXTO_CLARO
    : TEXTO_OSCURO;
}

/** Mezcla `proporcion` de `color` sobre `fondo` (0 = fondo, 1 = color). */
export function mezclar(color: string, fondo: string, proporcion: number): string {
  const a = aRgb(color);
  const b = aRgb(fondo);
  return aHex({
    r: a.r * proporcion + b.r * (1 - proporcion),
    g: a.g * proporcion + b.g * (1 - proporcion),
    b: a.b * proporcion + b.b * (1 - proporcion),
  });
}

/**
 * Mueve la luminosidad del color, conservando su matiz, hasta que alcance
 * `minimo` de contraste sobre `fondo`. Se aclara si el fondo es oscuro y se
 * oscurece si es claro. Si ya cumple, lo devuelve tal cual.
 */
export function ajustarAContraste(hex: string, fondo: string, minimo: number): string {
  const base = normalizarHex(hex);
  if (contraste(base, fondo) >= minimo) {
    return base;
  }
  const hsl = rgbAHsl(aRgb(base));
  const aclarar = luminancia(fondo) < 0.5;
  const paso = aclarar ? 0.005 : -0.005;
  let l = hsl.l;
  let candidato = base;
  while (l >= 0 && l <= 1) {
    l += paso;
    candidato = aHex(hslARgb({ ...hsl, l: Math.min(1, Math.max(0, l)) }));
    if (contraste(candidato, fondo) >= minimo) {
      return candidato;
    }
  }
  return aclarar ? TEXTO_CLARO : TEXTO_OSCURO;
}

function desplazarLuminosidad(hex: string, delta: number): string {
  const hsl = rgbAHsl(aRgb(hex));
  return aHex(hslARgb({ ...hsl, l: Math.min(1, Math.max(0, hsl.l + delta)) }));
}

/**
 * Tonos de marca para un tema: la marca ajustada para leerse sobre la
 * superficie, el texto que va encima, el hover y el fondo sutil. Todos cumplen
 * contraste AA: el primario sobre la superficie y el texto sobre el primario y
 * sobre el hover.
 */
export function tonosDeMarca(hex: string, tema: TemaColor): TonosMarca {
  const superficie = SUPERFICIE_TEMA[tema];
  const primario = ajustarAContraste(hex, superficie, CONTRASTE_AA);
  const texto = contrasteSobre(primario);
  // El hover se aleja del color del texto, así el contraste solo puede crecer.
  const hover = desplazarLuminosidad(
    primario,
    texto === TEXTO_CLARO ? -PASO_HOVER : PASO_HOVER,
  );
  return {
    primario,
    texto,
    hover,
    sutil: mezclar(primario, superficie, PROPORCION_SUTIL),
  };
}

const DERIVADOS_MARCA = [
  "primario",
  "texto",
  "hover",
  "sutil",
] as const satisfies readonly (keyof TonosMarca)[];

/**
 * Variables CSS `--marca-<tema>-<derivado>` de unos tonos ya calculados para
 * los dos temas. El documento las recibe con la marca guardada; un fragmento,
 * en línea, para pintar otra marca sin guardarla (vista previa, guía de diseño).
 */
export function variablesDeMarca(
  tonos: Readonly<Record<TemaColor, TonosMarca>>,
): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const tema of ["claro", "oscuro"] as const) {
    for (const derivado of DERIVADOS_MARCA) {
      variables[`--marca-${tema}-${derivado}`] = tonos[tema][derivado];
    }
  }
  return variables;
}
