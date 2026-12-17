import { esHoraValida } from "@/modulos/logistica";
import {
  diasEntre,
  finDeMes,
  inicioDeMes,
  lunesDeSemana,
  sumarDias,
} from "@/nucleo/fechas";
import { formatCantidad, formatFecha } from "@/nucleo/formato";
import { esEnteroEntre } from "@/nucleo/numeros";
import { puede } from "@/nucleo/sesion/permisos";
import type { Rol, Usuario } from "@/nucleo/sesion/tipos";
import type { Entidad, FechaISO } from "@/nucleo/tipos";

import { periodoDeOpcion } from "../reportes/calculos";
import { REPORTES } from "../reportes/definiciones";
import { textoDeCelda, textoDeValor } from "../reportes/formato";
import type {
  DefinicionReporte,
  FiltroReporte,
  IdReporte,
  ResultadoReporte,
} from "../reportes/tipos";

/*
 * Reportes programados (decisiones 9 a 11 del sub-plan 17 del catálogo 88):
 * definiciones guardadas que el programador corre una vez por día y por
 * sucursal activa. La hora es informativa: no hay servidor, el envío ocurre
 * al abrir el ERP o con «Enviar ahora».
 */

export type FrecuenciaDeReporte = "DIARIA" | "SEMANAL" | "MENSUAL";

export const FRECUENCIAS_DE_REPORTE: readonly FrecuenciaDeReporte[] = [
  "DIARIA",
  "SEMANAL",
  "MENSUAL",
];

export const ETIQUETA_FRECUENCIA: Readonly<Record<FrecuenciaDeReporte, string>> = {
  DIARIA: "Diaria",
  SEMANAL: "Semanal",
  MENSUAL: "Mensual",
};

/** El reporte diario de dirección: el único tipo que no es uno de `REPORTES`. */
export const TIPO_DIARIO_DE_DIRECCION = "DIARIO_DE_DIRECCION";

export type TipoDeReporteProgramado = typeof TIPO_DIARIO_DE_DIRECCION | IdReporte;

export interface ReporteProgramado extends Entidad {
  nombre: string;
  tipo: TipoDeReporteProgramado;
  frecuencia: FrecuenciaDeReporte;
  /** 1 lunes a 7 domingo, si es semanal. */
  diaDeSemana?: number;
  /** 1 a 31, si es mensual (el último día del mes si el mes es más corto). */
  diaDelMes?: number;
  /** "HH:MM", informativa. */
  hora: string;
  /** Usuarios; se envía a su correo. */
  destinatarioIds: string[];
  activo: boolean;
}

/** Lo que se captura de una definición; `activo` lo maneja su propio servicio. */
export type EntradaDeReporte = Pick<
  ReporteProgramado,
  | "nombre"
  | "tipo"
  | "frecuencia"
  | "diaDeSemana"
  | "diaDelMes"
  | "hora"
  | "destinatarioIds"
>;

/** Nombre de los días de la semana, del lunes (1) al domingo (7). */
export const DIAS_DE_LA_SEMANA: readonly string[] = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];

/** Último día que se puede pedir de un mes. */
export const ULTIMO_DIA_DEL_MES = 31;

/** Los tipos que se pueden programar, con su nombre: el diario y los diez de `REPORTES`. */
export const TIPOS_DE_REPORTE_PROGRAMABLE: readonly {
  tipo: TipoDeReporteProgramado;
  nombre: string;
}[] = [
  { tipo: TIPO_DIARIO_DE_DIRECCION, nombre: "Reporte diario de dirección" },
  ...REPORTES.map((reporte) => ({ tipo: reporte.id, nombre: reporte.titulo })),
];

/** Permiso que debe tener el rol de quien recibe el reporte diario: el de su pantalla. */
export const PERMISO_DEL_DIARIO = "tablero.programados.ver";

/** La definición de `REPORTES` del tipo; el diario no tiene. */
export function definicionDeTipo(
  tipo: TipoDeReporteProgramado,
): DefinicionReporte | undefined {
  return REPORTES.find((reporte) => reporte.id === tipo);
}

/** Permiso que debe tener un destinatario: el de la pantalla de origen del reporte. */
export function permisoDeTipo(tipo: TipoDeReporteProgramado): string {
  return definicionDeTipo(tipo)?.permiso ?? PERMISO_DEL_DIARIO;
}

