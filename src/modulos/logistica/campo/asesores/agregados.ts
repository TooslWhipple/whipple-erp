import type { TonoChip } from "@/components/shared";
import type { CuentaPorCobrar } from "@/modulos/finanzas";
import { formatCantidad, formatMoneda, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_ESTADO_PARADA,
  TONO_ESTADO_PARADA,
  type EstadoParada,
  type RutaDeReparto,
} from "../../dominio/tipos";
import { avanceDeVisitas } from "../../ruta-del-dia/agregados";
import {
  ETIQUETA_ESTADO_DE_ACCION,
  ETIQUETA_TIPO_DE_ACCION,
  TONO_ESTADO_DE_ACCION,
  estadoDeCobranza,
  resumenDeCola,
  type AccionEnCola,
  type EstadoDeAccionEnCola,
  type ResumenDeCola,
  type ResumenDelCierre,
} from "../dominio/asesores";

/* Filas de las tres pantallas del teléfono del asesor (paso 11 del sub-plan 11b): puros. */

export interface ClienteDeRuta {
  paradaId: string;
  orden: number;
  clienteId: string;
  cliente: string;
  motivo: string;
  estado: EstadoParada;
  etiqueta: string;
  tono: TonoChip;
  pendiente: boolean;
}

/** Los clientes de la ruta de visitas, en su orden, y el avance «N de M visitas». */
export function clientesDeLaRuta(
  ruta: Pick<RutaDeReparto, "paradas">,
  nombreDeCliente: (clienteId: string) => string,
): { clientes: ClienteDeRuta[]; avance: string } {
  return {
    clientes: ruta.paradas.map((p) => ({
      paradaId: p.id,
      orden: p.orden,
      clienteId: p.clienteId,
      cliente: nombreDeCliente(p.clienteId),
      motivo: p.motivo,
      estado: p.estado,
      etiqueta: ETIQUETA_ESTADO_PARADA[p.estado],
      tono: TONO_ESTADO_PARADA[p.estado],
      pendiente: p.estado === "PENDIENTE" || p.estado === "EN_CURSO",
    })),
    avance: avanceDeVisitas(ruta).texto,
  };
}

export interface FacturaPorCobrar {
  cuentaId: string;
  folio: string;
  saldo: number;
  saldoTexto: string;
  vencimiento?: FechaISO;
  etiqueta: string;
  tono: TonoChip;
}

/** Las facturas con saldo del cliente, de la que vence primero a la última. */
export function facturasPorCobrar(
  cuentas: readonly CuentaPorCobrar[],
  clienteId: string,
  hoy: FechaISO,
): FacturaPorCobrar[] {
  return cuentas
    .filter((c) => c.clienteId === clienteId && !c.cancelada && c.saldo > 0)
    .sort((a, b) =>
      (a.fechaVencimiento ?? "9999").localeCompare(b.fechaVencimiento ?? "9999"),
    )
    .map((c) => {
      const estado = estadoDeCobranza(c, hoy);
      return {
        cuentaId: c.id,
        folio: c.folio,
        saldo: c.saldo,
        saldoTexto: formatMoneda(c.saldo),
        ...(c.fechaVencimiento ? { vencimiento: c.fechaVencimiento } : {}),
        etiqueta: estado.etiqueta,
        tono: estado.tono,
      };
    });
}

export interface TextosDelCierre {
  pedidos: string;
  cobros: string;
  visitas: string;
  efectivoSugerido: string;
}

/** Los textos de las tarjetas del cierre del día. */
export function textosDelCierre(resumen: ResumenDelCierre): TextosDelCierre {
  return {
    pedidos: `${formatCantidad(resumen.pedidos, "pedido", "pedidos")} · ${formatMoneda(resumen.totalPedidos)}`,
    cobros: `${formatCantidad(resumen.cobros, "cobro", "cobros")} · ${formatMoneda(resumen.totalCobrado)}`,
    visitas: `${formatNumero(resumen.visitasHechas)} de ${formatCantidad(resumen.visitasPlaneadas, "visita", "visitas")}`,
    efectivoSugerido: formatMoneda(resumen.efectivoSugerido),
  };
}

export interface FilaDeCola {
  id: string;
  tipo: string;
  estado: EstadoDeAccionEnCola;
  etiqueta: string;
  tono: TonoChip;
  /** El folio de lo sincronizado o el error de lo fallido. */
  detalle?: string;
  puedeReintentar: boolean;
}

/** La cola del asesor, de lo más reciente a lo más antiguo, con su resumen. */
export function filasDeCola(cola: readonly AccionEnCola[]): {
  filas: FilaDeCola[];
  resumen: ResumenDeCola;
} {
  return {
    filas: [...cola].reverse().map((a) => {
      const detalle = a.estado === "FALLIDA" ? a.error : a.resultado;
      return {
        id: a.id,
        tipo: ETIQUETA_TIPO_DE_ACCION[a.accion.tipo],
        estado: a.estado,
        etiqueta: ETIQUETA_ESTADO_DE_ACCION[a.estado],
        tono: TONO_ESTADO_DE_ACCION[a.estado],
        ...(detalle ? { detalle } : {}),
        puedeReintentar: a.estado === "FALLIDA",
      };
    }),
    resumen: resumenDeCola(cola),
  };
}
