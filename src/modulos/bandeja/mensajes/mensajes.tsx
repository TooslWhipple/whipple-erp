"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Mail } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PanelDetalle,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMomento, formatNumero } from "@/nucleo/formato";
import { repoMensajes, type MensajeEnviado } from "@/nucleo/mensajeria";

import {
  CANALES,
  ETIQUETA_CANAL,
  ETIQUETA_ESTADO_MENSAJE,
  TONO_ESTADO_MENSAJE,
  filtrarMensajes,
  indicadoresPorCanal,
  type FiltroCanal,
  type FiltroEstadoMensaje,
} from "./agregados";

const OPCIONES_CANAL: readonly { valor: FiltroCanal; etiqueta: string }[] = [
  { valor: "TODOS", etiqueta: "Todos los canales" },
  ...CANALES.map((canal) => ({ valor: canal, etiqueta: ETIQUETA_CANAL[canal] })),
];

const OPCIONES_ESTADO: readonly { valor: FiltroEstadoMensaje; etiqueta: string }[] = [
  { valor: "TODOS", etiqueta: "Todos" },
  { valor: "ENVIADO", etiqueta: ETIQUETA_ESTADO_MENSAJE.ENVIADO },
  { valor: "FALLIDO", etiqueta: ETIQUETA_ESTADO_MENSAJE.FALLIDO },
];

/**
 * Mensajes enviados: la bitácora de la mensajería simulada. Nada sale de la
 * aplicación; cada intento queda aquí con su canal, estado y origen.
 */
