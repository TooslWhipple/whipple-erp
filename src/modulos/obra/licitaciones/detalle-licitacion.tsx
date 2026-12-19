"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import {
  GraficaBarras,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
  SoloConPermiso,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_PARTIDA, ETIQUETA_UNIDAD, type Proveedor } from "@/modulos/catalogos";
import { formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import type { ContratoObra, Licitacion } from "../dominio/tipos";
import { AccionesLicitacion } from "./acciones-licitacion";
import {
  ESTADO_LICITACION,
  datosGraficaMejores,
  descripcionContraBase,
  eventosDecision,
  matrizProveedores,
  resumenLicitacion,
  type CeldaRonda,
  type ProveedorNombrado,
} from "./agregados";
import { ComparativoConceptos } from "./comparativo-conceptos";

/** Bloque con título fuera del borde: la tabla de adentro pinta el suyo. */
function Bloque({
  titulo,
  extra,
  children,
}: {
  titulo: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-[-0.01em]">{titulo}</h2>
        {extra}
      </header>
      {children}
    </section>
  );
}

function Celda({ celda }: { celda: CeldaRonda }) {
  switch (celda.tipo) {
    case "MONTO":
      return (
        <span className="inline-flex flex-col items-end">
          <MoneyAmount
            valor={celda.monto}
            className={celda.esMejor ? "font-semibold text-exito" : undefined}
          />
          <span className="text-xs text-texto-secundario">
            {celda.esMejor ? "Mejor de la ronda" : null}
            {celda.esMejor && celda.capturadaPor ? " · " : null}
            {celda.capturadaPor === "CONTRATISTA"
              ? "Desde el portal"
              : celda.capturadaPor === "PMO"
                ? "Capturó control de obra"
                : null}
          </span>
        </span>
      );
    case "POR_RESPONDER":
      return <StatusChip tono="ambar" etiqueta="Por responder" />;
    case "SIN_RESPUESTA":
      return <span className="text-texto-secundario">No respondió</span>;
    case "DESCARTADO":
      return <StatusChip tono="rojo" etiqueta="Descartado" />;
    case "FUERA":
      return <span className="text-texto-terciario">—</span>;
  }
}

/** Detalle de una licitación: catálogo, invitados, rondas, comparativo y acciones. */
export function DetalleLicitacion({
  licitacion,
  proveedores,
  usuarios,
  hoy,
  onVolver,
  onAdjudicada,
}: {
  licitacion: Licitacion;
  proveedores: readonly Proveedor[];
  usuarios: readonly ProveedorNombrado[];
  hoy: FechaISO;
  onVolver: () => void;
  onAdjudicada: (contrato: ContratoObra | undefined) => void;
}) {
  const resumen = resumenLicitacion(licitacion);
  const contraBase = resumen.contraBase
    ? descripcionContraBase(resumen.contraBase)
    : undefined;
  const matriz = matrizProveedores(licitacion, proveedores);
  const grafica = datosGraficaMejores(licitacion);
  const estado = ESTADO_LICITACION[licitacion.estado];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-[-0.01em]">
              {ETIQUETA_PARTIDA[licitacion.partida]}
            </h2>
            <StatusChip tono={estado.tono} etiqueta={estado.etiqueta} />
          </div>
          <span className="font-mono text-xs text-texto-secundario">
            {licitacion.folio}
          </span>
        </div>
        <Button variant="outline" onClick={onVolver}>
          <ArrowLeft aria-hidden />
          Todas las licitaciones
        </Button>
      </div>

      <KpiRow>
        <KpiCard
          etiqueta="Presupuesto base"
          valor={formatMonedaCompacta(licitacion.presupuestoBase)}
          subtexto="interno, sin IVA"
        />
        <KpiCard
          etiqueta={licitacion.estado === "ADJUDICADA" ? "Adjudicado" : "Mejor propuesta"}
          valor={
            resumen.montoReferencia === undefined
              ? "—"
              : formatMonedaCompacta(resumen.montoReferencia)
          }
          tono={
            contraBase?.tono === "peligro"
              ? "peligro"
              : contraBase?.tono === "positivo"
                ? "positivo"
                : "neutro"
          }
          subtexto={
            resumen.rondaReferencia === undefined
              ? (contraBase?.texto ?? "sin propuestas cerradas")
              : `Ronda ${resumen.rondaReferencia} · ${contraBase?.texto ?? "sin base"}`
          }
        />
        <KpiCard
          etiqueta="Respuesta"
          valor={`${formatNumero(resumen.respuesta.respondieron)} de ${formatNumero(resumen.respuesta.invitados)}`}
          subtexto="invitados que respondieron"
        />
        <KpiCard
          etiqueta="Ahorro"
          valor={
            resumen.ahorro === undefined ? "—" : formatMonedaCompacta(resumen.ahorro)
          }
          tono={
            resumen.ahorro !== undefined && resumen.ahorro > 0 ? "positivo" : "neutro"
          }
          subtexto="entre la primera y la última ronda"
        />
      </KpiRow>

      <SoloConPermiso permiso="obra.licitaciones.gestionar">
        <AccionesLicitacion
          licitacion={licitacion}
          proveedores={proveedores}
          hoy={hoy}
          onAdjudicada={onAdjudicada}
        />
      </SoloConPermiso>

      <Bloque titulo="Catálogo de conceptos">
        {licitacion.conceptos.length === 0 ? (
          <p className="rounded-lg border border-borde bg-superficie px-4 py-6 text-center text-sm text-texto-secundario">
            Sin catálogo todavía: defínelo para invitar a cotizar por precio unitario.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-borde bg-superficie">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Catálogo de conceptos de la licitación
              </caption>
              <thead className="bg-superficie-hundida text-xs text-texto-secundario">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Clave
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Descripción
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Volumen
                  </th>
                </tr>
              </thead>
              <tbody>
                {licitacion.conceptos.map((c) => (
                  <tr key={c.id} className="border-t border-borde">
                    <td className="px-3 py-2 font-mono text-xs">{c.clave}</td>
                    <td className="px-3 py-2">{c.descripcion}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {formatNumero(c.volumen)} {ETIQUETA_UNIDAD[c.unidad]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloque>

      <Bloque titulo="Invitados y rondas">
        <div className="overflow-x-auto rounded-lg border border-borde bg-superficie">
          <table className="w-full text-sm">
            <caption className="sr-only">Respuesta de cada invitado por ronda</caption>
            <thead className="bg-superficie-hundida text-xs text-texto-secundario">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Contratista
                </th>
                {licitacion.rondas.map((r) => (
                  <th
                    key={r.numero}
                    scope="col"
                    className="px-3 py-2 text-right font-medium"
                  >
                    Ronda {r.numero}
                    {r.estado === "ABIERTA" ? " (abierta)" : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matriz.map((fila) => (
                <tr key={fila.proveedor.id} className="border-t border-borde align-top">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <span className="flex flex-wrap items-center gap-2">
                      {fila.proveedor.nombre}
                      {fila.esGanador ? (
                        <StatusChip tono="verde" etiqueta="Ganador" />
                      ) : null}
                    </span>
                  </th>
                  {fila.celdas.map((celda, i) => (
                    <td
                      key={licitacion.rondas[i].numero}
                      className="px-3 py-2 text-right"
                    >
                      <Celda celda={celda} />
                    </td>
                  ))}
                </tr>
              ))}
              {licitacion.rondas.length === 0 ? (
                <tr className="border-t border-borde">
                  <td className="px-3 py-2 text-texto-secundario">
                    Aún no hay rondas: se abren al enviar las invitaciones.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Bloque>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionCard titulo="Línea de tiempo">
          {licitacion.rondas.length === 0 ? (
            <p className="text-sm text-texto-secundario">Todavía no hay rondas.</p>
          ) : (
            <Timeline eventos={eventosDecision(licitacion, proveedores, usuarios)} />
          )}
        </SectionCard>
        <SectionCard titulo="Mejor propuesta por ronda">
          {grafica.length === 0 ? (
            <p className="text-sm text-texto-secundario">
              La gráfica aparece al cerrar la primera ronda.
            </p>
          ) : (
            <GraficaBarras
              datos={grafica}
              claveX="ronda"
              series={[
                { clave: "mejor", etiqueta: "Mejor propuesta", tono: "serie1" },
                { clave: "base", etiqueta: "Presupuesto base", tono: "serie6" },
              ]}
              formatoValor={formatMonedaCompacta}
              etiqueta="Mejor propuesta de cada ronda cerrada contra el presupuesto base"
              alto={220}
            />
          )}
        </SectionCard>
      </div>

      {licitacion.conceptos.length > 0 ? (
        <ComparativoConceptos licitacion={licitacion} proveedores={proveedores} />
      ) : null}
    </div>
  );
}
