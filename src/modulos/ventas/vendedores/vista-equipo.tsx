"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDownRight, ArrowUpRight, Users } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaLineas,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
  type TonoSerie,
} from "@/components/shared";
import type { Cliente } from "@/modulos/catalogos";
import { anioDe } from "@/nucleo/fechas";
import {
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { Usuario } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

import {
  clientesPrincipales,
  facturacionYPedidosPorCliente,
  pedidosSinFacturar,
  vendedoresDeSucursal,
  type FacturacionDeCliente,
} from "../dominio/reportes";
import type {
  FacturaVenta,
  MetaVendedor,
  Pedido,
  VentaHistorica,
} from "../dominio/tipos";
import {
  deltaDe,
  kpisEquipo,
  periodosDelMes,
  ritmoDelEquipo,
  serieMensualPorVendedor,
  tablaDesempeno,
  type FilaDesempeno,
} from "./agregados";
import { TarjetaRitmo } from "./tarjeta-ritmo";

const TONOS: readonly TonoSerie[] = [
  "serie1",
  "serie2",
  "serie3",
  "serie4",
  "serie5",
  "serie6",
];
const CONTRA_MES = "vs. mes anterior";

/** Variación con flecha y texto, para celdas de tabla. */
export function Variacion({ valor }: { valor: number }) {
  if (valor === 0) {
    return <span className="text-texto-terciario tabular-nums">0%</span>;
  }
  const Flecha = valor < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 tabular-nums",
        valor < 0 ? "text-peligro" : "text-exito",
      )}
    >
      <Flecha aria-hidden className="size-3.5" />
      {formatPorcentaje(Math.abs(valor), 1)}
    </span>
  );
}

/** Ritmo contra meta en una celda: "Sin meta" si no hay. */
function CeldaRitmo({ ritmo }: { ritmo: number | null }) {
  return ritmo === null ? (
    <span className="text-texto-terciario">Sin meta</span>
  ) : (
    <Variacion valor={ritmo} />
  );
}

/** Columnas de facturación y pedidos por cliente; las comparte la vista de un vendedor. */
export function columnasPorCliente(
  nombreCliente: ReadonlyMap<string, string>,
): ColumnDef<FacturacionDeCliente>[] {
  return [
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (f) => nombreCliente.get(f.clienteId) ?? f.clienteId,
      cell: ({ getValue }) => (
        <span className="block truncate font-medium text-texto">
          {getValue<string>()}
        </span>
      ),
    },
    {
      id: "facturado",
      header: "Facturado",
      accessorFn: (f) => f.facturado,
      cell: ({ row }) => <MoneyAmount valor={row.original.facturado} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "facturas",
      header: "Facturas",
      accessorFn: (f) => f.facturas,
      meta: { alinear: "derecha" },
    },
    {
      id: "pedidos",
      header: "Pedidos",
      accessorFn: (f) => f.pedidos,
      cell: ({ row }) => <MoneyAmount valor={row.original.pedidos} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "mensual",
      header: "Var. mensual",
      accessorFn: (f) => f.variacionMensual,
      cell: ({ row }) => <Variacion valor={row.original.variacionMensual} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "trimestral",
      header: "Var. trimestral",
      accessorFn: (f) => f.variacionTrimestral,
      cell: ({ row }) => <Variacion valor={row.original.variacionTrimestral} />,
      meta: { alinear: "derecha" },
    },
  ];
}

