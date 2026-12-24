"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useForm } from "react-hook-form";
import { ShoppingCart, X } from "lucide-react";

import {
  CampoFormulario,
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ETIQUETA_UNIDAD, ID_CLIENTE_PUBLICO_EN_GENERAL } from "@/modulos/catalogos";
import { bancosParaCuenta, repoCuentasBancarias } from "@/modulos/finanzas";
import { importePartida, type PartidaVenta } from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatCantidad } from "@/nucleo/formato";
import { repoSucursales } from "@/nucleo/sesion/repositorios";

import { AvisoSinSucursal } from "../comun/avisos-de-sucursal";
import { CajasPorAbrir } from "../comun/cajas-por-abrir";
import { PanelDeCobro } from "../comun/panel-de-cobro";
import { TicketDeVenta } from "../comun/ticket-de-venta";
import { useVenta } from "../comun/use-venta";
import { articuloPorClave } from "../dominio/busqueda";
import { cabeEnElCarrito } from "../dominio/carrito";
import type { CobroDeMostrador } from "../dominio/venta";
import type { ArticuloDeMostrador } from "../datos/lectura";
import type { ResultadoDeVenta } from "../datos/servicios-venta";
import { CantidadDeLinea } from "../mostrador/cantidad-de-linea";
import { DialogoBuscar } from "./dialogo-buscar";
import { useAtajoDeEscaneo } from "./use-atajo-de-escaneo";

interface FilaCarrito {
  articulo: ArticuloDeMostrador;
  cantidad: number;
  partida: PartidaVenta;
}

/**
 * Venta rápida (decisiones 14 y 22 del sub-plan 14; de la captura de venta
 * rápida, con el diseño propio del ERP): búsqueda con existencia, otras
 * tiendas, modo escaneo con la tecla E y cobro a «Público en general». El
 * lector es simulado: escanear es teclear la clave.
 */
