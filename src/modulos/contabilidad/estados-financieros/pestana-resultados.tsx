"use client";

import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";

import { GraficaBarras, MoneyAmount, SectionCard } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMesAnio, formatMonedaCompacta, formatPorcentaje } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import type { ClaveRenglon, FilaResultados } from "./agregados";

/** Renglones en los que subir es malo: su variación positiva va en tono de peligro. */
const SUBIR_ES_MALO: ReadonlySet<ClaveRenglon> = new Set([
  "costos",
  "gastosDeOperacion",
  "gastosFinancieros",
]);

function Variacion({ fila }: { fila: FilaResultados }) {
  if (!fila.variacion) {
    return <span className="text-texto-terciario">Sin comparativo</span>;
  }
  const { absoluta, porcentual } = fila.variacion;
  if (absoluta === 0) {
    return <span className="text-texto-secundario">Sin cambio</span>;
  }
  const sube = absoluta > 0;
  const buena = sube !== SUBIR_ES_MALO.has(fila.clave);
  const Flecha = sube ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-end gap-1 tabular-nums",
        buena ? "text-exito" : "text-peligro",
      )}
    >
      <Flecha aria-hidden className="size-3.5" />
      <MoneyAmount valor={absoluta} conSigno className="text-inherit" />
      <span className="text-xs">({formatPorcentaje(porcentual)})</span>
    </span>
  );
}

/**
 * Estado de resultados del mes y acumulado del año, con la variación contra
 * el mismo mes del año anterior y la gráfica de los últimos 12 meses.
 */
export function PestanaResultados({
  filas,
  mes,
  mesPrevio,
  serie,
  cargando,
  onExportar,
}: {
  filas: readonly FilaResultados[];
  mes: string;
  mesPrevio: string;
  serie: readonly Record<string, string | number>[];
  cargando: boolean;
  onExportar: () => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <SectionCard
        titulo={`Estado de resultados de ${formatMesAnio(mes)}`}
        extra={
          <Button variant="outline" onClick={onExportar} disabled={cargando}>
            <Download aria-hidden />
            Exportar
          </Button>
        }
        sinPadding
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Renglón</TableHead>
              <TableHead className="text-right">Del mes</TableHead>
              <TableHead className="text-right">Acumulado del año</TableHead>
              <TableHead className="text-right">
                Contra {formatMesAnio(mesPrevio)}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cargando
              ? Array.from({ length: 8 }, (_, indice) => (
                  <TableRow key={indice}>
                    <TableCell colSpan={4}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              : filas.map((fila) => (
                  <TableRow
                    key={fila.clave}
                    className={
                      fila.subtotal ? "bg-superficie-hundida font-medium" : undefined
                    }
                  >
                    <TableCell>{fila.etiqueta}</TableCell>
                    <TableCell className="text-right">
                      <MoneyAmount valor={fila.delMes} />
                    </TableCell>
                    <TableCell className="text-right">
                      <MoneyAmount valor={fila.acumulado} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Variacion fila={fila} />
                    </TableCell>
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </SectionCard>

      <SectionCard titulo="Últimos 12 meses">
        {cargando ? (
          <Skeleton className="h-[280px] w-full" />
        ) : (
          <GraficaBarras
            datos={serie}
            claveX="mes"
            series={[
              { clave: "ingresos", etiqueta: "Ingresos", tono: "serie1" },
              { clave: "egresos", etiqueta: "Costos y gastos", tono: "serie3" },
              { clave: "utilidad", etiqueta: "Utilidad", tono: "serie2" },
            ]}
            formatoValor={formatMonedaCompacta}
            etiqueta="Ingresos, costos y gastos, y utilidad de los últimos 12 meses"
          />
        )}
      </SectionCard>
    </div>
  );
}
