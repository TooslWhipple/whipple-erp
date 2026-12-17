import { describe, expect, it } from "vitest";

import { fuentesDelProyecto } from "./pruebas";

/*
 * Candados contra la copia: la insignia de demostración y la conversión de
 * dólares a pesos tienen una sola fuente cada una (decisión 48 del paraguas).
 */

const INSIGNIA_A_MANO = /<Badge[^>]*>\s*Conexión de demostración\s*<\/Badge>/;
const CONVERSION_POR_TIPO_DE_CAMBIO = /"USD"\s*\?\s*[\w.]*tipoCambio\s*:\s*1\b/;

const FUENTE_DE_LA_INSIGNIA = ["src/components/shared/insignia-demostracion.tsx"];
/** `dinero.ts` convierte; las otras dos solo normalizan el dato (1 si es MXN), no convierten un monto. */
const FUENTES_DE_LA_CONVERSION = [
  "src/nucleo/dinero.ts",
  "src/modulos/ventas/datos/servicios.ts",
  "src/modulos/ventas/solicitudes/esquemas.ts",
];

function violan(patron: RegExp, permitidas: readonly string[]): string[] {
  return fuentesDelProyecto()
    .filter(({ ruta, texto }) => patron.test(texto) && !permitidas.includes(ruta))
    .map(({ ruta }) => ruta);
}

describe("una sola fuente por regla", () => {
  it("lee los fuentes del proyecto con rutas relativas a src/", () => {
    const rutas = fuentesDelProyecto().map((f) => f.ruta);
    expect(rutas).toContain("src/nucleo/dinero.ts");
    expect(rutas.every((r) => r.startsWith("src/") && !r.includes(".test."))).toBe(true);
  });

  it("ningún archivo escribe a mano la insignia de demostración", () => {
    expect(violan(INSIGNIA_A_MANO, FUENTE_DE_LA_INSIGNIA)).toEqual([]);
  });

  it("ningún archivo convierte por tipo de cambio fuera de dinero.ts", () => {
    expect(violan(CONVERSION_POR_TIPO_DE_CAMBIO, FUENTES_DE_LA_CONVERSION)).toEqual([]);
  });
});

/*
 * Candados de la oleada 3 (sub-plan 17b, paso 8): cada regla vive en su casa
 * de `src/nucleo/`. Ninguna tiene excepciones hoy; si alguna hiciera falta, va
 * en la lista de casas de su candado con el motivo.
 */
const CANDADOS_DE_LA_OLEADA_3: readonly {
  regla: string;
  patron: RegExp;
  casas: readonly string[];
  /** Una copia que el candado debe delatar. */
  copia: string;
}[] = [
  {
    regla: "la fórmula de distancia (haversine)",
    patron: /\b6371\b|haversine|Math\.PI\s*\/\s*180/i,
    casas: ["src/nucleo/geo.ts"],
    copia: "Math.sin(dLat / 2) * 6371",
  },
  {
    regla: "un día en milisegundos",
    patron: /\b86_?400_?000\b/,
    casas: ["src/nucleo/fechas.ts"],
    copia: "const DIA = 86_400_000;",
  },
  {
    regla: "el formato de números",
    patron: /Intl\.NumberFormat|\.toLocaleString\(/,
    casas: ["src/nucleo/formato.ts"],
    copia: 'new Intl.NumberFormat("es-MX")',
  },
  {
    regla: "la semilla de texto FNV",
    patron: /0x811c9dc5|\b16777619\b/i,
    casas: ["src/nucleo/prng.ts"],
    copia: "let hash = 0x811c9dc5;",
  },
  {
    regla: "un `plural` propio (se usa `formatCantidad`)",
    patron: /function plural\(/,
    casas: [],
    copia: "function plural(n: number) {}",
  },
  {
    regla: "el IVA escrito a mano (se usa `TASA_IVA`)",
    patron: /\*\s*[01]\.16\b/,
    casas: ["src/nucleo/dinero.ts"],
    copia: "const iva = subtotal * 0.16;",
  },
];

describe("candados de la oleada 3", () => {
  for (const { regla, patron, casas } of CANDADOS_DE_LA_OLEADA_3) {
    it(`ningún archivo repite ${regla} fuera de su casa`, () => {
      expect(violan(patron, casas)).toEqual([]);
    });
  }

  it("cada candado delata una copia", () => {
    expect(
      CANDADOS_DE_LA_OLEADA_3.filter(({ patron, copia }) => !patron.test(copia)).map(
        ({ regla }) => regla,
      ),
    ).toEqual([]);
  });
});
