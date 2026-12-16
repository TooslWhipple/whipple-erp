import type { TonoChip } from "@/components/shared";

import {
  ETIQUETA_ESTADO_DEPOSITO,
  textoDeIdentificacion,
  type DepositoBancario,
} from "../dominio/conciliacion";

/* Lo que la pantalla Conciliación bancaria calcula de los depósitos (sub-plan 07). */

export type PestanaConciliacion = "TODOS" | "POR_REVISAR" | "SIN_IDENTIFICAR";

export const PESTANAS_CONCILIACION: readonly PestanaConciliacion[] = [
  "TODOS",
  "POR_REVISAR",
  "SIN_IDENTIFICAR",
];

export const ETIQUETA_PESTANA_CONCILIACION: Record<PestanaConciliacion, string> = {
  TODOS: "Todos",
  POR_REVISAR: "Por revisar",
  SIN_IDENTIFICAR: "Sin identificar",
};

type DepositoFiltrable = Pick<
  DepositoBancario,
  "estado" | "excedente" | "cuentaBancariaId" | "recibidoEn"
>;

/** Por revisar: los recibidos y los identificados que dejaron excedente. */
function estaEnPestana(
  deposito: DepositoFiltrable,
  pestana: PestanaConciliacion,
): boolean {
  switch (pestana) {
    case "TODOS":
      return true;
    case "POR_REVISAR":
      return (
        deposito.estado === "RECIBIDO" ||
        (deposito.estado === "IDENTIFICADO" && deposito.excedente > 0)
      );
    case "SIN_IDENTIFICAR":
      return deposito.estado === "SIN_IDENTIFICAR";
  }
}

/** Los depósitos de la pestaña y del banco (si se eligió), del más reciente al más antiguo. */
export function filtrarDepositos<T extends DepositoFiltrable>(
  depositos: readonly T[],
  pestana: PestanaConciliacion,
  cuentaBancariaId?: string,
): T[] {
  return depositos
    .filter(
      (deposito) =>
        estaEnPestana(deposito, pestana) &&
        (cuentaBancariaId === undefined ||
          deposito.cuentaBancariaId === cuentaBancariaId),
    )
    .sort((a, b) => b.recibidoEn.localeCompare(a.recibidoEn));
}

export function conteoPorPestana(
  depositos: readonly DepositoFiltrable[],
  cuentaBancariaId?: string,
): Record<PestanaConciliacion, number> {
  return Object.fromEntries(
    PESTANAS_CONCILIACION.map((pestana) => [
      pestana,
      filtrarDepositos(depositos, pestana, cuentaBancariaId).length,
    ]),
  ) as Record<PestanaConciliacion, number>;
}

/** «Identificado por CLABE única», o el estado si aún no se sabe de quién es. */
export function textoDeIdentificacionDe(
  deposito: Pick<DepositoBancario, "estado" | "metodoIdentificacion">,
): string {
  if (deposito.metodoIdentificacion !== undefined) {
    return textoDeIdentificacion(deposito.metodoIdentificacion);
  }
  return deposito.estado === "RECIBIDO"
    ? "Por identificar"
    : ETIQUETA_ESTADO_DEPOSITO[deposito.estado];
}

export interface Verificacion {
  etiqueta: string;
  detalle: string;
  tono: TonoChip;
  hecha: boolean;
}

/**
 * La lista de verificación de la captura (decisión 8): solo se marca lo que
 * existe. La póliza la cubre Contabilidad y el pedido no se libera en esta demo.
 */
export function verificacionesDeDeposito(
  deposito: Pick<
    DepositoBancario,
    "estado" | "metodoIdentificacion" | "aplicaciones" | "excedente"
  >,
  folioDeCuenta: ReadonlyMap<string, string>,
): Verificacion[] {
  const folios = deposito.aplicaciones.map(
    (aplicacion) => folioDeCuenta.get(aplicacion.cuentaId) ?? aplicacion.cuentaId,
  );
  return [
    deposito.metodoIdentificacion !== undefined
      ? {
          etiqueta: textoDeIdentificacion(deposito.metodoIdentificacion),
          detalle: "Se supo de quién es el depósito.",
          tono: "verde",
          hecha: true,
        }
      : {
          etiqueta: "Sin identificar",
          detalle:
            deposito.estado === "RECIBIDO"
              ? "Lo identifica la conciliación automática."
              : "Hay que elegir el cliente a mano.",
          tono: deposito.estado === "RECIBIDO" ? "azul" : "rojo",
          hecha: false,
        },
    folios.length > 0
      ? {
          etiqueta: `Aplicado a la factura ${folios.join(", ")}`,
          detalle:
            deposito.excedente > 0
              ? "Sobró dinero: queda a la vista como excedente."
              : "El saldo de la cuenta ya bajó.",
          tono: deposito.excedente > 0 ? "ambar" : "verde",
          hecha: true,
        }
      : {
          etiqueta: "Sin aplicar a una factura",
          detalle:
            deposito.estado === "IDENTIFICADO"
              ? "El cliente no tiene cuentas abiertas en esta sucursal."
              : "Se aplica al identificarlo.",
          tono: "neutro",
          hecha: false,
        },
    {
      etiqueta: "Póliza contable",
      detalle: "Lo atiende Contabilidad.",
      tono: "neutro",
      hecha: false,
    },
    {
      etiqueta: "Pedido liberado para surtir",
      detalle: "No aplica en esta demo.",
      tono: "neutro",
      hecha: false,
    },
  ];
}
