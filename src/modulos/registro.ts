import { combinarManifiestos } from "@/nucleo/modulos/aportes";
import type { AporteDeModulo, ManifiestoModulo } from "@/nucleo/modulos/tipos";

import { aporteIntegraciones } from "./administracion/aporte-integraciones";
import { aporteTareas } from "./administracion/aporte-tareas";
import { manifiestoAdministracion } from "./administracion/manifiesto";
import { manifiestoBandeja } from "./bandeja/manifiesto";
import { aporteCliente360 } from "./catalogos/aporte-cliente-360";
import { manifiestoCatalogos } from "./catalogos/manifiesto";
import { aporteComprasAbasto } from "./compras/aporte-abasto";
import { manifiestoComercioExterior } from "./comercio-exterior/manifiesto";
import { manifiestoCompras } from "./compras/manifiesto";
import { aporteFiscalEInteligencia } from "./copiloto/aporte-fiscal-e-inteligencia";
import { manifiestoCopiloto } from "./copiloto/manifiesto";
import { aporteContabilidadAutomatica } from "./contabilidad/aporte-automatica";
import { manifiestoContabilidad } from "./contabilidad/manifiesto";
import { aporteFinanzasCartera } from "./finanzas/aporte-cartera";
import { aporteFinanzasPagos } from "./finanzas/aporte-pagos";
import { manifiestoFinanzas } from "./finanzas/manifiesto";
import { manifiestoEspacios } from "./espacios/manifiesto";
import { aporteCompraYCierre } from "./ganaderia/aporte-compra-y-cierre";
import { manifiestoGanaderia } from "./ganaderia/manifiesto";
import { aporteAnalisisDeTerrenos } from "./inmuebles/aporte-analisis-de-terrenos";
import { aporteAsistenteDePlazas } from "./inmuebles/aporte-asistente-de-plazas";
import { aporteComercializacion } from "./inmuebles/aporte-comercializacion";
import { aporteOperacionDePlazas } from "./inmuebles/aporte-operacion-de-plazas";
import { manifiestoInmuebles } from "./inmuebles/manifiesto";
import { aporteInventarioAbasto } from "./inventario/aporte-abasto";
import { manifiestoInventario } from "./inventario/manifiesto";
import { aporteAppDeCampo } from "./logistica/aporte-app-de-campo";
import { aporteRecoleccion } from "./logistica/aporte-recoleccion";
import { manifiestoLogistica } from "./logistica/manifiesto";
import { manifiestoMantenimiento } from "./mantenimiento/manifiesto";
import { manifiestoMapas } from "./mapas/manifiesto";
import { aporteLicitacionesYContratos } from "./obra/aporte-licitaciones-y-contratos";
import { manifiestoObra } from "./obra/manifiesto";
import { aporteCliente } from "./portales/aporte-cliente";
import { aporteInversionistas } from "./portales/aporte-inversionistas";
import { aporteSalud } from "./portales/aporte-salud";
import { manifiestoPortales } from "./portales/manifiesto";
import { manifiestoPersonal } from "./personal/manifiesto";
import { aporteServicios } from "./proyectos/aporte-servicios";
import { manifiestoProyectos } from "./proyectos/manifiesto";
import { manifiestoPuntoDeVenta } from "./punto-de-venta/manifiesto";
import { aporteDireccion } from "./tablero/aporte-direccion";
import { aporteEficiencia } from "./tablero/aporte-eficiencia";
import { manifiestoTablero } from "./tablero/manifiesto";
import { aporteAgendaYAvisos } from "./ventas/aporte-agenda-y-avisos";
import { aporteComercial } from "./ventas/aporte-comercial";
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
  aporteAppDeCampo,
  aporteRecoleccion,
  aporteOperacionDePlazas,
  aporteCliente,
  aporteComercial,
  aporteLicitacionesYContratos,
  aporteServicios,
  aporteEficiencia,
  aporteDireccion,
  aporteFiscalEInteligencia,
  aporteCompraYCierre,
  aporteInversionistas,
  aporteSalud,
  aporteIntegraciones,
  aporteAnalisisDeTerrenos,
  aporteAsistenteDePlazas,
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
    manifiestoLogistica,
    manifiestoPortales,
    manifiestoEspacios,
    manifiestoPuntoDeVenta,
    manifiestoComercioExterior,
    manifiestoPersonal,
    manifiestoCopiloto,
    manifiestoGanaderia,
  ],
  APORTES,
);
