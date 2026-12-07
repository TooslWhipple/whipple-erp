"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, CheckCircle2, XCircle } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_PARTIDA, ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import type { CuentaPorPagar } from "@/modulos/finanzas";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { Dato } from "../comun/piezas";
import {
  autorizarEstimacion,
  cancelarAutorizacion,
  rechazarEstimacion,
} from "../datos/servicios";
import { DialogoRechazo } from "./dialogo-rechazo";
import {
  ESTADO_ESTIMACION,
  eventosDeEstimacion,
  motivoSinCancelar,
  volumenesDeEstimacion,
  type FilaEstimacion,
} from "./estimaciones";

/** Folio de la cuenta por pagar ligada, con enlace a finanzas si el rol puede verla. */
function CuentaLigada({ cuenta }: { cuenta: CuentaPorPagar | undefined }) {
  const puedeVerCuentas = usePermiso("finanzas.cuentas-por-pagar.ver");
  if (!cuenta) {
    return <span className="text-texto-terciario">Sin cuenta ligada (histórico)</span>;
  }
  const folio = <span className="font-mono text-xs">{cuenta.folio}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      {puedeVerCuentas ? (
        <Link
          href="/finanzas/cuentas-por-pagar"
          className="text-marca underline-offset-4 hover:underline"
        >
          {folio}
        </Link>
      ) : (
        folio
      )}
      {cuenta.cancelada ? (
        <span className="text-texto-secundario">(cancelada)</span>
      ) : null}
    </span>
  );
}

