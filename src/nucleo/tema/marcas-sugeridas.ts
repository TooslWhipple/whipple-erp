/**
 * Colores de marca que la pantalla de Marca ofrece como atajo. Son datos, no
 * estilos: cada uno se pasa por `tonosDeMarca` antes de pintarse.
 */
export interface MarcaSugerida {
  nombre: string;
  color: string;
}

export const MARCAS_SUGERIDAS: readonly MarcaSugerida[] = [
  { nombre: "Azul Whipple", color: "#2f5bea" },
  { nombre: "Índigo", color: "#4f46e5" },
  { nombre: "Petróleo", color: "#0f766e" },
  { nombre: "Verde obra", color: "#2f7d32" },
  { nombre: "Terracota", color: "#c2410c" },
  { nombre: "Vino", color: "#9f1239" },
  { nombre: "Grafito", color: "#334155" },
  { nombre: "Ocre", color: "#b7791f" },
];
