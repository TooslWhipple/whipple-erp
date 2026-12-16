import { normalizarBusqueda } from "@/nucleo/formato";

/*
 * Familia de un producto, derivada de su descripción (decisión 10): una tabla
 * de palabras con que empieza la descripción, sin tocar `Producto`. Lo que no
 * calza cae en «Otros».
 */

/** Las nueve familias de la matriz de Inventario visual, en orden. */
export const FAMILIAS: readonly string[] = [
  "Cementantes y mezclas",
  "Acero y estructura",
  "Mampostería y agregados",
  "Madera",
  "Tubería y plomería",
  "Eléctrico",
  "Pinturas e impermeabilizantes",
  "Acabados y cancelería",
  "Seguridad y herramienta",
];

export const FAMILIA_SIN_CLASIFICAR = "Otros";

/** Con qué empieza la descripción (sin acentos ni mayúsculas), por familia. */
const PREFIJOS_POR_FAMILIA: readonly (readonly [string, readonly string[]])[] = [
  [
    "Cementantes y mezclas",
    ["cemento", "mortero", "concreto", "adhesivo", "pegazulejo", "yeso"],
  ],
  [
    "Acero y estructura",
    [
      "varilla",
      "alambre",
      "malla",
      "perfil",
      "lamina",
      "viga",
      "armex",
      "clavo",
      "angulo",
    ],
  ],
  [
    "Mampostería y agregados",
    ["block", "tabique", "ladrillo", "arena", "grava", "piedra", "tepetate"],
  ],
  ["Madera", ["triplay", "polin", "madera", "barrote", "duela", "tabla"]],
  [
    "Tubería y plomería",
    ["tubo", "tuberia", "tinaco", "calentador", "llave", "codo", "conexion", "cespol"],
  ],
  [
    "Eléctrico",
    [
      "cable",
      "centro de carga",
      "interruptor",
      "luminaria",
      "tubo conduit",
      "contacto",
      "apagador",
      "foco",
    ],
  ],
  [
    "Pinturas e impermeabilizantes",
    ["pintura", "impermeabilizante", "sellador", "esmalte", "primer", "barniz"],
  ],
  [
    "Acabados y cancelería",
    ["piso", "azulejo", "loseta", "vidrio", "cancel", "puerta", "ventana"],
  ],
  [
    "Seguridad y herramienta",
    [
      "casco",
      "chaleco",
      "guantes",
      "botas",
      "lentes",
      "arnes",
      "rotomartillo",
      "taladro",
      "martillo",
      "disco",
    ],
  ],
];

/** Prefijos del más largo al más corto: «tubo conduit» gana a «tubo». */
const PREFIJOS: readonly (readonly [string, string])[] = PREFIJOS_POR_FAMILIA.flatMap(
  ([familia, prefijos]) => prefijos.map((prefijo) => [prefijo, familia] as const),
).sort((a, b) => b[0].length - a[0].length);

/** La familia del producto por cómo empieza su descripción; «Otros» si ninguna calza. */
export function familiaDeProducto(descripcion: string): string {
  const texto = normalizarBusqueda(descripcion);
  const encontrada = PREFIJOS.find(([prefijo]) => texto.startsWith(prefijo));
  return encontrada ? encontrada[1] : FAMILIA_SIN_CLASIFICAR;
}
