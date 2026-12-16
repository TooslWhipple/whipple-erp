import { semillaProductos, semillaProveedores, type Producto } from "@/modulos/catalogos";
import { redondearCentavos } from "@/nucleo/dinero";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { PREFIJO_FOLIO_DANO, exigeProveedor } from "../dominio/danos";
import { existencias } from "../dominio/existencias";
import type {
  DanoDeMercancia,
  DisposicionDano,
  EstatusDano,
  TipoDano,
} from "../dominio/tipos";
import {
  PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL,
  PROVEEDOR_DEL_PORTAL,
  SUCURSAL_GUADALAJARA,
  SUCURSAL_MATRIZ,
} from "./demo";
import { capturistaDe, semillaAlmacenes, semillaMovimientos } from "./semillas";

/*
 * Semilla de mercancía dañada (decisiones 20 y 22): unos 40 daños de las dos
 * sucursales, en los cuatro estatus, deterministas y relativos a hoy. Producto
 * y almacén salen de lo que ya tiene existencia; los finalizados solo son
 * reparaciones (una devolución o una liquidación finalizada exigiría una baja
 * en el kárdex). Sin fotos: la galería arranca vacía (decisión 7). No importa
 * `compras` (decisión 6): la lista de proveedores con órdenes sembradas es fija
 * y su prueba la contrasta con la semilla de compras.
 */

const SEMILLA_DANOS = 2026_12_10;

/** Proveedores no contratistas con órdenes sembradas, además del del portal. */
export const PROVEEDORES_CON_ORDENES_SEMBRADAS: readonly string[] = [
  "prov-0002",
  "prov-0006",
  "prov-0007",
  "prov-0012",
  "prov-0014",
  "prov-0016",
  "prov-0018",
];

/** Cuántos daños de cada estatus, además de los del proveedor del portal. */
const POR_ESTATUS: Readonly<Record<EstatusDano, number>> = {
  POR_REALIZAR: 11,
  REALIZANDO: 9,
  FINALIZADA: 9,
  CANCELADA: 7,
};

/** Los cinco tipos que se siembran. */
const TIPOS_SEMBRADOS: readonly TipoDano[] = [
  "ROTO",
  "NO_FUNCIONA",
  "RAYON",
  "GOLPEADO",
  "HUMEDAD",
];

const DESCRIPCIONES: Readonly<Record<TipoDano, readonly string[]>> = {
  ROTO: ["Llegó roto de la paletización", "Se rompió en la maniobra de descarga"],
  NO_FUNCIONA: [
    "No enciende al probarlo en almacén",
    "Falla al probarlo con el instalador",
  ],
  RAYON: ["Rayones profundos en la cara visible", "Raspado en el empaque y la pieza"],
  GOLPEADO: ["Golpeado por el montacargas", "Llegó abollado de origen"],
  HUMEDAD: [
    "Se mojó con la lluvia en el patio",
    "Empaque con humedad y la pieza manchada",
  ],
  FALTANTE: ["Faltan piezas en el empaque"],
};

const MOTIVOS_CANCELACION: readonly string[] = [
  "Se registró dos veces",
  "Al revisarlo la pieza estaba bien",
  "Era de otro almacén; se registró allá",
];

const DISPOSICIONES_EVALUADAS: readonly DisposicionDano[] = [
  "REPARACION_INTERNA",
  "REPARACION_PROVEEDOR",
  "VENTA_DE_LIQUIDACION",
  "DEVOLUCION_A_PROVEEDOR",
];

/** Lo que se decide de un daño antes de darle producto, fechas y folio. */
interface Plan {
  sucursalId: string;
  estatus: EstatusDano;
  disposicion: DisposicionDano;
  proveedorId?: string;
  /** Si no, cualquiera con existencia en la sucursal. */
  productos?: readonly string[];
  descontado: boolean;
}

/**
 * Los daños del proveedor del portal (decisión 22 y C7): en las dos
 * sucursales, uno con cargo pendiente y uno con cargo descontado.
 */
