"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, Wallet } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { TONO_NIVEL_SCORE } from "@/modulos/compras";
import { ETIQUETA_ESTADO_CUENTA, TONO_ESTADO_CUENTA } from "@/modulos/finanzas";
import {
  formatFecha,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";

import { Dato, MarcoDelPortal } from "../comun/piezas";
import { usePortal } from "../comun/use-portal";
import { NIVEL_EN_PORTAL } from "../dominio/inicio";
import { ETIQUETA_TIPO_DE_ENTREGA } from "../dominio/pedidos";
import type {
  EntregaProgramada,
  FilaDeFactura,
  VistaDeScorecard,
} from "../dominio/tipos";

type Panel = "entregas" | "cobros";

const PANELES: readonly { valor: Panel; etiqueta: string }[] = [
  { valor: "entregas", etiqueta: "Entregas" },
  { valor: "cobros", etiqueta: "Cobros" },
];

const RUTA_PEDIDOS = "/portales/proveedor/pedidos";

/**
 * Inicio del portal de proveedores (captura `p12-2`): las cinco tarjetas
 * (cuatro sin `mercancia-danada`), las entregas programadas y los cobros
 * próximos, y «Mi desempeño» con el scorecard si su solución está prendida.
 */
export function InicioDelPortal() {
  const portal = usePortal();
  const [panel, setPanel] = useState<Panel>("entregas");
  const { soluciones } = portal;

  return (
    <MarcoDelPortal
      portal={portal}
      titulo="Inicio"
      descripcion="Lo que te debemos, tus entregas por venir y tus cobros."
    >
      {(datos) => {
        const { inicio } = datos;
        const conCargos = soluciones.mercanciaDanada && inicio.cargos !== undefined;
        return (
          <>
            <KpiRow>
              <KpiCard
                etiqueta="Total de cobros pendientes"
                valor={formatMoneda(inicio.cobrosPendientes)}
                subtexto="saldo de tus facturas"
                href="/portales/proveedor/facturas"
              />
              {conCargos ? (
                <KpiCard
                  etiqueta="Cargos a proveedor"
                  valor={formatMoneda(inicio.cargos ?? 0)}
                  subtexto="por mercancía dañada"
                  tono={(inicio.cargos ?? 0) > 0 ? "alerta" : "neutro"}
                  href="/portales/proveedor/danos"
                />
              ) : null}
              <KpiCard
                etiqueta="Total a cobrar"
                valor={formatMoneda(inicio.totalACobrar)}
                subtexto={conCargos ? "cobros menos cargos" : "cobros pendientes"}
                tono={inicio.totalACobrar < 0 ? "peligro" : "positivo"}
                href="/portales/proveedor/estado-de-cuenta"
              />
              <KpiCard
                etiqueta="Artículos pendientes de entrega"
                valor={formatNumero(inicio.articulosPendientes)}
                subtexto="piezas por entregar"
                href={RUTA_PEDIDOS}
              />
              <KpiCard
                etiqueta="Valor de artículos pendientes"
                valor={formatMoneda(inicio.valorPendiente)}
                subtexto="sin IVA"
              />
            </KpiRow>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <SectionCard
                titulo={panel === "entregas" ? "Entregas programadas" : "Cobros próximos"}
                extra={
                  <SegmentedControl
                    opciones={PANELES}
                    valor={panel}
                    onChange={setPanel}
                    etiqueta="Panel del inicio"
                  />
                }
              >
                {panel === "entregas" ? (
                  <ListaDeEntregas entregas={datos.entregas} />
                ) : (
                  <ListaDeCobros cobros={datos.cobrosProximos} />
                )}
              </SectionCard>
              {soluciones.scorecardDeProveedores && datos.scorecard ? (
                <MiDesempeno scorecard={datos.scorecard} />
              ) : null}
            </div>
          </>
        );
      }}
    </MarcoDelPortal>
  );
}

function ListaDeEntregas({ entregas }: { entregas: readonly EntregaProgramada[] }) {
  if (entregas.length === 0) {
    return (
      <EmptyState
        icono={CalendarCheck}
        titulo="Sin entregas por hacer"
        descripcion="Cuando tengas pedidos abiertos con fecha, aparecen aquí por día."
      />
    );
  }
  return (
    <ul className="divide-y divide-borde">
      {entregas.map((entrega) => (
        <li key={entrega.fecha} className="space-y-2 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-texto tabular-nums">
              {formatFecha(entrega.fecha)}
            </span>
            <span className="text-xs text-texto-secundario">
              {ETIQUETA_TIPO_DE_ENTREGA[entrega.tipo]}
            </span>
            {entrega.atrasada ? <StatusChip tono="rojo" etiqueta="Atrasada" /> : null}
          </div>
          <ul className="space-y-1">
            {entrega.pedidos.map((pedido) => (
              <li
                key={pedido.id}
                className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
              >
                <Link
                  href={`${RUTA_PEDIDOS}?id=${pedido.id}`}
                  className="font-mono text-xs text-marca hover:underline"
                >
                  {pedido.folio}
                </Link>
                <span className="text-texto-secundario tabular-nums">
                  {formatNumero(pedido.piezasPendientes)} piezas por entregar
                  {pedido.retraso > 0 ? (
                    <span className="ml-2 font-medium text-peligro">
                      {pedido.retraso} {pedido.retraso === 1 ? "día" : "días"} de retraso
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function ListaDeCobros({ cobros }: { cobros: readonly FilaDeFactura[] }) {
  if (cobros.length === 0) {
    return (
      <EmptyState
        icono={Wallet}
        titulo="Sin cobros pendientes"
        descripcion="Tus facturas con saldo aparecen aquí, las vencidas primero."
      />
    );
  }
  return (
    <ul className="divide-y divide-borde">
      {cobros.map((factura) => (
        <li
          key={factura.id}
          className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
        >
          <span className="flex min-w-0 flex-col">
            <span className="font-mono text-xs text-texto">{factura.folio}</span>
            <span className="text-xs text-texto-secundario">
              {factura.fechaVencimiento
                ? `Vence el ${formatFecha(factura.fechaVencimiento)}`
                : "Sin vencimiento"}
            </span>
          </span>
          <span className="flex items-center gap-3">
            <StatusChip
              tono={TONO_ESTADO_CUENTA[factura.estado]}
              etiqueta={ETIQUETA_ESTADO_CUENTA[factura.estado]}
            />
            <MoneyAmount valor={factura.saldo} className="font-medium" />
          </span>
        </li>
      ))}
    </ul>
  );
}

function MiDesempeno({ scorecard }: { scorecard: VistaDeScorecard }) {
  return (
    <SectionCard
      titulo="Mi desempeño"
      extra={
        <StatusChip
          tono={TONO_NIVEL_SCORE[scorecard.nivel]}
          etiqueta={NIVEL_EN_PORTAL[scorecard.nivel]}
        />
      }
    >
      <div className="space-y-4">
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold text-texto tabular-nums">
            {formatNumero(scorecard.score)}
          </span>
          <span className="text-sm text-texto-secundario">de 100 puntos</span>
        </p>
        <dl>
          <Dato etiqueta="Puntualidad">
            <BarraProgreso valor={scorecard.puntualidad} etiqueta="Puntualidad" />
          </Dato>
          <Dato etiqueta="Cumplimiento">
            <BarraProgreso valor={scorecard.cumplimiento} etiqueta="Cumplimiento" />
          </Dato>
          <Dato etiqueta="Tasa de daños">
            <span
              className={
                scorecard.tasaDeDanos === null ? "text-texto-terciario" : "tabular-nums"
              }
            >
              {scorecard.textoTasaDeDanos}
            </span>
          </Dato>
          <Dato etiqueta="Merma">
            <span
              className={scorecard.merma > scorecard.tolerancia ? "text-peligro" : ""}
            >
              {formatPorcentaje(scorecard.merma)} (tolerancia{" "}
              {formatPorcentaje(scorecard.tolerancia)})
            </span>
          </Dato>
        </dl>
        {scorecard.alertas.length > 0 ? (
          <ul className="space-y-1 border-t border-borde pt-3 text-sm text-atencion">
            {scorecard.alertas.map((alerta) => (
              <li key={alerta}>{alerta}</li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-borde pt-3 text-sm text-texto-secundario">
            Sin alertas en los últimos seis meses.
          </p>
        )}
      </div>
    </SectionCard>
  );
}
