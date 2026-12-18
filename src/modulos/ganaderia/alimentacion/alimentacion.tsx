"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, ArrowRightLeft, Beef, Wheat } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  GraficaBarras,
  ListaDesplegable,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
  type SerieGrafica,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { diasEntre, hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatFecha,
  formatKilos,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import {
  repoCiclos,
  repoConsumos,
  repoCorrales,
  repoListasDePrecio,
} from "../datos/repositorios";
import { faseEsperada, sugerenciaDeMaiz } from "../dominio/alimentacion";
import { CONSUMO_NORMAL_POR_FASE } from "../dominio/parametros";
import {
  avisoDeAtipicos,
  cicloElegidoAlCargar,
  ciclosDeAlimentacion,
  filasDeCumplimiento,
  filasDeListas,
  serieDeConsumo,
  type FilaDeCumplimiento,
  type FilaDeLista,
} from "./agregados";
import { DialogoCambioDeFase } from "./dialogo-cambio-de-fase";
import { DialogoConsumo } from "./dialogo-consumo";

/** Barras agrupadas, no apiladas: apilar sumaría también lo normal. */
const SERIES_DE_CONSUMO: readonly SerieGrafica[] = [
  { clave: "normal", etiqueta: "Normal", tono: "serie6" },
  { clave: "real", etiqueta: "Real", tono: "serie1" },
  { clave: "atipico", etiqueta: "Atípico", tono: "serie3" },
];

const ID_MOTIVO_CONSUMO = "alimentacion-consumo-motivo";
const ID_MOTIVO_CAMBIO = "alimentacion-cambio-motivo";

/** Variación con signo: "+3.5%" o "-4.0%". */
function variacion(valor: number | undefined): string {
  if (valor === undefined) return "—";
  return `${valor > 0 ? "+" : ""}${formatPorcentaje(valor)}`;
}

const COLUMNAS_CUMPLIMIENTO: ColumnDef<FilaDeCumplimiento>[] = [
  {
    id: "corral",
    header: "Corral",
    accessorFn: (f) => f.corral,
    cell: ({ row }) => (
      <span className="font-medium text-texto">{row.original.corral}</span>
    ),
  },
  { id: "cambio", header: "Cambio", accessorFn: (f) => f.cambio },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => f.etiqueta,
    cell: ({ row }) => (
      <StatusChip tono={row.original.tono} etiqueta={row.original.etiqueta} />
    ),
  },
  {
    id: "plan",
    header: "Días del plan en la fase",
    accessorFn: (f) => f.diasDelPlan,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatNumero(row.original.diasDelPlan)}</span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "reales",
    header: "Días reales en la fase",
    accessorFn: (f) => f.diasReales,
    cell: ({ row }) => (
      <span className="tabular-nums">{formatNumero(row.original.diasReales)}</span>
    ),
    meta: { alinear: "derecha" },
  },
  { id: "responsable", header: "Responsable", accessorFn: (f) => f.responsable },
];

const COLUMNAS_LISTAS: ColumnDef<FilaDeLista>[] = [
  { id: "zona", header: "Zona", accessorFn: (f) => f.zona },
  { id: "clase", header: "Clase", accessorFn: (f) => f.clase },
  {
    id: "precio",
    header: "Compra de la semana",
    accessorFn: (f) => f.precio,
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatMoneda(row.original.precio)}
      </span>
    ),
    meta: { alinear: "derecha", etiquetaCsv: "Compra de la semana por kg" },
  },
  {
    id: "sugerencia",
    header: "Sugerencia",
    accessorFn: (f) => f.sugerencia,
    cell: ({ row }) => (
      <StatusChip
        tono={row.original.accion ? "ambar" : "neutro"}
        etiqueta={row.original.sugerencia}
      />
    ),
  },
  {
    id: "promedio",
    header: "Promedio de 6 semanas",
    accessorFn: (f) => f.promedio ?? 0,
    cell: ({ row }) =>
      row.original.promedio === undefined ? (
        "—"
      ) : (
        <span className="tabular-nums">{formatMoneda(row.original.promedio)}</span>
      ),
    meta: { alinear: "derecha" },
  },
  {
    id: "variacion",
    header: "Variación",
    accessorFn: (f) => f.variacion ?? 0,
    cell: ({ row }) => (
      <span className="tabular-nums">{variacion(row.original.variacion)}</span>
    ),
    meta: { alinear: "derecha" },
  },
];

