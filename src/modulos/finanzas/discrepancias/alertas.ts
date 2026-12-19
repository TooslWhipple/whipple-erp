import type { Alerta } from "@/nucleo/alertas/tipos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { diasEntre } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { FilaDiscrepancia } from "./agregados";

/*
 * Alerta de discrepancias abiertas (sub-plan 07). Lee compras, así que el
 * aporte la carga con `import()` y nunca la reexporta el índice de finanzas
 * (decisión 14). Con Compras apagado no avisa.
 */

const REGLA = "finanzas.discrepancia-abierta";

/** Días desde la última recepción a partir de los que una discrepancia abierta avisa. */
export const DIAS_ALERTA_DISCREPANCIA = 7;

export function alertasDiscrepancias(
  filas: readonly FilaDiscrepancia[],
  hoy: FechaISO,
  comprasActivo: boolean,
): Alerta[] {
  if (!comprasActivo) return [];
  return filas.flatMap((fila) => {
    if (fila.estatus !== "PENDIENTE" || fila.ultimaRecepcion === undefined) return [];
    const dias = diasEntre(fila.ultimaRecepcion, hoy);
    if (dias < DIAS_ALERTA_DISCREPANCIA) return [];
    const { discrepancia } = fila.resumen;
    return [
      {
        id: `${REGLA}:${fila.orden.id}`,
        regla: REGLA,
        etiquetaRegla: "Discrepancias de facturas abiertas",
        modulo: "finanzas",
        severidad: "ATENCION",
        titulo: `${fila.orden.folio}: facturada ${discrepancia > 0 ? "de más" : "de menos"} por ${formatMoneda(Math.abs(discrepancia))}`,
        detalle: `${fila.proveedor}. Recibida hace ${dias} días y sigue sin conciliar.`,
        fecha: fila.ultimaRecepcion,
        ruta: `/finanzas/discrepancias?id=${fila.orden.id}`,
        permiso: "finanzas.discrepancias.ver",
        sucursalId: fila.orden.sucursalId,
      } satisfies Alerta,
    ];
  });
}

/** Las alertas de discrepancias de la sucursal activa; es lo que carga el aporte. */
export async function alertasDeDiscrepancias(): Promise<Alerta[]> {
  const [
    { storeConfiguracion },
    compras,
    catalogos,
    { repoDocumentosDeProveedor },
    agregados,
  ] = await Promise.all([
    import("@/nucleo/modulos/configuracion"),
    import("@/modulos/compras"),
    import("@/modulos/catalogos"),
    import("../datos/repositorios-discrepancias"),
    import("./agregados"),
  ]);
  const comprasActivo = storeConfiguracion.getState().modulosActivos.includes("compras");
  if (!comprasActivo) return [];
  const [ordenes, recepciones, documentos, proveedores] = await Promise.all([
    compras.repoOrdenesCompra.listar(),
    compras.repoRecepciones.listar(),
    repoDocumentosDeProveedor.listar(),
    catalogos.repoProveedores.listarTodas(),
  ]);
  const filas = agregados.filasDeDiscrepancias(
    ordenes,
    recepciones,
    documentos,
    new Map(proveedores.map((proveedor) => [proveedor.id, proveedor.nombre])),
  );
  return alertasDiscrepancias(filas, contextoDatos().hoy, comprasActivo);
}
