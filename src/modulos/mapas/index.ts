/*
 * API pública de `mapas`. Otros módulos importan solo de aquí.
 */

export type {
  IndicadoresObra,
  ObraOperativa,
  ResumenZona,
  SemaforoOperativo,
  TamanoPin,
  TipoUbicacion,
  UbicacionOperativa,
} from "./dominio/tipos";

export {
  DESCRIPCION_SEMAFORO,
  ETIQUETA_SEMAFORO,
  ETIQUETA_TIPO_UBICACION,
  SEMAFOROS_OPERATIVOS,
  TONO_SEMAFORO,
  indicadoresDeObra,
  normalizarZona,
  obrasOperativas,
  peorSemaforo,
  proyectoEnMapa,
  proyectosSinUbicar,
  resumirPorZona,
  semaforoOperativo,
  tamanosPorTercios,
  tiempoTranscurrido,
  zonasDeSucursal,
} from "./dominio/operativo";

export { repoUbicaciones } from "./datos/repositorios";

export {
  MOTIVO_SIN_SUCURSAL,
  moverUbicacion,
  quitarUbicacion,
  ubicarObra,
  type EntradaUbicarObra,
} from "./datos/servicios";

export { COORDENADAS_SUCURSAL, semillaUbicaciones } from "./datos/semillas";
