"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSearch, Receipt, Wallet } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PillsFiltro,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import {
  ETIQUETA_ESTADO_CUENTA,
  ETIQUETA_METODO_PAGO,
  ETIQUETA_TIPO_DOCUMENTO,
  TONO_ESTADO_CUENTA,
  TONO_ESTADO_DISCREPANCIA,
} from "@/modulos/finanzas";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";

import { MarcoDelPortal } from "../comun/piezas";
import { usePortal } from "../comun/use-portal";
import { ETIQUETA_FACTURACION } from "../dominio/facturas";
import type { FacturacionDePedido, FilaDeCobro, FilaDeFactura } from "../dominio/tipos";

type FiltroFacturas = "TODAS" | "PENDIENTES" | "VENCIDAS" | "PAGADAS";

const FILTROS: readonly { valor: FiltroFacturas; etiqueta: string }[] = [
  { valor: "TODAS", etiqueta: "Todas" },
  { valor: "PENDIENTES", etiqueta: "Pendientes" },
  { valor: "VENCIDAS", etiqueta: "Vencidas" },
  { valor: "PAGADAS", etiqueta: "Pagadas" },
];

function filtrarFacturas(
  facturas: readonly FilaDeFactura[],
  filtro: FiltroFacturas,
): FilaDeFactura[] {
  switch (filtro) {
    case "PENDIENTES":
      return facturas.filter((f) => f.estado === "PENDIENTE" || f.estado === "PARCIAL");
    case "VENCIDAS":
      return facturas.filter((f) => f.estado === "VENCIDA");
    case "PAGADAS":
      return facturas.filter((f) => f.estado === "PAGADA");
    default:
      return [...facturas];
  }
}

const COLUMNAS_FACTURAS: ColumnDef<FilaDeFactura>[] = [
  {
    id: "folio",
    header: "Folio",
    accessorFn: (f) => f.folio,
    cell: ({ getValue }) => (
      <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
    ),
  },
  {
    id: "orden",
    header: "Pedido",
    accessorFn: (f) => f.folioOrden ?? "",
    cell: ({ getValue }) =>
      getValue<string>() ? (
        <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
  },
  {
    id: "emision",
    header: "Emisión",
    accessorFn: (f) => f.fechaEmision,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFecha(getValue<string>())}
      </span>
    ),
  },
  {
    id: "vencimiento",
    header: "Vencimiento",
    accessorFn: (f) => f.fechaVencimiento ?? "",
    cell: ({ getValue }) =>
      getValue<string>() ? (
        <span className="whitespace-nowrap tabular-nums">
          {formatFecha(getValue<string>())}
        </span>
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
  },
  {
    id: "total",
    header: "Total",
    accessorFn: (f) => f.total,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  },
  {
    id: "pagado",
    header: "Pagado",
    accessorFn: (f) => f.pagado,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  },
  {
    id: "saldo",
    header: "Saldo",
    accessorFn: (f) => f.saldo,
    cell: ({ getValue }) => (
      <MoneyAmount valor={getValue<number>()} className="font-medium" />
    ),
    meta: { alinear: "derecha" },
  },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (f) => ETIQUETA_ESTADO_CUENTA[f.estado],
    cell: ({ row }) => (
      <StatusChip
        tono={TONO_ESTADO_CUENTA[row.original.estado]}
        etiqueta={ETIQUETA_ESTADO_CUENTA[row.original.estado]}
      />
    ),
  },
];

const COLUMNAS_COBROS: ColumnDef<FilaDeCobro>[] = [
  {
    id: "fecha",
    header: "Fecha",
    accessorFn: (c) => c.fecha,
    cell: ({ getValue }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFecha(getValue<string>())}
      </span>
    ),
  },
  {
    id: "factura",
    header: "Factura",
    accessorFn: (c) => c.folioFactura,
    cell: ({ getValue }) => (
      <span className="font-mono text-xs whitespace-nowrap">{getValue<string>()}</span>
    ),
  },
  {
    id: "metodo",
    header: "Método",
    accessorFn: (c) => ETIQUETA_METODO_PAGO[c.metodo],
  },
  {
    id: "referencia",
    header: "Referencia",
    accessorFn: (c) => c.referencia ?? "",
    cell: ({ getValue }) =>
      getValue<string>() ? (
        <span className="font-mono text-xs">{getValue<string>()}</span>
      ) : (
        <span className="text-texto-terciario">—</span>
      ),
  },
  {
    id: "monto",
    header: "Monto",
    accessorFn: (c) => c.monto,
    cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
    meta: { alinear: "derecha" },
  },
];

/**
 * Facturas del proveedor (decisión 12): sus cuentas por pagar con estado,
 * pagado y saldo, los pagos que le hicimos y, con `discrepancias-de-facturas`
 * prendida, lo facturado contra lo recibido de cada pedido con sus documentos.
 */
