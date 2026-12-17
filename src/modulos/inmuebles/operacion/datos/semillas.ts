import type { Autorizacion } from "@/nucleo/autorizaciones";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, IDS_VENDEDORES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { sumarHoras } from "../../comercializacion/dominio/cotizacion";
import { autorizacionesDemo } from "../../comercializacion/datos/demo";
import { semillaCotizaciones } from "../../comercializacion/datos/semillas";
import { contratoVigenteDe } from "../../dominio/ocupacion";
import { semillaContratos, semillaLocales } from "../../datos/semillas";
import { ESQUEMA_INICIAL_DE_COMISIONES, comisionesDeFirma } from "../dominio/comisiones";
import type {
  Campana,
  CanalDeCaso,
  CasoDeServicio,
  Comision,
  EsquemaDeComisiones,
  EstatusDeCaso,
  EventoDeCaso,
  OrigenDeProspecto,
  PrioridadDeCaso,
  TipoDeCaso,
} from "../dominio/tipos";
import { CAMPANAS_DEMO, type CampanaDemo } from "./campanas-demo";

/*
 * Semillas de la operación de plazas (sub-plan 12): casos de servicio,
 * comisiones de los contratos con cotización, un esquema por sucursal y cinco
 * campañas. Puras y deterministas; las fechas salen de `hoy`. Solo leen
 * semillas, nunca repositorios, y las importan por ruta relativa: así no
 * dependen del índice del módulo (el índice llega aquí por los servicios).
 */

const PREFIJO_FOLIO_CASO = "CAS";

/** Quien atiende los casos sembrados: el Jefe de mantenimiento. */
const ATIENDE = "usr-015";

function momento(fecha: FechaISO, hora: string): MomentoISO {
  return `${fecha}T${hora}-06:00`;
}

// --- Casos de servicio ------------------------------------------------------

interface DefinicionCaso {
  sucursalId: string;
  tipo: TipoDeCaso;
  prioridad: PrioridadDeCaso;
  canal: CanalDeCaso;
  estatus: EstatusDeCaso;
  descripcion: string;
  /** Días antes de hoy en que se abrió, y la hora. */
  dias: number;
  hora: string;
  /** Horas desde que se abrió hasta la primera respuesta, la resolución y el cierre. */
  respuesta?: number;
  resolucion?: number;
  cierre?: number;
  calificacion?: number;
}

/**
 * Casos sembrados: los primeros recibidos y fuera de meta, luego en atención,
 * resueltos y cerrados con calificación. Ninguno escalado: las órdenes de
 * mantenimiento nacen al escalar.
 */