const PLANES_DEL_PORTAL: readonly Plan[] = [
  {
    sucursalId: SUCURSAL_MATRIZ,
    estatus: "REALIZANDO",
    disposicion: "DEVOLUCION_A_PROVEEDOR",
    proveedorId: PROVEEDOR_DEL_PORTAL,
    productos: PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL,
    descontado: false,
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    estatus: "FINALIZADA",
    disposicion: "REPARACION_PROVEEDOR",
    proveedorId: PROVEEDOR_DEL_PORTAL,
    productos: PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL,
    descontado: true,
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    estatus: "POR_REALIZAR",
    disposicion: "DEVOLUCION_A_PROVEEDOR",
    proveedorId: PROVEEDOR_DEL_PORTAL,
    productos: PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL,
    descontado: true,
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    estatus: "POR_REALIZAR",
    disposicion: "PENDIENTE_DE_EVALUAR",
    proveedorId: PROVEEDOR_DEL_PORTAL,
    productos: PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL,
    descontado: false,
  },
];

/** Disposición posible en cada estatus sembrado (decisión 22). */
function disposicionPara(prng: Prng, estatus: EstatusDano): DisposicionDano {
  switch (estatus) {
    case "POR_REALIZAR":
      return prng.prob(0.6)
        ? "PENDIENTE_DE_EVALUAR"
        : prng.elegir(DISPOSICIONES_EVALUADAS);
    case "FINALIZADA":
      return prng.elegir(["REPARACION_INTERNA", "REPARACION_PROVEEDOR"] as const);
    case "REALIZANDO":
      return prng.elegir(DISPOSICIONES_EVALUADAS);
    case "CANCELADA":
      return prng.prob(0.3)
        ? "PENDIENTE_DE_EVALUAR"
        : prng.elegir(DISPOSICIONES_EVALUADAS);
  }
}

/** Los planes de todos los daños: los del portal y los demás, barajados. */
function planes(prng: Prng): Plan[] {
  const estatus = prng.barajar(
    (Object.keys(POR_ESTATUS) as EstatusDano[]).flatMap((e) =>
      Array.from({ length: POR_ESTATUS[e] }, () => e),
    ),
  );
  const otros = estatus.map((e, i): Plan => {
    const disposicion = disposicionPara(prng, e);
    const conProveedor = exigeProveedor(disposicion) || prng.prob(0.6);
    return {
      sucursalId: IDS_SUCURSALES_DEMO[i % IDS_SUCURSALES_DEMO.length],
      estatus: e,
      disposicion,
      ...(conProveedor
        ? { proveedorId: prng.elegir(PROVEEDORES_CON_ORDENES_SEMBRADAS) }
        : {}),
      descontado: e !== "CANCELADA" && prng.prob(0.35),
    };
  });
  return [...PLANES_DEL_PORTAL, ...otros];
}

/** Antigüedad del registro según el estatus: los abiertos más recientes, los cerrados más viejos. */
function antiguedad(prng: Prng, estatus: EstatusDano, indice: number): number {
  switch (estatus) {
    case "POR_REALIZAR":
      // Unos cuantos pasan de 7 y de 30 días: alimentan la alerta de daños sin atender.
      return indice % 4 === 0
        ? prng.entero(31, 45)
        : indice % 4 === 1
          ? prng.entero(8, 25)
          : prng.entero(1, 6);
    case "REALIZANDO":
      return prng.entero(3, 40);
    case "FINALIZADA":
      return prng.entero(10, 90);
    case "CANCELADA":
      return prng.entero(5, 60);
  }
}

function momento(fecha: FechaISO, hora: number, minuto: number): MomentoISO {
  return `${fecha}T${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}:00-06:00`;
}

/** Daño antes de tener id y folio. */
type Borrador = Omit<DanoDeMercancia, "id" | "folio">;

