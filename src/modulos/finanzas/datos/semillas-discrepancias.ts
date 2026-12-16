import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { crearPrng } from "@/nucleo/prng";
import type { FechaISO } from "@/nucleo/tipos";

import type { DocumentoDeProveedor } from "../dominio/discrepancias";
import type { CuentaPorPagar } from "../dominio/tipos";
import { semillaCuentasPorPagar } from "./semillas";

/*
 * Semilla de documentos de proveedor (sub-plan 07, decisión 15): pura,
 * determinista y sin importar compras (decisión 14). Parte de las cuentas por
 * pagar `ORDEN_COMPRA` ya sembradas, que son las órdenes completas: su
 * `origenId` es la orden y su total es lo recibido con IVA. Sobre ellas fija
 * casos deliberados: facturas que coinciden, facturadas de más, de menos y
 * una con nota de crédito que la concilia. El proveedor del portal
 * (`prov-0004`) va primero, con una discrepancia abierta.
 */

const SEMILLA_DISCREPANCIAS = 2026_12_16;

/** Proveedor de la demo del portal (C7): sus órdenes llevan documento. */
const PROVEEDOR_DEL_PORTAL = "prov-0004";

type Caso = "COINCIDE" | "DE_MAS" | "DE_MENOS" | "CON_NOTA";

/** Un caso por orden, en orden: las del proveedor del portal toman los primeros. */
const CASOS: readonly Caso[] = [
  "DE_MAS",
  "COINCIDE",
  "DE_MENOS",
  "COINCIDE",
  "CON_NOTA",
  "COINCIDE",
  "DE_MAS",
  "DE_MENOS",
  "COINCIDE",
  "DE_MAS",
  "COINCIDE",
  "DE_MENOS",
  "COINCIDE",
  "COINCIDE",
];

function idDe(indice: number): string {
  return `dpr-${String(indice + 1).padStart(4, "0")}`;
}

function minFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

function construir(hoy: FechaISO): DocumentoDeProveedor[] {
  const prng = crearPrng(SEMILLA_DISCREPANCIAS);
  const deOrden = semillaCuentasPorPagar(hoy)
    .filter(
      (cuenta): cuenta is CuentaPorPagar & { origenId: string } =>
        cuenta.origen === "ORDEN_COMPRA" &&
        !cuenta.cancelada &&
        cuenta.origenId !== undefined,
    )
    .sort(
      (a, b) =>
        Number(b.proveedorId === PROVEEDOR_DEL_PORTAL) -
          Number(a.proveedorId === PROVEEDOR_DEL_PORTAL) || a.id.localeCompare(b.id),
    )
    .slice(0, CASOS.length);

  const documentos: Omit<DocumentoDeProveedor, "id">[] = [];
  deOrden.forEach((cuenta, indice) => {
    const caso = CASOS[indice];
    const diferencia = redondearCentavos((cuenta.total * prng.entero(2, 8)) / 100);
    const total =
      caso === "DE_MAS" || caso === "CON_NOTA"
        ? redondearCentavos(cuenta.total + diferencia)
        : caso === "DE_MENOS"
          ? redondearCentavos(cuenta.total - diferencia)
          : cuenta.total;
    const alta = `${cuenta.fechaEmision}T11:00:00`;
    const base = {
      sucursalId: cuenta.sucursalId,
      ordenId: cuenta.origenId,
      proveedorId: cuenta.proveedorId,
    };
    documentos.push({
      ...base,
      tipo: "FACTURA",
      folio: cuenta.folio,
      fecha: cuenta.fechaEmision,
      total,
      creadoEn: alta,
      actualizadoEn: alta,
    });
    if (caso === "CON_NOTA") {
      const fecha = minFecha(hoy, sumarDias(cuenta.fechaEmision, 5));
      documentos.push({
        ...base,
        tipo: "NOTA_DE_CREDITO",
        folio: `NC-${cuenta.folio}`,
        fecha,
        total: diferencia,
        creadoEn: `${fecha}T12:00:00`,
        actualizadoEn: `${fecha}T12:00:00`,
      });
    }
  });
  return documentos.map((documento, indice) => ({ ...documento, id: idDe(indice) }));
}

let ultima: { hoy: FechaISO; datos: DocumentoDeProveedor[] } | undefined;

/** Entrega copias: quien las recibe puede guardarlas sin tocar la caché. */
export function semillaDocumentosDeProveedor(hoy: FechaISO): DocumentoDeProveedor[] {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos.map((fila) => ({ ...fila }));
}
