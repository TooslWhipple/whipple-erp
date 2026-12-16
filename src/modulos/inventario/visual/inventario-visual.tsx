"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Grid3x3, ShoppingCart } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { repoProductos, repoProveedores } from "@/modulos/catalogos";
import {
  enTransitoPorProducto,
  repoOrdenesCompra,
  type OrdenCompra,
} from "@/modulos/compras";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import {
  repoAlmacenes,
  repoMovimientosInventario,
  repoReposiciones,
} from "../datos/repositorios";
import {
  DIAS_REPONER,
  ETIQUETA_NIVEL_COBERTURA,
  NIVELES_SEMAFORO_COBERTURA,
  OBJETIVO_COBERTURA_DIAS,
  TONO_NIVEL_COBERTURA,
  coberturaPorSucursal,
  type CoberturaCombinada,
} from "../dominio/cobertura";
import {
  ETIQUETA_ESTADO_REPOSICION,
  TONO_ESTADO_REPOSICION,
  autorizacionDeReposicion,
  estadoDeReposicion,
  importeDeReposicion,
} from "../dominio/reposicion";
import type { SolicitudDeReposicion } from "../dominio/tipos";
import {
  descripcionDeCobertura,
  filasVisibles,
  matrizDeCobertura,
  reposicionSugerida,
  tarjetasDeCobertura,
} from "./agregados";
import { DialogoCrearOrden } from "./crear-orden";
import { DialogoReposicion } from "./dialogo-reposicion";

const SIN_ORDENES: readonly OrdenCompra[] = [];

/** Una celda de la matriz: días y semáforo, «Sin consumo» o nada. */
function Celda({ celda }: { celda: CoberturaCombinada | null }) {
  if (!celda) {
    return <span className="text-texto-terciario">—</span>;
  }
  if (celda.dias === null) {
    return <span className="text-texto-secundario">Sin consumo</span>;
  }
  return (
    <StatusChip
      tono={TONO_NIVEL_COBERTURA[celda.nivel]}
      etiqueta={`${formatNumero(Math.round(celda.dias))} d`}
    />
  );
}

/**
 * Inventario visual (captura `p21-3`, decisiones 9 a 13 y 25): la matriz de
 * cobertura sucursal por familia, las tarjetas, la reposición sugerida y las
 * solicitudes de orden de compra con su autorización. Lee todas las sucursales
 * y respeta el alcance del usuario. Con `compras` apagado no suma tránsito ni
 * ofrece crear la orden. `reposicionInicial` resalta la solicitud de
 * `?reposicion=<id>`.
 */