/** Si el texto es uno de los tipos que se pueden programar. */
export function esTipoProgramable(tipo: string): tipo is TipoDeReporteProgramado {
  return TIPOS_DE_REPORTE_PROGRAMABLE.some((t) => t.tipo === tipo);
}

/** Si el rol puede recibir un reporte del tipo: tiene el permiso de su pantalla de origen. */
export function rolPuedeRecibir(
  rol: Pick<Rol, "permisos"> | undefined,
  tipo: TipoDeReporteProgramado,
): boolean {
  return puede(rol, permisoDeTipo(tipo));
}

/** Quién se ofrece como destinatario: usuarios activos, con correo y cuyo rol puede recibirlo. */
export function destinatariosPosibles<
  T extends Pick<Usuario, "id" | "correo" | "rolId" | "activo">,
>(
  usuarios: readonly T[],
  roles: readonly Pick<Rol, "id" | "permisos">[],
  tipo: TipoDeReporteProgramado,
): T[] {
  return usuarios.filter(
    (u) =>
      u.activo &&
      u.correo.trim() !== "" &&
      rolPuedeRecibir(
        roles.find((r) => r.id === u.rolId),
        tipo,
      ),
  );
}

/** Nombre del tipo, o el propio tipo si no es programable. */
export function nombreDeTipo(tipo: string): string {
  return TIPOS_DE_REPORTE_PROGRAMABLE.find((t) => t.tipo === tipo)?.nombre ?? tipo;
}

/** Día de la semana de la fecha: 1 lunes a 7 domingo. */
export function diaDeLaSemana(fecha: FechaISO): number {
  return diasEntre(lunesDeSemana(fecha), fecha) + 1;
}

/**
 * Si la definición toca hoy: la diaria siempre; la semanal si hoy es su día;
 * la mensual si hoy es su día o, cuando el mes es más corto, en su último día.
 */
export function tocaHoy(
  reporte: Pick<ReporteProgramado, "frecuencia" | "diaDeSemana" | "diaDelMes">,
  hoy: FechaISO,
): boolean {
  switch (reporte.frecuencia) {
    case "DIARIA":
      return true;
    case "SEMANAL":
      return reporte.diaDeSemana === diaDeLaSemana(hoy);
    case "MENSUAL": {
      if (reporte.diaDelMes === undefined) return false;
      const dia = Number(hoy.slice(8, 10));
      const ultimo = Number(finDeMes(hoy).slice(8, 10));
      return reporte.diaDelMes === dia || (reporte.diaDelMes > ultimo && dia === ultimo);
    }
  }
}

/** «8:00» de «08:00». */
function horaLegible(hora: string): string {
  const [horas, minutos] = hora.split(":");
  return `${Number(horas)}:${minutos}`;
}

/** «Diario 8:00», «Lunes 9:00» o «Mensual, día 1 8:00». */
export function etiquetaDeFrecuencia(
  reporte: Pick<ReporteProgramado, "frecuencia" | "diaDeSemana" | "diaDelMes" | "hora">,
): string {
  const hora = horaLegible(reporte.hora);
  switch (reporte.frecuencia) {
    case "DIARIA":
      return `Diario ${hora}`;
    case "SEMANAL":
      return `${DIAS_DE_LA_SEMANA[(reporte.diaDeSemana ?? 1) - 1]} ${hora}`;
    case "MENSUAL":
      return `Mensual, día ${reporte.diaDelMes ?? 1} ${hora}`;
  }
}

export interface ErrorDeReporte {
  campo: keyof EntradaDeReporte;
  motivo: string;
}

