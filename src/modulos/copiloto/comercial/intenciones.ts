import { rutaDeCliente360, type Cliente } from "@/modulos/catalogos";
import { ETIQUETA_SEMAFORO, TONO_SEMAFORO } from "@/modulos/finanzas";
import {
  DIAS_COTIZACION_POR_VENCER,
  DIAS_TOPE_SIN_CONTACTO,
  ETIQUETA_PRIORIDAD,
  PRIORIDADES_DE_AGENDA,
  TONO_PRIORIDAD,
  diasSinContactoDeCliente,
  estadoVisibleCotizacion,
  type Cotizacion,
} from "@/modulos/ventas";
import { diasEntre } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatPorcentaje,
} from "@/nucleo/formato";
import { solucionDe } from "@/nucleo/modulos/soluciones";

import type { ContextoDeVentas, VendedorDelEquipo } from "../datos/comercial";
import {
  clienteMencionado,
  cotizacionesPorVencer,
  entregasProximas,
  siguienteVisita,
  vendedorQueNecesitaAyuda,
} from "../dominio/comercial";
import {
  faltaPrender,
  sinDato,
  type FilaDeRespuesta,
  type Intencion,
  type RespuestaDelCopiloto,
} from "../dominio/motor";
import { PANTALLAS, conTope, faltaPrenderTodas } from "../dominio/respuestas";

/*
 * Lo que sabe contestar el copiloto de ventas (decisión 8 del sub-plan 18;
 * captura p19-3). Diseño propio, por validar con Allan.
 */

const AGENDA_Y_ENTREGAS = "Agenda y entregas";
const CLIENTES_Y_COTIZACIONES = "Clientes y cotizaciones";
const MI_EQUIPO = "Mi equipo";

export const PERMISO_SUPERVISAR = "copiloto.comercial.supervisar";

/** Clientes sin contacto que enseña una respuesta. */
const MAXIMO_DE_CLIENTES = 5;

const dias = (cuantos: number) => formatCantidad(cuantos, "día", "días");

function nombreDe(contexto: ContextoDeVentas, id: string | undefined): string {
  return (id && contexto.nombres.get(id)) ?? "Sin nombre";
}

/* ------------------------------------------------------------------ agenda y entregas */

function queHagoHoy({ agenda }: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Tu día";
  if (agenda === undefined) return faltaPrender("agenda-priorizada", titulo);
  if (agenda.actividades.length === 0) {
    return sinDato(titulo, "No hay actividades en la agenda de hoy.");
  }
  const pendientes = agenda.actividades
    .filter((actividad) => !agenda.hechas.includes(actividad.clave))
    .sort(
      (a, b) =>
        PRIORIDADES_DE_AGENDA.indexOf(a.prioridad) -
        PRIORIDADES_DE_AGENDA.indexOf(b.prioridad),
    );
  if (pendientes.length === 0) return sinDato(titulo, "Ya hiciste todo lo de hoy.");
  const [primera] = pendientes;
  return {
    titulo: `${formatCantidad(pendientes.length, "actividad", "actividades")} por hacer hoy`,
    resumen: `Empieza por «${primera.titulo}». ${primera.porQue}.`,
    filas: conTope(
      pendientes.map((actividad) => ({
        etiqueta: `${actividad.titulo} · ${actividad.porQue}`,
        valor: ETIQUETA_PRIORIDAD[actividad.prioridad],
        tono: TONO_PRIORIDAD[actividad.prioridad],
      })),
    ),
    fuentes: [PANTALLAS.agenda],
    faltantes: [],
  };
}

function visita(contexto: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Siguiente visita";
  const { visitas, vendedorId, hoy } = contexto;
  if (visitas === undefined) return faltaPrender("ruta-del-dia", titulo);
  const enRuta = siguienteVisita(visitas.rutas, vendedorId, hoy);
  if (enRuta) {
    const { parada, ruta } = enRuta;
    return {
      titulo: nombreDe(contexto, parada.clienteId),
      resumen: `Es la siguiente parada pendiente de la ruta ${ruta.folio} de hoy.`,
      filas: [
        { etiqueta: "Motivo", valor: parada.motivo },
        { etiqueta: "Parada", valor: `${parada.orden} de ${ruta.paradas.length}` },
      ],
      fuentes: [PANTALLAS.rutaDelDia],
      faltantes: [],
    };
  }
  const candidato = visitas.candidatos[0];
  if (candidato === undefined) {
    return sinDato(titulo, "No hay paradas pendientes hoy ni clientes por visitar.");
  }
  return {
    titulo: nombreDe(contexto, candidato.clienteId),
    resumen: "Sin paradas pendientes en la ruta de hoy, es a quien más conviene visitar.",
    filas: [
      { etiqueta: "Motivo", valor: candidato.motivo },
      {
        etiqueta: "Prioridad",
        valor: ETIQUETA_PRIORIDAD[candidato.prioridad],
        tono: TONO_PRIORIDAD[candidato.prioridad],
      },
    ],
    fuentes: [PANTALLAS.rutaDelDia],
    faltantes: [],
  };
}

