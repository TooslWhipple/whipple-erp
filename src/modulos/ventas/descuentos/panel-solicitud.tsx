"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCheck, XCircle } from "lucide-react";

import {
  MoneyAmount,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMomento, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { DialogoMotivo } from "../comun/dialogo-motivo";
import {
  aplicarDescuentoAutorizado,
  invalidarSolicitudDeDescuento,
} from "../datos/servicios-descuentos";
import {
  ETIQUETA_ESTADO_DE_DESCUENTO,
  ETIQUETA_TIPO_DE_VENTA,
  TONO_ESTADO_DE_DESCUENTO,
  TONO_TIPO_DE_VENTA,
  textoDeMotivo,
  type EstadoDeDescuento,
  type SolicitudDeDescuento,
} from "../dominio/descuentos";
import { ETIQUETA_ESTADO_PEDIDO } from "../dominio/documentos";
import type { Pedido } from "../dominio/tipos";

const ID_MOTIVO_APLICAR = "descuento-aplicar-motivo";
const ID_MOTIVO_INVALIDAR = "descuento-invalidar-motivo";

/** Lo que el panel muestra de la solicitud, ya resuelto por la pantalla. */
export interface DetalleDeSolicitud {
  solicitud: SolicitudDeDescuento;
  estado: EstadoDeDescuento;
  autorizacion?: Autorizacion;
  pedido?: Pedido;
  cliente: string;
  nombres: ReadonlyMap<string, string>;
}

/**
 * Detalle de una solicitud: estado, pedido, partidas y los pasos de su
 * autorización. Solo quien la pidió la aplica (aceptada y sin aplicar; a los
 * demás el botón les dice quién) o la invalida (pendiente).
 */
export function PanelSolicitud({
  detalle,
  usuarioId,
  sinSucursal,
  onCerrar,
}: {
  detalle?: DetalleDeSolicitud;
  usuarioId: string | undefined;
  /** Con «Todas» no se escribe: el pedido y la autorización son de una sucursal. */
  sinSucursal: boolean;
  onCerrar: () => void;
}) {
  const vePedidos = usePermiso("ventas.pedidos.ver");
  const veBandeja = usePermiso("bandeja.autorizaciones.ver");
  const [invalidando, setInvalidando] = useState(false);
  const aplicar = useMutacion({
    ejecutar: aplicarDescuentoAutorizado,
    exito: (pedido) => `Descuento aplicado al pedido ${pedido.folio}.`,
  });
  const invalidar = useMutacion({
    ejecutar: ({ id, motivo }: { id: string; motivo: string }) =>
      invalidarSolicitudDeDescuento(id, motivo),
    exito: (solicitud) => `Solicitud ${solicitud.folio} invalidada.`,
  });

  if (!detalle) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }
  const { solicitud, estado, autorizacion, pedido, cliente, nombres } = detalle;
  const nombreDe = (id: string | undefined) => (id ? (nombres.get(id) ?? id) : "");
  const esQuienPidio =
    autorizacion !== undefined && autorizacion.solicitadaPor === usuarioId;
  const muestraAplicar = estado === "ACEPTADA" && !solicitud.aplicadaEn;
  const puedeInvalidar = esQuienPidio && estado === "PENDIENTE";
  const motivoSucursal = sinSucursal
    ? "Elige la sucursal de la solicitud para operarla."
    : undefined;
  const motivoQuienPidio = esQuienPidio
    ? undefined
    : `Solo quien pidió el descuento${autorizacion ? ` (${nombreDe(autorizacion.solicitadaPor)})` : ""} lo aplica al pedido.`;
  const motivoAplicar =
    motivoQuienPidio ??
    motivoSucursal ??
    (pedido && pedido.estado !== "ABIERTO"
      ? `El pedido está ${ETIQUETA_ESTADO_PEDIDO[pedido.estado].toLowerCase()}: el descuento ya no se aplica.`
      : undefined);

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={solicitud.folio}
        subtitulo={`${cliente} · ${formatMomento(solicitud.creadoEn)}`}
        estado={
          <StatusChip
            tono={TONO_ESTADO_DE_DESCUENTO[estado]}
            etiqueta={ETIQUETA_ESTADO_DE_DESCUENTO[estado]}
          />
        }
        secciones={[
          {
            titulo: "Solicitud",
            contenido: (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="text-texto-secundario">Pedido</dt>
                <dd>
                  {pedido && vePedidos ? (
                    <Link
                      href="/ventas/pedidos"
                      className="font-mono text-marca hover:underline"
                    >
                      {pedido.folio}
                    </Link>
                  ) : (
                    <span className="font-mono">
                      {pedido?.folio ?? solicitud.pedidoId}
                    </span>
                  )}
                  {pedido ? ` · ${ETIQUETA_ESTADO_PEDIDO[pedido.estado]}` : ""}
                </dd>
                <dt className="text-texto-secundario">Tipo</dt>
                <dd>
                  <StatusChip
                    tono={TONO_TIPO_DE_VENTA[solicitud.tipoDeVenta]}
                    etiqueta={ETIQUETA_TIPO_DE_VENTA[solicitud.tipoDeVenta]}
                  />
                </dd>
                <dt className="text-texto-secundario">Monto</dt>
                <dd>
                  <MoneyAmount valor={solicitud.monto} /> antes de IVA
                </dd>
                <dt className="text-texto-secundario">Motivo</dt>
                <dd>{textoDeMotivo(solicitud.motivo, solicitud.nota)}</dd>
                {solicitud.aplicadaEn ? (
                  <>
                    <dt className="text-texto-secundario">Aplicada</dt>
                    <dd>{formatMomento(solicitud.aplicadaEn)}</dd>
                  </>
                ) : null}
                {solicitud.invalidadaEn ? (
                  <>
                    <dt className="text-texto-secundario">Invalidada</dt>
                    <dd>
                      {formatMomento(solicitud.invalidadaEn)}
                      {solicitud.motivoDeInvalidacion
                        ? `: ${solicitud.motivoDeInvalidacion}`
                        : ""}
                    </dd>
                  </>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: "Partidas",
            contenido: (
              <ul className="flex flex-col divide-y divide-borde">
                {solicitud.partidas.map((partida) => {
                  const delPedido = pedido?.partidas[partida.indice];
                  return (
                    <li
                      key={partida.indice}
                      className="flex justify-between gap-3 py-1.5"
                    >
                      <span className="min-w-0 truncate">
                        {delPedido?.descripcion ?? `Partida ${partida.indice + 1}`}
                      </span>
                      <span className="shrink-0 text-texto-secundario tabular-nums">
                        {formatNumero(partida.piezas)} de{" "}
                        {formatNumero(delPedido?.cantidad ?? partida.piezas)} ·{" "}
                        {formatNumero(partida.porcentaje)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            ),
          },
          {
            titulo: "Autorización",
            contenido: autorizacion ? (
              <div className="flex flex-col gap-2">
                <ul className="flex flex-col gap-1">
                  {autorizacion.pasos.map((paso) => (
                    <li
                      key={paso.permiso}
                      className="flex flex-wrap justify-between gap-2"
                    >
                      <span>{paso.etiqueta}</span>
                      <span className="text-texto-secundario">
                        {paso.decision === undefined
                          ? "Pendiente"
                          : `${paso.decision === "AUTORIZAR" ? "Autorizó" : "Rechazó"} ${nombreDe(paso.resueltoPor)}`}
                        {paso.comentario ? `: ${paso.comentario}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <span className="text-texto-secundario">
                  Pidió {nombreDe(autorizacion.solicitadaPor)}.
                </span>
                {veBandeja ? (
                  <Link
                    href={`/bandeja/autorizaciones?id=${autorizacion.id}`}
                    className={buttonVariants({ variant: "link", size: "sm" })}
                  >
                    Ver {autorizacion.folio} en la bandeja
                  </Link>
                ) : (
                  <span className="font-mono text-xs">{autorizacion.folio}</span>
                )}
              </div>
            ) : (
              <span className="text-texto-secundario">Sin autorización registrada.</span>
            ),
          },
        ]}
        acciones={
          muestraAplicar || puedeInvalidar ? (
            <SoloConPermiso permiso="ventas.descuentos.solicitar">
              <div className="flex flex-wrap items-start gap-2">
                {muestraAplicar ? (
                  <div className="flex flex-col gap-1">
                    <Button
                      disabled={motivoAplicar !== undefined || aplicar.pendiente}
                      aria-describedby={motivoAplicar ? ID_MOTIVO_APLICAR : undefined}
                      onClick={() => void aplicar.ejecutar(solicitud.id)}
                    >
                      <CheckCheck aria-hidden />
                      Aplicar al pedido
                    </Button>
                    {motivoAplicar ? (
                      <MotivoDeshabilitado
                        id={ID_MOTIVO_APLICAR}
                        motivo={motivoAplicar}
                      />
                    ) : null}
                  </div>
                ) : null}
                {puedeInvalidar ? (
                  <div className="flex flex-col gap-1">
                    <Button
                      variant="outline"
                      disabled={motivoSucursal !== undefined || invalidar.pendiente}
                      aria-describedby={motivoSucursal ? ID_MOTIVO_INVALIDAR : undefined}
                      onClick={() => setInvalidando(true)}
                    >
                      <XCircle aria-hidden />
                      Invalidar
                    </Button>
                    {motivoSucursal ? (
                      <MotivoDeshabilitado
                        id={ID_MOTIVO_INVALIDAR}
                        motivo={motivoSucursal}
                      />
                    ) : null}
                  </div>
                ) : null}
              </div>
            </SoloConPermiso>
          ) : undefined
        }
      />
      <DialogoMotivo
        abierto={invalidando}
        onCerrar={() => setInvalidando(false)}
        titulo={`Invalidar ${solicitud.folio}`}
        descripcion="La solicitud se retira y su autorización se cancela en la bandeja."
        marcador="Por qué ya no se necesita el descuento"
        mensajeVacio="Escribe por qué se invalida la solicitud."
        tituloConfirmar="¿Invalidar la solicitud?"
        descripcionConfirmar="No se puede deshacer: para volver a pedir el descuento, haz una solicitud nueva."
        textoConfirmar="Invalidar"
        onConfirmar={async (motivo) =>
          (await invalidar.ejecutar({ id: solicitud.id, motivo })).ok
        }
      />
    </>
  );
}
