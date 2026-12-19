import { semillaClientes } from "@/modulos/catalogos";
import { sumarHoras } from "@/modulos/inmuebles";
import { fotosDeCatalogo } from "@/nucleo/archivos";
import { sumarDias, sumarMeses } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import { ID_CLIENTE_DEMO_DEL_PORTAL, IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  HORAS_DE_APARTADO,
  TIPOS_DE_ESPACIO,
  esSala,
  siguienteFolioDeContrato,
  tarifaDe,
  unidadDeTarifa,
} from "../dominio/oficinas";
import type {
  ApartadoDeOficina,
  ContratoDeOficina,
  Espacio,
  LugarDeSede,
  PisoDeSede,
  ReservaDeSala,
  SedeDeEspacios,
  TarifaDeEspacio,
  TipoDeEspacio,
  VisitaDeRecepcion,
} from "../dominio/tipos";

/*
 * Semillas de espacios (decisiones 2 y 19 del sub-plan 12b). Deterministas y
 * con todas las fechas calculadas desde `hoy`, la fecha de siembra. Dos sedes
 * con dos pisos de ocho lugares; cada piso deja dos lugares sin espacio. Sin
 * pagos: la mensualidad de oficina la emite la tarea de mensualidades.
 */

const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;

const SEDE_MONTERREY = "sed-0001";
const SEDE_GUADALAJARA = "sed-0002";

/** Ocho lugares por piso: dos filas de cuatro rectángulos en un lienzo de 800 × 328. */
const COLUMNAS = [16, 212, 408, 604];
const FILAS = [16, 172];
const LUGARES: readonly LugarDeSede[] = FILAS.flatMap((y, fila) =>
  COLUMNAS.map((x, columna) => ({
    id: `l${fila * COLUMNAS.length + columna + 1}`,
    x,
    y,
    w: 180,
    h: 140,
  })),
);

function piso(sedeId: string, numero: number): PisoDeSede {
  return {
    id: `${sedeId}-p${numero}`,
    nombre: `Piso ${numero}`,
    lugares: LUGARES.map((lugar) => ({ ...lugar })),
  };
}

/** Desfase horario de las dos sedes sembradas (Monterrey y Guadalajara). */
const DESFASE_DE_LAS_SEDES = "-06:00";

function momento(fecha: FechaISO, hora = "08:00"): MomentoISO {
  return `${fecha}T${hora}:00${DESFASE_DE_LAS_SEDES}`;
}

const SEDES: readonly Omit<SedeDeEspacios, "creadoEn" | "actualizadoEn" | "pisos">[] = [
  {
    id: SEDE_MONTERREY,
    sucursalId: MATRIZ,
    nombre: "Corporativo Monterrey",
    ciudad: "Monterrey",
  },
  {
    id: SEDE_GUADALAJARA,
    sucursalId: GUADALAJARA,
    nombre: "Providencia Guadalajara",
    ciudad: "Guadalajara",
  },
];

