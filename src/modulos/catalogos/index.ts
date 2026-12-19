/*
 * API pública de `catalogos` (contrato C6). Otros módulos importan solo de aquí.
 */

export type {
  Categoria,
  ClasificacionGasto,
  Cliente,
  PartidaObra,
  Producto,
  Proveedor,
  TipoCategoria,
  TipoPersona,
  TipoProducto,
  Unidad,
} from "./dominio/tipos";

export {
  CLASIFICACIONES_GASTO,
  ETIQUETA_CLASIFICACION,
  ETIQUETA_PARTIDA,
  ETIQUETA_TIPO_CATEGORIA,
  ETIQUETA_TIPO_PERSONA,
  ETIQUETA_TIPO_PRODUCTO,
  ETIQUETA_UNIDAD,
  PARTIDAS_OBRA,
  TASAS_IVA,
  UNIDADES,
  claveEnUso,
  normalizarClave,
  proveedoresDePartida,
  rfcEnUso,
} from "./dominio/reglas";

export {
  repoCategorias,
  repoClientes,
  repoProductos,
  repoProveedores,
} from "./datos/repositorios";

export {
  ID_CLIENTE_PUBLICO_EN_GENERAL,
  semillaCategorias,
  semillaClientes,
  semillaProductos,
  semillaProveedores,
} from "./datos/semillas";

/*
 * Identidad única de cliente y la ruta de Cliente 360 (sub-plan 08 del
 * catálogo 88). La ficha 360 no sale de aquí: lee otros módulos y la cargan
 * las páginas (C7); de su carpeta solo sale `ruta.ts`, que no importa nada.
 */

export type {
  CandidatoDeCruce,
  CruceDeIdentidad,
  DecisionDeCruce,
  FuenteDeCliente,
  IdentidadDeCliente,
  RegistroDeFuente,
  SituacionDeRegistro,
} from "./identidad/dominio/coincidencia";

export {
  clientesConCruces,
  coincidenciasPendientes,
  situacionDeRegistro,
} from "./identidad/dominio/coincidencia";

export { identidadVerificada } from "./identidad/dominio/identidad";

export { repoFuentesDeCliente, repoIdentidades } from "./identidad/datos/repositorios";

export { asegurarIdentidad } from "./identidad/datos/servicios";

export { RUTA_CLIENTE_360, rutaDeCliente360 } from "./cliente-360/ruta";
