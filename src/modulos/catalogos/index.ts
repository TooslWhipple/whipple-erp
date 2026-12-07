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
  semillaCategorias,
  semillaClientes,
  semillaProductos,
  semillaProveedores,
} from "./datos/semillas";
