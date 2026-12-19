import {
  formatCantidad,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { Coordenadas, PuntoMapa } from "@/nucleo/geo";

import { sumarMinutos } from "../dominio/horario";
import {
  MINUTOS_POR_PARADA,
  avanceDeRuta,
  horariosDeRuta,
  tramosDeRuta,
  unDecimal,
} from "../dominio/rutas";
import type { HoraDelDia, ParametrosDeTraslado, RutaDeReparto } from "../dominio/tipos";
import {
  alertaTiempoEnAuto,
  costoDeTraslado,
  litrosDeTraslado,
  tiempoEnAuto,
  ventaPorPesoDeGasolina,
  type ResumenDeGasolina,
} from "../dominio/traslados";

/* Tarjetas y listas de la ruta del día (paso 14): puros, sin leer repositorios. */

export interface FilaDeTraslado {
  desde: string;
  hasta: string;
  /** Llegada planeada al destino del tramo. */
  llegada: HoraDelDia;
  minutos: number;
  km: number;
}

export interface Traslados {
  filas: FilaDeTraslado[];
  minutos: number;
  km: number;
  /** «N min · N km ida y vuelta» */
  total: string;
}

const NOMBRE_BASE = "Sucursal";

/**
 * Lista «Traslados»: de dónde a dónde, la llegada planeada, los minutos y los
 * km de cada tramo, incluido el regreso a la base, y el total.
 */
export function trasladosDeRuta(entrada: {
  salida: HoraDelDia;
  base: Coordenadas;
  /** Las paradas en orden, con su ubicación. */
  puntos: readonly PuntoMapa[];
  nombreDe: (puntoId: string) => string;
}): Traslados {
  const { salida, base, puntos, nombreDe } = entrada;
  const tramos = tramosDeRuta(base, puntos);
  const llegadas = horariosDeRuta(salida, base, puntos);
  const filas = tramos.map((t, i): FilaDeTraslado => {
    const regreso = t.hasta === null;
    return {
      desde: t.desde === null ? NOMBRE_BASE : nombreDe(t.desde),
      hasta: regreso ? NOMBRE_BASE : nombreDe(t.hasta ?? ""),
      llegada: regreso
        ? sumarMinutos(llegadas[i - 1], MINUTOS_POR_PARADA + t.minutos)
        : llegadas[i],
      minutos: t.minutos,
      km: t.km,
    };
  });
  const minutos = filas.reduce((s, f) => s + f.minutos, 0);
  const km = unDecimal(filas.reduce((s, f) => s + f.km, 0));
  return {
    filas,
    minutos,
    km,
    total: `${formatNumero(minutos)} min · ${formatNumero(km)} km ida y vuelta`,
  };
}

export interface TarjetasDeEficiencia {
  kmDeHoy: number;
  kmDelPlan: number;
  costo: number;
  litros: number;
  minutosEnAuto: number;
  fraccionEnAuto: number;
  /** «Demasiado tiempo en el auto». */
  alertaEnAuto: boolean;
  /** «—» sin venta o sin costo. */
  ventaPorPeso: string;
  textos: { km: string; costo: string; tiempo: string; ventaPorPeso: string };
}

/** Las cuatro tarjetas de «Eficiencia de los desplazamientos». */
export function tarjetasDeEficiencia(entrada: {
  kmDeHoy: number;
  kmDelPlan: number;
  parametros: Pick<ParametrosDeTraslado, "costoPorKm" | "rendimientoKmPorLitro">;
  ventaDelDia: number;
}): TarjetasDeEficiencia {
  const { kmDeHoy, kmDelPlan, parametros, ventaDelDia } = entrada;
  const costo = costoDeTraslado(kmDelPlan, parametros);
  const litros = litrosDeTraslado(kmDelPlan, parametros);
  const tiempo = tiempoEnAuto(kmDelPlan);
  const porPeso = ventaPorPesoDeGasolina(ventaDelDia, costo);
  const ventaPorPeso = porPeso === null ? "—" : formatMoneda(unDecimal(porPeso));
  return {
    kmDeHoy,
    kmDelPlan,
    costo,
    litros,
    minutosEnAuto: tiempo.minutos,
    fraccionEnAuto: tiempo.fraccion,
    alertaEnAuto: alertaTiempoEnAuto(kmDelPlan),
    ventaPorPeso,
    textos: {
      km: `${formatNumero(kmDeHoy)} de ${formatNumero(kmDelPlan)} km`,
      costo: `${formatMoneda(costo)} · ${formatNumero(litros)} l`,
      tiempo: `${formatPorcentaje(tiempo.fraccion, 0)} · ${formatNumero(tiempo.minutos)} min`,
      ventaPorPeso: porPeso === null ? "—" : `${ventaPorPeso} por peso`,
    },
  };
}

/** Texto del aviso de gasolina: si el costo de lo que falta hoy cabe en el tope. */
export function avisoDeGasolina(resumen: ResumenDeGasolina): string {
  if (resumen.teAlcanza) {
    return `Te alcanza para tu plan de hoy: te quedan ${formatMoneda(resumen.restante)} del tope (≈ ${formatNumero(resumen.kmRestantes)} km).`;
  }
  return `No te alcanza para tu plan de hoy: lo que falta cuesta ${formatMoneda(resumen.costoQueFalta)} y te quedan ${formatMoneda(resumen.restante)} del tope. Pide gasolina adicional.`;
}

/** Avance de la ruta de visitas: «N de M visitas». */
export function avanceDeVisitas(ruta: Pick<RutaDeReparto, "paradas">): {
  hechas: number;
  total: number;
  texto: string;
} {
  const { hechas, total } = avanceDeRuta({ tipo: "VISITAS", paradas: ruta.paradas });
  return {
    hechas,
    total,
    texto: `${formatNumero(hechas)} de ${formatCantidad(total, "visita", "visitas")}`,
  };
}

/** Signos que ya cierran una oración: tras ellos no se agrega otro punto. */
const CIERRE_DE_ORACION = /[.!?…]$/;

/**
 * Cierra `texto` con punto, salvo que ya termine en un signo de cierre (una
 * razón social como «… S.A. de C.V.» ya lo trae y no debe quedar «C.V..»).
 */
export function conPuntoFinal(texto: string): string {
  const limpio = texto.trimEnd();
  return CIERRE_DE_ORACION.test(limpio) ? limpio : `${limpio}.`;
}

/** Descripción del diálogo «Omitir»: qué parada se omite y qué se pide. */
export function descripcionDeOmitir(orden: number, nombreCliente: string): string {
  return `${conPuntoFinal(`Parada ${formatNumero(orden)}: ${nombreCliente}`)} Escribe por qué no la visitas hoy.`;
}