const CASOS: readonly DefinicionCaso[] = [
  {
    sucursalId: "suc-001",
    tipo: "FUGA",
    prioridad: "ALTA",
    canal: "TELEFONO",
    estatus: "RECIBIDO",
    descripcion: "Gotea el techo del baño del local.",
    dias: 1,
    hora: "09:20:00",
  },
  {
    sucursalId: "suc-001",
    tipo: "FALLA",
    prioridad: "MEDIA",
    canal: "WHATSAPP",
    estatus: "RECIBIDO",
    descripcion: "No encienden las luminarias del aparador.",
    dias: 2,
    hora: "16:45:00",
  },
  {
    sucursalId: "suc-001",
    tipo: "CONSULTA",
    prioridad: "BAJA",
    canal: "CORREO",
    estatus: "RECIBIDO",
    descripcion: "Pregunta por el horario de carga y descarga.",
    dias: 1,
    hora: "18:10:00",
  },
  {
    sucursalId: "suc-001",
    tipo: "DANO",
    prioridad: "MEDIA",
    canal: "PRESENCIAL",
    estatus: "RECIBIDO",
    descripcion: "Se despegó el plafón de la entrada.",
    dias: 0,
    hora: "00:30:00",
  },
  {
    sucursalId: "suc-001",
    tipo: "ACLARACION_FACTURA",
    prioridad: "MEDIA",
    canal: "CORREO",
    estatus: "EN_ATENCION",
    descripcion: "La renta del mes no refleja el descuento pactado.",
    dias: 3,
    hora: "10:05:00",
    respuesta: 6,
  },
  {
    sucursalId: "suc-001",
    tipo: "FALLA",
    prioridad: "ALTA",
    canal: "TELEFONO",
    estatus: "EN_ATENCION",
    descripcion: "Falla el aire acondicionado del local.",
    dias: 2,
    hora: "11:40:00",
    respuesta: 2,
  },
  {
    sucursalId: "suc-001",
    tipo: "FUGA",
    prioridad: "MEDIA",
    canal: "WHATSAPP",
    estatus: "EN_ATENCION",
    descripcion: "Fuga en el lavabo de la bodega.",
    dias: 4,
    hora: "08:15:00",
    respuesta: 30,
  },
  {
    sucursalId: "suc-001",
    tipo: "OTRO",
    prioridad: "BAJA",
    canal: "PRESENCIAL",
    estatus: "RESUELTO",
    descripcion: "Pide un segundo juego de llaves de la cortina.",
    dias: 6,
    hora: "12:00:00",
    respuesta: 20,
    resolucion: 50,
  },
  {
    sucursalId: "suc-001",
    tipo: "FALLA",
    prioridad: "MEDIA",
    canal: "TELEFONO",
    estatus: "RESUELTO",
    descripcion: "Se bota el interruptor del local.",
    dias: 8,
    hora: "17:30:00",
    respuesta: 5,
    resolucion: 26,
  },
  {
    sucursalId: "suc-001",
    tipo: "CONSULTA",
    prioridad: "BAJA",
    canal: "CORREO",
    estatus: "CERRADO",
    descripcion: "Pregunta cómo solicitar la renovación.",
    dias: 9,
    hora: "10:00:00",
    respuesta: 30,
    resolucion: 31,
    cierre: 48,
    calificacion: 5,
  },
  {
    sucursalId: "suc-001",
    tipo: "FUGA",
    prioridad: "ALTA",
    canal: "TELEFONO",
    estatus: "CERRADO",
    descripcion: "Fuga en el medidor de agua.",
    dias: 12,
    hora: "07:50:00",
    respuesta: 1,
    resolucion: 9,
    cierre: 30,
    calificacion: 4,
  },
  {
    sucursalId: "suc-001",
    tipo: "DANO",
    prioridad: "MEDIA",
    canal: "WHATSAPP",
    estatus: "CERRADO",
    descripcion: "Vidrio estrellado en el escaparate.",
    dias: 15,
    hora: "13:25:00",
    respuesta: 28,
    resolucion: 72,
    cierre: 96,
    calificacion: 3,
  },
  {
    sucursalId: "suc-001",
    tipo: "ACLARACION_FACTURA",
    prioridad: "BAJA",
    canal: "CORREO",
    estatus: "CERRADO",
    descripcion: "Solicita el desglose del mantenimiento común.",
    dias: 20,
    hora: "09:00:00",
    respuesta: 10,
    resolucion: 26,
    cierre: 50,
    calificacion: 5,
  },
  {
    sucursalId: "suc-001",
    tipo: "FALLA",
    prioridad: "MEDIA",
    canal: "PRESENCIAL",
    estatus: "CERRADO",
    descripcion: "La cortina eléctrica no sube.",
    dias: 26,
    hora: "15:10:00",
    respuesta: 3,
    resolucion: 20,
    cierre: 44,
    calificacion: 4,
  },
  {
    sucursalId: "suc-002",
    tipo: "FUGA",
    prioridad: "MEDIA",
    canal: "TELEFONO",
    estatus: "RECIBIDO",
    descripcion: "Escurre agua por el muro trasero.",
    dias: 2,
    hora: "10:30:00",
  },
  {
    sucursalId: "suc-002",
    tipo: "FALLA",
    prioridad: "BAJA",
    canal: "CORREO",
    estatus: "RECIBIDO",
    descripcion: "Parpadea el anuncio luminoso.",
    dias: 1,
    hora: "19:00:00",
  },
  {
    sucursalId: "suc-002",
    tipo: "DANO",
    prioridad: "ALTA",
    canal: "WHATSAPP",
    estatus: "EN_ATENCION",
    descripcion: "Se dañó la puerta de emergencia.",
    dias: 1,
    hora: "08:40:00",
    respuesta: 3,
  },
  {
    sucursalId: "suc-002",
    tipo: "CONSULTA",
    prioridad: "BAJA",
    canal: "TELEFONO",
    estatus: "RESUELTO",
    descripcion: "Pregunta por la cuota de publicidad.",
    dias: 5,
    hora: "11:15:00",
    respuesta: 12,
    resolucion: 14,
  },
  {
    sucursalId: "suc-002",
    tipo: "FALLA",
    prioridad: "MEDIA",
    canal: "PRESENCIAL",
    estatus: "CERRADO",
    descripcion: "Sin energía en los contactos del mostrador.",
    dias: 10,
    hora: "16:00:00",
    respuesta: 4,
    resolucion: 22,
    cierre: 40,
    calificacion: 4,
  },
  {
    sucursalId: "suc-002",
    tipo: "OTRO",
    prioridad: "BAJA",
    canal: "CORREO",
    estatus: "CERRADO",
    descripcion: "Solicita permiso para una promoción en el pasillo.",
    dias: 18,
    hora: "12:30:00",
    respuesta: 40,
    resolucion: 60,
    cierre: 90,
    calificacion: 2,
  },
];

