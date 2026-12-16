"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarClock, Mail, MessageSquarePlus } from "lucide-react";
import { useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  PanelDetalle,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad, formatFecha, formatMomento } from "@/nucleo/formato";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { Dato } from "../comun/piezas";
import {
  cambiarFechaComprometidaDePedido,
  pedirAvisoAlProveedor,
} from "../datos/servicios-pedidos";
import {
  ETAPAS_DE_PEDIDO,
  ETIQUETA_ETAPA_PEDIDO,
  ETIQUETA_FUENTE_AVISO,
  TONO_ETAPA_PEDIDO,
  type EtapaDePedido,
} from "../dominio/pedidos";
import type { FilaPedido } from "./agregados";
import { DialogoAviso } from "./dialogo-aviso";
import { esquemaFechaComprometida, type FechaComprometidaFormulario } from "./esquemas";

/** Barra de seis etapas con la actual resaltada y las anteriores rellenas. */
export function BarraDeEtapas({
  etapa,
  etiqueta,
}: {
  etapa: EtapaDePedido;
  etiqueta: string;
}) {
  const actual = ETAPAS_DE_PEDIDO.indexOf(etapa);
  return (
    <div className="flex min-w-36 flex-col gap-1">
      <div
        role="img"
        aria-label={`Etapa: ${etiqueta}`}
        className="grid grid-cols-6 gap-0.5"
      >
        {ETAPAS_DE_PEDIDO.map((e, i) => (
          <span
            key={e}
            title={ETIQUETA_ETAPA_PEDIDO[e]}
            className={cn(
              "h-1.5 rounded-full",
              i < actual && "bg-informacion/50",
              i === actual && (e === "ENTREGADO" ? "bg-exito" : "bg-informacion"),
              i > actual && "bg-superficie-hundida",
            )}
          />
        ))}
      </div>
      <span className="text-xs text-texto-secundario">{etiqueta}</span>
    </div>
  );
}

/**
 * Detalle de un pedido abierto: datos, etapa, bitácora y las acciones según
 * permiso (decisión 17). Con «Todas las sucursales» no hay acciones de
 * escritura (decisión 8).
 */
