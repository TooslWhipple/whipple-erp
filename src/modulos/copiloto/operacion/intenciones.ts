import { ETIQUETA_SEVERIDAD, TONO_SEVERIDAD } from "@/modulos/bandeja";
import { fraccionVencida } from "@/modulos/finanzas";
import { META_GENERAL, resumenDeTareas } from "@/modulos/tablero";
import { periodosDelMes } from "@/modulos/ventas";
import { mesDe } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMesAnio,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { solucionDe, type IdSolucion } from "@/nucleo/modulos/soluciones";

import type { ContextoDeOperacion } from "../datos/operacion";
import {
  faltaPrender,
  sinDato,
  type FilaDeRespuesta,
  type FuenteDeRespuesta,
  type Intencion,
  type RespuestaDelCopiloto,
} from "../dominio/motor";
import {
  disponibilidadPorZona,
  eficienciaGeneral,
  focosRojos,
  vencenPronto,
  type EficienciaGeneral,
} from "../dominio/operacion";
import {
  PANTALLAS,
  conTope,
  faltaPrenderTodas,
  sinDatoConFaltantes,
} from "../dominio/respuestas";

/*
 * Lo que sabe contestar el copiloto de operación (decisión 7 del sub-plan 18;
 * captura p08-2). Diseño propio, por validar con Allan.
 */

const EN_VIVO = "Estado en vivo";
const REPORTES = "Pídeme un reporte";

/** Deudores que enseña el reporte de cobranza. */
const MAXIMO_DE_DEUDORES = 5;

const SOLUCION_ALERTAS = "alertas-y-mi-bandeja" satisfies IdSolucion;

function focos({ grupos }: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Focos rojos";
  if (grupos === undefined) return faltaPrender(SOLUCION_ALERTAS, titulo);
  const primeros = focosRojos(grupos);
  if (primeros.length === 0) {
    return sinDato(titulo, "No hay focos rojos: nada urgente ni en atención.");
  }
  const total = grupos.reduce((suma, grupo) => suma + grupo.tareas.length, 0);
  const [primero] = primeros;
  return {
    titulo: formatCantidad(total, "foco rojo", "focos rojos"),
    resumen: `${total > primeros.length ? `Van los ${formatNumero(primeros.length)} más vencidos. ` : ""}Empieza por «${primero.alerta.titulo}», de ${primero.modulo}: ${primero.alerta.detalle}`,
    filas: primeros.map(({ alerta, etiqueta, modulo }) => ({
      etiqueta: `${modulo}: ${alerta.titulo}`,
      valor: `${ETIQUETA_SEVERIDAD[alerta.severidad]} · ${etiqueta}`,
      tono: TONO_SEVERIDAD[alerta.severidad],
    })),
    fuentes: [
      PANTALLAS.tableroOperativo,
      ...primeros.map(({ alerta }) => ({ etiqueta: alerta.titulo, ruta: alerta.ruta })),
    ],
    faltantes: [],
  };
}

function textoContraMeta({ diferencia }: EficienciaGeneral): string {
  const meta = `la meta de ${formatPorcentaje(META_GENERAL, 0)}`;
  return diferencia < 0 ? `por debajo de ${meta}` : `cumple ${meta}`;
}

function estadoGeneral(contexto: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Estado general de la operación";
  const { alertas, grupos, cartera, eficiencia } = contexto;
  const filas: FilaDeRespuesta[] = [];
  const fuentes: FuenteDeRespuesta[] = [];
  const apagadas: IdSolucion[] = [];

  if (grupos === undefined) {
    apagadas.push(SOLUCION_ALERTAS);
  } else {
    const { urgentes, atencion } = resumenDeTareas(grupos, alertas ?? []);
    filas.push(
      {
        etiqueta: "Tareas urgentes",
        valor: formatNumero(urgentes),
        tono: urgentes > 0 ? TONO_SEVERIDAD.URGENTE : "verde",
      },
      {
        etiqueta: "Tareas en atención",
        valor: formatNumero(atencion),
        tono: atencion > 0 ? TONO_SEVERIDAD.ATENCION : "verde",
      },
    );
    fuentes.push(PANTALLAS.tableroOperativo);
  }

  if (cartera === undefined) {
    apagadas.push("cuentas-por-cobrar-y-pagar");
  } else {
    const vencida = fraccionVencida(cartera.kpis);
    if (vencida !== undefined) {
      filas.push({
        etiqueta: "Cartera vencida",
        valor: `${formatMoneda(cartera.kpis.vencido)} de ${formatMoneda(cartera.kpis.saldo)}`,
        progreso: vencida,
      });
      fuentes.push(PANTALLAS.cuentasPorCobrar);
    }
  }

  if (eficiencia === undefined) {
    apagadas.push("eficiencia-semanal");
  } else {
    const general = eficienciaGeneral(eficiencia);
    if (general) {
      filas.push({
        etiqueta: "Eficiencia de la semana pasada",
        valor: `${formatPorcentaje(general.porcentaje)}, ${textoContraMeta(general)}`,
        progreso: general.porcentaje,
      });
      fuentes.push(PANTALLAS.eficiencia);
    }
  }

  const faltantes = apagadas.map((id) => solucionDe(id).nombre);
  if (grupos === undefined && cartera === undefined && eficiencia === undefined) {
    return faltaPrenderTodas(titulo, faltantes);
  }
  if (filas.length === 0) {
    return sinDatoConFaltantes(titulo, "Todavía no hay datos que resumir.", faltantes);
  }
  return {
    titulo,
    resumen: "Lo pendiente, la cartera y la eficiencia de la sucursal activa.",
    filas,
    fuentes,
    faltantes,
  };
}

