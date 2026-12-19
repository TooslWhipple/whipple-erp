"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { LandPlot, Plus } from "lucide-react";

import {
  BarraProgreso,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
  TableroKanban,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoProyectos } from "@/modulos/proyectos";
import { useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import { ErrorDeDatos } from "../comercializacion/piezas";
import { ChipDeTerreno, RazonesDeTerreno } from "./analisis-de-terrenos";
import {
  columnasPorEtapa,
  filasDesarrollos,
  indicadoresTerrenos,
  type FilaDesarrollo,
} from "./agregados";
import { repoDesarrollos, repoGeocercas, repoLotes } from "./datos/repositorios";
import { DialogoDesarrollo } from "./dialogo-desarrollo";
import {
  ETIQUETA_ANALISIS,
  evaluarTerreno,
  type AnalisisDeTerreno,
} from "./dominio/criterios";
import { ETIQUETA_ETAPA, ETIQUETA_SEMAFORO, TONO_SEMAFORO } from "./dominio/desarrollos";

type Vista = "TABLERO" | "TABLA";

/** Un desarrollo de la lista con su análisis de terreno contra las geocercas. */
type FilaConTerreno = FilaDesarrollo & { terreno: AnalisisDeTerreno };

const VISTAS: readonly { valor: Vista; etiqueta: string }[] = [
  { valor: "TABLERO", etiqueta: "Tablero" },
  { valor: "TABLA", etiqueta: "Tabla" },
];

const columnas: ColumnDef<FilaConTerreno>[] = [
  {
    id: "nombre",
    header: "Desarrollo",
    // Con la ciudad, para que el buscador la encuentre; el CSV lleva solo el nombre.
    accessorFn: (f) => `${f.desarrollo.nombre} ${f.desarrollo.ciudad}`,
    meta: { valorCsv: (f) => f.desarrollo.nombre },
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-texto">
          {row.original.desarrollo.nombre}
        </span>
        <span className="text-xs text-texto-secundario">
          {row.original.desarrollo.ciudad}
        </span>
      </span>
    ),
  },
  { id: "etapa", header: "Etapa", accessorFn: (f) => ETIQUETA_ETAPA[f.desarrollo.etapa] },
  {
    id: "avance",
    header: "Avance",
    accessorFn: (f) => f.desarrollo.avancePct,
    cell: ({ row }) => (
      <BarraProgreso
        valor={row.original.desarrollo.avancePct / 100}
        tono={TONO_SEMAFORO[row.original.semaforo]}
        etiqueta={`Avance de ${row.original.desarrollo.nombre}`}
      />
    ),
  },
  {
    id: "semaforo",
    header: "Semáforo",
    accessorFn: (f) => ETIQUETA_SEMAFORO[f.semaforo],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_SEMAFORO[row.original.semaforo]}
        etiqueta={ETIQUETA_SEMAFORO[row.original.semaforo]}
      />
    ),
  },
  {
    id: "terreno",
    header: "Análisis de terreno",
    accessorFn: (f) => ETIQUETA_ANALISIS[f.terreno.semaforo],
    cell: ({ row }) => (
      <span className="flex min-w-0 flex-col items-start gap-1">
        <ChipDeTerreno analisis={row.original.terreno} />
        <RazonesDeTerreno analisis={row.original.terreno} />
      </span>
    ),
  },
  {
    id: "objetivo",
    header: "Fecha objetivo",
    accessorFn: (f) => f.desarrollo.fechaObjetivo,
    cell: ({ row }) => formatFecha(row.original.desarrollo.fechaObjetivo),
  },
  {
    id: "lotes",
    header: "Lotes",
    accessorFn: (f) => f.lotes,
    cell: ({ getValue }) => (
      <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "vendido",
    header: "Vendido",
    accessorFn: (f) => f.valor.vendido,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha", etiquetaCsv: "Vendido (MXN)" },
  },
];

function TarjetaDesarrollo({
  fila,
  onAbrir,
}: {
  fila: FilaConTerreno;
  onAbrir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="flex w-full flex-col gap-2 text-left"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="font-medium text-texto">{fila.desarrollo.nombre}</span>
        <StatusChip
          tono={TONO_SEMAFORO[fila.semaforo]}
          etiqueta={ETIQUETA_SEMAFORO[fila.semaforo]}
        />
      </span>
      <span className="text-xs text-texto-secundario">{fila.desarrollo.ciudad}</span>
      <span className="flex flex-col items-start gap-1">
        <ChipDeTerreno analisis={fila.terreno} />
        <RazonesDeTerreno analisis={fila.terreno} />
      </span>
      <BarraProgreso
        valor={fila.desarrollo.avancePct / 100}
        tono={TONO_SEMAFORO[fila.semaforo]}
        etiqueta={`Avance de ${fila.desarrollo.nombre}`}
      />
      {fila.lotes > 0 ? (
        <span className="text-xs text-texto-secundario">
          {formatNumero(fila.lotes)} lotes · {formatNumero(fila.conteo.DISPONIBLE)}{" "}
          disponibles
        </span>
      ) : null}
    </button>
  );
}