export function semillaSedesDeEspacios(hoy: FechaISO): SedeDeEspacios[] {
  return SEDES.map((sede) => ({
    ...sede,
    pisos: [piso(sede.id, 1), piso(sede.id, 2)],
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));
}

/** Tarifario de cada sede: mensual para oficinas, por hora para salas. */
const MONTOS: Readonly<Record<string, Record<TipoDeEspacio, number>>> = {
  [SEDE_MONTERREY]: {
    OFICINA_PRIVADA: 14_500,
    OFICINA_COMPARTIDA: 6_800,
    SALA_DE_JUNTAS: 450,
  },
  [SEDE_GUADALAJARA]: {
    OFICINA_PRIVADA: 12_800,
    OFICINA_COMPARTIDA: 5_900,
    SALA_DE_JUNTAS: 380,
  },
};

export function semillaTarifas(hoy: FechaISO): TarifaDeEspacio[] {
  let consecutivo = 0;
  return SEDES.flatMap((sede) =>
    TIPOS_DE_ESPACIO.map((tipo) => ({
      id: `tar-${String(++consecutivo).padStart(4, "0")}`,
      sucursalId: sede.sucursalId,
      sedeId: sede.id,
      tipo,
      monto: MONTOS[sede.id][tipo],
      unidad: unidadDeTarifa(tipo),
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    })),
  );
}

interface DefinicionEspacio {
  id: string;
  sedeId: string;
  piso: number;
  lugar: number;
  tipo: TipoDeEspacio;
  nombre: string;
  capacidad: number;
  superficieM2: number;
  /** Visible en el plano de disponibilidad; por omisión, sí. */
  enDisponibilidad?: boolean;
  /** Incluido en el link para prospectos; por omisión, sí. */
  enLinkProspectos?: boolean;
  /** Una sala que no se ofrece en la app del cliente; por omisión, toda sala se ofrece. */
  reservableEnApp?: false;
  borrador?: true;
}

const PRIVADA = "OFICINA_PRIVADA";
const COMPARTIDA = "OFICINA_COMPARTIDA";
const SALA = "SALA_DE_JUNTAS";

/** Seis espacios por piso en los lugares 1 a 6: los lugares 7 y 8 quedan libres. */
const ESPACIOS: readonly DefinicionEspacio[] = [
  // Corporativo Monterrey, piso 1: libre, rentada (cliente demo), apartada, rentadas y sala.
  {
    id: "esp-0001",
    sedeId: SEDE_MONTERREY,
    piso: 1,
    lugar: 1,
    tipo: PRIVADA,
    nombre: "Oficina 101",
    capacidad: 4,
    superficieM2: 18,
  },
  {
    id: "esp-0002",
    sedeId: SEDE_MONTERREY,
    piso: 1,
    lugar: 2,
    tipo: PRIVADA,
    nombre: "Oficina 102",
    capacidad: 6,
    superficieM2: 24,
  },
  {
    id: "esp-0003",
    sedeId: SEDE_MONTERREY,
    piso: 1,
    lugar: 3,
    tipo: COMPARTIDA,
    nombre: "Oficina 103",
    capacidad: 8,
    superficieM2: 30,
  },
  {
    id: "esp-0004",
    sedeId: SEDE_MONTERREY,
    piso: 1,
    lugar: 4,
    tipo: PRIVADA,
    nombre: "Oficina 104",
    capacidad: 3,
    superficieM2: 14,
  },
  {
    id: "esp-0005",
    sedeId: SEDE_MONTERREY,
    piso: 1,
    lugar: 5,
    tipo: PRIVADA,
    nombre: "Oficina 105",
    capacidad: 5,
    superficieM2: 20,
  },
  {
    id: "esp-0006",
    sedeId: SEDE_MONTERREY,
    piso: 1,
    lugar: 6,
    tipo: SALA,
    nombre: "Sala Cerro de la Silla",
    capacidad: 10,
    superficieM2: 28,
  },
  // Corporativo Monterrey, piso 2: un borrador y una oficina fuera del link.
  {
    id: "esp-0007",
    sedeId: SEDE_MONTERREY,
    piso: 2,
    lugar: 1,
    tipo: PRIVADA,
    nombre: "Oficina 201",
    capacidad: 4,
    superficieM2: 18,
  },
  {
    id: "esp-0008",
    sedeId: SEDE_MONTERREY,
    piso: 2,
    lugar: 2,
    tipo: PRIVADA,
    nombre: "Oficina 202",
    capacidad: 6,
    superficieM2: 22,
  },
  {
    id: "esp-0009",
    sedeId: SEDE_MONTERREY,
    piso: 2,
    lugar: 3,
    tipo: COMPARTIDA,
    nombre: "Oficina 203",
    capacidad: 10,
    superficieM2: 36,
    enLinkProspectos: false,
  },
  {
    id: "esp-0010",
    sedeId: SEDE_MONTERREY,
    piso: 2,
    lugar: 4,
    tipo: PRIVADA,
    nombre: "Oficina 204",
    capacidad: 0,
    superficieM2: 0,
    borrador: true,
  },
  {
    id: "esp-0011",
    sedeId: SEDE_MONTERREY,
    piso: 2,
    lugar: 5,
    tipo: PRIVADA,
    nombre: "Oficina 205",
    capacidad: 4,
    superficieM2: 16,
  },
  {
    id: "esp-0012",
    sedeId: SEDE_MONTERREY,
    piso: 2,
    lugar: 6,
    tipo: SALA,
    nombre: "Sala Santa Lucía",
    capacidad: 6,
    superficieM2: 18,
  },
  // Providencia Guadalajara, piso 1.
  {
    id: "esp-0013",
    sedeId: SEDE_GUADALAJARA,
    piso: 1,
    lugar: 1,
    tipo: PRIVADA,
    nombre: "Oficina 101",
    capacidad: 4,
    superficieM2: 17,
  },
  {
    id: "esp-0014",
    sedeId: SEDE_GUADALAJARA,
    piso: 1,
    lugar: 2,
    tipo: PRIVADA,
    nombre: "Oficina 102",
    capacidad: 5,
    superficieM2: 21,
  },
  {
    id: "esp-0015",
    sedeId: SEDE_GUADALAJARA,
    piso: 1,
    lugar: 3,
    tipo: PRIVADA,
    nombre: "Oficina 103",
    capacidad: 3,
    superficieM2: 13,
  },
  {
    id: "esp-0016",
    sedeId: SEDE_GUADALAJARA,
    piso: 1,
    lugar: 4,
    tipo: COMPARTIDA,
    nombre: "Oficina 104",
    capacidad: 12,
    superficieM2: 40,
  },
  {
    id: "esp-0017",
    sedeId: SEDE_GUADALAJARA,
    piso: 1,
    lugar: 5,
    tipo: PRIVADA,
    nombre: "Oficina 105",
    capacidad: 6,
    superficieM2: 25,
  },
  {
    id: "esp-0018",
    sedeId: SEDE_GUADALAJARA,
    piso: 1,
    lugar: 6,
    tipo: SALA,
    nombre: "Sala Minerva",
    capacidad: 8,
    superficieM2: 22,
  },
  // Providencia Guadalajara, piso 2: dos salas y una oficina fuera del plano.
  {
    id: "esp-0019",
    sedeId: SEDE_GUADALAJARA,
    piso: 2,
    lugar: 1,
    tipo: PRIVADA,
    nombre: "Oficina 201",
    capacidad: 4,
    superficieM2: 18,
  },
  {
    id: "esp-0020",
    sedeId: SEDE_GUADALAJARA,
    piso: 2,
    lugar: 2,
    tipo: PRIVADA,
    nombre: "Oficina 202",
    capacidad: 2,
    superficieM2: 10,
    enDisponibilidad: false,
    enLinkProspectos: false,
  },
  {
    id: "esp-0021",
    sedeId: SEDE_GUADALAJARA,
    piso: 2,
    lugar: 3,
    tipo: COMPARTIDA,
    nombre: "Oficina 203",
    capacidad: 8,
    superficieM2: 28,
  },
  {
    id: "esp-0022",
    sedeId: SEDE_GUADALAJARA,
    piso: 2,
    lugar: 4,
    tipo: PRIVADA,
    nombre: "Oficina 204",
    capacidad: 4,
    superficieM2: 16,
  },
  {
    id: "esp-0023",
    sedeId: SEDE_GUADALAJARA,
    piso: 2,
    lugar: 5,
    tipo: SALA,
    nombre: "Sala Chapultepec",
    capacidad: 12,
    superficieM2: 32,
  },
  {
    id: "esp-0024",
    sedeId: SEDE_GUADALAJARA,
    piso: 2,
    lugar: 6,
    tipo: SALA,
    nombre: "Sala Tlaquepaque",
    capacidad: 4,
    superficieM2: 12,
    reservableEnApp: false,
  },
];

const SERVICIOS_POR_TIPO: Readonly<Record<TipoDeEspacio, string[]>> = {
  OFICINA_PRIVADA: [
    "Internet",
    "Mobiliario",
    "Limpieza",
    "Recepción",
    "Domicilio fiscal",
  ],
  OFICINA_COMPARTIDA: ["Internet", "Mobiliario", "Limpieza", "Café de cortesía"],
  SALA_DE_JUNTAS: ["Internet", "Pantalla", "Pizarrón"],
};

function sucursalDeSede(sedeId: string): string {
  return sedeId === SEDE_MONTERREY ? MATRIZ : GUADALAJARA;
}

/** El espacio sembrado con ese id; la semilla nunca apunta a uno que no exista. */
function sembrado(espacios: readonly Espacio[], id: string): Espacio {
  const espacio = espacios.find((e) => e.id === id);
  if (!espacio) throw new Error(`La semilla de espacios no trae ${id}.`);
  return espacio;
}

export function semillaEspacios(hoy: FechaISO): Espacio[] {
  return ESPACIOS.map((definicion) => ({
    id: definicion.id,
    sucursalId: sucursalDeSede(definicion.sedeId),
    sedeId: definicion.sedeId,
    pisoId: `${definicion.sedeId}-p${definicion.piso}`,
    lugarId: `l${definicion.lugar}`,
    tipo: definicion.tipo,
    nombre: definicion.nombre,
    capacidad: definicion.capacidad,
    superficieM2: definicion.superficieM2,
    servicios: definicion.borrador ? [] : [...SERVICIOS_POR_TIPO[definicion.tipo]],
    fotos: definicion.borrador
      ? []
      : fotosDeCatalogo("local-servicios", definicion.id, 2),
    publicacion: {
      enDisponibilidad: definicion.enDisponibilidad ?? true,
      enLinkProspectos: definicion.enLinkProspectos ?? true,
      reservableEnApp: esSala(definicion.tipo) && (definicion.reservableEnApp ?? true),
    },
    estado: definicion.borrador ? "BORRADOR" : "PUBLICADO",
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));
}

/** Dos apartados vigentes (Monterrey, piso 1 y piso 2) y uno vencido (Guadalajara). */
export function semillaApartados(hoy: FechaISO): ApartadoDeOficina[] {
  const filas: [string, string, FechaISO, string, ApartadoDeOficina["prospecto"]][] = [
    [
      "apo-0001",
      "esp-0003",
      hoy,
      "09:00",
      { nombre: "Estudio Fiscal Garza", contacto: "81 1234 5678" },
    ],
    [
      "apo-0002",
      "esp-0011",
      sumarDias(hoy, -1),
      "16:00",
      { nombre: "Laura Treviño", contacto: "laura.trevino@correo.mx" },
    ],
    [
      "apo-0003",
      "esp-0017",
      sumarDias(hoy, -5),
      "11:00",
      { nombre: "Consultoría Altamira" },
    ],
  ];
  const espacios = semillaEspacios(hoy);
  return filas.map(([id, espacioId, fecha, hora, prospecto]) => ({
    id,
    sucursalId: sembrado(espacios, espacioId).sucursalId,
    espacioId,
    prospecto,
    apartadoEl: momento(fecha, hora),
    venceEl: sumarHoras(momento(fecha, hora), HORAS_DE_APARTADO),
    creadoEn: momento(fecha, hora),
    actualizadoEn: momento(fecha, hora),
  }));
}

/**
 * Los contratos de oficina: `[espacio, desfase en días del aniversario, meses
 * desde el inicio, plazo en meses, depósito]`. Un desfase negativo pone el
 * aniversario de este mes entre 1 y 2 días antes de hoy, dentro de la ventana
 * de puesta al corriente del 12: la primera corrida emite su mensualidad y no
 * la deja vencida. Uno positivo lo deja para los próximos días.
 */
const CONTRATOS: readonly [string, number, number, number, number][] = [
  ["esp-0002", -1, 4, 12, 2],
  ["esp-0004", -2, 7, 12, 1],
  ["esp-0005", 6, 2, 12, 1],
  ["esp-0007", 9, 5, 24, 2],
  ["esp-0008", 12, 10, 12, 1],
  ["esp-0013", 4, 3, 12, 1],
  ["esp-0014", 8, 6, 18, 2],
  ["esp-0016", 11, 1, 12, 1],
  ["esp-0019", 5, 8, 24, 1],
  ["esp-0021", 13, 2, 12, 1],
];

/** El contrato de oficina del cliente demo del portal: Oficina 102 de Monterrey. */
export const ESPACIO_DEL_CLIENTE_DEMO = "esp-0002";

/** Los titulares: el cliente demo y, para los demás, clientes activos en un orden fijo. */
function titulares(hoy: FechaISO): string[] {
  const prng = crearPrng(semillaDeTexto("espacios.contratos"));
  const otros = prng.barajar(
    semillaClientes(hoy)
      .filter((cliente) => cliente.activo && cliente.id !== ID_CLIENTE_DEMO_DEL_PORTAL)
      .map((cliente) => cliente.id),
  );
  return CONTRATOS.map(([espacioId], i) =>
    espacioId === ESPACIO_DEL_CLIENTE_DEMO ? ID_CLIENTE_DEMO_DEL_PORTAL : otros[i],
  );
}

export function semillaContratosDeOficina(hoy: FechaISO): ContratoDeOficina[] {
  const espacios = semillaEspacios(hoy);
  const tarifas = semillaTarifas(hoy);
  const clientes = titulares(hoy);
  const folios: string[] = [];
  return CONTRATOS.map(([espacioId, desfase, meses, plazo, deposito], i) => {
    const espacio = sembrado(espacios, espacioId);
    const tarifa = tarifaDe(tarifas, espacio.sedeId, espacio.tipo);
    if (!tarifa) throw new Error(`La semilla no trae la tarifa de ${espacioId}.`);
    const inicio = sumarMeses(sumarDias(hoy, desfase), -meses);
    const folio = siguienteFolioDeContrato(folios, inicio);
    folios.push(folio);
    return {
      id: `cof-${String(i + 1).padStart(4, "0")}`,
      sucursalId: espacio.sucursalId,
      folio,
      espacioId,
      clienteId: clientes[i],
      inicio,
      fin: sumarMeses(inicio, plazo),
      rentaMensual: tarifa.monto,
      depositoMeses: deposito,
      estado: "VIGENTE",
      creadoEn: momento(inicio),
      actualizadoEn: momento(inicio),
    };
  });
}

/**
 * Reservas de hoy y de los próximos días, cada una de un titular con contrato
 * vigente en la sede de la sala: `[sala, días desde hoy, inicio, fin]`. La del
 * cliente demo es de mañana en la sala de su piso.
 */
const RESERVAS: readonly [string, number, number, number][] = [
  ["esp-0006", 0, 9, 11],
  ["esp-0006", 0, 13, 14],
  ["esp-0006", 0, 16, 18],
  ["esp-0006", 1, 10, 12],
  ["esp-0012", 0, 11, 13],
  ["esp-0012", 2, 9, 10],
  ["esp-0018", 0, 10, 12],
  ["esp-0018", 1, 15, 17],
  ["esp-0023", 0, 12, 14],
  ["esp-0024", 3, 9, 11],
];

export function semillaReservasDeSala(hoy: FechaISO): ReservaDeSala[] {
  const espacios = semillaEspacios(hoy);
  const contratos = semillaContratosDeOficina(hoy);
  const prng = crearPrng(semillaDeTexto("espacios.reservas"));
  return RESERVAS.map(([salaId, dias, horaInicio, horaFin], i) => {
    const sala = sembrado(espacios, salaId);
    const deLaSede = contratos.filter(
      (contrato) => sembrado(espacios, contrato.espacioId).sedeId === sala.sedeId,
    );
    const demo = salaId === "esp-0006" && dias === 1;
    return {
      id: `rsv-${String(i + 1).padStart(4, "0")}`,
      sucursalId: sala.sucursalId,
      espacioId: salaId,
      clienteId: demo ? ID_CLIENTE_DEMO_DEL_PORTAL : prng.elegir(deLaSede).clienteId,
      fecha: sumarDias(hoy, dias),
      horaInicio,
      horaFin,
      estado: "RESERVADA",
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    };
  });
}

/** Visitas de hoy: `[sede, nombre, empresa, anfitrión, motivo, gafete, llegada, salida]`. */
const VISITAS: readonly [
  string,
  string,
  string | undefined,
  string,
  string,
  string | undefined,
  string,
  string | undefined,
][] = [
  [
    SEDE_MONTERREY,
    "Ana Lucía Pérez",
    "Grupo Industrial del Norte",
    "Oficina 102",
    "Junta de trabajo",
    "G-01",
    "08:40",
    "09:55",
  ],
  [
    SEDE_MONTERREY,
    "Jorge Ibarra",
    "Mensajería Express",
    "Recepción",
    "Entrega de paquete",
    undefined,
    "09:15",
    "09:20",
  ],
  [
    SEDE_MONTERREY,
    "Patricia Salazar",
    undefined,
    "Oficina 104",
    "Entrevista",
    "G-02",
    "10:05",
    undefined,
  ],
  [
    SEDE_MONTERREY,
    "Roberto Cantú",
    "Despacho Cantú y Asociados",
    "Oficina 201",
    "Firma de documentos",
    "G-03",
    "11:30",
    undefined,
  ],
  [
    SEDE_GUADALAJARA,
    "Mónica Ruiz",
    "Soluciones TI de Occidente",
    "Oficina 101",
    "Mantenimiento de red",
    "G-11",
    "09:00",
    "10:30",
  ],
  [
    SEDE_GUADALAJARA,
    "Felipe Navarro",
    undefined,
    "Oficina 104",
    "Reunión con cliente",
    "G-12",
    "12:10",
    undefined,
  ],
];

export function semillaVisitas(hoy: FechaISO): VisitaDeRecepcion[] {
  return VISITAS.map(
    ([sedeId, nombre, empresa, anfitrion, motivo, gafete, llegada, salida], i) => ({
      id: `vis-${String(i + 1).padStart(4, "0")}`,
      sucursalId: sucursalDeSede(sedeId),
      sedeId,
      nombre,
      ...(empresa ? { empresa } : {}),
      anfitrion,
      motivo,
      ...(gafete ? { gafete } : {}),
      llegadaEl: momento(hoy, llegada),
      ...(salida ? { salidaEl: momento(hoy, salida) } : {}),
      creadoEn: momento(hoy, llegada),
      actualizadoEn: momento(hoy, salida ?? llegada),
    }),
  );
}
