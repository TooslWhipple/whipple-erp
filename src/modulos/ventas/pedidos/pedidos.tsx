"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { PackagePlus, ShoppingCart } from "lucide-react";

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
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { FiltroVendedor, useAlcanceVentas } from "../comun/piezas";
import { productosVendibles } from "../cotizaciones/agregados";
import { repoCotizaciones, repoPedidos } from "../datos/repositorios";
import { ETIQUETA_ESTADO_PEDIDO, TONO_ESTADO_PEDIDO } from "../dominio/documentos";
import { diasAbierto } from "../dominio/reportes";
import type { Pedido } from "../dominio/tipos";
import {
  CUALQUIER_VENDEDOR,
  vendedorPorOmision,
  visiblesPara,
} from "../dominio/visibilidad";
import {
  ESTADOS_PEDIDO,
  conteoPorEstado,
  cotizacionesParaPedido,
  filtrarPorEstado,
  kpisPedidos,
  pedidosVisibles,
  type FiltroEstadoPedido,
} from "./agregados";
import { DialogoPedido } from "./dialogo-pedido";
import { PanelPedido } from "./panel-pedido";

/** Pantalla de Pedidos: indicadores, estados, tabla, inspector con facturación y alta. */
export function PantallaPedidos() {
  const pedidos = useLista(repoPedidos);
  const cotizaciones = useLista(repoCotizaciones);
  const clientes = useLista(repoClientes);
  const productos = useLista(repoProductos);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeCrear = usePermiso("ventas.pedidos.crear");
  const hoy = hoyReal();

  const [estado, setEstado] = useState<FiltroEstadoPedido>("ABIERTO");
  const [vendedorId, setVendedorId] = useState(CUALQUIER_VENDEDOR);
  const [creando, setCreando] = useState(false);
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );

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
  const alcance = useMemo(() => ({ usuarioId, verEquipo }), [usuarioId, verEquipo]);
  const visibles = useMemo(
    () => pedidosVisibles(pedidos.datos, alcance, vendedorId),
    [pedidos.datos, alcance, vendedorId],
  );
  const filtrados = filtrarPorEstado(visibles, estado);
  const conteo = conteoPorEstado(visibles);
  const kpis = kpisPedidos(visibles, hoy);
  const hayFiltros = estado !== "ABIERTO" || vendedorId !== CUALQUIER_VENDEDOR;
  const seleccionado = inspector
    ? pedidos.datos.find((p) => p.id === inspector.id)
    : undefined;
  const vendedorInicial = vendedorPorOmision(vendedores, usuarioId);

  const error =
    pedidos.error ??
    cotizaciones.error ??
    clientes.error ??
    productos.error ??
    usuarios.error;
  const cargando =
    pedidos.cargando ||
    cotizaciones.cargando ||
    clientes.cargando ||
    productos.cargando ||
    usuarios.cargando;

  function limpiarFiltros() {
    setEstado("ABIERTO");
    setVendedorId(CUALQUIER_VENDEDOR);
  }

  const botonNuevo = (
    <Button onClick={() => setCreando(true)}>
      <PackagePlus aria-hidden />
      Nuevo pedido
    </Button>
  );

  const columnas: ColumnDef<Pedido>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (p) => p.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (p) => nombreCliente.get(p.clienteId) ?? "",
      cell: ({ getValue }) => (
        <span className="block truncate font-medium text-texto">
          {getValue<string>() || "Cliente no encontrado"}
        </span>
      ),
    },
    {
      id: "vendedor",
      header: "Vendedor",
      accessorFn: (p) => nombreUsuario.get(p.vendedorId) ?? "",
    },
    {
      id: "fecha",
      header: "Fecha",
      accessorFn: (p) => p.fecha,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.fecha)}</span>
      ),
    },
    {
      id: "entrega",
      header: "Entrega",
      accessorFn: (p) => p.fechaEntrega ?? "",
      cell: ({ row }) =>
        row.original.fechaEntrega ? (
          <span className="tabular-nums">{formatFecha(row.original.fechaEntrega)}</span>
        ) : (
          "—"
        ),
    },
    {
      id: "referencia",
      header: "Referencia",
      accessorFn: (p) => p.referenciaCliente ?? "",
      cell: ({ getValue }) => (
        <span className="font-mono text-xs">{getValue<string>() || "—"}</span>
      ),
    },
    {
      id: "total",
      header: "Total",
      accessorFn: (p) => p.total,
      cell: ({ row }) => <MoneyAmount valor={row.original.total} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "dias",
      header: "Días abierto",
      accessorFn: (p) => diasAbierto(p, hoy) ?? -1,
      cell: ({ row }) => {
        const dias = diasAbierto(row.original, hoy);
        return (
          <span className="tabular-nums">{dias === null ? "—" : formatNumero(dias)}</span>
        );
      },
      meta: { alinear: "derecha", valorCsv: (p) => diasAbierto(p, hoy) ?? "" },
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (p) => ETIQUETA_ESTADO_PEDIDO[p.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_PEDIDO[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_PEDIDO[row.original.estado]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Pedidos"
        conteo={visibles.length}
        descripcion="Lo que el cliente ya confirmó, hasta que se factura."
        acciones={
          <SoloConPermiso permiso="ventas.pedidos.crear">{botonNuevo}</SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard
          etiqueta="Abiertos"
          valor={formatNumero(kpis.abiertos)}
          subtexto="sin facturar"
          cargando={cargando}
          onClick={() => setEstado("ABIERTO")}
          activo={estado === "ABIERTO"}
        />
        <KpiCard
          etiqueta="Por facturar"
          valor={formatMonedaCompacta(kpis.porFacturar)}
          subtexto="total con IVA de los abiertos"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Más antiguo sin facturar"
          valor={
            kpis.masAntiguo ? `${formatNumero(kpis.masAntiguo.diasAbierto)} días` : "—"
          }
          subtexto={kpis.masAntiguo ? kpis.masAntiguo.folio : "Nada pendiente"}
          tono={kpis.masAntiguo && kpis.masAntiguo.diasAbierto > 30 ? "alerta" : "neutro"}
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
            <PillsFiltro<FiltroEstadoPedido>
              etiqueta="Estado"
              valor={estado}
              onChange={setEstado}
              opciones={[
                { valor: "TODOS", etiqueta: "Todos", conteo: conteo.TODOS },
                ...ESTADOS_PEDIDO.map((e) => ({
                  valor: e,
                  etiqueta: `${ETIQUETA_ESTADO_PEDIDO[e]}s`,
                  conteo: conteo[e],
                })),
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
            datos={filtrados}
            cargando={cargando}
            idDeFila={(p) => p.id}
            busqueda={{ marcador: "Buscar por folio, cliente o referencia" }}
            exportar={{ nombreArchivo: "pedidos" }}
            onFilaClick={(p) => setInspector({ id: p.id, abierto: true })}
            filaActivaId={inspector?.abierto ? inspector.id : undefined}
            filtrosActivos={hayFiltros}
            onLimpiarFiltros={limpiarFiltros}
            ocultarEnMovil={["vendedor", "entrega", "referencia"]}
            vacio={
              <EmptyState
                icono={ShoppingCart}
                titulo="Todavía no hay pedidos"
                descripcion="Crea uno directo o desde una cotización aceptada para poder facturarlo."
                accion={puedeCrear ? botonNuevo : undefined}
              />
            }
          />
        </div>
      )}

      <PanelPedido
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        pedido={seleccionado}
        hoy={hoy}
        nombreCliente={
          seleccionado ? nombreCliente.get(seleccionado.clienteId) : undefined
        }
        nombreVendedor={
          seleccionado ? nombreUsuario.get(seleccionado.vendedorId) : undefined
        }
        folioCotizacion={
          seleccionado?.cotizacionId
            ? cotizaciones.datos.find((c) => c.id === seleccionado.cotizacionId)?.folio
            : undefined
        }
      />

      {vendedorInicial ? (
        <DialogoPedido
          abierto={creando}
          onAbiertoChange={setCreando}
          clientes={clientes.datos.filter((c) => c.activo)}
          productos={productosVendibles(productos.datos)}
          cotizaciones={cotizacionesParaPedido(
            visiblesPara(cotizaciones.datos, usuarioId, verEquipo),
            pedidos.datos,
          )}
          vendedores={vendedores}
          vendedorPorOmision={vendedorInicial}
          puedeElegirVendedor={verEquipo}
          hoy={hoy}
        />
      ) : null}
    </>
  );
}
