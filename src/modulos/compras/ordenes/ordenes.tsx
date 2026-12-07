"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileCheck, Plus } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoProveedores } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_ORDEN,
  TONO_ESTADO_ORDEN,
  estadoDeOrden,
  totalesDeOrden,
} from "../dominio/compras";
import type { OrdenCompra } from "../dominio/tipos";
import { repoOrdenesCompra } from "../datos/repositorios";
import {
  PESTANAS_ORDEN,
  avanceDeRecepcion,
  conteoPorEstado,
  filtrarOrdenes,
  kpisOrdenes,
  type FiltroEstadoOrden,
} from "./agregados";
import { DialogoOrden } from "./dialogo-orden";

interface FilaOrden {
  orden: OrdenCompra;
  proveedor: string;
  proyecto: string;
  total: number;
  avance: number;
}

/**
 * Órdenes de compra: lo pedido a proveedores, con su avance de recepción y si
 * ya tiene la factura del proveedor. El detalle abre en su propia ruta.
 */
export function PantallaOrdenes() {
  const ordenes = useLista(repoOrdenesCompra);
  const proveedores = useLista(repoProveedores);
  const proyectos = useLista(repoProyectos);
  const conProyectos = useModuloActivo("proyectos");
  const puedeCrear = usePermiso("compras.ordenes.crear");
  const clienteConsultas = useQueryClient();
  const router = useRouter();
  const fechaHoy = hoy();

  const [estado, setEstado] = useState<FiltroEstadoOrden>("TODAS");
  const [soloSinFactura, setSoloSinFactura] = useState(false);
  const [creando, setCreando] = useState(false);

  const consultas = [ordenes, proveedores, proyectos];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const filas = useMemo(() => {
    const nombres = new Map(proveedores.datos.map((p) => [p.id, p.nombre]));
    const porProyecto = new Map(proyectos.datos.map((p) => [p.id, p]));
    return filtrarOrdenes(ordenes.datos, { estado, soloSinFactura }).map(
      (orden): FilaOrden => {
        const proyecto = orden.proyectoId ? porProyecto.get(orden.proyectoId) : undefined;
        return {
          orden,
          proveedor: nombres.get(orden.proveedorId) ?? "Proveedor sin registro",
          proyecto: proyecto ? `${proyecto.clave} ${proyecto.nombre}` : "",
          total: totalesDeOrden(orden).total,
          avance: avanceDeRecepcion(orden),
        };
      },
    );
  }, [ordenes.datos, proveedores.datos, proyectos.datos, estado, soloSinFactura]);
  const kpis = kpisOrdenes(ordenes.datos, fechaHoy);
  const conteo = conteoPorEstado(ordenes.datos);
  const filtrando = estado !== "TODAS" || soloSinFactura;

  function limpiarFiltros() {
    setEstado("TODAS");
    setSoloSinFactura(false);
  }

  const columnas: ColumnDef<FilaOrden>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (fila) => fila.orden.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.orden.folio}</span>
      ),
    },
    {
      id: "proveedor",
      header: "Proveedor",
      accessorFn: (fila) => fila.proveedor,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium text-texto">
          {row.original.proveedor}
        </span>
      ),
    },
    ...(conProyectos
      ? [
          {
            id: "proyecto",
            header: "Proyecto",
            accessorFn: (fila: FilaOrden) => fila.proyecto,
            cell: ({ row }: { row: { original: FilaOrden } }) =>
              row.original.proyecto ? (
                <span className="block max-w-48 truncate">{row.original.proyecto}</span>
              ) : (
                <span className="text-texto-terciario">—</span>
              ),
          } satisfies ColumnDef<FilaOrden>,
        ]
      : []),
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (fila) => fila.orden.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.orden.fecha)}</span>
      ),
    },
    {
      id: "entrega",
      header: "Entrega",
      accessorFn: (fila) => fila.orden.fechaEntrega ?? "",
      cell: ({ row }) =>
        row.original.orden.fechaEntrega ? (
          <span className="tabular-nums">
            {formatFecha(row.original.orden.fechaEntrega)}
          </span>
        ) : (
          <span className="text-texto-terciario">—</span>
        ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (fila) => fila.total,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.total} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "avance",
      header: "Recepción",
      accessorFn: (fila) => fila.avance,
      cell: ({ row }) => (
        <div className="flex w-32 items-center gap-2">
          <BarraProgreso
            valor={row.original.avance}
            tono={row.original.avance >= 1 ? "verde" : "marca"}
            etiqueta={`Recibido ${formatPorcentaje(row.original.avance, 0)}`}
          />
          <span className="w-9 shrink-0 text-right text-xs text-texto-secundario tabular-nums">
            {formatPorcentaje(row.original.avance, 0)}
          </span>
        </div>
      ),
      meta: {
        etiquetaCsv: "Recepción (%)",
        valorCsv: (fila) => Math.round(fila.avance * 100),
      },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (fila) => ETIQUETA_ESTADO_ORDEN[estadoDeOrden(fila.orden)],
      cell: ({ row }) => {
        const estadoFila = estadoDeOrden(row.original.orden);
        return (
          <StatusChip
            tono={TONO_ESTADO_ORDEN[estadoFila]}
            etiqueta={ETIQUETA_ESTADO_ORDEN[estadoFila]}
          />
        );
      },
    },
    {
      id: "factura",
      header: "Factura",
      accessorFn: (fila) => (fila.orden.cuentaPorPagarId ? "Registrada" : "Pendiente"),
      cell: ({ row }) =>
        row.original.orden.cuentaPorPagarId ? (
          <span className="text-texto">Registrada</span>
        ) : (
          <span className="text-texto-terciario">Pendiente</span>
        ),
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCreando(true)}>
      <Plus aria-hidden />
      Nueva orden
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Órdenes de compra"
        conteo={ordenes.datos.length}
        descripcion="Lo pedido a proveedores: su recepción en almacén y la factura que llega a cuentas por pagar."
        acciones={
          <SoloConPermiso permiso="compras.ordenes.crear">{botonNueva}</SoloConPermiso>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Órdenes abiertas"
              valor={formatNumero(kpis.abiertas)}
              subtexto="Emitidas o recibidas en parte"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Importe por recibir"
              valor={formatMonedaCompacta(kpis.importePorRecibir)}
              subtexto="Sin IVA"
              tono={kpis.importePorRecibir > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Recibidas sin factura"
              valor={formatNumero(kpis.recibidasSinFactura)}
              subtexto="Falta registrar la factura del proveedor"
              tono={kpis.recibidasSinFactura > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => {
                setEstado("TODAS");
                setSoloSinFactura((actual) => !actual);
              }}
              activo={soloSinFactura}
            />
            <KpiCard
              etiqueta="Compras del mes"
              valor={formatMonedaCompacta(kpis.comprasDelMes)}
              subtexto="Con IVA, sin canceladas"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <BarraFiltros onLimpiar={filtrando ? limpiarFiltros : undefined}>
              <PillsFiltro<FiltroEstadoOrden>
                etiqueta="Estado"
                valor={estado}
                onChange={(nuevo) => {
                  setSoloSinFactura(false);
                  setEstado(nuevo);
                }}
                opciones={PESTANAS_ORDEN.map((valor) => ({
                  valor,
                  etiqueta: valor === "TODAS" ? "Todas" : ETIQUETA_ESTADO_ORDEN[valor],
                  conteo: conteo[valor],
                }))}
              />
            </BarraFiltros>
            <DataTable
              columnas={columnas}
              datos={filas}
              cargando={cargando}
              idDeFila={(fila) => fila.orden.id}
              busqueda={{ marcador: "Buscar por folio, proveedor o proyecto" }}
              exportar={{ nombreArchivo: "ordenes-de-compra" }}
              onFilaClick={(fila) => router.push(`/compras/ordenes/${fila.orden.id}`)}
              filtrosActivos={filtrando}
              onLimpiarFiltros={limpiarFiltros}
              ocultarEnMovil={["proyecto", "fecha", "entrega", "factura"]}
              vacio={
                <EmptyState
                  icono={FileCheck}
                  titulo="Todavía no hay órdenes de compra"
                  descripcion="Emite la primera directamente o genérala desde una requisición aprobada."
                  accion={puedeCrear ? botonNueva : undefined}
                />
              }
            />
          </div>
        </>
      )}

      <DialogoOrden abierto={creando} onAbiertoChange={setCreando} />
    </>
  );
}
