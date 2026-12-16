import { combinarManifiestos } from "@/nucleo/modulos/aportes";
import type { AporteDeModulo, ManifiestoModulo } from "@/nucleo/modulos/tipos";

import { aporteTareas } from "./administracion/aporte-tareas";
import { manifiestoAdministracion } from "./administracion/manifiesto";
import { manifiestoBandeja } from "./bandeja/manifiesto";
import { aporteCliente360 } from "./catalogos/aporte-cliente-360";
import { manifiestoCatalogos } from "./catalogos/manifiesto";
import { aporteComprasAbasto } from "./compras/aporte-abasto";
import { manifiestoCompras } from "./compras/manifiesto";
import { aporteContabilidadAutomatica } from "./contabilidad/aporte-automatica";
import { manifiestoContabilidad } from "./contabilidad/manifiesto";
import { aporteFinanzasCartera } from "./finanzas/aporte-cartera";
import { aporteFinanzasPagos } from "./finanzas/aporte-pagos";
import { manifiestoFinanzas } from "./finanzas/manifiesto";
import { aporteComercializacion } from "./inmuebles/aporte-comercializacion";
import { manifiestoInmuebles } from "./inmuebles/manifiesto";
import { aporteInventarioAbasto } from "./inventario/aporte-abasto";
import { manifiestoInventario } from "./inventario/manifiesto";
import { manifiestoMantenimiento } from "./mantenimiento/manifiesto";
import { manifiestoMapas } from "./mapas/manifiesto";
import { manifiestoObra } from "./obra/manifiesto";
import { manifiestoPortales } from "./portales/manifiesto";
import { manifiestoProyectos } from "./proyectos/manifiesto";
import { manifiestoTablero } from "./tablero/manifiesto";
import { aporteAgendaYAvisos } from "./ventas/aporte-agenda-y-avisos";
import { manifiestoVentas } from "./ventas/manifiesto";

/**
 * Lo que un sub-plan agrega a un módulo ajeno sin editar su manifiesto: cada
 * aporte vive en `src/modulos/<id>/aporte-<tema>.ts` y se registra aquí.
 */
export const APORTES: readonly AporteDeModulo[] = [
  aporteTareas,
  aporteComercializacion,
  aporteFinanzasPagos,
  aporteFinanzasCartera,
  aporteContabilidadAutomatica,
  aporteCliente360,
  aporteAgendaYAvisos,
  aporteInventarioAbasto,
  aporteComprasAbasto,
];

/**
 * Registro de módulos, en el orden del menú, ya con sus aportes. Agregar un
 * módulo es agregar su manifiesto a esta lista.
 */
export const MODULOS: readonly ManifiestoModulo[] = combinarManifiestos(
  [
    manifiestoTablero,
    manifiestoProyectos,
    manifiestoObra,
    manifiestoFinanzas,
    manifiestoVentas,
    manifiestoCompras,
    manifiestoInventario,
    manifiestoContabilidad,
    manifiestoCatalogos,
    manifiestoAdministracion,
    manifiestoBandeja,
    manifiestoMapas,
    manifiestoInmuebles,
    manifiestoMantenimiento,
    manifiestoPortales,
  ],
  APORTES,
);
