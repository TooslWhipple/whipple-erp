"use client";

import { useQueryClient } from "@tanstack/react-query";

import {
  BarraProgreso,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { ETIQUETA_CLASIFICACION, repoCategorias } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoCuentasPorPagar } from "@/modulos/finanzas";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatMonedaCompacta, formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { Dato } from "../comun/piezas";
import { resumenFinanciero } from "../dominio/financiero";
import type { ContextoExpediente } from "./contexto";

/** Financiero: venta y cobranza, presupuesto contra lo ejercido y flujo del proyecto. */
export function PestanaFinanciero({ proyecto, hoy }: ContextoExpediente) {
  const clienteConsultas = useQueryClient();
  const porCobrar = useLista(repoCuentasPorCobrar);
  const porPagar = useLista(repoCuentasPorPagar);
  const categorias = useLista(repoCategorias);
  const error = porCobrar.error ?? porPagar.error ?? categorias.error;
  const cargando = porCobrar.cargando || porPagar.cargando || categorias.cargando;

  if (error) {
    return (
      <EstadoError
        error={error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }

  const resumen = resumenFinanciero(
    proyecto,
    porCobrar.datos,
    porPagar.datos,
    categorias.datos,
    hoy,
  );

  return (
    <div className="flex flex-col gap-6">
      <KpiRow>
        <KpiCard
          etiqueta="Venta"
          valor={formatMonedaCompacta(resumen.venta)}
          subtexto="valor del proyecto con IVA"
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Cobrado"
          valor={formatMonedaCompacta(resumen.cobrado)}
          subtexto={`de ${formatMonedaCompacta(resumen.facturado)} facturado`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Por cobrar"
          valor={formatMonedaCompacta(resumen.saldoPorCobrar)}
          tono={resumen.vencidoPorCobrar > 0 ? "alerta" : "neutro"}
          subtexto={`${formatMonedaCompacta(resumen.vencidoPorCobrar)} vencido`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Ejercido"
          valor={formatMonedaCompacta(resumen.ejercido)}
          subtexto={`${formatMonedaCompacta(resumen.comprometido)} comprometido`}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Flujo"
          valor={formatMonedaCompacta(resumen.flujo)}
          tono={resumen.flujo < 0 ? "peligro" : "positivo"}
          subtexto="cobrado menos pagado"
          cargando={cargando}
        />
      </KpiRow>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionCard titulo="Presupuesto contra ejercido">
          {cargando ? (
            <div aria-busy className="flex flex-col gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {resumen.porClasificacion.map((renglon) => {
                const etiqueta = ETIQUETA_CLASIFICACION[renglon.clasificacion];
                const fraccion =
                  renglon.presupuesto > 0 ? renglon.ejercido / renglon.presupuesto : 0;
                return (
                  <li key={renglon.clasificacion} className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                      <span className="font-medium">{etiqueta}</span>
                      <span className="text-texto-secundario tabular-nums">
                        <MoneyAmount valor={renglon.ejercido} className="text-texto" /> de{" "}
                        <MoneyAmount valor={renglon.presupuesto} />
                      </span>
                    </div>
                    <BarraProgreso
                      valor={fraccion}
                      tono={fraccion > 1 ? "rojo" : "marca"}
                      etiqueta={`${etiqueta}: ejercido sobre presupuesto`}
                    />
                    <span className="text-xs text-texto-terciario">
                      Comprometido <MoneyAmount valor={renglon.comprometido} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-xs text-texto-terciario">
            El presupuesto va sin IVA; lo ejercido y lo comprometido son los totales de
            las cuentas por pagar del proyecto en MXN.
            {resumen.fueraDeMoneda > 0
              ? ` Quedan fuera ${formatNumero(resumen.fueraDeMoneda)} ${resumen.fueraDeMoneda === 1 ? "cuenta" : "cuentas"} en USD.`
              : null}
          </p>
        </SectionCard>

        <SectionCard titulo="Rentabilidad esperada">
          <dl>
            <Dato etiqueta="Venta sin IVA">
              <MoneyAmount valor={proyecto.subtotalVenta} />
            </Dato>
            <Dato etiqueta="Presupuesto">
              <MoneyAmount valor={resumen.presupuesto} />
            </Dato>
            <Dato etiqueta="Rentabilidad">
              <MoneyAmount valor={resumen.rentabilidad} conSigno />
            </Dato>
            <Dato etiqueta="Margen">{formatPorcentaje(resumen.margen)}</Dato>
          </dl>
        </SectionCard>
      </div>
    </div>
  );
}
