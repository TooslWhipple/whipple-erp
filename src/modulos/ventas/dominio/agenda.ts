import type { TonoChip } from "@/components/shared";
import { rutaDeCliente360, type CruceDeIdentidad } from "@/modulos/catalogos";
import { diasEntre } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatMoneda } from "@/nucleo/formato";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import type { FechaISO } from "@/nucleo/tipos";

import { DIAS_COTIZACION_POR_VENCER } from "../alertas";
import { DIAS_TOPE_SIN_CONTACTO } from "./contactos";
import { estadoVisibleCotizacion } from "./documentos";
import { DIAS_TIBIO, diasSinContacto, temperaturaProspecto } from "./prospectos";
import type { CicloDeRecompra } from "./recompra";
import type { Cotizacion, Pedido, Prospecto } from "./tipos";

/*
 * Agenda del día (decisión 9 del sub-plan 08 del catálogo 88; captura p18-2).
 * Convierte pedidos, cotizaciones, prospectos, clientes y cruces de identidad
 * en actividades con prioridad y su «Por qué». Las categorías, prioridades y
 * umbrales son diseño propio, por validar con Allan.
 */

export type CategoriaDeAgenda =
  "ENTREGA" | "COTIZACION" | "RECOMPRA" | "SEGUIMIENTO" | "IDENTIDAD";

export type PrioridadDeAgenda = "ALTA" | "MEDIA" | "BAJA";

export interface ActividadDeAgenda {
  /** `"<CATEGORIA>:<id>"`, única en el día. */
  clave: string;
  categoria: CategoriaDeAgenda;
  prioridad: PrioridadDeAgenda;
  titulo: string;
  detalle: string;
  porQue: string;
  fecha: FechaISO;
  /** Adónde lleva, con el permiso y la solución que respaldan su enlace. */
  ruta: string;
  permiso: string;
  solucion: IdSolucion;
  clienteId?: string;
}

/** Un cliente para la agenda: su ciclo de recompra y sus días sin contacto (nulos sin contacto registrado). */
export interface ClienteDeAgenda {
  id: string;
  nombre: string;
  /** Facturas vigentes del cliente. */
  compras: number;
  ciclo: CicloDeRecompra | null;
  diasSinContacto: number | null;
}

export interface EntradaDeAgenda {
  pedidos: readonly Pedido[];
  cotizaciones: readonly Cotizacion[];
  prospectos: readonly Prospecto[];
  clientes: readonly ClienteDeAgenda[];
  cruces: readonly CruceDeIdentidad[];
  /** Nombre de cada cliente por id, para los títulos de pedidos y cotizaciones. */
  nombres: ReadonlyMap<string, string>;
}

export interface AlcanceDeAgenda {
  usuarioId: string | undefined;
  verEquipo: boolean;
  verIdentidad: boolean;
}

export interface AgendaDelDia {
  actividades: ActividadDeAgenda[];
  /** Claves marcadas hoy por el usuario. */
  hechas: string[];
}

export interface ResumenDeAgenda {
  pendientes: number;
  prioridadAlta: number;
  hechas: number;
  /** De 0 a 100. */
  porcentajeHechas: number;
}

export const CATEGORIAS_DE_AGENDA: readonly CategoriaDeAgenda[] = [
  "ENTREGA",
  "COTIZACION",
  "RECOMPRA",
  "SEGUIMIENTO",
  "IDENTIDAD",
];

export const ETIQUETA_CATEGORIA_AGENDA: Record<CategoriaDeAgenda, string> = {
  ENTREGA: "Entrega",
  COTIZACION: "Cotización",
  RECOMPRA: "Recompra",
  SEGUIMIENTO: "Seguimiento",
  IDENTIDAD: "Identidad por revisar",
};

export const PRIORIDADES_DE_AGENDA: readonly PrioridadDeAgenda[] = [
  "ALTA",
  "MEDIA",
  "BAJA",
];

export const ETIQUETA_PRIORIDAD: Record<PrioridadDeAgenda, string> = {
  ALTA: "Alta",
  MEDIA: "Media",
  BAJA: "Baja",
};

export const TONO_PRIORIDAD: Record<PrioridadDeAgenda, TonoChip> = {
  ALTA: "rojo",
  MEDIA: "ambar",
  BAJA: "azul",
};

/** Una entrega sale a dos días o menos; las atrasadas de más de 30 días ya no salen. */
export const DIAS_ENTREGA_PROXIMA = 2;
export const DIAS_ENTREGA_ATRASADA_MAXIMO = 30;

/** Cotización por vencer de prioridad alta: vence hoy o mañana. */
const DIAS_COTIZACION_URGENTE = 1;

const ORDEN_PRIORIDAD: Record<PrioridadDeAgenda, number> = { ALTA: 0, MEDIA: 1, BAJA: 2 };

export function claveDeActividad(categoria: CategoriaDeAgenda, id: string): string {
  return `${categoria}:${id}`;
}

function nombreDe(entrada: EntradaDeAgenda, clienteId: string | undefined): string {
  return (clienteId && entrada.nombres.get(clienteId)) ?? "Cliente sin nombre";
}

