import { z } from "zod";

import {
  FRECUENCIAS_DE_REPORTE,
  TIPO_DIARIO_DE_DIRECCION,
  erroresDeReporte,
  esTipoProgramable,
  type EntradaDeReporte,
  type ReporteProgramado,
  type TipoDeReporteProgramado,
} from "./dominio";

/*
 * Diálogo de un reporte programado (paso 12 del sub-plan 17 del catálogo
 * 88). La regla es la de `erroresDeReporte`, sin repetirla: el esquema solo
 * da la forma y pone cada error en su campo. Un día vacío se captura como `""`.
 */

const diaCapturado = z.union([z.literal(""), z.number()], {
  error: "Escribe un número.",
});

export const esquemaReporte = z
  .object({
    nombre: z.string(),
    tipo: z.custom<TipoDeReporteProgramado>(
      (valor) => typeof valor === "string" && esTipoProgramable(valor),
      { error: "Elige el reporte que se envía." },
    ),
    frecuencia: z.enum(FRECUENCIAS_DE_REPORTE, { error: "Elige la frecuencia." }),
    diaDeSemana: diaCapturado,
    diaDelMes: diaCapturado,
    hora: z.string(),
    destinatarioIds: z.array(z.string()),
  })
  .transform(entradaDeFormulario)
  .superRefine((entrada, contexto) => {
    for (const error of erroresDeReporte(entrada)) {
      contexto.addIssue({ code: "custom", path: [error.campo], message: error.motivo });
    }
  });

export type ReporteFormulario = z.input<typeof esquemaReporte>;

/** Del formulario a la entrada de los servicios: un día vacío es «sin día». */
export function entradaDeFormulario(valores: {
  nombre: string;
  tipo: TipoDeReporteProgramado;
  frecuencia: EntradaDeReporte["frecuencia"];
  diaDeSemana: number | "";
  diaDelMes: number | "";
  hora: string;
  destinatarioIds: string[];
}): EntradaDeReporte {
  return {
    nombre: valores.nombre,
    tipo: valores.tipo,
    frecuencia: valores.frecuencia,
    diaDeSemana: valores.diaDeSemana === "" ? undefined : valores.diaDeSemana,
    diaDelMes: valores.diaDelMes === "" ? undefined : valores.diaDelMes,
    hora: valores.hora,
    destinatarioIds: valores.destinatarioIds,
  };
}

/** Los valores del formulario: los del reporte o, en el alta, el diario a las 8:00 de los lunes. */
export function formularioDeReporte(
  reporte: ReporteProgramado | undefined,
): ReporteFormulario {
  return {
    nombre: reporte?.nombre ?? "",
    tipo: reporte?.tipo ?? TIPO_DIARIO_DE_DIRECCION,
    frecuencia: reporte?.frecuencia ?? "DIARIA",
    diaDeSemana: reporte?.diaDeSemana ?? 1,
    diaDelMes: reporte?.diaDelMes ?? 1,
    hora: reporte?.hora ?? "08:00",
    destinatarioIds: reporte?.destinatarioIds ?? [],
  };
}
