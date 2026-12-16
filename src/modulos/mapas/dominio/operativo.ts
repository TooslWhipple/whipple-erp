import type { TonoChip } from "@/components/shared";
import type { Categoria } from "@/modulos/catalogos";
import type { CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import { resumenFinanciero } from "@/modulos/obra";
import type { Proyecto } from "@/modulos/proyectos";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type {
  IndicadoresObra,
  ObraOperativa,
  ResumenZona,
  SemaforoOperativo,
  TamanoPin,
  TipoUbicacion,
  UbicacionOperativa,
} from "./tipos";

export const ETIQUETA_TIPO_UBICACION: Record<TipoUbicacion, string> = {
  OBRA: "Obra",
  BASE: "Base",
  OFICINA: "Oficina",
};

/** Semáforos del más grave al más leve: una zona toma el primero que tenga alguna de sus obras. */
export const SEMAFOROS_OPERATIVOS: readonly SemaforoOperativo[] = [
  "POR_VALIDAR",
  "POR_AGOTARSE",
  "ATENCION",
  "EN_RITMO",
];

export const ETIQUETA_SEMAFORO: Record<SemaforoOperativo, string> = {
  EN_RITMO: "En ritmo",
  ATENCION: "Atención",
  POR_AGOTARSE: "Por agotarse",
  POR_VALIDAR: "Por validar",
};

/** `TonoChip` no tiene naranja: «por agotarse» va en rojo. */
export const TONO_SEMAFORO: Record<SemaforoOperativo, TonoChip> = {
  EN_RITMO: "verde",
  ATENCION: "ambar",
  POR_AGOTARSE: "rojo",
  POR_VALIDAR: "morado",
};

export const DESCRIPCION_SEMAFORO: Record<SemaforoOperativo, string> = {
  EN_RITMO: "El ejercido va al paso del tiempo transcurrido.",
  ATENCION: "El ejercido va de 5 a 15 puntos por delante del tiempo.",
  POR_AGOTARSE:
    "Lleva 90% o más del presupuesto, o 15 puntos o más por delante del tiempo.",
  POR_VALIDAR: "El ejercido rebasó el presupuesto.",
};

/** Umbral de presupuesto ejercido a partir del cual una obra activa va «por agotarse». */
const UMBRAL_AGOTARSE = 0.9;
/** Puntos de ejercido por delante del tiempo para «por agotarse» y para «atención». */
const PUNTOS_AGOTARSE = 15;
const PUNTOS_ATENCION = 5;

/**
 * Cifras de una obra con la misma regla que el tablero y Control de obra
 * (`resumenFinanciero`): ejercido = lo pagado de sus cuentas por pagar;
 * facturado = el total de sus cuentas por cobrar; solo MXN y sin canceladas.
 */
export function indicadoresDeObra(
  proyecto: Proyecto,
  cuentasPorCobrar: readonly CuentaPorCobrar[],
  cuentasPorPagar: readonly CuentaPorPagar[],
  categorias: readonly Categoria[],
  hoy: FechaISO,
): IndicadoresObra {
  const resumen = resumenFinanciero(
    proyecto,
    cuentasPorCobrar,
    cuentasPorPagar,
    categorias,
    hoy,
  );
  const { presupuesto, ejercido, facturado, venta } = resumen;
  return {
    presupuesto,
    ejercido,
    porEjercer: Math.max(0, redondearCentavos(presupuesto - ejercido)),
    excedente: Math.max(0, redondearCentavos(ejercido - presupuesto)),
    facturado,
    venta,
    porFacturar: Math.max(0, redondearCentavos(venta - facturado)),
    porcentajeEjercido: presupuesto > 0 ? ejercido / presupuesto : 0,
  };
}

/**
 * Fracción del plazo transcurrida de inicio a hoy, acotada entre 0 y 1.
 * Sin fin estimado, o con un fin igual o anterior al inicio, es `null`.
 */
export function tiempoTranscurrido(
  proyecto: Pick<Proyecto, "fechaInicio" | "fechaFinEstimada">,
  hoy: FechaISO,
): number | null {
  if (!proyecto.fechaFinEstimada) return null;
  const plazo = diasEntre(proyecto.fechaInicio, proyecto.fechaFinEstimada);
  if (plazo <= 0) return null;
  const transcurrido = diasEntre(proyecto.fechaInicio, hoy) / plazo;
  return Math.min(1, Math.max(0, transcurrido));
}

/**
 * Semáforo de una obra (regla propia: la captura enseña los estados, no los
 * umbrales). Compara el porcentaje ejercido con el porcentaje de tiempo
 * transcurrido. Un proyecto sin fin estimado, sin presupuesto o terminado solo
 * distingue «por validar» y «en ritmo».
 */
export function semaforoOperativo(
  proyecto: Pick<Proyecto, "estado" | "fechaInicio" | "fechaFinEstimada">,
  indicadores: Pick<IndicadoresObra, "presupuesto" | "ejercido">,
  hoy: FechaISO,
): SemaforoOperativo {
  const { presupuesto, ejercido } = indicadores;
  if (ejercido > presupuesto) return "POR_VALIDAR";
  const tiempo = tiempoTranscurrido(proyecto, hoy);
  if (tiempo === null || presupuesto <= 0 || proyecto.estado === "TERMINADO")
    return "EN_RITMO";
  const fraccion = ejercido / presupuesto;
  // Puntos porcentuales a dos decimales, para que 55% contra 50% dé 5 y no 4.999….
  const puntosAdelante = Math.round((fraccion - tiempo) * 10_000) / 100;
  if (fraccion >= UMBRAL_AGOTARSE || puntosAdelante >= PUNTOS_AGOTARSE)
    return "POR_AGOTARSE";
  if (puntosAdelante >= PUNTOS_ATENCION) return "ATENCION";
  return "EN_RITMO";
}

/** El más grave de los semáforos dados; sin ninguno, «en ritmo». */
export function peorSemaforo(semaforos: readonly SemaforoOperativo[]): SemaforoOperativo {
  return SEMAFOROS_OPERATIVOS.find((s) => semaforos.includes(s)) ?? "EN_RITMO";
}

/** Un proyecto cancelado no entra al mapa, a los indicadores ni a la lista de sin ubicar. */
export function proyectoEnMapa(proyecto: Pick<Proyecto, "estado">): boolean {
  return proyecto.estado !== "CANCELADO";
}

/** Las ubicaciones de tipo obra unidas a su proyecto vigente, con cifras y semáforo. */
export function obrasOperativas(datos: {
  ubicaciones: readonly UbicacionOperativa[];
  proyectos: readonly Proyecto[];
  cuentasPorCobrar: readonly CuentaPorCobrar[];
  cuentasPorPagar: readonly CuentaPorPagar[];
  categorias: readonly Categoria[];
  hoy: FechaISO;
}): ObraOperativa[] {
  const proyectosPorId = new Map(datos.proyectos.map((p) => [p.id, p]));
  return datos.ubicaciones.flatMap((ubicacion) => {
    if (ubicacion.tipo !== "OBRA" || !ubicacion.proyectoId) return [];
    const proyecto = proyectosPorId.get(ubicacion.proyectoId);
    if (!proyecto || !proyectoEnMapa(proyecto)) return [];
    const indicadores = indicadoresDeObra(
      proyecto,
      datos.cuentasPorCobrar,
      datos.cuentasPorPagar,
      datos.categorias,
      datos.hoy,
    );
    return [
      {
        ubicacion,
        proyecto,
        indicadores,
        semaforo: semaforoOperativo(proyecto, indicadores, datos.hoy),
      },
    ];
  });
}

/** Proyectos vigentes que todavía no tienen una ubicación de obra. */
export function proyectosSinUbicar(
  proyectos: readonly Proyecto[],
  ubicaciones: readonly UbicacionOperativa[],
): Proyecto[] {
  const ubicados = new Set(
    ubicaciones.flatMap((u) => (u.proyectoId ? [u.proyectoId] : [])),
  );
  return proyectos.filter((p) => proyectoEnMapa(p) && !ubicados.has(p.id));
}

const TAMANOS: readonly TamanoPin[] = ["sm", "md", "lg"];

/**
 * Tamaño de cada valor por tercios de su orden: el tercio menor es `sm` y el
 * mayor `lg`. Valores iguales caen en el mismo tercio; si todos son iguales
 * (o hay uno solo), todos son `md`. Devuelve los tamaños en el orden recibido.
 */
export function tamanosPorTercios(valores: readonly number[]): TamanoPin[] {
  const ordenados = [...valores].sort((a, b) => a - b);
  if (ordenados.length === 0) return [];
  if (ordenados[0] === ordenados[ordenados.length - 1]) return valores.map(() => "md");
  return valores.map((valor) => {
    const posicion = ordenados.indexOf(valor);
    return TAMANOS[Math.floor((posicion * 3) / ordenados.length)];
  });
}

/**
 * Suma las obras por zona para la vista Dirección. Con `porSucursal` (sucursal
 * en «Todas»), la clave es sucursal y zona, para no mezclar dos zonas del mismo
 * nombre en ciudades distintas. Por ejercer es máx(0, Σ presupuesto − Σ
 * ejercido) y el excedente, la suma de los excedentes de sus obras.
 */
export function resumirPorZona(
  obras: readonly ObraOperativa[],
  porSucursal: boolean,
): ResumenZona[] {
  const grupos = new Map<string, ObraOperativa[]>();
  for (const obra of obras) {
    const { zona, sucursalId } = obra.ubicacion;
    const clave = porSucursal ? `${sucursalId}|${zona}` : zona;
    grupos.set(clave, [...(grupos.get(clave) ?? []), obra]);
  }
  return [...grupos.entries()].map(([clave, delGrupo]) => {
    const suma = (campo: keyof IndicadoresObra) =>
      sumar(delGrupo.map((o) => o.indicadores[campo]));
    const presupuesto = suma("presupuesto");
    const ejercido = suma("ejercido");
    const primera = delGrupo[0].ubicacion;
    return {
      clave,
      zona: primera.zona,
      ...(porSucursal ? { sucursalId: primera.sucursalId } : {}),
      centro: {
        lat:
          delGrupo.reduce((s, o) => s + o.ubicacion.coordenadas.lat, 0) / delGrupo.length,
        lng:
          delGrupo.reduce((s, o) => s + o.ubicacion.coordenadas.lng, 0) / delGrupo.length,
      },
      obras: delGrupo.length,
      presupuesto,
      ejercido,
      porEjercer: Math.max(0, redondearCentavos(presupuesto - ejercido)),
      excedente: suma("excedente"),
      facturado: suma("facturado"),
      porFacturar: suma("porFacturar"),
      porcentajeEjercido: presupuesto > 0 ? ejercido / presupuesto : 0,
      semaforo: peorSemaforo(delGrupo.map((o) => o.semaforo)),
    };
  });
}

/** Zonas distintas de las ubicaciones de una sucursal, en orden alfabético. */
export function zonasDeSucursal(
  ubicaciones: readonly UbicacionOperativa[],
  sucursalId: string,
): string[] {
  const zonas = new Set(
    ubicaciones.filter((u) => u.sucursalId === sucursalId).map((u) => u.zona),
  );
  return [...zonas].sort((a, b) => a.localeCompare(b, "es"));
}

/**
 * Zona tal como se guarda: sin espacios sobrantes y, si coincide sin distinguir
 * mayúsculas con una zona existente, con la grafía existente.
 */
export function normalizarZona(zona: string, existentes: readonly string[]): string {
  const limpia = zona.trim().replace(/\s+/g, " ");
  const llave = limpia.toLocaleLowerCase("es");
  return existentes.find((z) => z.toLocaleLowerCase("es") === llave) ?? limpia;
}
