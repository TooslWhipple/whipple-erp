"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, FilePlus2, Pencil, Send, X } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  PanelDetalle,
  StatusChip,
  Timeline,
  type EventoTimeline,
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
import { ETIQUETA_UNIDAD, type Producto } from "@/modulos/catalogos";
import type { Proyecto } from "@/modulos/proyectos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { Dato, SinDato } from "../comun/piezas";
import { ETIQUETA_ESTADO_REQUISICION, TONO_ESTADO_REQUISICION } from "../dominio/compras";
import type { OrdenCompra, Requisicion, TransicionRequisicion } from "../dominio/tipos";
import {
  aprobarRequisicion,
  rechazarRequisicion,
  solicitarRequisicion,
} from "../datos/servicios";
import { requisicionVencida } from "./agregados";
import { DialogoGenerarOrden } from "./dialogo-generar-orden";
import { DialogoRequisicion } from "./dialogo-requisicion";

const TITULO_TRANSICION: Record<TransicionRequisicion["accion"], string> = {
  SOLICITAR: "Solicitada",
  APROBAR: "Aprobada",
  RECHAZAR: "Rechazada",
  ORDENAR: "Orden generada",
};

const TONO_TRANSICION: Record<TransicionRequisicion["accion"], EventoTimeline["tono"]> = {
  SOLICITAR: "ambar",
  APROBAR: "azul",
  RECHAZAR: "rojo",
  ORDENAR: "verde",
};