export function PantallaVentaRapida() {
  const clienteConsultas = useQueryClient();
  const venta = useVenta({
    canal: "VENTA_RAPIDA",
    clienteId: ID_CLIENTE_PUBLICO_EN_GENERAL,
    porCobrar: false,
    valorDelCanje: 0,
  });
  const sucursales = useLista(repoSucursales);
  const bancos = useLista(repoCuentasBancarias);
  const [buscando, setBuscando] = useState(false);
  const [escaneo, setEscaneo] = useState(false);
  const [avisoDeEscaneo, setAvisoDeEscaneo] = useState<string | undefined>(undefined);
  const [resultado, setResultado] = useState<ResultadoDeVenta | undefined>(undefined);
  const [ventasHechas, setVentasHechas] = useState(0);
  const campoDeEscaneo = useRef<HTMLInputElement | null>(null);
  const formEscaneo = useForm<{ clave: string }>({ defaultValues: { clave: "" } });
  const registroClave = formEscaneo.register("clave");

  const cargando = venta.cargando || sucursales.cargando || bancos.cargando;
  const error = venta.error ?? sucursales.error ?? bancos.error;
  const tienda = sucursales.datos.find((s) => s.id === venta.sucursalActivaId);

  const prenderEscaneo = useCallback(() => setEscaneo(true), []);
  useAtajoDeEscaneo(prenderEscaneo);
  useEffect(() => {
    if (escaneo) campoDeEscaneo.current?.focus();
  }, [escaneo]);

  function agregar(productoId: string) {
    venta.agregar(productoId, 1);
  }

  function escanear({ clave }: { clave: string }) {
    const producto = articuloPorClave(
      venta.articulos.map((a) => a.producto),
      clave,
    );
    const articulo = producto
      ? venta.articulos.find((a) => a.producto.id === producto.id)
      : undefined;
    if (!articulo) {
      setAvisoDeEscaneo(`No hay un artículo con la clave «${clave.trim()}».`);
    } else if (articulo.existencia <= 0) {
      setAvisoDeEscaneo(
        `${articulo.producto.descripcion} no tiene existencia en esta tienda.`,
      );
    } else if (
      !cabeEnElCarrito(venta.carrito, articulo.producto.id, articulo.existencia)
    ) {
      setAvisoDeEscaneo(
        `Ya está toda la existencia de ${articulo.producto.descripcion} en el carrito.`,
      );
    } else {
      agregar(articulo.producto.id);
      setAvisoDeEscaneo(`${articulo.producto.descripcion} agregado al carrito.`);
    }
    formEscaneo.reset({ clave: "" });
  }

  async function cobrar(cobro: CobroDeMostrador | undefined) {
    const hecha = await venta.cobrar({ cobro });
    if (hecha) {
      setResultado(hecha);
      setVentasHechas((n) => n + 1);
    }
  }

  const porId = new Map(venta.articulos.map((a) => [a.producto.id, a]));
  const filas: FilaCarrito[] = venta.cotizacion
    ? venta.carrito.flatMap((linea, indice) => {
        const articulo = porId.get(linea.productoId);
        const partida = venta.cotizacion?.partidas[indice];
        return articulo && partida
          ? [{ articulo, cantidad: linea.cantidad, partida }]
          : [];
      })
    : [];
  const articulosEnCarrito = venta.carrito.length;

  const columnas: ColumnDef<FilaCarrito>[] = [
    {
      id: "producto",
      header: "Artículo",
      accessorFn: (f) => f.articulo.producto.descripcion,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span>{row.original.articulo.producto.descripcion}</span>
          <span className="font-mono text-xs text-texto-secundario">
            {row.original.articulo.producto.clave}
          </span>
        </span>
      ),
    },
    {
      id: "cantidad",
      header: "Cantidad",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5">
          <CantidadDeLinea
            id={`rapida-cantidad-${row.original.articulo.producto.id}`}
            etiqueta={`Cantidad de ${row.original.articulo.producto.descripcion}`}
            cantidad={row.original.cantidad}
            onCambiar={(cantidad) =>
              venta.cambiar(row.original.articulo.producto.id, cantidad)
            }
          />
          <span className="text-xs text-texto-secundario">
            {ETIQUETA_UNIDAD[row.original.articulo.producto.unidad]}
          </span>
        </span>
      ),
    },
    {
      id: "importe",
      header: "Importe",
      accessorFn: (f) => importePartida(f.partida),
      cell: ({ row }) => (
        <MoneyAmount
          valor={importePartida(row.original.partida)}
          className="font-medium"
        />
      ),
      meta: { alinear: "derecha" },
    },
    {
      id: "quitar",
      header: () => <span className="sr-only">Quitar</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Quitar ${row.original.articulo.producto.descripcion}`}
          onClick={() => venta.quitar(row.original.articulo.producto.id)}
        >
          <X aria-hidden />
        </Button>
      ),
    },
  ];

  return (
    <>
      <div {...(resultado ? { "data-no-imprimir": true } : {})}>
        <PageHeader
          titulo="Venta rápida"
          descripcion="Busca por clave o nombre, consulta otras tiendas y cobra en un paso. El lector es simulado: escanear es teclear la clave."
          acciones={<InsigniaDemostracion />}
        />
      </div>

      {venta.sucursalActivaId === null ? (
        <AvisoSinSucursal />
      ) : error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : cargando ? (
        <KpiRow>
          {["Tienda", "Artículos", "Total"].map((etiqueta) => (
            <KpiCard key={etiqueta} etiqueta={etiqueta} valor="" cargando />
          ))}
        </KpiRow>
      ) : !venta.sesion ? (
        <CajasPorAbrir />
      ) : (
        <>
          {resultado ? (
            <TicketDeVenta
              resultado={resultado}
              onNuevaVenta={() => setResultado(undefined)}
            />
          ) : null}
          <div
            {...(resultado ? { "data-no-imprimir": true } : {})}
            className="flex flex-col gap-4"
          >
            <KpiRow>
              <KpiCard
                etiqueta="Tienda"
                valor={tienda?.nombre ?? "Sin tienda"}
                subtexto="Cliente: Público en general"
              />
              <KpiCard
                etiqueta="Artículos"
                valor={formatCantidad(articulosEnCarrito, "artículo", "artículos")}
                subtexto="En el carrito"
              />
              <KpiCard
                etiqueta="Total"
                valor={<MoneyAmount valor={venta.cotizacion?.totales.total ?? 0} />}
                subtexto="IVA incluido"
              />
            </KpiRow>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="flex min-w-0 flex-col gap-4">
                <SectionCard
                  titulo="Carrito"
                  extra={
                    <Button variant="outline" size="sm" onClick={() => setBuscando(true)}>
                      Buscar artículos
                    </Button>
                  }
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label
                        className="flex items-center gap-2 text-sm"
                        htmlFor="venta-rapida-escaneo"
                      >
                        <Switch
                          id="venta-rapida-escaneo"
                          checked={escaneo}
                          onCheckedChange={setEscaneo}
                        />
                        Escaneo
                        <kbd className="rounded border border-borde px-1.5 text-xs text-texto-secundario">
                          E
                        </kbd>
                      </label>
                    </div>
                    {escaneo ? (
                      <form onSubmit={formEscaneo.handleSubmit(escanear)} noValidate>
                        <CampoFormulario
                          etiqueta="Clave escaneada"
                          htmlFor="venta-rapida-clave"
                          ayuda="Teclea la clave exacta y presiona Enter."
                        >
                          <Input
                            id="venta-rapida-clave"
                            autoComplete="off"
                            {...registroClave}
                            ref={(elemento) => {
                              registroClave.ref(elemento);
                              campoDeEscaneo.current = elemento;
                            }}
                          />
                        </CampoFormulario>
                      </form>
                    ) : null}
                    {avisoDeEscaneo ? (
                      <p role="status" className="text-sm text-texto-secundario">
                        {avisoDeEscaneo}
                      </p>
                    ) : null}
                    <DataTable
                      columnas={columnas}
                      datos={filas}
                      idDeFila={(f) => f.articulo.producto.id}
                      vacio={
                        <EmptyState
                          icono={ShoppingCart}
                          titulo="El carrito está vacío"
                          descripcion="Busca artículos o prende el escaneo con la tecla E."
                        />
                      }
                    />
                  </div>
                </SectionCard>
              </div>
              <SoloConPermiso
                permiso="punto-de-venta.venta-rapida.vender"
                alterno={
                  <SectionCard titulo="Cobro">
                    <p className="text-sm text-texto-secundario">
                      Tu rol solo consulta la venta rápida.
                    </p>
                  </SectionCard>
                }
              >
                <PanelDeCobro
                  key={ventasHechas}
                  total={venta.cotizacion?.totales.total}
                  bancos={bancosParaCuenta(bancos.datos, {
                    sucursalId: venta.sucursalActivaId,
                    moneda: "MXN",
                  })}
                  pendiente={venta.pendiente}
                  onCobrar={(cobro) => void cobrar(cobro)}
                />
              </SoloConPermiso>
            </div>
          </div>
          <DialogoBuscar
            abierto={buscando}
            onAbiertoChange={setBuscando}
            articulos={venta.articulos}
            sucursalId={venta.sucursalActivaId}
            onAgregar={agregar}
          />
        </>
      )}
    </>
  );
}