function vencen({ alertas, hoy }: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Qué se vence hoy o mañana";
  if (alertas === undefined) return faltaPrender(SOLUCION_ALERTAS, titulo);
  const proximas = vencenPronto(alertas, hoy);
  if (proximas.length === 0) {
    return sinDato(titulo, "Nada se vence hoy ni mañana.");
  }
  return {
    titulo: `${formatCantidad(proximas.length, "pendiente", "pendientes")} para hoy o mañana`,
    resumen: "Son las alertas con fecha de hoy o de mañana.",
    filas: conTope(
      proximas.map((alerta) => ({
        etiqueta: alerta.titulo,
        valor: alerta.fecha === hoy ? "Hoy" : "Mañana",
        tono: TONO_SEVERIDAD[alerta.severidad],
      })),
    ),
    fuentes: [PANTALLAS.alertas],
    faltantes: [],
  };
}

function ventas({ ventas: kpis, hoy }: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Reporte de ventas";
  if (kpis === undefined) return faltaPrender("ventas-y-crm", titulo);
  const { actual, anterior } = periodosDelMes(hoy);
  const mesActual = formatMesAnio(mesDe(actual.desde));
  const mesAnterior = formatMesAnio(mesDe(anterior.desde));
  const { variacion } = kpis.ventas;
  const comparacion =
    kpis.ventas.anterior === 0
      ? `En ${mesAnterior} no hubo ventas con qué comparar.`
      : `Va ${formatPorcentaje(Math.abs(variacion))} ${variacion < 0 ? "abajo" : "arriba"} de ${mesAnterior}, que ya está completo.`;
  return {
    titulo: `${formatMoneda(kpis.ventas.actual)} vendidos en ${mesActual}`,
    resumen: comparacion,
    filas: [
      {
        etiqueta: `Venta de ${mesAnterior}`,
        valor: formatMoneda(kpis.ventas.anterior),
      },
      { etiqueta: "Ticket promedio", valor: formatMoneda(kpis.ticketPromedio.actual) },
      {
        etiqueta: "Clientes atendidos",
        valor: formatNumero(kpis.clientesAtendidos.actual),
      },
      {
        etiqueta: "Vendedores con venta",
        valor: formatNumero(kpis.vendedoresConVenta.actual),
      },
    ],
    fuentes: [PANTALLAS.vendedores],
    faltantes: [],
  };
}

function cobranza({ cartera }: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Cobranza y riesgo";
  if (cartera === undefined) return faltaPrender("cuentas-por-cobrar-y-pagar", titulo);
  const vencida = fraccionVencida(cartera.kpis);
  if (vencida === undefined) return sinDato(titulo, "No hay cartera con saldo.");
  const { saldo, vencido } = cartera.kpis;
  return {
    titulo: `${formatPorcentaje(vencida)} de la cartera está vencida`,
    resumen: `${formatMoneda(vencido)} vencidos de ${formatMoneda(saldo)} por cobrar.${cartera.deudores.length > 0 ? " Abajo, quiénes deben más." : ""}`,
    filas: [
      {
        etiqueta: "Cartera vencida",
        valor: `${formatMoneda(vencido)} de ${formatMoneda(saldo)}`,
        progreso: vencida,
      },
      ...cartera.deudores.slice(0, MAXIMO_DE_DEUDORES).map((deudor) => ({
        etiqueta: deudor.nombre,
        valor: `${formatMoneda(deudor.saldoVencido)} · ${formatCantidad(deudor.diasDeAtraso, "día", "días")} de atraso`,
      })),
    ],
    fuentes: [PANTALLAS.cuentasPorCobrar],
    faltantes: [],
  };
}