export function PantallaInventarioVisual({
  reposicionInicial,
}: {
  reposicionInicial?: string;
}) {
  const clienteConsultas = useQueryClient();
  const { rol, usuario, sucursalActivaId } = useSesion();
  const conCompras = useModuloActivo("compras");
  const veReposicion = usePermiso("inventario.reposicion.ver");
  const creaOrdenes = usePermiso("compras.ordenes.crear");
  const hoy = hoyReal();

  const movimientos = useConsulta([repoMovimientosInventario.coleccion, "todas"], () =>
    repoMovimientosInventario.listarTodas(),
  );
  const ordenes = useConsulta([repoOrdenesCompra.coleccion, "todas", conCompras], () =>
    conCompras ? repoOrdenesCompra.listarTodas() : Promise.resolve(SIN_ORDENES),
  );
  const solicitudesTodas = useConsulta([repoReposiciones.coleccion, "todas"], () =>
    repoReposiciones.listarTodas(),
  );
  const productos = useLista(repoProductos);
  const proveedores = useLista(repoProveedores);
  const sucursales = useLista(repoSucursales);
  const almacenes = useLista(repoAlmacenes);
  const solicitudes = useLista(repoReposiciones);
  const autorizaciones = useLista(repoAutorizaciones);

  const [revisando, setRevisando] = useState(false);
  const [ordenando, setOrdenando] = useState<SolicitudDeReposicion | undefined>(
    undefined,
  );
  const [resaltadaId, setResaltadaId] = useState<string | undefined>(undefined);

  const alcance = useMemo(
    () => ({
      global: rol?.alcance === "GLOBAL",
      sucursalId: usuario?.sucursalId ?? null,
    }),
    [rol?.alcance, usuario?.sucursalId],
  );
  const filas = useMemo(
    () =>
      coberturaPorSucursal(
        movimientos.datos ?? [],
        productos.datos,
        hoy,
        enTransitoPorProducto(ordenes.datos ?? SIN_ORDENES),
      ),
    [movimientos.datos, productos.datos, hoy, ordenes.datos],
  );
  const porProducto = useMemo(
    () => new Map(productos.datos.map((p) => [p.id, p])),
    [productos.datos],
  );
  const matriz = matrizDeCobertura(filas, porProducto, sucursales.datos, alcance);
  const tarjetas = tarjetasDeCobertura(matriz, filasVisibles(filas, alcance));
  const renglones =
    sucursalActivaId === null
      ? []
      : reposicionSugerida(filas, sucursalActivaId, productos.datos);
  const general = almacenes.datos.find(
    (a) => a.sucursalId === sucursalActivaId && !a.proyectoId && a.activo,
  );
  const nombreSucursal = new Map(sucursales.datos.map((s) => [s.id, s.nombre]));
  // La de `?reposicion=`: solo si existe y el usuario puede ver la reposición.
  const inicial = veReposicion
    ? solicitudesTodas.datos?.find((s) => s.id === reposicionInicial)
    : undefined;
  const resaltada = resaltadaId ?? inicial?.id;
  const inicialDeOtra =
    inicial !== undefined &&
    sucursalActivaId !== null &&
    inicial.sucursalId !== sucursalActivaId
      ? inicial
      : undefined;

  const error =
    movimientos.error ?? productos.error ?? ordenes.error ?? solicitudes.error;
  const cargando = movimientos.cargando || productos.cargando || sucursales.cargando;

  return (
    <>
      <PageHeader
        titulo="Inventario visual"
        descripcion={descripcionDeCobertura(conCompras)}
      />

      <KpiRow>
        <KpiCard
          etiqueta="Familias con cobertura sana"
          valor={
            tarjetas.familiasSanas === null
              ? "—"
              : formatPorcentaje(tarjetas.familiasSanas, 0)
          }
          subtexto="de las celdas con consumo"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Productos en riesgo de faltante"
          valor={formatNumero(tarjetas.enRiesgo)}
          tono={tarjetas.enRiesgo > 0 ? "alerta" : "neutro"}
          subtexto={`cubren menos de ${DIAS_REPONER} días`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Sin existencia hoy"
          valor={formatNumero(tarjetas.sinExistencia)}
          tono={tarjetas.sinExistencia > 0 ? "peligro" : "neutro"}
          subtexto="productos con consumo y sin piezas"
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
        <div className="flex flex-col gap-4">
          <SectionCard
            titulo="Cobertura por sucursal y familia"
            extra={
              <span className="flex flex-wrap items-center gap-2">
                {NIVELES_SEMAFORO_COBERTURA.map((nivel) => (
                  <StatusChip
                    key={nivel}
                    tono={TONO_NIVEL_COBERTURA[nivel]}
                    etiqueta={ETIQUETA_NIVEL_COBERTURA[nivel]}
                  />
                ))}
              </span>
            }
          >
            {!conCompras ? (
              <p className="mb-3 text-sm text-texto-secundario">
                Compras está apagado: la cobertura solo cuenta la existencia, sin lo que
                viene en camino.
              </p>
            ) : null}
            {matriz.familias.length === 0 ? (
              <EmptyState
                icono={Grid3x3}
                titulo="Sin consumo que medir"
                descripcion="Cuando haya salidas a proyecto, aquí verás cuántos días cubre cada familia."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-texto-secundario">
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Sucursal
                      </th>
                      {matriz.familias.map((familia) => (
                        <th key={familia} scope="col" className="px-2 py-2 font-medium">
                          {familia}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-borde">
                    {[...matriz.filas, ...(matriz.total ? [matriz.total] : [])].map(
                      (fila) => (
                        <tr
                          key={fila.sucursalId ?? "total"}
                          className={cn(fila.sucursalId === null && "font-medium")}
                        >
                          <th
                            scope="row"
                            className="py-2 pr-4 text-left font-medium text-texto"
                          >
                            {fila.nombre}
                          </th>
                          {fila.celdas.map((celda, i) => (
                            <td key={matriz.familias[i]} className="px-2 py-2">
                              <Celda celda={celda} />
                            </td>
                          ))}
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {veReposicion ? (
            <SectionCard
              titulo="Reposición sugerida"
              extra={<Badge variant="outline">Conexión de demostración</Badge>}
            >
              <p className="mb-3 text-sm text-texto-secundario">
                Predicción simulada con el consumo real de la demo: lo que cubre menos de{" "}
                {DIAS_REPONER} días y cuánto pedir para cubrir {OBJETIVO_COBERTURA_DIAS}.
              </p>
              {sucursalActivaId === null ? (
                <p className="text-sm text-texto-secundario">
                  Elige una sucursal: la reposición y su orden de compra son por sucursal.
                </p>
              ) : renglones.length === 0 ? (
                <p className="text-sm text-texto-secundario">
                  Nada por reponer en{" "}
                  {nombreSucursal.get(sucursalActivaId) ?? "la sucursal"}.
                </p>
              ) : (
                <ul className="divide-y divide-borde">
                  {renglones.map((renglon) => (
                    <li
                      key={renglon.productoId}
                      className="grid grid-cols-[minmax(0,1fr)_8rem_6rem] items-center gap-3 py-2 max-sm:grid-cols-1"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-texto">
                          {renglon.descripcion}
                        </span>
                        <span className="text-xs text-texto-secundario">
                          {formatNumero(renglon.existencia)} en existencia
                          {renglon.enTransito > 0
                            ? ` · ${formatNumero(renglon.enTransito)} en camino`
                            : ""}
                        </span>
                      </span>
                      <span className="flex flex-col gap-1">
                        <span className="text-xs text-texto-secundario tabular-nums">
                          {formatNumero(Math.round(renglon.dias * 10) / 10)} días
                        </span>
                        <BarraProgreso
                          valor={renglon.avance}
                          tono="rojo"
                          etiqueta={`Cobertura de ${renglon.descripcion}`}
                        />
                      </span>
                      <span className="text-right text-texto tabular-nums">
                        {formatNumero(renglon.sugerida)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <SoloConPermiso permiso="inventario.reposicion.solicitar">
                <div className="mt-3 flex justify-end">
                  <Button
                    disabled={
                      sucursalActivaId === null || renglones.length === 0 || !general
                    }
                    onClick={() => setRevisando(true)}
                  >
                    {sucursalActivaId === null
                      ? "Elige una sucursal"
                      : "Revisar y autorizar"}
                  </Button>
                </div>
              </SoloConPermiso>
            </SectionCard>
          ) : null}

          {veReposicion ? (
            <SectionCard titulo="Órdenes sugeridas">
              {inicialDeOtra ? (
                <p className="mb-3 rounded-md bg-superficie-hundida px-3 py-2 text-sm text-texto">
                  La solicitud {inicialDeOtra.folio} es de{" "}
                  {nombreSucursal.get(inicialDeOtra.sucursalId) ??
                    inicialDeOtra.sucursalId}
                  : cambia a esa sucursal para verla y crear su orden.
                </p>
              ) : null}
              {solicitudes.datos.length === 0 ? (
                <p className="text-sm text-texto-secundario">
                  Aún no hay solicitudes de orden sugerida.
                </p>
              ) : (
                <ul className="divide-y divide-borde">
                  {[...solicitudes.datos]
                    .sort(
                      (a, b) =>
                        b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio),
                    )
                    .map((solicitud) => {
                      const estado = estadoDeReposicion(solicitud, autorizaciones.datos);
                      const autorizacion = autorizacionDeReposicion(
                        solicitud,
                        autorizaciones.datos,
                      );
                      return (
                        <li
                          key={solicitud.id}
                          className={cn(
                            "flex flex-wrap items-center gap-3 py-2",
                            solicitud.id === resaltada &&
                              "rounded-md bg-superficie-hundida px-2",
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium text-texto tabular-nums">
                              {solicitud.folio}
                            </span>
                            <span className="text-xs text-texto-secundario">
                              {formatFecha(solicitud.fecha)} ·{" "}
                              {nombreSucursal.get(solicitud.sucursalId) ??
                                solicitud.sucursalId}{" "}
                              · {solicitud.partidas.length} partidas
                            </span>
                          </span>
                          <MoneyAmount valor={importeDeReposicion(solicitud.partidas)} />
                          <StatusChip
                            tono={TONO_ESTADO_REPOSICION[estado]}
                            etiqueta={ETIQUETA_ESTADO_REPOSICION[estado]}
                          />
                          {autorizacion ? (
                            <Link
                              href={`/bandeja/autorizaciones?id=${autorizacion.id}`}
                              className={buttonVariants({ variant: "link", size: "sm" })}
                            >
                              Ver {autorizacion.folio} en la bandeja
                            </Link>
                          ) : null}
                          {solicitud.ordenId && conCompras ? (
                            <Link
                              href={`/compras/ordenes/${solicitud.ordenId}`}
                              className={buttonVariants({ variant: "link", size: "sm" })}
                            >
                              Ver la orden
                            </Link>
                          ) : null}
                          {estado === "AUTORIZADA" && conCompras && creaOrdenes ? (
                            <Button
                              size="sm"
                              disabled={sucursalActivaId !== solicitud.sucursalId}
                              onClick={() => {
                                setResaltadaId(solicitud.id);
                                setOrdenando(solicitud);
                              }}
                            >
                              <ShoppingCart />
                              {sucursalActivaId === null
                                ? "Elige una sucursal"
                                : "Crear orden de compra"}
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                </ul>
              )}
            </SectionCard>
          ) : null}
        </div>
      )}

      {general ? (
        <DialogoReposicion
          abierto={revisando}
          onAbiertoChange={setRevisando}
          renglones={renglones}
          almacenId={general.id}
          onSolicitada={(solicitud) => setResaltadaId(solicitud.id)}
        />
      ) : null}
      {ordenando ? (
        <DialogoCrearOrden
          abierto
          onAbiertoChange={(abrir) => {
            if (!abrir) setOrdenando(undefined);
          }}
          solicitud={ordenando}
          proveedores={proveedores.datos}
        />
      ) : null}
    </>
  );
}
