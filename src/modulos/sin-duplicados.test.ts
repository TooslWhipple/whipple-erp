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

/** La marca que la demo ya no muestra (decisión 67 del paraguas). */
const MARCA_POR_VALIDAR = /por validar con Allan|Diseño propio, por validar/i;

function sinComentarios(texto: string): string {
  return texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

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

  it("ninguna pantalla ni dato de la demo dice «por validar con Allan»", () => {
    const visibles = fuentesDelProyecto().filter(({ texto }) =>
      MARCA_POR_VALIDAR.test(sinComentarios(texto)),
    );
    expect(visibles.map(({ ruta }) => ruta)).toEqual([]);
  });

  it("el candado de la marca delata una copia y respeta los comentarios", () => {
    const copia = 'const descripcion = "Diseño propio, por validar con Allan.";';
    expect(MARCA_POR_VALIDAR.test(sinComentarios(copia))).toBe(true);
    expect(
      MARCA_POR_VALIDAR.test(
        sinComentarios(
          "/* diseño propio, por validar con Allan */\n// por validar con Allan",
        ),
      ),
    ).toBe(false);
  });
});

/*
 * Candados de la oleada 3 (sub-plan 17b, paso 8): cada regla vive en su casa
 * de `src/nucleo/`. Ninguna tiene excepciones hoy; si alguna hiciera falta, va
 * en la lista de casas de su candado con el motivo (ver
 * `COPIAS_DEL_PROMEDIO_ANTERIORES_A_LA_OLEADA_4`, en los de la oleada 4).
 */
interface Candado {
  regla: string;
  patron: RegExp;
  casas: readonly string[];
  /** Una copia que el candado debe delatar. */
  copia: string;
}

const CANDADOS_DE_LA_OLEADA_3: readonly Candado[] = [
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

/*
 * Candados de la oleada 4 (sub-plan 21, paso 4): reglas de la oleada que una
 * pantalla nueva podría volver a copiar. Cada una vive en su casa y las demás
 * la importan.
 */

/**
 * Copias del promedio anteriores a la oleada 4: el plan las deja fuera de
 * alcance, así que son la única excepción del candado del promedio. Cualquier
 * copia nueva, en cualquier carpeta de `src/`, sí lo dispara.
 */
const COPIAS_DEL_PROMEDIO_ANTERIORES_A_LA_OLEADA_4 = [
  "src/modulos/catalogos/productos/agregados.ts",
  "src/modulos/compras/dominio/mrp.ts",
  "src/modulos/finanzas/dominio/estado-de-cuenta.ts",
  "src/modulos/finanzas/dominio/indicadores-pagos.ts",
  "src/modulos/inmuebles/operacion/dominio/casos.ts",
  "src/modulos/inmuebles/precios/agregados.ts",
] as const;

const CANDADOS_DE_LA_OLEADA_4: readonly Candado[] = [
  {
    regla: "el formato de kilos (se usa `formatKilos`)",
    patron: /\$\{formatNumero\([^)]*\)\} kg`/,
    casas: ["src/nucleo/formato.ts"],
    copia: "return `${formatNumero(kg)} kg`;",
  },
  {
    regla: "la clasificación de una respuesta de NPS (se usa `tipoDeRespuesta`)",
    patron: /calificacion\s*>=\s*9\b/,
    casas: ["src/modulos/copiloto/dominio/encuestas.ts"],
    copia: 'if (calificacion >= 9) return "PROMOTOR";',
  },
  {
    regla: "la merma de peso del ganado (se usa `mermaDePeso`)",
    patron: /\([\w.]*[oO]rigen\s*-\s*[\w.]*\)\s*\/\s*[\w.]*[oO]rigen\b/,
    casas: ["src/modulos/ganaderia/dominio/parametros.ts"],
    copia: "const merma = (c.pesoOrigen - c.pesoJaula) / c.pesoOrigen;",
  },
  {
    regla: "el promedio de una lista (se usa `promedio`)",
    patron:
      /\.reduce\(\(\s*(\w+)\s*,\s*(\w+)\s*\)\s*=>\s*\1\s*\+\s*\2\s*,\s*0\s*\)\s*\/\s*[\w.]+\.length/,
    casas: ["src/nucleo/numeros.ts", ...COPIAS_DEL_PROMEDIO_ANTERIORES_A_LA_OLEADA_4],
    copia: "const media = pesos.reduce((s, p) => s + p, 0) / pesos.length;",
  },
];

describe.each([
  ["3", CANDADOS_DE_LA_OLEADA_3],
  ["4", CANDADOS_DE_LA_OLEADA_4],
])("candados de la oleada %s", (_, candados) => {
  for (const { regla, patron, casas } of candados) {
    it(`ningún archivo repite ${regla} fuera de su casa`, () => {
      expect(violan(patron, casas)).toEqual([]);
    });
  }

  it("cada candado delata una copia", () => {
    expect(
      candados
        .filter(({ patron, copia }) => !patron.test(copia))
        .map(({ regla }) => regla),
    ).toEqual([]);
  });
});
