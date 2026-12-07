"use client";

import { Gavel, HardHat } from "lucide-react";

import { BarraProgreso, EmptyState, MoneyAmount, SectionCard } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { Dato, Indice } from "../comun/piezas";
import { alertasObra, indicadoresObra } from "../dominio/obra";
import type { ContextoExpediente } from "./contexto";
import { ListaAlertas } from "./lista-alertas";

/** Resumen: los indicadores de la obra y sus alertas; sin contratos, cómo empezar. */
export function PestanaResumen({
  contratos,
  cortes,
  estimaciones,
  hoy,
  abrirPestana,
}: ContextoExpediente) {
  const puedeLicitar = usePermiso("obra.licitaciones.gestionar");
  const indicadores = indicadoresObra(contratos, cortes, estimaciones, hoy);

  if (!indicadores) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={HardHat}
          titulo="Este proyecto aún no tiene contratos de obra"
          descripcion="Los contratos nacen al adjudicar una licitación. Cuando haya uno, aquí verás el avance, el valor ganado y las alertas."
          accion={
            puedeLicitar ? (
              <Button onClick={() => abrirPestana("licitaciones")}>
                <Gavel aria-hidden />
                Licitar una partida
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <SectionCard titulo="Indicadores de la obra">
        <dl>
          <Dato etiqueta="Presupuesto de obra">
            <MoneyAmount valor={indicadores.presupuesto} />
          </Dato>
          <Dato etiqueta="Avance físico">
            <BarraProgreso valor={indicadores.avanceFisico} etiqueta="Avance físico" />
          </Dato>
          <Dato etiqueta="Avance planeado">
            <BarraProgreso
              valor={indicadores.avancePlaneado}
              tono="neutro"
              etiqueta="Avance planeado"
            />
          </Dato>
          <Dato etiqueta="Valor ganado (EV)">
            <MoneyAmount valor={indicadores.ev} />
          </Dato>
          <Dato etiqueta="Valor planeado (PV)">
            <MoneyAmount valor={indicadores.pv} />
          </Dato>
          <Dato etiqueta="Índice de tiempo (SPI)">
            <Indice valor={indicadores.spi} />
          </Dato>
          <Dato etiqueta="Índice de costo (CPI)">
            <Indice valor={indicadores.cpi} />
          </Dato>
          <Dato etiqueta="Término planeado">{formatFecha(indicadores.finPlan)}</Dato>
          <Dato etiqueta="Término proyectado">
            {indicadores.fechaProyectada ? (
              <span>
                {formatFecha(indicadores.fechaProyectada)}
                {indicadores.diasRetraso !== null && indicadores.diasRetraso !== 0 ? (
                  <span className="text-texto-secundario">
                    {" · "}
                    {indicadores.diasRetraso > 0
                      ? `${formatNumero(indicadores.diasRetraso)} días de retraso`
                      : `${formatNumero(-indicadores.diasRetraso)} días antes`}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="text-texto-terciario">Sin proyección</span>
            )}
          </Dato>
        </dl>
      </SectionCard>
      <ListaAlertas alertas={alertasObra(contratos, cortes, estimaciones, hoy)} />
    </div>
  );
}
