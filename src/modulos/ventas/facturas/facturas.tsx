"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ReceiptText } from "lucide-react";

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
import { buttonVariants } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import {
  ETIQUETA_ESTADO_CUENTA,
  TONO_ESTADO_CUENTA,
  repoCuentasPorCobrar,
} from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { FiltroVendedor, useAlcanceVentas } from "../comun/piezas";
import { repoFacturasVenta } from "../datos/repositorios";
import {
  ETIQUETA_ESTADO_FACTURA,
  TONO_ESTADO_FACTURA,
  cuentasPorFactura,
} from "../dominio/documentos";
import type { FacturaVenta } from "../dominio/tipos";
import { CUALQUIER_VENDEDOR } from "../dominio/visibilidad";
import {
  conteoPorEstado,
  estadoDeCobro,
  facturasVisibles,
  filtrarPorEstado,
  kpisDelMes,
  type FiltroEstadoFactura,
} from "./agregados";

/** Pantalla de Facturación: facturas emitidas con su estado de cobro e indicadores del mes. */
export function PantallaFacturas() {
  const router = useRouter();
  const facturas = useLista(repoFacturasVenta);
  const cuentas = useLista(repoCuentasPorCobrar);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeVerPedidos = usePermiso("ventas.pedidos.ver");
  const hoy = hoyReal();

  const [estado, setEstado] = useState<FiltroEstadoFactura>("TODAS");
  const [vendedorId, setVendedorId] = useState(CUALQUIER_VENDEDOR);

  const nombreUsuario = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );
  const nombreCliente = useMemo(
    () => new Map(clientes.datos.map((c) => [c.id, c.nombre])),
    [clientes.datos],
  );
  const vendedores = useMemo(
    () => usuarios.datos.filter((u) => u.esVendedor),
    [usuarios.datos],
  );
  const porFactura = useMemo(() => cuentasPorFactura(cuentas.datos), [cuentas.datos]);
  const alcance = useMemo(() => ({ usuarioId, verEquipo }), [usuarioId, verEquipo]);
  const visibles = useMemo(
    () => facturasVisibles(facturas.datos, alcance, vendedorId),
    [facturas.datos, alcance, vendedorId],
  );
  const filtradas = filtrarPorEstado(visibles, estado);
  const conteo = conteoPorEstado(visibles);
  const kpis = kpisDelMes(visibles, porFactura, hoy);
  const hayFiltros = estado !== "TODAS" || vendedorId !== CUALQUIER_VENDEDOR;

  const error = facturas.error ?? cuentas.error ?? clientes.error ?? usuarios.error;
  const cargando =
    facturas.cargando || cuentas.cargando || clientes.cargando || usuarios.cargando;

  function limpiarFiltros() {
    setEstado("TODAS");
    setVendedorId(CUALQUIER_VENDEDOR);
  }

  const columnas: ColumnDef<FacturaVenta>[] = [
    {
      id: "folio",
      header: "Serie y folio",
      accessorFn: (f) => f.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (f) => nombreCliente.get(f.clienteId) ?? "",
      cell: ({ getValue }) => (
        <span className="block truncate font-medium text-texto">
          {getValue<string>() || "Cliente no encontrado"}
        </span>
      ),
    },
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (f) => nombreUsuario.get(f.vendedorId) ?? "",
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (f) => f.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (f) => f.total,
      cell: ({ row }) => <MoneyAmount valor={row.original.total} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estado",
      header: "Factura",
      accessorFn: (f) => ETIQUETA_ESTADO_FACTURA[f.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_FACTURA[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_FACTURA[row.original.estado]}
        />
      ),
    },
    {
      id: "cobro",
      header: "Cobro",
      accessorFn: (f) => {
        const cobro = estadoDeCobro(f, porFactura, hoy);
        return cobro ? ETIQUETA_ESTADO_CUENTA[cobro] : "Sin cuenta";
      },
      cell: ({ row }) => {
        const cobro = estadoDeCobro(row.original, porFactura, hoy);
        return cobro ? (
          <StatusChip
            tono={TONO_ESTADO_CUENTA[cobro]}
            etiqueta={ETIQUETA_ESTADO_CUENTA[cobro]}
          />
        ) : (
          <span className="text-texto-terciario">Sin cuenta</span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Facturación"
        conteo={visibles.length}
        descripcion="Facturas emitidas desde pedidos, con el estado de cobro de su cuenta."
      />

      <KpiRow>
        <KpiCard
          etiqueta="Facturado del mes"
          valor={formatMonedaCompacta(kpis.facturado)}
          subtexto="total con IVA, sin canceladas"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Facturas del mes"
          valor={formatNumero(kpis.facturas)}
          subtexto="vigentes"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ticket promedio"
          valor={formatMonedaCompacta(kpis.ticketPromedio)}
          subtexto="por factura del mes"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Por cobrar"
          valor={formatMonedaCompacta(kpis.porCobrar)}
          subtexto="saldo de las facturas del mes"
          tono={kpis.porCobrar > 0 ? "alerta" : "neutro"}
          cargando={cargando}
        />
      </KpiRow>

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros onLimpiar={hayFiltros ? limpiarFiltros : undefined}>
            <PillsFiltro<FiltroEstadoFactura>
              etiqueta="Estado"
              valor={estado}
              onChange={setEstado}
              opciones={[
                { valor: "TODAS", etiqueta: "Todas", conteo: conteo.TODAS },
                { valor: "VIGENTE", etiqueta: "Vigentes", conteo: conteo.VIGENTE },
                { valor: "CANCELADA", etiqueta: "Canceladas", conteo: conteo.CANCELADA },
              ]}
            />
            {verEquipo ? (
              <FiltroVendedor
                vendedores={vendedores}
                valor={vendedorId}
                onChange={setVendedorId}
              />
            ) : null}
          </BarraFiltros>
          <DataTable
            columnas={columnas}
            datos={filtradas}
            cargando={cargando}
            idDeFila={(f) => f.id}
            busqueda={{ marcador: "Buscar por folio, cliente o vendedor" }}
            exportar={{ nombreArchivo: "facturas" }}
            onFilaClick={(f) => router.push(`/ventas/facturas/${f.id}`)}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["vendedor", "fecha"]}
            vacio={
              <EmptyState
                icono={ReceiptText}
                titulo="Todavía no hay facturas"
                descripcion="Las facturas se emiten desde un pedido abierto."
                accion={
                  puedeVerPedidos ? (
                    <Link
                      href="/ventas/pedidos"
                      className={buttonVariants({ variant: "outline" })}
                    >
                      Ir a pedidos
                    </Link>
                  ) : undefined
                }
              />
            }
          />
        </div>
      )}
    </>
  );
}
