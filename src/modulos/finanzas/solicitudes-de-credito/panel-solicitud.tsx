"use client";

import { useState, type ReactNode } from "react";
import { Check, Pencil, Send, Trash2, X } from "lucide-react";

import {
  DialogoConfirmar,
  MoneyAmount,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda, formatMomento } from "@/nucleo/formato";

import {
  ETIQUETA_ESTADO_SOLICITUD,
  ETIQUETA_RESULTADO_VALIDACION,
  ETIQUETA_TIPO_SOLICITUD,
  TONO_ESTADO_SOLICITUD,
  faltantesParaEnviar,
  motivoParaNoAceptar,
  type ResultadoValidacion,
  type SolicitudDeCredito,
} from "../dominio/solicitudes-credito";
import { cancelarSolicitud, enviarARevision } from "../datos/servicios-solicitudes";
import { DialogoResolver, type Resolucion } from "./dialogo-resolver";

const TONO_VALIDACION: Record<ResultadoValidacion, "verde" | "ambar"> = {
  APRUEBA: "verde",
  REVISAR: "ambar",
};

function Datos({ filas }: { filas: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5">
      {filas.map(([etiqueta, valor]) => (
        <div key={etiqueta} className="contents">
          <dt className="text-texto-secundario">{etiqueta}</dt>
          <dd className="break-words">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Panel de una solicitud: sus datos y, ya enviada, la validación simulada de
 * identidad, buró y aseguradora con la línea y el plazo sugeridos. Un
 * borrador se edita, se envía o se cancela; una pendiente se acepta o se
 * rechaza (con `finanzas.solicitudes-credito.resolver`).
 */
export function PanelSolicitud({
  abierto,
  onCerrar,
  solicitud,
  onEditar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  solicitud: SolicitudDeCredito | undefined;
  onEditar: (solicitud: SolicitudDeCredito) => void;
}) {
  const [resolucion, setResolucion] = useState<Resolucion | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const enviar = useMutacion({
    ejecutar: (id: string) => enviarARevision(id),
    exito: (enviada) => `Solicitud ${enviada.folio} enviada a revisión.`,
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarSolicitud(id),
    exito: "Borrador cancelado.",
  });

  if (!solicitud) return null;

  const faltantes = faltantesParaEnviar(solicitud);
  const motivoAceptar = motivoParaNoAceptar(solicitud);
  const { validacion } = solicitud;

  const secciones = [
    {
      titulo: "Solicitante",
      contenido: (
        <Datos
          filas={[
            ["Tipo", ETIQUETA_TIPO_SOLICITUD[solicitud.tipo]],
            [
              "RFC",
              <span key="rfc" className="font-mono text-xs">
                {solicitud.rfc || "—"}
              </span>,
            ],
            ["Teléfono", solicitud.telefono ?? "—"],
            ["Correo", solicitud.correo ?? "—"],
            ["Domicilio", solicitud.domicilio ?? "—"],
            [
              "Ventas mensuales",
              <MoneyAmount key="ventas" valor={solicitud.ventasMensuales} />,
            ],
            ["Capturada", formatMomento(solicitud.creadoEn)],
            ...(solicitud.enviadaEn
              ? [
                  ["Solicitado", formatMomento(solicitud.enviadaEn)] as [
                    string,
                    ReactNode,
                  ],
                ]
              : []),
          ]}
        />
      ),
    },
    ...(validacion
      ? [
          {
            titulo: "Validación de identidad y crédito",
            contenido: (
              <div className="flex flex-col gap-3">
                <Badge variant="outline">Conexión de demostración</Badge>
                <ul className="flex flex-col gap-1.5">
                  {(
                    [
                      ["RFC", validacion.rfc],
                      ["INE", validacion.ine],
                      ["Prueba de vida", validacion.pruebaDeVida],
                      ["Aseguradora", validacion.aseguradora],
                    ] as const
                  ).map(([etiqueta, resultado]) => (
                    <li
                      key={etiqueta}
                      className="flex items-center justify-between gap-2"
                    >
                      <span>{etiqueta}</span>
                      <StatusChip
                        tono={TONO_VALIDACION[resultado]}
                        etiqueta={ETIQUETA_RESULTADO_VALIDACION[resultado]}
                      />
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-2">
                    <span>Score de buró</span>
                    <span className="font-medium tabular-nums">{validacion.score}</span>
                  </li>
                </ul>
                <Datos
                  filas={[
                    [
                      "Línea sugerida",
                      solicitud.lineaSugerida ? (
                        <MoneyAmount
                          valor={solicitud.lineaSugerida}
                          className="font-medium"
                        />
                      ) : (
                        <span className="text-peligro">Rechazo recomendado</span>
                      ),
                    ],
                    ["Plazo sugerido", `${solicitud.plazoSugerido ?? 0} días`],
                  ]}
                />
              </div>
            ),
          },
        ]
      : []),
    ...(solicitud.estado === "ACEPTADA" || solicitud.estado === "RECHAZADA"
      ? [
          {
            titulo: "Resolución",
            contenido: (
              <Datos
                filas={[
                  ...(solicitud.resueltaEn
                    ? [
                        ["Resuelta", formatFecha(solicitud.resueltaEn.slice(0, 10))] as [
                          string,
                          ReactNode,
                        ],
                      ]
                    : []),
                  ...(solicitud.montoAprobado !== undefined
                    ? [
                        ["Monto aprobado", formatMoneda(solicitud.montoAprobado)] as [
                          string,
                          ReactNode,
                        ],
                      ]
                    : []),
                  ...(solicitud.motivoRechazo
                    ? [["Motivo", solicitud.motivoRechazo] as [string, ReactNode]]
                    : []),
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  const acciones =
    solicitud.estado === "BORRADOR" ? (
      <div className="flex w-full flex-col gap-2">
        {faltantes.length > 0 ? (
          <p className="text-xs text-texto-secundario">
            Para enviarla falta: {faltantes.join(", ")}.
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <SoloConPermiso permiso="finanzas.solicitudes-credito.editar">
            <Button variant="outline" onClick={() => setCancelando(true)}>
              <Trash2 aria-hidden />
              Cancelar borrador
            </Button>
            <Button variant="outline" onClick={() => onEditar(solicitud)}>
              <Pencil aria-hidden />
              Editar
            </Button>
            <Button
              disabled={faltantes.length > 0 || enviar.pendiente}
              title={faltantes.length > 0 ? `Falta: ${faltantes.join(", ")}` : undefined}
              onClick={() => void enviar.ejecutar(solicitud.id)}
            >
              <Send aria-hidden />
              Enviar a revisión
            </Button>
          </SoloConPermiso>
        </div>
      </div>
    ) : solicitud.estado === "PENDIENTE" ? (
      <SoloConPermiso permiso="finanzas.solicitudes-credito.resolver">
        <div className="flex w-full flex-col gap-2">
          {motivoAceptar ? (
            <p className="text-xs text-texto-secundario">{motivoAceptar}</p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="destructive" onClick={() => setResolucion("RECHAZAR")}>
              <X aria-hidden />
              Rechazar
            </Button>
            <Button
              disabled={motivoAceptar !== undefined}
              title={motivoAceptar}
              onClick={() => setResolucion("ACEPTAR")}
            >
              <Check aria-hidden />
              Aceptar
            </Button>
          </div>
        </div>
      </SoloConPermiso>
    ) : undefined;

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={solicitud.nombre}
        subtitulo={solicitud.folio}
        estado={
          <StatusChip
            tono={TONO_ESTADO_SOLICITUD[solicitud.estado]}
            etiqueta={ETIQUETA_ESTADO_SOLICITUD[solicitud.estado]}
          />
        }
        secciones={secciones}
        acciones={acciones}
      />
      <DialogoResolver
        resolucion={resolucion}
        onCerrar={() => setResolucion(null)}
        solicitud={solicitud}
      />
      <DialogoConfirmar
        abierto={cancelando}
        onAbiertoChange={setCancelando}
        destructivo
        titulo={`¿Cancelar el borrador ${solicitud.folio}?`}
        descripcion="Se borra la solicitud: no se envió a revisión y no queda historial."
        textoConfirmar="Cancelar borrador"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(solicitud.id);
          if (resultado.ok) {
            setCancelando(false);
            onCerrar();
          }
        }}
      />
    </>
  );
}
