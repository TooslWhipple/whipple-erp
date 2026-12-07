"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, Landmark, Pencil, Plus } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  GraficaLineas,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy, sumarDias } from "@/nucleo/fechas";
import { formatFecha, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { nombreDeBanco } from "../comun/dialogo-pago";
import { kpisBancos, saldoDeCuenta, saldosDiarios } from "../dominio/bancos";
import type { CuentaBancaria, MovimientoBancario } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoMovimientosBancarios,
  repoPagos,
} from "../datos/repositorios";
import { DialogoCuentaBancaria } from "./dialogo-cuenta-bancaria";
import { DialogoMovimiento } from "./dialogo-movimiento";
import type { MovimientoFormulario } from "./esquemas";
import { MovimientosDeCuenta } from "./movimientos";

/** Días de la gráfica de saldo. */
const DIAS_GRAFICA = 60;

function TarjetaCuenta({
  cuenta,
  saldo,
  elegida,
  onElegir,
}: {
  cuenta: CuentaBancaria;
  saldo: number;
  elegida: boolean;
  onElegir: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={elegida}
      onClick={onElegir}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-3 rounded-lg border bg-superficie p-4 text-left transition-colors duration-150 ease-salida hover:bg-superficie-hundida max-lg:min-h-11",
        elegida ? "border-marca bg-marca-sutil hover:bg-marca-sutil" : "border-borde",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-texto">{cuenta.banco}</p>
          <p className="truncate text-xs text-texto-secundario">
            {cuenta.alias} · <span className="font-mono">···{cuenta.terminacion}</span>
          </p>
        </div>
        {cuenta.activa ? (
          <span className="text-xs text-texto-secundario">{cuenta.moneda}</span>
        ) : (
          <StatusChip tono="neutro" etiqueta="Inactiva" />
        )}
      </div>
      <MoneyAmount
        valor={saldo}
        moneda={cuenta.moneda}
        className="text-xl font-semibold tracking-tight"
      />
    </button>
  );
}

/**
 * Bancos: una tarjeta por cuenta con su saldo calculado, indicadores del mes
 * y, de la cuenta elegida, su saldo de los últimos 60 días y sus movimientos.
 */
