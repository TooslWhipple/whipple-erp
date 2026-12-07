"use client";

import {
  BarraProgreso,
  GraficaBarras,
  KpiCard,
  KpiRow,
  MoneyAmount,
  SectionCard,
  type TonoChip,
} from "@/components/shared";
import {
  ETIQUETA_RANGO_ANTIGUEDAD,
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoPagos,
  type RangoAntiguedad,
} from "@/modulos/finanzas";
import { useLista } from "@/nucleo/datos/hooks";
import {
  formatMesAnio,
  formatMoneda,
  formatMonedaCompacta,
  formatNumero,
} from "@/nucleo/formato";
import type { Rol } from "@/nucleo/sesion/tipos";
import type { FechaISO } from "@/nucleo/tipos";

import {
  MESES_FLUJO,
  PERMISOS_TABLERO,
  RUTAS_TABLERO,
  enlaceSiPuede,
  resumenFinanzas,
  type SeccionesTablero,
} from "./agregados";
import {
  BloqueSeccion,
  EsqueletoGrafica,
  EsqueletoLista,
  estadoDeConsultas,
} from "./bloque-seccion";

const ALTO_GRAFICA = 240;

/** Al corriente en verde, el atraso corto en ámbar y el largo en rojo. */
const TONO_RANGO: Readonly<Record<RangoAntiguedad, TonoChip>> = {
  CORRIENTE: "verde",
  "1-30": "ambar",
  "31-60": "ambar",
  "61-90": "rojo",
  "+90": "rojo",
};

function cuentas(n: number): string {
  return `${formatNumero(n)} ${n === 1 ? "cuenta" : "cuentas"}`;
}

/** Cartera, flujo de efectivo y antigüedad de lo que nos deben. */
export function SeccionFinanzas({
  partes,
  rol,
  hoy,
}: {
  partes: NonNullable<SeccionesTablero["finanzas"]>;
  rol: Rol | undefined;
  hoy: FechaISO;
}) {
  const cobrar = useLista(repoCuentasPorCobrar);
  const pagar = useLista(repoCuentasPorPagar);
  const pagos = useLista(repoPagos);
  const { cargando, error } = estadoDeConsultas([cobrar, pagar, pagos]);

  const resumen = resumenFinanzas({
    cobrar: cobrar.datos,
    pagar: pagar.datos,
    pagos: pagos.datos,
    hoy,
  });
  const { porCobrar, porPagar, flujoDelMes } = resumen;
  const flujo = resumen.flujo.map((mes) => ({
    ...mes,
    etiqueta: formatMesAnio(mes.mes),
  }));
  const enlaceCobrar = enlaceSiPuede(
    rol,
    PERMISOS_TABLERO.porCobrar,
    RUTAS_TABLERO.porCobrar,
  );

  return (
    <BloqueSeccion
      titulo="Finanzas"
      descripcion="Lo que nos deben, lo que debemos y el dinero que entró y salió. Solo cuentas en MXN."
      error={error}
    >
      <KpiRow>
        <KpiCard
          etiqueta="Por cobrar"
          valor={formatMoneda(porCobrar.saldo)}
          subtexto={
            porCobrar.fueraDeMoneda > 0
              ? `Sin ${cuentas(porCobrar.fueraDeMoneda)} en USD`
              : "Saldo pendiente de clientes"
          }
          cargando={cargando}
          href={enlaceCobrar}
        />
        {partes.porPagar ? (
          <KpiCard
            etiqueta="Por pagar"
            valor={formatMoneda(porPagar.saldo)}
            subtexto={
              porPagar.vencido > 0
                ? `${formatMoneda(porPagar.vencido)} vencido`
                : "Saldo pendiente con proveedores"
            }
            cargando={cargando}
            href={enlaceSiPuede(rol, PERMISOS_TABLERO.porPagar, RUTAS_TABLERO.porPagar)}
          />
        ) : null}
        <KpiCard
          etiqueta="Vencido por cobrar"
          valor={formatMoneda(porCobrar.vencido)}
          subtexto={cuentas(porCobrar.cuentasVencidas)}
          tono={porCobrar.vencido > 0 ? "peligro" : "neutro"}
          cargando={cargando}
          href={enlaceCobrar}
        />
        {partes.flujo ? (
          <KpiCard
            etiqueta="Flujo del mes"
            valor={formatMoneda(flujoDelMes.neto)}
            subtexto={`Cobrado ${formatMonedaCompacta(flujoDelMes.cobrado)} · pagado ${formatMonedaCompacta(flujoDelMes.pagado)}`}
            tono={flujoDelMes.neto < 0 ? "peligro" : "positivo"}
            cargando={cargando}
            href={enlaceSiPuede(rol, PERMISOS_TABLERO.pagos, RUTAS_TABLERO.pagos)}
          />
        ) : null}
      </KpiRow>

      <div
        className={
          partes.flujo
            ? "grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
            : "grid gap-6"
        }
      >
        {partes.flujo ? (
          <SectionCard titulo={`Cobrado contra pagado, últimos ${MESES_FLUJO} meses`}>
            {cargando ? (
              <EsqueletoGrafica alto={ALTO_GRAFICA} />
            ) : (
              <GraficaBarras
                datos={flujo}
                claveX="etiqueta"
                series={[
                  { clave: "cobrado", etiqueta: "Cobrado", tono: "serie1" },
                  { clave: "pagado", etiqueta: "Pagado", tono: "serie2" },
                ]}
                formatoValor={formatMonedaCompacta}
                etiqueta={`Cobrado contra pagado de los últimos ${MESES_FLUJO} meses, en MXN`}
                alto={ALTO_GRAFICA}
              />
            )}
          </SectionCard>
        ) : null}
        <SectionCard titulo="Antigüedad de lo que nos deben">
          {cargando ? (
            <EsqueletoLista />
          ) : porCobrar.saldo === 0 ? (
            <p className="text-sm text-texto-secundario">
              No hay saldos pendientes de cobro.
            </p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {resumen.antiguedad.map((rango) => (
                <li key={rango.rango} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-texto">
                      {ETIQUETA_RANGO_ANTIGUEDAD[rango.rango]}
                      <span className="text-xs text-texto-secundario">
                        {" "}
                        · {cuentas(rango.cuentas)}
                      </span>
                    </span>
                    <MoneyAmount valor={rango.monto} className="font-medium" />
                  </div>
                  <BarraProgreso
                    valor={rango.monto / porCobrar.saldo}
                    tono={TONO_RANGO[rango.rango]}
                    etiqueta={`Parte del saldo en ${ETIQUETA_RANGO_ANTIGUEDAD[rango.rango]}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </BloqueSeccion>
  );
}
