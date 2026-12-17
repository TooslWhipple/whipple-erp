/**
 * Soporte de pruebas: los sistemas de los que salen las soluciones del
 * catálogo. El `origen` de una solución solo lo ve quien tiene
 * `administracion.catalogo.ver-origen`; ningún texto que se enseña a
 * cualquiera (nombre y descripción de una solución, textos del recorrido) los
 * nombra (decisión 14 del paraguas del catálogo 88). También lista nombres de
 * cliente que ningún texto visible debe nombrar (decisión 37).
 */
export const SISTEMAS_DE_ORIGEN: readonly string[] = [
  "Acerotam",
  "SIR",
  "FolySoft",
  "Foly",
  "Car Master",
  "UNITAM",
  "Copiloto Comercial",
  "AMarine",
  "Ambiderm",
  "Cockpit",
  "Fertres",
  "Bakerson",
  "Coworking",
  "Nexo 120",
  "Finco",
  "Luenser",
  "Maja",
  "Club Campestre",
  "MERE",
  "Vittae",
];

/**
 * Los sistemas de origen que nombra un texto, por palabra completa (para no
 * confundir «servir» con SIR) y sin distinguir mayúsculas.
 */
export function sistemasEn(texto: string): string[] {
  return SISTEMAS_DE_ORIGEN.filter((sistema) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${sistema}(?![\\p{L}\\p{N}])`, "iu").test(texto),
  );
}
