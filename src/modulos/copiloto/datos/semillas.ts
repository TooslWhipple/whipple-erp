import { semillaClientes } from "@/modulos/catalogos";
import { finDeMes, inicioDeMes, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO } from "@/nucleo/tipos";

import {
  MESES_DE_ENCUESTA,
  TEMAS_DE_ENCUESTA,
  type CanalDeEncuesta,
  type EncuestaDeSatisfaccion,
  type SeguimientoDeEncuesta,
  type TemaDeEncuesta,
  type TipoDeRespuesta,
} from "../dominio/encuestas";

/*
 * Semilla de las encuestas de satisfacción (decisión 10 del sub-plan 18b),
 * determinista y calculada desde `hoy`. Cuántos promotores, pasivos y
 * detractores hay por mes, tema y sucursal es fijo, para que el NPS y el tema
 * que más cae no dependan del día de siembra; al azar van el cliente, el día,
 * la calificación exacta, el canal y el comentario.
 */

const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** El gerente comercial, que atiende a los detractores. */
const USUARIO_QUE_ATIENDE = "usr-009";

const CANALES: readonly CanalDeEncuesta[] = ["WHATSAPP", "CORREO", "PRESENCIAL"];

const TIPO_POR_LETRA: Readonly<Record<string, TipoDeRespuesta>> = {
  P: "PROMOTOR",
  N: "PASIVO",
  D: "DETRACTOR",
};

/** Calificación mínima y máxima que se siembra de cada tipo. */
const CALIFICACIONES: Readonly<Record<TipoDeRespuesta, readonly [number, number]>> = {
  PROMOTOR: [9, 10],
  PASIVO: [7, 8],
  DETRACTOR: [2, 6],
};

/**
 * Las respuestas de un mes por tema, una letra por respuesta (P, N o D), según
 * cuántos meses atrás queda: 0 es el mes en curso y 1 el último completo.
 */
type Mezcla = readonly string[];

/** Dos mezclas que se alternan; la de los meses nones nunca es peor que la de los pares. */
const alternada = (nones: string, pares: string): Mezcla =>
  Array.from({ length: MESES_DE_ENCUESTA }, (_, atras) =>
    atras % 2 === 1 ? nones : pares,
  );

const MEZCLAS: Readonly<Record<string, Readonly<Record<TemaDeEncuesta, Mezcla>>>> = {
  [MATRIZ]: {
    ATENCION: alternada("PPPPN", "PPPNN"),
    // El tema que se cae: de 50 a 33 y, en el último mes completo, a -17.
    ENTREGA: ["PNNDDD", "PPNDDD", "PPPNND", "PPPPND", "PPPPND", "PPPPND"],
    PRECIO: alternada("PND", "PND"),
    CALIDAD: alternada("PPPN", "PPND"),
    FACTURACION: alternada("PPD", "PND"),
    INSTALACIONES: alternada("PN", "PD"),
  },
  [GUADALAJARA]: {
    ATENCION: alternada("PPN", "PPN"),
    ENTREGA: ["PND", "PND", "PPN", "PPN", "PPN", "PPN"],
    PRECIO: alternada("PD", "ND"),
    CALIDAD: alternada("PP", "PN"),
    FACTURACION: alternada("N", "N"),
    INSTALACIONES: alternada("D", "D"),
  },
};

const COMENTARIOS: Readonly<
  Record<TemaDeEncuesta, Readonly<Record<TipoDeRespuesta, readonly string[]>>>
> = {
  ATENCION: {
    PROMOTOR: [
      "Siempre me contestan el mismo día.",
      "Mi asesor conoce bien lo que necesito.",
      "Da gusto que te resuelvan a la primera.",
    ],
    PASIVO: [
      "Buena atención, aunque a veces tardan en regresar la llamada.",
      "Cumplen, pero me gustaría un contacto fijo.",
    ],
    DETRACTOR: [
      "Tuve que llamar tres veces para que me atendieran.",
      "Nadie me avisó que cambió mi asesor.",
    ],
  },
  ENTREGA: {
    PROMOTOR: [
      "Llegó antes de lo prometido.",
      "El chofer avisó la hora y cumplió.",
      "Entrega completa y en buen estado.",
    ],
    PASIVO: [
      "Llegó a tiempo, pero sin avisar la hora.",
      "Todo bien, solo faltó una pieza que repusieron después.",
    ],
    DETRACTOR: [
      "El pedido llegó cinco días tarde y nadie avisó.",
      "Me entregaron incompleto y tuve que parar el trabajo.",
      "Cambiaron la fecha de entrega dos veces.",
    ],
  },
  PRECIO: {
    PROMOTOR: ["Buen precio para la calidad que dan.", "El descuento por volumen ayuda."],
    PASIVO: [
      "El precio es parecido al de otros.",
      "Estaría bien respetar el precio por más tiempo.",
    ],
    DETRACTOR: [
      "Subieron el precio sin avisar.",
      "Encontré lo mismo más barato en otro lado.",
    ],
  },
  CALIDAD: {
    PROMOTOR: ["El material salió muy bueno.", "Llevamos meses sin una sola devolución."],
    PASIVO: ["Buena calidad en general.", "Un lote vino distinto, lo demás bien."],
    DETRACTOR: [
      "Varias piezas llegaron con defecto.",
      "El acabado no es el que nos enseñaron.",
    ],
  },
  FACTURACION: {
    PROMOTOR: ["La factura llega el mismo día.", "Todo claro en el estado de cuenta."],
    PASIVO: ["La factura llega bien, aunque a veces la tengo que pedir."],
    DETRACTOR: [
      "Me facturaron con datos equivocados.",
      "Tardaron dos semanas en corregir una factura.",
    ],
  },
  INSTALACIONES: {
    PROMOTOR: ["La sucursal está limpia y ordenada.", "Fácil llegar y estacionarse."],
    PASIVO: ["Falta espacio para cargar el material."],
    DETRACTOR: [
      "No hay dónde estacionarse.",
      "Esperé de pie casi una hora para recoger mi pedido.",
    ],
  },
};