export function FacturasDelPortal() {
  const portal = usePortal();
  const [filtro, setFiltro] = useState<FiltroFacturas>("TODAS");

  return (
    <MarcoDelPortal
      portal={portal}
      titulo="Facturas"
      descripcion="Tus facturas con su saldo, los pagos que te hicimos y la conciliación de tus pedidos."
      conteo={(datos) => datos.facturas.length}
    >
      {(datos) => (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Por cobrar"
              valor={formatMoneda(datos.inicio.cobrosPendientes)}
            />
            <KpiCard
              etiqueta="Facturas vencidas"
              valor={formatNumero(filtrarFacturas(datos.facturas, "VENCIDAS").length)}
              tono={
                filtrarFacturas(datos.facturas, "VENCIDAS").length > 0
                  ? "alerta"
                  : "neutro"
              }
            />
            <KpiCard
              etiqueta="Pagos recibidos"
              valor={formatMoneda(datos.estadoDeCuenta.pagado)}
              subtexto={`${formatNumero(datos.cobros.length)} pagos`}
            />
          </KpiRow>
          <div className="flex flex-col gap-3">
            <BarraFiltros>
              <PillsFiltro<FiltroFacturas>
                etiqueta="Estado"
                valor={filtro}
                onChange={setFiltro}
                opciones={FILTROS.map((opcion) => ({
                  ...opcion,
                  conteo: filtrarFacturas(datos.facturas, opcion.valor).length,
                }))}
              />
            </BarraFiltros>
            <DataTable
              columnas={COLUMNAS_FACTURAS}
              datos={filtrarFacturas(datos.facturas, filtro)}
              idDeFila={(f) => f.id}
              busqueda={{ marcador: "Buscar por folio o pedido" }}
              exportar={{ nombreArchivo: "mis-facturas" }}
              filtrosActivos={filtro !== "TODAS"}
              onLimpiarFiltros={() => setFiltro("TODAS")}
              ocultarEnMovil={["orden", "emision", "pagado"]}
              vacio={
                <EmptyState
                  icono={Receipt}
                  titulo="Sin facturas"
                  descripcion="Cuando Finanzas registre tus facturas, aparecen aquí con su saldo."
                />
              }
            />
          </div>

          <SectionCard titulo="Pagos recibidos" sinPadding>
            <DataTable
              columnas={COLUMNAS_COBROS}
              datos={datos.cobros}
              idDeFila={(c) => c.id}
              exportar={{ nombreArchivo: "mis-pagos-recibidos" }}
              ocultarEnMovil={["referencia"]}
              vacio={
                <EmptyState
                  icono={Wallet}
                  titulo="Sin pagos todavía"
                  descripcion="Los pagos que te hagamos aparecen aquí."
                />
              }
            />
          </SectionCard>

          {portal.soluciones.discrepanciasDeFacturas && datos.facturacion ? (
            <SectionCard titulo="Facturación por pedido">
              <FacturacionPorPedido facturacion={datos.facturacion} />
            </SectionCard>
          ) : null}
        </>
      )}
    </MarcoDelPortal>
  );
}

function FacturacionPorPedido({
  facturacion,
}: {
  facturacion: readonly FacturacionDePedido[];
}) {
  if (facturacion.length === 0) {
    return (
      <EmptyState
        icono={FileSearch}
        titulo="Finanzas aún no registra documentos de tus pedidos"
        descripcion="Cuando Finanzas ligue tus facturas y notas de crédito a un pedido, verás aquí lo facturado contra lo recibido."
      />
    );
  }
  return (
    <ul className="divide-y divide-borde">
      {facturacion.map((pedido) => (
        <li key={pedido.ordenId} className="space-y-2 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs text-texto">{pedido.folio}</span>
            <StatusChip
              tono={TONO_ESTADO_DISCREPANCIA[pedido.estado]}
              etiqueta={ETIQUETA_FACTURACION[pedido.estado]}
            />
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-texto-secundario">Facturado</dt>
              <dd>
                <MoneyAmount valor={pedido.facturado} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-texto-secundario">Notas de crédito</dt>
              <dd>
                <MoneyAmount valor={pedido.notasDeCredito} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-texto-secundario">Recibido</dt>
              <dd>
                <MoneyAmount valor={pedido.recibido} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-texto-secundario">Diferencia</dt>
              <dd className={pedido.estado === "PENDIENTE" ? "text-peligro" : ""}>
                <MoneyAmount valor={pedido.diferencia} />
              </dd>
            </div>
          </dl>
          <ul className="space-y-0.5 text-xs text-texto-secundario">
            {pedido.documentos.map((documento) => (
              <li key={documento.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {ETIQUETA_TIPO_DOCUMENTO[documento.tipo]}{" "}
                  <span className="font-mono">{documento.folio}</span> ·{" "}
                  {formatFecha(documento.fecha)}
                </span>
                <MoneyAmount valor={documento.total} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