export function PantallaBancos() {
  const cuentas = useLista(repoCuentasBancarias);
  const movimientos = useLista(repoMovimientosBancarios);
  const pagos = useLista(repoPagos);
  const cobrar = useLista(repoCuentasPorCobrar);
  const pagar = useLista(repoCuentasPorPagar);
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const puedeCrear = usePermiso("finanzas.bancos.crear");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();

  const [elegidaId, setElegidaId] = useState<string | null>(null);
  const [dialogoCuenta, setDialogoCuenta] = useState<{ cuenta?: CuentaBancaria } | null>(
    null,
  );
  const [dialogoMovimiento, setDialogoMovimiento] = useState<{
    inicial?: MovimientoFormulario;
  } | null>(null);

  const consultas = [cuentas, movimientos, pagos, cobrar, pagar, clientes, proveedores];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const elegida =
    cuentas.datos.find((cuenta) => cuenta.id === elegidaId) ?? cuentas.datos[0];
  const kpis = kpisBancos(cuentas.datos, movimientos.datos, fechaHoy);
  const saldos = elegida
    ? saldosDiarios(
        elegida,
        movimientos.datos,
        sumarDias(fechaHoy, -(DIAS_GRAFICA - 1)),
        fechaHoy,
      ).map((dia) => ({ ...dia, etiqueta: formatFecha(dia.fecha) }))
    : [];
  const conMovimientos = (cuenta: CuentaBancaria | undefined) =>
    cuenta !== undefined &&
    movimientos.datos.some((movimiento) => movimiento.cuentaBancariaId === cuenta.id);

  function registrarInverso(movimiento: MovimientoBancario) {
    setDialogoMovimiento({
      inicial: {
        tipo: movimiento.tipo === "INGRESO" ? "EGRESO" : "INGRESO",
        fecha: fechaHoy,
        concepto: `Corrección: ${movimiento.concepto}`.slice(0, 120),
        monto: movimiento.monto,
      },
    });
  }

  const botonNueva = (
    <Button onClick={() => setDialogoCuenta({})}>
      <Plus aria-hidden />
      Nueva cuenta bancaria
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Bancos"
        conteo={cuentas.datos.length}
        descripcion="Saldos calculados con los cobros, los pagos y los movimientos manuales de cada cuenta."
        acciones={
          <SoloConPermiso permiso="finanzas.bancos.crear">{botonNueva}</SoloConPermiso>
        }
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Saldo total"
              valor={formatMonedaCompacta(kpis.saldoTotal)}
              subtexto={
                kpis.fueraDeMoneda > 0
                  ? `En MXN; sin ${formatNumero(kpis.fueraDeMoneda)} en USD`
                  : "Cuentas activas en MXN"
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Ingresos del mes"
              valor={formatMonedaCompacta(kpis.ingresosDelMes)}
              subtexto="Cuentas en MXN"
              tono="positivo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Egresos del mes"
              valor={formatMonedaCompacta(kpis.egresosDelMes)}
              subtexto="Cuentas en MXN"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Sin conciliar"
              valor={formatNumero(kpis.sinConciliar)}
              subtexto="Movimientos por revisar"
              tono={kpis.sinConciliar > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
          </KpiRow>

          {cargando ? (
            <div aria-busy className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28 w-full rounded-lg" />
              ))}
            </div>
          ) : !elegida ? (
            <EmptyState
              icono={Landmark}
              titulo="Todavía no hay cuentas bancarias"
              descripcion="Da de alta la primera para registrar en ella cobros, pagos y movimientos."
              accion={puedeCrear ? botonNueva : undefined}
            />
          ) : (
            <>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {cuentas.datos.map((cuenta) => (
                  <li key={cuenta.id}>
                    <TarjetaCuenta
                      cuenta={cuenta}
                      saldo={saldoDeCuenta(cuenta, movimientos.datos)}
                      elegida={cuenta.id === elegida.id}
                      onElegir={() => setElegidaId(cuenta.id)}
                    />
                  </li>
                ))}
              </ul>

              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold tracking-tight">
                    {nombreDeBanco(elegida)}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <SoloConPermiso permiso="finanzas.bancos.editar">
                      <Button
                        variant="outline"
                        onClick={() => setDialogoCuenta({ cuenta: elegida })}
                      >
                        <Pencil aria-hidden />
                        Editar cuenta
                      </Button>
                    </SoloConPermiso>
                    {elegida.activa ? (
                      <SoloConPermiso permiso="finanzas.bancos.crear">
                        <Button
                          variant="outline"
                          onClick={() => setDialogoMovimiento({})}
                        >
                          <ArrowDownUp aria-hidden />
                          Registrar movimiento
                        </Button>
                      </SoloConPermiso>
                    ) : null}
                  </div>
                </div>
                <SectionCard
                  titulo={`Saldo de los últimos ${DIAS_GRAFICA} días`}
                  extra={
                    <span className="text-xs text-texto-secundario">
                      {elegida.moneda}
                    </span>
                  }
                >
                  <GraficaLineas
                    datos={saldos}
                    claveX="etiqueta"
                    series={[{ clave: "saldo", etiqueta: "Saldo", tono: "serie1" }]}
                    formatoValor={formatMonedaCompacta}
                    etiqueta={`Saldo diario de ${nombreDeBanco(elegida)} en los últimos ${DIAS_GRAFICA} días`}
                    alto={220}
                  />
                </SectionCard>
                <MovimientosDeCuenta
                  cuenta={elegida}
                  movimientos={movimientos.datos}
                  pagos={pagos.datos}
                  cuentasPorCobrar={cobrar.datos}
                  cuentasPorPagar={pagar.datos}
                  clientes={clientes.datos}
                  proveedores={proveedores.datos}
                  cargando={cargando}
                  onInverso={registrarInverso}
                />
              </section>
            </>
          )}
        </>
      )}

      <DialogoCuentaBancaria
        abierto={dialogoCuenta !== null}
        onAbiertoChange={(abrir) => !abrir && setDialogoCuenta(null)}
        cuenta={dialogoCuenta?.cuenta}
        conMovimientos={conMovimientos(dialogoCuenta?.cuenta)}
      />
      {elegida ? (
        <DialogoMovimiento
          abierto={dialogoMovimiento !== null}
          onAbiertoChange={(abrir) => !abrir && setDialogoMovimiento(null)}
          cuenta={elegida}
          inicial={dialogoMovimiento?.inicial}
        />
      ) : null}
    </>
  );
}
