"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileCheck2, FolderPlus } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MotivoDeshabilitado,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoEmbarques, repoExpedientes } from "../datos/repositorios";
import {
  DOCUMENTOS_ADUANALES,
  ESTADOS_DE_EXPEDIENTE,
  ETIQUETA_ESTADO_EXPEDIENTE,
  TONO_ESTADO_EXPEDIENTE,
  documentosRecibidos,
  estadoDeExpediente,
  indicadoresDeExpedientes,
  type EstadoDeExpediente,
} from "../dominio/expedientes";
import { TODOS } from "../dominio/embarques";
import type { ExpedienteAduanal } from "../dominio/tipos";
import { DialogoExpediente } from "./dialogo-expediente";
import { PanelExpediente } from "./panel-expediente";

const ID_MOTIVO_ABRIR = "expedientes-abrir-motivo";
type FiltroDeEstado = EstadoDeExpediente | typeof TODOS;

function BotonAbrirExpediente({
  motivo,
  onClick,
}: {
  motivo: string | undefined;
  onClick: () => void;
}) {
  return (
    <SoloConPermiso permiso="comercio-exterior.expedientes.crear">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={motivo !== undefined}
          aria-describedby={motivo ? ID_MOTIVO_ABRIR : undefined}
          onClick={onClick}
        >
          <FolderPlus aria-hidden />
          Abrir expediente
        </Button>
        {motivo ? <MotivoDeshabilitado id={ID_MOTIVO_ABRIR} motivo={motivo} /> : null}
      </div>
    </SoloConPermiso>
  );
}

/**
 * Expedientes aduanales (sub-plan 15, diseño propio por validar con Allan):
 * el checklist de documentos de cada embarque hasta su liberación.
 */