export function PanelPedido({
  fila,
  onCerrar,
}: {
  fila: FilaPedido;
  onCerrar: () => void;
}) {
  const { orden, seguimiento } = fila;
  const { sucursalActivaId } = useSesion();
  const operable = sucursalActivaId !== null;
  const puedeActualizar = usePermiso("compras.pedidos.actualizar") && operable;
  const puedeComprometer = usePermiso("compras.pedidos.comprometer") && operable;
  const [avisando, setAvisando] = useState(false);
  const [comprometiendo, setComprometiendo] = useState(false);

  const pedirAviso = useMutacion({
    ejecutar: () => pedirAvisoAlProveedor(orden.id),
    exito: (m) =>
      m.estado === "ENVIADO"
        ? "Se pidió el aviso al proveedor por correo."
        : `El correo no salió: ${m.motivoFalla ?? "sin motivo"}`,
  });

  const eventos = [...seguimiento.bitacora]
    .sort((a, b) => b.momento.localeCompare(a.momento))
    .map((evento, i) => ({
      id: `${evento.momento}-${i}`,
      titulo: evento.etapa ? ETIQUETA_ETAPA_PEDIDO[evento.etapa] : evento.texto,
      detalle: `${evento.etapa ? `${evento.texto} · ` : ""}${ETIQUETA_FUENTE_AVISO[evento.fuente]} · ${formatMomento(evento.momento)}${evento.automatico ? " · lectura automática" : ""}`,
      tono: evento.etapa ? TONO_ETAPA_PEDIDO[evento.etapa] : ("neutro" as const),
    }));

  const secciones = [
    {
      titulo: "Pedido",
      contenido: (
        <dl>
          <Dato etiqueta="Proveedor">{fila.proveedor}</Dato>
          <Dato etiqueta="Destino">{fila.almacen}</Dato>
          <Dato etiqueta="Por recibir">
            {formatCantidad(fila.partidas, "partida", "partidas")} ·{" "}
            {formatCantidad(fila.piezas, "pieza", "piezas")}
          </Dato>
          <Dato etiqueta="Fecha de la orden">{formatFecha(orden.fecha)}</Dato>
          <Dato etiqueta="Fecha comprometida">
            {formatFecha(seguimiento.fechaComprometida)}
          </Dato>
          <Dato etiqueta="Fecha estimada">
            {formatFecha(seguimiento.eta)}
            {fila.retraso > 0 ? (
              <span className="text-peligro">
                {" "}
                · {formatCantidad(fila.retraso, "día", "días")} de retraso
              </span>
            ) : null}
          </Dato>
          <Dato etiqueta="Último aviso">{ETIQUETA_FUENTE_AVISO[seguimiento.fuente]}</Dato>
          {seguimiento.transportista ? (
            <Dato etiqueta="Transportista">{seguimiento.transportista}</Dato>
          ) : null}
        </dl>
      ),
    },
    {
      titulo: "Etapa",
      contenido: <BarraDeEtapas etapa={fila.etapa} etiqueta={fila.etiquetaEtapa} />,
    },
    {
      titulo: "Bitácora",
      contenido:
        eventos.length > 0 ? (
          <Timeline eventos={eventos} />
        ) : (
          <p className="text-sm text-texto-secundario">
            Sin avisos todavía: el seguimiento es el de omisión.
          </p>
        ),
    },
  ];

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={orden.folio}
        subtitulo={`${fila.productoPrincipal} · ${fila.proveedor}`}
        estado={
          <span className="flex flex-wrap gap-2">
            <StatusChip
              tono={TONO_ETAPA_PEDIDO[fila.etapa]}
              etiqueta={fila.etiquetaEtapa}
            />
            {fila.retraso > 0 ? (
              <StatusChip
                tono="rojo"
                etiqueta={`${formatCantidad(fila.retraso, "día", "días")} de retraso`}
              />
            ) : null}
          </span>
        }
        secciones={secciones}
        acciones={
          puedeActualizar || puedeComprometer ? (
            <div className="flex flex-wrap justify-end gap-2">
              {puedeActualizar ? (
                <>
                  <Badge variant="outline">Conexión de demostración</Badge>
                  <Button
                    variant="outline"
                    disabled={pedirAviso.pendiente}
                    onClick={() => void pedirAviso.ejecutar(undefined)}
                  >
                    <Mail /> Pedir aviso al proveedor
                  </Button>
                </>
              ) : null}
              {puedeComprometer ? (
                <Button variant="outline" onClick={() => setComprometiendo(true)}>
                  <CalendarClock /> Cambiar fecha comprometida
                </Button>
              ) : null}
              {puedeActualizar ? (
                <Button onClick={() => setAvisando(true)}>
                  <MessageSquarePlus /> Registrar aviso
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      />
      <DialogoAviso abierto={avisando} onAbiertoChange={setAvisando} orden={orden} />
      <DialogoFechaComprometida
        abierto={comprometiendo}
        onAbiertoChange={setComprometiendo}
        ordenId={orden.id}
        folio={orden.folio}
        actual={seguimiento.fechaComprometida}
      />
    </>
  );
}

/** Cambiar la fecha comprometida pide motivo y queda en la bitácora (decisión 5). */
function DialogoFechaComprometida({
  abierto,
  onAbiertoChange,
  ordenId,
  folio,
  actual,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  ordenId: string;
  folio: string;
  actual: string;
}) {
  const form = useForm<FechaComprometidaFormulario>({
    resolver: zodResolver(esquemaFechaComprometida),
    defaultValues: { fecha: actual, motivo: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) form.reset({ fecha: actual, motivo: "" });
  }, [abierto, actual, form]);

  const cambiar = useMutacion({
    ejecutar: (valores: FechaComprometidaFormulario) =>
      cambiarFechaComprometidaDePedido(ordenId, valores.fecha, valores.motivo),
    exito: `Fecha comprometida de ${folio} actualizada.`,
  });

  async function enviar(valores: FechaComprometidaFormulario) {
    const resultado = await cambiar.ejecutar(valores);
    if (resultado.ok) onAbiertoChange(false);
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !cambiar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar la fecha comprometida de {folio}</DialogTitle>
          <DialogDescription>
            Compras valida antes de cambiar una fecha comprometida: el cambio y su motivo
            quedan en la bitácora del pedido.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Nueva fecha comprometida"
            htmlFor="comprometida-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input id="comprometida-fecha" type="date" {...form.register("fecha")} />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Motivo"
            htmlFor="comprometida-motivo"
            requerido
            error={errors.motivo?.message}
          >
            <Textarea id="comprometida-motivo" rows={3} {...form.register("motivo")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={cambiar.pendiente}
            textoGuardar="Cambiar fecha"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
