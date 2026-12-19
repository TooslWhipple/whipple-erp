"use client";

import { useState } from "react";
import { ChartColumn, ChartLine, PieChart } from "lucide-react";

import {
  EmptyState,
  GraficaBarras,
  GraficaDona,
  GraficaLineas,
  KpiCard,
  KpiRow,
  SectionCard,
  SegmentedControl,
} from "@/components/shared";
import { sumar } from "@/nucleo/dinero";
import { formatCantidad, formatKilos } from "@/nucleo/formato";

import {
  datosDeAcumulado,
  datosDeBarras,
  deltaDeVariacion,
  formatCo2e,
  formatToneladas,
  sectoresDeDona,
  subtextoDelRecolectado,
} from "./agregados";
import type { TableroDeRecoleccion } from "./datos/lectura";
import { CLASIFICACIONES, ETIQUETA_CLASIFICACION } from "./dominio/residuos";
import type { ClasificacionDeResiduo } from "./dominio/tipos";

const OPCIONES_CLASIFICACION = CLASIFICACIONES.map((valor) => ({
  valor,
  etiqueta: ETIQUETA_CLASIFICACION[valor],
}));

const SERIES_ACUMULADO = [
  { clave: "kg", etiqueta: "Kilos acumulados", tono: "serie1" },
] as const;

const SERIES_POR_DIA = [
  { clave: "manejoEspecial", etiqueta: "Manejo especial", tono: "serie2" },
  { clave: "peligrosos", etiqueta: "Peligrosos", tono: "serie4" },
] as const;

function SinRecolecciones({ icono }: { icono: typeof ChartLine }) {
  return (
    <EmptyState
      icono={icono}
      titulo="Sin recolecciones en el mes"
      descripcion="Elige otro mes o registra una recolección."
    />
  );
}

/**
 * Resumen del mes de un cliente generador (decisiones 8, 11 y 12): toneladas
 * y CO2e con el comparativo contra el mes anterior, el acumulado diario, las
 * barras por día y la distribución por tipo de residuo.
 */
export function ResumenDelMes({
  tablero,
  periodo,
  cliente,
  cargando,
}: {
  tablero: TableroDeRecoleccion | undefined;
  /** "dic 2026". */
  periodo: string;
  cliente: string;
  cargando: boolean;
}) {
  const [clasificacion, setClasificacion] =
    useState<ClasificacionDeResiduo>("MANEJO_ESPECIAL");
  const indicadores = tablero?.indicadores;
  const recolectados = tablero?.serviciosDelMes.filter((f) => f.kg > 0).length ?? 0;
  const distribucion = tablero?.distribucion[clasificacion] ?? [];
  const totalClasificacion = sumar(distribucion.map((d) => d.kg));
  const contexto = `${cliente}, ${periodo}`;

  return (
    <div className="flex flex-col gap-4">
      <KpiRow>
        <KpiCard
          etiqueta="Recolectado en el mes"
          valor={formatToneladas(indicadores?.toneladas ?? 0)}
          delta={deltaDeVariacion(indicadores?.variacion)}
          subtexto={subtextoDelRecolectado(indicadores?.kg ?? 0, indicadores?.variacion)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Emisiones equivalentes"
          valor={formatCo2e(indicadores?.co2eKg ?? 0)}
          subtexto="factores por tipo de residuo"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Servicios recolectados"
          valor={formatCantidad(recolectados, "servicio", "servicios")}
          subtexto={periodo}
          cargando={cargando}
        />
      </KpiRow>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard titulo="Acumulado del mes">
          {tablero && tablero.acumulado.length > 0 ? (
            <GraficaLineas
              datos={datosDeAcumulado(tablero.acumulado)}
              claveX="dia"
              series={SERIES_ACUMULADO}
              formatoValor={formatKilos}
              etiqueta={`Kilos acumulados por día de ${contexto}`}
              alto={240}
            />
          ) : (
            <SinRecolecciones icono={ChartLine} />
          )}
        </SectionCard>
        <SectionCard titulo="Recolección por día">
          {tablero && tablero.barras.length > 0 ? (
            <GraficaBarras
              datos={datosDeBarras(tablero.barras)}
              claveX="dia"
              series={SERIES_POR_DIA}
              formatoValor={formatKilos}
              etiqueta={`Kilos de manejo especial y peligrosos por día de ${contexto}`}
              alto={240}
            />
          ) : (
            <SinRecolecciones icono={ChartColumn} />
          )}
        </SectionCard>
      </div>
      <SectionCard
        titulo="Distribución por tipo de residuo"
        extra={
          <SegmentedControl
            opciones={OPCIONES_CLASIFICACION}
            valor={clasificacion}
            onChange={setClasificacion}
            etiqueta="Clasificación de residuos"
          />
        }
      >
        {distribucion.length > 0 ? (
          <GraficaDona
            datos={sectoresDeDona(distribucion)}
            formatoValor={formatKilos}
            etiqueta={`Distribución de residuos de ${ETIQUETA_CLASIFICACION[clasificacion].toLowerCase()} de ${contexto}`}
            centro={{ valor: formatKilos(totalClasificacion), texto: "en total" }}
          />
        ) : (
          <EmptyState
            icono={PieChart}
            titulo={`Sin residuos de ${ETIQUETA_CLASIFICACION[clasificacion].toLowerCase()} en el mes`}
          />
        )}
      </SectionCard>
    </div>
  );
}
