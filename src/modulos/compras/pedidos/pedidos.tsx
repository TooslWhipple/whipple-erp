"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Radar, RefreshCw } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { repoProveedores } from "@/modulos/catalogos";
import { repoAlmacenes } from "@/modulos/inventario";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMomento,
  formatNumero,
} from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { repoOrdenesCompra } from "../datos/repositorios";
import { repoSeguimientosDePedido } from "../datos/repositorios-abasto";
import { buscarActualizaciones } from "../datos/servicios-pedidos";
import {
  ETIQUETA_ETAPA_PEDIDO,
  ETIQUETA_FUENTE_AVISO,
  TONO_ETAPA_PEDIDO,
  piezasEnBackorder,
} from "../dominio/pedidos";
import {
  actividadReciente,
  filasDePedidos,
  indicadoresDePedidos,
  type FilaPedido,
} from "./agregados";
import { BarraDeEtapas, PanelPedido } from "./panel-pedido";

/**
 * Pedidos y backorder (captura `p05-2`): la franja de piezas en backorder,
 * las tarjetas, el rastreo automático simulado, la lista de pedidos abiertos
 * con su barra de seis etapas y la actividad reciente. Con `?id=` (desde una
 * alerta) abre ese pedido, solo si está abierto en la sucursal activa; cerrarlo
 * no lo vuelve a abrir.
 */
