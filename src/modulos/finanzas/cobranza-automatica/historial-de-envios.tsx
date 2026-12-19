"use client";

import { useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { History } from "lucide-react";

import { DataTable, EmptyState, PillsFiltro, StatusChip } from "@/components/shared";
import { formatFecha } from "@/nucleo/formato";
import type { MensajeEnviado } from "@/nucleo/mensajeria";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { filtrarHistorial, type FilaHistorial, type FiltroEnvio } from "./agregados";

/**
 * El historial de envíos: fecha, cliente, folio, regla, canal, estado y el
 * enlace al mensaje (para quien ve «Mensajes enviados»); los fallidos dicen
 * por qué.
 */
export function HistorialDeEnvios({
  filas,
  mensajes,
  cargando,
}: {
  filas: readonly FilaHistorial[];
  mensajes: ReadonlyMap<string, MensajeEnviado>;
  cargando: boolean;
}) {
  const [filtro, setFiltro] = useState<FiltroEnvio>("TODOS");
  const verMensajes = usePermiso("bandeja.mensajes.ver");
  const visibles = filtrarHistorial(filas, filtro);
  const conteo = (estado: FiltroEnvio) => filtrarHistorial(filas, estado).length;

  const columnas: ColumnDef<FilaHistorial>[] = [
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.envio.fecha,
      cell: ({ row }) => formatFecha(row.original.envio.fecha),
    },
    {
      accessorKey: "cliente",
      header: "Cliente",
      cell: ({ row }) => (
        <span className="block max-w-48 truncate">{row.original.cliente}</span>
      ),
    },
    {
      accessorKey: "folio",
      header: "Folio",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      accessorKey: "regla",
      header: "Regla",
      cell: ({ row }) => (
        <span className="block max-w-80 truncate">{row.original.regla}</span>
      ),
    },
    {
      id: "canal",
      header: "Canal",
      accessorFn: (fila) => (fila.envio.canal === "WHATSAPP" ? "WhatsApp" : "Correo"),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => (fila.envio.estado === "ENVIADO" ? "Enviado" : "Fallido"),
      cell: ({ row }) =>
        row.original.envio.estado === "ENVIADO" ? (
          <StatusChip tono="verde" etiqueta="Enviado" />
        ) : (
          <div className="flex flex-col gap-1">
            <StatusChip tono="rojo" etiqueta="Fallido" />
            <span className="text-xs text-texto-secundario">
              {row.original.envio.motivoFalla}
            </span>
          </div>
        ),
    },
    {
      id: "mensaje",
      header: "Mensaje",
      accessorFn: (fila) => fila.envio.mensajeId ?? "",
      cell: ({ row }) => {
        const mensaje = row.original.envio.mensajeId
          ? mensajes.get(row.original.envio.mensajeId)
          : undefined;
        if (!mensaje) return <span className="text-texto-secundario">—</span>;
        return verMensajes ? (
          <Link
            href="/bandeja/mensajes"
            className="text-sm text-marca hover:underline"
            title={mensaje.cuerpo}
          >
            Ver en Mensajes enviados
          </Link>
        ) : (
          <span
            className="block max-w-64 truncate text-xs text-texto-secundario"
            title={mensaje.cuerpo}
          >
            {mensaje.cuerpo}
          </span>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <PillsFiltro<FiltroEnvio>
        etiqueta="Estado"
        valor={filtro}
        onChange={setFiltro}
        opciones={[
          { valor: "TODOS", etiqueta: "Todos", conteo: conteo("TODOS") },
          { valor: "ENVIADO", etiqueta: "Enviados", conteo: conteo("ENVIADO") },
          { valor: "FALLIDO", etiqueta: "Fallidos", conteo: conteo("FALLIDO") },
        ]}
      />
      <DataTable
        columnas={columnas}
        datos={visibles}
        cargando={cargando}
        idDeFila={(fila) => fila.envio.id}
        exportar={{ nombreArchivo: "envios-de-cobranza" }}
        filtrosActivos={filtro !== "TODOS"}
        onLimpiarFiltros={() => setFiltro("TODOS")}
        ocultarEnMovil={["regla", "canal", "mensaje"]}
        vacio={
          <EmptyState
            icono={History}
            titulo="Sin envíos todavía"
            descripcion="Los recordatorios de cada corrida de la cobranza aparecerán aquí."
          />
        }
      />
    </div>
  );
}
