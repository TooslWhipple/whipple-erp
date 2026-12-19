/*
 * Ids y sucursal de las campañas sembradas (sub-plan 12, decisión 15). Archivo
 * hoja sin imports: lo leen la semilla de campañas y las de cotizaciones y
 * excepciones de demostración, que ligan sus prospectos a una campaña de su
 * sucursal sin arrastrar repositorios ni abrir un ciclo de semillas.
 */

export interface CampanaDemo {
  id: string;
  sucursalId: string;
}

export const CAMPANAS_DEMO: readonly CampanaDemo[] = [
  { id: "cmp-0001", sucursalId: "suc-001" },
  { id: "cmp-0002", sucursalId: "suc-001" },
  { id: "cmp-0003", sucursalId: "suc-001" },
  { id: "cmp-0004", sucursalId: "suc-002" },
  { id: "cmp-0005", sucursalId: "suc-002" },
];

/** Los ids de las campañas sembradas de una sucursal, en orden. */
export function campanasDemoDe(sucursalId: string): string[] {
  return CAMPANAS_DEMO.filter((campana) => campana.sucursalId === sucursalId).map(
    (campana) => campana.id,
  );
}
