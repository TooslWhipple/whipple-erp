import { diasEntre, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { crearPrng, semillaDeTexto } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { CAUSAS, inicioDelPeriodo } from "../dominio/cumplimiento";
import {
  CARGAS_SOCIALES_POR_OMISION,
  esUsuarioInterno,
  siguienteNumeroDeEmpleado,
} from "../dominio/plantilla";
import type {
  CausaDeIncumplimiento,
  Curso,
  Empleado,
  ParametrosDePersonal,
  Participacion,
  ResultadoDeParticipacion,
} from "../dominio/tipos";

/*
 * Semillas de personal (decisiones 3, 12 y 13 del sub-plan 16b), deterministas
 * y calculadas desde `hoy`. Cuarenta empleados: los usuarios internos de la
 * sesión con su `usuarioId`, y el resto inventados. Cada empleado tiene una
 * participación por curso obligatorio (240); se suman la reprogramación a
 * futuro de cada reprogramada de un activo y diez de cursos optativos.
 * Los resultados se reparten en cantidades fijas para que el cumplimiento
 * quede alrededor de 73 % sin importar la fecha de siembra.
 */

const [MATRIZ, GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** Tres zonas por sucursal; los empleados se reparten entre ellas en turno. */
const ZONAS: Readonly<Record<string, readonly string[]>> = {
  [MATRIZ]: ["Monterrey Centro", "San Nicolás", "Santa Catarina"],
  [GUADALAJARA]: ["Guadalajara Centro", "Zapopan", "Tlaquepaque"],
};

type Departamento =
  | "Dirección"
  | "Administración"
  | "Finanzas"
  | "Compras y almacén"
  | "Ventas"
  | "Obra"
  | "Mantenimiento"
  | "Logística";

/** Sueldo mensual mínimo y máximo de cada departamento (entre 12 000 y 85 000). */
const SUELDOS: Record<Departamento, readonly [number, number]> = {
  Dirección: [70_000, 85_000],
  Administración: [18_000, 45_000],
  Finanzas: [20_000, 48_000],
  "Compras y almacén": [14_000, 38_000],
  Ventas: [15_000, 42_000],
  Obra: [16_000, 45_000],
  Mantenimiento: [13_000, 35_000],
  Logística: [12_000, 22_000],
};

/** Qué tanto falta cada departamento a sus cursos: los de campo, más. */
const SESGO_DE_INCUMPLIMIENTO: Record<Departamento, number> = {
  Dirección: 0,
  Administración: 0,
  Finanzas: 0.05,
  "Compras y almacén": 0.1,
  Ventas: 0.15,
  Obra: 0.4,
  Mantenimiento: 0.2,
  Logística: 0.35,
};

/** Departamento de los usuarios internos según su rol; un rol que no esté aquí va a Administración. */
const DEPARTAMENTO_POR_ROL: Readonly<Record<string, Departamento>> = {
  "rol-director": "Dirección",
  "rol-admin": "Administración",
  "rol-finanzas": "Finanzas",
  "rol-contador": "Finanzas",
  "rol-compras": "Compras y almacén",
  "rol-control-obra": "Obra",
  "rol-residente": "Obra",
  "rol-gerente-ventas": "Ventas",
  "rol-vendedor": "Ventas",
  "rol-mantenimiento": "Mantenimiento",
  "rol-operador-campo": "Logística",
  "rol-cajero": "Ventas",
};

/** Una certificación sembrada para que la vigencia y la alerta tengan qué enseñar. */
interface CertificacionDemo {
  clave: string;
  /** Días de hoy a su vencimiento: negativos si ya venció. */
  vence: number;
}

interface EmpleadoInventado {
  nombre: string;
  puesto: string;
  departamento: Departamento;
  sucursalId: string;
  activo?: false;
  certificacion?: CertificacionDemo;
}

/**
 * Los inventados. Con las certificaciones de aquí, la Matriz tiene tres por
 * vencer y dos vencidas, y Guadalajara dos por vencer y una vencida
 * (decisión 13: al menos dos y una, y no más de cinco ni tres por sucursal).
 */
const INVENTADOS: readonly EmpleadoInventado[] = [
  {
    nombre: "Rosa Treviño Garza",
    puesto: "Técnica de mantenimiento",
    departamento: "Mantenimiento",
    sucursalId: MATRIZ,
    certificacion: { clave: "TA-01", vence: 6 },
  },
  {
    nombre: "Javier Saldaña Ríos",
    puesto: "Técnico electricista",
    departamento: "Mantenimiento",
    sucursalId: MATRIZ,
    certificacion: { clave: "SH-01", vence: 18 },
  },
  {
    nombre: "Ernesto Cantú Villarreal",
    puesto: "Oficial de obra",
    departamento: "Obra",
    sucursalId: MATRIZ,
    certificacion: { clave: "PA-01", vence: -5 },
  },
  {
    nombre: "Brenda Leal Quiroga",
    puesto: "Auxiliar administrativa",
    departamento: "Administración",
    sucursalId: MATRIZ,
  },
  {
    nombre: "Iván Garza Lozano",
    puesto: "Almacenista",
    departamento: "Compras y almacén",
    sucursalId: MATRIZ,
    certificacion: { clave: "PC-01", vence: -20 },
  },
  {
    nombre: "Karla Zambrano Elizondo",
    puesto: "Auxiliar contable",
    departamento: "Finanzas",
    sucursalId: MATRIZ,
  },
  {
    nombre: "Miguel Ángel Rocha",
    puesto: "Chofer repartidor",
    departamento: "Logística",
    sucursalId: MATRIZ,
    certificacion: { clave: "MD-01", vence: 27 },
  },
  {
    nombre: "Alma Rodríguez Peña",
    puesto: "Ejecutiva de ventas",
    departamento: "Ventas",
    sucursalId: MATRIZ,
  },
  {
    nombre: "Tomás Benavides Salas",
    puesto: "Ayudante general",
    departamento: "Obra",
    sucursalId: MATRIZ,
    activo: false,
  },
  {
    nombre: "Leticia Garza Ochoa",
    puesto: "Recepcionista",
    departamento: "Administración",
    sucursalId: MATRIZ,
  },
  {
    nombre: "Arturo Jiménez Navarro",
    puesto: "Gerente de sucursal",
    departamento: "Dirección",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Verónica Ruvalcaba Díaz",
    puesto: "Administradora de sucursal",
    departamento: "Administración",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Fernando Gutiérrez Anaya",
    puesto: "Técnico de mantenimiento",
    departamento: "Mantenimiento",
    sucursalId: GUADALAJARA,
    certificacion: { clave: "SH-01", vence: 10 },
  },
  {
    nombre: "Rocío Partida Medina",
    puesto: "Técnica de mantenimiento",
    departamento: "Mantenimiento",
    sucursalId: GUADALAJARA,
    certificacion: { clave: "TA-01", vence: 24 },
  },
  {
    nombre: "Óscar Velázquez Luna",
    puesto: "Almacenista",
    departamento: "Compras y almacén",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Mónica Hernández Ávila",
    puesto: "Compradora",
    departamento: "Compras y almacén",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Raymundo Pérez Orozco",
    puesto: "Chofer repartidor",
    departamento: "Logística",
    sucursalId: GUADALAJARA,
    certificacion: { clave: "PA-01", vence: -12 },
  },
  {
    nombre: "Silvia Torres Barajas",
    puesto: "Ejecutiva de ventas",
    departamento: "Ventas",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Alberto Castañeda Ruiz",
    puesto: "Ejecutivo de ventas",
    departamento: "Ventas",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Patricia Lomelí Gómez",
    puesto: "Auxiliar contable",
    departamento: "Finanzas",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Juan Carlos Ibarra Mejía",
    puesto: "Oficial de obra",
    departamento: "Obra",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Héctor Mora Sandoval",
    puesto: "Ayudante general",
    departamento: "Obra",
    sucursalId: GUADALAJARA,
  },
  {
    nombre: "Esperanza Campos Ríos",
    puesto: "Auxiliar administrativa",
    departamento: "Administración",
    sucursalId: GUADALAJARA,
    activo: false,
  },
  {
    nombre: "Ramón Aceves Cárdenas",
    puesto: "Chofer repartidor",
    departamento: "Logística",
    sucursalId: GUADALAJARA,
  },
];

/** Quién toma un curso optativo (los primeros activos de esos departamentos) y cómo le fue. */
interface TomaOptativa {
  departamentos: readonly Departamento[];
  resultados: readonly ResultadoDeParticipacion[];
}

interface DefinicionDeCurso extends Pick<
  Curso,
  "clave" | "nombre" | "obligatorio" | "vigenciaMeses"
> {
  optativa?: TomaOptativa;
}

/** Los ocho cursos (decisión 3): seis obligatorios y dos optativos. */
const CURSOS: readonly DefinicionDeCurso[] = [
  { clave: "SH-01", nombre: "Seguridad e higiene", obligatorio: true, vigenciaMeses: 12 },
  { clave: "PA-01", nombre: "Primeros auxilios", obligatorio: true, vigenciaMeses: 12 },
  { clave: "TA-01", nombre: "Trabajo en alturas", obligatorio: true, vigenciaMeses: 12 },
  { clave: "MD-01", nombre: "Manejo defensivo", obligatorio: true, vigenciaMeses: 24 },
  {
    clave: "PC-01",
    nombre: "Protección civil y evacuación",
    obligatorio: true,
    vigenciaMeses: 12,
  },
  { clave: "CE-01", nombre: "Código de ética", obligatorio: true },
  {
    clave: "EX-01",
    nombre: "Excel intermedio",
    obligatorio: false,
    optativa: {
      departamentos: ["Administración", "Finanzas"],
      resultados: [
        "CUMPLIDA",
        "CUMPLIDA",
        "NO_CUMPLIDA",
        "CUMPLIDA",
        "CUMPLIDA",
        "CUMPLIDA",
      ],
    },
  },
  {
    clave: "MC-01",
    nombre: "Operación segura de montacargas",
    obligatorio: false,
    vigenciaMeses: 24,
    optativa: {
      departamentos: ["Compras y almacén", "Logística"],
      resultados: ["CUMPLIDA", "CUMPLIDA", "CUMPLIDA", "NO_CUMPLIDA"],
    },
  },
];

/** Reparto fijo de las participaciones obligatorias que no son certificaciones de demostración. */
const POR_REGISTRAR = 10;
const NO_CUMPLIDAS_POR_CAUSA: Record<CausaDeIncumplimiento, number> = {
  REPROGRAMACION: 26,
  CARGA_DE_TRABAJO: 15,
  INCAPACIDAD_O_PERMISO: 10,
  SIN_AVISO: 7,
  OTRA: 4,
};
/** La causa de un optativo no cumplido. */
const CAUSA_EN_OPTATIVOS: CausaDeIncumplimiento = "CARGA_DE_TRABAJO";

/** Ingresos entre poco más de dos y diez años atrás: antes de toda participación sembrada. */
const DIAS_DE_INGRESO: readonly [number, number] = [760, 3650];
/** Las «por registrar» son de los últimos días. */
const DIAS_POR_REGISTRAR: readonly [number, number] = [1, 10];
/** Las reprogramadas se vuelven a programar en las próximas semanas. */
const DIAS_DE_REPROGRAMACION: readonly [number, number] = [3, 45];

function momento(fecha: FechaISO, hora = "09:00:00"): MomentoISO {
  return `${fecha}T${hora}-06:00`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function redondearACien(valor: number): number {
  return Math.round(valor / 100) * 100;
}

interface DefinicionDeEmpleado {
  nombre: string;
  puesto: string;
  departamento: Departamento;
  sucursalId: string;
  activo: boolean;
  usuarioId?: string;
  certificacion?: CertificacionDemo;
}

/** Los usuarios internos de la sesión y después los inventados. */
function definiciones(hoy: FechaISO): DefinicionDeEmpleado[] {
  const usuarios = semillaUsuarios(hoy)
    .filter(esUsuarioInterno)
    .map((usuario): DefinicionDeEmpleado => ({
      nombre: usuario.nombre,
      puesto: usuario.cargo,
      departamento: DEPARTAMENTO_POR_ROL[usuario.rolId] ?? "Administración",
      sucursalId: usuario.sucursalId,
      activo: true,
      usuarioId: usuario.id,
    }));
  const inventados = INVENTADOS.map((inventado): DefinicionDeEmpleado => ({
    ...inventado,
    activo: inventado.activo ?? true,
  }));
  return [...usuarios, ...inventados];
}

/** Cada empleado con la definición de la que sale. */
function empleadosSembrados(
  hoy: FechaISO,
): { empleado: Empleado; definicion: DefinicionDeEmpleado }[] {
  const prng = crearPrng(semillaDeTexto("personal.empleados"));
  const enTurno = new Map<string, number>();
  const numeros: string[] = [];
  return definiciones(hoy).map((definicion, indice) => {
    const turno = enTurno.get(definicion.sucursalId) ?? 0;
    enTurno.set(definicion.sucursalId, turno + 1);
    const zonas = ZONAS[definicion.sucursalId];
    const [minimo, maximo] = SUELDOS[definicion.departamento];
    const numero = siguienteNumeroDeEmpleado(numeros);
    numeros.push(numero);
    const empleado: Empleado = {
      id: idDe("emp", indice),
      sucursalId: definicion.sucursalId,
      numero,
      nombre: definicion.nombre,
      puesto: definicion.puesto,
      departamento: definicion.departamento,
      zona: zonas[turno % zonas.length],
      sueldoMensual: redondearACien(prng.entero(minimo, maximo)),
      ingreso: sumarDias(hoy, -prng.entero(...DIAS_DE_INGRESO)),
      activo: definicion.activo,
      ...(definicion.usuarioId ? { usuarioId: definicion.usuarioId } : {}),
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    };
    return { empleado, definicion };
  });
}

export function semillaEmpleados(hoy: FechaISO): Empleado[] {
  return empleadosSembrados(hoy).map(({ empleado }) => empleado);
}

/** Cada curso con la definición de la que sale. */
function cursosSembrados(
  hoy: FechaISO,
): { curso: Curso; definicion: DefinicionDeCurso }[] {
  return CURSOS.map(({ optativa, ...definicion }, indice) => ({
    curso: {
      ...definicion,
      id: idDe("cur", indice),
      activo: true,
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    },
    definicion: { ...definicion, optativa },
  }));
}

export function semillaCursos(hoy: FechaISO): Curso[] {
  return cursosSembrados(hoy).map(({ curso }) => curso);
}

export function semillaParametros(hoy: FechaISO): ParametrosDePersonal[] {
  return [
    {
      id: "ppe-0001",
      cargasSociales: CARGAS_SOCIALES_POR_OMISION,
      creadoEn: momento(hoy),
      actualizadoEn: momento(hoy),
    },
  ];
}

type ParticipacionNueva = Omit<Participacion, "id" | "creadoEn" | "actualizadoEn">;

function programada(
  empleado: Empleado,
  curso: Curso,
  programadaPara: FechaISO,
): ParticipacionNueva {
  return {
    sucursalId: empleado.sucursalId,
    empleadoId: empleado.id,
    cursoId: curso.id,
    programadaPara,
  };
}

function resuelta(
  empleado: Empleado,
  curso: Curso,
  programadaPara: FechaISO,
  resultado: ResultadoDeParticipacion,
  causa?: CausaDeIncumplimiento,
): ParticipacionNueva {
  return {
    ...programada(empleado, curso, programadaPara),
    resultado,
    ...(causa ? { causa } : {}),
    registradaEn: momento(programadaPara, "18:00:00"),
  };
}

export function semillaParticipaciones(hoy: FechaISO): Participacion[] {
  const prng = crearPrng(semillaDeTexto("personal.participaciones"));
  const empleados = empleadosSembrados(hoy);
  const cursos = cursosSembrados(hoy);
  const desde = inicioDelPeriodo(hoy);
  const diasDelPeriodo = diasEntre(desde, hoy);
  const fechaResuelta = () => sumarDias(desde, prng.entero(0, diasDelPeriodo - 1));
  const filas: ParticipacionNueva[] = [];

  // Las certificaciones de demostración, cumplidas para vencer el día fijado; los
  // demás pares, con una clave que pone primero a los departamentos que más faltan.
  const pares: { empleado: Empleado; curso: Curso; clave: number }[] = [];
  for (const { empleado, definicion } of empleados) {
    for (const { curso } of cursos.filter(({ curso }) => curso.obligatorio)) {
      const { certificacion } = definicion;
      if (certificacion?.clave === curso.clave && curso.vigenciaMeses !== undefined) {
        const vence = sumarDias(hoy, certificacion.vence);
        filas.push(
          resuelta(empleado, curso, sumarMeses(vence, -curso.vigenciaMeses), "CUMPLIDA"),
        );
      } else {
        const sesgo = SESGO_DE_INCUMPLIMIENTO[definicion.departamento];
        pares.push({ empleado, curso, clave: prng.siguiente() + sesgo });
      }
    }
  }

  // Los primeros no cumplen; de los demás, unos activos quedan por registrar.
  pares.sort((a, b) => b.clave - a.clave);
  const causas = prng.barajar(
    CAUSAS.flatMap((causa) =>
      Array.from({ length: NO_CUMPLIDAS_POR_CAUSA[causa] }, () => causa),
    ),
  );
  const resto = prng.barajar(pares.slice(causas.length));
  const porRegistrar = new Set(
    resto.filter((par) => par.empleado.activo).slice(0, POR_REGISTRAR),
  );
  for (const [indice, { empleado, curso }] of pares.slice(0, causas.length).entries()) {
    const causa = causas[indice];
    filas.push(resuelta(empleado, curso, fechaResuelta(), "NO_CUMPLIDA", causa));
    if (causa === "REPROGRAMACION" && empleado.activo) {
      filas.push(
        programada(
          empleado,
          curso,
          sumarDias(hoy, prng.entero(...DIAS_DE_REPROGRAMACION)),
        ),
      );
    }
  }
  for (const par of resto) {
    filas.push(
      porRegistrar.has(par)
        ? programada(
            par.empleado,
            par.curso,
            sumarDias(hoy, -prng.entero(...DIAS_POR_REGISTRAR)),
          )
        : resuelta(par.empleado, par.curso, fechaResuelta(), "CUMPLIDA"),
    );
  }

  // Los optativos, de los primeros activos de los departamentos que los toman.
  for (const { curso, definicion } of cursos) {
    const { optativa } = definicion;
    if (!optativa) continue;
    const candidatos = empleados
      .filter(
        ({ empleado, definicion: d }) =>
          empleado.activo && optativa.departamentos.includes(d.departamento),
      )
      .slice(0, optativa.resultados.length);
    for (const [indice, { empleado }] of candidatos.entries()) {
      const resultado = optativa.resultados[indice];
      filas.push(
        resuelta(
          empleado,
          curso,
          fechaResuelta(),
          resultado,
          resultado === "NO_CUMPLIDA" ? CAUSA_EN_OPTATIVOS : undefined,
        ),
      );
    }
  }

  return filas.map((fila, indice) => ({
    ...fila,
    id: idDe("par", indice),
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));
}
