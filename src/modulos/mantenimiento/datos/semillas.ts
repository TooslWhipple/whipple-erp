import { semillaClientes, semillaProveedores } from "@/modulos/catalogos";
import { semillaFacturasSat } from "@/modulos/finanzas";
import { semillaProyectos, type Proyecto } from "@/modulos/proyectos";
import { fotosDeCatalogo } from "@/nucleo/archivos";
import { anioDe, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  equipoDeOrden,
  estaEnTaller,
  estaFuera,
  etiquetaDeActivo,
  porId,
  sedeIdDe,
  tipoDe,
} from "../dominio/activos";
import {
  CATEGORIA_FOTO,
  PREFIJO_FOLIO_ORDEN,
  facturasLigables,
} from "../dominio/ordenes";
import { consumoDelCentro } from "../dominio/presupuesto";
import { MESES, numeroDeMes, ordenDePlan, planTocaEnMes } from "../dominio/preventivo";
import { COMPONENTE_CILINDRO } from "../dominio/talleres";
import type {
  Activo,
  CategoriaMantenimiento,
  CentroDeMantenimiento,
  EstatusActivo,
  EstatusOrden,
  IngresoATaller,
  OrdenDeMantenimiento,
  PlanPreventivo,
  PresupuestoDeMantenimiento,
  Recall,
  Sede,
  TipoDeEquipo,
  TipoOrden,
  UbicacionActivo,
} from "../dominio/tipos";
import {
  CENTRO_DEMO_ID,
  CENTRO_DEMO_NOMBRE,
  MONTO_PRESUPUESTO_DEMO,
  ORDENES_PREVIAS_DEMO,
  ORDEN_DEMO,
  SUCURSAL_DEMO,
  type OrdenDelCentroDemo,
} from "./demo";

/*
 * Semilla de mantenimiento y activos (decisión 16): pura, determinista y
 * relativa a la fecha de siembra. Ocho tipos de equipo (dos armables), seis
 * talleres y tres almacenes, entre 260 y 290 activos, unos 60 ingresos a
 * taller, un centro por proyecto, por taller y uno general por sucursal, 15
 * planes preventivos y unas 120 órdenes. Toda orden cae en el año de hoy (la
 * fecha se acota al 1 de enero o al 31 de diciembre), así el consumo de cada
 * centro no depende del día; el centro general de la matriz queda en alerta
 * con un sobregiro pendiente y el de Guadalajara en sobregiro.
 */

