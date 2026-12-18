"use client";

import { useState } from "react";
import { Scale } from "lucide-react";

import {
  GraficaLineas,
  KpiCard,
  KpiRow,
  SectionCard,
  SoloConPermiso,
  type SerieGrafica,
  type TonoChip,
  type TonoKpi,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatKilos } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { CicloDeEngorda } from "../dominio/tipos";
import type { ExpedienteDelCiclo, IndicadorDelExpediente } from "./agregados";
import { DialogoPesaje } from "./dialogo-pesaje";

/**
 * La curva original va con su propio tono: `GraficaLineas` no dibuja líneas punteadas.
 * La serie real va al final para dibujarse encima y marca su último pesaje.
 */
const ORIGINAL: SerieGrafica = {
  clave: "original",
  etiqueta: "Original (v1)",
  tono: "serie6",
};
const REAL: SerieGrafica = {
  clave: "real",
  etiqueta: "Real",
  tono: "serie1",
  marcarUltimo: true,
};

const SERIES_V1: readonly SerieGrafica[] = [ORIGINAL, REAL];

const SERIES_V2: readonly SerieGrafica[] = [
  ORIGINAL,
  { clave: "recalculada", etiqueta: "Recalculada (v2)", tono: "serie2" },
  { clave: "bandaMinima", etiqueta: "Banda mínima", tono: "serie3" },
  { clave: "bandaMaxima", etiqueta: "Banda máxima", tono: "serie4" },
  REAL,
];

const TONO_KPI: Partial<Record<TonoChip, TonoKpi>> = {
  verde: "positivo",
  ambar: "alerta",
  rojo: "peligro",
};

function subtextoDe(indicador: IndicadorDelExpediente): string | undefined {
  const partes = [
    indicador.antes === undefined ? undefined : `Antes ${indicador.antes}`,
    indicador.detalle,
  ].filter((p) => p !== undefined);
  return partes.length > 0 ? partes.join(" · ") : undefined;
}

/**
 * Expediente del ciclo elegido (paso 8 del sub-plan 19): va en la página,
 * debajo de la tabla. Cinco indicadores, la curva original contra la real y
 * la recalculada con su banda, los supuestos con su fuente, la sensibilidad,
 * las acciones si cae el margen y la precisión del modelo.
 */
export function ExpedienteCiclo({
  ciclo,
  expediente,
  conReimplante,
  hoy,
}: {
  ciclo: CicloDeEngorda;
  expediente: ExpedienteDelCiclo;
  conReimplante: boolean;
  hoy: FechaISO;
}) {
  const [pesando, setPesando] = useState(false);
  const series = expediente.version === 2 ? SERIES_V2 : SERIES_V1;

  return (
    <section aria-labelledby="expediente-titulo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="expediente-titulo"
          className="min-w-0 text-base font-semibold tracking-[-0.01em] break-words text-texto"
        >
          {expediente.titulo}
        </h2>
        <SoloConPermiso permiso="ganaderia.corrales.pesar">
          <Button variant="outline" onClick={() => setPesando(true)}>
            <Scale aria-hidden />
            Registrar pesaje
          </Button>
        </SoloConPermiso>
      </div>
      <KpiRow>
        {expediente.indicadores.map((indicador) => (
          <KpiCard
            key={indicador.etiqueta}
            etiqueta={indicador.etiqueta}
            valor={indicador.valor}
            subtexto={subtextoDe(indicador)}
            tono={indicador.tono ? (TONO_KPI[indicador.tono] ?? "neutro") : "neutro"}
          />
        ))}
      </KpiRow>
      <SectionCard titulo="Curva de peso por cabeza">
        <GraficaLineas
          datos={expediente.serie}
          claveX="dia"
          series={series}
          formatoValor={formatKilos}
          etiqueta={`Peso por cabeza por día del ciclo ${ciclo.folio}: curva original, real${
            expediente.version === 2 ? ", recalculada y su banda" : ""
          }.`}
        />
        <p className="mt-2 text-xs text-texto-secundario">
          Eje horizontal: día del ciclo.
        </p>
      </SectionCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard titulo="Supuestos de la proyección" sinPadding>
          <table className="w-full table-fixed text-sm">
            <caption className="sr-only">Supuestos de la proyección y su fuente</caption>
            <thead>
              <tr className="border-b border-borde text-left text-xs text-texto-secundario">
                <th scope="col" className="px-4 py-2 font-medium">
                  Supuesto
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Valor
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Fuente
                </th>
              </tr>
            </thead>
            <tbody>
              {expediente.supuestos.map((s) => (
                <tr key={s.supuesto} className="border-b border-borde last:border-b-0">
                  <th
                    scope="row"
                    className="px-4 py-2 text-left font-normal break-words text-texto-secundario"
                  >
                    {s.supuesto}
                  </th>
                  <td className="px-4 py-2 break-words text-texto tabular-nums">
                    {s.valor}
                  </td>
                  <td className="px-4 py-2 text-xs break-words text-texto-secundario">
                    {s.fuente}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard titulo="Sensibilidad semanal">
            {expediente.sensibilidad.length > 0 ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-texto">
                {expediente.sensibilidad.map((linea) => (
                  <li key={linea}>{linea}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-texto-secundario">
                Sin precio vigente de venta o de maíz: no se puede medir.
              </p>
            )}
          </SectionCard>
          {expediente.acciones.length > 0 ? (
            <SectionCard titulo="Acciones sugeridas si cae el margen">
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-texto">
                {expediente.acciones.map((accion) => (
                  <li key={accion}>{accion}</li>
                ))}
              </ul>
            </SectionCard>
          ) : null}
          <SectionCard titulo="Precisión del modelo">
            <p className="text-sm text-texto">{expediente.precision}</p>
          </SectionCard>
        </div>
      </div>
      {pesando ? (
        <DialogoPesaje
          ciclo={ciclo}
          conReimplante={conReimplante}
          hoy={hoy}
          onCerrar={() => setPesando(false)}
        />
      ) : null}
    </section>
  );
}
