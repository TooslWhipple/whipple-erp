"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Percent, Plus } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  MoneyAmount,
  MotivoDeshabilitado,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMomento } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoSolicitudesDeDescuento } from "../datos/repositorios-aprobaciones";
import { repoPedidos } from "../datos/repositorios";
import {
  ETIQUETA_PESTANA_DESCUENTO,
  ETIQUETA_TIPO_DE_VENTA,
  PESTANAS_DESCUENTO,
  TONO_TIPO_DE_VENTA,
  autorizacionDeDescuento,
  etiquetaDeMotivo,
  filtrarSolicitudesDeDescuento,
  type EstadoDeDescuento,
  type SolicitudDeDescuento,
} from "../dominio/descuentos";
import { conteoPorPestana, estadosDeSolicitudes, textoDeArticulos } from "./agregados";
import { DialogoSolicitud } from "./dialogo-solicitud";
import { PanelSolicitud, type DetalleDeSolicitud } from "./panel-solicitud";

const ID_MOTIVO_NUEVA = "descuentos-nueva-motivo";

function BotonNuevaSolicitud({
  motivo,
  onClick,
}: {
  motivo?: string;
  onClick: () => void;
}) {
  return (
    <SoloConPermiso permiso="ventas.descuentos.solicitar">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={motivo !== undefined}
          aria-describedby={motivo ? ID_MOTIVO_NUEVA : undefined}
          onClick={onClick}
        >
          <Plus aria-hidden />
          Nueva solicitud
        </Button>
        {motivo ? <MotivoDeshabilitado id={ID_MOTIVO_NUEVA} motivo={motivo} /> : null}
      </div>
    </SoloConPermiso>
  );
}

/**
 * Solicitudes de descuento especial (sub-plan 13 del catálogo 88, decisiones
 * 9 a 11): las de la sucursal por pestaña de estado, con su detalle, y el
 * diálogo para pedir una nueva sobre un pedido abierto.
 */
export function PantallaDescuentos({ solicitudInicial }: { solicitudInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { usuario, sucursalActivaId } = useSesion();
  const solicitudes = useLista(repoSolicitudesDeDescuento);
  const autorizaciones = useLista(repoAutorizaciones);
  const pedidos = useLista(repoPedidos);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const consultas = [solicitudes, autorizaciones, pedidos, clientes, usuarios];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;

  const [pestana, setPestana] = useState<EstadoDeDescuento>("PENDIENTE");
  const [seleccionadaId, setSeleccionadaId] = useState<string | undefined>(
    solicitudInicial,
  );
  const [nueva, setNueva] = useState(false);

  const estados = estadosDeSolicitudes(
    solicitudes.datos,
    autorizaciones.datos,
    pedidos.datos,
  );
  const conteo = conteoPorPestana(estados);
  const visibles = filtrarSolicitudesDeDescuento(
    solicitudes.datos,
    estados,
    pestana,
  ).sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  const nombreDeCliente = new Map(clientes.datos.map((c) => [c.id, c.nombre]));
  const nombreDeUsuario = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));
  const motivoNueva =
    sucursalActivaId === null
      ? "Elige una sucursal: el descuento se pide en la del pedido."
      : undefined;

  const seleccionada = solicitudes.datos.find((s) => s.id === seleccionadaId);
  const estadoSeleccionada = seleccionada ? estados.get(seleccionada.id) : undefined;
  const detalle: DetalleDeSolicitud | undefined =
    seleccionada && estadoSeleccionada && !cargando
      ? {
          solicitud: seleccionada,
          estado: estadoSeleccionada,
          autorizacion: autorizacionDeDescuento(seleccionada, autorizaciones.datos),
          pedido: pedidos.datos.find((p) => p.id === seleccionada.pedidoId),
          cliente: nombreDeCliente.get(seleccionada.clienteId) ?? seleccionada.clienteId,
          nombres: nombreDeUsuario,
        }
      : undefined;

  const columnas: ColumnDef<SolicitudDeDescuento>[] = [
    {
      id: "folio",
      header: "ID",
      accessorFn: (s) => s.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "fecha",
      header: "Fecha y hora",
      accessorFn: (s) => s.creadoEn,
      cell: ({ row }) => (
        <span className="whitespace-nowrap">{formatMomento(row.original.creadoEn)}</span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (s) => ETIQUETA_TIPO_DE_VENTA[s.tipoDeVenta],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_TIPO_DE_VENTA[row.original.tipoDeVenta]}
          etiqueta={ETIQUETA_TIPO_DE_VENTA[row.original.tipoDeVenta]}
        />
      ),
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (s) => nombreDeCliente.get(s.clienteId) ?? s.clienteId,
      cell: ({ row }) => (
        <span className="block max-w-64 truncate">
          {nombreDeCliente.get(row.original.clienteId) ?? row.original.clienteId}
        </span>
      ),
    },
    {
      id: "articulos",
      header: "Artículos",
      accessorFn: (s) => textoDeArticulos(s),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (s) => s.monto,
      cell: ({ row }) => <MoneyAmount valor={row.original.monto} />,
    },
    {
      id: "motivo",
      header: "Motivo",
      accessorFn: (s) => etiquetaDeMotivo(s.motivo),
    },
  ];

  const abrirNueva = () => setNueva(true);
  const sinSolicitudes = !cargando && solicitudes.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Solicitudes de descuento"
        conteo={cargando ? undefined : solicitudes.datos.length}
        descripcion="Descuentos especiales por partida sobre pedidos abiertos: los autoriza el Gerente comercial y los aplica quien los pidió."
        acciones={<BotonNuevaSolicitud motivo={motivoNueva} onClick={abrirNueva} />}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : sinSolicitudes ? (
        <EmptyState
          icono={Percent}
          titulo="Sin solicitudes de descuento"
          descripcion="Cuando un cliente pida un descuento especial sobre un pedido abierto, regístralo aquí."
          accion={<BotonNuevaSolicitud motivo={motivoNueva} onClick={abrirNueva} />}
        />
      ) : (
        <SectionCard
          titulo={
            <BarraFiltros>
              <PillsFiltro<EstadoDeDescuento>
                etiqueta="Estado"
                valor={pestana}
                onChange={setPestana}
                opciones={PESTANAS_DESCUENTO.map((p) => ({
                  valor: p.id,
                  etiqueta: p.etiqueta,
                  conteo: cargando ? undefined : conteo[p.id],
                }))}
              />
            </BarraFiltros>
          }
          sinPadding
        >
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            tamanoPagina={20}
            busqueda={{ marcador: "Buscar folio, cliente o motivo" }}
            idDeFila={(s) => s.id}
            filaActivaId={seleccionadaId}
            onFilaClick={(s) => setSeleccionadaId(s.id)}
            ocultarEnMovil={["articulos", "monto", "motivo"]}
            vacio={
              <EmptyState
                icono={Percent}
                titulo={`Sin solicitudes ${ETIQUETA_PESTANA_DESCUENTO[pestana].toLowerCase()}`}
                descripcion="Elige otra pestaña para ver las demás solicitudes."
              />
            }
          />
        </SectionCard>
      )}
      <PanelSolicitud
        detalle={detalle}
        usuarioId={usuario?.id}
        sinSucursal={sucursalActivaId === null}
        onCerrar={() => setSeleccionadaId(undefined)}
      />
      <DialogoSolicitud
        abierto={nueva}
        onAbiertoChange={setNueva}
        onCreada={(solicitud) => {
          setPestana("PENDIENTE");
          setSeleccionadaId(solicitud.id);
        }}
      />
    </>
  );
}