const NOTAS_DE_SEGUIMIENTO: readonly string[] = [
  "Se llamó al cliente y se acordó una solución.",
  "Se le ofreció una disculpa y se corrigió el problema.",
  "Se visitó al cliente y quedó conforme.",
];

/** Una respuesta por sembrar: de qué mes, sucursal, tema y tipo. */
interface Hueco {
  atras: number;
  sucursalId: string;
  tema: TemaDeEncuesta;
  tipo: TipoDeRespuesta;
}

function huecosDelMes(atras: number): Hueco[] {
  return IDS_SUCURSALES_DEMO.flatMap((sucursalId) =>
    TEMAS_DE_ENCUESTA.flatMap((tema) =>
      [...MEZCLAS[sucursalId][tema][atras]].map((letra) => ({
        atras,
        sucursalId,
        tema,
        tipo: TIPO_POR_LETRA[letra],
      })),
    ),
  );
}

/** El día del mes que es una fecha. */
function diaDelMes(fecha: FechaISO): number {
  return Number(fecha.slice(8, 10));
}

/** Los huecos de los seis meses; del mes en curso, solo la parte que ya pasó. */
function huecos(prng: Prng, hoy: FechaISO): Hueco[] {
  const transcurrido = diaDelMes(hoy) / diaDelMes(finDeMes(hoy));
  return Array.from({ length: MESES_DE_ENCUESTA }, (_, atras) => {
    const delMes = huecosDelMes(atras);
    return atras === 0
      ? prng.barajar(delMes).slice(0, Math.ceil(delMes.length * transcurrido))
      : delMes;
  }).flat();
}

function fechaDelHueco(prng: Prng, hoy: FechaISO, atras: number): FechaISO {
  const inicio = sumarMeses(inicioDeMes(hoy), -atras);
  const dias = diaDelMes(atras === 0 ? hoy : finDeMes(inicio));
  return sumarDias(inicio, prng.entero(0, dias - 1));
}

/**
 * Ya están atendidos los detractores de hace tres meses o más y uno de cada dos
 * de hace dos: así cada sucursal conserva algunos que llevan semanas esperando.
 */
function estaAtendido(atras: number, lugar: number): boolean {
  return atras > 2 || (atras === 2 && lugar % 2 === 1);
}

export function semillaEncuestas(hoy: FechaISO): EncuestaDeSatisfaccion[] {
  const prng = crearPrng(semillaDeTexto("copiloto.encuestas"));
  const sucursalDeUsuario = new Map(
    semillaUsuarios(hoy).map((usuario) => [usuario.id, usuario.sucursalId]),
  );
  const clientes = semillaClientes(hoy)
    .filter((cliente) => cliente.activo)
    .map(({ id, creadoEn, vendedorId }) => ({
      id,
      alta: creadoEn.slice(0, 10),
      sucursalId: vendedorId ? sucursalDeUsuario.get(vendedorId) : undefined,
    }));
  /** Cuántos detractores de hace dos meses lleva cada sucursal. */
  const porAtender = new Map<string, number>();

  const seguimientoDe = (
    { atras, sucursalId }: Hueco,
    fecha: FechaISO,
  ): SeguimientoDeEncuesta | undefined => {
    const lugar = atras === 2 ? (porAtender.get(sucursalId) ?? 0) : 0;
    if (atras === 2) porAtender.set(sucursalId, lugar + 1);
    if (!estaAtendido(atras, lugar)) return undefined;
    return {
      nota: prng.elegir(NOTAS_DE_SEGUIMIENTO),
      usuarioId: USUARIO_QUE_ATIENDE,
      momento: `${sumarDias(fecha, prng.entero(1, 5))}T11:30:00-06:00`,
    };
  };

  const sembradas = huecos(prng, hoy).map((hueco): Omit<EncuestaDeSatisfaccion, "id"> => {
    const { atras, sucursalId, tema, tipo } = hueco;
    const fecha = fechaDelHueco(prng, hoy, atras);
    const cliente = prng.elegir(
      clientes.filter((c) => c.sucursalId === sucursalId && c.alta <= fecha),
    );
    const creadoEn = `${fecha}T12:00:00-06:00`;
    // Un detractor siempre dice por qué; los demás, la mitad de las veces.
    const comenta = tipo === "DETRACTOR" || prng.prob(0.5);
    const base = {
      sucursalId,
      clienteId: cliente.id,
      fecha,
      calificacion: prng.entero(...CALIFICACIONES[tipo]),
      tema,
      canal: prng.elegir(CANALES),
      ...(comenta ? { comentario: prng.elegir(COMENTARIOS[tema][tipo]) } : {}),
      creadoEn,
    };
    const seguimiento = tipo === "DETRACTOR" ? seguimientoDe(hueco, fecha) : undefined;
    return {
      ...base,
      actualizadoEn: seguimiento?.momento ?? creadoEn,
      ...(seguimiento ? { seguimiento } : {}),
    };
  });
  return sembradas
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((encuesta, i) => ({ id: `enc-${String(i + 1).padStart(4, "0")}`, ...encuesta }));
}
