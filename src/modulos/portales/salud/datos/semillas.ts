import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import { sumarDias } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { horariosDeJornada } from "../dominio/citas";
import { horariosSugeridos, vigente } from "../dominio/tratamiento";
import type {
  CadaHoras,
  CitaMedica,
  Indicacion,
  Medico,
  Paciente,
  TomaRegistrada,
} from "../dominio/tipos";

/*
 * Semillas de la app de salud (decisión 10 del sub-plan 20b), deterministas y
 * calculadas desde `hoy`, con nombres inventados y sin datos clínicos: cuatro
 * médicos (dos por sucursal), doce pacientes, unas 80 citas de los últimos 60
 * días y los próximos 20, 20 indicaciones y las tomas de los 7 días anteriores
 * a hoy. La paciente de la demo, `pac-0001`, tiene su médico de cabecera en la
 * matriz (consulta los siete días), una cita mañana a las 09:00, otra dentro
 * de 5 días, dos indicaciones vigentes y una adherencia del 81 %. Diseño propio,
 * por validar con Allan.
 */

const DIAS_ATRAS = 60;
const DIAS_ADELANTE = 20;
const CITAS_ALEATORIAS = 78;
const INTENTOS_DE_CITA = 4000;
const DIAS_DE_TOMAS = 7;
/** De cada cinco tomas de `pac-0001`, una queda sin registrar: 34 de 42. */
const CADA_CUANTAS_SE_OMITE = 5;

const LOS_SIETE_DIAS = [1, 2, 3, 4, 5, 6, 7] as const;
const DE_LUNES_A_VIERNES = [1, 2, 3, 4, 5] as const;

interface DefinicionDeMedico {
  nombre: string;
  especialidad: string;
  consultorio: string;
  sucursal: number;
  dias: Medico["diasDeConsulta"];
  horaInicio: string;
  horaFin: string;
  duracionMinutos: number;
}

const MEDICOS: readonly DefinicionDeMedico[] = [
  {
    nombre: "Dra. Elena Garza Rangel",
    especialidad: "Medicina general",
    consultorio: "Consultorio 101",
    sucursal: 0,
    dias: [...LOS_SIETE_DIAS],
    horaInicio: "09:00",
    horaFin: "13:00",
    duracionMinutos: 30,
  },
  {
    nombre: "Dr. Mauricio Leal Cantú",
    especialidad: "Nutrición",
    consultorio: "Consultorio 102",
    sucursal: 0,
    dias: [...DE_LUNES_A_VIERNES],
    horaInicio: "10:00",
    horaFin: "14:00",
    duracionMinutos: 40,
  },
  {
    nombre: "Dr. Ricardo Benavides Ibarra",
    especialidad: "Medicina general",
    consultorio: "Consultorio 201",
    sucursal: 1,
    dias: [...DE_LUNES_A_VIERNES],
    horaInicio: "09:00",
    horaFin: "13:00",
    duracionMinutos: 30,
  },
  {
    nombre: "Dra. Lucía Montemayor Díaz",
    especialidad: "Pediatría",
    consultorio: "Consultorio 202",
    sucursal: 1,
    dias: [...DE_LUNES_A_VIERNES],
    horaInicio: "15:00",
    horaFin: "19:00",
    duracionMinutos: 30,
  },
];

const PACIENTES: readonly (readonly [string, string])[] = [
  ["Andrea Treviño Salinas", "+52 81 5550 0101"],
  ["Marco Antonio Villarreal", "+52 81 5550 0102"],
  ["Daniela Cavazos Pérez", "+52 81 5550 0103"],
  ["Jorge Luis Elizondo", "+52 81 5550 0104"],
  ["Fernanda Garza Leal", "+52 81 5550 0105"],
  ["Ricardo Salazar Cruz", "+52 81 5550 0106"],
  ["Paola Rangel Montemayor", "+52 81 5550 0107"],
  ["Hugo Benavides Díaz", "+52 81 5550 0108"],
  ["Sofía Cantú Ibarra", "+52 81 5550 0109"],
  ["Emilio Treviño Garza", "+52 81 5550 0110"],
  ["Carolina Leal Salinas", "+52 81 5550 0111"],
  ["Rodrigo Villarreal Cruz", "+52 81 5550 0112"],
];

