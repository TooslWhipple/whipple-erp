"use client";

import { useState } from "react";
import { MessageSquarePlus } from "lucide-react";

import {
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  ETIQUETA_ESTADO_ORDEN,
  ETIQUETA_ETAPA_PEDIDO,
  TONO_ESTADO_ORDEN,
  TONO_ETAPA_PEDIDO,
  type FuenteDeAviso,
} from "@/modulos/compras";
import { ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { formatFecha, formatMomento, formatNumero } from "@/nucleo/formato";

import { BarraDeEtapas, Dato, EntregaDelPedido } from "../comun/piezas";
import { ETIQUETA_ESTADO_DE_PAGO, TONO_ESTADO_DE_PAGO } from "../dominio/pedidos";
import type { DetalleDePedido } from "../dominio/tipos";
import { DialogoAvisoDelPortal } from "./dialogo-aviso";

/** El permiso del único aviso que el proveedor escribe. */
const PERMISO_AVISAR = "portales.proveedor-pedidos.avisar";

/**
 * De dónde llegó cada aviso, dicho al proveedor: sus propios canales en
 * segunda persona y los de la empresa por su área.
 */
const FUENTE_EN_PORTAL: Readonly<Record<FuenteDeAviso, string>> = {
  PORTAL_PROVEEDOR: "Tu aviso en el portal",
  CORREO_PROVEEDOR: "Tu correo",
  WHATSAPP_PROVEEDOR: "Tu WhatsApp",
  API_PAQUETERIA: "Paquetería",
  MANUAL: "Compras",
};

/**
 * Detalle de un pedido del proveedor: datos, partidas con lo pendiente, la
 * etapa y la bitácora. «Avisar estado» sale con su permiso, el pedido
 * abierto y `pedidos-y-backorder` prendida.
 */
export function DetalleDelPedido({
  pedido,
  proveedorId,
  conSeguimiento,
  onCerrar,
}: {
  pedido: DetalleDePedido;
  proveedorId: string;
  conSeguimiento: boolean;
  onCerrar: () => void;
}) {
  const [avisando, setAvisando] = useState(false);
  const { seguimiento } = pedido;

  const secciones = [
    {
      titulo: "Pedido",
      contenido: (
        <dl>
          <Dato etiqueta="Fecha del pedido">{formatFecha(pedido.fecha)}</Dato>
          <Dato etiqueta="Entrega">
            <EntregaDelPedido pedido={pedido} />
          </Dato>
          {seguimiento ? (
            <Dato etiqueta="Fecha estimada">{formatFecha(seguimiento.eta)}</Dato>
          ) : null}
          <Dato etiqueta="Piezas">
            {formatNumero(pedido.piezasRecibidas)} de {formatNumero(pedido.piezasPedidas)}{" "}
            recibidas · {formatNumero(pedido.piezasPendientes)} por entregar
          </Dato>
          <Dato etiqueta="Subtotal">
            <MoneyAmount valor={pedido.subtotal} />
          </Dato>
          <Dato etiqueta="IVA">
            <MoneyAmount valor={pedido.iva} />
          </Dato>
          <Dato etiqueta="Total">
            <MoneyAmount valor={pedido.total} className="font-medium" />
          </Dato>
          <Dato etiqueta="Pago">
            <StatusChip
              tono={TONO_ESTADO_DE_PAGO[pedido.estadoDePago]}
              etiqueta={ETIQUETA_ESTADO_DE_PAGO[pedido.estadoDePago]}
            />
          </Dato>
        </dl>
      ),
    },
    {
      titulo: "Partidas",
      contenido: (
        <ul className="divide-y divide-borde">
          {pedido.partidas.map((partida) => (
            <li key={partida.id} className="space-y-1 py-2 first:pt-0 last:pb-0">
              <p className="text-sm font-medium text-texto">{partida.descripcion}</p>
              <p className="flex flex-wrap justify-between gap-2 text-xs text-texto-secundario tabular-nums">
                <span>
                  {formatNumero(partida.cantidad)} {ETIQUETA_UNIDAD[partida.unidad]} ·{" "}
                  {formatNumero(partida.recibida)} recibidas ·{" "}
                  <span className={partida.pendiente > 0 ? "text-atencion" : ""}>
                    {formatNumero(partida.pendiente)} pendientes
                  </span>
                </span>
                <span>
                  <MoneyAmount valor={partida.importe} /> (pendiente{" "}
                  <MoneyAmount valor={partida.importePendiente} />)
                </span>
              </p>
            </li>
          ))}
        </ul>
      ),
    },
    ...(seguimiento
      ? [
          {
            titulo: "Etapa",
            contenido: <BarraDeEtapas seguimiento={seguimiento} />,
          },
          {
            titulo: "Bitácora",
            contenido:
              pedido.bitacora.length > 0 ? (
                <Timeline
                  eventos={pedido.bitacora.map((evento, i) => ({
                    id: `${evento.momento}-${i}`,
                    titulo: evento.etapa
                      ? ETIQUETA_ETAPA_PEDIDO[evento.etapa]
                      : evento.texto,
                    detalle: `${evento.etapa ? `${evento.texto} · ` : ""}${FUENTE_EN_PORTAL[evento.fuente]} · ${formatMomento(evento.momento)}${evento.eta ? ` · llegada estimada ${formatFecha(evento.eta)}` : ""}`,
                    tono: evento.etapa ? TONO_ETAPA_PEDIDO[evento.etapa] : "neutro",
                  }))}
                />
              ) : (
                <p className="text-sm text-texto-secundario">Sin avisos todavía.</p>
              ),
          },
        ]
      : []),
  ];

  const puedeAvisar = conSeguimiento && pedido.avisable;

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={pedido.folio}
        subtitulo={`Pedido del ${formatFecha(pedido.fecha)}`}
        estado={
          <span className="flex flex-wrap gap-2">
            <StatusChip
              tono={TONO_ESTADO_ORDEN[pedido.estado]}
              etiqueta={ETIQUETA_ESTADO_ORDEN[pedido.estado]}
            />
            {seguimiento ? (
              <StatusChip
                tono={TONO_ETAPA_PEDIDO[seguimiento.etapa]}
                etiqueta={seguimiento.etiqueta}
              />
            ) : null}
          </span>
        }
        secciones={secciones}
        acciones={
          puedeAvisar ? (
            <SoloConPermiso permiso={PERMISO_AVISAR}>
              <Button onClick={() => setAvisando(true)}>
                <MessageSquarePlus /> Avisar estado
              </Button>
            </SoloConPermiso>
          ) : undefined
        }
      />
      {puedeAvisar ? (
        <DialogoAvisoDelPortal
          abierto={avisando}
          onAbiertoChange={setAvisando}
          proveedorId={proveedorId}
          pedido={pedido}
        />
      ) : null}
    </>
  );
}