const SEMILLA = 2026_12_13;
const [SUCURSAL_MATRIZ, SUCURSAL_GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** Centro general de Guadalajara: queda en sobregiro con órdenes ya cerradas. */
const CENTRO_SOBREGIRO_ID = "cmt-0002";
const MONTO_PRESUPUESTO_SOBREGIRO = 95_000;
const ORDENES_SOBREGIRO: readonly OrdenDelCentroDemo[] = [
  {
    titulo: "Reparación de montacargas del almacén",
    equipo: "Montacargas eléctrico del almacén",
    tipo: "CORRECTIVO",
    categoria: "MECANICA",
    estatus: "FINALIZADA",
    desfaseDias: -150,
    costoEstimado: 32_000,
    costoReal: 41_200,
  },
  {
    titulo: "Reemplazo de cableado de la nave",
    equipo: "Instalación eléctrica de la nave",
    tipo: "CORRECTIVO",
    categoria: "ELECTRICA",
    estatus: "FINALIZADA",
    desfaseDias: -90,
    costoEstimado: 30_000,
    costoReal: 36_800,
  },
  {
    titulo: "Impermeabilización de oficinas",
    equipo: "Azotea de oficinas Guadalajara",
    tipo: "PREVENTIVO",
    categoria: "IMPERMEABILIZACION",
    estatus: "FINALIZADA",
    desfaseDias: -30,
    costoEstimado: 26_000,
    costoReal: 27_500,
  },
];

/** Una garantía que venció hace más de esto ya no se registra: el activo quedó sin garantía. */
const DIAS_GARANTIA_VENCIDA = 20;

/** Fracción del presupuesto que usan los demás centros: siempre en rango. */
const USO_MINIMO = 0.45;
const USO_MAXIMO = 0.72;
const REDONDEO_PRESUPUESTO = 5_000;
const PRESUPUESTO_SIN_ORDENES = 50_000;

/* ------------------------------------------------------------ Catálogos */

interface DefinicionTipo extends Omit<TipoDeEquipo, "id" | "creadoEn" | "actualizadoEn"> {
  /** Equipos completos por sucursal. */
  porSucursal: number;
  /** Piezas sueltas por sucursal, por clave de componente. */
  piezas?: Record<string, number>;
  /** Prefijo de serie de cada componente. */
  prefijosPieza?: Record<string, string>;
}

const TIPOS: readonly DefinicionTipo[] = [
  {
    clave: "RET",
    nombre: "Retroexcavadora",
    familia: "MAQUINARIA",
    tarifaDiaria: 4_500,
    intervaloHoras: 250,
    componentes: [],
    porSucursal: 6,
  },
  {
    clave: "MEX",
    nombre: "Miniexcavadora",
    familia: "MAQUINARIA",
    tarifaDiaria: 3_200,
    intervaloHoras: 250,
    componentes: [],
    porSucursal: 6,
  },
  {
    clave: "ROD",
    nombre: "Rodillo compactador",
    familia: "MAQUINARIA",
    tarifaDiaria: 2_800,
    intervaloHoras: 300,
    componentes: [],
    porSucursal: 4,
  },
  {
    clave: "GEN",
    nombre: "Generador 60 kVA",
    familia: "GENERACION",
    tarifaDiaria: 1_800,
    intervaloHoras: 200,
    componentes: [],
    porSucursal: 8,
  },
  {
    clave: "BOM",
    nombre: "Bomba sumergible 4 in",
    familia: "BOMBEO",
    componentes: [],
    porSucursal: 7,
  },
  {
    clave: "CMP",
    nombre: "Compresor de aire 185 PCM",
    familia: "COMPRESION",
    tarifaDiaria: 900,
    intervaloHoras: 500,
    componentes: [],
    porSucursal: 6,
  },
  {
    clave: "EQB",
    nombre: "Equipo de buceo autónomo",
    familia: "CILINDROS",
    tarifaDiaria: 850,
    componentes: [
      { clave: "cilindro", nombre: "Cilindro" },
      { clave: "regulador", nombre: "Regulador" },
      { clave: "reductor", nombre: "Reductor" },
    ],
    porSucursal: 4,
    piezas: { cilindro: 22, regulador: 14, reductor: 15 },
    prefijosPieza: { cilindro: "CIL", regulador: "REG", reductor: "RED" },
  },
  {
    clave: "AND",
    nombre: "Andamio tubular",
    familia: "ANDAMIAJE",
    tarifaDiaria: 300,
    componentes: [
      { clave: "marco", nombre: "Marco" },
      { clave: "cruceta", nombre: "Cruceta" },
      { clave: "plataforma", nombre: "Plataforma" },
    ],
    porSucursal: 3,
    piezas: { marco: 16, cruceta: 13, plataforma: 11 },
    prefijosPieza: { marco: "MAR", cruceta: "CRU", plataforma: "PLA" },
  },
];

type DefinicionSede = Pick<
  Sede,
  "nombre" | "tipo" | "zona" | "especialidad" | "responsable" | "contacto" | "sucursalId"
>;

const SEDES: readonly DefinicionSede[] = [
  {
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Taller Apodaca",
    tipo: "TALLER",
    zona: "Monterrey Norte",
    especialidad: "Maquinaria pesada",
    responsable: "Héctor Garza",
    contacto: "+52 81 1842 3301",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Taller Santa Catarina",
    tipo: "TALLER",
    zona: "Monterrey Poniente",
    especialidad: "Generación y bombeo",
    responsable: "Lorena Treviño",
    contacto: "+52 81 1842 3302",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Taller Saltillo",
    tipo: "TALLER",
    zona: "Saltillo",
    especialidad: "Cilindros y buceo",
    responsable: "Mauricio Valdés",
    contacto: "+52 844 410 2210",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Almacén Escobedo",
    tipo: "ALMACEN",
    zona: "Monterrey Norte",
    responsable: "Sergio Cantú",
    contacto: "+52 81 1842 3310",
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    nombre: "Almacén Ramos Arizpe",
    tipo: "ALMACEN",
    zona: "Saltillo",
    responsable: "Diana Flores",
    contacto: "+52 844 410 2220",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    nombre: "Taller El Salto",
    tipo: "TALLER",
    zona: "Guadalajara",
    especialidad: "Maquinaria pesada",
    responsable: "Ramón Íñiguez",
    contacto: "+52 33 3618 4401",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    nombre: "Taller Zapopan",
    tipo: "TALLER",
    zona: "Zapopan",
    especialidad: "Compresores y generación",
    responsable: "Patricia Orozco",
    contacto: "+52 33 3618 4402",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    nombre: "Taller Manzanillo",
    tipo: "TALLER",
    zona: "Manzanillo",
    especialidad: "Cilindros y buceo",
    responsable: "Jorge Ceballos",
    contacto: "+52 314 332 5510",
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    nombre: "Almacén Tlaquepaque",
    tipo: "ALMACEN",
    zona: "Guadalajara",
    responsable: "Alma Robles",
    contacto: "+52 33 3618 4410",
  },
];

/** Zonas de cada sucursal para los equipos en obra o con un cliente. */
const ZONAS_DE_CAMPO: Readonly<Record<string, readonly string[]>> = {
  [SUCURSAL_MATRIZ]: ["Monterrey Norte", "Monterrey Poniente", "Saltillo"],
  [SUCURSAL_GUADALAJARA]: ["Guadalajara", "Zapopan", "Manzanillo"],
};

/** Estatus de los equipos completos, en ciclo: así cada sucursal reparte los cinco. */
const CICLO_ESTATUS_EQUIPO: readonly EstatusActivo[] = [
  "OPERANDO",
  "DISPONIBLE",
  "OPERANDO",
  "EN_TALLER",
  "DISPONIBLE",
  "POR_DIAGNOSTICAR",
  "OPERANDO",
  "DIAGNOSTICADO",
  "DISPONIBLE",
];

/** Antigüedades de los equipos en taller: a ambos lados de 30 y de 60 días. */
const DIAS_EN_TALLER: readonly number[] = [
  4, 12, 21, 28, 35, 44, 52, 58, 66, 74, 83, 9, 17,
];

const DIAGNOSTICOS: readonly string[] = [
  "Fuga en el sistema hidráulico; cambiar sellos.",
  "Desgaste de bujes y pasadores del brazo.",
  "Falla del regulador de voltaje.",
  "Inyectores obstruidos; limpieza y calibración.",
  "Válvula de alivio dañada; reemplazar.",
  "Rodamientos con juego; cambio de baleros.",
];

const MOTIVOS_INGRESO: readonly string[] = [
  "Regresó de renta con falla reportada por el cliente.",
  "Servicio por horas de uso.",
  "Golpe en traslado.",
  "No arranca.",
  "Pierde presión.",
  "Revisión antes de certificar.",
];

/** Un plan preventivo, con el centro al que se carga por tipo e índice. */
interface DefinicionPlan {
  centro: { tipo: "OBRA" | "TALLER"; indice: number };
  titulo: string;
  categoria: CategoriaMantenimiento;
  meses: number[];
  costoEstimado: number;
  activo: boolean;
}

const PLANES: readonly DefinicionPlan[] = [
  {
    centro: { tipo: "OBRA", indice: 0 },
    titulo: "Servicio a planta de luz de caseta",
    categoria: "ELECTRICA",
    meses: [2, 5, 8, 11],
    costoEstimado: 6_500,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 0 },
    titulo: "Limpieza de cisterna de obra",
    categoria: "LIMPIEZA",
    meses: [3, 9],
    costoEstimado: 4_200,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 1 },
    titulo: "Revisión de instalación eléctrica provisional",
    categoria: "ELECTRICA",
    meses: [1, 4, 7, 10],
    costoEstimado: 5_800,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 2 },
    titulo: "Mantenimiento de climas de oficina de obra",
    categoria: "CLIMA",
    meses: [4, 10],
    costoEstimado: 7_200,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 3 },
    titulo: "Impermeabilización de bodega de materiales",
    categoria: "IMPERMEABILIZACION",
    meses: [5],
    costoEstimado: 18_000,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 4 },
    titulo: "Pintura de señalética y casetas",
    categoria: "PINTURA",
    meses: [6, 12],
    costoEstimado: 9_500,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 5 },
    titulo: "Revisión de red hidráulica temporal",
    categoria: "PLOMERIA",
    meses: [3, 6, 9, 12],
    costoEstimado: 4_800,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 6 },
    titulo: "Limpieza profunda de comedor de obra",
    categoria: "LIMPIEZA",
    meses: [...MESES],
    costoEstimado: 2_500,
    activo: true,
  },
  {
    centro: { tipo: "OBRA", indice: 7 },
    titulo: "Servicio a grúa torre",
    categoria: "MECANICA",
    meses: [2, 6, 10],
    costoEstimado: 14_500,
    activo: true,
  },
  {
    centro: { tipo: "TALLER", indice: 0 },
    titulo: "Calibración de herramienta de torque",
    categoria: "MECANICA",
    meses: [1, 7],
    costoEstimado: 6_000,
    activo: true,
  },
  {
    centro: { tipo: "TALLER", indice: 1 },
    titulo: "Mantenimiento de compresor del taller",
    categoria: "MECANICA",
    meses: [3, 6, 9, 12],
    costoEstimado: 3_800,
    activo: true,
  },
  {
    centro: { tipo: "TALLER", indice: 2 },
    titulo: "Prueba hidrostática de cilindros",
    categoria: "HIDRAULICA",
    meses: [2, 5, 8, 11],
    costoEstimado: 12_000,
    activo: true,
  },
  {
    centro: { tipo: "TALLER", indice: 3 },
    titulo: "Limpieza de fosa y trampa de grasas",
    categoria: "LIMPIEZA",
    meses: [1, 3, 5, 7, 9, 11],
    costoEstimado: 3_200,
    activo: true,
  },
  {
    centro: { tipo: "TALLER", indice: 4 },
    titulo: "Revisión eléctrica de tableros del taller",
    categoria: "ELECTRICA",
    meses: [4, 12],
    costoEstimado: 5_400,
    activo: false,
  },
  {
    centro: { tipo: "TALLER", indice: 5 },
    titulo: "Pintura de piso y señalización del taller",
    categoria: "PINTURA",
    meses: [8],
    costoEstimado: 8_000,
    activo: false,
  },
];

