"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileDiff, PackageX } from "lucide-react";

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
  StatusChip,
} from "@/components/shared";
import { repoProveedores } from "@/modulos/catalogos";
import { repoOrdenesCompra, repoRecepciones } from "@/modulos/compras";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { sumar } from "@/nucleo/dinero";

import { repoFacturasSat } from "../datos/repositorios";
import { repoDocumentosDeProveedor } from "../datos/repositorios-discrepancias";
import {
  ETIQUETA_ESTATUS,
  FILTROS_ESTATUS,
  TONO_ESTATUS,
  conteoPorEstatus,
  filasDeDiscrepancias,
  filtrarPorEstatus,
  type FilaDiscrepancia,
  type FiltroEstatus,
} from "./agregados";
import { PanelOrden } from "./panel-orden";

const ETIQUETA_FILTRO: Record<FiltroEstatus, string> = {
  TODAS: "Todas",
  ...ETIQUETA_ESTATUS,
};

/**
 * Discrepancias de facturas (captura p11-2): lo recibido de cada orden de
 * compra contra lo que el proveedor facturó, menos sus notas de crédito.
 * Lee compras: con Compras apagado muestra un aviso en vez de la tabla.
 * `idInicial` abre el panel de `/finanzas/discrepancias?id=<ordenId>`.
 */
export function PantallaDiscrepancias({ idInicial }: { idInicial?: string }) {
  const comprasActivo = useModuloActivo("compras");

  return (
    <>
      <PageHeader
        titulo="Discrepancias de facturas"
        descripcion="Lo que se recibió de cada orden de compra contra lo que facturó el proveedor, menos sus notas de crédito."
      />
      {comprasActivo ? (
        <TablaDiscrepancias idInicial={idInicial} />
      ) : (
        <EmptyState
          icono={PackageX}
          titulo="Discrepancias necesita Compras"
          descripcion="Prende la solución de Compras en el Catálogo de soluciones para comparar lo recibido contra lo facturado."
        />
      )}
    </>
  );
}

