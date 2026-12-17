import { semillaClientes, type Cliente } from "@/modulos/catalogos";
import {
  ENLACES_DEMO,
  semillaContratos,
  semillaLocales,
  type ContratoRenta,
  type Local,
} from "@/modulos/inmuebles";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { GIROS } from "../../dominio/ocupacion";
import type { Giro } from "../../dominio/tipos";
import { mesesDeContrato } from "../dominio/contratos";
import {
  DEPOSITO_POR_OMISION,
  DIAS_VIGENCIA,
  DOCUMENTOS_REQUERIDOS,
  GRACIA_POR_OMISION,
  HORAS_APARTADO,
  PREFIJO_FOLIO_COTIZACION,
  ofertaDe,
  sumarHoras,
  tipoPersonaDe,
} from "../dominio/cotizacion";
import type {
  CotizacionRenta,
  DestinatarioCotizacion,
  DocumentoExpediente,
  EstadoCotizacion,
  OfertaRenta,
  ProspectoRenta,
} from "../dominio/tipos";
import { campanasDemoDe } from "../../operacion/datos/campanas-demo";
import { EXCEPCIONES_DEMO, folioDemo, momentoDemo, type ExcepcionDemo } from "./demo";

/*
 * Cotizaciones de renta sembradas (decisión 17): las siete que enlazan los
 * contratos de 04 (en `CONTRATO_GENERADO` y con sus ids), las dos bajo el
 * mínimo de `demo.ts` y once propias sobre locales disponibles. Solo usa
 * semillas, nunca repositorios: así no depende de lo que haya en el almacén.
 */

/** Prospectos de las cotizaciones propias; los que no traen RFC muestran la decisión 3. */
const PROSPECTOS: readonly ProspectoRenta[] = [
  {
    nombre: "Óptica Visión Clara, S.A. de C.V.",
    rfc: "OVC180925KD2",
    tipoPersona: "MORAL",
    contacto: "81 3344 1290",
    origen: "REDES",
  },
  {
    nombre: "Héctor Salinas Ibarra",
    tipoPersona: "FISICA",
    contacto: "81 2210 5567",
    origen: "REFERIDO",
  },
  {
    nombre: "Panadería La Espiga Dorada, S.A. de C.V.",
    rfc: "PED200611LM8",
    tipoPersona: "MORAL",
    contacto: "33 1567 8821",
    origen: "EVENTO",
  },
  {
    nombre: "Laura Gutiérrez Pineda",
    rfc: "GUPL880704HT1",
    tipoPersona: "FISICA",
    contacto: "laura.gutierrez@correo.ejemplo.mx",
    origen: "SITIO_WEB",
  },
  {
    nombre: "Mascotas Felices del Bajío",
    tipoPersona: "MORAL",
    contacto: "33 4410 2276",
    origen: "LLAMADA",
  },
];

/** Nombres comerciales para los locales que aún no tienen uno. */
const NOMBRES_COMERCIALES: Record<Giro, readonly string[]> = {
  alimentos: ["Tacos El Patrón", "Cafetería Brisa"],
  bienestar: ["Yoga Raíz", "Barbería Clásica"],
  moda: ["Boutique Alameda", "Calzado Andante"],
  salud: ["Consultorio Dental Sonrisa", "Farmacia Vida"],
  servicios: ["Lavandería Burbuja", "Papelería El Lápiz"],
};

/** Las cotizaciones propias por estado, en el orden en que se siembran. */
const PROPIAS: readonly { estado: EstadoCotizacion; dias: number }[] = [
  { estado: "BORRADOR", dias: 2 },
  { estado: "BORRADOR", dias: 6 },
  { estado: "BORRADOR", dias: 3 },
  { estado: "BORRADOR", dias: 9 },
  // Enviadas: una vence en dos días, otra ya venció y dos siguen vigentes.
  { estado: "ENVIADA", dias: 13 },
  { estado: "ENVIADA", dias: 20 },
  { estado: "ENVIADA", dias: 4 },
  { estado: "ENVIADA", dias: 8 },
  { estado: "CANCELADA", dias: 35 },
  { estado: "CANCELADA", dias: 48 },
  { estado: "CANCELADA", dias: 60 },
];