/** Estatus de las órdenes de cada obra, en ciclo, con su desfase en días. */
const CICLO_ORDENES_DE_OBRA: readonly {
  estatus: EstatusOrden;
  desde: number;
  hasta: number;
}[] = [
  { estatus: "FINALIZADA", desde: -200, hasta: -20 },
  { estatus: "PROGRAMADA", desde: 2, hasta: 40 },
  { estatus: "EN_PROCESO", desde: -10, hasta: -1 },
  { estatus: "PROGRAMADA", desde: -25, hasta: -2 },
  { estatus: "FINALIZADA", desde: -120, hasta: -10 },
  { estatus: "CANCELADA", desde: -60, hasta: -5 },
];
const ORDENES_POR_OBRA = 8;

const TRABAJOS_DE_OBRA: readonly { titulo: string; categoria: CategoriaMantenimiento }[] =
  [
    { titulo: "Revisión de malacate", categoria: "MECANICA" },
    { titulo: "Cambio de lámparas de la caseta", categoria: "ELECTRICA" },
    { titulo: "Reparación de fuga en sanitarios móviles", categoria: "PLOMERIA" },
    { titulo: "Pintura de barandales", categoria: "PINTURA" },
    { titulo: "Revisión de mangueras hidráulicas", categoria: "HIDRAULICA" },
    { titulo: "Limpieza de oficinas de obra", categoria: "LIMPIEZA" },
  ];

/* ------------------------------------------------------------- Utilidades */

function momento(fecha: FechaISO): MomentoISO {
  return `${fecha}T09:00:00-06:00`;
}

function conId(prefijo: string, numero: number): string {
  return `${prefijo}-${String(numero).padStart(4, "0")}`;
}

/** La fecha relativa a hoy, acotada al año de hoy. */
function enElAnio(hoy: FechaISO, desfaseDias: number): FechaISO {
  const anio = anioDe(hoy);
  const fecha = sumarDias(hoy, desfaseDias);
  if (fecha < `${anio}-01-01`) return `${anio}-01-01`;
  return fecha > `${anio}-12-31` ? `${anio}-12-31` : fecha;
}