/**
 * Alimentación (paso 9 del sub-plan 19): el consumo de los últimos 7 días del
 * ciclo elegido contra lo normal de su fase, el cumplimiento de los cambios
 * de fórmula y las listas de precio con su sugerencia. Al cargar se elige el
 * primer ciclo con días atípicos, o el primero.
 */
export function PantallaAlimentacion() {
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const ciclos = useLista(repoCiclos);
  const corrales = useLista(repoCorrales);
  const consumos = useLista(repoConsumos);
  const listas = useLista(repoListasDePrecio);
  const [elegidoId, setElegidoId] = useState<string>();
  const [dialogo, setDialogo] = useState<"consumo" | "cambio" | null>(null);

  const todas = [ciclos, corrales, consumos, listas];
  const cargando = todas.some((lista) => lista.cargando);
  const error = todas.find((lista) => lista.error)?.error ?? null;
  const listo = !cargando && error === null;

  const abiertos = listo
    ? ciclosDeAlimentacion(
        {
          ciclos: ciclos.datos,
          corrales: corrales.datos,
          consumos: consumos.datos,
          listas: listas.datos,
        },
        hoy,
      )
    : [];
  const seleccionId = abiertos.some((c) => c.ciclo.id === elegidoId)
    ? elegidoId
    : cicloElegidoAlCargar(abiertos);
  const elegido = abiertos.find((c) => c.ciclo.id === seleccionId);
  const aviso = elegido ? avisoDeAtipicos(elegido.dias) : undefined;
  const cumplimiento = filasDeCumplimiento(abiertos, hoy);
  const listasDeCompra = listo ? filasDeListas(listas.datos, hoy) : [];
  const maiz = listo ? sugerenciaDeMaiz(listas.datos, hoy) : undefined;

  const motivoConsumo = elegido?.consumoDeHoy
    ? `Ya se registró el consumo de hoy: ${formatKilos(elegido.consumoDeHoy.kgPorCabeza)} por cabeza.`
    : undefined;
  const motivoCambio =
    elegido && elegido.siguiente === undefined
      ? "El ciclo ya está en finalización."
      : undefined;

  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  return (
    <>
      <PageHeader
        titulo="Alimentación"
        descripcion="Consumo contra normal, cambio de fórmula y listas por zona."
      />
      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : (
        <div className="flex flex-col gap-4">
          <SectionCard titulo="Consumo contra normal · últimos 7 días">
            {!listo ? (
              <p className="text-sm text-texto-secundario">Cargando consumos…</p>
            ) : !elegido ? (
              <EmptyState
                icono={Beef}
                titulo="Sin ciclos abiertos"
                descripcion="Cuando un corral reciba ganado, aquí verás su consumo contra lo normal de su fase."
              />
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="w-full sm:w-80">
                    <ListaDesplegable
                      id="alimentacion-ciclo"
                      etiqueta="Ciclo abierto"
                      opciones={abiertos.map((c) => ({
                        valor: c.ciclo.id,
                        etiqueta: c.etiqueta,
                      }))}
                      valor={elegido.ciclo.id}
                      onChange={setElegidoId}
                    />
                  </div>
                  <SoloConPermiso permiso="ganaderia.alimentacion.registrar">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="flex flex-col items-start gap-1">
                        <Button
                          variant="outline"
                          disabled={motivoConsumo !== undefined}
                          aria-describedby={motivoConsumo ? ID_MOTIVO_CONSUMO : undefined}
                          onClick={() => setDialogo("consumo")}
                        >
                          <Wheat aria-hidden />
                          Registrar consumo de hoy
                        </Button>
                        {motivoConsumo ? (
                          <MotivoDeshabilitado
                            id={ID_MOTIVO_CONSUMO}
                            motivo={motivoConsumo}
                          />
                        ) : null}
                      </div>
                      <div className="flex flex-col items-start gap-1">
                        <Button
                          variant="outline"
                          disabled={motivoCambio !== undefined}
                          aria-describedby={motivoCambio ? ID_MOTIVO_CAMBIO : undefined}
                          onClick={() => setDialogo("cambio")}
                        >
                          <ArrowRightLeft aria-hidden />
                          Registrar cambio de fase
                        </Button>
                        {motivoCambio ? (
                          <MotivoDeshabilitado
                            id={ID_MOTIVO_CAMBIO}
                            motivo={motivoCambio}
                          />
                        ) : null}
                      </div>
                    </div>
                  </SoloConPermiso>
                </div>
                <GraficaBarras
                  datos={serieDeConsumo(elegido.dias)}
                  claveX="dia"
                  series={SERIES_DE_CONSUMO}
                  formatoValor={formatKilos}
                  etiqueta={`Consumo por cabeza contra lo normal en los últimos días del ${elegido.etiqueta}.`}
                />
                {aviso ? (
                  <p
                    className="flex items-start gap-2 text-sm font-medium text-peligro"
                    role="status"
                  >
                    <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {aviso}
                  </p>
                ) : null}
              </div>
            )}
          </SectionCard>
          <SectionCard titulo="Cumplimiento de cambio de fórmula" sinPadding>
            <DataTable
              columnas={COLUMNAS_CUMPLIMIENTO}
              datos={cumplimiento}
              cargando={!listo}
              exportar={{ nombreArchivo: "cumplimiento-de-formulas" }}
              idDeFila={(f) => f.id}
              ocultarEnMovil={["reales", "responsable"]}
              vacio={
                <EmptyState
                  icono={ArrowRightLeft}
                  titulo="Sin cambios de fórmula que revisar"
                  descripcion="Aquí aparece cada cambio ya hecho o ya vencido de los ciclos abiertos."
                />
              }
            />
            <p className="border-t border-borde px-4 py-2 text-xs text-texto-secundario">
              Plan de días por fórmula definido por nutrición; auditoría por responsable.
            </p>
          </SectionCard>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <SectionCard titulo="Listas de compra por zona y clase" sinPadding>
                <DataTable
                  columnas={COLUMNAS_LISTAS}
                  datos={listasDeCompra}
                  cargando={!listo}
                  idDeFila={(f) => f.id}
                  ocultarEnMovil={["promedio", "variacion"]}
                  vacio={
                    <EmptyState
                      icono={Wheat}
                      titulo="Sin listas de esta semana"
                      descripcion="Cuando llegue la lista semanal de compra, aquí verás su precio contra el promedio."
                    />
                  }
                />
              </SectionCard>
            </div>
            <SectionCard titulo="Maíz">
              {!listo ? (
                <p className="text-sm text-texto-secundario">Cargando listas…</p>
              ) : maiz ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-texto-secundario">Semana del</dt>
                  <dd className="tabular-nums">{formatFecha(maiz.semana)}</dd>
                  <dt className="text-texto-secundario">Precio</dt>
                  <dd className="tabular-nums">{formatMoneda(maiz.precio)} por kg</dd>
                  <dt className="text-texto-secundario">Promedio de 8 semanas</dt>
                  <dd className="tabular-nums">
                    {maiz.promedio === undefined
                      ? "—"
                      : `${formatMoneda(maiz.promedio)} por kg`}
                  </dd>
                  <dt className="text-texto-secundario">Tendencia</dt>
                  <dd className="tabular-nums">{variacion(maiz.variacion)}</dd>
                  <dt className="text-texto-secundario">Sugerencia</dt>
                  <dd>
                    <StatusChip
                      tono={maiz.accion ? "verde" : "neutro"}
                      etiqueta={maiz.sugerencia}
                    />
                  </dd>
                </dl>
              ) : (
                <p className="text-sm text-texto-secundario">
                  Sin lista del maíz de esta semana.
                </p>
              )}
            </SectionCard>
          </div>
        </div>
      )}
      {elegido && dialogo === "consumo" ? (
        <DialogoConsumo
          ciclo={elegido.ciclo}
          corral={elegido.corral}
          normal={
            CONSUMO_NORMAL_POR_FASE[faseEsperada(diasEntre(elegido.ciclo.inicio, hoy))]
          }
          onCerrar={() => setDialogo(null)}
        />
      ) : null}
      {elegido && elegido.siguiente && dialogo === "cambio" ? (
        <DialogoCambioDeFase
          ciclo={elegido.ciclo}
          corral={elegido.corral}
          actual={elegido.fase}
          siguiente={elegido.siguiente}
          responsableDeTurno={elegido.responsableDeTurno}
          onCerrar={() => setDialogo(null)}
        />
      ) : null}
    </>
  );
}
