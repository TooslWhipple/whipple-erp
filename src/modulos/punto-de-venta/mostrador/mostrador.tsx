"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { PackageSearch, ShoppingCart, X } from "lucide-react";

import {
  CampoFormulario,
  DataTable,
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  MoneyAmount,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ETIQUETA_UNIDAD,
  ID_CLIENTE_PUBLICO_EN_GENERAL,
  repoClientes,
} from "@/modulos/catalogos";
import {
  ETIQUETA_SEMAFORO,
  TONO_SEMAFORO,
  bancosParaCuenta,
  repoCuentasBancarias,
  resumenDeCreditoDeCliente,
  vencimientoSugerido,
} from "@/modulos/finanzas";
import {
  importePartida,
  reglasDePuntos,
  saldoDePuntos,
  tipoDeVentaDeCliente,
  valorDeCanje,
  type PartidaVenta,
  type Promocion,
} from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";

import { AvisoSinSucursal } from "../comun/avisos-de-sucursal";
import { CajasPorAbrir } from "../comun/cajas-por-abrir";
import { PanelDeCobro } from "../comun/panel-de-cobro";
import { TicketDeVenta } from "../comun/ticket-de-venta";
import { useVenta } from "../comun/use-venta";
import { buscarArticulos } from "../dominio/busqueda";
import { estadoDePeso, pesoRealSimulado, pesoTeorico } from "../dominio/conversion";
import type { CobroDeMostrador } from "../dominio/venta";
import type { ArticuloDeMostrador } from "../datos/lectura";
import type { ResultadoDeVenta } from "../datos/servicios-venta";
import { CantidadDeLinea } from "./cantidad-de-linea";
import { Conversor } from "./conversor";
import { PanelDeBascula } from "./panel-de-bascula";
import { PuntosACanjear } from "./puntos-a-canjear";

/** Tarjetas de producto que se muestran a la vez. */
const TARJETAS_VISIBLES = 9;

interface FilaPedido {
  articulo: ArticuloDeMostrador;
  cantidad: number;
  partida: PartidaVenta;
  promocion?: Promocion;
  peso: number;
}

/**
 * Mostrador con báscula (decisiones 10 a 13 del sub-plan 14; de la captura
 * del mostrador, con el diseño propio del ERP): buscador, conversor de
 * unidades, pedido con promociones y canje, báscula simulada, cobro y ticket.
 */
