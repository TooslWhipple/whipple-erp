import type { SerieGrafica } from "@/components/shared";
import type {
  Almacen as AlmacenInventario,
  MovimientoInventario,
} from "@/modulos/inventario";
import type { Categoria, Cliente, Producto, Proveedor } from "@/modulos/catalogos";
import type { OrdenCompra } from "@/modulos/compras";
import type { CuentaPorCobrar, CuentaPorPagar, Pago } from "@/modulos/finanzas";
import type { ContratoRenta, Local, Plaza } from "@/modulos/inmuebles";
import type { ContratoObra, CorteSemanal, Estimacion } from "@/modulos/obra";
import type { Proyecto } from "@/modulos/proyectos";
import type { FacturaVenta, Pedido, VentaHistorica } from "@/modulos/ventas";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

/*
 * Forma de un reporte (decisión 11 del sub-plan): de un referente externo se toma solo la
 * idea del catálogo declarativo; la gráfica tiene la forma de las propiedades
 * de `GraficaBarras` para admitir más de una serie.
 */

/** Periodo del reporte, inclusivo en los dos extremos. */
export interface FiltroReporte {
  desde: FechaISO;
  hasta: FechaISO;
}

/** Cómo se muestra (y se exporta) el valor de una columna o de un eje. */
export type TipoValor = "texto" | "numero" | "moneda" | "porcentaje";

export interface ColumnaReporte {
  clave: string;
  etiqueta: string;
  tipo: TipoValor;
}

/** Una celda; `null` es "sin dato" (se pinta "—" y se exporta vacía). */
export type CeldaReporte = string | number | null;

export type FilaReporte = Record<string, CeldaReporte>;

export interface TablaReporte {
  columnas: ColumnaReporte[];
  filas: FilaReporte[];
}

/** Las mismas propiedades de `GraficaBarras` más el formato de su eje de valores. */
export interface GraficaReporte {
  datos: Record<string, string | number>[];
  claveX: string;
  series: SerieGrafica[];
  formato: Exclude<TipoValor, "texto">;
  horizontal?: boolean;
}

/** Cifra de la franja de indicadores del reporte. */
export interface IndicadorReporte {
  etiqueta: string;
  valor: number;
  tipo: Exclude<TipoValor, "texto">;
}

export interface ResultadoReporte {
  indicadores: IndicadorReporte[];
  grafica: GraficaReporte;
  tabla: TablaReporte;
}

/** Colecciones que puede pedir un reporte; se cargan solo las que declara. */
export interface ColeccionesReporte {
  cobrar: CuentaPorCobrar[];
  pagar: CuentaPorPagar[];
  pagos: Pago[];
  proyectos: Proyecto[];
  categorias: Categoria[];
  contratos: ContratoObra[];
  cortes: CorteSemanal[];
  estimaciones: Estimacion[];
  facturas: FacturaVenta[];
  historicas: VentaHistorica[];
  pedidos: Pedido[];
  ordenes: OrdenCompra[];
  movimientos: MovimientoInventario[];
  productos: Producto[];
  almacenes: AlmacenInventario[];
  plazas: Plaza[];
  locales: Local[];
  contratosDeRenta: ContratoRenta[];
}

export type ClaveColeccion = keyof ColeccionesReporte;

/** Todo lo que recibe el cálculo de un reporte: las colecciones, los nombres y la fecha. */
export interface DatosReporte extends ColeccionesReporte {
  clientes: Cliente[];
  proveedores: Proveedor[];
  usuarios: Usuario[];
  hoy: FechaISO;
}

export type IdReporte =
  | "antiguedad-cobrar"
  | "pagar-por-proveedor"
  | "flujo-mensual"
  | "avance-proyectos"
  | "resultado-por-proyecto"
  | "ventas-por-vendedor"
  | "ventas-por-cliente"
  | "pedidos-sin-facturar"
  | "compras-por-proveedor"
  | "existencias-valorizadas"
  | "ocupacion-semanal-plazas";

/** Grupo de la lista de reportes: el módulo del que sale. */
export type GrupoReporte = Extract<
  IdModulo,
  "finanzas" | "obra" | "contabilidad" | "ventas" | "compras" | "inventario" | "inmuebles"
>;

export interface DefinicionReporte {
  id: IdReporte;
  grupo: GrupoReporte;
  /** Módulos que deben estar encendidos para listarlo. */
  modulos: readonly IdModulo[];
  /** Solución que además debe estar prendida, si sus cifras no bastan con el módulo. */
  solucion?: IdSolucion;
  /** Permiso `ver` de su pantalla de origen (contrato C3). */
  permiso: string;
  /** Pantalla de origen de sus cifras, para ir a ella desde un reporte vacío. */
  origen: { ruta: string; pantalla: string };
  titulo: string;
  descripcion: string;
  /** Si se filtra por periodo; si no, es una foto a hoy. */
  usaPeriodo: boolean;
  /** Colecciones que necesita su cálculo, además de los nombres. */
  necesita: readonly ClaveColeccion[];
  calcular: (datos: DatosReporte, filtro: FiltroReporte) => ResultadoReporte;
}