export function PantallaMensajes() {
  const mensajes = useLista(repoMensajes);
  const clienteConsultas = useQueryClient();
  const [canal, setCanal] = useState<FiltroCanal>("TODOS");
  const [estado, setEstado] = useState<FiltroEstadoMensaje>("TODOS");
  const [abierto, setAbierto] = useState<MensajeEnviado | null>(null);

  const filas = useMemo(
    () => filtrarMensajes(mensajes.datos, canal, estado),
    [mensajes.datos, canal, estado],
  );
  const indicadores = indicadoresPorCanal(mensajes.datos);
  const hayFiltros = canal !== "TODOS" || estado !== "TODOS";

  const columnas: ColumnDef<MensajeEnviado>[] = [
    {
      id: "enviadoEn",
      header: "Enviado",
      accessorFn: (mensaje) => mensaje.enviadoEn,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatMomento(row.original.enviadoEn)}</span>
      ),
      meta: { etiquetaCsv: "Enviado" },
    },
    {
      id: "canal",
      header: "Canal",
      accessorFn: (mensaje) => ETIQUETA_CANAL[mensaje.canal],
    },
    {
      id: "destinatario",
      header: "Destinatario",
      accessorFn: (mensaje) =>
        `${mensaje.destinatario.nombre} ${mensaje.destinatario.contacto ?? ""}`,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-medium">{row.original.destinatario.nombre}</span>
          <span className="shrink-0 text-xs text-texto-secundario">
            {row.original.destinatario.contacto}
          </span>
        </div>
      ),
      meta: {
        etiquetaCsv: "Destinatario",
        valorCsv: (mensaje) =>
          `${mensaje.destinatario.nombre} <${mensaje.destinatario.contacto ?? ""}>`,
      },
    },
    {
      id: "asunto",
      header: "Asunto o mensaje",
      accessorFn: (mensaje) => mensaje.asunto ?? mensaje.cuerpo,
      cell: ({ row }) => (
        <span className="block max-w-72 truncate text-texto-secundario">
          {row.original.asunto ?? row.original.cuerpo}
        </span>
      ),
      meta: { etiquetaCsv: "Asunto o mensaje" },
    },
    {
      id: "origen",
      header: "Origen",
      accessorFn: (mensaje) => mensaje.origen.etiqueta,
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (mensaje) => ETIQUETA_ESTADO_MENSAJE[mensaje.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_MENSAJE[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_MENSAJE[row.original.estado]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Mensajes enviados"
        conteo={mensajes.datos.length}
        descripcion="Cada aviso que la aplicación intentó mandar, con su resultado. Nada sale de verdad: es una simulación."
        acciones={<Badge variant="outline">Conexión de demostración</Badge>}
      />

      {mensajes.error ? (
        <EstadoError
          error={mensajes.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            {CANALES.flatMap((valor) => [
              <KpiCard
                key={`${valor}-enviados`}
                etiqueta={`${ETIQUETA_CANAL[valor]}: enviados`}
                valor={formatNumero(indicadores[valor].enviados)}
                cargando={mensajes.cargando}
              />,
              <KpiCard
                key={`${valor}-fallidos`}
                etiqueta={`${ETIQUETA_CANAL[valor]}: fallidos`}
                valor={formatNumero(indicadores[valor].fallidos)}
                tono={indicadores[valor].fallidos > 0 ? "peligro" : "neutro"}
                cargando={mensajes.cargando}
              />,
            ])}
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros
              onLimpiar={
                hayFiltros
                  ? () => {
                      setCanal("TODOS");
                      setEstado("TODOS");
                    }
                  : undefined
              }
            >
              <PillsFiltro<FiltroCanal>
                etiqueta="Canal"
                valor={canal}
                onChange={setCanal}
                opciones={OPCIONES_CANAL}
              />
              <PillsFiltro<FiltroEstadoMensaje>
                etiqueta="Estado"
                valor={estado}
                onChange={setEstado}
                opciones={OPCIONES_ESTADO}
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={mensajes.cargando}
              idDeFila={(mensaje) => mensaje.id}
              filaActivaId={abierto?.id}
              onFilaClick={setAbierto}
              busqueda={{ marcador: "Buscar por destinatario, asunto u origen" }}
              exportar={{ nombreArchivo: "mensajes-enviados" }}
              filtrosActivos={hayFiltros}
              onLimpiarFiltros={() => {
                setCanal("TODOS");
                setEstado("TODOS");
              }}
              ocultarEnMovil={["asunto", "origen"]}
              vacio={
                <EmptyState
                  icono={Mail}
                  titulo="Aún no se envía ningún mensaje"
                  descripcion="Los avisos automáticos y los que mandes desde un registro quedan aquí."
                />
              }
            />
          </div>
        </>
      )}

      <PanelDetalle
        abierto={abierto !== null}
        onCerrar={() => setAbierto(null)}
        titulo={
          abierto
            ? `${ETIQUETA_CANAL[abierto.canal]} a ${abierto.destinatario.nombre}`
            : ""
        }
        subtitulo={abierto ? formatMomento(abierto.enviadoEn) : undefined}
        estado={
          abierto ? (
            <StatusChip
              tono={TONO_ESTADO_MENSAJE[abierto.estado]}
              etiqueta={ETIQUETA_ESTADO_MENSAJE[abierto.estado]}
            />
          ) : undefined
        }
        secciones={
          abierto
            ? [
                {
                  titulo: "Mensaje",
                  contenido: (
                    <div className="space-y-2">
                      {abierto.asunto ? (
                        <p className="font-medium">{abierto.asunto}</p>
                      ) : null}
                      <p className="whitespace-pre-wrap text-texto-secundario">
                        {abierto.cuerpo}
                      </p>
                    </div>
                  ),
                },
                {
                  titulo: "Destinatario",
                  contenido: `${abierto.destinatario.nombre}${
                    abierto.destinatario.contacto
                      ? ` · ${abierto.destinatario.contacto}`
                      : ""
                  }`,
                },
                {
                  titulo: "Origen",
                  contenido: `${abierto.origen.etiqueta} (${abierto.origen.id}) · ${
                    abierto.automatico ? "Aviso automático" : "Enviado a mano"
                  }`,
                },
                ...(abierto.motivoFalla
                  ? [{ titulo: "Motivo de la falla", contenido: abierto.motivoFalla }]
                  : []),
              ]
            : []
        }
      />
    </>
  );
}
