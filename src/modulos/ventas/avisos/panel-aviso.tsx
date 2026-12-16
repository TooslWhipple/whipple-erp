"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Pencil, Send } from "lucide-react";

import {
  DialogoConfirmar,
  PanelDetalle,
  StatusChip,
  VistaTelefono,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMomento } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_DE_AVISO,
  ETIQUETA_EVENTO_DE_AVISO,
  motivoSinEnvio,
  type AvisoWhatsapp,
} from "../dominio/avisos";
import { descartarAviso, editarAviso, enviarAviso } from "../datos/servicios-comercial";
import { TONO_ESTADO_DE_AVISO, fechaDeAviso } from "./agregados";

/**
 * El documento del aviso. Enlaza al pedido o a la cotización solo con
 * `ventas-y-crm` prendida y el permiso de ver ese documento.
 */
export function EnlaceDocumento({ aviso }: { aviso: AvisoWhatsapp }) {
  const conVentas = useSolucionActiva("ventas-y-crm");
  const verPedidos = usePermiso("ventas.pedidos.ver");
  const verCotizaciones = usePermiso("ventas.cotizaciones.ver");
  const { origen } = aviso;
  if (origen.tipo === "CLIENTE") {
    return <span className="text-texto-secundario">Seguimiento al cliente</span>;
  }
  const texto = origen.folio ?? origen.id;
  const ruta =
    origen.tipo === "PEDIDO"
      ? verPedidos
        ? "/ventas/pedidos"
        : undefined
      : verCotizaciones
        ? `/ventas/cotizaciones/${origen.id}`
        : undefined;
  return conVentas && ruta ? (
    <Link href={ruta} className="font-mono text-marca hover:underline">
      {texto}
    </Link>
  ) : (
    <span className="font-mono">{texto}</span>
  );
}

/**
 * Un aviso como el chat de p20-1: la burbuja propuesta con borde naranja
 * dentro del teléfono. El borrador se edita, se descarta o se envía; si no se
 * puede enviar, el botón se deshabilita y se dice por qué.
 */
export function PanelAviso({
  aviso,
  onCerrar,
}: {
  aviso: AvisoWhatsapp | undefined;
  onCerrar: () => void;
}) {
  const puedeEditar = usePermiso("ventas.avisos.editar");
  const puedeEnviar = usePermiso("ventas.avisos.enviar");
  const verMensajes = usePermiso("bandeja.mensajes.ver");
  const conBandeja = useSolucionActiva("alertas-y-mi-bandeja");
  const [texto, setTexto] = useState<string | null>(null);
  const [descartando, setDescartando] = useState(false);

  const guardar = useMutacion({
    ejecutar: ({ id, cuerpo }: { id: string; cuerpo: string }) => editarAviso(id, cuerpo),
    exito: "Texto del aviso guardado.",
  });
  const enviar = useMutacion({
    ejecutar: (id: string) => enviarAviso(id),
    exito: (enviado) => `Aviso enviado a ${enviado.destinatario}.`,
  });
  const descartar = useMutacion({
    ejecutar: (id: string) => descartarAviso(id),
    exito: "Aviso descartado.",
  });

  function cerrar() {
    setTexto(null);
    onCerrar();
  }

  if (!aviso) {
    return null;
  }

  const borrador = aviso.estado === "BORRADOR";
  const editando = texto !== null;
  const motivo = motivoSinEnvio(aviso);

  const acciones = borrador ? (
    <>
      {puedeEditar ? (
        <Button variant="outline" onClick={() => setDescartando(true)}>
          <Ban aria-hidden />
          Descartar
        </Button>
      ) : null}
      {puedeEnviar ? (
        <Button
          disabled={motivo !== null || editando || enviar.pendiente}
          onClick={async () => {
            const resultado = await enviar.ejecutar(aviso.id);
            if (resultado.ok) cerrar();
          }}
        >
          <Send aria-hidden />
          Enviar por WhatsApp
        </Button>
      ) : null}
      <DialogoConfirmar
        abierto={descartando}
        onAbiertoChange={setDescartando}
        destructivo
        titulo="¿Descartar el aviso?"
        descripcion="No se enviará. Queda en el historial como descartado."
        textoConfirmar="Descartar aviso"
        onConfirmar={async () => {
          const resultado = await descartar.ejecutar(aviso.id);
          if (resultado.ok) {
            setDescartando(false);
            cerrar();
          }
        }}
      />
    </>
  ) : undefined;

  return (
    <PanelDetalle
      abierto
      onCerrar={cerrar}
      titulo={`${ETIQUETA_EVENTO_DE_AVISO[aviso.evento]} · ${aviso.destinatario}`}
      subtitulo={formatMomento(fechaDeAviso(aviso))}
      estado={
        <StatusChip
          tono={TONO_ESTADO_DE_AVISO[aviso.estado]}
          etiqueta={ETIQUETA_ESTADO_DE_AVISO[aviso.estado]}
        />
      }
      secciones={[
        {
          titulo: "Mensaje",
          contenido: (
            <div className="space-y-3">
              <VistaTelefono titulo={aviso.destinatario}>
                <p className="text-center text-xs text-texto-terciario">
                  {aviso.telefono ?? "Sin teléfono"}
                </p>
                <div className="rounded-2xl rounded-tr-sm ml-6 border-2 border-atencion bg-superficie p-3 whitespace-pre-wrap">
                  {editando ? (
                    <Textarea
                      aria-label="Texto del aviso"
                      value={texto ?? ""}
                      onChange={(evento) => setTexto(evento.target.value)}
                      className="min-h-40 bg-fondo"
                    />
                  ) : (
                    aviso.cuerpo
                  )}
                </div>
                <p className="text-right text-xs text-texto-terciario">
                  {borrador
                    ? "Propuesta: revísala antes de enviar"
                    : ETIQUETA_ESTADO_DE_AVISO[aviso.estado]}
                </p>
              </VistaTelefono>
              {borrador && puedeEditar ? (
                editando ? (
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setTexto(null)}>
                      Cancelar
                    </Button>
                    <Button
                      disabled={guardar.pendiente}
                      onClick={async () => {
                        const resultado = await guardar.ejecutar({
                          id: aviso.id,
                          cuerpo: texto ?? aviso.cuerpo,
                        });
                        if (resultado.ok) setTexto(null);
                      }}
                    >
                      Guardar texto
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" onClick={() => setTexto(aviso.cuerpo)}>
                    <Pencil aria-hidden />
                    Editar texto
                  </Button>
                )
              ) : null}
              {borrador && motivo ? (
                <p className="text-sm text-peligro">{motivo}</p>
              ) : null}
            </div>
          ),
        },
        {
          titulo: "Documento",
          contenido: <EnlaceDocumento aviso={aviso} />,
        },
        ...(aviso.estado === "ENVIADO"
          ? [
              {
                titulo: "Envío",
                contenido: (
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      {aviso.enviadoEn ? formatMomento(aviso.enviadoEn) : "Enviado"}
                    </span>
                    <Badge variant="outline">Conexión de demostración</Badge>
                    {aviso.mensajeId && verMensajes && conBandeja ? (
                      <Link
                        href="/bandeja/mensajes"
                        className={buttonVariants({ variant: "link", size: "sm" })}
                      >
                        Ver en Mensajes enviados
                      </Link>
                    ) : null}
                  </div>
                ),
              },
            ]
          : []),
      ]}
      acciones={acciones}
    />
  );
}