/** Bitácora de un caso sembrado, según hasta dónde llegó. */
function bitacoraDe(definicion: DefinicionCaso, abiertoEl: MomentoISO): EventoDeCaso[] {
  const eventos: EventoDeCaso[] = [
    { momento: abiertoEl, usuarioId: ATIENDE, texto: "Caso registrado." },
  ];
  const { respuesta, resolucion, cierre, calificacion } = definicion;
  if (respuesta !== undefined) {
    eventos.push({
      momento: sumarHoras(abiertoEl, respuesta),
      usuarioId: ATIENDE,
      texto: "Primera respuesta: lo revisamos y te avisamos del avance.",
    });
  }
  if (resolucion !== undefined) {
    eventos.push({
      momento: sumarHoras(abiertoEl, resolucion),
      usuarioId: ATIENDE,
      texto: "Caso resuelto.",
    });
  }
  if (cierre !== undefined) {
    eventos.push({
      momento: sumarHoras(abiertoEl, cierre),
      usuarioId: ATIENDE,
      texto: `Caso cerrado con calificación ${calificacion} de 5.`,
    });
  }
  return eventos;
}

export function semillaCasosDeServicio(hoy: FechaISO): CasoDeServicio[] {
  const prng = crearPrng(semillaDeTexto("inmuebles.casosDeServicio"));
  const contratos = semillaContratos(hoy);
  const ocupados = semillaLocales(hoy).filter(
    (local) =>
      local.estatus === "OCUPADO" &&
      contratoVigenteDe(local.id, contratos, hoy) !== undefined,
  );
  const folios: string[] = [];
  return CASOS.map((definicion, indice) => {
    const local = prng.elegir(
      ocupados.filter((candidato) => candidato.sucursalId === definicion.sucursalId),
    );
    const contrato = contratoVigenteDe(local.id, contratos, hoy);
    if (!contrato) throw new Error(`El local ${local.id} ya no tiene contrato vigente.`);
    const abiertoEl = momento(sumarDias(hoy, -definicion.dias), definicion.hora);
    const folio = siguienteFolio(
      PREFIJO_FOLIO_CASO,
      folios,
      anioDe(abiertoEl.slice(0, 10)),
    );
    folios.push(folio);
    const bitacora = bitacoraDe(definicion, abiertoEl);
    const { respuesta, resolucion, cierre, calificacion } = definicion;
    return {
      id: `cas-${String(indice + 1).padStart(4, "0")}`,
      sucursalId: local.sucursalId,
      creadoEn: abiertoEl,
      actualizadoEn: bitacora[bitacora.length - 1].momento,
      folio,
      plazaId: local.plazaId,
      localId: local.id,
      clienteId: contrato.clienteId,
      tipo: definicion.tipo,
      prioridad: definicion.prioridad,
      canal: definicion.canal,
      estatus: definicion.estatus,
      descripcion: definicion.descripcion,
      abiertoEl,
      ...(respuesta === undefined
        ? {}
        : { primeraRespuestaEl: sumarHoras(abiertoEl, respuesta) }),
      ...(resolucion === undefined
        ? {}
        : { resueltoEl: sumarHoras(abiertoEl, resolucion) }),
      ...(cierre === undefined
        ? {}
        : { cerradoEl: sumarHoras(abiertoEl, cierre), calificacion }),
      bitacora,
    };
  });
}

// --- Comisiones -------------------------------------------------------------

/** Días después de generada en que se sembró como pagada una comisión ya vieja. */
const DIAS_PARA_PAGAR_COMISION = 30;

/**
 * Las autorizaciones de demostración de comercialización con id y fechas
 * provisionales: `excepcionQueCubre` solo lee su tipo, origen, estado e importe.
 */
function autorizacionesDeDemostracion(hoy: FechaISO): Autorizacion[] {
  const creadoEn = momento(hoy, "09:00:00");
  return autorizacionesDemo(hoy).map((semilla, indice) => ({
    ...semilla,
    id: `aut-demo-${indice + 1}`,
    folio: semilla.origen.etiqueta,
    creadoEn,
    actualizadoEn: creadoEn,
  }));
}