/** Todo lo que impide guardar la definición, campo por campo. */
export function erroresDeReporte(entrada: EntradaDeReporte): ErrorDeReporte[] {
  const errores: ErrorDeReporte[] = [];
  if (entrada.nombre.trim() === "") {
    errores.push({ campo: "nombre", motivo: "Escribe el nombre del reporte." });
  }
  if (!esTipoProgramable(entrada.tipo)) {
    errores.push({ campo: "tipo", motivo: "Elige el reporte que se envía." });
  }
  if (
    entrada.frecuencia === "SEMANAL" &&
    !esEnteroEntre(entrada.diaDeSemana, 1, DIAS_DE_LA_SEMANA.length)
  ) {
    errores.push({ campo: "diaDeSemana", motivo: "Elige el día de la semana." });
  }
  if (
    entrada.frecuencia === "MENSUAL" &&
    !esEnteroEntre(entrada.diaDelMes, 1, ULTIMO_DIA_DEL_MES)
  ) {
    errores.push({
      campo: "diaDelMes",
      motivo: `El día del mes va de 1 a ${ULTIMO_DIA_DEL_MES}.`,
    });
  }
  if (!esHoraValida(entrada.hora)) {
    errores.push({
      campo: "hora",
      motivo: "Escribe la hora en formato HH:MM, de 00:00 a 23:59.",
    });
  }
  if (entrada.destinatarioIds.length === 0) {
    errores.push({ campo: "destinatarioIds", motivo: "Elige al menos un destinatario." });
  }
  return errores;
}

/** El primer error de la definición, o `null` si se puede guardar. */
export function errorDeReporte(entrada: EntradaDeReporte): ErrorDeReporte | null {
  return erroresDeReporte(entrada)[0] ?? null;
}

/** Lo que lleva un correo de reporte: indicadores con su texto y filas ya escritas. */
export interface ContenidoDeCorreo {
  indicadores: readonly { etiqueta: string; texto: string }[];
  filas: readonly string[];
}

/** El contenido de un resultado de `REPORTES`: sus indicadores y cada fila de su tabla. */
export function contenidoDeResultado(resultado: ResultadoReporte): ContenidoDeCorreo {
  const { columnas, filas } = resultado.tabla;
  return {
    indicadores: resultado.indicadores.map((indicador) => ({
      etiqueta: indicador.etiqueta,
      texto: textoDeValor(indicador.valor, indicador.tipo),
    })),
    filas: filas.map((fila) =>
      columnas
        .map(
          (columna) =>
            `${columna.etiqueta}: ${textoDeCelda(fila[columna.clave], columna.tipo)}`,
        )
        .join(" · "),
    ),
  };
}

/** Filas que se escriben en el cuerpo del correo; las demás se cuentan. */
export const FILAS_EN_EL_CORREO = 5;

/** Separa las llaves dobles para que el correo no las tome por variables sin reemplazar. */
function sinLlavesDobles(texto: string): string {
  return texto.replace(/\{(?=\{)/g, "{ ").replace(/\}(?=\})/g, "} ");
}

/** Cuerpo en texto plano: título, sucursal y fecha, los indicadores y las primeras filas. */
export function cuerpoDeReporte(
  titulo: string,
  sucursal: string,
  hoy: FechaISO,
  contenido: ContenidoDeCorreo,
): string {
  const restantes = contenido.filas.length - FILAS_EN_EL_CORREO;
  const lineas = [
    titulo,
    `${sucursal} · ${formatFecha(hoy)}`,
    "",
    ...contenido.indicadores.map((i) => `${i.etiqueta}: ${i.texto}`),
    ...(contenido.filas.length > 0
      ? [
          "",
          "Detalle:",
          ...contenido.filas.slice(0, FILAS_EN_EL_CORREO).map((fila) => `- ${fila}`),
        ]
      : []),
    ...(restantes > 0
      ? [`… y ${formatCantidad(restantes, "fila más", "filas más")} en el ERP.`]
      : []),
  ];
  return sinLlavesDobles(lineas.join("\n"));
}

/** «Ventas por vendedor · Matriz Monterrey · 07 dic 2026». */
export function asuntoDeReporte(nombre: string, sucursal: string, hoy: FechaISO): string {
  return sinLlavesDobles(`${nombre} · ${sucursal} · ${formatFecha(hoy)}`);
}

/**
 * Periodo de un reporte que filtra por fechas (decisión 19d): la diaria, el
 * mes en curso hasta hoy; la semanal, los siete días anteriores; la mensual,
 * el mes anterior completo.
 */
export function periodoDeReporte(
  frecuencia: FrecuenciaDeReporte,
  hoy: FechaISO,
): FiltroReporte {
  switch (frecuencia) {
    case "DIARIA":
      return { desde: inicioDeMes(hoy), hasta: hoy };
    case "SEMANAL":
      return { desde: sumarDias(hoy, -7), hasta: sumarDias(hoy, -1) };
    case "MENSUAL":
      return periodoDeOpcion("anterior", hoy, { desde: hoy, hasta: hoy });
  }
}
