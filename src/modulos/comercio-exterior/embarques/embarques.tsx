"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Search, Ship, TriangleAlert } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
  type OpcionLista,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoEmbarques } from "../datos/repositorios";
import {
  SIN_FILTROS,
  TODOS,
  filtrarEmbarques,
  indicadoresDeEmbarques,
  navierasEn,
  type FiltrosDeEmbarques,
} from "../dominio/embarques";
import {
  ESTADOS_DE_EMBARQUE,
  ETIQUETA_ESTADO_EMBARQUE,
  TONO_ESTADO_EMBARQUE,
  avanceDe,
} from "../dominio/estados";
import type { Embarque } from "../dominio/tipos";
import { contadorDeEmbarques, filasDeEmbarques, type FilaEmbarque } from "./agregados";
import { DialogoEmbarque } from "./dialogo-embarque";
import { PanelEmbarque } from "./panel-embarque";

const ID_MOTIVO_NUEVO = "embarques-nuevo-motivo";

const OPCIONES_ESTADO: readonly OpcionLista<FiltrosDeEmbarques["estado"]>[] = [
  { valor: TODOS, etiqueta: "Todos los estados" },
  ...ESTADOS_DE_EMBARQUE.map((e) => ({
    valor: e,
    etiqueta: ETIQUETA_ESTADO_EMBARQUE[e],
  })),
];

function hayFiltros(filtros: FiltrosDeEmbarques): boolean {
  return (
    filtros.texto.trim() !== "" || filtros.estado !== TODOS || filtros.naviera !== TODOS
  );
}

function BotonNuevoEmbarque({
  motivo,
  onClick,
}: {
  motivo: string | undefined;
  onClick: () => void;
}) {
  return (
    <SoloConPermiso permiso="comercio-exterior.embarques.crear">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={motivo !== undefined}
          aria-describedby={motivo ? ID_MOTIVO_NUEVO : undefined}
          onClick={onClick}
        >
          <Plus aria-hidden />
          Nuevo embarque
        </Button>
        {motivo ? <MotivoDeshabilitado id={ID_MOTIVO_NUEVO} motivo={motivo} /> : null}
      </div>
    </SoloConPermiso>
  );
}

/**
 * Embarques y contenedores (captura `p15-3`, sub-plan 15): indicadores, un
 * buscador por referencia, contenedor, BL, booking o naviera, filtros y la
 * tabla con el avance de cada embarque. El seguimiento de la naviera es
 * simulado: lleva la insignia de demostración.
 */
