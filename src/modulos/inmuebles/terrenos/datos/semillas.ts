import { semillaClientes, type Cliente } from "@/modulos/catalogos";
import { semillaProyectos, type EstadoProyecto } from "@/modulos/proyectos";
import { sumarDias } from "@/nucleo/fechas";
import type { Coordenadas } from "@/nucleo/geo";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import {
  DOCUMENTOS_LOTE,
  ESTADOS_LOTE,
  RESPONSABLE_POR_OMISION,
  claveDeLote,
} from "../dominio/lotes";
import type {
  Desarrollo,
  DocumentoLote,
  EstadoLote,
  EtapaDesarrollo,
  Geocerca,
  Hito,
  Lote,
  MovimientoLote,
  TipoDocumentoLote,
  UsoLote,
} from "../dominio/tipos";

/*
 * Terrenos y lotes sembrados (decisión 17): seis desarrollos en distintas
 * etapas y dos lotificados (uno de 7 manzanas por 12 lotes, como la captura
 * `p28-1`, y otro de 8 por 14), con unos 200 lotes en los cuatro estados.
 * Solo usa semillas de otros módulos, nunca sus repositorios.
 */

const [SUCURSAL_MATRIZ, SUCURSAL_GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** Responsable de cada sucursal: el Gerente comercial y el vendedor de Guadalajara. */
const RESPONSABLE: Readonly<Record<string, string>> = {
  [SUCURSAL_MATRIZ]: "usr-009",
  [SUCURSAL_GUADALAJARA]: "usr-012",
};

const VENDEDORES: Readonly<Record<string, readonly string[]>> = {
  [SUCURSAL_MATRIZ]: ["usr-009", "usr-010", "usr-011"],
  [SUCURSAL_GUADALAJARA]: ["usr-012"],
};

/** Pesos de cada estado al sembrar los lotes de un desarrollo. */
type Reparto = Readonly<Record<EstadoLote, number>>;

interface DefinicionLotificacion {
  manzanas: number;
  lotesPorManzana: number;
  precioM2: number;
  reparto: Reparto;
  /** Estados fijos de la primera manzana, como se transcribieron de la captura. */
  primeraManzana?: readonly EstadoLote[];
}

interface DefinicionDesarrollo {
  nombre: string;
  ciudad: string;
  sucursalId: string;
  etapa: EtapaDesarrollo;
  avancePct: number;
  /** Días antes de hoy en que inició y días después de hoy de la fecha objetivo. */
  inicioHaceDias: number;
  objetivoEnDias: number;
  areaM2: number;
  costoAdquisicion: number;
  /** Liga al primer proyecto de su sucursal en ese estado. */
  proyectoEn?: EstadoProyecto;
  lotificacion?: DefinicionLotificacion;
}

const DESARROLLOS: readonly DefinicionDesarrollo[] = [
  {
    nombre: "Desarrollo Residencial Norte",
    ciudad: "General Escobedo",
    sucursalId: SUCURSAL_MATRIZ,
    etapa: "PREVENTA",
    avancePct: 70,
    inicioHaceDias: 540,
    objetivoEnDias: 180,
    areaM2: 182_000,
    costoAdquisicion: 96_000_000,
    lotificacion: {
      manzanas: 7,
      lotesPorManzana: 12,
      precioM2: 5_200,
      reparto: { DISPONIBLE: 45, APARTADO: 12, VENDIDO: 25, ESCRITURADO: 18 },
      primeraManzana: [
        "APARTADO",
        "VENDIDO",
        "DISPONIBLE",
        "ESCRITURADO",
        "DISPONIBLE",
        "APARTADO",
        "DISPONIBLE",
        "DISPONIBLE",
        "DISPONIBLE",
        "ESCRITURADO",
        "VENDIDO",
        "DISPONIBLE",
      ],
    },
  },
  {
    nombre: "Lomas del Bosque",
    ciudad: "Zapopan",
    sucursalId: SUCURSAL_GUADALAJARA,
    etapa: "ABIERTO",
    avancePct: 100,
    inicioHaceDias: 1_200,
    objetivoEnDias: -60,
    areaM2: 236_000,
    costoAdquisicion: 118_000_000,
    lotificacion: {
      manzanas: 8,
      lotesPorManzana: 14,
      precioM2: 6_100,
      reparto: { DISPONIBLE: 25, APARTADO: 8, VENDIDO: 27, ESCRITURADO: 40 },
    },
  },
  {
    nombre: "Parque Industrial Apodaca Oriente",
    ciudad: "Apodaca",
    sucursalId: SUCURSAL_MATRIZ,
    etapa: "PERMISOS",
    avancePct: 18,
    inicioHaceDias: 300,
    objetivoEnDias: 300,
    areaM2: 420_000,
    costoAdquisicion: 210_000_000,
  },
  {
    nombre: "Residencial Zapopan Norte",
    ciudad: "Zapopan",
    sucursalId: SUCURSAL_GUADALAJARA,
    etapa: "CONSTRUCCION",
    avancePct: 38,
    inicioHaceDias: 400,
    objetivoEnDias: 330,
    areaM2: 154_000,
    costoAdquisicion: 87_000_000,
    proyectoEn: "EN_CURSO",
  },
  {
    nombre: "Valle de Tlajomulco",
    ciudad: "Tlajomulco de Zúñiga",
    sucursalId: SUCURSAL_GUADALAJARA,
    etapa: "DUE_DILIGENCE",
    avancePct: 8,
    inicioHaceDias: 60,
    objetivoEnDias: 700,
    areaM2: 310_000,
    costoAdquisicion: 64_000_000,
  },
  {
    nombre: "Terrenos Carretera Nacional",
    ciudad: "Monterrey",
    sucursalId: SUCURSAL_MATRIZ,
    etapa: "PROSPECCION",
    avancePct: 2,
    inicioHaceDias: 20,
    objetivoEnDias: 900,
    areaM2: 88_000,
    costoAdquisicion: 52_000_000,
    proyectoEn: "PLANEACION",
  },
];

/** Hitos de un desarrollo, en orden; los que caen antes de hoy ya se cumplieron. */
const HITOS: readonly { titulo: string; fraccion: number }[] = [
  { titulo: "Compra del terreno", fraccion: 0 },
  { titulo: "Estudio de mecánica de suelos", fraccion: 0.12 },
  { titulo: "Licencia de uso de suelo", fraccion: 0.3 },
  { titulo: "Urbanización y servicios", fraccion: 0.6 },
  { titulo: "Inicio de preventa", fraccion: 0.75 },
  { titulo: "Entrega de lotes", fraccion: 1 },
];

/** La primera manzana de la captura: M3-L7 está apartado y mide 160 m². */
const LOTE_DE_LA_CAPTURA = { manzana: 3, numero: 7, superficieM2: 160 };

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}-06:00`;
}

function conId(prefijo: string, numero: number): string {
  return `${prefijo}-${String(numero).padStart(4, "0")}`;
}

/** Un estado al azar con los pesos del reparto. */
function elegirEstado(prng: Prng, reparto: Reparto): EstadoLote {
  return prng.elegir(
    ESTADOS_LOTE.flatMap((estado) =>
      Array.from({ length: reparto[estado] }, () => estado),
    ),
  );
}

function hitosDe(
  id: string,
  inicio: FechaISO,
  objetivo: FechaISO,
  hoy: FechaISO,
  dias: number,
): Hito[] {
  return HITOS.map((hito, i) => {
    const fecha = sumarDias(inicio, Math.round(dias * hito.fraccion));
    return { id: `${id}-h${i + 1}`, titulo: hito.titulo, fecha, cumplido: fecha <= hoy };
  }).filter((hito) => hito.fecha <= objetivo);
}

/** Documentos entregados según el estado: los sembrados no traen archivo. */
function expedienteDe(
  prng: Prng,
  estado: EstadoLote,
  fecha: FechaISO,
  completo: boolean,
): DocumentoLote[] {
  const entregados: readonly TipoDocumentoLote[] =
    estado === "ESCRITURADO" || completo
      ? DOCUMENTOS_LOTE
      : estado === "VENDIDO"
        ? DOCUMENTOS_LOTE.slice(0, prng.entero(1, 2))
        : ["PLANO"];
  return [...entregados]
    .sort((a, b) => DOCUMENTOS_LOTE.indexOf(a) - DOCUMENTOS_LOTE.indexOf(b))
    .map((tipo) => ({ tipo, entregadoEl: fecha }));
}

interface Contexto {
  hoy: FechaISO;
  clientes: Cliente[];
  numeroLote: number;
}

function sembrarLotes(
  ctx: Contexto,
  desarrollo: Desarrollo,
  definicion: DefinicionLotificacion,
): Lote[] {
  const prng = crearPrng(semillaDeTexto(`inmuebles.lotes.${desarrollo.id}`));
  const lotificadoEl = sumarDias(desarrollo.inicio, 30);
  const vendedores = VENDEDORES[desarrollo.sucursalId];
  let apartadosVencidos = 0;
  const lotes: Lote[] = [];
  for (let manzana = 1; manzana <= definicion.manzanas; manzana++) {
    const comercial = manzana === definicion.manzanas;
    for (let numero = 1; numero <= definicion.lotesPorManzana; numero++) {
      const deLaCaptura =
        manzana === LOTE_DE_LA_CAPTURA.manzana && numero === LOTE_DE_LA_CAPTURA.numero;
      const estado: EstadoLote =
        manzana === 1 && definicion.primeraManzana
          ? definicion.primeraManzana[numero - 1]
          : deLaCaptura && definicion.primeraManzana
            ? "APARTADO"
            : elegirEstado(prng, definicion.reparto);
      const superficieM2 =
        deLaCaptura && definicion.primeraManzana
          ? LOTE_DE_LA_CAPTURA.superficieM2
          : comercial
            ? prng.entero(25, 40) * 10
            : prng.entero(12, 20) * 10;
      const uso: UsoLote = comercial
        ? "COMERCIAL"
        : numero === 1
          ? "MIXTO"
          : "HABITACIONAL";
      const historial: MovimientoLote[] = [
        {
          momento: momento(lotificadoEl),
          estado: "DISPONIBLE",
          usuarioId: RESPONSABLE[desarrollo.sucursalId],
          nota: "Lotificación",
        },
      ];
      const vendido = estado === "VENDIDO" || estado === "ESCRITURADO";
      const apartadoEl = sumarDias(
        ctx.hoy,
        -(vendido ? prng.entero(60, 400) : prng.entero(2, 25)),
      );
      // Un par de apartados se dejan vencer para que la alerta y la ficha lo muestren.
      const vencido = estado === "APARTADO" && apartadosVencidos < 2 && prng.prob(0.3);
      if (vencido) apartadosVencidos += 1;
      const conCliente = estado !== "DISPONIBLE";
      if (conCliente) {
        historial.push({
          momento: momento(apartadoEl),
          estado: "APARTADO",
          usuarioId: prng.elegir(vendedores),
          nota: "Apartado con depósito",
        });
      }
      if (vendido) {
        historial.push({
          momento: momento(sumarDias(apartadoEl, prng.entero(7, 20))),
          estado: "VENDIDO",
          usuarioId: prng.elegir(vendedores),
          nota: "Venta con firma de promesa",
        });
      }
      if (estado === "ESCRITURADO") {
        historial.push({
          momento: momento(sumarDias(apartadoEl, prng.entero(40, 55))),
          estado: "ESCRITURADO",
          usuarioId: RESPONSABLE[desarrollo.sucursalId],
          nota: "Escriturado",
        });
      }
      ctx.numeroLote += 1;
      lotes.push({
        id: conId("lot", ctx.numeroLote),
        sucursalId: desarrollo.sucursalId,
        desarrolloId: desarrollo.id,
        manzana,
        numero,
        clave: claveDeLote(manzana, numero),
        superficieM2,
        uso,
        precio: Math.round((superficieM2 * definicion.precioM2) / 1_000) * 1_000,
        estado,
        ...(conCliente
          ? {
              clienteId: prng.elegir(ctx.clientes).id,
              vendedorId: prng.elegir(vendedores),
            }
          : {}),
        ...(estado === "APARTADO"
          ? {
              apartadoHasta: vencido
                ? sumarDias(ctx.hoy, -prng.entero(1, 6))
                : sumarDias(ctx.hoy, prng.entero(3, 25)),
            }
          : {}),
        responsable: RESPONSABLE_POR_OMISION,
        expediente: expedienteDe(
          prng,
          estado,
          lotificadoEl,
          estado === "VENDIDO" && prng.prob(0.4),
        ),
        historial,
        creadoEn: momento(lotificadoEl),
        actualizadoEn: historial[historial.length - 1].momento,
      });
    }
  }
  return lotes;
}

export interface SemillaTerrenos {
  desarrollos: Desarrollo[];
  lotes: Lote[];
}

/** Las dos colecciones de terrenos, coherentes entre sí. */
export function semillaTerrenos(hoy: FechaISO): SemillaTerrenos {
  const proyectos = semillaProyectos(hoy);
  const ctx: Contexto = {
    hoy,
    clientes: semillaClientes(hoy).filter((c) => c.activo),
    numeroLote: 0,
  };
  const desarrollos: Desarrollo[] = [];
  const lotes: Lote[] = [];
  DESARROLLOS.forEach((definicion, i) => {
    const id = conId("des", i + 1);
    const inicio = sumarDias(hoy, -definicion.inicioHaceDias);
    const fechaObjetivo = sumarDias(hoy, definicion.objetivoEnDias);
    const proyecto = definicion.proyectoEn
      ? proyectos.find(
          (p) =>
            p.sucursalId === definicion.sucursalId && p.estado === definicion.proyectoEn,
        )
      : undefined;
    const desarrollo: Desarrollo = {
      id,
      sucursalId: definicion.sucursalId,
      nombre: definicion.nombre,
      ciudad: definicion.ciudad,
      etapa: definicion.etapa,
      avancePct: definicion.avancePct,
      inicio,
      fechaObjetivo,
      responsableId: RESPONSABLE[definicion.sucursalId],
      areaM2: definicion.areaM2,
      costoAdquisicion: definicion.costoAdquisicion,
      ...(proyecto ? { proyectoId: proyecto.id } : {}),
      hitos: hitosDe(
        id,
        inicio,
        fechaObjetivo,
        hoy,
        definicion.inicioHaceDias + definicion.objetivoEnDias,
      ),
      creadoEn: momento(inicio, "09:00:00"),
      actualizadoEn: momento(sumarDias(hoy, -3), "09:00:00"),
    };
    desarrollos.push(desarrollo);
    if (definicion.lotificacion) {
      lotes.push(...sembrarLotes(ctx, desarrollo, definicion.lotificacion));
    }
  });
  return { desarrollos, lotes };
}

export function semillaDesarrollos(hoy: FechaISO): Desarrollo[] {
  return semillaTerrenos(hoy).desarrollos;
}

export function semillaLotes(hoy: FechaISO): Lote[] {
  return semillaTerrenos(hoy).lotes;
}

/** Una geocerca sembrada: su contorno abierto; la semilla lo cierra. */
type DefinicionGeocerca = Pick<Geocerca, "nombre" | "tipo" | "nota"> & {
  vertices: readonly [number, number][];
};

/*
 * Zonas de ejemplo en Monterrey y Guadalajara, trazadas para que la demo traiga
 * los tres colores del análisis: los desarrollos de Escobedo, Apodaca y Zapopan
 * caen en zonas de interés (verde), el de Monterrey en la franja federal del río
 * (rojo) y el de Tlajomulco fuera de toda zona de interés (amarillo).
 */
const GEOCERCAS: readonly DefinicionGeocerca[] = [
  {
    nombre: "Corredor norte de Escobedo",
    tipo: "INTERES",
    nota: "Crecimiento habitacional sobre la carretera a Laredo.",
    vertices: [
      [25.76, -100.4],
      [25.76, -100.3],
      [25.82, -100.29],
      [25.85, -100.33],
      [25.82, -100.4],
    ],
  },
  {
    nombre: "Corredor industrial de Apodaca",
    tipo: "INTERES",
    nota: "Naves y parques industriales cerca del aeropuerto.",
    vertices: [
      [25.75, -100.27],
      [25.75, -100.15],
      [25.83, -100.15],
      [25.83, -100.27],
    ],
  },
  {
    nombre: "Parques industriales de Apodaca",
    tipo: "PLUSVALIA",
    nota: "Precio por metro al alza en los últimos tres años.",
    vertices: [
      [25.77, -100.25],
      [25.77, -100.2],
      [25.81, -100.2],
      [25.81, -100.25],
    ],
  },
  {
    nombre: "Centro y poniente de Monterrey",
    tipo: "INTERES",
    nota: "Demanda comercial sostenida en la zona metropolitana.",
    vertices: [
      [25.64, -100.42],
      [25.64, -100.26],
      [25.74, -100.26],
      [25.74, -100.42],
    ],
  },
  {
    nombre: "Zona federal del río Santa Catarina",
    tipo: "RESTRICCION",
    nota: "Cauce y franja de protección: no se permite construir.",
    vertices: [
      [25.688, -100.41],
      [25.688, -100.27],
      [25.712, -100.27],
      [25.712, -100.41],
    ],
  },
  {
    nombre: "Zapopan poniente",
    tipo: "INTERES",
    nota: "Vivienda media y residencial en expansión.",
    vertices: [
      [20.69, -103.47],
      [20.69, -103.38],
      [20.77, -103.38],
      [20.77, -103.47],
    ],
  },
  {
    nombre: "Corredor avenida Vallarta",
    tipo: "PLUSVALIA",
    nota: "Corredor comercial con alta plusvalía.",
    vertices: [
      [20.71, -103.44],
      [20.71, -103.4],
      [20.75, -103.4],
      [20.75, -103.44],
    ],
  },
  {
    nombre: "Bosque La Primavera",
    tipo: "RESTRICCION",
    nota: "Área natural protegida.",
    vertices: [
      [20.58, -103.62],
      [20.58, -103.5],
      [20.68, -103.5],
      [20.68, -103.62],
    ],
  },
  {
    nombre: "Corredor industrial de El Salto",
    tipo: "INTERES",
    nota: "Logística e industria al sur de Guadalajara.",
    vertices: [
      [20.5, -103.36],
      [20.5, -103.26],
      [20.56, -103.26],
      [20.56, -103.36],
    ],
  },
];

/** Las geocercas de ejemplo, con el contorno cerrado (el último vértice repite el primero). */
export function semillaGeocercas(hoy: FechaISO): Geocerca[] {
  const creado = momento(sumarDias(hoy, -90), "09:00:00");
  return GEOCERCAS.map((definicion, i) => {
    const anillo: Coordenadas[] = definicion.vertices.map(([lat, lng]) => ({ lat, lng }));
    return {
      id: conId("geo", i + 1),
      nombre: definicion.nombre,
      tipo: definicion.tipo,
      nota: definicion.nota,
      poligono: [...anillo, anillo[0]],
      creadoEn: creado,
      actualizadoEn: creado,
    };
  });
}