/** Aval o fianza de los expedientes sembrados que lo necesitan. */
const AVALES: readonly string[] = [
  "Fianza Afianzadora del Norte F-20931",
  "Aval: Ramiro Cantú Garza",
  "Fianza Fianzas Regias F-11874",
];

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}-06:00`;
}

function idCotizacion(numero: number): string {
  return `cre-${String(numero).padStart(4, "0")}`;
}

/** Documentos requeridos entregados; con `faltan`, los últimos quedan sin entregar. */
function expedienteDe(
  destinatario: DestinatarioCotizacion,
  clientes: readonly Cliente[],
  entregadoEl: FechaISO,
  faltan = 0,
): DocumentoExpediente[] {
  const requeridos = DOCUMENTOS_REQUERIDOS[tipoPersonaDe(destinatario, clientes)];
  return requeridos
    .slice(0, requeridos.length - faltan)
    .map((tipo) => ({ tipo, entregadoEl }));
}

/** Historial de ofertas: abrió en `lista` y, si se renegoció, cerró en `renta`. */
function ofertasDe(
  terminos: Pick<OfertaRenta, "rentaMensual" | "plazoMeses" | "mesesGracia">,
  lista: number,
  vendedorId: string,
  desde: FechaISO,
): OfertaRenta[] {
  const final = ofertaDe(terminos, vendedorId, momento(desde, "16:00:00"));
  return terminos.rentaMensual === lista
    ? [final]
    : [ofertaDe({ ...terminos, rentaMensual: lista }, vendedorId, momento(desde)), final];
}

interface Contexto {
  hoy: FechaISO;
  prng: Prng;
  clientes: Cliente[];
  locales: Map<string, Local>;
  vendedores: Map<string, string[]>;
}

function localDe(ctx: Contexto, id: string): Local {
  const local = ctx.locales.get(id);
  if (!local) throw new Error(`La semilla de inmuebles ya no trae el local ${id}.`);
  return local;
}

function vendedorDe(ctx: Contexto, sucursalId: string): string {
  const vendedores = ctx.vendedores.get(sucursalId);
  if (!vendedores) throw new Error(`La sucursal ${sucursalId} no tiene vendedores.`);
  return ctx.prng.elegir(vendedores);
}

type CotizacionSinFolio = Omit<CotizacionRenta, "folio">;

/** La cotización que generó un contrato sembrado por 04: mismo local, cliente y términos. */
function cotizacionEnlazada(
  ctx: Contexto,
  cotizacionId: string,
  contrato: ContratoRenta,
): CotizacionSinFolio {
  const local = localDe(ctx, contrato.localId);
  const generada = contrato.creadoEn.slice(0, 10);
  const emitidaEl = sumarDias(generada, -ctx.prng.entero(4, 12));
  const giro = local.giro ?? ctx.prng.elegir(GIROS);
  const destinatario: DestinatarioCotizacion = {
    tipo: "CLIENTE",
    clienteId: contrato.clienteId,
  };
  const vendedorId = vendedorDe(ctx, contrato.sucursalId);
  const terminos = {
    rentaMensual: contrato.rentaMensual,
    plazoMeses: mesesDeContrato(contrato),
    mesesGracia: contrato.mesesGracia,
  };
  const lista = Math.max(contrato.rentaMensual, local.precioVigente);
  return {
    id: cotizacionId,
    sucursalId: contrato.sucursalId,
    localId: contrato.localId,
    destinatario,
    giro,
    nombreComercial: local.nombreComercial ?? ctx.prng.elegir(NOMBRES_COMERCIALES[giro]),
    ...terminos,
    depositoMeses: contrato.depositoMeses,
    inicioContrato: contrato.inicio,
    reglaPactada: contrato.reglaPactada,
    emitidaEl,
    vigenteHasta: sumarDias(emitidaEl, DIAS_VIGENCIA),
    vendedorId,
    estado: "CONTRATO_GENERADO",
    ofertas: ofertasDe(terminos, lista, vendedorId, emitidaEl),
    expediente: expedienteDe(destinatario, ctx.clientes, sumarDias(emitidaEl, 2)),
    aval: ctx.prng.elegir(AVALES),
    creadoEn: momento(emitidaEl),
    actualizadoEn: contrato.creadoEn,
  };
}

/** Las dos cotizaciones bajo el mínimo: la de la excepción aplicada va enviada; la otra, en borrador. */
function cotizacionDemo(ctx: Contexto, excepcion: ExcepcionDemo): CotizacionRenta {
  const local = localDe(ctx, excepcion.localId);
  const aplicada = excepcion.estado === "AUTORIZADA";
  const dias = excepcion.diasDesdeSolicitud;
  const emitidaEl = sumarDias(ctx.hoy, -(dias + 2));
  const enviadaEl = sumarDias(ctx.hoy, -dias);
  const destinatario: DestinatarioCotizacion = {
    tipo: "PROSPECTO",
    prospecto: excepcion.prospecto,
  };
  const terminos = {
    rentaMensual: excepcion.rentaMensual,
    plazoMeses: excepcion.plazoMeses,
    mesesGracia: GRACIA_POR_OMISION,
  };
  return {
    id: excepcion.cotizacionId,
    folio: folioDemo(excepcion, ctx.hoy),
    sucursalId: local.sucursalId,
    localId: local.id,
    destinatario,
    giro: excepcion.giro,
    nombreComercial: excepcion.nombreComercial,
    ...terminos,
    depositoMeses: DEPOSITO_POR_OMISION,
    inicioContrato: sumarDias(ctx.hoy, 30),
    reglaPactada: local.regla,
    emitidaEl,
    vigenteHasta: sumarDias(aplicada ? enviadaEl : emitidaEl, DIAS_VIGENCIA),
    ...(aplicada
      ? {
          apartadoHasta: sumarHoras(
            momentoDemo(ctx.hoy, dias, "10:00:00"),
            HORAS_APARTADO,
          ),
        }
      : {}),
    vendedorId: excepcion.vendedorId,
    estado: aplicada ? "ENVIADA" : "BORRADOR",
    ofertas: ofertasDe(terminos, local.precioVigente, excepcion.vendedorId, emitidaEl),
    expediente: expedienteDe(destinatario, ctx.clientes, enviadaEl, 2),
    creadoEn: momento(emitidaEl),
    actualizadoEn: momentoDemo(ctx.hoy, dias, "10:00:00"),
  };
}

/** Cada tercer prospecto sembrado no vino de ninguna campaña. */
const CADA_CUANTOS_SIN_CAMPANA = 3;

/**
 * El n-ésimo prospecto de las cotizaciones propias con su campaña: una de la
 * sucursal de la cotización, por turno, salvo cada tercero, que llega sin
 * campaña. No usa el generador aleatorio, para no mover el resto de la semilla.
 */
function conCampana(
  prospecto: ProspectoRenta,
  sucursalId: string,
  n: number,
): ProspectoRenta {
  const campanas = campanasDemoDe(sucursalId);
  const campanaId = campanas.at(n % campanas.length);
  return n % CADA_CUANTOS_SIN_CAMPANA === CADA_CUANTOS_SIN_CAMPANA - 1 ||
    campanaId === undefined
    ? prospecto
    : { ...prospecto, campanaId };
}

/** Una cotización propia sobre un local disponible, siempre en el mínimo o arriba. */
function cotizacionPropia(
  ctx: Contexto,
  numero: number,
  local: Local,
  definicion: (typeof PROPIAS)[number],
  indice: number,
): CotizacionSinFolio {
  const { prng, hoy } = ctx;
  const emitidaEl = sumarDias(hoy, -definicion.dias);
  const vendedorId = vendedorDe(ctx, local.sucursalId);
  const prospecto =
    indice % 2 === 0 ? PROSPECTOS[(indice / 2) % PROSPECTOS.length] : undefined;
  const destinatario: DestinatarioCotizacion = prospecto
    ? {
        tipo: "PROSPECTO",
        prospecto: conCampana(prospecto, local.sucursalId, indice / 2),
      }
    : { tipo: "CLIENTE", clienteId: prng.elegir(ctx.clientes).id };
  const giro = prng.elegir(GIROS);
  const terminos = {
    rentaMensual: Math.max(
      local.precioMinimo,
      Math.round(local.precioVigente * (1 - prng.entero(0, 6) / 100)),
    ),
    plazoMeses: prng.elegir([12, 18, 24, 36]),
    mesesGracia: prng.elegir([0, 0, 1]),
  };
  const enviada = definicion.estado === "ENVIADA";
  return {
    id: idCotizacion(numero),
    sucursalId: local.sucursalId,
    localId: local.id,
    destinatario,
    giro,
    nombreComercial: prng.elegir(NOMBRES_COMERCIALES[giro]),
    ...terminos,
    depositoMeses: prng.elegir([1, 2]),
    inicioContrato: sumarDias(emitidaEl, prng.entero(30, 60)),
    reglaPactada: local.regla,
    emitidaEl,
    vigenteHasta: sumarDias(emitidaEl, DIAS_VIGENCIA),
    // El local sigue disponible en la semilla de 04: el apartado de las enviadas ya venció.
    ...(enviada ? { apartadoHasta: sumarHoras(momento(emitidaEl), HORAS_APARTADO) } : {}),
    vendedorId,
    estado: definicion.estado,
    ofertas: ofertasDe(terminos, local.precioVigente, vendedorId, emitidaEl),
    expediente: expedienteDe(destinatario, ctx.clientes, emitidaEl, prng.entero(0, 2)),
    ...(terminos.plazoMeses >= 24 && prng.prob(0.5) ? { aval: prng.elegir(AVALES) } : {}),
    creadoEn: momento(emitidaEl),
    actualizadoEn: momento(emitidaEl),
  };
}

/** Folios `CRE-<año de emisión>-NNNN`; los de las dos de demostración están reservados. */
function conFolio(
  cotizaciones: readonly CotizacionSinFolio[],
  reservados: readonly string[],
): CotizacionRenta[] {
  const folios = [...reservados];
  return cotizaciones
    .toSorted(
      (a, b) => a.emitidaEl.localeCompare(b.emitidaEl) || a.id.localeCompare(b.id),
    )
    .map((cotizacion) => {
      const folio = siguienteFolio(
        PREFIJO_FOLIO_COTIZACION,
        folios,
        anioDe(cotizacion.emitidaEl),
      );
      folios.push(folio);
      return { ...cotizacion, folio };
    });
}

export function semillaCotizaciones(hoy: FechaISO): CotizacionRenta[] {
  const locales = semillaLocales(hoy);
  const contratos = semillaContratos(hoy);
  const vendedores = new Map<string, string[]>();
  for (const usuario of semillaUsuarios(hoy).filter((u) => u.esVendedor)) {
    vendedores.set(usuario.sucursalId, [
      ...(vendedores.get(usuario.sucursalId) ?? []),
      usuario.id,
    ]);
  }
  const ctx: Contexto = {
    hoy,
    prng: crearPrng(semillaDeTexto("inmuebles.cotizaciones")),
    clientes: semillaClientes(hoy).filter((c) => c.activo),
    locales: new Map(locales.map((l) => [l.id, l])),
    vendedores,
  };

  const enlazadas = ENLACES_DEMO.map((enlace) => {
    const contrato = contratos.find((c) => c.id === enlace.contratoId);
    if (!contrato) {
      throw new Error(
        `La semilla de inmuebles ya no trae el contrato ${enlace.contratoId}.`,
      );
    }
    return cotizacionEnlazada(ctx, enlace.cotizacionId, contrato);
  });
  const demo = EXCEPCIONES_DEMO.map((excepcion) => cotizacionDemo(ctx, excepcion));

  const ocupados = new Set(EXCEPCIONES_DEMO.map((e) => e.localId));
  const libres = ctx.prng.barajar(
    locales.filter((l) => l.estatus === "DISPONIBLE" && !ocupados.has(l.id)),
  );
  const primerNumero = ENLACES_DEMO.length + EXCEPCIONES_DEMO.length + 1;
  const propias = PROPIAS.map((definicion, i) =>
    cotizacionPropia(ctx, primerNumero + i, libres[i], definicion, i),
  );

  return [
    ...demo,
    ...conFolio(
      [...enlazadas, ...propias],
      demo.map((c) => c.folio),
    ),
  ].toSorted((a, b) => a.id.localeCompare(b.id));
}
