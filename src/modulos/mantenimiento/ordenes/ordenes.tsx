"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ClipboardList, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SegmentedControl,
  SoloConPermiso,
  StatusChip,
  TableroKanban,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal, mesDe } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoCentros, repoOrdenes } from "../datos/repositorios";
import {
  CATEGORIAS,
  ESTADOS_VISIBLES,
  ETIQUETA_CATEGORIA,
  ETIQUETA_ESTADO_ORDEN,
  ETIQUETA_TIPO_ORDEN,
  TIPOS_ORDEN,
  TONO_ESTADO_ORDEN,
} from "../dominio/ordenes";
import { TODOS, type EstadoVisibleOrden, type Todos } from "../dominio/tipos";
import {
  FILTRO_INICIAL,
  columnasPorEstado,
  filasDeOrdenes,
  filtrarOrdenes,
  hayFiltros,
  indicadoresOrdenes,
  type FilaOrden,
  type FiltroOrdenes,
} from "./agregados";
import { CalendarioOrdenes } from "./calendario-ordenes";
import { DetalleOrden } from "./detalle-orden";
import { DialogoOrden } from "./dialogo-orden";
import { ProgramaPreventivo } from "./programa-preventivo";
import { SelectorFiltro } from "./selector-filtro";

type Vista = "TABLERO" | "TABLA" | "CALENDARIO";

const VISTAS: readonly { valor: Vista; etiqueta: string }[] = [
  { valor: "TABLERO", etiqueta: "Tablero" },
  { valor: "TABLA", etiqueta: "Tabla" },
  { valor: "CALENDARIO", etiqueta: "Calendario" },
];

const PESTANAS = ["ordenes", "programa"] as const;

const OPCIONES_ESTADO: readonly {
  valor: EstadoVisibleOrden | Todos;
  etiqueta: string;
}[] = [
  { valor: TODOS, etiqueta: "Todas" },
  ...ESTADOS_VISIBLES.map((e) => ({ valor: e, etiqueta: ETIQUETA_ESTADO_ORDEN[e] })),
];

/** Tarjeta de una orden en el tablero. */
function TarjetaOrden({ fila, onAbrir }: { fila: FilaOrden; onAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="flex w-full flex-col gap-1 text-left"
    >
      <span className="flex items-center justify-between gap-2 text-xs text-texto-secundario">
        <span className="tabular-nums">{fila.orden.folio}</span>
        <span>{formatFecha(fila.orden.fechaProgramada)}</span>
      </span>
      <span className="font-medium text-texto">{fila.orden.titulo}</span>
      <span className="truncate text-xs text-texto-secundario">{fila.orden.equipo}</span>
      <span className="truncate text-xs text-texto-terciario">{fila.centro.nombre}</span>
    </button>
  );
}

/**
 * Órdenes de mantenimiento (captura `p28-2`): indicadores de equipos en taller,
 * preventivos de la semana y vencidos; filtros; tablero por estado, tabla y
 * calendario; y la pestaña del programa preventivo. `idInicial` abre el
 * detalle de `/mantenimiento/ordenes?id=<ordenId>`.
 */
