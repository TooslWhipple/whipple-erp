import {
  semillaProductos,
  semillaProveedores,
  type Producto,
  type Proveedor,
} from "@/modulos/catalogos";
import { semillaCuentasPorPagar } from "@/modulos/finanzas";
import {
  IDS_ORDENES_PARCIALES_SEMBRADAS,
  PREFIJO_FOLIO_ORDEN,
  semillaAlmacenes,
  semillaMovimientos,
  type Almacen,
  type MovimientoInventario,
} from "@/modulos/inventario";
import { semillaProyectos, type Proyecto } from "@/modulos/proyectos";
import { sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { ivaDeSubtotal, totalesDeOrden } from "../dominio/compras";
import type {
  EstadoRequisicion,
  OrdenCompra,
  PartidaOrden,
  PartidaRequisicion,
  Recepcion,
  Requisicion,
  TransicionRequisicion,
} from "../dominio/tipos";

/*
 * Semillas de compras (decisiones 9 y 10). Las órdenes con recepciones se
 * reconstruyen de las cuentas por pagar `ORDEN_COMPRA` de finanzas y de las
 * entradas que siembra inventario (la fuente única de lo recibido): se copian
 * cantidad, costo, almacén, fecha y folio sin ajustar nada. Aparte, 6 órdenes
 * emitidas desde requisiciones ordenadas y 18 requisiciones en todos los estados.
 */

const SEMILLA_COMPRAS = 2026_06_16;

/** Estados de las 18 requisiciones sembradas; las 6 ordenadas dan las 6 órdenes emitidas. */
const ESTADOS_SEMBRADOS: readonly EstadoRequisicion[] = [
  "BORRADOR",
  "BORRADOR",
  "BORRADOR",
  "SOLICITADA",
  "SOLICITADA",
  "SOLICITADA",
  "SOLICITADA",
  "APROBADA",
  "APROBADA",
  "APROBADA",
  "RECHAZADA",
  "RECHAZADA",
  "ORDENADA",
  "ORDENADA",
  "ORDENADA",
  "ORDENADA",
  "ORDENADA",
  "ORDENADA",
];

/** Días atrás de la fecha de la requisición, según su estado. */
const ANTIGUEDAD: Record<EstadoRequisicion, [number, number]> = {
  BORRADOR: [0, 4],
  SOLICITADA: [1, 12],
  APROBADA: [3, 16],
  RECHAZADA: [6, 30],
  ORDENADA: [12, 40],
};

const PARTIDAS_LIBRES: readonly Omit<PartidaRequisicion, "cantidad">[] = [
  { descripcion: "Señalética de seguridad para obra", unidad: "PZA" },
  { descripcion: "Malla sombra para fachada", unidad: "M2" },
  { descripcion: "Botiquín de primeros auxilios industrial", unidad: "PZA" },
];

const MOTIVOS_RECHAZO: readonly string[] = [
  "Ya hay material suficiente en el almacén de obra.",
  "Fuera del presupuesto de materiales del proyecto.",
];

const DIRECTOR = "usr-001";

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/** Quien opera compras en la sucursal: el de compras y almacén, o el residente. */
function compradorDe(usuarios: readonly Usuario[], sucursalId: string): string {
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

/** Quien pide material: residentes y gente de obra o compras de la sucursal. */
function solicitantesDe(usuarios: readonly Usuario[], sucursalId: string): string[] {
  const roles = new Set(["rol-residente", "rol-control-obra", "rol-compras"]);
  return usuarios
    .filter((u) => u.sucursalId === sucursalId && u.activo && roles.has(u.rolId))
    .map((u) => u.id);
}

interface Referencias {
  prng: Prng;
  productos: readonly Producto[];
  porProducto: ReadonlyMap<string, Producto>;
  proveedores: readonly Proveedor[];
  almacenes: readonly Almacen[];
  proyectos: readonly Proyecto[];
  usuarios: readonly Usuario[];
}

function partidaDeEntrada(
  ref: Referencias,
  entrada: MovimientoInventario,
  indice: number,
  cantidad: number,
): PartidaOrden {
  const producto = ref.porProducto.get(entrada.productoId);
  if (!producto) {
    throw new Error(`La semilla de productos no trae ${entrada.productoId}.`);
  }
  return {
    id: `p${indice + 1}`,
    productoId: producto.id,
    descripcion: producto.descripcion,
    unidad: producto.unidad,
    cantidad,
    costoUnitario: entrada.costoUnitario,
    cantidadRecibida: entrada.cantidad,
  };
}

function recepcionDe(
  id: string,
  orden: OrdenCompra,
  entradas: readonly MovimientoInventario[],
): Recepcion {
  return {
    id,
    ordenId: orden.id,
    almacenId: entradas[0].almacenId,
    fecha: entradas[0].fecha,
    lineas: orden.partidas.map((p) => ({
      partidaId: p.id,
      cantidad: p.cantidadRecibida,
    })),
    recibidoPor: entradas[0].registradoPor,
    sucursalId: orden.sucursalId,
    creadoEn: entradas[0].creadoEn,
    actualizadoEn: entradas[0].creadoEn,
  };
}

/* ------------------------------------------------------------------ requisiciones */

function requisicionesSembradas(ref: Referencias, hoy: FechaISO): Requisicion[] {
  const { prng } = ref;
  const borradores = ESTADOS_SEMBRADOS.map((estado, i) => {
    const sucursalId = IDS_SUCURSALES_DEMO[i % 2];
    // Algunas solicitadas o aprobadas quedan vencidas respecto a su fecha requerida.
    const vencida = (estado === "SOLICITADA" || estado === "APROBADA") && i % 3 === 0;
    const [minimo, maximo] = vencida ? [6, 14] : ANTIGUEDAD[estado];
    const fecha = sumarDias(hoy, -prng.entero(minimo, maximo));
    const fechaRequerida = sumarDias(
      fecha,
      vencida ? prng.entero(1, 4) : prng.entero(7, 25),
    );
    const proyectos = ref.proyectos.filter(
      (p) => p.sucursalId === sucursalId && p.estado === "EN_CURSO",
    );
    const proyecto =
      estado === "ORDENADA" || prng.prob(0.8) ? prng.elegir(proyectos) : undefined;
    const productos = prng.barajar(ref.productos).slice(0, prng.entero(1, 4));
    const partidas: PartidaRequisicion[] = productos.map((producto) => ({
      productoId: producto.id,
      descripcion: producto.descripcion,
      unidad: producto.unidad,
      cantidad: Math.max(1, Math.round(prng.entero(2_000, 30_000) / producto.costo)),
    }));
    if (estado !== "ORDENADA" && prng.prob(0.3)) {
      partidas.push({ ...prng.elegir(PARTIDAS_LIBRES), cantidad: prng.entero(2, 20) });
    }
    return {
      estado,
      sucursalId,
      fecha,
      fechaRequerida,
      proyectoId: proyecto?.id,
      solicitanteId: prng.elegir(solicitantesDe(ref.usuarios, sucursalId)),
      partidas,
      indice: i,
    };
  });

  const folios: string[] = [];
  return [...borradores]
    .sort((a, b) =>
      a.fecha === b.fecha ? a.indice - b.indice : a.fecha.localeCompare(b.fecha),
    )
    .map((b, i) => {
      const folio = siguienteFolio("REQ", folios, Number(b.fecha.slice(0, 4)));
      folios.push(folio);
      const transiciones: TransicionRequisicion[] = [];
      const agregar = (
        accion: TransicionRequisicion["accion"],
        estado: EstadoRequisicion,
        dias: number,
        usuarioId: string,
      ) =>
        transiciones.push({
          accion,
          estado,
          momento: momento(
            minFecha(sumarDias(b.fecha, dias), hoy),
            `1${transiciones.length + 1}:00:00`,
          ),
          usuarioId,
        });
      if (b.estado !== "BORRADOR") agregar("SOLICITAR", "SOLICITADA", 0, b.solicitanteId);
      if (b.estado === "APROBADA" || b.estado === "ORDENADA")
        agregar("APROBAR", "APROBADA", 1, DIRECTOR);
      if (b.estado === "RECHAZADA") agregar("RECHAZAR", "RECHAZADA", 1, DIRECTOR);
      if (b.estado === "ORDENADA")
        agregar("ORDENAR", "ORDENADA", 2, compradorDe(ref.usuarios, b.sucursalId));
      return {
        id: idDe("req", i),
        folio,
        solicitanteId: b.solicitanteId,
        ...(b.proyectoId ? { proyectoId: b.proyectoId } : {}),
        fecha: b.fecha,
        fechaRequerida: b.fechaRequerida,
        partidas: b.partidas,
        estado: b.estado,
        ...(b.estado === "RECHAZADA"
          ? { motivoRechazo: MOTIVOS_RECHAZO[b.indice % 2] }
          : {}),
        transiciones,
        sucursalId: b.sucursalId,
        creadoEn: momento(b.fecha, "09:00:00"),
        actualizadoEn: transiciones.at(-1)?.momento ?? momento(b.fecha, "09:00:00"),
      };
    });
}

function minFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

/* ------------------------------------------------------------------ armado */

interface DatosSemilla {
  requisiciones: Requisicion[];
  ordenes: OrdenCompra[];
  recepciones: Recepcion[];
}

function construir(hoy: FechaISO): DatosSemilla {
  const productos = semillaProductos(hoy).filter(
    (p) => p.inventariable && p.activo && p.moneda === "MXN" && p.costo > 0,
  );
  const ref: Referencias = {
    prng: crearPrng(SEMILLA_COMPRAS),
    productos,
    porProducto: new Map(semillaProductos(hoy).map((p) => [p.id, p])),
    proveedores: semillaProveedores(hoy).filter((p) => p.activo && !p.esContratista),
    almacenes: semillaAlmacenes(hoy),
    proyectos: semillaProyectos(hoy),
    usuarios: semillaUsuarios(hoy),
  };
  const entradas = semillaMovimientos(hoy).filter(
    (m) => m.origen === "ORDEN_COMPRA" && m.tipo === "ENTRADA",
  );
  const entradasDe = (ordenId: string) => entradas.filter((m) => m.origenId === ordenId);
  const ordenes: OrdenCompra[] = [];
  const recepciones: Recepcion[] = [];

  // Recibidas por completo: una por cada cuenta por pagar de orden de compra (decisión 9).
  for (const cuenta of semillaCuentasPorPagar(hoy)) {
    if (cuenta.origen !== "ORDEN_COMPRA" || !cuenta.origenId) {
      continue;
    }
    const propias = entradasDe(cuenta.origenId);
    if (propias.length === 0) {
      throw new Error(`Inventario no sembró entradas para la orden ${cuenta.origenId}.`);
    }
    const orden: OrdenCompra = {
      id: cuenta.origenId,
      folio: propias[0].referencia,
      proveedorId: cuenta.proveedorId,
      almacenId: propias[0].almacenId,
      ...(cuenta.proyectoId ? { proyectoId: cuenta.proyectoId } : {}),
      fecha: cuenta.fechaEmision,
      fechaEntrega: cuenta.fechaEmision,
      partidas: propias.map((entrada, i) =>
        partidaDeEntrada(ref, entrada, i, entrada.cantidad),
      ),
      iva: cuenta.iva,
      cuentaPorPagarId: cuenta.id,
      cancelada: false,
      emitidaPor: propias[0].registradoPor,
      sucursalId: cuenta.sucursalId,
      creadoEn: momento(cuenta.fechaEmision, "08:00:00"),
      actualizadoEn: propias[0].creadoEn,
    };
    ordenes.push(orden);
    recepciones.push(recepcionDe(idDe("rec", recepciones.length), orden, propias));
  }

  // Recibidas parcialmente: se pidió más de lo que inventario sembró como recibido.
  for (const ordenId of IDS_ORDENES_PARCIALES_SEMBRADAS) {
    const propias = entradasDe(ordenId);
    if (propias.length === 0) {
      throw new Error(`Inventario no sembró entradas para la orden ${ordenId}.`);
    }
    const partidas = propias.map((entrada, i) =>
      partidaDeEntrada(
        ref,
        entrada,
        i,
        entrada.cantidad +
          Math.max(1, Math.ceil(entrada.cantidad * (ref.prng.entero(30, 100) / 100))),
      ),
    );
    const subtotal = totalesDeOrden({ partidas, iva: 0 }).subtotal;
    const almacen = ref.almacenes.find((a) => a.id === propias[0].almacenId);
    const orden: OrdenCompra = {
      id: ordenId,
      folio: propias[0].referencia,
      proveedorId: ref.prng.elegir(ref.proveedores).id,
      almacenId: propias[0].almacenId,
      ...(almacen?.proyectoId ? { proyectoId: almacen.proyectoId } : {}),
      fecha: propias[0].fecha,
      fechaEntrega: sumarDias(propias[0].fecha, ref.prng.entero(10, 20)),
      partidas,
      iva: ivaDeSubtotal(subtotal),
      cancelada: false,
      emitidaPor: propias[0].registradoPor,
      sucursalId: propias[0].sucursalId,
      creadoEn: momento(propias[0].fecha, "08:00:00"),
      actualizadoEn: propias[0].creadoEn,
    };
    ordenes.push(orden);
    recepciones.push(recepcionDe(idDe("rec", recepciones.length), orden, propias));
  }

  // Emitidas, sin recepciones: las de las requisiciones ordenadas.
  const requisiciones = requisicionesSembradas(ref, hoy);
  let emitidas = 0;
  const conOrden = requisiciones.map((requisicion): Requisicion => {
    if (requisicion.estado !== "ORDENADA") {
      return requisicion;
    }
    const id = `oc-emi-${String(++emitidas).padStart(4, "0")}`;
    const fecha = sumarDias(requisicion.fecha, 2);
    const deObra = ref.almacenes.find(
      (a) => a.proyectoId !== undefined && a.proyectoId === requisicion.proyectoId,
    );
    const general = ref.almacenes.find(
      (a) => a.sucursalId === requisicion.sucursalId && !a.proyectoId,
    );
    const almacen = deObra ?? general;
    if (!almacen) {
      throw new Error(
        `La requisición ordenada ${requisicion.folio} no tiene almacén de obra ni general en su sucursal.`,
      );
    }
    const partidas = requisicion.partidas.map((p, i): PartidaOrden => {
      const producto = p.productoId ? ref.porProducto.get(p.productoId) : undefined;
      if (!producto) {
        throw new Error(
          `La requisición ordenada ${requisicion.folio} trae una partida sin producto.`,
        );
      }
      return {
        ...p,
        id: `p${i + 1}`,
        costoUnitario: producto.costo,
        cantidadRecibida: 0,
      };
    });
    const subtotal = totalesDeOrden({ partidas, iva: 0 }).subtotal;
    ordenes.push({
      id,
      folio: siguienteFolio(
        PREFIJO_FOLIO_ORDEN,
        ordenes.map((o) => o.folio),
        Number(fecha.slice(0, 4)),
      ),
      proveedorId: ref.prng.elegir(ref.proveedores).id,
      almacenId: almacen.id,
      ...(requisicion.proyectoId ? { proyectoId: requisicion.proyectoId } : {}),
      requisicionId: requisicion.id,
      fecha,
      fechaEntrega: sumarDias(fecha, ref.prng.entero(7, 20)),
      partidas,
      iva: ivaDeSubtotal(subtotal),
      cancelada: false,
      emitidaPor: compradorDe(ref.usuarios, requisicion.sucursalId),
      sucursalId: requisicion.sucursalId,
      creadoEn: momento(fecha, "12:00:00"),
      actualizadoEn: momento(fecha, "12:00:00"),
    });
    return { ...requisicion, ordenId: id };
  });

  return { requisiciones: conOrden, ordenes, recepciones };
}

let cache: { hoy: FechaISO; datos: DatosSemilla } | undefined;

/** Las tres colecciones salen del mismo armado; se reutiliza mientras no cambie la fecha. */
function datosDe(hoy: FechaISO): DatosSemilla {
  if (cache?.hoy !== hoy) {
    cache = { hoy, datos: construir(hoy) };
  }
  return cache.datos;
}

/* Cada exportación entrega copias profundas: quien las guarda no toca la caché. */

export function semillaRequisiciones(hoy: FechaISO): Requisicion[] {
  return structuredClone(datosDe(hoy).requisiciones);
}

export function semillaOrdenesCompra(hoy: FechaISO): OrdenCompra[] {
  return structuredClone(datosDe(hoy).ordenes);
}

export function semillaRecepciones(hoy: FechaISO): Recepcion[] {
  return structuredClone(datosDe(hoy).recepciones);
}