function entregas(contexto: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Entregas";
  if (contexto.ventas === undefined) return faltaPrender("ventas-y-crm", titulo);
  const proximas = entregasProximas(
    contexto.ventas.pedidos,
    contexto.vendedorId,
    contexto.hoy,
  );
  if (proximas.length === 0) {
    return sinDato(titulo, "No hay entregas atrasadas ni para los próximos días.");
  }
  const atrasadas = proximas.filter((entrega) => entrega.atraso > 0).length;
  return {
    titulo: `${formatCantidad(proximas.length, "entrega", "entregas")} por atender`,
    resumen:
      atrasadas > 0
        ? `${formatCantidad(atrasadas, "entrega ya se atrasó", "entregas ya se atrasaron")}: van primero.`
        : "Ninguna está atrasada; primero la más cercana.",
    filas: conTope(
      proximas.map(({ pedido, fechaEntrega, atraso }): FilaDeRespuesta => {
        const etiqueta = `${pedido.folio} · ${nombreDe(contexto, pedido.clienteId)}`;
        return atraso > 0
          ? { etiqueta, valor: `Atrasada ${dias(atraso)}`, tono: "rojo" }
          : {
              etiqueta,
              valor:
                fechaEntrega === contexto.hoy
                  ? "Hoy"
                  : `En ${dias(diasEntre(contexto.hoy, fechaEntrega))}`,
            };
      }),
    ),
    fuentes: [PANTALLAS.pedidos],
    faltantes: [],
  };
}

/* ------------------------------------------------------------------ clientes y cotizaciones */

function venceEn(cotizacion: Cotizacion, contexto: ContextoDeVentas): string {
  const faltan = diasEntre(contexto.hoy, cotizacion.vigencia);
  return faltan === 0 ? "vence hoy" : `vence en ${dias(faltan)}`;
}

function porVencer(contexto: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Cotizaciones por vencer";
  if (contexto.ventas === undefined) return faltaPrender("ventas-y-crm", titulo);
  const cotizaciones = cotizacionesPorVencer(
    contexto.ventas.cotizaciones,
    contexto.vendedorId,
    contexto.hoy,
  );
  if (cotizaciones.length === 0) {
    return sinDato(
      titulo,
      `Ninguna cotización enviada vence en los próximos ${dias(DIAS_COTIZACION_POR_VENCER)}.`,
    );
  }
  return {
    titulo: `${formatCantidad(cotizaciones.length, "cotización", "cotizaciones")} por vencer`,
    resumen: "Confirma si el cliente la acepta antes de que termine su vigencia.",
    filas: conTope(
      cotizaciones.map((cotizacion) => ({
        etiqueta: `${cotizacion.folio} · ${nombreDe(contexto, cotizacion.clienteId ?? cotizacion.prospectoId)}`,
        valor: `${formatMoneda(cotizacion.total)} · ${venceEn(cotizacion, contexto)}`,
      })),
    ),
    fuentes: [PANTALLAS.cotizaciones],
    faltantes: [],
  };
}

/** Cuánto lleva sin contacto un cliente; rojo si nunca lo hubo o si ya pasó el tope. */
function filaDeContacto(etiqueta: string, sinContacto: number | null): FilaDeRespuesta {
  if (sinContacto === null) {
    return { etiqueta, valor: "Sin contacto registrado", tono: "rojo" };
  }
  return {
    etiqueta,
    valor: sinContacto === 0 ? "Contactado hoy" : `${dias(sinContacto)} sin contacto`,
    tono: sinContacto >= DIAS_TOPE_SIN_CONTACTO ? "rojo" : "neutro",
  };
}

