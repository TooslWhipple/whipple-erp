"use client";

import { useState, type ReactNode } from "react";
import { CircleCheck, CircleDashed } from "lucide-react";

import {
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
  Timeline,
  type EventoTimeline,
} from "@/components/shared";
import { FONDO_TONO } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
import type { Cliente } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMomento } from "@/nucleo/formato";
import { cn } from "@/lib/utils";

import { formatoClabe } from "../dominio/clabe";
import {
  ETIQUETA_ESTADO_DEPOSITO,
  ETIQUETA_ORIGEN_DEPOSITO,
  TONO_ESTADO_DEPOSITO,
  type DepositoBancario,
} from "../dominio/conciliacion";
import { aplicarDeposito } from "../datos/servicios-pagos";
import { verificacionesDeDeposito } from "./agregados";
import { DialogoIdentificar } from "./dialogo-identificar";

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

/**
 * Detalle de un depósito: sus datos, la lista de verificación de la captura
 * (decisión 8), los pagos que dejó y, si no se identificó, «Identificar».
 */
export function PanelDeposito({
  abierto,
  onCerrar,
  deposito,
  banco,
  cliente,
  identificadoPor,
  folioDeCuenta,
  clientes,
}: {
  abierto: boolean;
  onCerrar: () => void;
  deposito: DepositoBancario | undefined;
  banco: string;
  cliente: string | undefined;
  identificadoPor: string | undefined;
  folioDeCuenta: ReadonlyMap<string, string>;
  clientes: readonly Cliente[];
}) {
  const [identificando, setIdentificando] = useState(false);
  const conciliar = useMutacion({
    ejecutar: (id: string) => aplicarDeposito(id),
    exito: (resultado) =>
      `Depósito ${ETIQUETA_ESTADO_DEPOSITO[resultado.estado].toLowerCase()}.`,
  });

  if (!deposito) {
    return (
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo="Depósito"
        secciones={[]}
      />
    );
  }

  const verificaciones = verificacionesDeDeposito(deposito, folioDeCuenta);
  const historial: EventoTimeline[] = [
    {
      id: "recibido",
      titulo: `Recibido · ${formatMomento(deposito.recibidoEn)}`,
      detalle: `${ETIQUETA_ORIGEN_DEPOSITO[deposito.origen]} · ${deposito.ordenante}`,
      fecha: deposito.fechaOperacion,
      tono: "azul",
    },
    ...(deposito.aplicadoEn
      ? [
          {
            id: "aplicado",
            titulo: `Aplicado · ${formatMomento(deposito.aplicadoEn)}`,
            detalle: identificadoPor
              ? `Lo identificó ${identificadoPor}.`
              : "Conciliación automática.",
            fecha: deposito.aplicadoEn.slice(0, 10),
            tono: "verde" as const,
          },
        ]
      : []),
  ];

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={`Depósito ${deposito.claveRastreo}`}
        subtitulo={<MoneyAmount valor={deposito.monto} className="font-medium" />}
        estado={
          <StatusChip
            tono={TONO_ESTADO_DEPOSITO[deposito.estado]}
            etiqueta={ETIQUETA_ESTADO_DEPOSITO[deposito.estado]}
          />
        }
        secciones={[
          {
            titulo: "Verificación",
            contenido: (
              <ul className="flex flex-col gap-2.5">
                {verificaciones.map((verificacion) => {
                  const Icono = verificacion.hecha ? CircleCheck : CircleDashed;
                  return (
                    <li key={verificacion.etiqueta} className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-white",
                          verificacion.hecha
                            ? FONDO_TONO[verificacion.tono]
                            : "text-texto-secundario",
                        )}
                      >
                        <Icono aria-hidden className="size-4" />
                      </span>
                      <span className="flex flex-col">
                        <span className="font-medium">{verificacion.etiqueta}</span>
                        <span className="text-xs text-texto-secundario">
                          {verificacion.detalle}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ),
          },
          {
            titulo: "Datos del depósito",
            contenido: (
              <dl className="flex flex-col gap-1.5">
                <Dato etiqueta="Cuenta bancaria">{banco}</Dato>
                <Dato etiqueta="CLABE destino">
                  {deposito.clabe ? (
                    <span className="font-mono">{formatoClabe(deposito.clabe)}</span>
                  ) : (
                    "Sin CLABE"
                  )}
                </Dato>
                <Dato etiqueta="Ordenante">{deposito.ordenante}</Dato>
                <Dato etiqueta="Referencia">{deposito.referencia ?? "—"}</Dato>
                <Dato etiqueta="Fecha de operación">
                  {formatFecha(deposito.fechaOperacion)}
                </Dato>
                <Dato etiqueta="Cliente">{cliente ?? "—"}</Dato>
                {deposito.excedente > 0 ? (
                  <Dato etiqueta="Excedente">
                    <MoneyAmount valor={deposito.excedente} className="text-atencion" />
                  </Dato>
                ) : null}
              </dl>
            ),
          },
          ...(deposito.motivoSinIdentificar
            ? [
                {
                  titulo: "Por qué no se identificó",
                  contenido: (
                    <p className="text-texto-secundario">
                      {deposito.motivoSinIdentificar}
                    </p>
                  ),
                },
              ]
            : []),
          {
            titulo: "Pagos aplicados",
            contenido:
              deposito.aplicaciones.length === 0 ? (
                <p className="text-texto-secundario">Todavía no deja pagos.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {deposito.aplicaciones.map((aplicacion) => (
                    <li
                      key={aplicacion.pagoId}
                      className="flex items-baseline justify-between gap-4"
                    >
                      <span className="font-mono text-xs">
                        {folioDeCuenta.get(aplicacion.cuentaId) ?? aplicacion.cuentaId}
                      </span>
                      <MoneyAmount valor={aplicacion.monto} />
                    </li>
                  ))}
                </ul>
              ),
          },
          { titulo: "Historial", contenido: <Timeline eventos={historial} /> },
        ]}
        acciones={
          deposito.estado === "SIN_IDENTIFICAR" ? (
            <SoloConPermiso permiso="finanzas.conciliacion.identificar">
              <Button onClick={() => setIdentificando(true)}>Identificar</Button>
            </SoloConPermiso>
          ) : deposito.estado === "RECIBIDO" ? (
            <SoloConPermiso permiso="finanzas.conciliacion.ejecutar">
              <Button
                onClick={() => void conciliar.ejecutar(deposito.id)}
                disabled={conciliar.pendiente}
              >
                Conciliar ahora
              </Button>
            </SoloConPermiso>
          ) : undefined
        }
      />
      <DialogoIdentificar
        abierto={identificando}
        onAbiertoChange={setIdentificando}
        deposito={deposito}
        clientes={clientes}
      />
    </>
  );
}
