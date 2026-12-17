"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Pencil, TriangleAlert } from "lucide-react";

import {
  BarraProgreso,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoOrdenesCompra } from "@/modulos/compras";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { repoExpedientes } from "../datos/repositorios";
import { avanzarEmbarque } from "../datos/servicios";
import { Dato } from "../comun/piezas";
import { ETIQUETA_TIPO_CONTENEDOR } from "../dominio/catalogos";
import {
  ETIQUETA_ESTADO_EMBARQUE,
  TONO_ESTADO_EMBARQUE,
  avanceDe,
  siguienteEstado,
} from "../dominio/estados";
import {
  ETIQUETA_ESTADO_EXPEDIENTE,
  TONO_ESTADO_EXPEDIENTE,
  estadoDeExpediente,
} from "../dominio/expedientes";
import type { Embarque } from "../dominio/tipos";
import { mensajeDeAvance, textoDeAlerta, textoDeRuta } from "./agregados";

const ID_MOTIVO_AVANZAR = "embarque-avanzar-motivo";
const ID_MOTIVO_EDITAR = "embarque-editar-motivo";

/**
 * Detalle de un embarque (paso 11 del sub-plan 15): ruta, contenedores, la
 * orden y el expediente ligados, la alerta y la bitácora; «Avanzar» lo lleva
 * al estado siguiente y dice si avisó al seguimiento del pedido.
 */