export function PantallaExpedientes({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const expedientes = useLista(repoExpedientes);
  const embarques = useLista(repoEmbarques);
  const [filtro, setFiltro] = useState<FiltroDeEstado>(TODOS);
  const [seleccionId, setSeleccionId] = useState<string | undefined>(idInicial);
  const [abriendo, setAbriendo] = useState(false);

  const cargando = expedientes.cargando || embarques.cargando;
  const error = expedientes.error ?? embarques.error;
  const embarquePorId = new Map(embarques.datos.map((e) => [e.id, e]));
  const indicadores = indicadoresDeExpedientes(expedientes.datos);
  const conteo: Record<EstadoDeExpediente, number> = {
    EN_INTEGRACION: indicadores.enIntegracion,
    LISTO: indicadores.listos,
    LIBERADO: indicadores.liberados,
  };
  const visibles = (cargando ? [] : expedientes.datos)
    .filter((x) => filtro === TODOS || estadoDeExpediente(x) === filtro)
    .sort((a, b) => b.referencia.localeCompare(a.referencia));
  const seleccionado = cargando
    ? undefined
    : expedientes.datos.find((x) => x.id === seleccionId);
  const motivoAbrir =
    sucursalActivaId === null
      ? "Elige una sucursal: el expediente se abre en la del embarque."
      : undefined;

  const columnas: ColumnDef<ExpedienteAduanal>[] = [
    {
      id: "referencia",
      header: "Referencia",
      accessorFn: (x) => x.referencia,
      cell: ({ row }) => (
        <span className="font-medium text-texto tabular-nums">
          {row.original.referencia}
        </span>
      ),
    },
    {
      id: "embarque",
      header: "Embarque",
      accessorFn: (x) => embarquePorId.get(x.embarqueId)?.referencia ?? "",
      cell: ({ row }) => {
        const embarque = embarquePorId.get(row.original.embarqueId);
        return (
          <span className="flex min-w-0 flex-col">
            <span className="tabular-nums">{embarque?.referencia}</span>
            <span className="truncate text-xs text-texto-secundario">
              {row.original.mercanciaDescrita}
            </span>
          </span>
        );
      },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (x) => ETIQUETA_ESTADO_EXPEDIENTE[estadoDeExpediente(x)],
      cell: ({ row }) => {
        const estado = estadoDeExpediente(row.original);
        return (
          <StatusChip
            tono={TONO_ESTADO_EXPEDIENTE[estado]}
            etiqueta={ETIQUETA_ESTADO_EXPEDIENTE[estado]}
          />
        );
      },
    },
    {
      id: "checklist",
      header: "Checklist",
      accessorFn: (x) => `${documentosRecibidos(x)} de ${DOCUMENTOS_ADUANALES.length}`,
      cell: ({ row }) => (
        <span className="flex min-w-32 flex-col gap-0.5">
          <BarraProgreso
            valor={documentosRecibidos(row.original) / DOCUMENTOS_ADUANALES.length}
            tono={row.original.liberadoEn ? "verde" : "marca"}
            etiqueta={`Checklist de ${row.original.referencia}`}
          />
          <span className="text-xs text-texto-secundario tabular-nums">
            {documentosRecibidos(row.original)} de{" "}
            {formatCantidad(DOCUMENTOS_ADUANALES.length, "documento", "documentos")}
          </span>
        </span>
      ),
    },
    { id: "agente", header: "Agente aduanal", accessorFn: (x) => x.agenteAduanal },
    {
      id: "pedimento",
      header: "Pedimento",
      accessorFn: (x) => x.pedimento ?? "",
      cell: ({ row }) =>
        row.original.pedimento ? (
          <span className="font-mono text-xs whitespace-nowrap">
            {row.original.pedimento}
          </span>
        ) : (
          <span className="text-texto-secundario">Sin capturar</span>
        ),
    },
  ];

  const sinExpedientes = !cargando && expedientes.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Expedientes aduanales"
        conteo={cargando ? undefined : expedientes.datos.length}
        descripcion="Checklist de documentos de cada embarque hasta su liberación en la aduana."
        acciones={
          <BotonAbrirExpediente motivo={motivoAbrir} onClick={() => setAbriendo(true)} />
        }
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinExpedientes ? (
        <EmptyState
          icono={FileCheck2}
          titulo="Sin expedientes"
          descripcion="Abre el expediente aduanal de un embarque para llevar su checklist."
          accion={
            <BotonAbrirExpediente
              motivo={motivoAbrir}
              onClick={() => setAbriendo(true)}
            />
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="En integración"
              valor={formatNumero(indicadores.enIntegracion)}
              tono={indicadores.enIntegracion > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Listos para liberar"
              valor={formatNumero(indicadores.listos)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Liberados"
              valor={formatNumero(indicadores.liberados)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Documentos pendientes"
              valor={formatNumero(indicadores.documentosPendientes)}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard sinPadding>
            <div className="px-4">
              <BarraFiltros
                onLimpiar={filtro !== TODOS ? () => setFiltro(TODOS) : undefined}
              >
                <PillsFiltro<FiltroDeEstado>
                  etiqueta="Estado del expediente"
                  valor={filtro}
                  onChange={setFiltro}
                  opciones={[
                    {
                      valor: TODOS,
                      etiqueta: "Todos",
                      conteo: cargando ? undefined : expedientes.datos.length,
                    },
                    ...ESTADOS_DE_EXPEDIENTE.map((estado) => ({
                      valor: estado,
                      etiqueta: ETIQUETA_ESTADO_EXPEDIENTE[estado],
                      conteo: cargando ? undefined : conteo[estado],
                    })),
                  ]}
                />
              </BarraFiltros>
            </div>
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={cargando}
              tamanoPagina={10}
              exportar={{ nombreArchivo: "expedientes-aduanales" }}
              idDeFila={(x) => x.id}
              filaActivaId={seleccionId}
              onFilaClick={(x) => setSeleccionId(x.id)}
              filtrosActivos={filtro !== TODOS}
              onLimpiarFiltros={() => setFiltro(TODOS)}
              ocultarEnMovil={["agente", "pedimento"]}
            />
          </SectionCard>
        </div>
      )}
      <PanelExpediente
        expediente={seleccionado}
        embarque={seleccionado ? embarquePorId.get(seleccionado.embarqueId) : undefined}
        onCerrar={() => setSeleccionId(undefined)}
      />
      <DialogoExpediente
        abierto={abriendo}
        onAbiertoChange={setAbriendo}
        onAbierto={(expediente) => setSeleccionId(expediente.id)}
      />
    </>
  );
}
