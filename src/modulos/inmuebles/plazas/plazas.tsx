"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2 } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { repoContratos, repoLocales, repoPlazas } from "../datos/repositorios";
import {
  ETIQUETA_ESTATUS_PLAZA,
  ETIQUETA_RANGO_OCUPACION,
  TODAS,
  TONO_ESTATUS_PLAZA,
  TONO_RANGO_OCUPACION,
  ciudadesDe,
} from "../dominio/ocupacion";
import {
  FILTRO_INICIAL,
  filasPlazas,
  filtrarPlazas,
  indicadoresPlazas,
  type FilaPlaza,
  type FiltroPlazas,
} from "./agregados";

const OPCIONES_ESTATUS: readonly { valor: FiltroPlazas["estatus"]; etiqueta: string }[] =
  [
    { valor: TODAS, etiqueta: "Todas" },
    { valor: "EN_OPERACION", etiqueta: ETIQUETA_ESTATUS_PLAZA.EN_OPERACION },
    { valor: "PREVENTA", etiqueta: ETIQUETA_ESTATUS_PLAZA.PREVENTA },
  ];

/** Plazas y locales: la lista de plazas con su ocupación, filtrable por ciudad y estatus. */
export function PantallaPlazas() {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const contratos = useLista(repoContratos);
  const [filtro, setFiltro] = useState<FiltroPlazas>(FILTRO_INICIAL);

  const listas = [plazas, locales, contratos];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);

  const fechaHoy = hoy();
  const filas = useMemo(
    () => filasPlazas(plazas.datos, locales.datos, contratos.datos, fechaHoy),
    [plazas.datos, locales.datos, contratos.datos, fechaHoy],
  );
  const ciudades = ciudadesDe(plazas.datos);
  // Una ciudad que ya no tiene plazas (p. ej. al cambiar de sucursal) deja de filtrar.
  const filtroVigente: FiltroPlazas = {
    ...filtro,
    ciudad: ciudades.includes(filtro.ciudad) ? filtro.ciudad : TODAS,
  };
  const visibles = filtrarPlazas(filas, filtroVigente);
  const indicadores = indicadoresPlazas(visibles);
  const hayFiltros = filtroVigente.ciudad !== TODAS || filtroVigente.estatus !== TODAS;
  const limpiar = () => setFiltro(FILTRO_INICIAL);

  const columnas: ColumnDef<FilaPlaza>[] = [
    {
      id: "plaza",
      header: "Plaza",
      accessorFn: (f) => `${f.plaza.nombre} ${f.plaza.ciudad}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">
            {row.original.plaza.nombre}
          </span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.plaza.ciudad}, {row.original.plaza.estado}
          </span>
        </span>
      ),
      meta: { etiquetaCsv: "Plaza", valorCsv: (f) => f.plaza.nombre },
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (f) => ETIQUETA_ESTATUS_PLAZA[f.plaza.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS_PLAZA[row.original.plaza.estatus]}
          etiqueta={ETIQUETA_ESTATUS_PLAZA[row.original.plaza.estatus]}
        />
      ),
    },
    {
      id: "locales",
      header: "Locales",
      accessorFn: (f) => f.resumen.total,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "ocupacion",
      header: "Ocupación",
      accessorFn: (f) => f.resumen.ocupacion,
      cell: ({ row }) => {
        const { rango, ocupacion } = row.original.resumen;
        return rango ? (
          <BarraProgreso
            valor={ocupacion}
            tono={TONO_RANGO_OCUPACION[rango]}
            etiqueta={`Ocupación de ${row.original.plaza.nombre}: ${ETIQUETA_RANGO_OCUPACION[rango]}`}
          />
        ) : (
          <span className="text-xs text-texto-terciario">Sin ocupación (preventa)</span>
        );
      },
      meta: {
        etiquetaCsv: "Ocupación",
        valorCsv: (f) => formatPorcentaje(f.resumen.ocupacion, 0),
      },
    },
    {
      id: "disponibles",
      header: "Disponibles",
      accessorFn: (f) => f.resumen.disponibles,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "porVencer",
      header: "Por vencer",
      accessorFn: (f) => f.resumen.porVencer,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Plazas y locales"
        conteo={indicadores.plazas}
        descripcion="Ocupación de cada plaza; entra a una para ver el plano de sus locales."
      />

      <KpiRow>
        <KpiCard
          etiqueta="Plazas"
          valor={formatNumero(indicadores.plazas)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Locales"
          valor={formatNumero(indicadores.locales)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ocupación"
          valor={formatPorcentaje(indicadores.ocupacion, 0)}
          subtexto="de las plazas en operación"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Disponibles"
          valor={formatNumero(indicadores.disponibles)}
          subtexto="locales listos para rentar"
          cargando={cargando}
        />
      </KpiRow>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros onLimpiar={hayFiltros ? limpiar : undefined}>
            <PillsFiltro<FiltroPlazas["estatus"]>
              etiqueta="Estatus de la plaza"
              valor={filtroVigente.estatus}
              onChange={(estatus) => setFiltro((f) => ({ ...f, estatus }))}
              opciones={OPCIONES_ESTATUS}
            />
          </BarraFiltros>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              items={Object.fromEntries([
                [TODAS, "Todas las ciudades"],
                ...ciudades.map((c) => [c, c]),
              ])}
              value={filtroVigente.ciudad}
              onValueChange={(ciudad) =>
                setFiltro((f) => ({
                  ...f,
                  ciudad: typeof ciudad === "string" ? ciudad : TODAS,
                }))
              }
            >
              <SelectTrigger size="sm" aria-label="Filtrar por ciudad" className="w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas las ciudades</SelectItem>
                {ciudades.map((ciudad) => (
                  <SelectItem key={ciudad} value={ciudad}>
                    {ciudad}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            idDeFila={(f) => f.plaza.id}
            busqueda={{ marcador: "Buscar plaza o ciudad" }}
            exportar={{ nombreArchivo: "plazas" }}
            onFilaClick={(f) => router.push(`/inmuebles/plazas/${f.plaza.id}`)}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiar}
            ocultarEnMovil={["disponibles", "porVencer"]}
            vacio={
              <EmptyState
                icono={Building2}
                titulo="Todavía no hay plazas"
                descripcion="Las plazas de la sucursal aparecen aquí con la ocupación de sus locales."
              />
            }
          />
        </div>
      )}
    </>
  );
}