export function PantallaPedidos({ idInicial }: { idInicial?: string }) {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const operable = sucursalActivaId !== null;
  const puedeActualizar = usePermiso("compras.pedidos.actualizar");
  const ordenes = useLista(repoOrdenesCompra);
  const seguimientos = useLista(repoSeguimientosDePedido);
  const proveedores = useLista(repoProveedores);
  const almacenes = useLista(repoAlmacenes);

  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const [inicialCerrado, setInicialCerrado] = useState(false);

  const fecha = hoyReal();
  const filas = useMemo(
    () =>
      filasDePedidos(
        ordenes.datos,
        seguimientos.datos,
        {
          proveedores: new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
          almacenes: new Map(
            almacenes.datos.map((a) => [a.id, `${a.clave} · ${a.nombre}`]),
          ),
        },
        fecha,
      ),
    [ordenes.datos, seguimientos.datos, proveedores.datos, almacenes.datos, fecha],
  );
  const backorder = piezasEnBackorder(ordenes.datos);
  const indicadores = indicadoresDePedidos(filas, fecha);
  const actividad = actividadReciente(filas);

  const buscar = useMutacion({
    ejecutar: () => buscarActualizaciones(),
    exito: (resumen: string) => resumen,
  });

  const inicialValido =
    idInicial !== undefined &&
    !inicialCerrado &&
    filas.some((f) => f.orden.id === idInicial)
      ? idInicial
      : undefined;
  const abiertoId = seleccionId ?? inicialValido;
  const seleccionada = filas.find((f) => f.orden.id === abiertoId);
  const cerrar = () => {
    setSeleccionId(undefined);
    setInicialCerrado(true);
  };

  const error =
    ordenes.error ?? seguimientos.error ?? proveedores.error ?? almacenes.error;
  const cargando = ordenes.cargando || seguimientos.cargando;

  const columnas: ColumnDef<FilaPedido>[] = [
    {
      id: "producto",
      header: "Pedido",
      accessorFn: (f) => f.productoPrincipal,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">
            {row.original.productoPrincipal}
          </span>
          <span className="font-mono text-xs text-texto-secundario">
            {row.original.orden.folio}
          </span>
        </span>
      ),
    },
    {
      id: "piezas",
      header: "Por recibir",
      accessorFn: (f) => f.piezas,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.piezas)}</span>
      ),
      meta: { alinear: "derecha" },
    },
    { id: "proveedor", header: "Proveedor", accessorFn: (f) => f.proveedor },
    {
      id: "etapa",
      header: "Etapa",
      accessorFn: (f) => f.etiquetaEtapa,
      cell: ({ row }) => (
        <BarraDeEtapas etapa={row.original.etapa} etiqueta={row.original.etiquetaEtapa} />
      ),
    },
    {
      id: "eta",
      header: "ETA",
      accessorFn: (f) => f.seguimiento.eta,
      cell: ({ row }) => formatFecha(row.original.seguimiento.eta),
    },
    {
      id: "comprometida",
      header: "Comprometida",
      accessorFn: (f) => f.seguimiento.fechaComprometida,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span>{formatFecha(row.original.seguimiento.fechaComprometida)}</span>
          {row.original.retraso > 0 ? (
            <span className="text-xs font-medium text-peligro tabular-nums">
              {formatCantidad(row.original.retraso, "día", "días")} de retraso
            </span>
          ) : null}
        </span>
      ),
    },
    { id: "destino", header: "Destino", accessorFn: (f) => f.almacen },
    {
      id: "fuente",
      header: "Fuente",
      accessorFn: (f) => ETIQUETA_FUENTE_AVISO[f.seguimiento.fuente],
      cell: ({ row }) => (
        <StatusChip
          tono="neutro"
          etiqueta={ETIQUETA_FUENTE_AVISO[row.original.seguimiento.fuente]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Pedidos y backorder"
        conteo={filas.length}
        descripcion="Seguimiento de las órdenes abiertas: etapa, fecha estimada y la fecha que prometió el proveedor."
      />

      <p className="text-sm text-texto-secundario tabular-nums">
        <span className="font-medium text-texto">
          {formatCantidad(backorder.partidas, "partida", "partidas")} ·{" "}
          {formatCantidad(backorder.piezas, "pieza", "piezas")} en backorder
        </span>{" "}
        por recibir de las órdenes abiertas.
      </p>

      <KpiRow>
        <KpiCard
          etiqueta="Pedidos abiertos"
          valor={formatNumero(indicadores.abiertos)}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Con retraso"
          valor={formatNumero(indicadores.conRetraso)}
          subtexto="pasaron la fecha comprometida"
          tono={indicadores.conRetraso > 0 ? "peligro" : "neutro"}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Sin aviso en 3 días"
          valor={formatNumero(indicadores.sinAviso)}
          tono={indicadores.sinAviso > 0 ? "alerta" : "neutro"}
          cargando={cargando}
        />
      </KpiRow>

      <SectionCard
        titulo="Rastreo automático de pedidos"
        extra={<Badge variant="outline">Conexión de demostración</Badge>}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-texto-secundario">
            Lee los avisos simulados de correo, WhatsApp y paquetería una vez al día.
            Mueve la etapa y la fecha estimada; nunca la fecha comprometida.
          </p>
          {puedeActualizar && operable ? (
            <Button
              variant="outline"
              disabled={buscar.pendiente}
              onClick={() => void buscar.ejecutar(undefined)}
            >
              <RefreshCw /> Buscar actualizaciones
            </Button>
          ) : null}
        </div>
      </SectionCard>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(f) => f.orden.id}
            filaActivaId={abiertoId}
            onFilaClick={(f) => setSeleccionId(f.orden.id)}
            exportar={{ nombreArchivo: "pedidos-y-backorder" }}
            ocultarEnMovil={["proveedor", "eta", "destino", "fuente"]}
            vacio={
              <EmptyState
                icono={Radar}
                titulo="Sin pedidos abiertos"
                descripcion="Las órdenes emitidas o recibidas en parte aparecen aquí con su seguimiento."
              />
            }
          />
          <SectionCard titulo="Actividad reciente">
            <div className="space-y-4">
              {actividad.length > 0 ? (
                <Timeline
                  eventos={actividad.map((entrada) => ({
                    id: entrada.id,
                    titulo: `${entrada.folio} · ${
                      entrada.evento.etapa
                        ? ETIQUETA_ETAPA_PEDIDO[entrada.evento.etapa]
                        : "Aviso"
                    }`,
                    detalle: `${entrada.evento.texto} ${ETIQUETA_FUENTE_AVISO[entrada.evento.fuente]} · ${formatMomento(entrada.evento.momento)}`,
                    tono: entrada.evento.etapa
                      ? TONO_ETAPA_PEDIDO[entrada.evento.etapa]
                      : "neutro",
                  }))}
                />
              ) : (
                <p className="text-sm text-texto-secundario">Sin avisos todavía.</p>
              )}
              <p className="border-t border-borde pt-3 text-xs text-texto-secundario">
                Compras valida antes de cambiar una fecha comprometida: el cambio pide
                motivo y queda en la bitácora.
              </p>
            </div>
          </SectionCard>
        </div>
      )}

      {seleccionada ? <PanelPedido fila={seleccionada} onCerrar={cerrar} /> : null}
    </>
  );
}