function entregas(entrada: EntradaDeAgenda, hoy: FechaISO): ActividadDeAgenda[] {
  return entrada.pedidos.flatMap((pedido): ActividadDeAgenda[] => {
    if (pedido.estado !== "ABIERTO" || pedido.fechaEntrega === undefined) {
      return [];
    }
    const faltan = diasEntre(hoy, pedido.fechaEntrega);
    if (faltan > DIAS_ENTREGA_PROXIMA || faltan < -DIAS_ENTREGA_ATRASADA_MAXIMO) {
      return [];
    }
    const porQue =
      faltan === 0
        ? "Compromiso de entrega hoy: la fecha va primero"
        : faltan < 0
          ? `Entrega atrasada ${formatCantidad(-faltan, "día", "días")}: la fecha va primero`
          : faltan === 1
            ? "Entrega mañana: confirma que el pedido esté listo"
            : `Entrega en ${faltan} días: confirma que el pedido esté listo`;
    return [
      {
        clave: claveDeActividad("ENTREGA", pedido.id),
        categoria: "ENTREGA",
        prioridad: faltan <= 0 ? "ALTA" : "MEDIA",
        titulo: `Entrega del pedido ${pedido.folio}`,
        detalle: `${nombreDe(entrada, pedido.clienteId)} · ${formatMoneda(pedido.total)} · ${formatFecha(pedido.fechaEntrega)}`,
        porQue,
        fecha: pedido.fechaEntrega,
        ruta: "/ventas/pedidos",
        permiso: "ventas.pedidos.ver",
        solucion: "ventas-y-crm",
        clienteId: pedido.clienteId,
      },
    ];
  });
}

function cotizacionesPorVencer(
  entrada: EntradaDeAgenda,
  hoy: FechaISO,
): ActividadDeAgenda[] {
  const prospectos = new Map(entrada.prospectos.map((p) => [p.id, p.empresa]));
  return entrada.cotizaciones.flatMap((cotizacion): ActividadDeAgenda[] => {
    if (estadoVisibleCotizacion(cotizacion, hoy) !== "ENVIADA") {
      return [];
    }
    const faltan = diasEntre(hoy, cotizacion.vigencia);
    if (faltan > DIAS_COTIZACION_POR_VENCER) {
      return [];
    }
    const destinatario = cotizacion.clienteId
      ? nombreDe(entrada, cotizacion.clienteId)
      : ((cotizacion.prospectoId && prospectos.get(cotizacion.prospectoId)) ??
        "Prospecto");
    return [
      {
        clave: claveDeActividad("COTIZACION", cotizacion.id),
        categoria: "COTIZACION",
        prioridad: faltan <= DIAS_COTIZACION_URGENTE ? "ALTA" : "MEDIA",
        titulo: `Dar seguimiento a la cotización ${cotizacion.folio}`,
        detalle: `${destinatario} · ${formatMoneda(cotizacion.total)}`,
        porQue:
          faltan === 0
            ? "La cotización vence hoy: confirma si el cliente la acepta"
            : `La cotización vence en ${formatCantidad(faltan, "día", "días")}: confirma si el cliente la acepta`,
        fecha: cotizacion.vigencia,
        ruta: `/ventas/cotizaciones/${cotizacion.id}`,
        permiso: "ventas.cotizaciones.ver",
        solucion: "ventas-y-crm",
        ...(cotizacion.clienteId ? { clienteId: cotizacion.clienteId } : {}),
      },
    ];
  });
}

function recompras(entrada: EntradaDeAgenda): ActividadDeAgenda[] {
  return entrada.clientes.flatMap((cliente): ActividadDeAgenda[] => {
    const ciclo = cliente.ciclo;
    if (ciclo === null || ciclo.estado === "EN_CICLO") {
      return [];
    }
    const atrasada = ciclo.estado === "ATRASADA";
    return [
      {
        clave: claveDeActividad("RECOMPRA", cliente.id),
        categoria: "RECOMPRA",
        prioridad: atrasada ? "ALTA" : "MEDIA",
        titulo: `Ofrecer recompra a ${cliente.nombre}`,
        detalle: `Compra cada ${ciclo.cicloDias} días · última el ${formatFecha(ciclo.ultimaCompra)}`,
        porQue: atrasada
          ? `Su recompra se atrasó ${formatCantidad(-ciclo.diasRestantes, "día", "días")}: hay riesgo de perderlo`
          : ciclo.diasRestantes >= 0
            ? `Le toca volver a comprar en ${formatCantidad(ciclo.diasRestantes, "día", "días")}`
            : `Le tocaba volver a comprar hace ${formatCantidad(-ciclo.diasRestantes, "día", "días")}`,
        fecha: ciclo.proximaCompra,
        ruta: rutaDeCliente360(cliente.id),
        permiso: "catalogos.cliente-360.ver",
        solucion: "cliente-360",
        clienteId: cliente.id,
      },
    ];
  });
}

