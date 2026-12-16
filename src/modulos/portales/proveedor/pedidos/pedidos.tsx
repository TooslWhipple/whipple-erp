"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { PackageSearch, SearchX } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PillsFiltro,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_ESTADO_ORDEN, TONO_ESTADO_ORDEN } from "@/modulos/compras";
import { formatFecha, formatNumero } from "@/nucleo/formato";

import { BarraDeEtapas, EntregaDelPedido, MarcoDelPortal } from "../comun/piezas";
import { usePortal } from "../comun/use-portal";
import { ETIQUETA_ESTADO_DE_PAGO, TONO_ESTADO_DE_PAGO } from "../dominio/pedidos";
import type { DetalleDePedido } from "../dominio/tipos";
import { DetalleDelPedido } from "./detalle-pedido";

type FiltroPedidos = "ABIERTOS" | "ENTREGADOS" | "TODOS";

const FILTROS: readonly { valor: FiltroPedidos; etiqueta: string }[] = [
  { valor: "ABIERTOS", etiqueta: "Abiertos" },
  { valor: "ENTREGADOS", etiqueta: "Entregados" },
  { valor: "TODOS", etiqueta: "Todos" },
];

function filtrarPedidos(
  pedidos: readonly DetalleDePedido[],
  filtro: FiltroPedidos,
): DetalleDePedido[] {
  switch (filtro) {
    case "ABIERTOS":
      return pedidos.filter((p) => p.abierto);
    case "ENTREGADOS":
      return pedidos.filter((p) => p.estado === "RECIBIDA");
    default:
      return [...pedidos];
  }
}

/**
 * Pedidos del proveedor: folio, fecha, piezas por entregar, total, estado,
 * estado de pago y, con `pedidos-y-backorder` prendida, la etapa y la fecha
 * comprometida con su retraso. Con `?id=` abre ese pedido si es suyo; si no,
 * dice «Pedido no encontrado».
 */
export function PedidosDelPortal({ idInicial }: { idInicial?: string }) {
  const portal = usePortal();
  const conSeguimiento = portal.soluciones.pedidosYBackorder;
  const [filtro, setFiltro] = useState<FiltroPedidos>("TODOS");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const [inicialCerrado, setInicialCerrado] = useState(false);

  const columnas: ColumnDef<DetalleDePedido>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (p) => p.folio,
      cell: ({ getValue }) => (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ),
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (p) => p.fecha,
      cell: ({ getValue }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatFecha(getValue<string>())}
        </span>
      ),
    },
    {
      id: "pendientes",
      header: "Por entregar",
      accessorFn: (p) => p.piezasPendientes,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{formatNumero(getValue<number>())}</span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (p) => p.total,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (p) => ETIQUETA_ESTADO_ORDEN[p.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_ORDEN[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_ORDEN[row.original.estado]}
        />
      ),
    },
    {
      id: "pago",
      header: "Pago",
      accessorFn: (p) => ETIQUETA_ESTADO_DE_PAGO[p.estadoDePago],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_DE_PAGO[row.original.estadoDePago]}
          etiqueta={ETIQUETA_ESTADO_DE_PAGO[row.original.estadoDePago]}
        />
      ),
    },
    ...(conSeguimiento
      ? [
          {
            id: "etapa",
            header: "Etapa",
            accessorFn: (p: DetalleDePedido) => p.seguimiento?.etiqueta ?? "",
            cell: ({ row }: { row: { original: DetalleDePedido } }) =>
              row.original.seguimiento ? (
                <BarraDeEtapas seguimiento={row.original.seguimiento} />
              ) : (
                <span className="text-texto-terciario">—</span>
              ),
          } satisfies ColumnDef<DetalleDePedido>,
        ]
      : []),
    {
      id: "entrega",
      header: conSeguimiento ? "Comprometida" : "Entrega estimada",
      accessorFn: (p) => p.entrega.fecha ?? "",
      cell: ({ row }) => <EntregaDelPedido pedido={row.original} />,
    },
  ];

  return (
    <MarcoDelPortal
      portal={portal}
      titulo="Pedidos"
      descripcion="Las órdenes de compra que te hemos hecho, su avance y su pago."
      conteo={(datos) => datos.pedidos.length}
    >
      {(datos) => {
        const filas = filtrarPedidos(datos.pedidos, filtro);
        const abiertos = datos.pedidos.filter((p) => p.abierto);
        const conRetraso = abiertos.filter((p) => (p.seguimiento?.retraso ?? 0) > 0);
        const inicialPedido =
          idInicial !== undefined && !inicialCerrado ? idInicial : undefined;
        const abiertoId = seleccionId ?? inicialPedido;
        const seleccionado = datos.pedidos.find((p) => p.id === abiertoId);
        const noEncontrado =
          seleccionId === undefined && inicialPedido !== undefined && !seleccionado;
        const cerrar = () => {
          setSeleccionId(undefined);
          setInicialCerrado(true);
        };
        return (
          <>
            <KpiRow>
              <KpiCard
                etiqueta="Pedidos abiertos"
                valor={formatNumero(abiertos.length)}
              />
              <KpiCard
                etiqueta="Piezas por entregar"
                valor={formatNumero(datos.inicio.articulosPendientes)}
              />
              {conSeguimiento ? (
                <KpiCard
                  etiqueta="Con retraso"
                  valor={formatNumero(conRetraso.length)}
                  subtexto="pasaron la fecha comprometida"
                  tono={conRetraso.length > 0 ? "peligro" : "neutro"}
                />
              ) : null}
            </KpiRow>

            {noEncontrado ? (
              <div className="rounded-lg border border-borde bg-superficie">
                <EmptyState
                  icono={SearchX}
                  titulo="Pedido no encontrado"
                  descripcion="Ese pedido no está entre los tuyos."
                  accion={
                    <Button variant="outline" onClick={cerrar}>
                      Ver todos mis pedidos
                    </Button>
                  }
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-3">
              <BarraFiltros>
                <PillsFiltro<FiltroPedidos>
                  etiqueta="Pedidos"
                  valor={filtro}
                  onChange={setFiltro}
                  opciones={FILTROS.map((opcion) => ({
                    ...opcion,
                    conteo: filtrarPedidos(datos.pedidos, opcion.valor).length,
                  }))}
                />
              </BarraFiltros>
              <DataTable
                columnas={columnas}
                datos={filas}
                idDeFila={(p) => p.id}
                filaActivaId={seleccionado?.id}
                onFilaClick={(p) => setSeleccionId(p.id)}
                busqueda={{ marcador: "Buscar por folio" }}
                exportar={{ nombreArchivo: "mis-pedidos" }}
                filtrosActivos={filtro !== "TODOS"}
                onLimpiarFiltros={() => setFiltro("TODOS")}
                ocultarEnMovil={["fecha", "total", "pago"]}
                vacio={
                  <EmptyState
                    icono={PackageSearch}
                    titulo="Sin pedidos todavía"
                    descripcion="Cuando te emitamos una orden de compra, aparecerá aquí."
                  />
                }
              />
            </div>

            {seleccionado && portal.proveedorId ? (
              <DetalleDelPedido
                pedido={seleccionado}
                proveedorId={portal.proveedorId}
                conSeguimiento={conSeguimiento}
                onCerrar={cerrar}
              />
            ) : null}
          </>
        );
      }}
    </MarcoDelPortal>
  );
}
