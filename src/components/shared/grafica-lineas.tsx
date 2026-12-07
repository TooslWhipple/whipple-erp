"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  COLOR_SERIE,
  CUADRICULA,
  CuadroDatos,
  EJE,
  LeyendaSeries,
  type PropsGrafica,
} from "./grafica-barras";

/** Gráfica de líneas de 2 px, sin puntos salvo al pasar el cursor. */
export function GraficaLineas({
  datos,
  claveX,
  series,
  formatoValor,
  etiqueta,
  alto = 280,
}: PropsGrafica) {
  return (
    <figure className="m-0">
      <LeyendaSeries series={series} />
      <div style={{ height: alto }} role="img" aria-label={etiqueta}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 600, height: alto }}
        >
          <LineChart data={[...datos]} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid {...CUADRICULA} />
            <XAxis dataKey={claveX} {...EJE} minTickGap={24} />
            <YAxis {...EJE} width={72} tickFormatter={(v) => formatoValor(Number(v))} />
            <Tooltip
              cursor={{ stroke: "var(--borde-fuerte)" }}
              content={({ active, payload, label }) => (
                <CuadroDatos
                  active={active}
                  payload={payload}
                  label={label}
                  formatoValor={formatoValor}
                />
              )}
            />
            {series.map((serie) => (
              <Line
                key={serie.clave}
                type="monotone"
                dataKey={serie.clave}
                name={serie.etiqueta}
                stroke={COLOR_SERIE[serie.tono]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: COLOR_SERIE[serie.tono] }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