/**
 * Las comisiones de los contratos vigentes con cotización y vendedor del equipo
 * comercial, con el esquema inicial y el plazo del contrato. Las que se
 * generaron hace más de un mes quedan pagadas.
 */
export function semillaComisiones(hoy: FechaISO): Comision[] {
  const cotizaciones = new Map(
    semillaCotizaciones(hoy).map((cotizacion) => [cotizacion.id, cotizacion]),
  );
  const autorizaciones = autorizacionesDeDemostracion(hoy);
  const esVendedor = (usuarioId: string) => IDS_VENDEDORES_DEMO.includes(usuarioId);
  const comisiones = semillaContratos(hoy).flatMap((contrato) => {
    if (contrato.estado !== "VIGENTE") return [];
    const cotizacion =
      contrato.cotizacionId === undefined
        ? undefined
        : cotizaciones.get(contrato.cotizacionId);
    const generadaEl = contrato.creadoEn.slice(0, 10);
    const pagada = sumarDias(generadaEl, DIAS_PARA_PAGAR_COMISION);
    return comisionesDeFirma(
      contrato,
      cotizacion,
      esVendedor,
      autorizaciones,
      ESQUEMA_INICIAL_DE_COMISIONES,
    ).map((comision) => ({
      ...comision,
      sucursalId: contrato.sucursalId,
      creadoEn: contrato.creadoEn,
      actualizadoEn: contrato.creadoEn,
      generadaEl,
      ...(pagada <= hoy ? { pagadaEl: pagada } : {}),
    }));
  });
  return comisiones.map((comision, indice) => ({
    id: `com-${String(indice + 1).padStart(4, "0")}`,
    ...comision,
  }));
}

export function semillaEsquemasDeComisiones(hoy: FechaISO): EsquemaDeComisiones[] {
  const creadoEn = momento(sumarDias(hoy, -90), "09:00:00");
  return IDS_SUCURSALES_DEMO.map((sucursalId, indice) => ({
    id: `esq-${String(indice + 1).padStart(4, "0")}`,
    sucursalId,
    creadoEn,
    actualizadoEn: creadoEn,
    ...ESQUEMA_INICIAL_DE_COMISIONES,
    mandosMedios: [...ESQUEMA_INICIAL_DE_COMISIONES.mandosMedios],
  }));
}

// --- Campañas ---------------------------------------------------------------

const [REDES, REFERIDOS, EXPO, PORTAL, BROKERS] = CAMPANAS_DEMO;

/** Cada campaña sembrada con su nombre, canal, fechas e inversión. */
const DEFINICIONES_DE_CAMPANA: readonly (CampanaDemo & {
  nombre: string;
  canal: OrigenDeProspecto;
  /** Días antes de hoy en que empezó. */
  inicio: number;
  /** Días después del inicio en que terminó o termina; sin él, sigue abierta. */
  duracion?: number;
  inversion: number;
})[] = [
  {
    ...REDES,
    nombre: "Temporada navideña en redes",
    canal: "REDES",
    inicio: 45,
    duracion: 75,
    inversion: 38_000,
  },
  {
    ...REFERIDOS,
    nombre: "Programa de referidos de locatarios",
    canal: "REFERIDO",
    inicio: 120,
    inversion: 15_000,
  },
  {
    ...EXPO,
    nombre: "Expo Franquicias Monterrey",
    canal: "EVENTO",
    inicio: 70,
    duracion: 3,
    inversion: 52_000,
  },
  {
    ...PORTAL,
    nombre: "Portal inmobiliario Occidente",
    canal: "SITIO_WEB",
    inicio: 60,
    duracion: 90,
    inversion: 24_000,
  },
  {
    ...BROKERS,
    nombre: "Alianza con brokers de Guadalajara",
    canal: "BROKER",
    inicio: 100,
    inversion: 30_000,
  },
];

export function semillaCampanas(hoy: FechaISO): Campana[] {
  return DEFINICIONES_DE_CAMPANA.map((definicion) => {
    const { id, sucursalId } = definicion;
    const inicio = sumarDias(hoy, -definicion.inicio);
    const creadoEn = momento(sumarDias(inicio, -7), "10:00:00");
    return {
      id,
      sucursalId,
      creadoEn,
      actualizadoEn: creadoEn,
      nombre: definicion.nombre,
      canal: definicion.canal,
      inicio,
      ...(definicion.duracion === undefined
        ? {}
        : { fin: sumarDias(inicio, definicion.duracion) }),
      inversion: definicion.inversion,
    };
  });
}
