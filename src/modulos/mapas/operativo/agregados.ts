import type { OpcionSelector, PinMapa } from "@/components/shared";
import type { Categoria, Cliente } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import type { EstadoProyecto, Proyecto } from "@/modulos/proyectos";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatMonedaCompacta, formatPorcentaje } from "@/nucleo/formato";
import type { Sucursal } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  TONO_SEMAFORO,
  obrasOperativas,
  proyectosSinUbicar,
  resumirPorZona,
  tamanosPorTercios,
  tiempoTranscurrido,
  zonasDeSucursal,
} from "../dominio/operativo";
import type {
  ObraOperativa,
  SemaforoOperativo,
  TipoUbicacion,
  UbicacionOperativa,
} from "../dominio/tipos";

/** Operación: un pin por ubicación. Dirección: un pin por zona y la tabla comparativa. */
export type VistaMapa = "operacion" | "direccion";

export const VISTAS_MAPA: readonly { valor: VistaMapa; etiqueta: string }[] = [
  { valor: "operacion", etiqueta: "Operación" },
  { valor: "direccion", etiqueta: "Dirección" },
];

export const TODAS_LAS_ZONAS = "todas";

/** Prefijo de los pines de zona, para no confundirlos con ids de ubicación. */
const PREFIJO_PIN_ZONA = "zona:";

export interface FiltrosMapa {
  /** Nombre de la zona o `TODAS_LAS_ZONAS`. */
  zona: string;
  clienteId?: string;
  estado?: EstadoProyecto;
}

/**
 * Quién ve los importes: el semáforo, el porcentaje ejercido y el presupuesto
 * los ve cualquiera con el mapa; el ejercido, por ejercer y excedente exigen
 * `finanzas.cuentas-por-pagar.ver`; facturado y por facturar,
 * `finanzas.cuentas-por-cobrar.ver`.
 */
export interface PermisosCifras {
  verEjercido: boolean;
  verFacturado: boolean;
}

/** Un importe que el rol puede no tener permiso de ver: `null` es «sin permiso». */
export type Cifra = number | null;

export interface DatosMapaOperativo {
  ubicaciones: readonly UbicacionOperativa[];
  proyectos: readonly Proyecto[];
  clientes: readonly Pick<Cliente, "id" | "nombre">[];
  sucursales: readonly Pick<Sucursal, "id" | "nombre">[];
  cuentasPorCobrar: readonly CuentaPorCobrar[];
  cuentasPorPagar: readonly CuentaPorPagar[];
  categorias: readonly Categoria[];
  hoy: FechaISO;
  sucursalActivaId: string | null;
}

export interface KpisMapa {
  obras: number;
  presupuesto: number;
  ejercido: Cifra;
  /** Máx(0, Σ presupuesto − Σ ejercido). */
  porEjercer: Cifra;
  /** Σ ejercido / Σ presupuesto; lo ve cualquiera con el mapa. */
  porcentajeEjercido: number;
  facturado: Cifra;
  porFacturar: Cifra;
}

export interface FichaObra {
  tipo: "OBRA";
  ubicacion: UbicacionOperativa;
  proyecto: Proyecto;
  cliente: string;
  semaforo: SemaforoOperativo;
  porcentajeEjercido: number;
  tiempoTranscurrido: number | null;
  /** El ejercido rebasó el presupuesto (se avisa aunque no se vea el importe). */
  rebasa: boolean;
  presupuesto: number;
  ejercido: Cifra;
  porEjercer: Cifra;
  excedente: Cifra;
  facturado: Cifra;
  porFacturar: Cifra;
}

export interface FichaInstalacion {
  tipo: Exclude<TipoUbicacion, "OBRA">;
  ubicacion: UbicacionOperativa;
}

export type FichaUbicacion = FichaObra | FichaInstalacion;

export interface FilaZona {
  clave: string;
  zona: string;
  /** Nombre de la sucursal, solo con «Todas». */
  sucursal?: string;
  obras: number;
  semaforo: SemaforoOperativo;
  porcentajeEjercido: number;
  presupuesto: number;
  ejercido: Cifra;
  porEjercer: Cifra;
  excedente: Cifra;
  facturado: Cifra;
  porFacturar: Cifra;
}

