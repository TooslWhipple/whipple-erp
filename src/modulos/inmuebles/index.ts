/*
 * API pública de `inmuebles`. Otros módulos importan solo de aquí.
 */

export type { CambioDePrecio, ContratoRenta, Local, Plaza } from "./dominio/tipos";
export type { EnlaceDemo } from "./datos/enlaces-demo";

export { semillaContratos, semillaLocales, semillaPlazas } from "./datos/semillas";

export {
  repoCambiosDePrecio,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "./datos/repositorios";

export {
  aprobarCambios,
  cambiarPrecioLista,
  cambiarPrecioMinimo,
  editarLocal,
  ejecutarActualizacion,
  fijarMetaPlaza,
  fijarReglaLocal,
  fijarReglaPlaza,
  liberarLocal,
  rechazarCambios,
  volverAHeredar,
} from "./datos/servicios";

export {
  DIAS_POR_VENCER,
  contratoPorVencer,
  contratoVigenteDe,
} from "./dominio/ocupacion";
export { aplicarRegla } from "./dominio/precios";
export { inpcDe } from "./dominio/inpc";
export { rentaVsMinimo } from "./dominio/rentas";

export { ENLACES_DEMO } from "./datos/enlaces-demo";

/* Apartado por horas: lo reusan los apartados de oficinas de `espacios` (12b). */
export { HORAS_APARTADO, sumarHoras } from "./comercializacion/dominio/cotizacion";

/* Operación de plazas (sub-plan 12 del catálogo 88): rentas, casos de servicio. */

export type { ContratoFacturable } from "./operacion/dominio/rentas";
export type { CasoDeServicio } from "./operacion/dominio/tipos";
export type { EntradaDeCaso } from "./operacion/datos/servicios-casos";

export {
  CONTRATOS_QUE_FACTURAN,
  contratoFactura,
  contratosQueEmiten,
} from "./operacion/datos/contratos-que-facturan";
export {
  TIPO_ORIGEN_RENTA,
  contratoIdDeCuenta,
  esCuentaDeRenta,
  esRecargo,
  origenIdDeRenta,
  plazasQueFacturan,
  primeraCorrida,
} from "./operacion/dominio/rentas";
export {
  ETIQUETA_ESTATUS_DE_CASO,
  ETIQUETA_TIPO_DE_CASO,
  TIPOS_DE_CASO,
  TONO_ESTATUS_DE_CASO,
} from "./operacion/dominio/casos";
export { repoCasosDeServicio } from "./operacion/datos/repositorios";
export { abrirCaso } from "./operacion/datos/servicios-casos";
export { emitirRentasDeContratos, ligaDeCobro } from "./operacion/datos/servicios-rentas";
export { rentasDeCliente } from "./operacion/datos/rentas-de-cliente";

/* Asistente de plazas y reporte semanal de ocupación (sub-plan 21d del catálogo 88). */

export type { OcupacionMensual } from "./dominio/tipos";
export { repoOcupacionMensual } from "./datos/repositorios";
export {
  TONO_RANGO_OCUPACION,
  proximosVencimientos,
  rangoOcupacion,
} from "./dominio/ocupacion";
export {
  ETIQUETA_RANGO_RENTA,
  TONO_RANGO_RENTA,
  type RentaVsMinimo,
} from "./dominio/rentas";
export {
  filasEnOperacionPorOcupacion,
  indicadoresPlazas,
  type FilaPlaza,
} from "./plazas/agregados";