/**
 * Terrenos y lotes: los desarrollos como tablero por etapa o como tabla, con
 * su avance y su semáforo (decisión 14).
 */
export function PantallaTerrenos() {
  const router = useRouter();
  const desarrollos = useLista(repoDesarrollos);
  const lotes = useLista(repoLotes);
  const usuarios = useLista(repoUsuarios);
  const proyectos = useLista(repoProyectos);
  const geocercas = useLista(repoGeocercas);
  const conProyectos = useSolucionActiva("proyectos-y-presupuesto");
  const hoy = hoyReal();
  const [vista, setVista] = useState<Vista>("TABLERO");
  const [creando, setCreando] = useState(false);

  const listas = [desarrollos, lotes, usuarios, proyectos, geocercas];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const filas = useMemo<FilaConTerreno[]>(
    () =>
      filasDesarrollos(desarrollos.datos, lotes.datos, usuarios.datos, hoy).map(
        (fila) => ({
          ...fila,
          terreno: evaluarTerreno(fila.desarrollo, geocercas.datos),
        }),
      ),
    [desarrollos.datos, lotes.datos, usuarios.datos, geocercas.datos, hoy],
  );
  const indicadores = indicadoresTerrenos(filas);
  const abrir = (fila: FilaConTerreno) =>
    router.push(`/inmuebles/terrenos/${fila.desarrollo.id}`);

  return (
    <>
      <PageHeader
        titulo="Terrenos y lotes"
        conteo={filas.length}
        descripcion="Desarrollos por etapa con su avance contra lo esperado y la lotificación por manzana."
        acciones={
          <SoloConPermiso permiso="inmuebles.terrenos.crear">
            <Button onClick={() => setCreando(true)}>
              <Plus aria-hidden />
              Nuevo desarrollo
            </Button>
          </SoloConPermiso>
        }
      />
      {error ? (
        <ErrorDeDatos error={error} />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Desarrollos"
              valor={formatNumero(indicadores.desarrollos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Atrasados"
              valor={formatNumero(indicadores.atrasados)}
              tono={indicadores.atrasados > 0 ? "peligro" : "neutro"}
              subtexto="con el semáforo en rojo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Lotes disponibles"
              valor={formatNumero(indicadores.lotesDisponibles)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Valor vendido"
              valor={<MoneyAmount valor={indicadores.valorVendido} />}
              subtexto="lotes vendidos y escriturados"
              cargando={cargando}
            />
          </KpiRow>
          <div className="flex justify-end">
            <SegmentedControl
              etiqueta="Vista de los desarrollos"
              opciones={VISTAS}
              valor={vista}
              onChange={setVista}
            />
          </div>
          {vista === "TABLERO" ? (
            <TableroKanban
              etiqueta="Desarrollos por etapa"
              columnas={columnasPorEtapa(filas)}
              clave={(f) => f.desarrollo.id}
              renderTarjeta={(f) => (
                <TarjetaDesarrollo fila={f} onAbrir={() => abrir(f)} />
              )}
              vacio="Sin desarrollos"
            />
          ) : (
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(f) => f.desarrollo.id}
              busqueda={{ marcador: "Buscar desarrollo o ciudad" }}
              exportar={{ nombreArchivo: "desarrollos" }}
              onFilaClick={abrir}
              ocultarEnMovil={["terreno", "objetivo", "vendido"]}
              vacio={
                <EmptyState
                  icono={LandPlot}
                  titulo="Todavía no hay desarrollos"
                  descripcion="Da de alta un terreno para seguir su avance y lotificarlo."
                />
              }
            />
          )}
        </div>
      )}
      <DialogoDesarrollo
        responsables={usuarios.datos.filter((u) => u.activo)}
        proyectos={conProyectos ? proyectos.datos : []}
        abierto={creando}
        onAbiertoChange={setCreando}
        onGuardado={(d) => router.push(`/inmuebles/terrenos/${d.id}`)}
      />
    </>
  );
}