export interface ModeloMapaOperativo {
  /** La zona del filtro si sigue existiendo; si no, todas. */
  zonaVigente: string;
  opcionesZona: { valor: string; etiqueta: string; conteo: number }[];
  opcionesCliente: OpcionSelector[];
  /**
   * Obras vigentes más bases y oficinas, sin filtrar: el número de la opción
   * «Todas» del selector de zona.
   */
  totalUbicaciones: number;
  kpis: KpisMapa;
  pines: PinMapa[];
  /** Ficha de cada ubicación visible en la vista Operación, por id. */
  fichas: ReadonlyMap<string, FichaUbicacion>;
  /** Comparativo de la vista Dirección. */
  zonas: FilaZona[];
  sinUbicar: Proyecto[];
  /** Zonas de la sucursal activa, para sugerir al ubicar. */
  zonasSugeridas: string[];
}

function cifra(permitido: boolean, valor: number): Cifra {
  return permitido ? valor : null;
}

/** Id del pin de una zona en la vista Dirección. */
export function idPinZona(clave: string): string {
  return `${PREFIJO_PIN_ZONA}${clave}`;
}

/** La fila de zona de un pin de la vista Dirección; `undefined` si el pin es una ubicación. */
export function zonaDePin(
  pinId: string,
  zonas: readonly FilaZona[],
): FilaZona | undefined {
  return zonas.find((z) => idPinZona(z.clave) === pinId);
}

function textoPorcentaje(fraccion: number): string {
  return formatPorcentaje(fraccion, 0);
}

function pinesDeObras(obras: readonly ObraOperativa[]): PinMapa[] {
  const tamanos = tamanosPorTercios(obras.map((o) => o.indicadores.presupuesto));
  return obras.map((obra, indice) => ({
    id: obra.ubicacion.id,
    coordenadas: obra.ubicacion.coordenadas,
    etiqueta: `${obra.proyecto.nombre} · ${formatMonedaCompacta(obra.indicadores.presupuesto)}`,
    tono: TONO_SEMAFORO[obra.semaforo],
    valor: textoPorcentaje(obra.indicadores.porcentajeEjercido),
    tamano: tamanos[indice],
    forma: "circulo",
  }));
}

function pinesDeInstalaciones(instalaciones: readonly UbicacionOperativa[]): PinMapa[] {
  return instalaciones.map((u) => ({
    id: u.id,
    coordenadas: u.coordenadas,
    etiqueta: u.nombre,
    tono: "neutro",
    tamano: "sm",
    forma: "rombo",
  }));
}

/**
 * Vista-modelo de Mapa operativo: filtra, calcula indicadores, arma los pines
 * de la vista elegida y oculta los importes que el rol no puede ver.
 */
