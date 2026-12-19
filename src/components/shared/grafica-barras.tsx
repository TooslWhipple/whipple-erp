"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/** Serie de una gráfica, en el orden de la paleta de C5: marca, verde azulado, ámbar, magenta, violeta y gris. */
export type TonoSerie = "serie1" | "serie2" | "serie3" | "serie4" | "serie5" | "serie6";

export const COLOR_SERIE: Record<TonoSerie, string> = {
  serie1: "var(--serie-1)",
  serie2: "var(--serie-2)",
  serie3: "var(--serie-3)",
  serie4: "var(--serie-4)",
  serie5: "var(--serie-5)",
  serie6: "var(--serie-6)",
};

export interface SerieGrafica {
  clave: string;
  etiqueta: string;
  tono: TonoSerie;
  /** Solo en líneas: pinta un punto en el último dato numérico de la serie. */
  marcarUltimo?: boolean;
}

export interface PropsGrafica {
  datos: readonly Record<string, string | number>[];
  claveX: string;
  series: readonly SerieGrafica[];
  formatoValor: (n: number) => string;
  /** Descripción accesible de la gráfica. */
  etiqueta: string;
  /** Alto en px. */
  alto?: number;
}

export const EJE = {
  tickLine: false,
  axisLine: false,
  tick: { fill: "var(--texto-secundario)", fontSize: 12 },
} as const;

export const CUADRICULA = { stroke: "var(--borde)", vertical: false } as const;

/** Leyenda propia: solo si hay más de una serie. */
export function LeyendaSeries({ series }: { series: readonly SerieGrafica[] }) {
  if (series.length < 2) {
    return null;
  }
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-secundario">
      {series.map((serie) => (
        <li key={serie.clave} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2 rounded-xs"
            style={{ backgroundColor: COLOR_SERIE[serie.tono] }}
          />
          {serie.etiqueta}
        </li>
      ))}
    </ul>
  );
}

/** Cuadro de datos al pasar el cursor, con cifras formateadas. */
export function CuadroDatos({
  active,
  payload,
  label,
  formatoValor,
}: {
  active?: boolean;
  payload?: readonly {
    dataKey?: unknown;
    name?: unknown;
    value?: unknown;
    color?: string;
  }[];
  label?: unknown;
  formatoValor: (n: number) => string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  return (
    <div className="min-w-40 rounded-lg border border-borde bg-superficie-elevada px-3 py-2 text-xs shadow-flotante">
      <p className="mb-1.5 font-medium text-texto">{String(label)}</p>
      <ul className="space-y-1">
        {payload.map((punto) => (
          <li key={String(punto.dataKey)} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-xs"
              style={{ backgroundColor: punto.color }}
            />
            <span className="text-texto-secundario">{String(punto.name)}</span>
            <span className="ml-auto pl-3 font-medium text-texto tabular-nums">
              {formatoValor(Number(punto.value))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Gráfica de barras: agrupadas, apiladas u horizontales, con la paleta de tokens. */
export function GraficaBarras({
  datos,
  claveX,
  series,
  formatoValor,
  etiqueta,
  alto = 280,
  apilada,
  horizontal,
}: PropsGrafica & { apilada?: boolean; horizontal?: boolean }) {
  const radio = (i: number): [number, number, number, number] => {
    const ultima = !apilada || i === series.length - 1;
    if (!ultima) return [0, 0, 0, 0];
    return horizontal ? [0, 2, 2, 0] : [2, 2, 0, 0];
  };
  return (
    <figure className="m-0">
      <LeyendaSeries series={series} />
      <div style={{ height: alto }} role="img" aria-label={etiqueta}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 600, height: alto }}
        >
          <BarChart
            data={[...datos]}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
            barCategoryGap="24%"
          >
            <CartesianGrid
              {...CUADRICULA}
              vertical={horizontal}
              horizontal={!horizontal}
            />
            {horizontal ? (
              <>
                <XAxis
                  type="number"
                  {...EJE}
                  tickFormatter={(v) => formatoValor(Number(v))}
                />
                <YAxis type="category" dataKey={claveX} {...EJE} width={120} />
              </>
            ) : (
              <>
                <XAxis dataKey={claveX} {...EJE} minTickGap={16} />
                <YAxis
                  {...EJE}
                  width={72}
                  tickFormatter={(v) => formatoValor(Number(v))}
                />
              </>
            )}
            <Tooltip
              cursor={{ fill: "var(--superficie-hundida)" }}
              content={({ active, payload, label }) => (
                <CuadroDatos
                  active={active}
                  payload={payload}
                  label={label}
                  formatoValor={formatoValor}
                />
              )}
            />
            {series.map((serie, i) => (
              <Bar
                key={serie.clave}
                dataKey={serie.clave}
                name={serie.etiqueta}
                fill={COLOR_SERIE[serie.tono]}
                stackId={apilada ? "pila" : undefined}
                radius={radio(i)}
                maxBarSize={40}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