function TablaDiscrepancias({ idInicial }: { idInicial?: string }) {
  const ordenes = useLista(repoOrdenesCompra);
  const recepciones = useLista(repoRecepciones);
  const documentos = useLista(repoDocumentosDeProveedor);
  const proveedores = useLista(repoProveedores);
  const facturas = useLista(repoFacturasSat);
  const clienteConsultas = useQueryClient();

  const [filtro, setFiltro] = useState<FiltroEstatus>("TODAS");
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    idInicial ? { id: idInicial, abierto: true } : null,
  );

  const consultas = [ordenes, recepciones, documentos, proveedores, facturas];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const todas = useMemo(
    () =>
      filasDeDiscrepancias(
        ordenes.datos,
        recepciones.datos,
        documentos.datos,
        new Map(proveedores.datos.map((proveedor) => [proveedor.id, proveedor.nombre])),
      ),
    [ordenes.datos, recepciones.datos, documentos.datos, proveedores.datos],
  );
  const filas = useMemo(() => filtrarPorEstatus(todas, filtro), [todas, filtro]);
  const conteo = conteoPorEstatus(todas);
  const pendientes = todas.filter((fila) => fila.estatus === "PENDIENTE");
  const deMas = sumar(
    pendientes.map((fila) => fila.resumen.discrepancia).filter((valor) => valor > 0),
  );
  const deMenos = sumar(
    pendientes.map((fila) => fila.resumen.discrepancia).filter((valor) => valor < 0),
  );
  const seleccionada = inspector
    ? todas.find((fila) => fila.orden.id === inspector.id)
    : undefined;

  const columnas: ColumnDef<FilaDiscrepancia>[] = [
    {
      id: "proveedor",
      header: "Proveedor",
      accessorFn: (fila) => fila.proveedor,
      cell: ({ row }) => (
        <span className="block max-w-56 truncate font-medium">
          {row.original.proveedor}
        </span>
      ),
    },
    {
      id: "orden",
      header: "Orden",
      accessorFn: (fila) => fila.orden.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.orden.folio}</span>
      ),
    },
    {
      id: "recepcion",
      header: "Fecha de recepción",
      accessorFn: (fila) => fila.ultimaRecepcion ?? "",
      cell: ({ row }) => (
        <span className="tabular-nums">
          {row.original.ultimaRecepcion ? formatFecha(row.original.ultimaRecepcion) : "—"}
        </span>
      ),
    },
    {
      id: "articulos",
      header: "Total de artículos",
      accessorFn: (fila) => fila.totalArticulos,
      cell: ({ row }) => <MoneyAmount valor={row.original.totalArticulos} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "facturado",
      header: "Total facturado",
      accessorFn: (fila) => fila.resumen.totalFacturado,
      cell: ({ row }) =>
        row.original.estatus === "SIN_DOCUMENTOS" ? (
          <span className="text-texto-secundario">—</span>
        ) : (
          <MoneyAmount valor={row.original.resumen.totalFacturado} />
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "discrepancia",
      header: "Discrepancia",
      accessorFn: (fila) => fila.resumen.discrepancia,
      cell: ({ row }) =>
        row.original.estatus === "SIN_DOCUMENTOS" ? (
          <span className="text-texto-secundario">—</span>
        ) : (
          <MoneyAmount
            valor={row.original.resumen.discrepancia}
            conSigno
            className={
              row.original.estatus === "PENDIENTE" ? "font-medium text-atencion" : ""
            }
          />
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (fila) => ETIQUETA_ESTATUS[fila.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS[row.original.estatus]}
          etiqueta={ETIQUETA_ESTATUS[row.original.estatus]}
        />
      ),
    },
  ];

  if (error) {
    return (
      <EstadoError
        error={error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }

  return (
    <>
      <KpiRow>
        <KpiCard
          etiqueta="Pendientes"
          valor={formatNumero(conteo.PENDIENTE)}
          subtexto="Órdenes con diferencia abierta"
          tono={conteo.PENDIENTE > 0 ? "alerta" : "neutro"}
          cargando={cargando}
          onClick={() => setFiltro(filtro === "PENDIENTE" ? "TODAS" : "PENDIENTE")}
          activo={filtro === "PENDIENTE"}
        />
        <KpiCard
          etiqueta="Facturado de más"
          valor={formatMonedaCompacta(deMas)}
          subtexto="Por pedir nota de crédito"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Facturado de menos"
          valor={formatMonedaCompacta(Math.abs(deMenos))}
          subtexto="Falta que el proveedor facture"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Sin documentos"
          valor={formatNumero(conteo.SIN_DOCUMENTOS)}
          subtexto="Recibidas sin factura ligada"
          cargando={cargando}
          onClick={() =>
            setFiltro(filtro === "SIN_DOCUMENTOS" ? "TODAS" : "SIN_DOCUMENTOS")
          }
          activo={filtro === "SIN_DOCUMENTOS"}
        />
      </KpiRow>

      <div className="flex flex-col gap-3">
        <BarraFiltros
          onLimpiar={filtro !== "TODAS" ? () => setFiltro("TODAS") : undefined}
        >
          <PillsFiltro<FiltroEstatus>
            etiqueta="Estatus"
            valor={filtro}
            onChange={setFiltro}
            opciones={FILTROS_ESTATUS.map((valor) => ({
              valor,
              etiqueta: ETIQUETA_FILTRO[valor],
              conteo: conteo[valor],
            }))}
          />
        </BarraFiltros>
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={cargando}
          tamanoPagina={10}
          idDeFila={(fila) => fila.orden.id}
          onFilaClick={(fila) => setInspector({ id: fila.orden.id, abierto: true })}
          filaActivaId={inspector?.abierto ? inspector.id : undefined}
          busqueda={{ marcador: "Buscar por proveedor u orden" }}
          exportar={{ nombreArchivo: "discrepancias-de-facturas" }}
          filtrosActivos={filtro !== "TODAS"}
          onLimpiarFiltros={() => setFiltro("TODAS")}
          ocultarEnMovil={["orden", "articulos"]}
          vacio={
            <EmptyState
              icono={FileDiff}
              titulo="Aún no hay órdenes recibidas"
              descripcion="Cuando Compras reciba mercancía, aquí se compara contra la factura del proveedor."
            />
          }
        />
      </div>

      <PanelOrden
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        fila={seleccionada}
        facturas={facturas.datos}
        documentos={documentos.datos}
        proveedor={proveedores.datos.find(
          (proveedor) => proveedor.id === seleccionada?.orden.proveedorId,
        )}
      />
    </>
  );
}
