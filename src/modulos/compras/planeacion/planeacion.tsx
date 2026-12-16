"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, CalendarClock, RefreshCw, Search, Store } from "lucide-react";

import {
  BarraFiltros,
  BarraProgreso,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { cargarPlaneacion } from "../datos/planeacion-datos";
import {
  ETIQUETA_NIVEL_RIESGO,
  PESTANAS_PLANEACION,
  TONO_NIVEL_RIESGO,
  contarPorNivel,
  filtrarProveedores,
  type PestanaPlaneacion,
  type TarjetaDeProveedor,
} from "../dominio/mrp";
import { indicadoresDePlaneacion, proveedoresCriticos } from "./agregados";
import { PanelProveedor } from "./panel-proveedor";

type Vista = "TARJETAS" | "TABLA";

const ETIQUETA_PESTANA: Record<PestanaPlaneacion, string> = {
  TODOS: "Todos",
  ...ETIQUETA_NIVEL_RIESGO,
};

/**
 * Planeación MRP y riesgo de abasto (capturas `p15-2` y `p05-3`), diseño
 * propio por validar con Allan: cobertura de la sucursal activa contra el
 * tiempo de entrega de cada proveedor, con el banner de riesgo, pestañas por
 * nivel y la orden sugerida que termina en la autorización del 10. Con
 * «Todas las sucursales» pide elegir una.
 */
export function PantallaPlaneacion() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const fecha = hoyReal();
  const planeacion = useConsulta(["compras.planeacion", sucursalActivaId, fecha], () =>
    cargarPlaneacion(fecha),
  );
  const proveedores = useLista(repoProveedores);
  const productos = useLista(repoProductos);

  const [pestana, setPestana] = useState<PestanaPlaneacion>("TODOS");
  const [vista, setVista] = useState<Vista>("TARJETAS");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);

  const nombres = useMemo(
    () => new Map(proveedores.datos.map((p) => [p.id, p.nombre])),
    [proveedores.datos],
  );
  const porProducto = useMemo(
    () => new Map(productos.datos.map((p) => [p.id, p])),
    [productos.datos],
  );
  const tarjetas = planeacion.datos?.tarjetas ?? [];
  const visibles = filtrarProveedores(tarjetas, pestana, busqueda, nombres);
  const conteo = contarPorNivel(tarjetas);
  const criticos = proveedoresCriticos(tarjetas);
  const indicadores = planeacion.datos
    ? indicadoresDePlaneacion(planeacion.datos)
    : undefined;
  const seleccionada = tarjetas.find((t) => t.proveedorId === seleccionId);
  const nombreDe = (id: string) => nombres.get(id) ?? id;

  const actualizar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  const columnas: ColumnDef<TarjetaDeProveedor>[] = [
    { id: "proveedor", header: "Proveedor", accessorFn: (t) => nombreDe(t.proveedorId) },
    {
      id: "nivel",
      header: "Nivel",
      accessorFn: (t) => ETIQUETA_NIVEL_RIESGO[t.nivel],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_NIVEL_RIESGO[row.original.nivel]}
          etiqueta={ETIQUETA_NIVEL_RIESGO[row.original.nivel]}
        />
      ),
    },
    {
      id: "productos",
      header: "Productos",
      accessorFn: (t) => t.productos.length,
      meta: { alinear: "derecha" },
    },
    {
      id: "criticos",
      header: "Críticos",
      accessorFn: (t) => t.criticos,
      meta: { alinear: "derecha" },
    },
    {
      id: "cobertura",
      header: "Cobertura",
      accessorFn: (t) => t.barra,
      cell: ({ row }) => (
        <BarraProgreso
          valor={row.original.barra}
          tono={TONO_NIVEL_RIESGO[row.original.nivel]}
          etiqueta={`Cobertura ${formatPorcentaje(row.original.barra, 0)} del objetivo`}
        />
      ),
    },
    {
      id: "llegada",
      header: "Próxima llegada",
      accessorFn: (t) => t.proximaLlegada ?? "",
      cell: ({ row }) =>
        row.original.proximaLlegada ? formatFecha(row.original.proximaLlegada) : "—",
    },
    {
      id: "porLlegar",
      header: "Por llegar (90 días)",
      accessorFn: (t) => t.piezasPorLlegar,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.piezasPorLlegar)}</span>
      ),
      meta: { alinear: "derecha" },
    },
  ];

  const encabezado = (
    <PageHeader
      titulo="Planeación MRP"
      conteo={sucursalActivaId === null ? undefined : tarjetas.length}
      descripcion={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>
            Riesgo de abasto por proveedor: cobertura contra objetivo más tiempo de
            entrega. Predicción simulada con el consumo real de la demo. Diseño propio,
            por validar con Allan.
          </span>
          <Badge variant="outline">Conexión de demostración</Badge>
        </span>
      }
      acciones={
        <Button variant="outline" onClick={actualizar}>
          <RefreshCw /> Actualizar
        </Button>
      }
    />
  );

  if (sucursalActivaId === null) {
    return (
      <>
        {encabezado}
        <EmptyState
          icono={Store}
          titulo="Elige una sucursal"
          descripcion="La planeación se hace por sucursal: elige una en el selector de sucursal para ver su riesgo de abasto."
        />
      </>
    );
  }

  return (
    <>
      {encabezado}

      {criticos.length > 0 ? (
        <section className="space-y-3 rounded-lg border border-peligro/40 bg-peligro/5 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-texto">
            <AlertTriangle className="size-4 text-peligro" aria-hidden />
            Riesgo de abasto ·{" "}
            {formatCantidad(criticos.length, "proveedor crítico", "proveedores críticos")}
          </p>
          <div className="flex flex-wrap gap-2">
            {criticos.map((t) => (
              <button
                key={t.proveedorId}
                type="button"
                onClick={() => setSeleccionId(t.proveedorId)}
                className="rounded-md border border-borde bg-superficie px-3 py-2 text-left text-sm hover:bg-superficie-hundida"
              >
                <span className="block font-medium text-texto">
                  {nombreDe(t.proveedorId)}
                </span>
                <span className="text-xs text-texto-secundario">
                  {formatCantidad(t.criticos, "producto crítico", "productos críticos")} ·
                  entrega {formatCantidad(t.plazo, "día", "días")}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <KpiRow>
        <KpiCard
          etiqueta="Proveedores evaluados"
          valor={formatNumero(indicadores?.proveedores ?? 0)}
          cargando={planeacion.cargando}
        />
        <KpiCard
          etiqueta="Productos críticos"
          valor={formatNumero(indicadores?.criticos ?? 0)}
          subtexto="pedir hoy"
          tono={(indicadores?.criticos ?? 0) > 0 ? "peligro" : "neutro"}
          cargando={planeacion.cargando}
        />
        <KpiCard
          etiqueta="Productos en riesgo"
          valor={formatNumero(indicadores?.enRiesgo ?? 0)}
          subtexto="bajo el punto de reorden"
          tono={(indicadores?.enRiesgo ?? 0) > 0 ? "alerta" : "neutro"}
          cargando={planeacion.cargando}
        />
        <KpiCard
          etiqueta="Sin proveedor"
          valor={formatNumero(indicadores?.sinProveedor ?? 0)}
          subtexto="con consumo y nunca pedidos"
          cargando={planeacion.cargando}
        />
      </KpiRow>

      {planeacion.error ? (
        <EstadoError error={planeacion.error} onReintentar={actualizar} />
      ) : (
        <div className="flex flex-col gap-3">
          <BarraFiltros>
            <PillsFiltro<PestanaPlaneacion>
              etiqueta="Nivel de riesgo"
              valor={pestana}
              onChange={setPestana}
              opciones={PESTANAS_PLANEACION.map((p) => ({
                valor: p,
                etiqueta: ETIQUETA_PESTANA[p],
                conteo: conteo[p],
              }))}
            />
          </BarraFiltros>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full max-w-xs">
              <InputGroup>
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label="Buscar proveedor"
                  placeholder="Buscar proveedor"
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.target.value)}
                />
              </InputGroup>
            </div>
            <SegmentedControl<Vista>
              etiqueta="Vista"
              valor={vista}
              onChange={setVista}
              opciones={[
                { valor: "TARJETAS", etiqueta: "Tarjetas" },
                { valor: "TABLA", etiqueta: "Tabla" },
              ]}
            />
          </div>
          {vista === "TABLA" ? (
            <DataTable
              columnas={columnas}
              datos={visibles}
              cargando={planeacion.cargando}
              idDeFila={(t) => t.proveedorId}
              filaActivaId={seleccionId}
              onFilaClick={(t) => setSeleccionId(t.proveedorId)}
              ocultarEnMovil={["productos", "llegada", "porLlegar"]}
              vacio={
                <EmptyState
                  icono={CalendarClock}
                  titulo="Sin proveedores"
                  descripcion="Los productos con consumo y una orden previa aparecen aquí con su proveedor."
                />
              }
            />
          ) : visibles.length === 0 && !planeacion.cargando ? (
            <EmptyState
              icono={CalendarClock}
              titulo="Sin proveedores"
              descripcion="Los productos con consumo y una orden previa aparecen aquí con su proveedor."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibles.map((t) => (
                <button
                  key={t.proveedorId}
                  type="button"
                  onClick={() => setSeleccionId(t.proveedorId)}
                  className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie p-4 text-left hover:bg-superficie-hundida"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-medium text-texto">
                      {nombreDe(t.proveedorId)}
                    </span>
                    <StatusChip
                      tono={TONO_NIVEL_RIESGO[t.nivel]}
                      etiqueta={ETIQUETA_NIVEL_RIESGO[t.nivel]}
                    />
                  </span>
                  <BarraProgreso
                    valor={t.barra}
                    tono={TONO_NIVEL_RIESGO[t.nivel]}
                    etiqueta={`Cobertura ${formatPorcentaje(t.barra, 0)} del objetivo más la entrega`}
                  />
                  <span className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-texto-secundario tabular-nums">
                    <span>
                      {formatCantidad(t.productos.length, "producto", "productos")}
                    </span>
                    <span>{formatCantidad(t.criticos, "crítico", "críticos")}</span>
                    <span>
                      Cobertura{" "}
                      {formatCantidad(Math.round(t.coberturaPromedio), "día", "días")}
                    </span>
                    <span>Entrega {formatCantidad(t.plazo, "día", "días")}</span>
                    <span>
                      Llega{" "}
                      {t.proximaLlegada ? formatFecha(t.proximaLlegada) : "sin pedido"}
                    </span>
                    <span>{formatNumero(t.piezasPorLlegar)} por llegar</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {seleccionada ? (
        <PanelProveedor
          tarjeta={seleccionada}
          nombre={nombreDe(seleccionada.proveedorId)}
          productos={porProducto}
          onCerrar={() => setSeleccionId(undefined)}
        />
      ) : null}
    </>
  );
}