export function PantallaOrdenes({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const ordenes = useLista(repoOrdenes);
  const centros = useLista(repoCentros);
  const hoy = hoyReal();

  const [pestana, setPestana] = useState<(typeof PESTANAS)[number]>("ordenes");
  const [vista, setVista] = useState<Vista>("TABLERO");
  const [mes, setMes] = useState(mesDe(hoy));
  const [filtroGuardado, setFiltroGuardado] = useState<{
    sucursalId: string | null;
    filtro: FiltroOrdenes;
  }>({ sucursalId: sucursalActivaId, filtro: FILTRO_INICIAL });
  const [seleccionId, setSeleccionId] = useState<string | undefined>(idInicial);
  const [creando, setCreando] = useState(false);

  // El filtro se guarda con la sucursal en que se eligió: al cambiar de sucursal vuelve a empezar.
  const filtro =
    filtroGuardado.sucursalId === sucursalActivaId
      ? filtroGuardado.filtro
      : FILTRO_INICIAL;
  const cambiarFiltro = (cambio: Partial<FiltroOrdenes>) =>
    setFiltroGuardado({ sucursalId: sucursalActivaId, filtro: { ...filtro, ...cambio } });
  const limpiar = () =>
    setFiltroGuardado({ sucursalId: sucursalActivaId, filtro: FILTRO_INICIAL });

  const error = ordenes.error ?? centros.error;
  const cargando = ordenes.cargando || centros.cargando;
  const filas = useMemo(
    () => (cargando ? [] : filasDeOrdenes(ordenes.datos, centros.datos, hoy)),
    [cargando, ordenes.datos, centros.datos, hoy],
  );
  const visibles = filtrarOrdenes(filas, filtro);
  const indicadores = indicadoresOrdenes(ordenes.datos, hoy);
  const seleccionada = filas.find((f) => f.orden.id === seleccionId);
  const abrir = (fila: FilaOrden) => setSeleccionId(fila.orden.id);

  const columnas: ColumnDef<FilaOrden>[] = [
    {
      id: "orden",
      header: "Orden",
      accessorFn: (f) => `${f.orden.folio} ${f.orden.titulo}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">
            {row.original.orden.titulo}
          </span>
          <span className="text-xs text-texto-secundario tabular-nums">
            {row.original.orden.folio}
          </span>
        </span>
      ),
      meta: { etiquetaCsv: "Orden", valorCsv: (f) => f.orden.folio },
    },
    { id: "equipo", header: "Equipo", accessorFn: (f) => f.orden.equipo },
    { id: "centro", header: "Centro", accessorFn: (f) => f.centro.nombre },
    { id: "tipo", header: "Tipo", accessorFn: (f) => ETIQUETA_TIPO_ORDEN[f.orden.tipo] },
    {
      id: "programada",
      header: "Programada",
      accessorFn: (f) => f.orden.fechaProgramada,
      cell: ({ row }) => formatFecha(row.original.orden.fechaProgramada),
    },
    {
      id: "costo",
      header: "Costo",
      accessorFn: (f) => f.orden.costoReal ?? f.orden.costoEstimado,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_ORDEN[f.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_ORDEN[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_ORDEN[row.original.estado]}
        />
      ),
    },
  ];

  const vacio = (
    <EmptyState
      icono={ClipboardList}
      titulo="Todavía no hay órdenes"
      descripcion="Las órdenes preventivas y correctivas de la sucursal aparecen aquí."
    />
  );

  return (
    <>
      <PageHeader
        titulo="Órdenes de mantenimiento"
        conteo={ordenes.datos.length}
        descripcion="Preventivos por horas de uso, inspecciones y correctivos, con su evidencia y su costo contra el presupuesto."
        acciones={
          <SoloConPermiso permiso="mantenimiento.ordenes.crear">
            <Button onClick={() => setCreando(true)}>
              <Plus /> Nueva orden
            </Button>
          </SoloConPermiso>
        }
      />

      <Tabs
        value={pestana}
        onValueChange={(valor) =>
          setPestana(PESTANAS.find((p) => p === valor) ?? "ordenes")
        }
      >
        <TabsList>
          <TabsTrigger value="ordenes">Órdenes</TabsTrigger>
          <TabsTrigger value="programa">Programa preventivo</TabsTrigger>
        </TabsList>
        <TabsContent value="ordenes" className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Equipos en taller"
              valor={formatNumero(indicadores.enTaller)}
              subtexto="con una orden en proceso"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Preventivos de la semana"
              valor={formatNumero(indicadores.preventivosSemana)}
              subtexto="de lunes a domingo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Vencidos"
              valor={formatNumero(indicadores.vencidos)}
              tono={indicadores.vencidos > 0 ? "peligro" : "neutro"}
              subtexto="programados con fecha pasada"
              cargando={cargando}
              onClick={() => cambiarFiltro({ estado: "VENCIDA" })}
              activo={filtro.estado === "VENCIDA"}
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
              <BarraFiltros onLimpiar={hayFiltros(filtro) ? limpiar : undefined}>
                <PillsFiltro<EstadoVisibleOrden | Todos>
                  etiqueta="Estado de la orden"
                  valor={filtro.estado}
                  onChange={(estado) => cambiarFiltro({ estado })}
                  opciones={OPCIONES_ESTADO}
                />
              </BarraFiltros>
              <div className="flex flex-wrap items-center gap-2">
                <SelectorFiltro
                  etiqueta="Filtrar por centro"
                  todos="Todos los centros"
                  opciones={centros.datos.map((c) => ({
                    valor: c.id,
                    etiqueta: c.nombre,
                  }))}
                  valor={filtro.centroId}
                  onChange={(centroId) => cambiarFiltro({ centroId })}
                />
                <SelectorFiltro
                  etiqueta="Filtrar por tipo"
                  todos="Todos los tipos"
                  opciones={TIPOS_ORDEN.map((t) => ({
                    valor: t,
                    etiqueta: ETIQUETA_TIPO_ORDEN[t],
                  }))}
                  valor={filtro.tipo}
                  onChange={(tipo) => cambiarFiltro({ tipo })}
                />
                <SelectorFiltro
                  etiqueta="Filtrar por categoría"
                  todos="Todas las categorías"
                  opciones={CATEGORIAS.map((c) => ({
                    valor: c,
                    etiqueta: ETIQUETA_CATEGORIA[c],
                  }))}
                  valor={filtro.categoria}
                  onChange={(categoria) => cambiarFiltro({ categoria })}
                />
                <div className="ml-auto">
                  <SegmentedControl
                    etiqueta="Vista de las órdenes"
                    opciones={VISTAS}
                    valor={vista}
                    onChange={setVista}
                  />
                </div>
              </div>
              {vista === "TABLERO" ? (
                <TableroKanban
                  etiqueta="Órdenes por estado"
                  columnas={columnasPorEstado(visibles)}
                  clave={(f) => f.orden.id}
                  renderTarjeta={(f) => (
                    <TarjetaOrden fila={f} onAbrir={() => abrir(f)} />
                  )}
                  vacio="Sin órdenes"
                />
              ) : vista === "TABLA" ? (
                <DataTable
                  columnas={columnas}
                  datos={visibles}
                  cargando={cargando}
                  idDeFila={(f) => f.orden.id}
                  busqueda={{ marcador: "Buscar folio, equipo o centro" }}
                  exportar={{ nombreArchivo: "ordenes-de-mantenimiento" }}
                  onFilaClick={abrir}
                  filaActivaId={seleccionId}
                  filtrosActivos={hayFiltros(filtro)}
                  onLimpiarFiltros={limpiar}
                  ocultarEnMovil={["centro", "tipo", "costo"]}
                  vacio={vacio}
                />
              ) : (
                <CalendarioOrdenes
                  filas={visibles}
                  mes={mes}
                  onMes={setMes}
                  hoy={hoy}
                  onAbrir={abrir}
                />
              )}
            </div>
          )}
        </TabsContent>
        <TabsContent value="programa">
          <ProgramaPreventivo />
        </TabsContent>
      </Tabs>

      {seleccionada ? (
        <DetalleOrden
          orden={seleccionada.orden}
          centro={seleccionada.centro}
          hoy={hoy}
          onCerrar={() => setSeleccionId(undefined)}
        />
      ) : null}
      <DialogoOrden
        abierto={creando}
        onAbiertoChange={setCreando}
        onGuardada={(orden) => setSeleccionId(orden.id)}
      />
    </>
  );
}