export function PanelEmbarque({
  embarque,
  hoy,
  onCerrar,
  onEditar,
}: {
  embarque: Embarque | undefined;
  hoy: FechaISO;
  onCerrar: () => void;
  onEditar: (embarque: Embarque) => void;
}) {
  const { sucursalActivaId } = useSesion();
  const ordenes = useLista(repoOrdenesCompra);
  const expedientes = useLista(repoExpedientes);
  const conPedidos = useSolucionActiva("pedidos-y-backorder");
  const vePedidos = usePermiso("compras.pedidos.ver");
  const conExpedientes = useSolucionActiva("expedientes-aduanales");
  const veExpedientes = usePermiso("comercio-exterior.expedientes.ver");
  const [avance, setAvance] = useState<{ embarqueId: string; mensaje: string } | null>(
    null,
  );
  const avanzar = useMutacion({ ejecutar: avanzarEmbarque, exito: mensajeDeAvance });

  if (!embarque) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }

  const siguiente = siguienteEstado(embarque.estado);
  const sinSucursal = sucursalActivaId === null;
  const motivoSucursal = sinSucursal
    ? "Elige la sucursal del embarque para operarlo."
    : undefined;
  const motivoAvanzar =
    siguiente === undefined ? "El embarque está cerrado: ya no avanza." : motivoSucursal;
  const motivoEditar =
    embarque.estado === "CERRADO"
      ? "Un embarque cerrado ya no se edita."
      : motivoSucursal;
  const alerta = textoDeAlerta(embarque, hoy);
  const orden = ordenes.datos.find((o) => o.id === embarque.ordenCompraId);
  const expediente = expedientes.datos.find((x) => x.embarqueId === embarque.id);
  const mensaje = avance?.embarqueId === embarque.id ? avance.mensaje : undefined;

  async function avanzarEsteEmbarque(id: string) {
    const resultado = await avanzar.ejecutar(id);
    if (resultado.ok) {
      setAvance({ embarqueId: id, mensaje: mensajeDeAvance(resultado.salida) });
    }
  }

  const textoDeOrden = (() => {
    if (!embarque.ordenCompraId) return "Sin orden de compra";
    if (ordenes.cargando) return "Cargando…";
    if (ordenes.error || !orden) return "La orden ligada no está disponible.";
    return conPedidos && vePedidos ? (
      <Link
        href={`/compras/pedidos?id=${orden.id}`}
        className="font-mono text-marca hover:underline"
      >
        {orden.folio}
      </Link>
    ) : (
      <span className="font-mono">{orden.folio}</span>
    );
  })();

  const textoDeExpediente = (() => {
    if (expedientes.cargando) return "Cargando…";
    if (expedientes.error) return "No se pudo cargar el expediente.";
    if (!expediente) return "Sin expediente aduanal";
    const estado = estadoDeExpediente(expediente);
    return (
      <span className="flex flex-wrap items-center gap-2">
        {conExpedientes && veExpedientes ? (
          <Link
            href={`/comercio-exterior/expedientes?id=${expediente.id}`}
            className="font-mono text-marca hover:underline"
          >
            {expediente.referencia}
          </Link>
        ) : (
          <span className="font-mono">{expediente.referencia}</span>
        )}
        <StatusChip
          tono={TONO_ESTADO_EXPEDIENTE[estado]}
          etiqueta={ETIQUETA_ESTADO_EXPEDIENTE[estado]}
        />
      </span>
    );
  })();

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={embarque.referencia}
      subtitulo={`${embarque.mercancia} · ${embarque.proveedor}`}
      estado={
        <StatusChip
          tono={TONO_ESTADO_EMBARQUE[embarque.estado]}
          etiqueta={ETIQUETA_ESTADO_EMBARQUE[embarque.estado]}
        />
      }
      secciones={[
        ...(alerta
          ? [
              {
                titulo: "Alerta",
                contenido: (
                  <p
                    role="status"
                    className="flex items-start gap-2 rounded-md border border-atencion bg-atencion-sutil px-3 py-2"
                  >
                    <TriangleAlert
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-atencion"
                    />
                    {alerta}
                  </p>
                ),
              },
            ]
          : []),
        ...(mensaje
          ? [
              {
                titulo: "Último avance",
                contenido: (
                  <p role="status" className="rounded-md border border-borde px-3 py-2">
                    {mensaje}
                  </p>
                ),
              },
            ]
          : []),
        {
          titulo: "Ruta",
          contenido: (
            <div className="space-y-3">
              <BarraProgreso
                valor={avanceDe(embarque.estado)}
                etiqueta={`Avance de ${embarque.referencia}`}
              />
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <Dato etiqueta="Ruta">{textoDeRuta(embarque)}</Dato>
                <Dato etiqueta="Naviera">{embarque.naviera}</Dato>
                <Dato etiqueta="Booking">
                  <span className="font-mono">{embarque.booking}</span>
                </Dato>
                <Dato etiqueta="BL">
                  <span className="font-mono">{embarque.bl}</span>
                </Dato>
                <Dato etiqueta="ETD">{formatFecha(embarque.etd)}</Dato>
                <Dato etiqueta="ETA">{formatFecha(embarque.eta)}</Dato>
                <Dato etiqueta="En el estado desde">
                  {formatFecha(embarque.estadoDesde)}
                </Dato>
              </dl>
            </div>
          ),
        },
        {
          titulo: "Contenedores",
          contenido: (
            <ul className="space-y-1">
              {embarque.contenedores.map((c) => (
                <li key={c.numero} className="flex justify-between gap-3">
                  <span className="font-mono">{c.numero}</span>
                  <span className="text-texto-secundario">
                    {ETIQUETA_TIPO_CONTENEDOR[c.tipo]}
                  </span>
                </li>
              ))}
            </ul>
          ),
        },
        {
          titulo: "Orden y aduana",
          contenido: (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <Dato etiqueta="Orden de compra">{textoDeOrden}</Dato>
              <Dato etiqueta="Expediente">{textoDeExpediente}</Dato>
            </dl>
          ),
        },
        {
          titulo: "Bitácora",
          contenido: (
            <Timeline
              eventos={embarque.bitacora.map((evento, i) => ({
                id: `${i}`,
                titulo: ETIQUETA_ESTADO_EMBARQUE[evento.estado],
                detalle: evento.texto,
                fecha: evento.momento.slice(0, 10),
                tono: TONO_ESTADO_EMBARQUE[evento.estado],
              }))}
            />
          ),
        },
      ]}
      acciones={
        <div className="flex flex-wrap items-start gap-2">
          <SoloConPermiso permiso="comercio-exterior.embarques.editar">
            <div className="flex flex-col gap-1">
              <Button
                variant="outline"
                disabled={motivoEditar !== undefined}
                aria-describedby={motivoEditar ? ID_MOTIVO_EDITAR : undefined}
                onClick={() => onEditar(embarque)}
              >
                <Pencil aria-hidden />
                Editar
              </Button>
              {motivoEditar ? (
                <MotivoDeshabilitado id={ID_MOTIVO_EDITAR} motivo={motivoEditar} />
              ) : null}
            </div>
          </SoloConPermiso>
          <SoloConPermiso permiso="comercio-exterior.embarques.avanzar">
            <div className="flex flex-col gap-1">
              <Button
                disabled={motivoAvanzar !== undefined || avanzar.pendiente}
                aria-describedby={motivoAvanzar ? ID_MOTIVO_AVANZAR : undefined}
                onClick={() => void avanzarEsteEmbarque(embarque.id)}
              >
                <ArrowRight aria-hidden />
                {siguiente
                  ? `Avanzar a «${ETIQUETA_ESTADO_EMBARQUE[siguiente]}»`
                  : "Avanzar"}
              </Button>
              {motivoAvanzar ? (
                <MotivoDeshabilitado id={ID_MOTIVO_AVANZAR} motivo={motivoAvanzar} />
              ) : null}
            </div>
          </SoloConPermiso>
        </div>
      }
    />
  );
}
