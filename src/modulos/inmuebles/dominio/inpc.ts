/** INPC anual ficticio (en %) de la demo. */
export const INPC_ANUAL: Readonly<Record<number, number>> = {
  2021: 7.36,
  2022: 7.82,
  2023: 4.66,
  2024: 4.21,
  2025: 3.8,
  2026: 3.64,
  2027: 3.9,
};

const ANIOS_CONOCIDOS = Object.keys(INPC_ANUAL)
  .map(Number)
  .sort((a, b) => a - b);

/**
 * INPC del año, en %. Si el año no está en la tabla se usa el último conocido
 * hasta ese año (o el primero de la tabla si el año es anterior a todos): nunca
 * lanza un error por un año faltante.
 */
export function inpcDe(anio: number): number {
  const anterior = ANIOS_CONOCIDOS.filter((conocido) => conocido <= anio).at(-1);
  return INPC_ANUAL[anterior ?? ANIOS_CONOCIDOS[0]];
}