const MOTIVOS: readonly string[] = [
  "Revisión general",
  "Seguimiento de tratamiento",
  "Chequeo anual",
  "Consulta de control",
  "Dudas sobre mi tratamiento",
];

const MEDICAMENTOS: readonly (readonly [string, string])[] = [
  ["Vitamina D3", "1 cápsula"],
  ["Amoxicilina", "500 mg"],
  ["Ibuprofeno", "400 mg"],
  ["Omeprazol", "20 mg"],
  ["Loratadina", "10 mg"],
  ["Complejo B", "1 tableta"],
  ["Paracetamol", "500 mg"],
  ["Hierro", "1 tableta"],
  ["Probióticos", "1 sobre"],
  ["Calcio", "1 tableta"],
];

/** Cada cuántas horas toman las indicaciones de los demás pacientes, por orden. */
const FRECUENCIAS: readonly CadaHoras[] = [24, 12, 8, 24, 12];

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00-06:00`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

export function semillaMedicos(hoy: FechaISO): Medico[] {
  const creado = momento(sumarDias(hoy, -400));
  return MEDICOS.map((medico, i) => ({
    id: idDe("med", i),
    sucursalId: IDS_SUCURSALES_DEMO[medico.sucursal],
    nombre: medico.nombre,
    especialidad: medico.especialidad,
    consultorio: medico.consultorio,
    diasDeConsulta: medico.dias,
    horaInicio: medico.horaInicio,
    horaFin: medico.horaFin,
    duracionMinutos: medico.duracionMinutos,
    creadoEn: creado,
    actualizadoEn: creado,
  }));
}

export function semillaPacientes(hoy: FechaISO): Paciente[] {
  const creado = momento(sumarDias(hoy, -300));
  return PACIENTES.map(([nombre, telefono], i) => ({
    id: idDe("pac", i),
    nombre,
    telefono,
    // La demo vive en la matriz: su médico de cabecera es la doctora de medicina general.
    medicoDeCabeceraId: idDe("med", i % 2 === 0 ? 0 : 2),
    activo: true,
    creadoEn: creado,
    actualizadoEn: creado,
  }));
}

/** Una cita aún sin id; el id llega al ordenar todas. */
type CitaSinId = Omit<CitaMedica, "id">;

export function semillaCitas(hoy: FechaISO): CitaMedica[] {
  const medicos = semillaMedicos(hoy);
  const pacientes = semillaPacientes(hoy);
  const prng = crearPrng(semillaDeTexto("salud-citas"));
  const citas: CitaSinId[] = [];
  const medicoDe = (id: string): Medico => {
    const medico = medicos.find((m) => m.id === id);
    if (!medico) throw new Error(`Semilla de salud: no existe el médico ${id}.`);
    return medico;
  };

  const hay = (medicoId: string, fecha: FechaISO, hora: string) =>
    citas.some((c) => c.medicoId === medicoId && c.fecha === fecha && c.hora === hora);
  const chocaElPaciente = (
    pacienteId: string,
    medicoId: string,
    fecha: FechaISO,
    hora: string,
  ) =>
    citas.some(
      (c) =>
        c.pacienteId === pacienteId &&
        c.fecha === fecha &&
        (c.hora === hora || c.medicoId === medicoId),
    );
  const agregar = (
    pacienteId: string,
    medicoId: string,
    fecha: FechaISO,
    hora: string,
    estado: CitaMedica["estado"],
  ) =>
    citas.push({
      sucursalId: medicoDe(medicoId).sucursalId,
      pacienteId,
      medicoId,
      fecha,
      hora,
      motivo: prng.elegir(MOTIVOS),
      estado,
      creadoEn: momento(sumarDias(fecha, -10)),
      actualizadoEn: momento(sumarDias(fecha, -10)),
    });

  // La paciente de la demo: una cita mañana a la primera hora de su médico y otra en 5 días.
  const cabecera = pacientes[0].medicoDeCabeceraId;
  const horarios = horariosDeJornada(medicoDe(cabecera), sumarDias(hoy, 1));
  agregar(pacientes[0].id, cabecera, sumarDias(hoy, 1), horarios[0], "PROGRAMADA");
  agregar(pacientes[0].id, cabecera, sumarDias(hoy, 5), horarios[2], "PROGRAMADA");

  for (
    let intento = 0;
    intento < INTENTOS_DE_CITA && citas.length < CITAS_ALEATORIAS + 2;
    intento++
  ) {
    const paciente = prng.elegir(pacientes);
    const desplazamiento = prng.entero(-DIAS_ATRAS, DIAS_ADELANTE);
    // Las citas futuras de la paciente de la demo son las dos de arriba.
    if (paciente.id === pacientes[0].id && desplazamiento >= 0) continue;
    const medico = medicoDe(
      prng.prob(0.7) ? paciente.medicoDeCabeceraId : prng.elegir(medicos).id,
    );
    const fecha = sumarDias(hoy, desplazamiento);
    const libres = horariosDeJornada(medico, fecha);
    if (libres.length === 0) continue;
    const hora = prng.elegir(libres);
    if (
      hay(medico.id, fecha, hora) ||
      chocaElPaciente(paciente.id, medico.id, fecha, hora)
    ) {
      continue;
    }
    const cumplida = prng.prob(desplazamiento < 0 ? 0.85 : 0.9);
    agregar(
      paciente.id,
      medico.id,
      fecha,
      hora,
      desplazamiento < 0
        ? cumplida
          ? "ATENDIDA"
          : "CANCELADA"
        : cumplida
          ? "PROGRAMADA"
          : "CANCELADA",
    );
  }

  return citas
    .toSorted((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora))
    .map((cita, i) => ({ ...cita, id: idDe("cit", i) }));
}

export function semillaIndicaciones(hoy: FechaISO): Indicacion[] {
  const prng = crearPrng(semillaDeTexto("salud-indicaciones"));
  const creado = momento(sumarDias(hoy, -40));
  const de = (
    indice: number,
    pacienteId: string,
    medicamento: readonly [string, string],
    cadaHoras: CadaHoras,
    desde: FechaISO,
    hasta: FechaISO,
    nota?: string,
  ): Indicacion => ({
    id: idDe("ind", indice),
    pacienteId,
    medicamento: medicamento[0],
    dosis: medicamento[1],
    cadaHoras,
    desde,
    hasta,
    ...(nota ? { nota } : {}),
    creadoEn: creado,
    actualizadoEn: creado,
  });

  // La paciente de la demo: dos vigentes y una ya terminada.
  const indicaciones: Indicacion[] = [
    de(
      0,
      "pac-0001",
      MEDICAMENTOS[0],
      24,
      sumarDias(hoy, -30),
      sumarDias(hoy, 30),
      "Con el desayuno.",
    ),
    de(
      1,
      "pac-0001",
      MEDICAMENTOS[1],
      8,
      sumarDias(hoy, -10),
      sumarDias(hoy, 4),
      "Termina el tratamiento completo.",
    ),
    de(2, "pac-0001", MEDICAMENTOS[2], 12, sumarDias(hoy, -25), sumarDias(hoy, -12)),
  ];
  for (let i = 0; i < 17; i++) {
    const desde = sumarDias(hoy, -prng.entero(5, 40));
    indicaciones.push(
      de(
        indicaciones.length,
        `pac-${String((i % 11) + 2).padStart(4, "0")}`,
        MEDICAMENTOS[(i + 3) % MEDICAMENTOS.length],
        FRECUENCIAS[i % FRECUENCIAS.length],
        desde,
        sumarDias(desde, prng.entero(10, 60)),
      ),
    );
  }
  return indicaciones;
}

export function semillaTomas(hoy: FechaISO): TomaRegistrada[] {
  const prng = crearPrng(semillaDeTexto("salud-tomas"));
  const tomas: TomaRegistrada[] = [];
  let omitibles = 0;
  for (const indicacion of semillaIndicaciones(hoy)) {
    for (let atras = DIAS_DE_TOMAS; atras >= 1; atras--) {
      const fecha = sumarDias(hoy, -atras);
      if (!vigente(indicacion, fecha)) continue;
      for (const hora of horariosSugeridos(indicacion)) {
        if (indicacion.pacienteId === "pac-0001") {
          omitibles += 1;
          if (omitibles % CADA_CUANTAS_SE_OMITE === 0) continue;
        } else if (!prng.prob(0.75)) {
          continue;
        }
        tomas.push({
          id: idDe("tom", tomas.length),
          indicacionId: indicacion.id,
          fecha,
          hora,
          creadoEn: `${fecha}T${hora}:00-06:00`,
          actualizadoEn: `${fecha}T${hora}:00-06:00`,
        });
      }
    }
  }
  return tomas;
}