function equipos({ activos }: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Disponibilidad de equipos por zona";
  if (activos === undefined) return faltaPrender("busqueda-por-serie", titulo);
  const zonas = disponibilidadPorZona(activos);
  if (zonas.length === 0) return sinDato(titulo, "No hay equipos registrados.");
  const disponibles = zonas.reduce((suma, zona) => suma + zona.disponibles, 0);
  return {
    titulo: `${formatCantidad(disponibles, "equipo disponible", "equipos disponibles")} de ${formatNumero(activos.length)}`,
    resumen: "La barra dice qué parte de los equipos de cada zona está disponible.",
    filas: zonas.map((zona) => ({
      etiqueta: zona.zona,
      valor: `${formatCantidad(zona.disponibles, "disponible", "disponibles")} · ${formatNumero(zona.operando)} operando · ${formatNumero(zona.enTaller)} en taller`,
      progreso: zona.disponibles / zona.total,
    })),
    fuentes: [PANTALLAS.activos],
    faltantes: [],
  };
}

function eficienciaSemanal({ eficiencia }: ContextoDeOperacion): RespuestaDelCopiloto {
  const titulo = "Eficiencia de la semana pasada";
  if (eficiencia === undefined) return faltaPrender("eficiencia-semanal", titulo);
  const general = eficienciaGeneral(eficiencia);
  if (general === undefined) {
    return sinDato(titulo, "La semana pasada no tuvo etapas de servicio programadas.");
  }
  return {
    titulo: `${formatPorcentaje(general.porcentaje)} de eficiencia la semana pasada`,
    resumen: `En la semana del ${formatFecha(general.semana)}, la operación ${general.diferencia < 0 ? "quedó " : ""}${textoContraMeta(general)}.`,
    filas: [
      {
        etiqueta: "General",
        valor: "Todas las regiones",
        progreso: general.porcentaje,
      },
      ...(general.peorRegion
        ? [
            {
              etiqueta: general.peorRegion.etiqueta,
              valor: "La región más baja",
              progreso: general.peorRegion.porcentaje,
            },
          ]
        : []),
    ],
    fuentes: [PANTALLAS.eficiencia],
    faltantes: [],
  };
}

export const INTENCIONES_DE_OPERACION: readonly Intencion<ContextoDeOperacion>[] = [
  {
    id: "focos-rojos",
    pregunta: "¿Qué focos rojos tengo ahora y qué hago primero?",
    grupo: EN_VIVO,
    claves: ["foco", "rojo", "primero", "urgente", "atender"],
    perfiles: ["DIRECCION"],
    responder: focos,
  },
  {
    id: "estado-general",
    pregunta: "¿Cuál es el estado general de la operación en este momento?",
    grupo: EN_VIVO,
    claves: ["estado", "general", "operacion", "momento", "como va"],
    perfiles: ["DIRECCION"],
    responder: estadoGeneral,
  },
  {
    id: "vence-pronto",
    pregunta: "¿Qué se vence hoy o mañana?",
    grupo: EN_VIVO,
    claves: ["vence", "hoy", "manana"],
    perfiles: ["DIRECCION"],
    responder: vencen,
  },
  {
    id: "ventas",
    pregunta: "Quiero un reporte de ventas",
    grupo: REPORTES,
    claves: ["venta", "vendi", "factur"],
    perfiles: ["DIRECCION"],
    responder: ventas,
  },
  {
    id: "cobranza",
    pregunta: "Reporte de cobranza y riesgo",
    grupo: REPORTES,
    claves: ["cobranza", "riesgo", "cartera", "deud", "cobrar"],
    perfiles: ["DIRECCION"],
    responder: cobranza,
  },
  {
    id: "equipos",
    pregunta: "Reporte de disponibilidad de equipos por zona",
    grupo: REPORTES,
    claves: ["disponib", "equipo", "zona", "taller"],
    perfiles: ["DIRECCION"],
    responder: equipos,
  },
  {
    id: "eficiencia",
    pregunta: "Eficiencia de la semana pasada",
    grupo: REPORTES,
    claves: ["eficiencia", "semana"],
    perfiles: ["DIRECCION"],
    responder: eficienciaSemanal,
  },
];
