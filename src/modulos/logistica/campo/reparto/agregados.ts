import type { TonoChip } from "@/components/shared";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import type { Pedido } from "@/modulos/ventas";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import type { MensajeEnviado } from "@/nucleo/mensajeria";

import { avanceDeRuta, tramosDeRuta } from "../../dominio/rutas";
import {
  ETIQUETA_ESTADO_PARADA,
  TONO_ESTADO_PARADA,
  type EstadoParada,
  type ParadaDeRuta,
  type RutaDeReparto,
} from "../../dominio/tipos";
import { puntosDeRuta, ubicacionDeSucursalSiExiste } from "../../datos/ubicacion";
import { estadoDeAviso, type EstadoDeAvisoAlCliente } from "../dominio/avisos";
import {
  puedeMarcarEntregada,
  type EntregaDeParada,
  type PermisoDeEntrega,
} from "../dominio/entrega";

/* Tarjeta y lista de la app de reparto (paso 8 del sub-plan 11b): puros, sin leer repositorios. */

/** Qué botón sigue en la app del operador. */
export type SiguientePaso = "INICIAR" | "LLEGAR" | "ENTREGAR" | "TERMINAR" | "TERMINADA";

export const ETIQUETA_SIGUIENTE_PASO: Readonly<Record<SiguientePaso, string>> = {
  INICIAR: "Iniciar ruta",
  LLEGAR: "Llegué",
  ENTREGAR: "Marcar como entregado",
  TERMINAR: "Terminar ruta",
  TERMINADA: "Ruta terminada",
};

export interface MaterialDeEntrega {
  descripcion: string;
  /** «4 pza» */
  cantidad: string;
}

export interface TarjetaDeEntrega {
  parada: ParadaDeRuta;
  /** «Siguiente entrega · 2 de 3» */
  titulo: string;
  cliente: string;
  pedido?: string;
  materiales: MaterialDeEntrega[];
  /** Minutos de traslado desde la parada anterior o la base; nulo sin ubicación. */
  minutos: number | null;
  avisoDeSalida: EstadoDeAvisoAlCliente;
  entrega?: EntregaDeParada;
  /** Si «Marcar como entregado» está habilitado y, si no, por qué. */
  entregar: PermisoDeEntrega;
}

export interface FilaDeParada {
  id: string;
  orden: number;
  cliente: string;
  pedido?: string;
  estado: EstadoParada;
  etiqueta: string;
  tono: TonoChip;
  actual: boolean;
}

export interface ModeloReparto {
  siguiente: SiguientePaso;
  /** Nula con todas las paradas resueltas. */
  tarjeta: TarjetaDeEntrega | null;
  paradas: FilaDeParada[];
  /** «1 de 3 entregas» */
  avance: string;
}

/** La parada que se atiende: la que está en el lugar o, si no, la primera pendiente. */
function paradaActual(ruta: RutaDeReparto): ParadaDeRuta | undefined {
  return (
    ruta.paradas.find((p) => p.estado === "EN_CURSO") ??
    ruta.paradas.find((p) => p.estado === "PENDIENTE")
  );
}

function siguientePaso(
  ruta: RutaDeReparto,
  actual: ParadaDeRuta | undefined,
): SiguientePaso {
  if (ruta.estado === "PROGRAMADA") return "INICIAR";
  if (ruta.estado !== "EN_CURSO") return "TERMINADA";
  if (!actual) return "TERMINAR";
  return actual.estado === "EN_CURSO" ? "ENTREGAR" : "LLEGAR";
}

/**
 * La app del operador para una ruta de reparto: la tarjeta «Siguiente entrega
 * · N de M», la lista de paradas y qué botón sigue. Sin ruta, nulo.
 */
export function modeloDeReparto(entrada: {
  ruta: RutaDeReparto | undefined;
  nombreDeCliente: (clienteId: string) => string;
  pedidos: readonly Pick<Pedido, "id" | "folio" | "partidas">[];
  entregas: readonly EntregaDeParada[];
  mensajes: readonly Pick<MensajeEnviado, "id" | "origen" | "estado" | "enviadoEn">[];
}): ModeloReparto | null {
  const { ruta, nombreDeCliente } = entrada;
  if (!ruta) return null;
  const pedidoDe = (id: string | undefined) =>
    id ? entrada.pedidos.find((p) => p.id === id) : undefined;
  const actual = paradaActual(ruta);
  const total = ruta.paradas.length;
  const { hechas } = avanceDeRuta(ruta);

  let tarjeta: TarjetaDeEntrega | null = null;
  if (actual) {
    const indice = ruta.paradas.indexOf(actual);
    const base = ubicacionDeSucursalSiExiste(ruta.sucursalId);
    const tramos = base ? tramosDeRuta(base, puntosDeRuta(ruta)) : [];
    const pedido = pedidoDe(actual.pedidoId);
    const entrega = entrada.entregas.find(
      (e) => e.rutaId === ruta.id && e.paradaId === actual.id,
    );
    tarjeta = {
      parada: actual,
      titulo: `Siguiente entrega · ${formatNumero(indice + 1)} de ${formatNumero(total)}`,
      cliente: nombreDeCliente(actual.clienteId),
      ...(pedido ? { pedido: pedido.folio } : {}),
      materiales: (pedido?.partidas ?? []).map((p) => ({
        descripcion: p.descripcion,
        cantidad: formatCantidad(
          p.cantidad,
          ETIQUETA_UNIDAD[p.unidad],
          ETIQUETA_UNIDAD[p.unidad],
        ),
      })),
      minutos: tramos[indice]?.minutos ?? null,
      avisoDeSalida: estadoDeAviso(entrada.mensajes, ruta.id, actual.id, "SALIO"),
      ...(entrega ? { entrega } : {}),
      entregar: puedeMarcarEntregada(entrega),
    };
  }

  return {
    siguiente: siguientePaso(ruta, actual),
    tarjeta,
    paradas: ruta.paradas.map((p) => {
      const pedido = pedidoDe(p.pedidoId);
      return {
        id: p.id,
        orden: p.orden,
        cliente: nombreDeCliente(p.clienteId),
        ...(pedido ? { pedido: pedido.folio } : {}),
        estado: p.estado,
        etiqueta: ETIQUETA_ESTADO_PARADA[p.estado],
        tono: TONO_ESTADO_PARADA[p.estado],
        actual: p.id === actual?.id,
      };
    }),
    avance: `${formatNumero(hechas)} de ${formatCantidad(total, "entrega", "entregas")}`,
  };
}