function seguimientos(entrada: EntradaDeAgenda, hoy: FechaISO): ActividadDeAgenda[] {
  const deClientes = entrada.clientes.flatMap((cliente): ActividadDeAgenda[] => {
    if (cliente.compras === 0) {
      return [];
    }
    const dias = cliente.diasSinContacto;
    if (dias !== null && dias < DIAS_TIBIO) {
      return [];
    }
    const alta = dias === null || dias >= DIAS_TOPE_SIN_CONTACTO;
    return [
      {
        clave: claveDeActividad("SEGUIMIENTO", cliente.id),
        categoria: "SEGUIMIENTO",
        prioridad: alta ? "ALTA" : "MEDIA",
        titulo: `Contactar a ${cliente.nombre}`,
        detalle:
          dias === null
            ? "Cliente con compras y ningún contacto registrado"
            : `${formatCantidad(dias, "día", "días")} sin contacto de ${DIAS_TOPE_SIN_CONTACTO} permitidos`,
        porQue:
          dias === null
            ? "Sin contacto registrado: es un cliente que compra"
            : alta
              ? `${formatCantidad(dias, "día", "días")} sin contacto: rebasó el tope de ${DIAS_TOPE_SIN_CONTACTO}`
              : `${formatCantidad(dias, "día", "días")} sin contacto: se acerca al tope de ${DIAS_TOPE_SIN_CONTACTO}`,
        fecha: hoy,
        ruta: rutaDeCliente360(cliente.id),
        permiso: "catalogos.cliente-360.ver",
        solucion: "cliente-360",
        clienteId: cliente.id,
      },
    ];
  });
  const deProspectos = entrada.prospectos.flatMap((prospecto): ActividadDeAgenda[] => {
    const dias = diasSinContacto(prospecto, hoy);
    const temperatura = temperaturaProspecto(dias);
    if (dias === null || temperatura === null || temperatura === "AL_DIA") {
      return [];
    }
    const frio = temperatura === "FRIO";
    return [
      {
        clave: claveDeActividad("SEGUIMIENTO", prospecto.id),
        categoria: "SEGUIMIENTO",
        prioridad: frio ? "MEDIA" : "BAJA",
        titulo: `Retomar el prospecto ${prospecto.empresa}`,
        detalle: `${prospecto.contacto} · ${formatMoneda(prospecto.valorEstimado)} estimados`,
        porQue: frio
          ? `Prospecto frío: ${formatCantidad(dias, "día", "días")} sin contacto`
          : `Prospecto tibio: ${formatCantidad(dias, "día", "días")} sin contacto`,
        fecha: hoy,
        ruta: "/ventas/prospectos",
        permiso: "ventas.prospectos.ver",
        solucion: "ventas-y-crm",
        ...(prospecto.clienteId ? { clienteId: prospecto.clienteId } : {}),
      },
    ];
  });
  return [...deClientes, ...deProspectos];
}

function identidades(entrada: EntradaDeAgenda, hoy: FechaISO): ActividadDeAgenda[] {
  return entrada.cruces.map((cruce) => {
    const mejor = cruce.candidatos[0];
    return {
      clave: claveDeActividad("IDENTIDAD", cruce.registro.id),
      categoria: "IDENTIDAD",
      prioridad: cruce.fuerte ? "ALTA" : "MEDIA",
      titulo: `Revisar si «${cruce.registro.nombre}» es ${nombreDe(entrada, mejor?.clienteId)}`,
      detalle: `${cruce.puntaje} puntos · ${mejor?.motivos.join(", ") ?? ""}`,
      porQue: cruce.fuerte
        ? "Cruce fuerte: puede ser un cliente duplicado"
        : "Posible duplicado: decide si es el mismo cliente",
      fecha: hoy,
      ruta: "/catalogos/identidad",
      permiso: "catalogos.identidad.ver",
      solucion: "identidad-unica-de-cliente",
      ...(mejor ? { clienteId: mejor.clienteId } : {}),
    };
  });
}

/** Las actividades del día, por prioridad, fecha y título. */
export function armarAgenda(
  entrada: EntradaDeAgenda,
  hoy: FechaISO,
): ActividadDeAgenda[] {
  return [
    ...entregas(entrada, hoy),
    ...cotizacionesPorVencer(entrada, hoy),
    ...recompras(entrada),
    ...seguimientos(entrada, hoy),
    ...identidades(entrada, hoy),
  ].sort(
    (a, b) =>
      ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad] ||
      a.fecha.localeCompare(b.fecha) ||
      a.titulo.localeCompare(b.titulo),
  );
}

/** Pendientes, prioridad alta pendiente, hechas y el porcentaje de hechas (0 sin actividades). */
export function resumenDeAgenda(
  actividades: readonly ActividadDeAgenda[],
  hechas: ReadonlySet<string>,
): ResumenDeAgenda {
  const hechasHoy = actividades.filter((a) => hechas.has(a.clave)).length;
  const pendientes = actividades.filter((a) => !hechas.has(a.clave));
  return {
    pendientes: pendientes.length,
    prioridadAlta: pendientes.filter((a) => a.prioridad === "ALTA").length,
    hechas: hechasHoy,
    porcentajeHechas:
      actividades.length === 0 ? 0 : Math.round((hechasHoy / actividades.length) * 100),
  };
}
