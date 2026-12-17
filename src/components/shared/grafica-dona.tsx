"use client";

import { PieChart as IconoDona } from "lucide-react";
import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { EmptyState } from "./empty-state";
import { COLOR_SERIE, CuadroDatos, type TonoSerie } from "./grafica-barras";

/** Un sector de la dona. */
export interface SectorDona {
  id: string;
  etiqueta: string;
  valor: number;
  tono: TonoSerie;
}

/** Más sectores no se leen: quien llama agrupa en «Otros». */
const MAXIMO_SECTORES = 6;

/**
 * Dona del reparto de un total entre pocas partes, con el total al centro y,
 * al lado, la lista de cada sector con su valor (la dona sola no se lee). Con
 * más de seis sectores o ninguno con valor, muestra un estado vacío.
 */
export function GraficaDona({
  datos,
  formatoValor,
  etiqueta,
  centro,
  alto = 220,
}: {
  datos: readonly SectorDona[];
  formatoValor: (n: number) => string;
  /** Descripción accesible de la gráfica. */
  etiqueta: string;
  centro?: { valor: string; texto: string };
  /** Alto en px de la dona. */
  alto?: number;
}) {
  const conValor = datos.filter((d) => d.valor > 0);
  if (conValor.length === 0 || datos.length > MAXIMO_SECTORES) {
    return (
      <EmptyState
        icono={IconoDona}
        titulo={
          conValor.length === 0
            ? "Sin datos para repartir"
            : "Demasiadas partes para una dona"
        }
      />
    );
  }
  const sectores = conValor.map((d) => ({
    id: d.id,
    name: d.etiqueta,
    value: d.valor,
    fill: COLOR_SERIE[d.tono],
  }));
  return (
    <figure className="m-0 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div
        className="relative w-full max-w-[240px] shrink-0"
        style={{ height: alto }}
        role="img"
        aria-label={etiqueta}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: alto, height: alto }}
        >
          <PieChart>
            <Tooltip
              content={({ active, payload }) => (
                <CuadroDatos
                  active={active}
                  payload={payload}
                  label={payload?.[0]?.name}
                  formatoValor={formatoValor}
                />
              )}
            />
            <Pie
              data={sectores}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={1}
              stroke="var(--superficie)"
              isAnimationActive={false}
            />
          </PieChart>
        </ResponsiveContainer>
        {centro ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
          >
            <span className="text-xl leading-7 font-semibold text-texto tabular-nums">
              {centro.valor}
            </span>
            <span className="text-xs text-texto-secundario">{centro.texto}</span>
          </div>
        ) : null}
      </div>
      <figcaption className="w-full min-w-0 flex-1">
        <ul className="space-y-2 text-sm">
          {conValor.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: COLOR_SERIE[d.tono] }}
              />
              <span className="min-w-0 truncate text-texto-secundario">{d.etiqueta}</span>
              <span className="ml-auto pl-3 font-medium text-texto tabular-nums">
                {formatoValor(d.valor)}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