export function PantallaMostrador() {
  const clienteConsultas = useQueryClient();
  const [clienteId, setClienteId] = useState(ID_CLIENTE_PUBLICO_EN_GENERAL);
  const [porCobrar, setPorCobrar] = useState(false);
  const [puntos, setPuntos] = useState<{ valor?: number; valido: boolean }>({
    valido: true,
  });
  const [busqueda, setBusqueda] = useState("");
  const [elegidoId, setElegidoId] = useState<string | undefined>(undefined);
  const [lectura, setLectura] = useState(0);
  const [confirmadoPara, setConfirmadoPara] = useState<string | undefined>(undefined);
  const [resultado, setResultado] = useState<ResultadoDeVenta | undefined>(undefined);
  const [ventasHechas, setVentasHechas] = useState(0);
  const idMotivoAgregar = useId();

  const clientes = useLista(repoClientes);
  const bancos = useLista(repoCuentasBancarias);
  const reglas = useConsulta(["punto-de-venta", "reglas-de-puntos"], reglasDePuntos);
  const conCredito = useSolucionActiva("credito-y-estado-de-cuenta");
  const conPuntos = useSolucionActiva("programa-de-puntos");
  const resumen = useConsulta(["punto-de-venta", "credito", clienteId], () =>
    resumenDeCreditoDeCliente(clienteId),
  );
  const saldo = useConsulta(["punto-de-venta", "puntos", clienteId], () =>
    saldoDePuntos(clienteId),
  );

  const cliente = clientes.datos.find((c) => c.id === clienteId);
  const regla =
    cliente && reglas.datos
      ? reglas.datos.find((r) => r.tipoDeVenta === tipoDeVentaDeCliente(cliente))
      : undefined;
  const valorDelCanje =
    puntos.valor !== undefined && regla ? valorDeCanje(puntos.valor, regla) : 0;
  const venta = useVenta({ canal: "MOSTRADOR", clienteId, porCobrar, valorDelCanje });

  const cargando =
    venta.cargando || clientes.cargando || bancos.cargando || reglas.cargando;
  const error = venta.error ?? clientes.error ?? bancos.error ?? reglas.error;
  const fechaHoy = hoy();

  const porId = useMemo(
    () => new Map(venta.articulos.map((articulo) => [articulo.producto.id, articulo])),
    [venta.articulos],
  );
  const encontrados = buscarArticulos(
    venta.articulos.map((a) => a.producto),
    new Map(venta.articulos.map((a) => [a.producto.id, a.existencia])),
    busqueda,
  );
  const elegido = elegidoId ? porId.get(elegidoId) : undefined;
  const pesos = venta.articulos.flatMap((a) => (a.peso ? [a.peso] : []));
  const teorico = pesoTeorico(venta.carrito, pesos);
  const semillaDePeso = venta.carrito
    .map((l) => `${l.productoId}:${l.cantidad}`)
    .join("|");
  const real = pesoRealSimulado(teorico, semillaDePeso, lectura);
  const llaveDeLectura = `${semillaDePeso}#${lectura}`;
  const confirmado = confirmadoPara === llaveDeLectura;
  const porRevisar =
    teorico > 0 && estadoDePeso(teorico, real) === "REVISAR" && !confirmado;
  const esPublico = clienteId === ID_CLIENTE_PUBLICO_EN_GENERAL;
  const vencimiento =
    cliente && cliente.diasCredito > 0
      ? vencimientoSugerido(fechaHoy, cliente.diasCredito)
      : undefined;

  const filas: FilaPedido[] = venta.cotizacion
    ? venta.carrito.flatMap((linea, indice) => {
        const articulo = porId.get(linea.productoId);
        const partida = venta.cotizacion?.partidas[indice];
        if (!articulo || !partida) return [];
        return [
          {
            articulo,
            cantidad: linea.cantidad,
            partida,
            promocion: venta.cotizacion?.promociones[indice],
            peso: pesoTeorico([linea], pesos),
          },
        ];
      })
    : [];

  const cambiarPuntos = useCallback(
    (valor: number | undefined, valido: boolean) => setPuntos({ valor, valido }),
    [],
  );

  async function cobrar(cobro: CobroDeMostrador | undefined) {
    const hecha = await venta.cobrar({
      cobro,
      ...(puntos.valor !== undefined && conPuntos && !esPublico
        ? { puntosACanjear: puntos.valor }
        : {}),
      ...(teorico > 0 ? { pesoTeorico: teorico, pesoReal: real } : {}),
    });
    if (hecha) {
      setResultado(hecha);
      setVentasHechas((n) => n + 1);
      setLectura(0);
      setConfirmadoPara(undefined);
      setPorCobrar(false);
    }
  }

  const columnas: ColumnDef<FilaPedido>[] = [
    {
      id: "producto",
      header: "Producto",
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
            id={`cantidad-${row.original.articulo.producto.id}`}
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
      id: "precio",
      header: "Precio",
      accessorFn: (f) => f.partida.precioUnitario,
      cell: ({ row }) => <MoneyAmount valor={row.original.partida.precioUnitario} />,
      meta: { alinear: "derecha" },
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
      id: "peso",
      header: "Peso teórico",
      accessorFn: (f) => f.peso,
      cell: ({ row }) =>
        row.original.peso > 0 ? (
          <span className="tabular-nums">{formatNumero(row.original.peso)} kg</span>
        ) : (
          <span className="text-texto-secundario">Sin peso</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "promocion",
      header: "Promoción",
      accessorFn: (f) => f.promocion?.nombre ?? "",
      cell: ({ row }) =>
        row.original.promocion ? (
          <StatusChip
            tono="morado"
            etiqueta={`${row.original.promocion.nombre} · ${formatNumero(row.original.promocion.descuento)}%`}
          />
        ) : (
          <span className="text-texto-secundario">Sin promoción</span>
        ),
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

  const motivoDeCobro = porRevisar
    ? "Confirma el peso antes de cobrar."
    : !puntos.valido
      ? "Revisa los puntos a canjear."
      : undefined;
  const bancosDeLaSucursal = venta.sucursalActivaId
    ? bancosParaCuenta(bancos.datos, {
        sucursalId: venta.sucursalActivaId,
        moneda: "MXN",
      })
    : [];

  return (
    <>
      <div {...(resultado ? { "data-no-imprimir": true } : {})}>
        <PageHeader
          titulo="Mostrador"
          descripcion="Venta por pieza, kilo o metro con la báscula en línea."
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
        <SectionCard titulo="Pedido de mostrador">
          <p className="text-sm text-texto-secundario">Cargando el catálogo…</p>
        </SectionCard>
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
            className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]"
          >
            <div className="flex min-w-0 flex-col gap-4">
              <SectionCard titulo="Productos">
                <div className="flex flex-col gap-3">
                  <CampoFormulario
                    etiqueta="Buscar producto, medida o calibre"
                    htmlFor="mostrador-buscar"
                  >
                    <Input
                      id="mostrador-buscar"
                      type="search"
                      value={busqueda}
                      onChange={(evento) => setBusqueda(evento.target.value)}
                      placeholder="Varilla 3/8, calibre 12…"
                    />
                  </CampoFormulario>
                  {venta.articulos.length === 0 ? (
                    <EmptyState
                      icono={PackageSearch}
                      titulo="Sin productos para vender"
                      descripcion="El catálogo no tiene productos inventariables activos."
                    />
                  ) : encontrados.length === 0 ? (
                    <EmptyState
                      icono={PackageSearch}
                      titulo="Sin resultados"
                      descripcion="Prueba con otra palabra, medida o calibre."
                    />
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {encontrados
                        .slice(0, TARJETAS_VISIBLES)
                        .map(({ producto, existencia, enStock }) => {
                          const articulo = porId.get(producto.id);
                          return (
                            <li
                              key={producto.id}
                              className={
                                elegidoId === producto.id
                                  ? "flex flex-col gap-2 rounded-lg border border-marca bg-marca-sutil p-3"
                                  : "flex flex-col gap-2 rounded-lg border border-borde bg-superficie p-3"
                              }
                            >
                              <button
                                type="button"
                                className="flex flex-col items-start gap-0.5 text-left"
                                aria-pressed={elegidoId === producto.id}
                                onClick={() => setElegidoId(producto.id)}
                              >
                                <span className="text-sm font-medium">
                                  {producto.descripcion}
                                </span>
                                <span className="font-mono text-xs text-texto-secundario">
                                  {producto.clave} · {ETIQUETA_UNIDAD[producto.unidad]}
                                </span>
                              </button>
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <StatusChip
                                  tono={enStock ? "verde" : "neutro"}
                                  etiqueta={
                                    enStock
                                      ? `En stock: ${formatNumero(existencia)}`
                                      : "Sin stock"
                                  }
                                />
                                {articulo?.peso ? (
                                  <span className="text-texto-secundario">
                                    {formatNumero(articulo.peso.kgPorPieza)} kg por{" "}
                                    {ETIQUETA_UNIDAD[producto.unidad]}
                                  </span>
                                ) : null}
                                {articulo?.promocion ? (
                                  <StatusChip
                                    tono="morado"
                                    etiqueta={`${formatNumero(articulo.promocion.descuento)}% de contado`}
                                  />
                                ) : null}
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={!enStock}
                                aria-describedby={
                                  enStock
                                    ? undefined
                                    : `${idMotivoAgregar}-${producto.id}`
                                }
                                onClick={() => venta.agregar(producto.id, 1)}
                              >
                                Agregar
                              </Button>
                              {enStock ? null : (
                                <MotivoDeshabilitado
                                  id={`${idMotivoAgregar}-${producto.id}`}
                                  motivo="Sin existencia en el mostrador."
                                />
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  )}
                </div>
              </SectionCard>

              <Conversor
                articulo={elegido}
                onAgregar={(cantidad) =>
                  elegido && venta.agregar(elegido.producto.id, cantidad)
                }
              />

              <SectionCard titulo="Pedido de mostrador">
                <div className="flex flex-col gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <CampoFormulario etiqueta="Cliente" htmlFor="mostrador-cliente">
                      <SelectorBuscable
                        id="mostrador-cliente"
                        opciones={clientes.datos
                          .filter((c) => c.activo)
                          .sort((a, b) =>
                            a.id === ID_CLIENTE_PUBLICO_EN_GENERAL
                              ? -1
                              : b.id === ID_CLIENTE_PUBLICO_EN_GENERAL
                                ? 1
                                : a.nombre.localeCompare(b.nombre, "es"),
                          )
                          .map((c) => ({
                            valor: c.id,
                            etiqueta: c.nombre,
                            descripcion: c.rfc,
                          }))}
                        valor={clienteId}
                        onChange={(valor) => {
                          setClienteId(valor);
                          setPuntos({ valido: true });
                        }}
                        marcador="Buscar cliente"
                      />
                    </CampoFormulario>
                    {conPuntos && !esPublico && saldo.datos !== undefined ? (
                      <PuntosACanjear
                        key={clienteId}
                        saldo={saldo.datos}
                        valorEnPesos={valorDelCanje}
                        onChange={cambiarPuntos}
                      />
                    ) : null}
                  </div>
                  {conCredito && resumen.datos?.linea ? (
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-texto-secundario">Crédito:</span>
                      <StatusChip
                        tono={TONO_SEMAFORO[resumen.datos.semaforo]}
                        etiqueta={ETIQUETA_SEMAFORO[resumen.datos.semaforo]}
                      />
                      {resumen.datos.disponible !== undefined ? (
                        <span className="text-texto-secundario">
                          Disponible <MoneyAmount valor={resumen.datos.disponible} />
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  <DataTable
                    columnas={columnas}
                    datos={filas}
                    idDeFila={(f) => f.articulo.producto.id}
                    ocultarEnMovil={["peso", "promocion"]}
                    vacio={
                      <EmptyState
                        icono={ShoppingCart}
                        titulo="El pedido está vacío"
                        descripcion="Agrega productos desde las tarjetas o el conversor."
                      />
                    }
                  />
                  {venta.cotizacion ? (
                    <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-sm">
                      <dt className="text-texto-secundario">Subtotal</dt>
                      <dd className="text-right">
                        <MoneyAmount valor={venta.cotizacion.totales.subtotal} />
                      </dd>
                      <dt className="text-texto-secundario">Descuento</dt>
                      <dd className="text-right">
                        <MoneyAmount valor={-venta.cotizacion.totales.descuento} />
                      </dd>
                      <dt className="text-texto-secundario">IVA</dt>
                      <dd className="text-right">
                        <MoneyAmount valor={venta.cotizacion.totales.iva} />
                      </dd>
                      <dt className="font-medium">Total</dt>
                      <dd className="text-right">
                        <MoneyAmount
                          valor={venta.cotizacion.totales.total}
                          className="font-semibold"
                        />
                      </dd>
                    </dl>
                  ) : null}
                </div>
              </SectionCard>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <PanelDeBascula
                teorico={teorico}
                real={real}
                confirmado={confirmado}
                onPesarDeNuevo={() => setLectura((n) => n + 1)}
                onConfirmar={() => setConfirmadoPara(llaveDeLectura)}
              />
              <SoloConPermiso
                permiso="punto-de-venta.mostrador.vender"
                alterno={
                  <SectionCard titulo="Cobro">
                    <p className="text-sm text-texto-secundario">
                      Tu rol solo consulta el mostrador.
                    </p>
                  </SectionCard>
                }
              >
                <PanelDeCobro
                  key={ventasHechas}
                  total={venta.cotizacion?.totales.total}
                  bancos={bancosDeLaSucursal}
                  vencimiento={vencimiento}
                  motivoDeshabilitado={motivoDeCobro}
                  pendiente={venta.pendiente}
                  onPorCobrarChange={setPorCobrar}
                  onCobrar={(cobro) => void cobrar(cobro)}
                />
              </SoloConPermiso>
            </div>
          </div>
        </>
      )}
    </>
  );
}
