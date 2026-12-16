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