/** Inspector de una estimación: desglose, volúmenes, cuenta ligada y su resolución. */
export function PanelEstimacion({
  fila,
  contratista,
  cuenta,
  usuarios,
  onCerrar,
}: {
  fila: FilaEstimacion | undefined;
  contratista: string;
  cuenta: CuentaPorPagar | undefined;
  usuarios: readonly { id: string; nombre: string }[];
  onCerrar: () => void;
}) {
  const puedeAutorizar = usePermiso("obra.estimaciones.autorizar");
  const [autorizando, setAutorizando] = useState(false);
  const [rechazando, setRechazando] = useState(false);
  const [cancelando, setCancelando] = useState<"confirmar" | "motivo" | null>(null);

  const autorizar = useMutacion({
    ejecutar: (id: string) => autorizarEstimacion(id),
    exito: ({ cuenta: creada }) =>
      `Estimación autorizada. Se creó la cuenta por pagar ${creada.folio}.`,
  });
  const rechazar = useMutacion({
    ejecutar: (entrada: { id: string; comentario: string }) =>
      rechazarEstimacion(entrada.id, entrada.comentario),
    exito: "Estimación rechazada.",
  });
  const cancelar = useMutacion({
    ejecutar: (entrada: { id: string; motivo: string }) =>
      cancelarAutorizacion(entrada.id, entrada.motivo),
    exito: "Autorización cancelada. Su cuenta por pagar quedó cancelada.",
  });

  if (!fila) {
    return null;
  }
  const { estimacion, contrato } = fila;
  const titulo = `Estimación ${estimacion.numero}`;
  const porAutorizar = estimacion.estado === "VALIDADA_SUPERVISOR";
  const autorizada = estimacion.estado === "AUTORIZADA_PMO";
  const sinCancelar = motivoSinCancelar(estimacion, cuenta);

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={titulo}
        subtitulo={`${contrato.folio} · ${ETIQUETA_PARTIDA[contrato.partida]} · ${contratista}`}
        estado={
          <StatusChip
            tono={ESTADO_ESTIMACION[estimacion.estado].tono}
            etiqueta={ESTADO_ESTIMACION[estimacion.estado].etiqueta}
          />
        }
        secciones={[
          {
            titulo: "Desglose",
            contenido: (
              <dl>
                <Dato etiqueta="Periodo">
                  {formatFecha(estimacion.periodo.desde)} –{" "}
                  {formatFecha(estimacion.periodo.hasta)}
                </Dato>
                <Dato etiqueta="Importe bruto">
                  <MoneyAmount valor={estimacion.importeBruto} />
                </Dato>
                <Dato etiqueta="Amortización de anticipo">
                  <MoneyAmount valor={-estimacion.amortizacionAnticipo} />
                </Dato>
                <Dato etiqueta="Fondo de garantía">
                  <MoneyAmount valor={-estimacion.fondoGarantia} />
                </Dato>
                <Dato etiqueta="Importe neto">
                  <MoneyAmount valor={estimacion.importeNeto} className="font-semibold" />
                </Dato>
                {autorizada ? (
                  <Dato etiqueta="Cuenta por pagar">
                    <CuentaLigada
                      cuenta={estimacion.cuentaPorPagarId ? cuenta : undefined}
                    />
                  </Dato>
                ) : null}
                {estimacion.estado === "RECHAZADA" && estimacion.comentario ? (
                  <Dato etiqueta="Motivo">{estimacion.comentario}</Dato>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: "Volumen estimado",
            contenido: (
              <ul className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
                {volumenesDeEstimacion(estimacion, contrato).map((v) => (
                  <li
                    key={v.concepto.id}
                    className="flex items-start justify-between gap-3 px-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block font-mono text-xs text-texto-secundario">
                        {v.concepto.clave}
                      </span>
                      <span className="block truncate">{v.concepto.descripcion}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block tabular-nums">
                        {formatNumero(v.volumen)} {ETIQUETA_UNIDAD[v.concepto.unidad]}
                      </span>
                      <MoneyAmount
                        valor={v.importe}
                        className="text-xs text-texto-secundario"
                      />
                    </span>
                  </li>
                ))}
              </ul>
            ),
          },
          {
            titulo: "Historial",
            contenido: <Timeline eventos={eventosDeEstimacion(estimacion, usuarios)} />,
          },
        ]}
        acciones={
          puedeAutorizar && porAutorizar ? (
            <>
              <Button variant="outline" onClick={() => setRechazando(true)}>
                <XCircle aria-hidden />
                Rechazar
              </Button>
              <Button onClick={() => setAutorizando(true)}>
                <CheckCircle2 aria-hidden />
                Autorizar
              </Button>
            </>
          ) : puedeAutorizar && autorizada ? (
            <div className="flex w-full flex-col items-end gap-1">
              <Button
                variant="destructive"
                disabled={sinCancelar !== undefined}
                onClick={() => setCancelando("confirmar")}
              >
                <Ban aria-hidden />
                Cancelar autorización
              </Button>
              {sinCancelar ? (
                <span className="text-right text-xs text-texto-secundario">
                  {sinCancelar}
                </span>
              ) : null}
            </div>
          ) : undefined
        }
      />

      <DialogoConfirmar
        abierto={autorizando}
        onAbiertoChange={setAutorizando}
        titulo={`¿Autorizar la estimación ${estimacion.numero}?`}
        descripcion={`Se creará una cuenta por pagar por ${formatMoneda(estimacion.importeNeto)} más IVA a ${contratista}.`}
        textoConfirmar="Autorizar"
        onConfirmar={async () => {
          const resultado = await autorizar.ejecutar(estimacion.id);
          if (resultado.ok) setAutorizando(false);
        }}
      />

      <DialogoRechazo
        abierto={rechazando}
        onAbiertoChange={setRechazando}
        titulo={`Rechazar la estimación ${estimacion.numero}`}
        descripcion="Su volumen vuelve a quedar por estimar. Explica qué hay que corregir."
        textoConfirmar="Rechazar estimación"
        pendiente={rechazar.pendiente}
        onRechazar={async (comentario) =>
          (await rechazar.ejecutar({ id: estimacion.id, comentario })).ok
        }
      />

      <DialogoConfirmar
        abierto={cancelando === "confirmar"}
        onAbiertoChange={(abrir) => setCancelando(abrir ? "confirmar" : null)}
        destructivo
        titulo={`¿Cancelar la autorización de la estimación ${estimacion.numero}?`}
        descripcion={`Se cancelará la cuenta por pagar ${cuenta?.folio ?? ""} y la estimación quedará rechazada; su volumen vuelve a quedar por estimar. En el siguiente paso escribes el motivo.`}
        textoConfirmar="Continuar"
        onConfirmar={() => setCancelando("motivo")}
      />

      <DialogoRechazo
        abierto={cancelando === "motivo"}
        onAbiertoChange={(abrir) => setCancelando(abrir ? "motivo" : null)}
        titulo={`Cancelar la autorización de la estimación ${estimacion.numero}`}
        descripcion="Queda en el historial de la estimación."
        textoConfirmar="Cancelar autorización"
        etiquetaMotivo="Motivo de la cancelación"
        pendiente={cancelar.pendiente}
        onRechazar={async (motivo) =>
          (await cancelar.ejecutar({ id: estimacion.id, motivo })).ok
        }
      />
    </>
  );
}