function sinContacto({ ventas, clientes, hoy }: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Clientes sin contacto";
  if (ventas === undefined) return faltaPrender("ventas-y-crm", titulo);
  const orden = clientes
    .map(({ id, nombre }) => ({
      nombre,
      dias: diasSinContactoDeCliente(ventas.contactos.get(id) ?? null, hoy),
    }))
    .sort((a, b) => {
      if (a.dias === null || b.dias === null) {
        return (
          Number(a.dias !== null) - Number(b.dias !== null) ||
          a.nombre.localeCompare(b.nombre)
        );
      }
      return b.dias - a.dias || a.nombre.localeCompare(b.nombre);
    })
    .slice(0, MAXIMO_DE_CLIENTES);
  if (orden.length === 0) return sinDato(titulo, "No hay clientes activos asignados.");
  return {
    titulo: `Empieza por ${orden[0].nombre}`,
    resumen:
      "Primero los clientes sin ningún contacto registrado y luego los que llevan más días.",
    filas: orden.map((cliente) => filaDeContacto(cliente.nombre, cliente.dias)),
    fuentes: [PANTALLAS.agenda],
    faltantes: [],
  };
}

/* ------------------------------------------------------------------ mi equipo */

function textoDeRitmo(ritmo: number | null): string {
  if (ritmo === null) return "Sin meta";
  return `${formatPorcentaje(Math.abs(ritmo))} ${ritmo < 0 ? "abajo" : "arriba"} de su meta`;
}

function filaDeVendedor({
  nombre,
  venta,
  meta,
  ritmo,
}: VendedorDelEquipo): FilaDeRespuesta {
  const fila = {
    etiqueta: nombre,
    valor: `${formatMoneda(venta)} · ${textoDeRitmo(ritmo)}`,
  };
  return meta === undefined || ritmo === null
    ? fila
    : {
        ...fila,
        tono: ritmo < 0 ? "ambar" : "verde",
        progreso: Math.min(1, venta / meta),
      };
}

function equipo({ equipo: vendedores }: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Mi equipo contra la meta";
  if (vendedores === undefined) return faltaPrender("ventas-y-crm", titulo);
  if (vendedores.length === 0) {
    return sinDato(titulo, "No hay vendedores activos en esta sucursal.");
  }
  const conMeta = vendedores.filter((v) => v.ritmo !== null);
  const enMeta = conMeta.filter((v) => v.ritmo !== null && v.ritmo >= 0).length;
  return {
    titulo:
      conMeta.length === 0
        ? "Ningún vendedor tiene meta este año"
        : `${enMeta} de ${formatCantidad(conMeta.length, "vendedor", "vendedores")} ya en su meta`,
    resumen:
      "Venta del mes en curso contra la meta mensual; la barra dice cuánto de la meta lleva cada uno.",
    filas: vendedores.map(filaDeVendedor),
    fuentes: [PANTALLAS.vendedores],
    faltantes: [],
  };
}

function ayuda({ equipo: vendedores }: ContextoDeVentas): RespuestaDelCopiloto {
  const titulo = "Quién necesita ayuda";
  if (vendedores === undefined) return faltaPrender("ventas-y-crm", titulo);
  const vendedor = vendedorQueNecesitaAyuda(vendedores);
  if (vendedor === undefined) {
    return sinDato(titulo, "Ningún vendedor de la sucursal tiene meta para comparar.");
  }
  return {
    titulo: vendedor.nombre,
    resumen:
      vendedor.ritmo < 0
        ? "Es quien va más abajo de su meta este mes."
        : "Todos los que tienen meta ya llegaron; es quien la rebasa por menos.",
    filas: [filaDeVendedor(vendedor)],
    fuentes: [PANTALLAS.vendedores],
    faltantes: [],
  };
}

/* ------------------------------------------------------------------ un cliente por su nombre */

function filasDeCredito(cliente: Cliente, contexto: ContextoDeVentas): FilaDeRespuesta[] {
  const credito = contexto.creditos?.get(cliente.id);
  if (!credito) return [];
  return [
    {
      etiqueta: "Crédito",
      valor: ETIQUETA_SEMAFORO[credito.semaforo],
      tono: TONO_SEMAFORO[credito.semaforo],
    },
    {
      etiqueta: "Saldo",
      valor: `${formatMoneda(credito.saldo)}, ${formatMoneda(credito.vencido)} vencidos`,
    },
    ...(credito.disponible === undefined
      ? []
      : [{ etiqueta: "Disponible", valor: formatMoneda(credito.disponible) }]),
  ];
}

