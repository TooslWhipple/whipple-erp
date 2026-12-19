"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import Link from "next/link";

import {
  BotonImprimir,
  EmptyState,
  EstadoError,
  HojaDocumento,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  StatusChip,
  type TonoChip,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { kpisCartera, repoCuentasPorCobrar } from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy, mesDe } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMesAnio,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoCuentasContables, repoPolizas } from "../datos/repositorios";
import {
  ETIQUETA_NIVEL_RECOMENDACION,
  type NivelRecomendacion,
} from "../dominio/indicadores";
import { mesesHasta } from "../estados-financieros/agregados";
import { renglonCarteraVencida, reporteEjecutivo } from "./agregados";

const TONO_NIVEL: Record<NivelRecomendacion, TonoChip> = {
  CRITICO: "rojo",
  ALERTA: "ambar",
  SUGERENCIA: "azul",
  POSITIVO: "verde",
};

const MESES_ELEGIBLES = 24;

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex break-inside-avoid flex-col gap-3">
      <h2 className="text-base font-semibold tracking-[-0.01em]">{titulo}</h2>
      {children}
    </section>
  );
}

/**
 * Indicadores: el reporte ejecutivo mensual dentro de una hoja imprimible
 * (decisión 8). Si el mes elegido no tiene pólizas aplicadas, usa el último
 * mes que sí y la hoja lo dice.
 */
