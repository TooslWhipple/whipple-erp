"use client";

import { useMemo } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { ArrowLeft, FileX, Send } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ETIQUETA_PARTIDA, ETIQUETA_UNIDAD } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { RAIZ_CONSULTAS, useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useTitularDePortal } from "@/nucleo/sesion/use-titular-de-portal";

import { repoLicitaciones } from "../datos/repositorios";
import { responderLicitacion } from "../datos/servicios";
import {
  capturaDePrecios,
  esquemaRespuesta,
  preciosDeCaptura,
  type RespuestaFormulario,
  type RespuestaValidada,
} from "../licitaciones/esquemas";
import { FormularioPrecios } from "../licitaciones/formulario-precios";
import { ESTADO_PORTAL, vistaPortal, type VistaPortal } from "./agregados";

function Volver() {
  return (
    <Link href="/mis-licitaciones" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      Mis licitaciones
    </Link>
  );
}

/** Captura de precios de la ronda abierta; queda la propuesta enviada para corregirla. */
function FormularioRespuesta({
  vista,
  proveedorId,
}: {
  vista: VistaPortal;
  proveedorId: string;
}) {
  const { licitacion } = vista;
  const esquema = useMemo(() => esquemaRespuesta(licitacion), [licitacion]);
  const form = useForm<RespuestaFormulario, unknown, RespuestaValidada>({
    resolver: zodResolver(esquema),
    defaultValues: { proveedorId, precios: capturaDePrecios(vista.propuesta?.precios) },
  });
  const enviar = useMutacion({
    ejecutar: (valores: RespuestaValidada) =>
      // En la sucursal de la licitación: quien responde puede tener otra activa.
      conContextoDatos({ sucursalActivaId: licitacion.sucursalId }, () =>
        responderLicitacion(
          licitacion.id,
          proveedorId,
          preciosDeCaptura(licitacion.conceptos, valores.precios),
          "CONTRATISTA",
        ),
      ),
    exito: "Propuesta enviada. Puedes corregirla mientras la ronda siga abierta.",
  });

  return (
    <form
      onSubmit={form.handleSubmit(async (valores) => {
        await enviar.ejecutar(valores);
      })}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormularioPrecios
        conceptos={licitacion.conceptos}
        form={form}
        prefijoId="portal-precio"
      />
      <SoloConPermiso permiso="obra.portal-contratista.responder">
        <div className="flex justify-end">
          <Button type="submit" disabled={enviar.pendiente}>
            <Send aria-hidden />
            {enviar.pendiente
              ? "Enviando…"
              : vista.estado === "RESPONDIDA"
                ? "Corregir propuesta"
                : "Enviar propuesta"}
          </Button>
        </div>
      </SoloConPermiso>
    </form>
  );
}

/** La propuesta ya enviada, de solo lectura. */
function PropuestaEnviada({ vista }: { vista: VistaPortal }) {
  const { licitacion, propuesta } = vista;
  if (!propuesta?.respondio || !propuesta.precios) {
    return (
      <p className="text-sm text-texto-secundario">
        No enviaste propuesta en la última ronda.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-borde">
      <table className="w-full text-sm">
        <caption className="sr-only">Tu propuesta enviada</caption>
        <thead className="bg-superficie-hundida text-xs text-texto-secundario">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Concepto
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Volumen
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Precio unitario
            </th>
          </tr>
        </thead>
        <tbody>
          {licitacion.conceptos.map((c) => (
            <tr key={c.id} className="border-t border-borde">
              <th scope="row" className="px-3 py-2 text-left font-normal">
                <span className="block font-mono text-xs text-texto-secundario">
                  {c.clave}
                </span>
                {c.descripcion}
              </th>
              <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                {formatNumero(c.volumen)} {ETIQUETA_UNIDAD[c.unidad]}
              </td>
              <td className="px-3 py-2 text-right">
                <MoneyAmount
                  valor={
                    propuesta.precios?.find((p) => p.conceptoId === c.id)
                      ?.precioUnitario ?? 0
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-borde bg-superficie-hundida">
            <th scope="row" colSpan={2} className="px-3 py-2 text-right font-medium">
              Total
            </th>
            <td className="px-3 py-2 text-right">
              <MoneyAmount valor={propuesta.monto ?? 0} className="font-semibold" />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Una licitación en el portal del contratista: su catálogo y su propuesta. */
export function ResponderLicitacion({ licitacionId }: { licitacionId: string }) {
  const clienteConsultas = useQueryClient();
  const titular = useTitularDePortal("contratista");
  const proveedorId = titular.titularId;
  const consulta = useConsulta(
    [repoLicitaciones.coleccion, "portal", proveedorId ?? "", licitacionId],
    async () =>
      proveedorId
        ? vistaPortal(
            await repoLicitaciones.listarTodas(),
            await repoProyectos.listarTodas(),
            licitacionId,
            proveedorId,
          )
        : null,
  );

  if (consulta.error) {
    return (
      <EstadoError
        error={consulta.error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }
  if (consulta.cargando || titular.cargando) {
    return (
      <div aria-busy className="flex flex-col gap-6">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }
  const vista = consulta.datos;
  if (!vista || !proveedorId) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FileX}
          titulo="No encontramos esta licitación"
          descripcion="Puede que no exista, que ya se haya adjudicado o que no estés invitado."
          accion={<Volver />}
        />
      </div>
    );
  }

  const estado = ESTADO_PORTAL[vista.estado];
  const puedeResponder =
    vista.estado === "POR_RESPONDER" || vista.estado === "RESPONDIDA";

  return (
    <>
      <PageHeader
        titulo={`${ETIQUETA_PARTIDA[vista.licitacion.partida]} · ${vista.proyecto}`}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono">{vista.licitacion.folio}</span>
            {vista.rondaAbierta ? (
              <>
                <span aria-hidden>·</span>
                <span>Ronda {vista.rondaAbierta} abierta</span>
              </>
            ) : null}
            <StatusChip tono={estado.tono} etiqueta={estado.etiqueta} />
          </span>
        }
        acciones={<Volver />}
      />
      <section className="flex flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-[-0.01em]">
            {puedeResponder ? "Tu propuesta por precio unitario" : "Tu última propuesta"}
          </h2>
          {vista.propuesta?.respondidaEl ? (
            <span className="text-xs text-texto-secundario">
              Enviada el {formatFecha(vista.propuesta.respondidaEl)}
            </span>
          ) : null}
        </header>
        {puedeResponder ? (
          <FormularioRespuesta vista={vista} proveedorId={proveedorId} />
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-texto-secundario">
              {vista.estado === "FUERA"
                ? "No participas en la ronda abierta de esta licitación."
                : "La ronda está cerrada: control de obra está revisando las propuestas."}
            </p>
            <PropuestaEnviada vista={vista} />
          </div>
        )}
      </section>
    </>
  );
}
