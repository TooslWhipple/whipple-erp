"use client";

import { useEffect } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ShieldCheck } from "lucide-react";

import {
  BotonImprimir,
  CampoFormulario,
  HojaDocumento,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import {
  liberarExpediente,
  marcarDocumento,
  type DatosDeDocumento,
} from "../datos/servicios-aduana";
import { Dato } from "../comun/piezas";
import {
  DOCUMENTOS_ADUANALES,
  ETIQUETA_DOCUMENTO_ADUANAL,
  ETIQUETA_ESTADO_EXPEDIENTE,
  TONO_ESTADO_EXPEDIENTE,
  estadoDeExpediente,
  pendientesDe,
  puedeLiberar,
  puedeModificar,
} from "../dominio/expedientes";
import type {
  Embarque,
  ExpedienteAduanal,
  TipoDeDocumentoAduanal,
} from "../dominio/tipos";
import {
  esquemaFraccion,
  esquemaPedimento,
  type FraccionFormulario,
  type PedimentoFormulario,
} from "./esquemas";

const ID_MOTIVO_CHECKLIST = "expediente-checklist-motivo";
const ID_MOTIVO_LIBERAR = "expediente-liberar-motivo";

interface Marca {
  expedienteId: string;
  tipo: TipoDeDocumentoAduanal;
  datos: DatosDeDocumento;
}

/**
 * Detalle del expediente (decisiones 8, 19 y 20): checklist con una casilla
 * por documento, el pedimento y la fracción que piden dato, los pendientes,
 * «Liberar» y la hoja imprimible. Un expediente liberado queda en lectura.
 */
export function PanelExpediente({
  expediente,
  embarque,
  onCerrar,
}: {
  expediente: ExpedienteAduanal | undefined;
  embarque: Embarque | undefined;
  onCerrar: () => void;
}) {
  const { sucursalActivaId } = useSesion();
  const puedeEditar = usePermiso("comercio-exterior.expedientes.editar");
  const conEmbarques = useSolucionActiva("embarques");
  const veEmbarques = usePermiso("comercio-exterior.embarques.ver");
  const formPedimento = useForm<PedimentoFormulario>({
    resolver: zodResolver(esquemaPedimento),
    defaultValues: { pedimento: "" },
  });
  const formFraccion = useForm<FraccionFormulario>({
    resolver: zodResolver(esquemaFraccion),
    defaultValues: { fraccionArancelaria: "" },
  });
  const marcar = useMutacion({
    ejecutar: ({ expedienteId, tipo, datos }: Marca) =>
      marcarDocumento(expedienteId, tipo, datos),
  });
  const liberar = useMutacion({
    ejecutar: liberarExpediente,
    exito: (liberado) => `Se liberó el expediente ${liberado.referencia}.`,
  });

  const expedienteId = expediente?.id;
  const pedimento = expediente?.pedimento ?? "";
  const fraccion = expediente?.fraccionArancelaria ?? "";
  useEffect(() => {
    formPedimento.reset({ pedimento });
    formFraccion.reset({ fraccionArancelaria: fraccion });
  }, [expedienteId, pedimento, fraccion, formPedimento, formFraccion]);

  if (!expediente) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }

  const estado = estadoDeExpediente(expediente);
  const pendientes = pendientesDe(expediente);
  const modificable = puedeModificar(expediente);
  const motivoSucursal =
    sucursalActivaId === null
      ? "Elige la sucursal del expediente para operarlo."
      : undefined;
  const motivoChecklist = !modificable.puede
    ? modificable.motivo
    : !puedeEditar
      ? "Solo lectura: tu rol no edita expedientes."
      : motivoSucursal;
  const liberable = puedeLiberar(expediente);
  const motivoLiberar = !liberable.puede ? liberable.motivo : motivoSucursal;
  const id = expediente.id;

  function alternar(tipo: TipoDeDocumentoAduanal, recibido: boolean) {
    if (!recibido) {
      void marcar.ejecutar({ expedienteId: id, tipo, datos: { recibido } });
    } else if (tipo === "PEDIMENTO") {
      void formPedimento.handleSubmit((v) =>
        marcar.ejecutar({
          expedienteId: id,
          tipo,
          datos: { recibido, pedimento: v.pedimento },
        }),
      )();
    } else if (tipo === "CLASIFICACION_ARANCELARIA") {
      void formFraccion.handleSubmit((v) =>
        marcar.ejecutar({
          expedienteId: id,
          tipo,
          datos: { recibido, fraccionArancelaria: v.fraccionArancelaria },
        }),
      )();
    } else {
      void marcar.ejecutar({ expedienteId: id, tipo, datos: { recibido } });
    }
  }

  const deshabilitado = motivoChecklist !== undefined || marcar.pendiente;
  const descritoPor = motivoChecklist ? ID_MOTIVO_CHECKLIST : undefined;
  const referenciaDeEmbarque = embarque?.referencia ?? "Embarque no disponible";
  const errorPedimento = formPedimento.formState.errors.pedimento?.message;
  const errorFraccion = formFraccion.formState.errors.fraccionArancelaria?.message;

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={expediente.referencia}
      subtitulo={`${referenciaDeEmbarque} · ${expediente.agenteAduanal}`}
      estado={
        <StatusChip
          tono={TONO_ESTADO_EXPEDIENTE[estado]}
          etiqueta={ETIQUETA_ESTADO_EXPEDIENTE[estado]}
        />
      }
      secciones={[
        {
          titulo: "Expediente",
          contenido: (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <Dato etiqueta="Embarque">
                {embarque && conEmbarques && veEmbarques ? (
                  <Link
                    href={`/comercio-exterior/embarques?id=${embarque.id}`}
                    className="font-mono text-marca hover:underline"
                  >
                    {embarque.referencia}
                  </Link>
                ) : (
                  <span className="font-mono">{referenciaDeEmbarque}</span>
                )}
              </Dato>
              <Dato etiqueta="Agente aduanal">{expediente.agenteAduanal}</Dato>
              <Dato etiqueta="Mercancía">{expediente.mercanciaDescrita}</Dato>
              <Dato etiqueta="Pedimento">{expediente.pedimento ?? "Sin capturar"}</Dato>
              <Dato etiqueta="Fracción arancelaria">
                {expediente.fraccionArancelaria ?? "Sin capturar"}
              </Dato>
              {expediente.liberadoEn ? (
                <Dato etiqueta="Liberado el">{formatFecha(expediente.liberadoEn)}</Dato>
              ) : null}
            </dl>
          ),
        },
        {
          titulo: "Checklist de documentos",
          contenido: (
            <div className="space-y-3">
              {motivoChecklist ? (
                <MotivoDeshabilitado id={ID_MOTIVO_CHECKLIST} motivo={motivoChecklist} />
              ) : null}
              <ul className="space-y-3">
                {DOCUMENTOS_ADUANALES.map((tipo) => {
                  const recibidoEn = expediente.documentos.find(
                    (d) => d.tipo === tipo,
                  )?.recibidoEn;
                  const idCasilla = `expediente-doc-${tipo.toLowerCase()}`;
                  return (
                    <li key={tipo} className="space-y-2">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          id={idCasilla}
                          className="mt-0.5"
                          checked={recibidoEn !== undefined}
                          disabled={deshabilitado}
                          aria-describedby={descritoPor}
                          onCheckedChange={(marcado) => alternar(tipo, marcado)}
                        />
                        <div className="flex min-w-0 flex-col">
                          <Label htmlFor={idCasilla}>
                            {ETIQUETA_DOCUMENTO_ADUANAL[tipo]}
                          </Label>
                          <span className="text-xs text-texto-secundario">
                            {recibidoEn
                              ? `Recibido el ${formatFecha(recibidoEn)}`
                              : "Pendiente"}
                          </span>
                        </div>
                      </div>
                      {tipo === "PEDIMENTO" && recibidoEn === undefined ? (
                        <div className="pl-7">
                          <CampoFormulario
                            etiqueta="Número de pedimento"
                            htmlFor="expediente-pedimento"
                            error={errorPedimento}
                            ayuda="15 dígitos: año, aduana, patente y numeración."
                          >
                            <Input
                              id="expediente-pedimento"
                              autoComplete="off"
                              inputMode="numeric"
                              placeholder="26 47 3807 6001234"
                              disabled={deshabilitado}
                              aria-invalid={errorPedimento ? true : undefined}
                              {...formPedimento.register("pedimento")}
                            />
                          </CampoFormulario>
                        </div>
                      ) : null}
                      {tipo === "CLASIFICACION_ARANCELARIA" &&
                      recibidoEn === undefined ? (
                        <div className="pl-7">
                          <CampoFormulario
                            etiqueta="Fracción arancelaria"
                            htmlFor="expediente-fraccion"
                            error={errorFraccion}
                            ayuda="8 dígitos, o 10 con el número de identificación comercial."
                          >
                            <Input
                              id="expediente-fraccion"
                              autoComplete="off"
                              placeholder="4015.19.99"
                              disabled={deshabilitado}
                              aria-invalid={errorFraccion ? true : undefined}
                              {...formFraccion.register("fraccionArancelaria")}
                            />
                          </CampoFormulario>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ),
        },
        {
          titulo: "Pendientes",
          contenido:
            pendientes.length === 0 ? (
              <p className="text-texto-secundario">
                {estado === "LIBERADO"
                  ? "Liberado: no queda nada pendiente."
                  : "Checklist completo: listo para liberar."}
              </p>
            ) : (
              <ul className="list-disc space-y-1 pl-5">
                {pendientes.map((p) => (
                  <li key={p.tipo}>{p.leyenda}</li>
                ))}
              </ul>
            ),
        },
        {
          titulo: "Hoja imprimible",
          contenido: (
            <HojaDocumento
              titulo={`Expediente aduanal ${expediente.referencia}`}
              subtitulo={`${referenciaDeEmbarque} · ${expediente.mercanciaDescrita}`}
              meta={[
                { etiqueta: "Agente aduanal", valor: expediente.agenteAduanal },
                { etiqueta: "Pedimento", valor: expediente.pedimento ?? "—" },
                { etiqueta: "Fracción", valor: expediente.fraccionArancelaria ?? "—" },
                { etiqueta: "Estado", valor: ETIQUETA_ESTADO_EXPEDIENTE[estado] },
              ]}
              pie={
                <div className="flex justify-end">
                  <BotonImprimir etiqueta="Imprimir expediente" />
                </div>
              }
            >
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-borde text-left text-texto-secundario">
                    <th className="py-1.5 font-medium">Documento</th>
                    <th className="py-1.5 text-right font-medium">Recibido</th>
                  </tr>
                </thead>
                <tbody>
                  {DOCUMENTOS_ADUANALES.map((tipo) => {
                    const recibidoEn = expediente.documentos.find(
                      (d) => d.tipo === tipo,
                    )?.recibidoEn;
                    return (
                      <tr key={tipo} className="border-b border-borde last:border-0">
                        <td className="py-1.5">{ETIQUETA_DOCUMENTO_ADUANAL[tipo]}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {recibidoEn ? formatFecha(recibidoEn) : "Pendiente"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </HojaDocumento>
          ),
        },
      ]}
      acciones={
        <SoloConPermiso permiso="comercio-exterior.expedientes.liberar">
          <div className="flex flex-col gap-1">
            <Button
              disabled={motivoLiberar !== undefined || liberar.pendiente}
              aria-describedby={motivoLiberar ? ID_MOTIVO_LIBERAR : undefined}
              onClick={() => void liberar.ejecutar(id)}
            >
              <ShieldCheck aria-hidden />
              Liberar
            </Button>
            {motivoLiberar ? (
              <MotivoDeshabilitado id={ID_MOTIVO_LIBERAR} motivo={motivoLiberar} />
            ) : null}
          </div>
        </SoloConPermiso>
      }
    />
  );
}
