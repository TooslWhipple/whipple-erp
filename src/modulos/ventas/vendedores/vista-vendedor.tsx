"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Users } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaBarras,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";
import type { Cliente } from "@/modulos/catalogos";
import { anioDe } from "@/nucleo/fechas";
import { formatMesAnio, formatMonedaCompacta, formatPorcentaje } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  facturacionYPedidosPorCliente,
  ventaMensualContraMeta,
  ventasPorAnio,
  ventasPorTrimestre,
  type FilaVentaContraMeta,
} from "../dominio/reportes";
import type {
  FacturaVenta,
  MetaVendedor,
  Pedido,
  VentaHistorica,
} from "../dominio/tipos";
import { metaDe, ritmoDeVendedor } from "./agregados";
import { TarjetaRitmo } from "./tarjeta-ritmo";
import { Variacion, columnasPorCliente } from "./vista-equipo";

type FilaAnual = ReturnType<typeof ventasPorAnio>[number];

/**
 * Vista de un vendedor: venta del mes contra su meta, venta por mes del año,
 * trimestres, histórico anual con semestres y sus clientes.
 */
export function VistaVendedor({
  vendedorId,
  nombre,
  esPropia,
  facturas,
  historicas,
  pedidos,
  metas,
  clientes,
  hoy,
}: {
  vendedorId: string;
  nombre: string;
  /** La vista es del usuario de la sesión ("Tu venta"). */
  esPropia: boolean;
  facturas: readonly FacturaVenta[];
  historicas: readonly VentaHistorica[];
  pedidos: readonly Pedido[];
  metas: readonly MetaVendedor[];
  clientes: readonly Cliente[];
  hoy: FechaISO;
}) {
  const anio = anioDe(hoy);
  const propias = useMemo(
    () => ({
      facturas: facturas.filter((f) => f.vendedorId === vendedorId),
      historicas: historicas.filter((h) => h.vendedorId === vendedorId),
      pedidos: pedidos.filter((p) => p.vendedorId === vendedorId),
    }),
    [facturas, historicas, pedidos, vendedorId],
  );
  const nombreCliente = useMemo(
    () => new Map(clientes.map((c) => [c.id, c.nombre])),
    [clientes],
  );
  const meta = metaDe(metas, vendedorId, anio);
  const meses = ventaMensualContraMeta(
    propias.facturas,
    propias.historicas,
    meta ?? 0,
    anio,
  );
  const mesActual = meses[Number(hoy.slice(5, 7)) - 1];
  const trimestres = ventasPorTrimestre(propias.facturas, propias.historicas, anio);
  const anuales = ventasPorAnio(propias.facturas, propias.historicas, [
    anio - 2,
    anio - 1,
    anio,
  ]);
  const porCliente = facturacionYPedidosPorCliente(
    propias.facturas,
    propias.pedidos,
    propias.historicas,
    `${anio}-01-01`,
    hoy,
  );

  const columnasMes: ColumnDef<FilaVentaContraMeta>[] = [
    {
      id: "mes",
      header: "Mes",
      accessorFn: (f) => formatMesAnio(f.mes),
    },
    {
      id: "meta",
      header: "Meta",
      accessorFn: (f) => f.meta,
      cell: ({ row }) =>
        meta === undefined ? (
          <span className="text-texto-terciario">Sin meta</span>
        ) : (
          <MoneyAmount valor={row.original.meta} />
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "actual",
      header: "Venta",
      accessorFn: (f) => f.actual,
      cell: ({ row }) => <MoneyAmount valor={row.original.actual} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "variacionMeta",
      header: "Contra meta",
      accessorFn: (f) => f.variacionMeta,
      cell: ({ row }) =>
        meta === undefined ? (
          <span className="text-texto-terciario">—</span>
        ) : (
          <Variacion valor={row.original.variacionMeta} />
        ),
      meta: { alinear: "derecha", valorCsv: (f) => formatPorcentaje(f.variacionMeta, 1) },
    },
    {
      id: "anterior",
      header: `${anio - 1}`,
      accessorFn: (f) => f.anterior,
      cell: ({ row }) => <MoneyAmount valor={row.original.anterior} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "variacionAnterior",
      header: "Contra año anterior",
      accessorFn: (f) => f.variacionAnterior,
      cell: ({ row }) => <Variacion valor={row.original.variacionAnterior} />,
      meta: {
        alinear: "derecha",
        valorCsv: (f) => formatPorcentaje(f.variacionAnterior, 1),
      },
    },
  ];

  const columnasAnio: ColumnDef<FilaAnual>[] = [
    { id: "anio", header: "Año", accessorFn: (f) => String(f.anio) },
    {
      id: "primero",
      header: "Primer semestre",
      accessorFn: (f) => f.primerSemestre,
      cell: ({ row }) => <MoneyAmount valor={row.original.primerSemestre} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "segundo",
      header: "Segundo semestre",
      accessorFn: (f) => f.segundoSemestre,
      cell: ({ row }) => <MoneyAmount valor={row.original.segundoSemestre} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (f) => f.total,
      cell: ({ row }) => (
        <MoneyAmount valor={row.original.total} className="font-medium" />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "variacion",
      header: "Contra año anterior",
      accessorFn: (f) => f.variacion,
      cell: ({ row }) => <Variacion valor={row.original.variacion} />,
      meta: { alinear: "derecha", valorCsv: (f) => formatPorcentaje(f.variacion, 1) },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <TarjetaRitmo
          titulo={esPropia ? "Tu venta del mes" : `Venta del mes de ${nombre}`}
          venta={mesActual.actual}
          meta={meta}
          ritmo={ritmoDeVendedor(mesActual.actual, meta)}
        />
        <SectionCard titulo={`Venta por mes, ${anio} contra ${anio - 1}`}>
          <GraficaBarras
            datos={meses.map((m) => ({
              mes: formatMesAnio(m.mes),
              actual: m.actual,
              anterior: m.anterior,
            }))}
            claveX="mes"
            series={[
              { clave: "actual", etiqueta: String(anio), tono: "serie1" },
              { clave: "anterior", etiqueta: String(anio - 1), tono: "serie6" },
            ]}
            formatoValor={formatMonedaCompacta}
            etiqueta={`Venta mensual de ${nombre} en ${anio} y ${anio - 1}`}
          />
        </SectionCard>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          Venta por mes de {anio}
        </h2>
        <DataTable
          columnas={columnasMes}
          datos={meses}
          idDeFila={(f) => f.mes}
          exportar={{ nombreArchivo: `venta-mensual-${anio}` }}
          tamanoPagina={20}
          ocultarEnMovil={["anterior", "variacionAnterior"]}
        />
      </section>

      <SectionCard titulo={`Ventas por trimestre, ${anio}`}>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {trimestres.map((t) => (
            <div key={t.trimestre} className="space-y-1">
              <dt className="text-xs font-medium text-texto-secundario">
                Trimestre {t.trimestre}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">
                {formatMonedaCompacta(t.actual)}
              </dd>
              <dd className="flex items-center gap-2 text-xs text-texto-secundario">
                <Variacion valor={t.variacion} />
                <span>vs. {formatMonedaCompacta(t.anterior)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          Histórico anual
        </h2>
        <DataTable
          columnas={columnasAnio}
          datos={anuales}
          idDeFila={(f) => String(f.anio)}
          tamanoPagina={10}
          ocultarEnMovil={["primero", "segundo"]}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-texto">
          {esPropia ? "Tus clientes" : `Clientes de ${nombre}`} en {anio}
        </h2>
        <DataTable
          columnas={columnasPorCliente(nombreCliente)}
          datos={porCliente}
          idDeFila={(f) => f.clienteId}
          busqueda={{ marcador: "Buscar cliente" }}
          exportar={{ nombreArchivo: "clientes-del-vendedor" }}
          tamanoPagina={10}
          ocultarEnMovil={["facturas", "trimestral"]}
          vacio={
            <EmptyState
              icono={Users}
              titulo="Sin facturación en el año"
              descripcion="Aquí aparecerán tus clientes conforme se facturen sus pedidos."
            />
          }
        />
      </section>
    </div>
  );
}