function menor(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

const ALTA_DE_CATALOGO = momento("2024-01-08");

/* ------------------------------------------------------------------ Datos */

export interface SemillaMantenimiento {
  tipos: TipoDeEquipo[];
  sedes: Sede[];
  activos: Activo[];
  ingresos: IngresoATaller[];
  centros: CentroDeMantenimiento[];
  presupuestos: PresupuestoDeMantenimiento[];
  planes: PlanPreventivo[];
  ordenes: OrdenDeMantenimiento[];
  recalls: Recall[];
}

/** Orden sin id ni folio: se los pone `numerarOrdenes`. */
type OrdenSinNumero = Omit<
  OrdenDeMantenimiento,
  "id" | "folio" | "creadoEn" | "actualizadoEn"
>;

interface Contexto {
  hoy: FechaISO;
  prng: Prng;
  tipos: TipoDeEquipo[];
  sedes: Sede[];
  centros: CentroDeMantenimiento[];
  proyectos: Proyecto[];
  clientes: { id: string; nombre: string }[];
  proveedores: string[];
}

function sembrarTipos(): TipoDeEquipo[] {
  return TIPOS.map(
    ({ clave, nombre, familia, tarifaDiaria, intervaloHoras, componentes }, i) => ({
      id: conId("teq", i + 1),
      creadoEn: ALTA_DE_CATALOGO,
      actualizadoEn: ALTA_DE_CATALOGO,
      clave,
      nombre,
      familia,
      ...(tarifaDiaria === undefined ? {} : { tarifaDiaria }),
      ...(intervaloHoras === undefined ? {} : { intervaloHoras }),
      componentes,
    }),
  );
}

function sembrarSedes(): Sede[] {
  return SEDES.map((sede, i) => ({
    ...sede,
    id: conId("sed", i + 1),
    creadoEn: ALTA_DE_CATALOGO,
    actualizadoEn: ALTA_DE_CATALOGO,
  }));
}

function sembrarCentros(
  sedes: readonly Sede[],
  proyectos: readonly Proyecto[],
): CentroDeMantenimiento[] {
  const base = (sucursalId: string) => ({
    sucursalId,
    creadoEn: ALTA_DE_CATALOGO,
    actualizadoEn: ALTA_DE_CATALOGO,
  });
  const centros: Omit<CentroDeMantenimiento, "id">[] = [
    { ...base(SUCURSAL_DEMO), nombre: CENTRO_DEMO_NOMBRE, tipo: "GENERAL" },
    {
      ...base(SUCURSAL_GUADALAJARA),
      nombre: "Mantenimiento general · Sucursal Guadalajara",
      tipo: "GENERAL",
    },
    ...sedes
      .filter((s) => s.tipo === "TALLER")
      .map((sede) => ({
        ...base(sede.sucursalId),
        nombre: sede.nombre,
        tipo: "TALLER" as const,
        referencia: { modulo: "mantenimiento" as const, id: sede.id },
      })),
    ...proyectos.map((p) => ({
      ...base(p.sucursalId),
      nombre: p.nombre,
      tipo: "OBRA" as const,
      proyectoId: p.id,
      referencia: { modulo: "proyectos" as const, id: p.id },
    })),
  ];
  return centros.map((c, i) => ({ ...c, id: conId("cmt", i + 1) }));
}

function ubicacionDe(sede: Sede): UbicacionActivo {
  return { tipo: sede.tipo, id: sede.id, nombre: sede.nombre };
}

function sedesDe(ctx: Contexto, sucursalId: string, tipo: Sede["tipo"]): Sede[] {
  return ctx.sedes.filter((s) => s.sucursalId === sucursalId && s.tipo === tipo);
}

/** El centro `TALLER` de una sede. */
function centroDeTaller(ctx: Contexto, sede: Sede): CentroDeMantenimiento {
  const centro = ctx.centros.find(
    (c) => c.tipo === "TALLER" && c.referencia?.id === sede.id,
  );
  if (!centro) throw new Error(`El taller ${sede.id} no tiene centro de mantenimiento.`);
  return centro;
}

/** Taller de la sucursal para un tipo: el de su especialidad dos de cada tres veces. */
function tallerPara(
  ctx: Contexto,
  sucursalId: string,
  tipo: TipoDeEquipo,
  n: number,
): Sede {
  const talleres = sedesDe(ctx, sucursalId, "TALLER");
  const palabra =
    tipo.familia === "CILINDROS"
      ? "Cilindros"
      : tipo.familia === "MAQUINARIA"
        ? "Maquinaria"
        : "";
  const especial = palabra
    ? talleres.find((t) => t.especialidad?.includes(palabra))
    : undefined;
  return especial && n % 3 !== 2 ? especial : talleres[n % talleres.length];
}

/** Una obra en curso o en planeación de la sucursal, o un cliente, con su zona de campo. */
function ubicacionDeCampo(
  ctx: Contexto,
  sucursalId: string,
): { ubicacion: UbicacionActivo; zona: string } {
  const zonas = ZONAS_DE_CAMPO[sucursalId];
  const obras = ctx.proyectos.filter(
    (p) =>
      p.sucursalId === sucursalId &&
      (p.estado === "EN_CURSO" || p.estado === "PLANEACION"),
  );
  if (obras.length > 0 && ctx.prng.prob(0.6)) {
    const obra = ctx.prng.elegir(obras);
    return {
      ubicacion: { tipo: "OBRA", id: obra.id, nombre: obra.nombre },
      zona: zonas[obras.indexOf(obra) % zonas.length],
    };
  }
  const cliente = ctx.prng.elegir(ctx.clientes);
  return {
    ubicacion: { tipo: "CLIENTE", id: cliente.id, nombre: cliente.nombre },
    zona: ctx.prng.elegir(zonas),
  };
}

/** Estatus de una pieza: casi todas en almacén, algún cilindro rentado o en taller. */
function estatusDePieza(clave: string, n: number): EstatusActivo {
  if (clave !== "cilindro") return "DISPONIBLE";
  if (n % 9 === 4) return "OPERANDO";
  return n % 11 === 7 ? "POR_DIAGNOSTICAR" : "DISPONIBLE";
}

interface ActivoEnTaller {
  activo: Activo;
  taller: Sede;
  diasEnTaller: number;
}

/** Equipos completos y piezas sueltas de las dos sucursales, con su ubicación. */
function sembrarActivos(ctx: Contexto): {
  activos: Activo[];
  enTaller: ActivoEnTaller[];
} {
  const { hoy, prng } = ctx;
  const activos: Activo[] = [];
  const enTaller: ActivoEnTaller[] = [];
  const consecutivos = new Map<string, number>();

  const agregar = (
    definicion: DefinicionTipo,
    sucursalId: string,
    estatus: EstatusActivo,
    componenteClave: string | undefined,
    n: number,
  ) => {
    const tipo = tipoDe(ctx.tipos, definicion.clave);
    const componente = tipo.componentes.find((c) => c.clave === componenteClave);
    const prefijo = componente
      ? (definicion.prefijosPieza?.[componente.clave] ?? tipo.clave)
      : tipo.clave;
    const fechaCompra = sumarDias(hoy, -prng.entero(150, 2_100));
    const consecutivo = (consecutivos.get(prefijo) ?? 0) + 1;
    consecutivos.set(prefijo, consecutivo);
    const id = conId("act", activos.length + 1);

    let ubicacion: UbicacionActivo;
    let zona: string;
    if (estatus === "OPERANDO") {
      ({ ubicacion, zona } = ubicacionDeCampo(ctx, sucursalId));
    } else if (estatus === "DISPONIBLE") {
      const almacenes = sedesDe(ctx, sucursalId, "ALMACEN");
      const almacen = almacenes[n % almacenes.length];
      ubicacion = ubicacionDe(almacen);
      zona = almacen.zona;
    } else {
      const taller = tallerPara(ctx, sucursalId, tipo, n);
      ubicacion = ubicacionDe(taller);
      zona = taller.zona;
    }
    const certificable = !componente || componente.clave === COMPONENTE_CILINDRO;
    const garantiaHasta = sumarDias(
      fechaCompra,
      tipo.familia === "MAQUINARIA" ? 1_095 : 730,
    );
    const activo: Activo = {
      id,
      sucursalId,
      creadoEn: momento(fechaCompra),
      actualizadoEn: momento(fechaCompra),
      serie: `${prefijo}-${fechaCompra.slice(0, 4)}-${String(consecutivo).padStart(4, "0")}`,
      tipoClave: tipo.clave,
      ...(componente ? { componenteClave: componente.clave } : {}),
      descripcion: componente ? `${componente.nombre} · ${tipo.nombre}` : tipo.nombre,
      fechaCompra,
      fechaFabricacion: sumarDias(fechaCompra, -prng.entero(30, 200)),
      proveedorId:
        ctx.proveedores[
          (TIPOS.indexOf(definicion) * 2 + (componente ? 1 : 0)) % ctx.proveedores.length
        ],
      ...(garantiaHasta >= sumarDias(hoy, -DIAS_GARANTIA_VENCIDA)
        ? { garantiaHasta }
        : {}),
      ...(certificable
        ? { certificacionHasta: sumarDias(hoy, prng.entero(-40, 330)) }
        : {}),
      ...(tipo.intervaloHoras !== undefined && !componente
        ? { horasDeUso: prng.entero(80, 3_200) }
        : {}),
      zona,
      ubicacion,
      estatus,
      movimientos: [],
    };
    activos.push(activo);
    if (ubicacion.tipo === "TALLER") {
      enTaller.push({
        activo,
        taller: porId(ctx.sedes, sedeIdDe(ubicacion), "Sede"),
        diasEnTaller: DIAS_EN_TALLER[enTaller.length % DIAS_EN_TALLER.length],
      });
    }
  };

  for (const sucursalId of IDS_SUCURSALES_DEMO) {
    TIPOS.forEach((definicion, t) => {
      for (let n = 0; n < definicion.porSucursal; n++) {
        const estatus = CICLO_ESTATUS_EQUIPO[(n + t) % CICLO_ESTATUS_EQUIPO.length];
        agregar(definicion, sucursalId, estatus, undefined, n);
      }
      for (const [clave, cuantas] of Object.entries(definicion.piezas ?? {})) {
        for (let n = 0; n < cuantas; n++) {
          agregar(definicion, sucursalId, estatusDePieza(clave, n), clave, n);
        }
      }
    });
  }
  return { activos, enTaller };
}

/**
 * Fechas de inicio y fin, y evidencia de catálogo, según el estatus de la orden.
 * `desfaseDias` es el desfase de la orden respecto de hoy: una finalizada inicia
 * y cierra a esa distancia aunque su fecha programada se haya acotado al año
 * (si no, todas las de inicios de enero cerrarían juntas y el costo de
 * mantenimiento de los últimos 30 días dependería del día).
 */
function completarOrden(
  orden: OrdenSinNumero,
  hoy: FechaISO,
  semilla: string,
  desfaseDias?: number,
): OrdenSinNumero {
  const categoria = CATEGORIA_FOTO[orden.categoria];
  if (orden.estatus === "EN_PROCESO") {
    return {
      ...orden,
      fechaInicio: menor(orden.fechaProgramada, hoy),
      evidenciaAntes: fotosDeCatalogo(categoria, `${semilla}-antes`, 1),
    };
  }
  if (orden.estatus === "FINALIZADA") {
    const fechaInicio = menor(
      desfaseDias === undefined ? orden.fechaProgramada : sumarDias(hoy, desfaseDias),
      hoy,
    );
    return {
      ...orden,
      fechaInicio,
      fechaFin: menor(sumarDias(fechaInicio, 3), hoy),
      evidenciaAntes: fotosDeCatalogo(categoria, `${semilla}-antes`, 1),
      evidenciaDespues: fotosDeCatalogo(categoria, `${semilla}-despues`, 2),
    };
  }
  return orden;
}

/** Una orden de un centro a partir de su definición fija (demostración y sobregiro). */
function ordenFija(
  definicion: OrdenDelCentroDemo,
  centro: CentroDeMantenimiento,
  hoy: FechaISO,
): OrdenSinNumero {
  return completarOrden(
    {
      sucursalId: centro.sucursalId,
      centroId: centro.id,
      equipo: definicion.equipo,
      titulo: definicion.titulo,
      descripcion: definicion.titulo,
      tipo: definicion.tipo,
      categoria: definicion.categoria,
      estatus: definicion.estatus,
      fechaProgramada: enElAnio(hoy, definicion.desfaseDias),
      costoEstimado: definicion.costoEstimado,
      ...(definicion.costoReal === undefined ? {} : { costoReal: definicion.costoReal }),
      evidenciaAntes: [],
      evidenciaDespues: [],
    },
    hoy,
    `${centro.id}-${definicion.titulo}`,
    definicion.desfaseDias,
  );
}

/** Categoría de los trabajos de taller según la familia del equipo. */
const CATEGORIA_DE_FAMILIA: Readonly<
  Record<TipoDeEquipo["familia"], CategoriaMantenimiento>
> = {
  MAQUINARIA: "MECANICA",
  GENERACION: "ELECTRICA",
  BOMBEO: "HIDRAULICA",
  COMPRESION: "MECANICA",
  CILINDROS: "HIDRAULICA",
  ANDAMIAJE: "PINTURA",
};

/** La orden correctiva que abre un taller para un activo. */
function ordenDeTaller(
  ctx: Contexto,
  activo: Activo,
  sede: Sede,
  estatus: EstatusOrden,
  desfaseDias: number,
): OrdenSinNumero {
  const costoEstimado = ctx.prng.entero(8, 60) * 500;
  return completarOrden(
    {
      sucursalId: sede.sucursalId,
      centroId: centroDeTaller(ctx, sede).id,
      activoId: activo.id,
      equipo: etiquetaDeActivo(activo),
      titulo: `Reparación de ${activo.descripcion.toLowerCase()}`,
      descripcion: "Orden abierta desde el taller tras el diagnóstico.",
      tipo: "CORRECTIVO",
      categoria: CATEGORIA_DE_FAMILIA[tipoDe(ctx.tipos, activo.tipoClave).familia],
      estatus,
      sedeId: sede.id,
      fechaProgramada: enElAnio(ctx.hoy, desfaseDias),
      costoEstimado,
      ...(estatus === "FINALIZADA"
        ? { costoReal: Math.round(costoEstimado * (0.9 + ctx.prng.siguiente() * 0.25)) }
        : {}),
      evidenciaAntes: [],
      evidenciaDespues: [],
    },
    ctx.hoy,
    activo.id,
    desfaseDias,
  );
}

type IngresoSinId = Omit<IngresoATaller, "id">;

/**
 * Los ingresos a taller: uno abierto por cada activo en taller (con su
 * diagnóstico y, si ya está en taller, su orden) y uno ya cerrado en las
 * últimas semanas por dos de cada cinco equipos fuera del taller.
 */
function sembrarTaller(
  ctx: Contexto,
  activos: readonly Activo[],
  enTaller: readonly ActivoEnTaller[],
): {
  activos: Activo[];
  ingresos: IngresoSinId[];
  ordenes: { orden: OrdenSinNumero; ingreso: number }[];
} {
  const { hoy, prng } = ctx;
  const ingresos: IngresoSinId[] = [];
  const ordenes: { orden: OrdenSinNumero; ingreso: number }[] = [];
  const movimientos = new Map<string, Activo["movimientos"]>();

  enTaller.forEach(({ activo, taller, diasEnTaller }, n) => {
    const fechaEntrada = sumarDias(hoy, -diasEnTaller);
    const motivo = prng.elegir(MOTIVOS_INGRESO);
    const diagnosticado = activo.estatus !== "POR_DIAGNOSTICAR";
    ingresos.push({
      sucursalId: taller.sucursalId,
      creadoEn: momento(fechaEntrada),
      actualizadoEn: momento(fechaEntrada),
      activoId: activo.id,
      sedeId: taller.id,
      fechaEntrada,
      motivo,
      ...(diagnosticado
        ? {
            diagnostico: prng.elegir(DIAGNOSTICOS),
            fechaDiagnostico: menor(sumarDias(fechaEntrada, 2), hoy),
          }
        : {}),
    });
    if (activo.estatus === "EN_TALLER") {
      const estatus: EstatusOrden =
        n % 3 === 0 ? "PROGRAMADA" : n % 3 === 1 ? "EN_PROCESO" : "FINALIZADA";
      const desfase = estatus === "PROGRAMADA" ? prng.entero(1, 10) : 3 - diasEnTaller;
      ordenes.push({
        orden: ordenDeTaller(ctx, activo, taller, estatus, desfase),
        ingreso: ingresos.length - 1,
      });
    }
    movimientos.set(activo.id, [
      {
        fecha: fechaEntrada,
        de: ubicacionDe(sedesDe(ctx, taller.sucursalId, "ALMACEN")[0]),
        a: ubicacionDe(taller),
        motivo,
      },
    ]);
  });

  const fuera = activos.filter(
    (a) => !estaEnTaller(a) && a.componenteClave === undefined,
  );
  fuera.forEach((activo, n) => {
    if (n % 5 >= 2) return;
    const sede = tallerPara(
      ctx,
      activo.sucursalId,
      tipoDe(ctx.tipos, activo.tipoClave),
      n,
    );
    const almacen = sedesDe(ctx, activo.sucursalId, "ALMACEN")[0];
    const dias = prng.entero(14, 80);
    const fechaEntrada = sumarDias(hoy, -dias);
    const fechaSalida = sumarDias(fechaEntrada, prng.entero(4, 12));
    ingresos.push({
      sucursalId: sede.sucursalId,
      creadoEn: momento(fechaEntrada),
      actualizadoEn: momento(fechaSalida),
      activoId: activo.id,
      sedeId: sede.id,
      fechaEntrada,
      motivo: prng.elegir(MOTIVOS_INGRESO),
      diagnostico: prng.elegir(DIAGNOSTICOS),
      fechaDiagnostico: sumarDias(fechaEntrada, 1),
      fechaSalida,
    });
    ordenes.push({
      orden: ordenDeTaller(ctx, activo, sede, "FINALIZADA", 1 - dias),
      ingreso: ingresos.length - 1,
    });
    movimientos.set(activo.id, [
      {
        fecha: fechaEntrada,
        de: ubicacionDe(almacen),
        a: ubicacionDe(sede),
        motivo: "Ingreso a taller",
      },
      {
        fecha: fechaSalida,
        de: ubicacionDe(sede),
        a: ubicacionDe(almacen),
        motivo: "Salida del taller",
      },
      ...(estaFuera(activo.ubicacion)
        ? [
            {
              fecha: sumarDias(fechaSalida, 1),
              de: ubicacionDe(almacen),
              a: activo.ubicacion,
              motivo: "Renta",
            },
          ]
        : []),
    ]);
  });

  return {
    activos: activos.map((a) => {
      const propios = movimientos.get(a.id);
      return propios ? { ...a, movimientos: propios } : a;
    }),
    ingresos,
    ordenes,
  };
}

/** Las órdenes de cada obra, sobre sus equipos o sobre la propia obra. */
function ordenesDeObras(ctx: Contexto, activos: readonly Activo[]): OrdenSinNumero[] {
  const { hoy, prng } = ctx;
  return ctx.centros
    .filter((c) => c.tipo === "OBRA")
    .flatMap((centro) => {
      const enLaObra = activos.filter(
        (a) => a.ubicacion.tipo === "OBRA" && a.ubicacion.id === centro.proyectoId,
      );
      return Array.from({ length: ORDENES_POR_OBRA }, (_, n): OrdenSinNumero => {
        const ciclo = CICLO_ORDENES_DE_OBRA[n % CICLO_ORDENES_DE_OBRA.length];
        const desfaseDias = prng.entero(ciclo.desde, ciclo.hasta);
        const activo = enLaObra[n];
        const tipoActivo = activo ? tipoDe(ctx.tipos, activo.tipoClave) : undefined;
        const trabajo =
          TRABAJOS_DE_OBRA[(n + ctx.centros.indexOf(centro)) % TRABAJOS_DE_OBRA.length];
        const intervalo = tipoActivo?.intervaloHoras;
        const porHoras =
          activo?.horasDeUso !== undefined && intervalo !== undefined
            ? Math.floor(activo.horasDeUso / intervalo) * intervalo
            : undefined;
        const tipo: TipoOrden = porHoras
          ? "PREVENTIVO"
          : n % 2 === 0
            ? "CORRECTIVO"
            : "INSPECCION";
        return completarOrden(
          {
            sucursalId: centro.sucursalId,
            centroId: centro.id,
            ...(activo ? { activoId: activo.id } : {}),
            equipo: equipoDeOrden(centro, activo),
            titulo: porHoras ? `Servicio de ${porHoras} horas` : trabajo.titulo,
            descripcion: porHoras
              ? `Servicio preventivo por horas de uso de ${activo?.descripcion.toLowerCase()}.`
              : `${trabajo.titulo} en ${centro.nombre}.`,
            tipo,
            ...(porHoras ? { horasObjetivo: porHoras } : {}),
            categoria: tipoActivo
              ? CATEGORIA_DE_FAMILIA[tipoActivo.familia]
              : trabajo.categoria,
            estatus: ciclo.estatus,
            proveedorId: ctx.proveedores[n % ctx.proveedores.length],
            fechaProgramada: enElAnio(hoy, desfaseDias),
            costoEstimado: prng.entero(4, 50) * 500,
            evidenciaAntes: [],
            evidenciaDespues: [],
          },
          hoy,
          `${centro.id}-${n}`,
          desfaseDias,
        );
      }).map((orden) =>
        orden.estatus === "FINALIZADA"
          ? {
              ...orden,
              costoReal: Math.round(
                orden.costoEstimado * (0.85 + prng.siguiente() * 0.3),
              ),
            }
          : orden,
      );
    });
}

/** Los 15 planes preventivos, en la sucursal de su centro. */
function sembrarPlanes(ctx: Contexto): PlanPreventivo[] {
  return PLANES.map((definicion, i): PlanPreventivo => {
    const candidatos = ctx.centros.filter((c) => c.tipo === definicion.centro.tipo);
    const centro = candidatos[definicion.centro.indice % candidatos.length];
    const sedeId = centro.tipo === "TALLER" ? centro.referencia?.id : undefined;
    return {
      id: conId("ppv", i + 1),
      sucursalId: centro.sucursalId,
      creadoEn: ALTA_DE_CATALOGO,
      actualizadoEn: ALTA_DE_CATALOGO,
      centroId: centro.id,
      titulo: definicion.titulo,
      categoria: definicion.categoria,
      meses: definicion.meses,
      ...(sedeId
        ? { sedeId }
        : { proveedorId: ctx.proveedores[i % ctx.proveedores.length] }),
      costoEstimado: definicion.costoEstimado,
      activo: definicion.activo,
    };
  });
}

/** Meses del plan en el año de hoy, hasta el actual: hasta dos ya hechos y el del mes en curso. */
function ordenesDePlanes(
  ctx: Contexto,
  planes: readonly PlanPreventivo[],
): OrdenSinNumero[] {
  const { hoy, prng } = ctx;
  const anio = anioDe(hoy);
  const mesActual = numeroDeMes(hoy);
  return planes
    .filter((plan) => plan.activo)
    .flatMap((plan) => {
      const centro = porId(ctx.centros, plan.centroId, "Centro");
      const delMes = planTocaEnMes(plan, hoy)
        ? [
            {
              ...ordenDePlan(plan, equipoDeOrden(centro, undefined), hoy),
              sucursalId: plan.sucursalId,
            },
          ]
        : [];
      const hechas = plan.meses
        .filter((m) => m < mesActual)
        .slice(-2)
        .map((m): OrdenSinNumero => {
          const inicioDelMes = `${anio}-${String(m).padStart(2, "0")}-01`;
          const orden = {
            ...ordenDePlan(plan, equipoDeOrden(centro, undefined), inicioDelMes),
            sucursalId: plan.sucursalId,
          };
          return completarOrden(
            {
              ...orden,
              estatus: "FINALIZADA",
              costoReal: Math.round(plan.costoEstimado * (0.9 + prng.siguiente() * 0.2)),
            },
            hoy,
            `${plan.id}-${m}`,
          );
        });
      return [...hechas, ...delMes];
    });
}

/** Ids `omt-NNNN` y folios `OM-AAAA-NNNN` en el orden de la lista: la de demostración es la primera. */
function numerarOrdenes(
  ordenes: readonly OrdenSinNumero[],
  hoy: FechaISO,
): OrdenDeMantenimiento[] {
  const folios: string[] = [];
  return ordenes.map((orden, i) => {
    const folio = siguienteFolio(
      PREFIJO_FOLIO_ORDEN,
      folios,
      anioDe(orden.fechaProgramada),
    );
    folios.push(folio);
    const creado = momento(menor(orden.fechaProgramada, hoy));
    return {
      ...orden,
      id: conId("omt", i + 1),
      folio,
      creadoEn: creado,
      actualizadoEn: creado,
    };
  });
}

/** Presupuesto del año para cada centro: el de demostración y el de sobregiro son fijos; los demás, en rango. */
function sembrarPresupuestos(
  ctx: Contexto,
  ordenes: readonly OrdenDeMantenimiento[],
): PresupuestoDeMantenimiento[] {
  const anio = anioDe(ctx.hoy);
  return ctx.centros.map((centro, i) => {
    let monto: number;
    if (centro.id === CENTRO_DEMO_ID) {
      monto = MONTO_PRESUPUESTO_DEMO;
    } else if (centro.id === CENTRO_SOBREGIRO_ID) {
      monto = MONTO_PRESUPUESTO_SOBREGIRO;
    } else {
      const consumo = consumoDelCentro(centro.id, anio, ordenes, []);
      const uso = USO_MINIMO + ctx.prng.siguiente() * (USO_MAXIMO - USO_MINIMO);
      monto =
        consumo === 0
          ? PRESUPUESTO_SIN_ORDENES
          : Math.ceil(consumo / uso / REDONDEO_PRESUPUESTO) * REDONDEO_PRESUPUESTO;
    }
    return {
      id: conId("pmt", i + 1),
      sucursalId: centro.sucursalId,
      creadoEn: momento(`${anio}-01-02`),
      actualizadoEn: momento(`${anio}-01-02`),
      centroId: centro.id,
      anio,
      monto,
    };
  });
}

/** Las colecciones del módulo, coherentes entre sí. */
function construir(hoy: FechaISO): SemillaMantenimiento {
  const tipos = sembrarTipos();
  const sedes = sembrarSedes();
  const proyectos = semillaProyectos(hoy);
  const ctx: Contexto = {
    hoy,
    prng: crearPrng(SEMILLA),
    tipos,
    sedes,
    centros: sembrarCentros(sedes, proyectos),
    proyectos,
    clientes: semillaClientes(hoy).filter((c) => c.activo),
    proveedores: semillaProveedores(hoy)
      .filter((p) => p.activo && !p.esContratista)
      .map((p) => p.id),
  };
  const sembrados = sembrarActivos(ctx);
  const taller = sembrarTaller(ctx, sembrados.activos, sembrados.enTaller);
  const planes = sembrarPlanes(ctx);
  const centroDemo = porId(ctx.centros, CENTRO_DEMO_ID, "Centro");
  const centroSobregiro = porId(ctx.centros, CENTRO_SOBREGIRO_ID, "Centro");
  const conTaller = taller.ordenes.length;
  const fijas = [
    ordenFija(ORDEN_DEMO, centroDemo, hoy),
    ...ORDENES_PREVIAS_DEMO.map((o) => ordenFija(o, centroDemo, hoy)),
    ...ORDENES_SOBREGIRO.map((o) => ordenFija(o, centroSobregiro, hoy)),
  ];
  const ordenes = numerarOrdenes(
    [
      ...fijas,
      ...taller.ordenes.map((o) => o.orden),
      ...ordenesDeObras(ctx, taller.activos),
      ...ordenesDePlanes(ctx, planes),
    ],
    hoy,
  );
  const ordenDeIngreso = new Map(
    taller.ordenes.map((o, i) => [o.ingreso, ordenes[fijas.length + i].id]),
  );
  // Dos órdenes listas ya ligadas a facturas recibidas del Buzón SAT.
  const ligables = facturasLigables(semillaFacturasSat(hoy), []);
  const listas = ordenes.filter(
    (o, i) => i >= fijas.length + conTaller && o.estatus === "FINALIZADA",
  );
  const ligadas = new Map(listas.slice(0, 2).map((o, i) => [o.id, ligables[i]?.id]));
  const ordenesFinales = ordenes.map((o) => {
    const facturaSatId = ligadas.get(o.id);
    return facturaSatId ? { ...o, facturaSatId } : o;
  });

  return {
    tipos,
    sedes,
    activos: taller.activos,
    ingresos: taller.ingresos.map((ingreso, i) => {
      const ordenId = ordenDeIngreso.get(i);
      return { ...ingreso, id: conId("itl", i + 1), ...(ordenId ? { ordenId } : {}) };
    }),
    centros: ctx.centros,
    presupuestos: sembrarPresupuestos(ctx, ordenesFinales),
    planes,
    ordenes: ordenesFinales,
    recalls: [],
  };
}

/** La última semilla construida: las colecciones se siembran con la misma fecha. */
let ultima: { hoy: FechaISO; datos: SemillaMantenimiento } | undefined;

export function semillaMantenimiento(hoy: FechaISO): SemillaMantenimiento {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos;
}

/* Cada exportación entrega copias: quien las recibe puede guardarlas sin tocar la caché. */

export function semillaTiposDeEquipo(hoy: FechaISO): TipoDeEquipo[] {
  return semillaMantenimiento(hoy).tipos.map((fila) => ({ ...fila }));
}

export function semillaSedes(hoy: FechaISO): Sede[] {
  return semillaMantenimiento(hoy).sedes.map((fila) => ({ ...fila }));
}

export function semillaActivos(hoy: FechaISO): Activo[] {
  return semillaMantenimiento(hoy).activos.map((fila) => ({ ...fila }));
}

export function semillaIngresos(hoy: FechaISO): IngresoATaller[] {
  return semillaMantenimiento(hoy).ingresos.map((fila) => ({ ...fila }));
}

export function semillaCentros(hoy: FechaISO): CentroDeMantenimiento[] {
  return semillaMantenimiento(hoy).centros.map((fila) => ({ ...fila }));
}

export function semillaPresupuestos(hoy: FechaISO): PresupuestoDeMantenimiento[] {
  return semillaMantenimiento(hoy).presupuestos.map((fila) => ({ ...fila }));
}

export function semillaPlanes(hoy: FechaISO): PlanPreventivo[] {
  return semillaMantenimiento(hoy).planes.map((fila) => ({ ...fila }));
}

export function semillaOrdenes(hoy: FechaISO): OrdenDeMantenimiento[] {
  return semillaMantenimiento(hoy).ordenes.map((fila) => ({ ...fila }));
}

export function semillaRecalls(hoy: FechaISO): Recall[] {
  return semillaMantenimiento(hoy).recalls.map((fila) => ({ ...fila }));
}