export function modeloMapaOperativo(
  datos: DatosMapaOperativo,
  filtros: FiltrosMapa,
  vista: VistaMapa,
  permisos: PermisosCifras,
): ModeloMapaOperativo {
  const { verEjercido, verFacturado } = permisos;
  const todas = datos.sucursalActivaId === null;
  const nombreCliente = new Map(datos.clientes.map((c) => [c.id, c.nombre]));
  const nombreSucursal = new Map(datos.sucursales.map((s) => [s.id, s.nombre]));

  const obras = obrasOperativas(datos);
  const instalaciones = datos.ubicaciones.filter(
    (u): u is UbicacionOperativa & { tipo: Exclude<TipoUbicacion, "OBRA"> } =>
      u.tipo !== "OBRA",
  );

  // Zonas de lo visible: obras vigentes y bases u oficinas.
  const conteoZona = new Map<string, number>();
  for (const u of [...obras.map((o) => o.ubicacion), ...instalaciones]) {
    conteoZona.set(u.zona, (conteoZona.get(u.zona) ?? 0) + 1);
  }
  const zonaVigente = conteoZona.has(filtros.zona) ? filtros.zona : TODAS_LAS_ZONAS;
  const enZona = (u: UbicacionOperativa) =>
    zonaVigente === TODAS_LAS_ZONAS || u.zona === zonaVigente;

  const obrasFiltradas = obras.filter(
    (o) =>
      enZona(o.ubicacion) &&
      (filtros.clienteId === undefined || o.proyecto.clienteId === filtros.clienteId) &&
      (filtros.estado === undefined || o.proyecto.estado === filtros.estado),
  );
  const instalacionesFiltradas = instalaciones.filter(enZona);

  const presupuesto = sumar(obrasFiltradas.map((o) => o.indicadores.presupuesto));
  const ejercido = sumar(obrasFiltradas.map((o) => o.indicadores.ejercido));
  const kpis: KpisMapa = {
    obras: obrasFiltradas.length,
    presupuesto,
    ejercido: cifra(verEjercido, ejercido),
    porEjercer: cifra(
      verEjercido,
      Math.max(0, redondearCentavos(presupuesto - ejercido)),
    ),
    porcentajeEjercido: presupuesto > 0 ? ejercido / presupuesto : 0,
    facturado: cifra(
      verFacturado,
      sumar(obrasFiltradas.map((o) => o.indicadores.facturado)),
    ),
    porFacturar: cifra(
      verFacturado,
      sumar(obrasFiltradas.map((o) => o.indicadores.porFacturar)),
    ),
  };

  const resumenes = resumirPorZona(obrasFiltradas, todas);
  const zonas: FilaZona[] = resumenes.map((z) => ({
    clave: z.clave,
    zona: z.zona,
    ...(z.sucursalId
      ? { sucursal: nombreSucursal.get(z.sucursalId) ?? z.sucursalId }
      : {}),
    obras: z.obras,
    semaforo: z.semaforo,
    porcentajeEjercido: z.porcentajeEjercido,
    presupuesto: z.presupuesto,
    ejercido: cifra(verEjercido, z.ejercido),
    porEjercer: cifra(verEjercido, z.porEjercer),
    excedente: cifra(verEjercido, z.excedente),
    facturado: cifra(verFacturado, z.facturado),
    porFacturar: cifra(verFacturado, z.porFacturar),
  }));

  let pines: PinMapa[];
  if (vista === "direccion") {
    const tamanos = tamanosPorTercios(resumenes.map((z) => z.presupuesto));
    pines = resumenes.map((z, indice) => {
      const sucursal = z.sucursalId
        ? ` (${nombreSucursal.get(z.sucursalId) ?? z.sucursalId})`
        : "";
      return {
        id: idPinZona(z.clave),
        coordenadas: z.centro,
        etiqueta: `${z.zona}${sucursal} · ${z.obras} ${z.obras === 1 ? "obra" : "obras"} · ${formatMonedaCompacta(z.presupuesto)}`,
        tono: TONO_SEMAFORO[z.semaforo],
        valor: textoPorcentaje(z.porcentajeEjercido),
        tamano: tamanos[indice],
        forma: "circulo",
      };
    });
  } else {
    pines = [
      ...pinesDeObras(obrasFiltradas),
      ...pinesDeInstalaciones(instalacionesFiltradas),
    ];
  }

  const fichas = new Map<string, FichaUbicacion>();
  for (const obra of obrasFiltradas) {
    const { indicadores } = obra;
    fichas.set(obra.ubicacion.id, {
      tipo: "OBRA",
      ubicacion: obra.ubicacion,
      proyecto: obra.proyecto,
      cliente: nombreCliente.get(obra.proyecto.clienteId) ?? obra.proyecto.clienteId,
      semaforo: obra.semaforo,
      porcentajeEjercido: indicadores.porcentajeEjercido,
      tiempoTranscurrido: tiempoTranscurrido(obra.proyecto, datos.hoy),
      rebasa: indicadores.excedente > 0,
      presupuesto: indicadores.presupuesto,
      ejercido: cifra(verEjercido, indicadores.ejercido),
      porEjercer: cifra(verEjercido, indicadores.porEjercer),
      excedente: cifra(verEjercido, indicadores.excedente),
      facturado: cifra(verFacturado, indicadores.facturado),
      porFacturar: cifra(verFacturado, indicadores.porFacturar),
    });
  }
  for (const instalacion of instalacionesFiltradas) {
    fichas.set(instalacion.id, { tipo: instalacion.tipo, ubicacion: instalacion });
  }

  const clientesConObra = new Set(obras.map((o) => o.proyecto.clienteId));
  const opcionesCliente = [...clientesConObra]
    .map((id) => ({ valor: id, etiqueta: nombreCliente.get(id) ?? id }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));

  const totalUbicaciones = obras.length + instalaciones.length;
  const opcionesZona = [
    {
      valor: TODAS_LAS_ZONAS,
      etiqueta: "Todas",
      conteo: totalUbicaciones,
    },
    ...[...conteoZona.entries()]
      .sort(([a], [b]) => a.localeCompare(b, "es"))
      .map(([zona, conteo]) => ({ valor: zona, etiqueta: zona, conteo })),
  ];

  return {
    zonaVigente,
    opcionesZona,
    opcionesCliente,
    totalUbicaciones,
    kpis,
    pines,
    fichas,
    zonas,
    sinUbicar: proyectosSinUbicar(datos.proyectos, datos.ubicaciones),
    zonasSugeridas: datos.sucursalActivaId
      ? zonasDeSucursal(datos.ubicaciones, datos.sucursalActivaId)
      : [],
  };
}