export function PantallaIndicadores() {
  const polizas = useLista(repoPolizas);
  const cuentas = useLista(repoCuentasContables);
  const empresas = useLista(repoEmpresas);
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const puedeCapturar = usePermiso("contabilidad.polizas.crear");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const mesActual = mesDe(fechaHoy);
  const [mes, setMes] = useState(mesActual);

  const consultas = [polizas, cuentas, empresas, cuentasPorCobrar];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const reporte = useMemo(
    () => reporteEjecutivo(polizas.datos, cuentas.datos, mes),
    [polizas.datos, cuentas.datos, mes],
  );
  const carteraVencida = useMemo(
    () => renglonCarteraVencida(kpisCartera(cuentasPorCobrar.datos, fechaHoy)),
    [cuentasPorCobrar.datos, fechaHoy],
  );
  const meses = mesesHasta(mesActual, MESES_ELEGIBLES).reverse();
  const itemsMes = Object.fromEntries(
    meses.map((opcion) => [opcion, formatMesAnio(opcion)]),
  );
  const empresa = empresas.datos[0];
  const { resultados, indicadores } = reporte;

  return (
    <>
      <div data-no-imprimir>
        <PageHeader
          titulo="Indicadores"
          descripcion="El reporte ejecutivo del mes: resultados, liquidez, rentabilidad y recomendaciones."
          acciones={
            <>
              <Select
                items={itemsMes}
                value={mes}
                onValueChange={(valor) => {
                  if (valor) setMes(String(valor));
                }}
              >
                <SelectTrigger aria-label="Mes del reporte" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {meses.map((opcion) => (
                    <SelectItem key={opcion} value={opcion}>
                      {formatMesAnio(opcion)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <BotonImprimir />
            </>
          }
        />
      </div>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : cargando ? (
        <Skeleton className="mx-auto h-[720px] w-full max-w-[816px]" />
      ) : reporte.sinDatos ? (
        <EmptyState
          icono={Activity}
          titulo="Todavía no hay pólizas aplicadas"
          descripcion="El reporte ejecutivo se arma con las pólizas aplicadas. Captura la primera o genera las del mes."
          accion={
            puedeCapturar ? (
              <Link href="/contabilidad/polizas" className={buttonVariants()}>
                Ir a pólizas
              </Link>
            ) : undefined
          }
        />
      ) : (
        <HojaDocumento
          titulo="Reporte ejecutivo mensual"
          subtitulo={
            reporte.usaOtroMes
              ? `Cifras de ${formatMesAnio(reporte.mes)}: ${formatMesAnio(reporte.mesSolicitado)} todavía no tiene pólizas aplicadas.`
              : formatMesAnio(reporte.mes)
          }
          meta={[
            ...(empresa ? [{ etiqueta: "Empresa", valor: empresa.razonSocial }] : []),
            { etiqueta: "Periodo", valor: formatMesAnio(reporte.mes) },
            { etiqueta: "Emitido", valor: formatFecha(fechaHoy) },
          ]}
          pie="Cifras de las pólizas aplicadas. Los márgenes son del mes; rotaciones, cobertura, ROE y ROA, de los últimos 12 meses; los saldos, a fin de mes; la cartera vencida, al día de hoy."
        >
          <div className="flex flex-col gap-8">
            <Seccion titulo="Resultados">
              <KpiRow>
                <KpiCard
                  etiqueta="Utilidad del periodo"
                  valor={formatMonedaCompacta(resultados.utilidadDelMes)}
                  tono={resultados.utilidadDelMes < 0 ? "peligro" : "neutro"}
                />
                <KpiCard
                  etiqueta="Utilidad acumulada"
                  valor={formatMonedaCompacta(resultados.utilidadAcumulada)}
                  subtexto={`En ${reporte.mes.slice(0, 4)}`}
                  tono={resultados.utilidadAcumulada < 0 ? "peligro" : "neutro"}
                />
                <KpiCard
                  etiqueta="Ingresos acumulados"
                  valor={formatMonedaCompacta(resultados.ingresosAcumulados)}
                  subtexto={`En ${reporte.mes.slice(0, 4)}`}
                />
              </KpiRow>
            </Seccion>

            <Seccion titulo="Liquidez">
              <KpiRow>
                <KpiCard
                  etiqueta="Razón circulante"
                  valor={formatNumero(indicadores.razonCirculante)}
                  subtexto="Activo circulante entre pasivo de corto plazo"
                />
                <KpiCard
                  etiqueta="Margen operativo"
                  valor={formatPorcentaje(indicadores.margenOperativo)}
                  subtexto="Del mes, sin financieros"
                />
                <KpiCard
                  etiqueta="Capital de trabajo"
                  valor={formatMonedaCompacta(indicadores.capitalDeTrabajo)}
                  tono={indicadores.capitalDeTrabajo < 0 ? "peligro" : "neutro"}
                />
              </KpiRow>
            </Seccion>

            <Seccion titulo="Resumen ejecutivo">
              <ul className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
                {[...reporte.resumen, carteraVencida].map((renglon) => (
                  <li
                    key={renglon.clave}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[12rem_6rem_7rem_1fr]"
                  >
                    <span className="font-medium">{renglon.etiqueta}</span>
                    <span className="text-right tabular-nums">{renglon.valor}</span>
                    <span>
                      <StatusChip tono={renglon.tono} etiqueta={renglon.estado} />
                    </span>
                    <span className="text-texto-secundario max-sm:col-span-2">
                      {renglon.texto}
                    </span>
                  </li>
                ))}
              </ul>
            </Seccion>

            <Seccion titulo="Liquidez de los últimos 6 meses">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mes</TableHead>
                    <TableHead className="text-right">Activo circulante</TableHead>
                    <TableHead className="text-right">Pasivo de corto plazo</TableHead>
                    <TableHead className="text-right">Razón circulante</TableHead>
                    <TableHead className="text-right">Prueba ácida</TableHead>
                    <TableHead className="text-right">Capital de trabajo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reporte.liquidez.map((fila) => (
                    <TableRow key={fila.mes}>
                      <TableCell>{formatMesAnio(fila.mes)}</TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.activoCirculante} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.pasivoCortoPlazo} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumero(fila.razonCirculante)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumero(fila.pruebaAcida)}
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.capitalDeTrabajo} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Seccion>

            <Seccion titulo="Estado de resultados de los últimos 6 meses">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mes</TableHead>
                    <TableHead className="text-right">Ingresos</TableHead>
                    <TableHead className="text-right">Costos</TableHead>
                    <TableHead className="text-right">Gastos</TableHead>
                    <TableHead className="text-right">Utilidad</TableHead>
                    <TableHead className="text-right">Margen neto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reporte.historial.map((fila) => (
                    <TableRow key={fila.mes}>
                      <TableCell>{formatMesAnio(fila.mes)}</TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.ingresos} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.costos} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.gastos} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyAmount valor={fila.utilidad} conSigno />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPorcentaje(fila.margenNeto)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Seccion>

            <Seccion titulo="Recomendaciones">
              <ul className="flex flex-col gap-2">
                {reporte.recomendaciones.map((recomendacion) => (
                  <li key={recomendacion.texto} className="flex items-start gap-3">
                    <span className="w-24 shrink-0">
                      <StatusChip
                        tono={TONO_NIVEL[recomendacion.nivel]}
                        etiqueta={ETIQUETA_NIVEL_RECOMENDACION[recomendacion.nivel]}
                      />
                    </span>
                    <span>{recomendacion.texto}</span>
                  </li>
                ))}
              </ul>
            </Seccion>
          </div>
        </HojaDocumento>
      )}
    </>
  );
}