export function PantallaEmbarques({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const embarques = useLista(repoEmbarques);
  const hoy = hoyReal();
  const [filtros, setFiltros] = useState<FiltrosDeEmbarques>(SIN_FILTROS);
  const [seleccionId, setSeleccionId] = useState<string | undefined>(idInicial);
  const [dialogo, setDialogo] = useState<{ embarque?: Embarque } | null>(null);

  const cargando = embarques.cargando;
  const indicadores = indicadoresDeEmbarques(embarques.datos);
  const visibles = filtrarEmbarques(embarques.datos, filtros);
  const filas = filasDeEmbarques(visibles, hoy);
  const seleccionado = cargando
    ? undefined
    : embarques.datos.find((e) => e.id === seleccionId);
  const motivoNuevo =
    sucursalActivaId === null
      ? "Elige una sucursal: el embarque se registra en ella."
      : undefined;
  const opcionesNaviera = [
    { valor: TODOS, etiqueta: "Todas las navieras" },
    ...navierasEn(embarques.datos).map((n) => ({ valor: n, etiqueta: n })),
  ];

  const columnas: ColumnDef<FilaEmbarque>[] = [
    {
      id: "referencia",
      header: "Referencia",
      accessorFn: (f) => f.embarque.referencia,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1.5 font-medium text-texto tabular-nums">
            {row.original.embarque.referencia}
            {row.original.alerta ? (
              <TriangleAlert
                role="img"
                aria-label={`Alerta: ${row.original.alerta}`}
                className="size-3.5 shrink-0 text-atencion"
              />
            ) : null}
          </span>
          <span className="truncate font-mono text-xs text-texto-secundario">
            {row.original.contenedor} · {row.original.booking}
          </span>
        </span>
      ),
    },
    { id: "naviera", header: "Naviera", accessorFn: (f) => f.embarque.naviera },
    { id: "ruta", header: "Ruta", accessorFn: (f) => f.ruta },
    {
      id: "avance",
      header: "Avance",
      accessorFn: (f) => avanceDe(f.embarque.estado),
      cell: ({ row }) => (
        <BarraProgreso
          valor={avanceDe(row.original.embarque.estado)}
          etiqueta={`Avance de ${row.original.embarque.referencia}`}
        />
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (f) => ETIQUETA_ESTADO_EMBARQUE[f.embarque.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_EMBARQUE[row.original.embarque.estado]}
          etiqueta={ETIQUETA_ESTADO_EMBARQUE[row.original.embarque.estado]}
        />
      ),
    },
    {
      id: "contenedores",
      header: "Cont.",
      accessorFn: (f) => f.embarque.contenedores.length,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.embarque.contenedores.length)}
        </span>
      ),
    },
    {
      id: "etd",
      header: "ETD",
      accessorFn: (f) => f.embarque.etd,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatFecha(row.original.embarque.etd)}
        </span>
      ),
    },
    {
      id: "eta",
      header: "ETA",
      accessorFn: (f) => f.embarque.eta,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatFecha(row.original.embarque.eta)}
        </span>
      ),
    },
  ];

  const sinEmbarques = !cargando && embarques.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Embarques"
        conteo={cargando ? undefined : embarques.datos.length}
        descripcion="Seguimiento marítimo y terrestre de contenedores, del proveedor al almacén."
        acciones={
          <>
            <InsigniaDemostracion />
            <BotonNuevoEmbarque motivo={motivoNuevo} onClick={() => setDialogo({})} />
          </>
        }
      />
      {embarques.error ? (
        <EstadoError
          error={embarques.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinEmbarques ? (
        <EmptyState
          icono={Ship}
          titulo="Sin embarques"
          descripcion="Registra el primer embarque para seguirlo del proveedor al almacén."
          accion={
            <BotonNuevoEmbarque motivo={motivoNuevo} onClick={() => setDialogo({})} />
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Embarques activos"
              valor={formatNumero(indicadores.activos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="En agua"
              valor={formatNumero(indicadores.enAgua)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="En puerto / aduana"
              valor={formatNumero(indicadores.enPuertoOAduana)}
              tono={indicadores.enPuertoOAduana > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Contenedores en curso"
              valor={formatNumero(indicadores.contenedoresEnCurso)}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <div className="px-4">
              <BarraFiltros
                onLimpiar={
                  hayFiltros(filtros) ? () => setFiltros(SIN_FILTROS) : undefined
                }
              >
                <InputGroup className="w-full py-1.5 sm:w-72">
                  <InputGroupAddon>
                    <Search aria-hidden />
                  </InputGroupAddon>
                  <InputGroupInput
                    aria-label="Buscar embarque"
                    placeholder="Referencia, contenedor, BL, booking o naviera"
                    value={filtros.texto}
                    onChange={(e) => setFiltros((f) => ({ ...f, texto: e.target.value }))}
                  />
                </InputGroup>
                <div className="w-full py-1.5 sm:w-48">
                  <ListaDesplegable
                    id="embarques-estado"
                    etiqueta="Estado"
                    opciones={OPCIONES_ESTADO}
                    valor={filtros.estado}
                    onChange={(estado) => setFiltros((f) => ({ ...f, estado }))}
                  />
                </div>
                <div className="w-full py-1.5 sm:w-56">
                  <ListaDesplegable
                    id="embarques-naviera"
                    etiqueta="Naviera"
                    opciones={opcionesNaviera}
                    valor={filtros.naviera}
                    onChange={(naviera) => setFiltros((f) => ({ ...f, naviera }))}
                  />
                </div>
                {cargando ? null : (
                  <p
                    aria-live="polite"
                    className="py-1.5 text-sm text-texto-secundario tabular-nums"
                  >
                    {contadorDeEmbarques(visibles.length, embarques.datos.length)}
                  </p>
                )}
              </BarraFiltros>
            </div>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              tamanoPagina={10}
              exportar={{ nombreArchivo: "embarques" }}
              idDeFila={(f) => f.embarque.id}
              filaActivaId={seleccionId}
              onFilaClick={(f) => setSeleccionId(f.embarque.id)}
              filtrosActivos={hayFiltros(filtros)}
              onLimpiarFiltros={() => setFiltros(SIN_FILTROS)}
              ocultarEnMovil={["estado", "contenedores", "etd", "eta"]}
            />
          </SectionCard>
        </div>
      )}
      <PanelEmbarque
        embarque={seleccionado}
        hoy={hoy}
        onCerrar={() => setSeleccionId(undefined)}
        onEditar={(embarque) => setDialogo({ embarque })}
      />
      <DialogoEmbarque
        abierto={dialogo !== null}
        onAbiertoChange={(abierto) => {
          if (!abierto) setDialogo(null);
        }}
        embarque={dialogo?.embarque}
        onGuardado={(guardado) => setSeleccionId(guardado.id)}
      />
    </>
  );
}
