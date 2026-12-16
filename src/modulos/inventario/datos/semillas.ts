import { semillaProductos, type Producto } from "@/modulos/catalogos";
import { semillaCuentasPorPagar } from "@/modulos/finanzas";
import { semillaProyectos, type Proyecto } from "@/modulos/proyectos";
import { redondearCentavos } from "@/nucleo/dinero";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import {
  IDS_SUCURSALES_DEMO,
  semillaSucursales,
  semillaUsuarios,
} from "@/nucleo/sesion/semilla";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  VENTANA_CONSUMO_DIAS,
  coberturaEnDias,
  coberturaPorSucursal,
} from "../dominio/cobertura";
import { existenciaDe, kardex } from "../dominio/existencias";
import { FAMILIAS, familiaDeProducto } from "../dominio/familias";
import type { Almacen, MovimientoInventario } from "../dominio/tipos";
import { PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL, SUCURSAL_MATRIZ } from "./demo";

/*
 * Semillas de inventario: la fuente única de lo recibido en las órdenes de
 * compra sembradas (decisión 9). Las entradas por recepción salen de las
 * cuentas por pagar con origen `ORDEN_COMPRA`; `compras` reconstruye sus
 * órdenes a partir de ellas y nunca al revés.
 */

const SEMILLA_INVENTARIO = 2026_06_06;
/** PRNG propio del consumo reciente: no altera la secuencia de los eventos originales. */
const SEMILLA_CONSUMO_RECIENTE = 2026_12_15;

/** Órdenes recibidas parcialmente: inventario siembra lo recibido y compras las órdenes. */
export const IDS_ORDENES_PARCIALES_SEMBRADAS: readonly string[] = [
  "oc-par-0001",
  "oc-par-0002",
  "oc-par-0003",
  "oc-par-0004",
];

/** Prefijo de los folios de orden de compra, que viajan como referencia de sus entradas. */
export const PREFIJO_FOLIO_ORDEN = "OC";

const SALIDAS_A_PROYECTO = 45;
const MOTIVOS_AUMENTO: readonly string[] = [
  "Sobrante en el conteo físico",
  "Devolución de obra sin registrar",
  "Corrección de captura",
];
const MOTIVOS_DISMINUCION: readonly string[] = [
  "Material dañado en almacén",
  "Faltante en el conteo físico",
  "Merma por manejo",
];

