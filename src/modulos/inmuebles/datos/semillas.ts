import { semillaClientes, type Cliente } from "@/modulos/catalogos";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { anioDe, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { coordenadasCercanas, type Coordenadas } from "@/nucleo/geo";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { GIROS } from "../dominio/ocupacion";
import { describirIncremento, proponerCambio } from "../dominio/precios";
import type {
  CambioDePrecio,
  ContratoRenta,
  EstatusLocal,
  EstatusPlaza,
  Giro,
  Local,
  OcupacionMensual,
  Plaza,
  RegistroPrecio,
  ReglaActualizacion,
} from "../dominio/tipos";
import { ENLACES_DEMO, type EnlaceDemo } from "./enlaces-demo";
import {
  plantaAltaProtagonista,
  plantaBajaProtagonista,
  plantaEnRejilla,
  type LocalDibujado,
} from "./planos";

/*
 * Semilla de plazas, locales, contratos de renta y cambios de precio: pura,
 * determinista y relativa a la fecha de siembra. Doce plazas (seis por
 * sucursal, una en preventa en cada una) con ocupación, márgenes sobre el
 * mínimo y vencimientos variados a propósito, para que los reportes no salgan
 * planos (decisión 11 del sub-plan).
 */

const [SUCURSAL_MATRIZ, SUCURSAL_GUADALAJARA] = IDS_SUCURSALES_DEMO;

type ClaveCiudad = "MTY" | "SPG" | "SAL" | "GDL" | "ZAP" | "AGS";

interface Ciudad {
  ciudad: string;
  estado: string;
  base: Coordenadas;
  /** Renta mensual de lista por m², en pesos. */
  precioM2: number;
}

const CIUDADES: Record<ClaveCiudad, Ciudad> = {
  MTY: {
    ciudad: "Monterrey",
    estado: "Nuevo León",
    base: { lat: 25.6866, lng: -100.3161 },
    precioM2: 420,
  },
  SPG: {
    ciudad: "San Pedro Garza García",
    estado: "Nuevo León",
    base: { lat: 25.6571, lng: -100.4018 },
    precioM2: 520,
  },
  SAL: {
    ciudad: "Saltillo",
    estado: "Coahuila",
    base: { lat: 25.4232, lng: -101.0053 },
    precioM2: 300,
  },
  GDL: {
    ciudad: "Guadalajara",
    estado: "Jalisco",
    base: { lat: 20.6597, lng: -103.3496 },
    precioM2: 400,
  },
  ZAP: {
    ciudad: "Zapopan",
    estado: "Jalisco",
    base: { lat: 20.7214, lng: -103.391 },
    precioM2: 450,
  },
  AGS: {
    ciudad: "Aguascalientes",
    estado: "Aguascalientes",
    base: { lat: 21.8853, lng: -102.2916 },
    precioM2: 280,
  },
};

function regla(
  tipoYParametros:
    | { tipo: "INPC" }
    | { tipo: "INPC_PTS"; puntos: number }
    | { tipo: "VALOR_FIJO"; porcentajeFijo: number },
  modo: ReglaActualizacion["modo"],
): ReglaActualizacion {
  return { ...tipoYParametros, cuando: "ENERO", modo };
}

interface DefinicionPlaza {
  id: string;
  nombre: string;
  ciudad: ClaveCiudad;
  sucursalId: string;
  direccion: string;
  estatus: EstatusPlaza;
  /** Locales de su única planta; la protagonista lleva su plano dibujado de dos plantas. */
  locales: number | "protagonista";
  /** Locales ocupados (en preventa, cero). */
  ocupados: number;
  /** Margen base de la renta sobre el mínimo, como fracción. */
  margen: number;
  /** Renta planeada entre precio de lista. */
  factorPlan: number;
  meta: number;
  reglaDefault: ReglaActualizacion;
}

const DEFINICIONES: readonly DefinicionPlaza[] = [
  {
    id: "plz-0001",
    nombre: "Plaza Cumbres del Valle",
    ciudad: "MTY",
    sucursalId: SUCURSAL_MATRIZ,
    direccion: "Av. Paseo de los Leones 2100, Cumbres",
    estatus: "EN_OPERACION",
    locales: "protagonista",
    ocupados: 50,
    margen: 0.06,
    factorPlan: 0.97,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC_PTS", puntos: 2 }, "SEMIAUTOMATICO"),
  },
  {
    id: "plz-0002",
    nombre: "Paseo Linda Vista",
    ciudad: "MTY",
    sucursalId: SUCURSAL_MATRIZ,
    direccion: "Av. Miguel Alemán 4500, Linda Vista",
    estatus: "EN_OPERACION",
    locales: 24,
    ocupados: 22,
    margen: 0.09,
    factorPlan: 0.95,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC" }, "AUTOMATICO"),
  },
  {
    id: "plz-0003",
    nombre: "Plaza Valle Fundadores",
    ciudad: "SPG",
    sucursalId: SUCURSAL_MATRIZ,
    direccion: "Av. Fundadores 950, Valle del Mirador",
    estatus: "EN_OPERACION",
    locales: 22,
    ocupados: 21,
    margen: 0.12,
    factorPlan: 0.94,
    meta: 100,
    reglaDefault: regla({ tipo: "VALOR_FIJO", porcentajeFijo: 5 }, "AUTOMATICO"),
  },
  {
    id: "plz-0004",
    nombre: "Plaza Calzada del Valle",
    ciudad: "SPG",
    sucursalId: SUCURSAL_MATRIZ,
    direccion: "Calzada del Valle 320, Del Valle",
    estatus: "EN_OPERACION",
    locales: 20,
    ocupados: 13,
    margen: 0.02,
    factorPlan: 1,
    meta: 95,
    reglaDefault: regla({ tipo: "INPC" }, "SEMIAUTOMATICO"),
  },
  {
    id: "plz-0005",
    nombre: "Plaza Nogalar",
    ciudad: "SAL",
    sucursalId: SUCURSAL_MATRIZ,
    direccion: "Blvd. Venustiano Carranza 7800, Nogalar",
    estatus: "EN_OPERACION",
    locales: 20,
    ocupados: 16,
    margen: 0.045,
    factorPlan: 0.97,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC_PTS", puntos: 1 }, "AUTOMATICO"),
  },
  {
    id: "plz-0006",
    nombre: "Distrito Los Pinos",
    ciudad: "SAL",
    sucursalId: SUCURSAL_MATRIZ,
    direccion: "Blvd. Los Pinos 1500, Saltillo Norte",
    estatus: "PREVENTA",
    locales: 16,
    ocupados: 0,
    margen: 0,
    factorPlan: 1,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC" }, "AUTOMATICO"),
  },
  {
    id: "plz-0007",
    nombre: "Plaza Los Arcos",
    ciudad: "GDL",
    sucursalId: SUCURSAL_GUADALAJARA,
    direccion: "Av. Vallarta 1800, Arcos Vallarta",
    estatus: "EN_OPERACION",
    locales: 26,
    ocupados: 25,
    margen: 0.11,
    factorPlan: 0.95,
    meta: 100,
    reglaDefault: regla({ tipo: "INPC_PTS", puntos: 1.5 }, "AUTOMATICO"),
  },
  {
    id: "plz-0008",
    nombre: "Paseo Providencia",
    ciudad: "GDL",
    sucursalId: SUCURSAL_GUADALAJARA,
    direccion: "Av. Pablo Neruda 3100, Providencia",
    estatus: "EN_OPERACION",
    locales: 24,
    ocupados: 19,
    margen: 0.05,
    factorPlan: 0.98,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC" }, "SEMIAUTOMATICO"),
  },
  {
    id: "plz-0009",
    nombre: "Plaza Real Zapopan",
    ciudad: "ZAP",
    sucursalId: SUCURSAL_GUADALAJARA,
    direccion: "Av. Guadalupe 6200, Real Guadalupe",
    estatus: "EN_OPERACION",
    locales: 22,
    ocupados: 14,
    margen: 0.038,
    factorPlan: 1,
    meta: 95,
    reglaDefault: regla({ tipo: "VALOR_FIJO", porcentajeFijo: 4.5 }, "SEMIAUTOMATICO"),
  },
  {
    id: "plz-0010",
    nombre: "Plaza del Bosque",
    ciudad: "ZAP",
    sucursalId: SUCURSAL_GUADALAJARA,
    direccion: "Av. Acueducto 4300, Puerta de Hierro",
    estatus: "EN_OPERACION",
    locales: 22,
    ocupados: 20,
    margen: 0.08,
    factorPlan: 0.96,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC" }, "AUTOMATICO"),
  },
  {
    id: "plz-0011",
    nombre: "Plaza San Marcos",
    ciudad: "AGS",
    sucursalId: SUCURSAL_GUADALAJARA,
    direccion: "Av. Convención de 1914 Sur 600, San Marcos",
    estatus: "EN_OPERACION",
    locales: 20,
    ocupados: 16,
    margen: 0.042,
    factorPlan: 0.99,
    meta: 98,
    reglaDefault: regla({ tipo: "INPC_PTS", puntos: 2 }, "AUTOMATICO"),
  },
  {
    id: "plz-0012",
    nombre: "Terrazas del Parián",
    ciudad: "AGS",
    sucursalId: SUCURSAL_GUADALAJARA,
    direccion: "Av. Aguascalientes Norte 1200, Bosques del Prado",
    estatus: "PREVENTA",
    locales: 16,
    ocupados: 0,
    margen: 0,
    factorPlan: 1,
    meta: 98,
    reglaDefault: regla({ tipo: "VALOR_FIJO", porcentajeFijo: 5 }, "AUTOMATICO"),
  },
];

/** Reglas propias que la semilla da a algunos locales (las que difieren del tipo de su plaza). */
const REGLAS_PROPIAS: readonly ReglaActualizacion[] = [
  regla({ tipo: "VALOR_FIJO", porcentajeFijo: 6 }, "AUTOMATICO"),
  regla({ tipo: "INPC_PTS", puntos: 3 }, "SEMIAUTOMATICO"),
  regla({ tipo: "INPC" }, "AUTOMATICO"),
];

const NOMBRES_COMERCIALES: Record<Giro, readonly string[]> = {
  alimentos: [
    "Café La Molienda",
    "Tacos El Güero",
    "Panadería San Ángel",
    "Sushi Kaori",
    "Pizzería Don Vito",
    "Nevería La Michoacana del Valle",
    "Cocina Doña Lupe",
    "Súper Fresco Express",
  ],
  bienestar: [
    "Gimnasio Fuerza Norte",
    "Estudio de Yoga Prana",
    "Barbería El Bigote",
    "Spa Agua Clara",
    "Salón de Belleza Alma",
  ],
  moda: [
    "Boutique Alameda",
    "Zapatería Paso Firme",
    "Óptica Mirada",
    "Joyería Aurora",
    "Tienda Deportiva Meta",
    "Ropa Infantil Pequeños",
    "Moda Casual Urbana",
  ],
  salud: [
    "Farmacia del Centro",
    "Consultorio Dental Sonríe",
    "Laboratorio Clínico Vida",
    "Clínica Veterinaria Huellitas",
    "Óptica Visión Clara",
  ],
  servicios: [
    "Lavandería Burbujas",
    "Papelería El Estudiante",
    "Reparación de Celulares Tecno",
    "Agencia de Viajes Horizonte",
    "Cerrajería Llave Maestra",
    "Tintorería Express",
  ],
};

/** Quién aprobó los cambios semiautomáticos sembrados en cada sucursal (los de Finanzas). */
const APROBADOR_DE_SUCURSAL: Readonly<Record<string, string>> = {
  [SUCURSAL_MATRIZ]: "usr-003",
  [SUCURSAL_GUADALAJARA]: "usr-004",
};

/** Cambios del año pendientes de aprobar por sucursal, y locales libres que quedan sin cambio del año. */
const PENDIENTES_POR_SUCURSAL = 4;
const SIN_ACTUALIZAR_POR_SUCURSAL = 5;

/** Una plaza con margen base menor que este lleva un local rentado bajo el mínimo. */
const MARGEN_CON_LOCAL_BAJO_MINIMO = 0.04;

function idLocal(numero: number): string {
  return `loc-${String(numero).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, hora = "09:00:00"): MomentoISO {
  return `${fecha}T${hora}-06:00`;
}

function primeroDeEnero(anio: number): FechaISO {
  return `${anio}-01-01`;
}

export interface SemillaInmuebles {
  plazas: Plaza[];
  locales: Local[];
  contratos: ContratoRenta[];
  cambios: CambioDePrecio[];
}

interface Precios {
  historial: RegistroPrecio[];
  lista: number;
  minimo: number;
}

/** Historial de lista y mínimo desde el alta hasta el año `hasta`, aplicando la regla cada 1 de enero. */
function historialHasta(
  localId: string,
  inicial: { lista: number; minimo: number },
  reglaLocal: ReglaActualizacion,
  desde: number,
  hasta: number,
): Precios {
  const alta = primeroDeEnero(desde);
  const historial: RegistroPrecio[] = [
    { fecha: alta, precio: inicial.lista, motivo: "Alta del local", concepto: "LISTA" },
    { fecha: alta, precio: inicial.minimo, motivo: "Alta del local", concepto: "MINIMO" },
  ];
  let { lista, minimo } = inicial;
  for (let anio = desde + 1; anio <= hasta; anio++) {
    const propuesta = proponerCambio(
      { id: localId, precioVigente: lista, precioMinimo: minimo, regla: reglaLocal },
      anio,
    );
    lista = propuesta.precioPropuesto;
    minimo = propuesta.minimoPropuesto;
    historial.push(...registrosDeActualizacion(anio, lista, minimo, reglaLocal));
  }
  return { historial, lista, minimo };
}

function registrosDeActualizacion(
  anio: number,
  lista: number,
  minimo: number,
  reglaLocal: ReglaActualizacion,
): RegistroPrecio[] {
  const fecha = primeroDeEnero(anio);
  const motivo = `Actualización ${anio} (${describirIncremento(reglaLocal)})`;
  return [
    { fecha, precio: lista, motivo, concepto: "LISTA" },
    { fecha, precio: minimo, motivo, concepto: "MINIMO" },
  ];
}

/** Fin de un contrato sembrado: varios por vencer, unos pocos ya vencidos y el resto lejos. */
function finDeContrato(prng: Prng, hoy: FechaISO, ordinal: number): FechaISO {
  if (ordinal % 10 === 3) return sumarDias(hoy, prng.entero(5, 88));
  if (ordinal % 37 === 11) return sumarDias(hoy, -prng.entero(3, 45));
  return sumarDias(hoy, prng.entero(120, 1400));
}

function reglaPropia(prng: Prng, deLaPlaza: ReglaActualizacion): ReglaActualizacion {
  return prng.elegir(REGLAS_PROPIAS.filter((r) => r.tipo !== deLaPlaza.tipo));
}

type ContratoSinFolio = Omit<ContratoRenta, "id" | "folio"> & { idFijo?: string };

interface PlazaSembrada {
  plaza: Plaza;
  locales: Local[];
  contratos: ContratoSinFolio[];
}

interface Contadores {
  locales: number;
  ocupados: number;
}

const ENLACE_DE_LOCAL: ReadonlyMap<string, EnlaceDemo> = new Map(
  ENLACES_DEMO.map((enlace) => [enlace.localId, enlace]),
);

/**
 * Estatus de cada local de una plaza, en el orden de `ids`: los de los enlaces
 * fijos según su contrato; del resto, las anclas se ocupan primero y los demás
 * al azar hasta completar los ocupados de la plaza.
 */
function estatusDeLocales(
  definicion: DefinicionPlaza,
  ids: readonly string[],
  dibujados: readonly LocalDibujado[],
  prng: Prng,
): EstatusLocal[] {
  if (definicion.estatus === "PREVENTA") {
    return ids.map(() => "PREVENTA");
  }
  const libres = ids.flatMap((id, i) =>
    ENLACE_DE_LOCAL.has(id) ? [] : [{ id, ancla: dibujados[i].ancla }],
  );
  const forzadosOcupados = ids.filter(
    (id) => ENLACE_DE_LOCAL.get(id)?.estado === "VIGENTE",
  ).length;
  const ocupados = new Set(
    [...libres.filter((l) => l.ancla), ...prng.barajar(libres.filter((l) => !l.ancla))]
      .slice(0, definicion.ocupados - forzadosOcupados)
      .map((l) => l.id),
  );
  return ids.map((id) => {
    const enlace = ENLACE_DE_LOCAL.get(id);
    if (enlace) return enlace.estado === "VIGENTE" ? "OCUPADO" : "EN_COTIZACION";
    return ocupados.has(id) ? "OCUPADO" : "DISPONIBLE";
  });
}

function aprobadorDe(sucursalId: string): string {
  const aprobador = APROBADOR_DE_SUCURSAL[sucursalId];
  if (!aprobador) {
    throw new Error(
      `La sucursal ${sucursalId} no tiene aprobador en APROBADOR_DE_SUCURSAL.`,
    );
  }
  return aprobador;
}

function sembrarPlaza(
  definicion: DefinicionPlaza,
  hoy: FechaISO,
  clientes: readonly Cliente[],
  contadores: Contadores,
): PlazaSembrada {
  const prng = crearPrng(semillaDeTexto(`inmuebles.${definicion.id}`));
  const ciudad = CIUDADES[definicion.ciudad];
  const anioHoy = anioDe(hoy);
  const apertura =
    definicion.estatus === "PREVENTA" ? anioHoy - 1 : anioHoy - prng.entero(5, 6);
  const plantaBaja = { id: `${definicion.id}-pb`, nombre: "Planta baja" };
  const plantaAlta = { id: `${definicion.id}-pa`, nombre: "Planta alta" };
  const plantas =
    definicion.locales === "protagonista" ? [plantaBaja, plantaAlta] : [plantaBaja];
  const dibujados =
    definicion.locales === "protagonista"
      ? [
          ...plantaBajaProtagonista().map((l) => ({ ...l, plantaId: plantaBaja.id })),
          ...plantaAltaProtagonista().map((l) => ({ ...l, plantaId: plantaAlta.id })),
        ]
      : plantaEnRejilla(definicion.locales).map((l) => ({
          ...l,
          plantaId: plantaBaja.id,
        }));
  const ids = dibujados.map((_, i) => idLocal(contadores.locales + i + 1));
  contadores.locales += dibujados.length;
  const estatus = estatusDeLocales(definicion, ids, dibujados, prng);
  const altaPlaza = momento(primeroDeEnero(apertura));

  const plaza: Plaza = {
    id: definicion.id,
    sucursalId: definicion.sucursalId,
    nombre: definicion.nombre,
    ciudad: ciudad.ciudad,
    estado: ciudad.estado,
    estatus: definicion.estatus,
    coordenadas: coordenadasCercanas(ciudad.base, definicion.id),
    direccion: definicion.direccion,
    plantas,
    reglaDefault: definicion.reglaDefault,
    metaCumplimientoPct: definicion.meta,
    creadoEn: altaPlaza,
    actualizadoEn: altaPlaza,
  };

  const locales: Local[] = [];
  const contratos: ContratoSinFolio[] = [];
  let bajoMinimoPendiente = definicion.margen < MARGEN_CON_LOCAL_BAJO_MINIMO;

  dibujados.forEach((dibujado, i) => {
    const id = ids[i];
    const estatusLocal = estatus[i];
    const enlace = ENLACE_DE_LOCAL.get(id);
    const areaM2 = dibujado.ancla ? prng.entero(280, 420) : prng.entero(40, 120);
    const precioM2 =
      ciudad.precioM2 * (dibujado.ancla ? 0.6 : 1) * (prng.entero(90, 115) / 100);
    const listaAlta = Math.round((areaM2 * precioM2) / 10) * 10;
    const minimoAlta = Math.round(listaAlta * (1 - prng.entero(6, 15) / 100));
    const cuando = estatusLocal === "OCUPADO" ? "ANIVERSARIO" : "ENERO";
    const conReglaPropia = prng.prob(0.12);
    const reglaLocal: ReglaActualizacion = {
      ...(conReglaPropia
        ? reglaPropia(prng, definicion.reglaDefault)
        : definicion.reglaDefault),
      cuando,
    };
    const base = {
      id,
      sucursalId: definicion.sucursalId,
      plazaId: definicion.id,
      plantaId: dibujado.plantaId,
      codigo: dibujado.codigo,
      estatus: estatusLocal,
      areaM2,
      regla: reglaLocal,
      origenRegla: conReglaPropia ? ("PERSONALIZADA" as const) : ("HEREDADA" as const),
      geometria: dibujado.geometria,
      ...(dibujado.ancla ? { ancla: true } : {}),
      creadoEn: altaPlaza,
      actualizadoEn: altaPlaza,
    };

    if (estatusLocal !== "OCUPADO") {
      const precios = historialHasta(
        id,
        { lista: listaAlta, minimo: minimoAlta },
        reglaLocal,
        apertura,
        anioHoy - 1,
      );
      locales.push({
        ...base,
        precioVigente: precios.lista,
        precioMinimo: precios.minimo,
        rentaPlaneada: Math.round(precios.lista * definicion.factorPlan),
        historial: precios.historial,
        ...(estatusLocal === "DISPONIBLE"
          ? { libreDesde: sumarDias(hoy, -prng.entero(15, 420)) }
          : {}),
      });
      return;
    }

    const inicio = enlace
      ? sumarDias(hoy, -prng.entero(60, 300))
      : sumarDias(hoy, -prng.entero(365, 1460));
    const fin = enlace
      ? sumarMeses(inicio, 36)
      : finDeContrato(prng, hoy, contadores.ocupados++);
    const precios = historialHasta(
      id,
      { lista: listaAlta, minimo: minimoAlta },
      reglaLocal,
      apertura,
      anioDe(inicio),
    );
    const margen = bajoMinimoPendiente
      ? -0.02
      : definicion.margen + prng.entero(-30, 30) / 1000;
    bajoMinimoPendiente = false;
    const giro: Giro = dibujado.ancla
      ? prng.elegir<Giro>(["moda", "alimentos"])
      : prng.elegir(GIROS);
    const cliente = prng.elegir(clientes);
    locales.push({
      ...base,
      precioVigente: precios.lista,
      precioMinimo: precios.minimo,
      rentaPlaneada: Math.round(precios.lista * definicion.factorPlan),
      historial: precios.historial,
      clienteId: cliente.id,
      nombreComercial: prng.elegir(NOMBRES_COMERCIALES[giro]),
      giro,
    });
    contratos.push({
      ...(enlace ? { idFijo: enlace.contratoId, cotizacionId: enlace.cotizacionId } : {}),
      sucursalId: definicion.sucursalId,
      localId: id,
      clienteId: cliente.id,
      inicio,
      fin,
      rentaMensual: Math.round(precios.minimo * (1 + margen)),
      estado: "VIGENTE",
      depositoMeses: prng.elegir([1, 2, 2, 3]),
      mesesGracia: prng.elegir([0, 0, 0, 1, 2]),
      reglaPactada: reglaLocal,
      creadoEn: momento(sumarDias(inicio, -prng.entero(5, 20)), "11:00:00"),
      actualizadoEn: momento(inicio, "11:00:00"),
    });
  });

  return { plaza, locales, contratos };
}

/**
 * Cambio de precio del año en curso de los locales sin contrato de una
 * sucursal: unos pendientes (de locales disponibles con regla
 * semiautomática), unos sin cambio para que la tarea o el botón los actualicen
 * en la demo y el resto aprobados y ya aplicados.
 */
function cambiosDelAnio(
  sucursalId: string,
  locales: readonly Local[],
  hoy: FechaISO,
): { locales: Local[]; cambios: Omit<CambioDePrecio, "id">[] } {
  const anio = anioDe(hoy);
  const prng = crearPrng(semillaDeTexto(`inmuebles.cambios.${sucursalId}`));
  const libres = locales.filter(
    (l) => l.sucursalId === sucursalId && l.estatus !== "OCUPADO",
  );
  const idsLibres = new Set(libres.map((l) => l.id));
  const pendientes = new Set(
    libres
      .filter((l) => l.estatus === "DISPONIBLE" && l.regla.modo === "SEMIAUTOMATICO")
      .slice(0, PENDIENTES_POR_SUCURSAL)
      .map((l) => l.id),
  );
  const sinCambio = new Set(
    prng
      .barajar(
        libres.filter((l) => !pendientes.has(l.id) && l.estatus !== "EN_COTIZACION"),
      )
      .slice(0, SIN_ACTUALIZAR_POR_SUCURSAL)
      .map((l) => l.id),
  );
  const creadoEn = momento(primeroDeEnero(anio), "08:00:00");
  const cambios: Omit<CambioDePrecio, "id">[] = [];
  const actualizados = locales.map((local) => {
    if (!idsLibres.has(local.id) || sinCambio.has(local.id)) return local;
    const propuesta = proponerCambio(local, anio);
    const pendiente = pendientes.has(local.id);
    const automatico = local.regla.modo === "AUTOMATICO";
    cambios.push({
      ...propuesta,
      sucursalId,
      origen: "ANUAL",
      estado: pendiente ? "PENDIENTE" : "APROBADO",
      ...(pendiente
        ? {}
        : { resueltoPor: automatico ? USUARIO_SISTEMA : aprobadorDe(sucursalId) }),
      creadoEn,
      actualizadoEn: creadoEn,
    });
    if (pendiente) return local;
    return {
      ...local,
      precioVigente: propuesta.precioPropuesto,
      precioMinimo: propuesta.minimoPropuesto,
      historial: [
        ...local.historial,
        ...registrosDeActualizacion(
          anio,
          propuesta.precioPropuesto,
          propuesta.minimoPropuesto,
          local.regla,
        ),
      ],
    };
  });
  return { locales: actualizados, cambios };
}

/**
 * Contratos en firma de los locales de los enlaces en firma (ya con su precio
 * del año): renta cercana a la lista, nunca bajo el mínimo.
 */
function contratosEnFirma(
  locales: readonly Local[],
  clientes: readonly Cliente[],
  hoy: FechaISO,
): ContratoSinFolio[] {
  const prng = crearPrng(semillaDeTexto("inmuebles.contratos-en-firma"));
  return locales.flatMap((local) => {
    const enlace = ENLACE_DE_LOCAL.get(local.id);
    if (enlace?.estado !== "EN_FIRMA") return [];
    const inicio = sumarDias(hoy, prng.entero(10, 40));
    const generado = momento(sumarDias(hoy, -prng.entero(3, 12)), "10:00:00");
    return [
      {
        idFijo: enlace.contratoId,
        cotizacionId: enlace.cotizacionId,
        sucursalId: local.sucursalId,
        localId: local.id,
        clienteId: prng.elegir(clientes).id,
        inicio,
        fin: sumarMeses(inicio, 36),
        rentaMensual: Math.max(
          local.precioMinimo,
          Math.round(local.precioVigente * (1 - prng.entero(0, 4) / 100)),
        ),
        estado: "EN_FIRMA" as const,
        depositoMeses: 2,
        mesesGracia: prng.elegir([0, 1]),
        reglaPactada: { ...local.regla, cuando: "ANIVERSARIO" as const },
        creadoEn: generado,
        actualizadoEn: generado,
      },
    ];
  });
}

/** Ids y folios: los de los enlaces son fijos; el resto sigue la numeración. */
function conIdYFolio(contratos: readonly ContratoSinFolio[]): ContratoRenta[] {
  let siguiente = ENLACES_DEMO.length;
  const conId = contratos.map(({ idFijo, ...contrato }) => ({
    ...contrato,
    id: idFijo ?? `ctr-${String(++siguiente).padStart(4, "0")}`,
  }));
  const folios: string[] = [];
  return conId
    .toSorted((a, b) => a.id.localeCompare(b.id))
    .map((contrato) => {
      const folio = siguienteFolio("CTR", folios, anioDe(contrato.inicio));
      folios.push(folio);
      return { ...contrato, folio };
    });
}

/** Las cuatro colecciones del módulo, coherentes entre sí. */
export function semillaInmuebles(hoy: FechaISO): SemillaInmuebles {
  const clientes = semillaClientes(hoy).filter((c) => c.activo);
  const contadores: Contadores = { locales: 0, ocupados: 0 };
  const sembradas = DEFINICIONES.map((definicion) =>
    sembrarPlaza(definicion, hoy, clientes, contadores),
  );
  let locales = sembradas.flatMap((s) => s.locales);
  const cambiosSinId: Omit<CambioDePrecio, "id">[] = [];
  for (const sucursalId of IDS_SUCURSALES_DEMO) {
    const resultado = cambiosDelAnio(sucursalId, locales, hoy);
    locales = resultado.locales;
    cambiosSinId.push(...resultado.cambios);
  }
  const contratos = conIdYFolio([
    ...sembradas.flatMap((s) => s.contratos),
    ...contratosEnFirma(locales, clientes, hoy),
  ]);
  return {
    plazas: sembradas.map((s) => s.plaza),
    locales,
    contratos,
    cambios: cambiosSinId.map((cambio, i) => ({
      id: `cdp-${String(i + 1).padStart(4, "0")}`,
      ...cambio,
    })),
  };
}

export function semillaPlazas(hoy: FechaISO): Plaza[] {
  return semillaInmuebles(hoy).plazas;
}

export function semillaLocales(hoy: FechaISO): Local[] {
  return semillaInmuebles(hoy).locales;
}

export function semillaContratos(hoy: FechaISO): ContratoRenta[] {
  return semillaInmuebles(hoy).contratos;
}

export function semillaCambiosDePrecio(hoy: FechaISO): CambioDePrecio[] {
  return semillaInmuebles(hoy).cambios;
}

/** Meses de histórico de ocupación por plaza, contando el actual. */
export const MESES_DE_OCUPACION = 12;

/**
 * Histórico de ocupación (sub-plan 21d): doce meses por plaza, del más viejo
 * al actual. El mes actual es la ocupación de hoy; hacia atrás, cada mes pierde
 * uno o dos locales, se queda igual o gana uno, con la misma probabilidad (una
 * de cada cuatro), así que la serie suele crecer hacia hoy sin ser una
 * escalera. Pura y determinista por plaza.
 */
export function semillaOcupacionMensual(hoy: FechaISO): OcupacionMensual[] {
  const { plazas, locales } = semillaInmuebles(hoy);
  const creado = momento(hoy, "06:00:00");
  let numero = 0;
  return plazas.flatMap((plaza) => {
    const suyos = locales.filter((l) => l.plazaId === plaza.id);
    const total = suyos.length;
    const prng = crearPrng(semillaDeTexto(`ocupacion-mensual:${plaza.id}`));
    const ocupadosPorAtras = [suyos.filter((l) => l.estatus === "OCUPADO").length];
    for (let atras = 1; atras < MESES_DE_OCUPACION; atras++) {
      const siguiente = ocupadosPorAtras[atras - 1];
      const perdidos = siguiente === 0 ? 0 : prng.entero(-1, 2);
      ocupadosPorAtras.push(Math.min(total, Math.max(0, siguiente - perdidos)));
    }
    return ocupadosPorAtras.toReversed().map((ocupados, i) => ({
      id: `ocm-${String(++numero).padStart(4, "0")}`,
      sucursalId: plaza.sucursalId,
      plazaId: plaza.id,
      mes: mesDe(sumarMeses(hoy, i - (MESES_DE_OCUPACION - 1))),
      locales: total,
      ocupados,
      creadoEn: creado,
      actualizadoEn: creado,
    }));
  });
}