export function semillaDanos(hoy: FechaISO): DanoDeMercancia[] {
  const prng = crearPrng(SEMILLA_DANOS);
  const almacenes = semillaAlmacenes(hoy);
  const usuarios = semillaUsuarios(hoy);
  const productos = new Map<string, Producto>(
    semillaProductos(hoy).map((p) => [p.id, p]),
  );
  const proveedoresActivos = new Set(
    semillaProveedores(hoy)
      .filter((p) => p.activo && !p.esContratista)
      .map((p) => p.id),
  );
  /** Lo que queda por asignar de cada producto en cada almacén: los daños no se enciman. */
  const disponible = new Map(
    existencias(semillaMovimientos(hoy))
      .filter((e) => e.cantidad >= 1 && productos.get(e.productoId)?.inventariable)
      .map((e) => [`${e.productoId}|${e.almacenId}`, Math.floor(e.cantidad)]),
  );
  const almacenesDe = (sucursalId: string) =>
    new Set(almacenes.filter((a) => a.sucursalId === sucursalId).map((a) => a.id));

  const borradores: Borrador[] = [];
  const conteoPorEstatus = new Map<EstatusDano, number>();
  for (const plan of planes(prng)) {
    const propios = almacenesDe(plan.sucursalId);
    const opciones = [...disponible.entries()]
      .map(([clave, cantidad]) => {
        const [productoId, almacenId] = clave.split("|");
        return { clave, productoId, almacenId, cantidad };
      })
      .filter(
        (o) =>
          propios.has(o.almacenId) &&
          o.cantidad >= 1 &&
          (plan.productos ? plan.productos.includes(o.productoId) : true),
      )
      .sort((a, b) => a.clave.localeCompare(b.clave));
    if (opciones.length === 0) {
      throw new Error(
        `La semilla de inventario no deja existencias para un daño en ${plan.sucursalId}.`,
      );
    }
    if (plan.proveedorId && !proveedoresActivos.has(plan.proveedorId)) {
      throw new Error(`La semilla de proveedores no trae activo a ${plan.proveedorId}.`);
    }
    const elegida = prng.elegir(opciones);
    const producto = productos.get(elegida.productoId) as Producto;
    const cantidad = prng.entero(1, Math.min(6, elegida.cantidad));
    disponible.set(elegida.clave, elegida.cantidad - cantidad);

    const indice = conteoPorEstatus.get(plan.estatus) ?? 0;
    conteoPorEstatus.set(plan.estatus, indice + 1);
    const dias = antiguedad(prng, plan.estatus, indice);
    const fecha = sumarDias(hoy, -dias);
    const creadoEn = momento(fecha, prng.entero(8, 17), prng.entero(0, 59));
    const cerrado = plan.estatus === "FINALIZADA" || plan.estatus === "CANCELADA";
    const cierre = cerrado
      ? momento(
          sumarDias(fecha, prng.entero(1, dias - 1)),
          prng.entero(8, 18),
          prng.entero(0, 59),
        )
      : undefined;
    const costoReparacion =
      plan.disposicion === "REPARACION_PROVEEDOR"
        ? redondearCentavos(cantidad * producto.costo * (prng.entero(15, 40) / 100))
        : undefined;
    const tipoDano = prng.elegir(TIPOS_SEMBRADOS);
    const conCargo =
      plan.disposicion === "DEVOLUCION_A_PROVEEDOR" ||
      (costoReparacion !== undefined && costoReparacion > 0);
    borradores.push({
      sucursalId: plan.sucursalId,
      productoId: producto.id,
      almacenId: elegida.almacenId,
      cantidad,
      tipoDano,
      descripcion: prng.elegir(DESCRIPCIONES[tipoDano]),
      fecha,
      ...(plan.proveedorId ? { proveedorId: plan.proveedorId } : {}),
      costoUnitario: producto.costo,
      ...(costoReparacion !== undefined ? { costoReparacion } : {}),
      disposicion: plan.disposicion,
      estatus: plan.estatus,
      ...(plan.descontado && conCargo
        ? { cargoDescontadoEn: sumarDias(fecha, Math.min(dias, prng.entero(1, 10))) }
        : {}),
      ...(cierre ? { cerradoEn: cierre } : {}),
      ...(plan.estatus === "CANCELADA"
        ? { motivoCancelacion: prng.elegir(MOTIVOS_CANCELACION) }
        : {}),
      registradoPor: capturistaDe(usuarios, plan.sucursalId),
      adjuntos: [],
      creadoEn,
      actualizadoEn: cierre ?? creadoEn,
    });
  }

  // Folios en orden de registro, como si se hubieran capturado uno tras otro.
  const ordenados = borradores.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  const folios: string[] = [];
  return ordenados.map((borrador, i) => {
    const folio = siguienteFolio(PREFIJO_FOLIO_DANO, folios, anioDe(borrador.fecha));
    folios.push(folio);
    return { ...borrador, id: `dan-${String(i + 1).padStart(4, "0")}`, folio };
  });
}
