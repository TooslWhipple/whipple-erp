"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import {
  BarraProgreso,
  BotonImprimir,
  MoneyAmount,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import {
  formatCantidad,
  formatFecha,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { Dato, EnlacesAccesibles } from "../../comun/piezas";
import { registrarSurtido } from "../datos/servicios";
import {
  abastoDeServicio,
  errorDeSurtido,
  focosDe,
  pendienteDePartida,
} from "../dominio/expedientes";
import {
  ETIQUETA_LINEA_DE_SERVICIO,
  ETIQUETA_TIPO_DE_SERVICIO,
  estaCerrado,
} from "../dominio/servicios";
import type { PartidaDeServicio, ServicioContratado } from "../dominio/tipos";
import { HojaExpediente } from "./hoja-expediente";
import { LineaDeTiempoDeServicio } from "./linea-de-tiempo";

/** Lo que la ficha muestra de otras colecciones, ya resuelto por la pantalla. */
export interface NombresDeFicha {
  cliente: string;
  responsable: string;
  /** Clave y nombre del proyecto ligado, si lo hay. */
  proyecto?: string;
  /** Etiqueta de cada equipo ligado. */
  equipos: readonly string[];
}

function esquemaSurtido(partida: PartidaDeServicio) {
  return z
    .object({ surtido: z.number({ error: "Escribe lo surtido." }) })
    .superRefine((valores, contexto) => {
      const error = errorDeSurtido(partida, valores.surtido);
      if (error) contexto.addIssue({ code: "custom", path: ["surtido"], message: error });
    });
}

type SurtidoFormulario = { surtido: number };

/** Captura de lo surtido de una partida, validada contra lo requerido. */
function FormularioSurtido({
  servicio,
  partida,
}: {
  servicio: ServicioContratado;
  partida: PartidaDeServicio;
}) {
  const form = useForm<SurtidoFormulario>({
    resolver: zodResolver(esquemaSurtido(partida)),
    defaultValues: { surtido: partida.surtido },
  });
  const guardar = useMutacion({
    ejecutar: (valores: SurtidoFormulario) =>
      registrarSurtido(servicio.id, partida.id, valores.surtido),
    exito: `Surtido de «${partida.descripcion}» guardado.`,
  });
  const id = `surtido-${servicio.id}-${partida.id}`;
  const error = form.formState.errors.surtido?.message;

  return (
    <form
      onSubmit={form.handleSubmit(async (valores) => {
        await guardar.ejecutar(valores);
      })}
      noValidate
      className="flex flex-col gap-1"
    >
      <div className="flex items-center gap-2">
        <Controller
          control={form.control}
          name="surtido"
          render={({ field }) => (
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="w-28"
              aria-label={`Surtido de ${partida.descripcion}`}
              aria-invalid={error ? true : undefined}
              value={Number.isFinite(field.value) ? field.value : ""}
              onChange={(e) =>
                field.onChange(
                  e.target.value === "" ? Number.NaN : Number(e.target.value),
                )
              }
              onBlur={field.onBlur}
            />
          )}
        />
        <Button type="submit" variant="outline" disabled={guardar.pendiente}>
          Guardar
        </Button>
      </div>
      {error ? <p className="text-xs text-peligro">{error}</p> : null}
    </form>
  );
}

function Partidas({
  servicio,
  editable,
}: {
  servicio: ServicioContratado;
  editable: boolean;
}) {
  if (servicio.partidas.length === 0) {
    return (
      <p className="text-sm text-texto-secundario">
        El servicio no tiene partidas: su fill rate queda en «—».
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-borde">
      {servicio.partidas.map((partida) => {
        const pendiente = pendienteDePartida(partida);
        return (
          <li key={partida.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="min-w-0 font-medium break-words">
                {partida.descripcion}
              </span>
              <span className="text-xs text-texto-secundario tabular-nums">
                {formatNumero(partida.surtido)} de {formatNumero(partida.requerido)}
                {pendiente > 0 ? (
                  <span className="text-peligro">
                    {" "}
                    · pendiente {formatNumero(pendiente)}
                  </span>
                ) : null}
              </span>
            </div>
            <BarraProgreso
              valor={partida.surtido / partida.requerido}
              tono={pendiente > 0 ? "ambar" : "verde"}
              etiqueta={`Surtido de ${partida.descripcion}`}
            />
            {editable ? (
              <FormularioSurtido servicio={servicio} partida={partida} />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Ficha de un expediente (captura p07-2): datos del servicio, partidas con su
 * surtido y la línea de tiempo de sus seis etapas. Con `editable` (permiso y
 * una sucursal concreta) se captura surtido y evidencia y se avanza la etapa
 * actual. La hoja imprimible solo aparece al imprimir.
 */
export function FichaServicio({
  servicio,
  nombres,
  hoy,
  editable,
  motivoSoloLectura,
  onCerrar,
}: {
  servicio: ServicioContratado;
  nombres: NombresDeFicha;
  hoy: FechaISO;
  editable: boolean;
  /** Por qué no se puede editar, si el rol sí tiene el permiso. */
  motivoSoloLectura?: string;
  onCerrar: () => void;
}) {
  const abasto = abastoDeServicio(servicio);
  const focos = focosDe(servicio, hoy);
  return (
    <>
      <div data-no-imprimir className="flex min-w-0 flex-col gap-4">
        <SectionCard
          titulo={
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="truncate">{servicio.folio}</span>
              {estaCerrado(servicio) ? (
                <StatusChip tono="verde" etiqueta="Cerrado" />
              ) : focos > 0 ? (
                <StatusChip
                  tono="rojo"
                  etiqueta={formatCantidad(focos, "foco", "focos")}
                />
              ) : null}
            </span>
          }
          extra={
            <span className="flex items-center gap-1">
              <BotonImprimir />
              <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={onCerrar}>
                <X aria-hidden />
              </Button>
            </span>
          }
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm font-medium break-words text-texto">
              {servicio.nombre}
            </p>
            {motivoSoloLectura ? (
              <p className="text-sm text-texto-secundario">{motivoSoloLectura}</p>
            ) : null}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              <Dato etiqueta="Tipo">{ETIQUETA_TIPO_DE_SERVICIO[servicio.tipo]}</Dato>
              <Dato etiqueta="Línea">{ETIQUETA_LINEA_DE_SERVICIO[servicio.linea]}</Dato>
              <Dato etiqueta="Cliente">{nombres.cliente}</Dato>
              <Dato etiqueta="Zona">{servicio.zona}</Dato>
              <Dato etiqueta="Responsable">{nombres.responsable}</Dato>
              <Dato etiqueta="Periodo">
                {formatFecha(servicio.inicio)} a {formatFecha(servicio.fin)}
              </Dato>
              <Dato etiqueta="Importe">
                <MoneyAmount valor={servicio.importe} />
              </Dato>
              {servicio.proyectoId && nombres.proyecto ? (
                <Dato etiqueta="Proyecto">
                  <EnlacesAccesibles
                    enlaces={[
                      {
                        clave: servicio.proyectoId,
                        etiqueta: nombres.proyecto,
                        ruta: `/proyectos/${servicio.proyectoId}`,
                      },
                    ]}
                    sinEnlaces={nombres.proyecto}
                  />
                </Dato>
              ) : null}
              <Dato etiqueta="Equipos">
                {nombres.equipos.length > 0 ? (
                  <ul className="flex flex-col gap-0.5">
                    {nombres.equipos.map((equipo) => (
                      <li key={equipo}>{equipo}</li>
                    ))}
                  </ul>
                ) : (
                  "—"
                )}
              </Dato>
            </dl>
          </div>
        </SectionCard>

        <SectionCard
          titulo="Partidas"
          extra={
            <span className="text-xs text-texto-secundario tabular-nums">
              Fill rate{" "}
              {abasto.fillRate === null ? "—" : formatPorcentaje(abasto.fillRate)}
            </span>
          }
        >
          <Partidas servicio={servicio} editable={editable} />
        </SectionCard>

        <SectionCard titulo="Línea de tiempo">
          <LineaDeTiempoDeServicio servicio={servicio} hoy={hoy} editable={editable} />
        </SectionCard>
      </div>
      <div className="hidden print:block">
        <HojaExpediente
          servicio={servicio}
          cliente={nombres.cliente}
          responsable={nombres.responsable}
          proyecto={nombres.proyecto}
          equipos={nombres.equipos}
          hoy={hoy}
        />
      </div>
    </>
  );
}