function filasDeVentas(cliente: Cliente, contexto: ContextoDeVentas): FilaDeRespuesta[] {
  const { ventas, hoy } = contexto;
  if (!ventas) return [];
  const ultimo = ventas.contactos.get(cliente.id) ?? null;
  const abierta = ventas.cotizaciones
    .filter(
      (cotizacion) =>
        cotizacion.clienteId === cliente.id &&
        estadoVisibleCotizacion(cotizacion, hoy) === "ENVIADA",
    )
    .sort((a, b) => a.vigencia.localeCompare(b.vigencia))[0];
  return [
    {
      etiqueta: "Último contacto",
      valor: ultimo === null ? "Sin contacto registrado" : formatFecha(ultimo),
    },
    {
      etiqueta: "Cotización abierta",
      valor: abierta
        ? `${abierta.folio} · ${formatMoneda(abierta.total)} · ${venceEn(abierta, contexto)}`
        : "Ninguna",
    },
  ];
}

/**
 * Si la pregunta nombra a un cliente del vendedor, su crédito, su último
 * contacto y su cotización abierta; si no, `undefined` y contesta el catálogo.
 */
export function responderCliente(
  pregunta: string,
  contexto: ContextoDeVentas,
): RespuestaDelCopiloto | undefined {
  const cliente = clienteMencionado(pregunta, contexto.clientes);
  if (!cliente) return undefined;
  const { creditos, ventas } = contexto;
  const faltantes = [
    ...(creditos ? [] : [solucionDe("credito-y-estado-de-cuenta").nombre]),
    ...(ventas ? [] : [solucionDe("ventas-y-crm").nombre]),
  ];
  if (!creditos && !ventas) {
    return faltaPrenderTodas(cliente.nombre, faltantes);
  }
  return {
    titulo: cliente.nombre,
    resumen: "Su crédito, su último contacto y su cotización abierta.",
    filas: [...filasDeCredito(cliente, contexto), ...filasDeVentas(cliente, contexto)],
    fuentes: [
      { etiqueta: `Ficha de ${cliente.nombre}`, ruta: rutaDeCliente360(cliente.id) },
    ],
    faltantes,
  };
}

export const INTENCIONES_DE_VENTAS: readonly Intencion<ContextoDeVentas>[] = [
  {
    id: "que-hago-hoy",
    pregunta: "¿Qué hago hoy?",
    grupo: AGENDA_Y_ENTREGAS,
    claves: ["hago", "hoy", "agenda", "pendiente", "actividad"],
    perfiles: ["VENDEDOR"],
    responder: queHagoHoy,
  },
  {
    id: "siguiente-visita",
    pregunta: "¿Cuál es mi siguiente visita?",
    grupo: AGENDA_Y_ENTREGAS,
    claves: ["siguiente", "visita", "ruta", "parada"],
    perfiles: ["VENDEDOR"],
    responder: visita,
  },
  {
    id: "entregas",
    pregunta: "¿Qué entregas tengo?",
    grupo: AGENDA_Y_ENTREGAS,
    claves: ["entrega", "pedido", "atrasad"],
    perfiles: ["VENDEDOR"],
    responder: entregas,
  },
  {
    id: "cotizaciones-por-vencer",
    pregunta: "¿Qué cotizaciones están por vencer?",
    grupo: CLIENTES_Y_COTIZACIONES,
    claves: ["cotizacion", "vence", "vigencia"],
    perfiles: ["VENDEDOR"],
    responder: porVencer,
  },
  {
    id: "clientes-sin-contacto",
    pregunta: "¿Qué clientes llevan más tiempo sin contacto?",
    grupo: CLIENTES_Y_COTIZACIONES,
    claves: ["cliente", "contact", "llamar"],
    perfiles: ["VENDEDOR"],
    responder: sinContacto,
  },
  {
    id: "equipo-contra-meta",
    pregunta: "¿Cómo va mi equipo contra la meta?",
    grupo: MI_EQUIPO,
    claves: ["equipo", "meta", "ritmo"],
    perfiles: ["SUPERVISOR"],
    permiso: PERMISO_SUPERVISAR,
    responder: equipo,
  },
  {
    id: "quien-necesita-ayuda",
    pregunta: "¿Quién necesita ayuda hoy?",
    grupo: MI_EQUIPO,
    claves: ["quien", "necesita", "ayuda", "apoyo"],
    perfiles: ["SUPERVISOR"],
    permiso: PERMISO_SUPERVISAR,
    responder: ayuda,
  },
];