/** Vista del equipo: indicadores, ritmo contra meta, gráfica, desempeño y clientes. */
export function VistaEquipo({
  facturas,
  historicas,
  pedidos,
  metas,
  usuarios,
  clientes,
  sucursalActivaId,
  hoy,
  onAbrirVendedor,
}: {
  facturas: readonly FacturaVenta[];
  historicas: readonly VentaHistorica[];
  pedidos: readonly Pedido[];
  metas: readonly MetaVendedor[];
  usuarios: readonly Usuario[];
  clientes: readonly Cliente[];
  sucursalActivaId: string | null;
  hoy: FechaISO;
  onAbrirVendedor: (vendedorId: string) => void;
}) {
  const anio = anioDe(hoy);
  const inicioDelAnio = `${anio}-01-01`;
  const vendedores = useMemo(
    () => vendedoresDeSucursal(usuarios, sucursalActivaId),
    [usuarios, sucursalActivaId],
  );
  const nombreCliente = useMemo(
    () => new Map(clientes.map((c) => [c.id, c.nombre])),
    [clientes],
  );
  const kpis = kpisEquipo(facturas, historicas, hoy);
  const ritmo = ritmoDelEquipo(
    facturas,
    historicas,
    metas,
    usuarios,
    hoy,
    sucursalActivaId,
  );
  const desempeno = tablaDesempeno(
    facturas,
    historicas,
    metas,
    vendedores,
    periodosDelMes(hoy).actual,
  );
  const serie = serieMensualPorVendedor(facturas, historicas, vendedores, anio);
  const principales = clientesPrincipales(facturas, historicas, inicioDelAnio, hoy);
  const atrasados = pedidosSinFacturar(pedidos, hoy).slice(0, 5);
  const porCliente = facturacionYPedidosPorCliente(
    facturas,
    pedidos,
    historicas,
    inicioDelAnio,
    hoy,
  );
  const nombreVendedor = new Map(usuarios.map((u) => [u.id, u.nombre]));

  const columnasDesempeno: ColumnDef<FilaDesempeno>[] = [
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (f) => f.nombre,
      cell: ({ row }) => (
        <span className="block truncate font-medium text-texto">
          {row.original.nombre}
        </span>
      ),
    },
    {
      id: "venta",
      header: "Venta del mes",
      accessorFn: (f) => f.venta,
      cell: ({ row }) => <MoneyAmount valor={row.original.venta} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "meta",
      header: "Meta",
      accessorFn: (f) => f.meta ?? 0,
      cell: ({ row }) =>
        row.original.meta === undefined ? (
          <span className="text-texto-terciario">Sin meta</span>
        ) : (
          <MoneyAmount valor={row.original.meta} />
        ),
      meta: { alinear: "derecha", valorCsv: (f) => f.meta ?? "" },
    },
    {
      id: "ritmo",
      header: "Ritmo",
      accessorFn: (f) => f.ritmo ?? Number.NEGATIVE_INFINITY,
      cell: ({ row }) => <CeldaRitmo ritmo={row.original.ritmo} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => (f.ritmo === null ? "Sin meta" : formatPorcentaje(f.ritmo, 1)),
      },
    },
    {
      id: "facturas",
      header: "Facturas",
      accessorFn: (f) => f.facturas,
      meta: { alinear: "derecha" },
    },
    {
      id: "ticket",
      header: "Ticket promedio",
      accessorFn: (f) => f.ticket,
      cell: ({ row }) => <MoneyAmount valor={row.original.ticket} />,
      meta: { alinear: "derecha" },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <KpiRow>
        <KpiCard
          etiqueta="Ventas del mes"
          valor={formatMonedaCompacta(kpis.ventas.actual)}
          delta={deltaDe(kpis.ventas.variacion, CONTRA_MES)}
        />
        <KpiCard
          etiqueta="Vendedores con venta"
          valor={formatNumero(kpis.vendedoresConVenta.actual)}
          delta={deltaDe(kpis.vendedoresConVenta.variacion, CONTRA_MES)}
        />
        <KpiCard
          etiqueta="Clientes atendidos"
          valor={formatNumero(kpis.clientesAtendidos.actual)}
          delta={deltaDe(kpis.clientesAtendidos.variacion, CONTRA_MES)}
        />
        <KpiCard
          etiqueta="Ticket promedio"
          valor={formatMonedaCompacta(kpis.ticketPromedio.actual)}
          delta={deltaDe(kpis.ticketPromedio.variacion, CONTRA_MES)}
        />
      </KpiRow>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <TarjetaRitmo
          titulo="Ritmo del equipo"
          venta={ritmo.venta}
          meta={ritmo.meta}
          ritmo={ritmo.ritmo}
        />
        <SectionCard titulo={`Ventas mensuales por vendedor, ${anio}`}>
          {vendedores.length === 0 ? (
            <EmptyState
              icono={Users}
              titulo="No hay vendedores activos en esta sucursal"
              descripcion="Marca a un usuario como vendedor en Administración para ver su venta."
            />
          ) : (
            <GraficaLineas
              datos={serie}
              claveX="mes"
              series={vendedores.map((v, i) => ({
                clave: v.id,
                etiqueta: v.nombre,
                tono: TONOS[i % TONOS.length],
              }))}
              formatoValor={formatMonedaCompacta}
              etiqueta="Venta mensual de cada vendedor en el año"
            />
          )}
        </SectionCard>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          Desempeño del mes
        </h2>
        <DataTable
          columnas={columnasDesempeno}
          datos={desempeno}
          idDeFila={(f) => f.vendedorId}
          onFilaClick={(f) => onAbrirVendedor(f.vendedorId)}
          exportar={{ nombreArchivo: "desempeno-vendedores" }}
          tamanoPagina={10}
          ocultarEnMovil={["facturas", "ticket"]}
          vacio={
            <EmptyState
              icono={Users}
              titulo="No hay vendedores activos"
              descripcion="Marca a un usuario como vendedor en Administración para medir su desempeño."
            />
          }
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard titulo={`Clientes principales de ${anio}`}>
          {principales.length === 0 ? (
            <p className="text-sm text-texto-secundario">Sin ventas en el año.</p>
          ) : (
            <ol className="divide-y divide-borde text-sm">
              {principales.map((cliente, i) => (
                <li key={cliente.clienteId} className="flex items-baseline gap-3 py-2">
                  <span className="w-4 text-texto-terciario tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {nombreCliente.get(cliente.clienteId) ?? cliente.clienteId}
                  </span>
                  <span className="text-xs text-texto-secundario tabular-nums">
                    {formatNumero(cliente.facturas)} facturas
                  </span>
                  <MoneyAmount valor={cliente.total} className="font-medium" />
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
        <SectionCard titulo="Pedidos sin facturar más antiguos">
          {atrasados.length === 0 ? (
            <p className="text-sm text-texto-secundario">No hay pedidos abiertos.</p>
          ) : (
            <ol className="divide-y divide-borde text-sm">
              {atrasados.map((pedido) => (
                <li key={pedido.pedidoId} className="flex items-baseline gap-3 py-2">
                  <span className="font-mono text-xs">{pedido.folio}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {nombreCliente.get(pedido.clienteId) ?? pedido.clienteId}
                    <span className="text-texto-secundario">
                      {" "}
                      · {nombreVendedor.get(pedido.vendedorId) ?? ""}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      pedido.diasAbierto > 30 ? "text-atencion" : "text-texto-secundario",
                    )}
                  >
                    {formatNumero(pedido.diasAbierto)} días
                  </span>
                  <span className="tabular-nums" title={formatMoneda(pedido.total)}>
                    {formatMonedaCompacta(pedido.total)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          Facturación y pedidos por cliente en {anio}
        </h2>
        <DataTable
          columnas={columnasPorCliente(nombreCliente)}
          datos={porCliente}
          idDeFila={(f) => f.clienteId}
          busqueda={{ marcador: "Buscar cliente" }}
          exportar={{ nombreArchivo: "facturacion-por-cliente" }}
          tamanoPagina={10}
          ocultarEnMovil={["facturas", "trimestral"]}
          vacio={
            <EmptyState
              icono={Users}
              titulo="Sin facturación en el año"
              descripcion="Aquí aparecerán los clientes conforme se facturen sus pedidos."
            />
          }
        />
      </section>
    </div>
  );
}
