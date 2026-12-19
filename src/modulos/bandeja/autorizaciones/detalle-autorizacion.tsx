"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
  Timeline,
  type EventoTimeline,
  type TonoChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MODULOS } from "@/modulos/registro";
import {
  cancelarSolicitud,
  lineaDeTiempo,
  motivoParaNoResolver,
  nombreTipoAutorizacion,
  puedeCancelar,
  resolverPaso,
  type Autorizacion,
  type SituacionPaso,
} from "@/nucleo/autorizaciones";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { Rol, Sucursal, Usuario } from "@/nucleo/sesion/tipos";

import { ETIQUETA_ESTADO_AUTORIZACION, TONO_ESTADO_AUTORIZACION } from "./agregados";
import { RECHAZO_VACIO, esquemaRechazo, type RechazoFormulario } from "./esquemas";

const TONO_SITUACION: Record<SituacionPaso, TonoChip> = {
  HECHO: "verde",
  RECHAZADO: "rojo",
  ACTUAL: "ambar",
  PENDIENTE: "neutro",
};

function DialogoRechazo({
  abierto,
  onAbiertoChange,
  autorizacion,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  autorizacion: Autorizacion;
}) {
  const form = useForm<RechazoFormulario>({
    resolver: zodResolver(esquemaRechazo),
    defaultValues: RECHAZO_VACIO,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(RECHAZO_VACIO);
    }
  }, [abierto, form]);

  const rechazar = useMutacion({
    ejecutar: (valores: RechazoFormulario) =>
      resolverPaso(autorizacion.id, "RECHAZAR", valores.comentario),
    exito: (resuelta) => `Solicitud ${resuelta.folio} rechazada.`,
  });

  async function enviar(valores: RechazoFormulario) {
    const resultado = await rechazar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !rechazar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Rechazar la solicitud</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{autorizacion.folio}</span> ·{" "}
            {autorizacion.titulo}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <CampoFormulario
            etiqueta="Motivo del rechazo"
            htmlFor="rechazo-comentario"
            error={errors.comentario?.message}
            requerido
          >
            <Textarea id="rechazo-comentario" {...form.register("comentario")} />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={rechazar.pendiente}
            textoGuardar="Rechazar"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Detalle de una autorización: motivo, origen con su enlace, línea de tiempo de
 * los pasos y las acciones que corresponden a quien está en sesión.
 */
export function DetalleAutorizacion({
  autorizacion,
  usuario,
  rol,
  usuarios,
  sucursales,
  sucursalActivaId,
  onCerrar,
}: {
  autorizacion: Autorizacion;
  usuario: Usuario | undefined;
  rol: Rol | undefined;
  usuarios: readonly Usuario[];
  sucursales: readonly Sucursal[];
  sucursalActivaId: string | null;
  onCerrar: () => void;
}) {
  const [autorizando, setAutorizando] = useState(false);
  const [rechazando, setRechazando] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  const nombreDe = (id: string) => usuarios.find((u) => u.id === id)?.nombre ?? id;
  const eventos: EventoTimeline[] = lineaDeTiempo(autorizacion, nombreDe).map(
    (evento, indice) => ({
      id: `${autorizacion.id}-${indice}`,
      titulo: evento.titulo,
      detalle: evento.detalle,
      fecha: evento.momento?.slice(0, 10),
      tono: TONO_SITUACION[evento.situacion],
    }),
  );

  const usuarioId = usuario?.id ?? "";
  const sinPermisoPorQue = motivoParaNoResolver(autorizacion, usuarioId, rol);
  const puedeResolver = autorizacion.estado === "PENDIENTE" && sinPermisoPorQue === null;
  const puedeCancelarla = puedeCancelar(autorizacion, usuarioId);
  const sucursal = sucursales.find((s) => s.id === autorizacion.sucursalId);
  // El repositorio no escribe con «Todas»: hay que estar en la sucursal de la solicitud.
  const motivoSucursal =
    sucursalActivaId === null
      ? `Cambia a ${sucursal?.nombre ?? "su sucursal"} para resolver`
      : undefined;

  const resolver = useMutacion({
    ejecutar: () => resolverPaso(autorizacion.id, "AUTORIZAR"),
    exito: (resuelta) =>
      resuelta.estado === "AUTORIZADA"
        ? `Solicitud ${resuelta.folio} autorizada.`
        : `Paso autorizado en ${resuelta.folio}.`,
  });
  const cancelar = useMutacion({
    ejecutar: () => cancelarSolicitud(autorizacion.id),
    exito: (cancelada) => `Solicitud ${cancelada.folio} cancelada.`,
  });

  const acciones =
    puedeResolver || puedeCancelarla ? (
      <div className="flex flex-col gap-2">
        {motivoSucursal ? (
          <p className="text-xs text-texto-secundario">{motivoSucursal}</p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          {puedeCancelarla ? (
            <Button
              variant="outline"
              disabled={motivoSucursal !== undefined}
              onClick={() => setCancelando(true)}
            >
              Cancelar solicitud
            </Button>
          ) : null}
          {puedeResolver ? (
            <>
              <Button
                variant="outline"
                disabled={motivoSucursal !== undefined}
                onClick={() => setRechazando(true)}
              >
                Rechazar
              </Button>
              <Button
                disabled={motivoSucursal !== undefined}
                onClick={() => setAutorizando(true)}
              >
                Autorizar
              </Button>
            </>
          ) : null}
        </div>
      </div>
    ) : undefined;

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={`${autorizacion.folio} · ${autorizacion.titulo}`}
        subtitulo={`${nombreTipoAutorizacion(autorizacion.tipo, MODULOS)} · ${sucursal?.nombre ?? ""}`}
        estado={
          <StatusChip
            tono={TONO_ESTADO_AUTORIZACION[autorizacion.estado]}
            etiqueta={ETIQUETA_ESTADO_AUTORIZACION[autorizacion.estado]}
          />
        }
        acciones={acciones}
        secciones={[
          {
            titulo: "Qué se pide",
            contenido: (
              <div className="space-y-1">
                <p>{autorizacion.detalle}</p>
                {autorizacion.importe !== undefined ? (
                  <MoneyAmount valor={autorizacion.importe} className="font-medium" />
                ) : null}
              </div>
            ),
          },
          {
            titulo: "Motivo",
            contenido: (
              <p>
                {autorizacion.motivo}
                <span className="block text-xs text-texto-secundario">
                  Solicitó {nombreDe(autorizacion.solicitadaPor)}
                </span>
              </p>
            ),
          },
          {
            titulo: "Origen",
            contenido: (
              <Link
                href={autorizacion.origen.ruta}
                className="text-marca underline-offset-2 hover:underline"
              >
                {autorizacion.origen.etiqueta}
              </Link>
            ),
          },
          { titulo: "Pasos", contenido: <Timeline eventos={eventos} /> },
        ]}
      />

      <DialogoConfirmar
        abierto={autorizando}
        onAbiertoChange={setAutorizando}
        titulo={`¿Autorizar ${autorizacion.folio}?`}
        descripcion="Tu decisión queda registrada con tu nombre y se avisa a quien la solicitó cuando se resuelve el último paso."
        textoConfirmar="Autorizar"
        onConfirmar={async () => {
          const resultado = await resolver.ejecutar(undefined);
          if (resultado.ok) {
            setAutorizando(false);
          }
        }}
      />
      <DialogoConfirmar
        abierto={cancelando}
        onAbiertoChange={setCancelando}
        destructivo
        titulo={`¿Cancelar ${autorizacion.folio}?`}
        descripcion="La solicitud se cierra sin respuesta. Para volver a pedirla tendrás que crear una nueva."
        textoConfirmar="Cancelar solicitud"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(undefined);
          if (resultado.ok) {
            setCancelando(false);
          }
        }}
      />
      <DialogoRechazo
        abierto={rechazando}
        onAbiertoChange={setRechazando}
        autorizacion={autorizacion}
      />
    </>
  );
}