function idAlmacen(indice: number): string {
  return `alm-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, minuto: number): MomentoISO {
  const hora = 8 + Math.floor(minuto / 60);
  return `${fecha}T${String(hora).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}:00`;
}

/* ------------------------------------------------------------------ almacenes */

/** Primer proyecto en curso de la sucursal: el de su almacén de obra. */
function proyectoEnCurso(proyectos: readonly Proyecto[], sucursalId: string): Proyecto {
  const proyecto = proyectos.find(
    (p) => p.sucursalId === sucursalId && p.estado === "EN_CURSO",
  );
  if (!proyecto) {
    throw new Error(`La semilla de proyectos no trae uno en curso en ${sucursalId}.`);
  }
  return proyecto;
}

/**
 * Cuatro almacenes (decisión 10): uno general por sucursal y uno de obra por
 * sucursal, de un proyecto en curso de esa sucursal.
 */
export function semillaAlmacenes(hoy: FechaISO): Almacen[] {
  const sucursales = semillaSucursales(hoy);
  const proyectos = semillaProyectos(hoy);
  const alta = momento(sumarDias(hoy, -400), 0);
  const generales = IDS_SUCURSALES_DEMO.map((sucursalId): Omit<Almacen, "id"> => {
    const sucursal = sucursales.find((s) => s.id === sucursalId);
    if (!sucursal) {
      throw new Error(`La semilla de sucursales no trae ${sucursalId}.`);
    }
    return {
      sucursalId,
      clave: `ALM-${sucursal.codigo}-01`,
      nombre: `Almacén general ${sucursal.ciudad}`,
      ubicacion: `Bodega central, ${sucursal.ciudad}`,
      activo: true,
      creadoEn: alta,
      actualizadoEn: alta,
    };
  });
  const deObra = IDS_SUCURSALES_DEMO.map((sucursalId): Omit<Almacen, "id"> => {
    const sucursal = sucursales.find((s) => s.id === sucursalId);
    const proyecto = proyectoEnCurso(proyectos, sucursalId);
    return {
      sucursalId: proyecto.sucursalId,
      clave: `ALM-${sucursal?.codigo ?? "OBR"}-02`,
      nombre: `Almacén de obra ${proyecto.nombre}`,
      ubicacion: proyecto.ubicacion ?? `Obra ${proyecto.clave}`,
      proyectoId: proyecto.id,
      activo: true,
      creadoEn: alta,
      actualizadoEn: alta,
    };
  });
  return [...generales, ...deObra].map((almacen, i) => ({
    ...almacen,
    id: idAlmacen(i),
  }));
}

/* ------------------------------------------------------------------ movimientos */

/** Movimiento antes de tener id, momento de alta y referencia definitiva. */
type Borrador = Omit<MovimientoInventario, "id" | "creadoEn" | "actualizadoEn">;

/** Movimientos que dependen de la existencia al momento: se resuelven en orden de fecha. */
type Evento =
  | { clase: "FIJO"; fecha: FechaISO; movimientos: Borrador[] }
  | { clase: "SALIDA"; fecha: FechaISO; sucursalId: string }
  | { clase: "TRASPASO"; fecha: FechaISO; sucursalId: string }
  | {
      clase: "AJUSTE";
      fecha: FechaISO;
      sucursalId: string;
      aumento: boolean;
      motivo: string;
    };

interface Referencias {
  prng: Prng;
  productos: readonly Producto[];
  almacenes: readonly Almacen[];
  proyectos: readonly Proyecto[];
  usuarios: readonly Usuario[];
}

function almacenGeneral(almacenes: readonly Almacen[], sucursalId: string): Almacen {
  const almacen = almacenes.find((a) => a.sucursalId === sucursalId && !a.proyectoId);
  if (!almacen) {
    throw new Error(`La semilla no trae almacén general en ${sucursalId}.`);
  }
  return almacen;
}

function almacenDeObra(almacenes: readonly Almacen[], sucursalId: string): Almacen {
  const almacen = almacenes.find((a) => a.sucursalId === sucursalId && a.proyectoId);
  if (!almacen) {
    throw new Error(`La semilla no trae almacén de obra en ${sucursalId}.`);
  }
  return almacen;
}

/** Quien captura en la sucursal: el de compras y almacén, o el residente. */
export function capturistaDe(usuarios: readonly Usuario[], sucursalId: string): string {
  const propios = usuarios.filter((u) => u.sucursalId === sucursalId && u.activo);
  const elegido =
    propios.find((u) => u.rolId === "rol-compras") ??
    propios.find((u) => u.rolId === "rol-residente") ??
    propios[0];
  if (!elegido) {
    throw new Error(`La semilla de usuarios no trae a nadie en ${sucursalId}.`);
  }
  return elegido.id;
}

/**
 * Cantidad y costo de la última entrada de una recepción para que el total
 * cuadre al centavo: busca una cantidad cercana a la ideal que divida exacto el
 * remanente en centavos; si no hay, el costo unitario lleva más decimales.
 */
function cierreDeRecepcion(
  remanente: number,
  costoBase: number,
): { cantidad: number; costoUnitario: number } {
  const centavos = Math.round(remanente * 100);
  const ideal = Math.max(1, Math.round(remanente / costoBase));
  for (let delta = 0; delta <= ideal; delta++) {
    for (const cantidad of [ideal - delta, ideal + delta]) {
      if (
        cantidad >= 1 &&
        cantidad >= ideal / 2 &&
        cantidad <= ideal * 2 &&
        centavos % cantidad === 0
      ) {
        return { cantidad, costoUnitario: centavos / cantidad / 100 };
      }
    }
  }
  return { cantidad: ideal, costoUnitario: remanente / ideal };
}

/**
 * De 1 a 4 entradas cuya suma de cantidad por costo es el subtotal de la cuenta
 * al centavo (decisión 9): las primeras al costo del catálogo y la última
 * absorbe la diferencia con un costo mayor que cero.
 */
function entradasDeRecepcion(
  ref: Referencias,
  subtotal: number,
): { productoId: string; cantidad: number; costoUnitario: number }[] {
  const { prng } = ref;
  const elegidos = prng.barajar(ref.productos).slice(0, prng.entero(1, 4));
  const entradas: { productoId: string; cantidad: number; costoUnitario: number }[] = [];
  let acumulado = 0;
  for (const producto of elegidos.slice(0, -1)) {
    const parte = subtotal * (prng.entero(10, 25) / 100);
    const cantidad = Math.floor(parte / producto.costo);
    const importe = redondearCentavos(cantidad * producto.costo);
    if (cantidad < 1 || acumulado + importe > subtotal * 0.75) {
      continue;
    }
    entradas.push({ productoId: producto.id, cantidad, costoUnitario: producto.costo });
    acumulado = redondearCentavos(acumulado + importe);
  }
  const ultimo = elegidos[elegidos.length - 1];
  const remanente = redondearCentavos(subtotal - acumulado);
  entradas.push({ productoId: ultimo.id, ...cierreDeRecepcion(remanente, ultimo.costo) });
  return entradas;
}

/** Entradas de las órdenes recibidas por completo: una por cada cuenta `ORDEN_COMPRA`. */
function eventosDeCuentas(ref: Referencias, hoy: FechaISO): Evento[] {
  return semillaCuentasPorPagar(hoy)
    .filter((cuenta) => cuenta.origen === "ORDEN_COMPRA" && cuenta.origenId)
    .map((cuenta): Evento => {
      const almacen = almacenGeneral(ref.almacenes, cuenta.sucursalId);
      return {
        clase: "FIJO",
        fecha: cuenta.fechaEmision,
        movimientos: entradasDeRecepcion(ref, cuenta.subtotal).map(
          (entrada): Borrador => ({
            ...entrada,
            tipo: "ENTRADA",
            origen: "ORDEN_COMPRA",
            origenId: cuenta.origenId,
            sucursalId: cuenta.sucursalId,
            almacenId: almacen.id,
            fecha: cuenta.fechaEmision,
            referencia: "",
            ...(cuenta.proyectoId ? { proyectoId: cuenta.proyectoId } : {}),
            registradoPor: capturistaDe(ref.usuarios, cuenta.sucursalId),
          }),
        ),
      };
    });
}

/**
 * Lo ya recibido de las órdenes parciales: dos en el almacén general y dos en
 * el de obra, de 2 a 3 productos al costo del catálogo.
 */
function eventosDeParciales(ref: Referencias, hoy: FechaISO): Evento[] {
  const { prng } = ref;
  const dias = [18, 12, 15, 8];
  return IDS_ORDENES_PARCIALES_SEMBRADAS.map((ordenId, i): Evento => {
    const sucursalId = IDS_SUCURSALES_DEMO[i < 2 ? 0 : 1];
    const almacen =
      i % 2 === 0
        ? almacenGeneral(ref.almacenes, sucursalId)
        : almacenDeObra(ref.almacenes, sucursalId);
    const fecha = sumarDias(hoy, -dias[i]);
    const productos = prng.barajar(ref.productos).slice(0, prng.entero(2, 3));
    return {
      clase: "FIJO",
      fecha,
      movimientos: productos.map((producto): Borrador => ({
        tipo: "ENTRADA",
        origen: "ORDEN_COMPRA",
        origenId: ordenId,
        sucursalId,
        almacenId: almacen.id,
        productoId: producto.id,
        fecha,
        cantidad: Math.max(1, Math.round(prng.entero(3_000, 40_000) / producto.costo)),
        costoUnitario: producto.costo,
        referencia: "",
        ...(almacen.proyectoId ? { proyectoId: almacen.proyectoId } : {}),
        registradoPor: capturistaDe(ref.usuarios, sucursalId),
      })),
    };
  });
}

/** Salidas a proyecto, traspasos a obra y ajustes: se resuelven contra la existencia del día. */
function eventosDeOperacion(ref: Referencias, hoy: FechaISO): Evento[] {
  const { prng } = ref;
  const salidas = Array.from({ length: SALIDAS_A_PROYECTO }, (): Evento => ({
    clase: "SALIDA",
    fecha: sumarDias(hoy, -prng.entero(1, 150)),
    sucursalId: prng.elegir(IDS_SUCURSALES_DEMO),
  }));
  const traspasos = [0, 1, 2, 3].map((i): Evento => ({
    clase: "TRASPASO",
    fecha: sumarDias(hoy, -prng.entero(2, 30)),
    sucursalId: IDS_SUCURSALES_DEMO[i % 2],
  }));
  const ajustes = [0, 1, 2, 3, 4, 5].map((i): Evento => ({
    clase: "AJUSTE",
    fecha: sumarDias(hoy, -prng.entero(1, 60)),
    sucursalId: IDS_SUCURSALES_DEMO[i % 2],
    aumento: i < 3,
    motivo: i < 3 ? MOTIVOS_AUMENTO[i] : MOTIVOS_DISMINUCION[i - 3],
  }));
  return [...salidas, ...traspasos, ...ajustes];
}

/** Productos con existencia en el almacén según los movimientos ya resueltos. */
function conExistencia(
  movimientos: readonly MovimientoInventario[],
  almacenId: string,
  productos: readonly Producto[],
): { producto: Producto; cantidad: number; costoPromedio: number }[] {
  return productos
    .map((producto) => ({
      producto,
      ...existenciaDe(movimientos, producto.id, almacenId),
    }))
    .filter((existencia) => existencia.cantidad >= 2);
}

/** Una parte (15 % a 45 %) de la existencia, entera y de al menos una unidad. */
function parteDeExistencia(prng: Prng, cantidad: number): number {
  return Math.max(1, Math.floor(cantidad * (prng.entero(15, 45) / 100)));
}

/** Convierte un evento de operación en sus movimientos, contra lo que hay ese día. */
function resolverOperacion(
  ref: Referencias,
  evento: Exclude<Evento, { clase: "FIJO" }>,
  previos: readonly MovimientoInventario[],
): Borrador[] {
  const { prng } = ref;
  const general = almacenGeneral(ref.almacenes, evento.sucursalId);
  const disponibles = conExistencia(previos, general.id, ref.productos);
  const registradoPor = capturistaDe(ref.usuarios, evento.sucursalId);
  const base = {
    sucursalId: evento.sucursalId,
    fecha: evento.fecha,
    referencia: "",
    registradoPor,
  };

  if (evento.clase === "AJUSTE" && evento.aumento) {
    const producto = prng.elegir(ref.productos);
    const existencia = existenciaDe(previos, producto.id, general.id);
    return [
      {
        ...base,
        tipo: "ENTRADA",
        origen: "AJUSTE",
        productoId: producto.id,
        almacenId: general.id,
        cantidad: prng.entero(1, 6),
        costoUnitario:
          existencia.cantidad > 0 ? existencia.costoPromedio : producto.costo,
        motivo: evento.motivo,
      },
    ];
  }
  if (disponibles.length === 0) {
    return [];
  }
  const elegido = prng.elegir(disponibles);
  const cantidad = parteDeExistencia(prng, elegido.cantidad);
  const comun = {
    ...base,
    productoId: elegido.producto.id,
    cantidad,
    costoUnitario: elegido.costoPromedio,
  };

  if (evento.clase === "AJUSTE") {
    return [
      {
        ...comun,
        tipo: "SALIDA",
        origen: "AJUSTE",
        almacenId: general.id,
        cantidad: Math.min(cantidad, prng.entero(1, 3)),
        motivo: evento.motivo,
      },
    ];
  }
  if (evento.clase === "TRASPASO") {
    const obra = almacenDeObra(ref.almacenes, evento.sucursalId);
    return [
      {
        ...comun,
        tipo: "SALIDA",
        origen: "TRASPASO",
        almacenId: general.id,
        almacenContraparteId: obra.id,
      },
      {
        ...comun,
        tipo: "ENTRADA",
        origen: "TRASPASO",
        almacenId: obra.id,
        almacenContraparteId: general.id,
      },
    ];
  }
  const proyectos = ref.proyectos.filter(
    (p) => p.sucursalId === evento.sucursalId && p.estado === "EN_CURSO",
  );
  return [
    {
      ...comun,
      tipo: "SALIDA",
      origen: "MANUAL",
      almacenId: general.id,
      proyectoId: prng.elegir(proyectos).id,
    },
  ];
}

/** Prefijo del folio de referencia de un movimiento sin documento propio. */
function prefijoDeReferencia(movimiento: Borrador): string {
  if (movimiento.origen === "AJUSTE") return "AJU";
  if (movimiento.origen === "TRASPASO") return "TRA";
  return movimiento.tipo === "SALIDA" ? "SAL" : "ENT";
}

/**
 * Folios de las órdenes con entradas sembradas (`OC-AAAA-NNNN`, en orden de
 * fecha): viajan como referencia de sus entradas y `compras` los toma de ahí.
 */
function foliosDeOrdenes(eventos: readonly Evento[]): Map<string, string> {
  const folios = new Map<string, string>();
  const ordenes = eventos
    .flatMap((evento) => (evento.clase === "FIJO" ? evento.movimientos : []))
    .filter((m) => m.origenId !== undefined)
    .map((m) => ({ ordenId: m.origenId as string, fecha: m.fecha }));
  const unicas = [...new Map(ordenes.map((o) => [o.ordenId, o])).values()].sort((a, b) =>
    a.fecha === b.fecha
      ? a.ordenId.localeCompare(b.ordenId)
      : a.fecha.localeCompare(b.fecha),
  );
  for (const orden of unicas) {
    folios.set(
      orden.ordenId,
      siguienteFolio(
        PREFIJO_FOLIO_ORDEN,
        [...folios.values()],
        Number(orden.fecha.slice(0, 4)),
      ),
    );
  }
  return folios;
}

/* ------------------------------------------------------------------ consumo reciente */

/** Días hacia atrás en que cae el consumo reciente (decisión 21 del sub-plan 10). */
const DIAS_CONSUMO_RECIENTE = 60;
/** Cobertura a la que se lleva la familia que queda por reponer y la que queda por vigilar. */
const DIAS_OBJETIVO_REPONER = 5;
const DIAS_OBJETIVO_VIGILAR = 17;
/** Una familia es drenable si casi toda su existencia está en el almacén general y se puede tocar. */
const FRACCION_DRENABLE = 0.9;
/** Productos con consumo reciente por sucursal (de 6 a 10). */
const PRODUCTOS_CON_CONSUMO_RECIENTE = 8;
/** Parte de la existencia que consume un producto de una familia que sigue sana. */
const FRACCION_CONSUMO_LIGERO = 0.15;
/** Una familia que sigue sana no baja de estos días con el consumo ligero. */
const DIAS_MINIMOS_LIGERO = 40;

/** Piezas por sacar de un producto en los últimos 60 días. */
interface ConsumoPlaneado {
  producto: Producto;
  piezas: number;
}

/** Existencia de un producto en la sucursal fuera de su almacén general (obra). */
function existenciaFueraDelGeneral(
  movimientos: readonly MovimientoInventario[],
  almacenes: readonly Almacen[],
  sucursalId: string,
  productoId: string,
): number {
  return almacenes
    .filter((a) => a.sucursalId === sucursalId && a.proyectoId)
    .reduce((suma, a) => suma + existenciaDe(movimientos, productoId, a.id).cantidad, 0);
}

/**
 * Piezas que llevan una familia a `dias` de cobertura: con existencia E y
 * consumo C en la ventana, sacar Q deja (E − Q) · ventana / (C + Q) días.
 */
function piezasParaCobertura(existencia: number, consumo: number, dias: number): number {
  return Math.ceil(
    (VENTANA_CONSUMO_DIAS * existencia - dias * consumo) / (VENTANA_CONSUMO_DIAS + dias),
  );
}

/** Reparte `piezas` entre productos, a proporción de lo que tiene cada uno y sin pasarse. */
function repartir(
  disponibles: readonly { producto: Producto; existencia: number }[],
  piezas: number,
): ConsumoPlaneado[] {
  const total = disponibles.reduce((suma, d) => suma + d.existencia, 0);
  let restante = piezas;
  const plan = disponibles.map((d) => {
    const parte = Math.min(d.existencia, Math.floor((piezas * d.existencia) / total));
    restante -= parte;
    return { producto: d.producto, piezas: parte, existencia: d.existencia };
  });
  for (const renglon of [...plan].sort((a, b) => b.existencia - a.existencia)) {
    const extra = Math.min(restante, renglon.existencia - renglon.piezas);
    renglon.piezas += extra;
    restante -= extra;
  }
  return plan
    .filter((r) => r.piezas > 0)
    .map(({ producto, piezas: p }) => ({ producto, piezas: p }));
}

/**
 * Plan de consumo reciente de una sucursal (decisión 21): una familia queda por
 * reponer, con un producto agotado; otra queda por vigilar; y otros productos
 * de existencia baja consumen un poco sin dejar de estar sanos. No toca los
 * productos de las órdenes parciales (su tránsito ya cuenta) ni, en la Matriz,
 * los del proveedor del portal, que usan sus daños.
 */
function planDeConsumo(
  ref: Referencias,
  movimientos: readonly MovimientoInventario[],
  sucursalId: string,
  hoy: FechaISO,
): ConsumoPlaneado[] {
  const general = almacenGeneral(ref.almacenes, sucursalId);
  const protegidos = new Set([
    ...(sucursalId === SUCURSAL_MATRIZ ? PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL : []),
    ...movimientos
      .filter(
        (m) =>
          m.sucursalId === sucursalId &&
          m.origenId !== undefined &&
          IDS_ORDENES_PARCIALES_SEMBRADAS.includes(m.origenId),
      )
      .map((m) => m.productoId),
  ]);
  const productoPorId = new Map(ref.productos.map((p) => [p.id, p]));
  const filas = coberturaPorSucursal(movimientos, ref.productos, hoy).filter(
    (f) => f.sucursalId === sucursalId && productoPorId.has(f.productoId),
  );
  const familias = FAMILIAS.map((familia) => {
    const propias = filas.filter(
      (f) =>
        familiaDeProducto(productoPorId.get(f.productoId)?.descripcion ?? "") === familia,
    );
    const drenables = propias
      .filter((f) => !protegidos.has(f.productoId))
      .map((f) => ({
        producto: productoPorId.get(f.productoId) as Producto,
        existencia: existenciaDe(movimientos, f.productoId, general.id).cantidad,
      }))
      .filter((d) => d.existencia >= 1)
      .sort(
        (a, b) =>
          a.existencia - b.existencia || a.producto.id.localeCompare(b.producto.id),
      );
    return {
      familia,
      existencia: propias.reduce((suma, f) => suma + f.existencia, 0),
      consumo:
        propias.reduce((suma, f) => suma + f.consumoDiario, 0) * VENTANA_CONSUMO_DIAS,
      drenables,
    };
  }).filter((f) => f.existencia > 0);

  const candidatas = familias
    .filter(
      (f) =>
        f.drenables.length > 0 &&
        f.drenables.reduce((suma, d) => suma + d.existencia, 0) >=
          FRACCION_DRENABLE * f.existencia,
    )
    .sort((a, b) => a.existencia - b.existencia);
  const [porReponer, porVigilar] = candidatas;
  const plan: ConsumoPlaneado[] = [];
  if (porReponer) {
    // El producto con menos existencia (y sin existencia en obra) se agota.
    const agotado = porReponer.drenables.find(
      (d) =>
        existenciaFueraDelGeneral(
          movimientos,
          ref.almacenes,
          sucursalId,
          d.producto.id,
        ) === 0,
    );
    const piezas = piezasParaCobertura(
      porReponer.existencia,
      porReponer.consumo,
      DIAS_OBJETIVO_REPONER,
    );
    const resto = porReponer.drenables.filter((d) => d !== agotado);
    if (agotado) {
      plan.push({ producto: agotado.producto, piezas: Math.floor(agotado.existencia) });
    }
    plan.push(
      ...repartir(resto, piezas - (agotado ? Math.floor(agotado.existencia) : 0)),
    );
  }
  if (porVigilar) {
    plan.push(
      ...repartir(
        porVigilar.drenables,
        piezasParaCobertura(
          porVigilar.existencia,
          porVigilar.consumo,
          DIAS_OBJETIVO_VIGILAR,
        ),
      ),
    );
  }

  // Consumo ligero en otras familias, de la existencia más baja a la más alta.
  const tocadas = new Set([porReponer?.familia, porVigilar?.familia]);
  const ligeras = familias
    .filter((f) => !tocadas.has(f.familia))
    .flatMap((f) => f.drenables.map((d) => ({ ...d, familia: f })))
    .sort(
      (a, b) => a.existencia - b.existencia || a.producto.id.localeCompare(b.producto.id),
    );
  const consumoExtra = new Map<string, number>();
  for (const ligera of ligeras) {
    if (plan.length >= PRODUCTOS_CON_CONSUMO_RECIENTE) break;
    const piezas = Math.max(1, Math.floor(ligera.existencia * FRACCION_CONSUMO_LIGERO));
    const extra = (consumoExtra.get(ligera.familia.familia) ?? 0) + piezas;
    const dias = coberturaEnDias(
      ligera.familia.existencia - extra,
      (ligera.familia.consumo + extra) / VENTANA_CONSUMO_DIAS,
    );
    if (dias !== null && dias < DIAS_MINIMOS_LIGERO) continue;
    consumoExtra.set(ligera.familia.familia, extra);
    plan.push({ producto: ligera.producto, piezas });
  }
  return plan.filter((p) => p.piezas > 0);
}

/** Lo que se puede sacar el día `fecha` sin dejar el kárdex en negativo de ahí en adelante. */
function disponibleDesde(
  movimientos: readonly MovimientoInventario[],
  productoId: string,
  almacenId: string,
  fecha: FechaISO,
): { cantidad: number; costoPromedio: number } {
  const renglones = kardex(movimientos, productoId, almacenId);
  const desde = renglones.filter((r) => r.movimiento.fecha >= fecha);
  const previo = renglones.filter((r) => r.movimiento.fecha < fecha).at(-1);
  const saldos = [previo?.saldo ?? 0, ...desde.map((r) => r.saldo)];
  const delDia = renglones.filter((r) => r.movimiento.fecha <= fecha).at(-1);
  return {
    cantidad: Math.max(0, Math.floor(Math.min(...saldos))),
    costoPromedio: delDia?.costoPromedio ?? 0,
  };
}

/**
 * Salidas a proyecto de los últimos 60 días que dejan celdas por reponer, por
 * vigilar y sanas (decisión 21). Van después de los eventos originales, con su
 * propio PRNG, así esos movimientos no cambian. Cada salida se acota al saldo
 * mínimo del kárdex desde su fecha y sale al costo promedio de ese día; lo que
 * no cabe pasa a la siguiente.
 */
function consumoReciente(
  ref: Referencias,
  originales: readonly MovimientoInventario[],
  hoy: FechaISO,
): Borrador[] {
  const prng = crearPrng(SEMILLA_CONSUMO_RECIENTE);
  const borradores: Borrador[] = [];
  const conNuevos = (): MovimientoInventario[] => [
    ...originales,
    ...borradores.map((b, i) => ({
      ...b,
      id: `nuevo-${i}`,
      creadoEn: `${b.fecha}T23:59:00`,
      actualizadoEn: `${b.fecha}T23:59:00`,
    })),
  ];
  for (const sucursalId of IDS_SUCURSALES_DEMO) {
    const general = almacenGeneral(ref.almacenes, sucursalId);
    const proyectos = ref.proyectos.filter(
      (p) => p.sucursalId === sucursalId && p.estado === "EN_CURSO",
    );
    const registradoPor = capturistaDe(ref.usuarios, sucursalId);
    for (const { producto, piezas } of planDeConsumo(ref, originales, sucursalId, hoy)) {
      // Después de la última entrada del producto, para que su existencia ya esté ahí.
      const ultimaEntrada = originales
        .filter(
          (m) =>
            m.productoId === producto.id &&
            m.almacenId === general.id &&
            m.tipo === "ENTRADA",
        )
        .reduce<FechaISO>((ultima, m) => (m.fecha > ultima ? m.fecha : ultima), "");
      const desde = Math.min(
        DIAS_CONSUMO_RECIENTE,
        Math.max(
          1,
          ultimaEntrada ? diasEntre(ultimaEntrada, hoy) : DIAS_CONSUMO_RECIENTE,
        ),
      );
      const veces = Math.min(piezas, prng.entero(2, 3));
      const fechas = [
        ...new Set(
          Array.from({ length: veces }, () => sumarDias(hoy, -prng.entero(1, desde))),
        ),
      ].sort();
      let pendiente = piezas;
      fechas.forEach((fecha, i) => {
        const ultima = i === fechas.length - 1;
        const deseada = ultima
          ? pendiente
          : Math.max(1, Math.round(pendiente / (fechas.length - i)));
        const disponible = disponibleDesde(conNuevos(), producto.id, general.id, fecha);
        const cantidad = Math.min(deseada, disponible.cantidad);
        if (cantidad < 1) return;
        pendiente -= cantidad;
        borradores.push({
          tipo: "SALIDA",
          origen: "MANUAL",
          sucursalId,
          almacenId: general.id,
          productoId: producto.id,
          fecha,
          cantidad,
          costoUnitario: disponible.costoPromedio,
          referencia: "",
          proyectoId: prng.elegir(proyectos).id,
          registradoPor,
        });
      });
    }
  }
  return borradores.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/**
 * Movimientos sembrados: las entradas por recepción de las órdenes sembradas,
 * salidas a proyecto, 6 ajustes y 4 traspasos (decisión 10), resueltos en
 * orden de fecha para que ninguna salida deje el kárdex en negativo; al final,
 * el consumo reciente de la cobertura (sub-plan 10, decisión 21).
 */
export function semillaMovimientos(hoy: FechaISO): MovimientoInventario[] {
  const ref: Referencias = {
    prng: crearPrng(SEMILLA_INVENTARIO),
    productos: semillaProductos(hoy).filter(
      (p) => p.inventariable && p.activo && p.moneda === "MXN" && p.costo > 0,
    ),
    almacenes: semillaAlmacenes(hoy),
    proyectos: semillaProyectos(hoy),
    usuarios: semillaUsuarios(hoy),
  };
  const eventos = [
    ...eventosDeCuentas(ref, hoy),
    ...eventosDeParciales(ref, hoy),
    ...eventosDeOperacion(ref, hoy),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const folios = foliosDeOrdenes(eventos);

  const resueltos: MovimientoInventario[] = [];
  const minutosPorDia = new Map<FechaISO, number>();
  const registrar = (fecha: FechaISO, borradores: readonly Borrador[]) => {
    const minuto = minutosPorDia.get(fecha) ?? 0;
    minutosPorDia.set(fecha, minuto + borradores.length);
    const anio = Number(fecha.slice(0, 4));
    // Las dos mitades de un traspaso comparten la referencia.
    const referencia = borradores[0].origenId
      ? (folios.get(borradores[0].origenId) ?? "")
      : siguienteFolio(
          prefijoDeReferencia(borradores[0]),
          resueltos.map((m) => m.referencia),
          anio,
        );
    borradores.forEach((borrador, i) => {
      const alta = momento(fecha, minuto + i);
      resueltos.push({
        ...borrador,
        referencia,
        id: `minv-${String(resueltos.length + 1).padStart(4, "0")}`,
        creadoEn: alta,
        actualizadoEn: alta,
      });
    });
  };
  for (const evento of eventos) {
    const borradores =
      evento.clase === "FIJO"
        ? evento.movimientos
        : resolverOperacion(ref, evento, resueltos);
    if (borradores.length > 0) {
      registrar(evento.fecha, borradores);
    }
  }
  for (const salida of consumoReciente(ref, [...resueltos], hoy)) {
    registrar(salida.fecha, [salida]);
  }
  return resueltos;
}
