"use client";

import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeftRight, Scale } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MotivoDeshabilitado,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_UNIDAD, repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import type { SugerenciaDeBalanceo } from "../dominio/balanceo";
import type { TraspasoEntreSucursales } from "../dominio/tipos";
import { sugerenciasActuales } from "../datos/lectura";
import { repoTraspasos } from "../datos/repositorios";
import { recibirTraspaso } from "../datos/servicios-balanceo";
import {
  indicadoresDeBalanceo,
  puedeEnviar,
  puedeRecibir,
  textoDeCobertura,
} from "./agregados";
import { PanelDeTraspaso } from "./panel-de-traspaso";

/**
 * Balanceo entre tiendas (decisiones 15 y 16 del sub-plan 14; sin captura,
 * diseño propio, por validar con Allan): sugerencias de traspaso de la tienda
 * que tiene de sobra a la que debe reponer, y los traspasos en camino.
 */
export function PantallaBalanceo() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const fechaHoy = hoy();
  const sugerencias = useConsulta(["punto-de-venta", "balanceo", fechaHoy], () =>
    sugerenciasActuales(fechaHoy),
  );
  const traspasos = useLista(repoTraspasos);
  const productos = useLista(repoProductos);
  const sucursales = useLista(repoSucursales);
  const [elegida, setElegida] = useState<SugerenciaDeBalanceo | undefined>(undefined);
  const idMotivo = useId();

  const consultas = [sugerencias, traspasos, productos, sucursales];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const lista = sugerencias.datos ?? [];
  const indicadores = indicadoresDeBalanceo(lista, traspasos.datos);

  const recibir = useMutacion({
    ejecutar: recibirTraspaso,
    exito: (traspaso) => `Traspaso ${traspaso.folio} recibido.`,
  });

  const producto = (id: string) => productos.datos.find((p) => p.id === id);
  const nombreDeProducto = (id: string) => producto(id)?.descripcion ?? id;
  const unidadDe = (id: string) => {
    const encontrado = producto(id);
    return encontrado ? ETIQUETA_UNIDAD[encontrado.unidad] : "";
  };
  const nombreDeSucursal = (id: string) =>
    sucursales.datos.find((s) => s.id === id)?.nombre ?? id;

  const columnasSugerencias: ColumnDef<SugerenciaDeBalanceo>[] = [
    {
      id: "producto",
      header: "Producto",
      accessorFn: (s) => nombreDeProducto(s.productoId),
    },
    {
      id: "ruta",
      header: "De → a",
      accessorFn: (s) =>
        `${nombreDeSucursal(s.origenSucursalId)} → ${nombreDeSucursal(s.destinoSucursalId)}`,
    },
    {
      id: "cantidad",
      header: "Cantidad",
      accessorFn: (s) => s.cantidad,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.cantidad)} {unidadDe(row.original.productoId)}
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    ...(sucursalActivaId === null
      ? []
      : [
          {
            id: "accion",
            header: () => <span className="sr-only">Acción</span>,
            enableSorting: false,
            cell: ({ row }) => {
              const validacion = puedeEnviar(row.original, sucursalActivaId);
              return (
                <SoloConPermiso permiso="punto-de-venta.balanceo.traspasar">
                  {validacion.valido ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(evento) => {
                        evento.stopPropagation();
                        setElegida(row.original);
                      }}
                    >
                      Enviar traspaso
                    </Button>
                  ) : (
                    <MotivoDeshabilitado
                      id={`${idMotivo}-${row.index}`}
                      motivo={validacion.motivo}
                    />
                  )}
                </SoloConPermiso>
              );
            },
          } satisfies ColumnDef<SugerenciaDeBalanceo>,
        ]),
    {
      id: "diasOrigen",
      header: "Cobertura de origen",
      accessorFn: (s) => s.diasOrigen ?? Number.POSITIVE_INFINITY,
      cell: ({ row }) => textoDeCobertura(row.original.diasOrigen),
    },
    {
      id: "diasDestino",
      header: "Cobertura de destino",
      accessorFn: (s) => s.diasDestino ?? 0,
      cell: ({ row }) => textoDeCobertura(row.original.diasDestino),
    },
  ];

  const columnasTraspasos: ColumnDef<TraspasoEntreSucursales>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (t) => t.folio,
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.folio}</span>,
    },
    {
      id: "producto",
      header: "Producto",
      accessorFn: (t) => nombreDeProducto(t.productoId),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (t) => t.estado,
      cell: ({ row }) =>
        row.original.estado === "EN_TRANSITO" ? (
          <StatusChip tono="ambar" etiqueta="En tránsito" />
        ) : (
          <StatusChip tono="verde" etiqueta="Recibido" />
        ),
    },
    {
      id: "accion",
      header: () => <span className="sr-only">Acción</span>,
      enableSorting: false,
      cell: ({ row }) =>
        puedeRecibir(row.original, sucursalActivaId) ? (
          <SoloConPermiso permiso="punto-de-venta.balanceo.traspasar">
            <Button
              size="sm"
              disabled={recibir.pendiente}
              onClick={() => void recibir.ejecutar(row.original.id)}
            >
              Recibir
            </Button>
          </SoloConPermiso>
        ) : row.original.estado === "EN_TRANSITO" ? (
          <span className="text-xs text-texto-secundario">
            Lo recibe {nombreDeSucursal(row.original.sucursalDestinoId)}
          </span>
        ) : null,
    },
    {
      id: "ruta",
      header: "Ruta",
      accessorFn: (t) =>
        `${nombreDeSucursal(t.sucursalOrigenId)} → ${nombreDeSucursal(t.sucursalDestinoId)}`,
    },
    {
      id: "cantidad",
      header: "Cantidad",
      accessorFn: (t) => t.cantidad,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.cantidad)} {unidadDe(row.original.productoId)}
        </span>
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "enviado",
      header: "Enviado",
      accessorFn: (t) => t.enviadoEn,
      cell: ({ row }) => formatFecha(row.original.enviadoEn.slice(0, 10)),
    },
  ];

  const traspasosOrdenados = [...traspasos.datos].sort((a, b) =>
    b.enviadoEn.localeCompare(a.enviadoEn),
  );

  return (
    <>
      <PageHeader
        titulo="Balanceo entre tiendas"
        descripcion="Mueve mercancía de la tienda que tiene de sobra a la que debe reponer. Diseño propio, por validar con Allan."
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
              etiqueta="Productos con faltante"
              valor={formatNumero(indicadores.productosConFaltante)}
              subtexto="Con otra tienda que tiene de sobra"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Piezas sugeridas"
              valor={formatNumero(indicadores.piezasSugeridas)}
              subtexto="A mover entre tiendas"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Traspasos en tránsito"
              valor={formatNumero(indicadores.traspasosEnTransito)}
              subtexto="Enviados y sin recibir"
              cargando={cargando}
            />
          </KpiRow>

          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Sugerencias</h2>
            <p className="text-xs text-texto-secundario">
              La sugerencia ya descuenta lo que viene en camino por compras y por
              traspasos.
              {sucursalActivaId === null
                ? " Elige una sucursal para enviar o recibir traspasos."
                : ""}
            </p>
            <DataTable
              columnas={columnasSugerencias}
              datos={lista}
              cargando={cargando}
              idDeFila={(s) =>
                `${s.productoId}|${s.origenSucursalId}|${s.destinoSucursalId}`
              }
              onFilaClick={setElegida}
              exportar={{ nombreArchivo: "sugerencias-de-balanceo" }}
              ocultarEnMovil={["diasOrigen", "diasDestino"]}
              vacio={
                <EmptyState
                  icono={Scale}
                  titulo="Las tiendas están balanceadas"
                  descripcion="Ninguna tienda debe reponer algo que a otra le sobre."
                />
              }
            />
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Traspasos</h2>
            <DataTable
              columnas={columnasTraspasos}
              datos={traspasosOrdenados}
              cargando={cargando}
              idDeFila={(t) => t.id}
              ocultarEnMovil={["ruta", "cantidad", "enviado"]}
              vacio={
                <EmptyState
                  icono={ArrowLeftRight}
                  titulo="Sin traspasos"
                  descripcion="Los traspasos enviados desde una sugerencia aparecen aquí."
                />
              }
            />
          </div>
        </>
      )}
      <PanelDeTraspaso
        sugerencia={elegida}
        producto={elegida ? producto(elegida.productoId) : undefined}
        nombreDeSucursal={nombreDeSucursal}
        sucursalActivaId={sucursalActivaId}
        onCerrar={() => setElegida(undefined)}
      />
    </>
  );
}