/** Rechazo con motivo obligatorio. */
function DialogoRechazo({
  abierto,
  onAbiertoChange,
  requisicion,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  requisicion: Requisicion;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const rechazar = useMutacion({
    ejecutar: (texto: string) => rechazarRequisicion(requisicion.id, texto),
    exito: (salida) => `Requisición ${salida.folio} rechazada.`,
  });

  function cambiarAbierto(abrir: boolean) {
    if (rechazar.pendiente) return;
    setMotivo("");
    setError(undefined);
    onAbiertoChange(abrir);
  }

  return (
    <Dialog open={abierto} onOpenChange={cambiarAbierto}>
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>¿Rechazar la requisición {requisicion.folio}?</DialogTitle>
          <DialogDescription>
            Ya no podrá aprobarse ni convertirse en orden. Quien la pidió verá el motivo.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={async (evento) => {
            evento.preventDefault();
            if (!motivo.trim()) {
              setError("Escribe el motivo del rechazo.");
              return;
            }
            const resultado = await rechazar.ejecutar(motivo);
            if (resultado.ok) {
              cambiarAbierto(false);
            }
          }}
        >
          <CampoFormulario
            etiqueta="Motivo del rechazo"
            htmlFor="req-motivo-rechazo"
            requerido
            error={error}
          >
            <Textarea
              id="req-motivo-rechazo"
              value={motivo}
              aria-invalid={error ? true : undefined}
              onChange={(evento) => {
                setMotivo(evento.target.value);
                setError(undefined);
              }}
            />
          </CampoFormulario>
          <AccionesFormulario
            onCancelar={() => cambiarAbierto(false)}
            pendiente={rechazar.pendiente}
            textoGuardar="Rechazar requisición"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Inspector de una requisición: datos, partidas, historial y las acciones
 * según su estado y los permisos (decisión 15).
 */
export function PanelRequisicion({
  abierto,
  onCerrar,
  requisicion,
  productos,
  proyecto,
  orden,
  nombreDe,
  conProyectos,
  hoy,
}: {
  abierto: boolean;
  onCerrar: () => void;
  requisicion: Requisicion | undefined;
  productos: ReadonlyMap<string, Producto>;
  proyecto: Proyecto | undefined;
  orden: OrdenCompra | undefined;
  nombreDe: (usuarioId: string) => string;
  conProyectos: boolean;
  hoy: FechaISO;
}) {
  const router = useRouter();
  const puedeCrear = usePermiso("compras.requisiciones.crear");
  const puedeEditar = usePermiso("compras.requisiciones.editar");
  const puedeAprobar = usePermiso("compras.requisiciones.aprobar");
  const puedeOrdenar = usePermiso("compras.ordenes.crear");
  const puedeVerOrdenes = usePermiso("compras.ordenes.ver");
  const [dialogo, setDialogo] = useState<"editar" | "rechazar" | "orden" | null>(null);

  const solicitar = useMutacion({
    ejecutar: (id: string) => solicitarRequisicion(id),
    exito: (salida) => `Requisición ${salida.folio} solicitada.`,
  });
  const aprobar = useMutacion({
    ejecutar: (id: string) => aprobarRequisicion(id),
    exito: (salida) => `Requisición ${salida.folio} aprobada.`,
  });

  if (!requisicion) {
    return null;
  }

  const editable = requisicion.estado === "BORRADOR" && puedeEditar;
  const historial: EventoTimeline[] = [
    {
      id: `alta-${requisicion.id}`,
      fecha: requisicion.fecha,
      titulo: "Creada como borrador",
      detalle: nombreDe(requisicion.solicitanteId),
      tono: "morado",
    },
    ...requisicion.transiciones.map((transicion, i): EventoTimeline => ({
      id: `${requisicion.id}-${i}`,
      fecha: transicion.momento.slice(0, 10),
      titulo: TITULO_TRANSICION[transicion.accion],
      detalle:
        transicion.accion === "RECHAZAR" && requisicion.motivoRechazo
          ? `${nombreDe(transicion.usuarioId)} · ${requisicion.motivoRechazo}`
          : nombreDe(transicion.usuarioId),
      tono: TONO_TRANSICION[transicion.accion],
    })),
  ];
  const cerrarDialogo = (abrir: boolean) => !abrir && setDialogo(null);

  const acciones = (
    <>
      {editable ? (
        <Button variant="outline" onClick={() => setDialogo("editar")}>
          <Pencil aria-hidden />
          Editar
        </Button>
      ) : null}
      {requisicion.estado === "BORRADOR" && puedeCrear ? (
        <Button
          disabled={solicitar.pendiente}
          onClick={() => void solicitar.ejecutar(requisicion.id)}
        >
          <Send aria-hidden />
          Solicitar
        </Button>
      ) : null}
      {requisicion.estado === "SOLICITADA" && puedeAprobar ? (
        <>
          <Button variant="destructive" onClick={() => setDialogo("rechazar")}>
            <X aria-hidden />
            Rechazar
          </Button>
          <Button
            disabled={aprobar.pendiente}
            onClick={() => void aprobar.ejecutar(requisicion.id)}
          >
            <Check aria-hidden />
            Aprobar
          </Button>
        </>
      ) : null}
      {requisicion.estado === "APROBADA" && puedeOrdenar ? (
        <Button onClick={() => setDialogo("orden")}>
          <FilePlus2 aria-hidden />
          Generar orden
        </Button>
      ) : null}
    </>
  );

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={requisicion.folio}
        subtitulo={nombreDe(requisicion.solicitanteId)}
        estado={
          <StatusChip
            tono={TONO_ESTADO_REQUISICION[requisicion.estado]}
            etiqueta={ETIQUETA_ESTADO_REQUISICION[requisicion.estado]}
          />
        }
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl>
                <Dato etiqueta="Solicitante">{nombreDe(requisicion.solicitanteId)}</Dato>
                {conProyectos ? (
                  <Dato etiqueta="Proyecto">
                    {proyecto ? `${proyecto.clave} · ${proyecto.nombre}` : <SinDato />}
                  </Dato>
                ) : null}
                <Dato etiqueta="Fecha">{formatFecha(requisicion.fecha)}</Dato>
                <Dato etiqueta="Se necesita para">
                  <span
                    className={
                      requisicionVencida(requisicion, hoy) ? "text-peligro" : undefined
                    }
                  >
                    {formatFecha(requisicion.fechaRequerida)}
                    {requisicionVencida(requisicion, hoy) ? " · vencida" : ""}
                  </span>
                </Dato>
                {requisicion.motivoRechazo ? (
                  <Dato etiqueta="Motivo del rechazo">{requisicion.motivoRechazo}</Dato>
                ) : null}
                {requisicion.ordenId && puedeVerOrdenes ? (
                  <Dato etiqueta="Orden de compra">
                    <Link
                      href={`/compras/ordenes/${requisicion.ordenId}`}
                      className="font-mono text-marca underline-offset-4 hover:underline"
                    >
                      {orden?.folio ?? "Ver orden"}
                    </Link>
                  </Dato>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: `Partidas (${formatNumero(requisicion.partidas.length)})`,
            contenido: (
              <ul className="divide-y divide-borde">
                {requisicion.partidas.map((partida, i) => {
                  const producto = partida.productoId
                    ? productos.get(partida.productoId)
                    : undefined;
                  return (
                    <li
                      key={`${partida.descripcion}-${i}`}
                      className="flex items-baseline justify-between gap-3 py-2 text-sm"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-texto">
                          {partida.descripcion}
                        </span>
                        <span className="font-mono text-xs text-texto-secundario">
                          {producto?.clave ?? "Descripción libre"}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatNumero(partida.cantidad)} {ETIQUETA_UNIDAD[partida.unidad]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ),
          },
          { titulo: "Historial", contenido: <Timeline eventos={historial} /> },
          ...(requisicion.notas
            ? [
                {
                  titulo: "Notas",
                  contenido: <p className="whitespace-pre-line">{requisicion.notas}</p>,
                },
              ]
            : []),
        ]}
        acciones={acciones}
      />

      <DialogoRequisicion
        abierto={dialogo === "editar"}
        onAbiertoChange={cerrarDialogo}
        requisicion={requisicion}
      />
      <DialogoRechazo
        abierto={dialogo === "rechazar"}
        onAbiertoChange={cerrarDialogo}
        requisicion={requisicion}
      />
      <DialogoGenerarOrden
        abierto={dialogo === "orden"}
        onAbiertoChange={cerrarDialogo}
        requisicion={requisicion}
        onGenerada={(ordenId) => {
          if (puedeVerOrdenes) {
            router.push(`/compras/ordenes/${ordenId}`);
          }
        }}
      />
    </>
  );
}
