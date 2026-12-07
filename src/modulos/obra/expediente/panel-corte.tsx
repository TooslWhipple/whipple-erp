"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_PARTIDA, ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero, formatPorcentaje } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { Dato } from "../comun/piezas";
import { rechazarCorte, validarCorte } from "../datos/servicios";
import type { CorteSemanal } from "../dominio/tipos";
import { ESTADO_CORTE, eventosDeCorte, volumenesDeCorte, type FilaCorte } from "./cortes";
import { DialogoRechazo } from "./dialogo-rechazo";

/** Inspector de un corte: detalle por concepto, historial de firmas y su resolución. */
export function PanelCorte({
  fila,
  cortes,
  usuarios,
  onCerrar,
}: {
  fila: FilaCorte | undefined;
  cortes: readonly CorteSemanal[];
  usuarios: readonly { id: string; nombre: string }[];
  onCerrar: () => void;
}) {
  const puedeValidar = usePermiso("obra.cortes.validar");
  const [confirmando, setConfirmando] = useState(false);
  const [rechazando, setRechazando] = useState(false);

  const validar = useMutacion({
    ejecutar: (id: string) => validarCorte(id),
    exito: "Corte validado.",
  });
  const rechazar = useMutacion({
    ejecutar: (entrada: { id: string; comentario: string }) =>
      rechazarCorte(entrada.id, entrada.comentario),
    exito: "Corte rechazado.",
  });

  if (!fila) {
    return null;
  }
  const { corte, contrato } = fila;
  const porResolver = corte.estado === "FIRMADO_SUPERVISOR";
  const semana = `semana del ${formatFecha(corte.semana)}`;

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={`Corte de la ${semana}`}
        subtitulo={`${contrato.folio} · ${ETIQUETA_PARTIDA[contrato.partida]}`}
        estado={
          <StatusChip
            tono={ESTADO_CORTE[corte.estado].tono}
            etiqueta={ESTADO_CORTE[corte.estado].etiqueta}
          />
        }
        secciones={[
          {
            titulo: "Resumen",
            contenido: (
              <dl>
                <Dato etiqueta="Importe de la semana">
                  <MoneyAmount valor={fila.importe} />
                </Dato>
                <Dato etiqueta="Avance de la semana">
                  {formatPorcentaje(fila.avanceSemana)} del contrato
                </Dato>
                <Dato etiqueta="Capturó">{fila.capturo}</Dato>
                <Dato etiqueta="Validó">{fila.valido}</Dato>
                {corte.nota ? <Dato etiqueta="Nota">{corte.nota}</Dato> : null}
                {corte.estado === "RECHAZADO" && corte.comentario ? (
                  <Dato etiqueta="Motivo del rechazo">{corte.comentario}</Dato>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: "Volumen por concepto",
            contenido: (
              <ul className="flex flex-col divide-y divide-borde rounded-lg border border-borde">
                {volumenesDeCorte(corte, contrato, cortes).map((v) => (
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
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block">
                        {formatNumero(v.semana)} {ETIQUETA_UNIDAD[v.concepto.unidad]}
                      </span>
                      <span className="block text-xs text-texto-secundario">
                        acumulado {formatNumero(v.acumulado)} de{" "}
                        {formatNumero(v.concepto.volumenContratado)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ),
          },
          {
            titulo: "Historial de firmas",
            contenido: <Timeline eventos={eventosDeCorte(corte, usuarios)} />,
          },
        ]}
        acciones={
          porResolver && puedeValidar ? (
            <>
              <Button variant="outline" onClick={() => setRechazando(true)}>
                <XCircle aria-hidden />
                Rechazar
              </Button>
              <Button onClick={() => setConfirmando(true)}>
                <CheckCircle2 aria-hidden />
                Validar corte
              </Button>
            </>
          ) : undefined
        }
      />

      <DialogoConfirmar
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        titulo={`¿Validar el corte de la ${semana}?`}
        descripcion="El corte queda inmutable y su volumen cuenta para el avance y para las estimaciones cuando cierre la semana."
        textoConfirmar="Validar corte"
        onConfirmar={async () => {
          const resultado = await validar.ejecutar(corte.id);
          if (resultado.ok) setConfirmando(false);
        }}
      />

      <DialogoRechazo
        abierto={rechazando}
        onAbiertoChange={setRechazando}
        titulo={`Rechazar el corte de la ${semana}`}
        descripcion="El residente tendrá que capturarlo de nuevo. Explica qué hay que corregir."
        textoConfirmar="Rechazar corte"
        pendiente={rechazar.pendiente}
        onRechazar={async (comentario) =>
          (await rechazar.ejecutar({ id: corte.id, comentario })).ok
        }
      />
    </>
  );
}
