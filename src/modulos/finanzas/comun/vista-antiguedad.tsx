"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CircleCheck } from "lucide-react";

import {
  DataTable,
  EmptyState,
  GraficaBarras,
  MoneyAmount,
  SectionCard,
} from "@/components/shared";
import { formatMoneda, formatMonedaCompacta, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  ETIQUETA_RANGO_ANTIGUEDAD,
  antiguedadSaldos,
  deudores,
} from "../dominio/cartera";
import type { CuentaPorCobrar, CuentaPorPagar } from "../dominio/tipos";

interface FilaDeudor {
  terceroId: string;
  nombre: string;
  saldoVencido: number;
  diasDeAtraso: number;
}

/**
 * Antigüedad de saldos: la gráfica por rango (corriente a más de 90 días) y la
 * tabla de terceros con saldo vencido. Solo cuentas vigentes en MXN.
 */
export function VistaAntiguedad({
  cuentas,
  hoy,
  nombreDe,
  etiquetaTercero,
  cargando,
}: {
  cuentas: readonly (CuentaPorCobrar | CuentaPorPagar)[];
  hoy: FechaISO;
  nombreDe: (terceroId: string) => string;
  /** "Cliente" o "Proveedor". */
  etiquetaTercero: string;
  cargando: boolean;
}) {
  const rangos = useMemo(() => antiguedadSaldos(cuentas, hoy), [cuentas, hoy]);
  const filas = useMemo(
    (): FilaDeudor[] =>
      deudores(cuentas, hoy).map((deudor) => ({
        ...deudor,
        nombre: nombreDe(deudor.terceroId),
      })),
    [cuentas, hoy, nombreDe],
  );
  const datosGrafica = rangos.map((rango) => ({
    rango: ETIQUETA_RANGO_ANTIGUEDAD[rango.rango],
    monto: rango.monto,
  }));

  const columnas: ColumnDef<FilaDeudor>[] = [
    {
      id: "tercero",
      header: etiquetaTercero,
      accessorFn: (fila) => fila.nombre,
      cell: ({ row }) => (
        <span className="truncate font-medium">{row.original.nombre}</span>
      ),
    },
    {
      id: "saldoVencido",
      header: "Saldo vencido",
      accessorFn: (fila) => fila.saldoVencido,
      cell: ({ row }) => <MoneyAmount valor={row.original.saldoVencido} />,
      meta: { alinear: "derecha", etiquetaCsv: "Saldo vencido" },
    },
    {
      id: "diasDeAtraso",
      header: "Atraso máximo",
      accessorFn: (fila) => fila.diasDeAtraso,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatNumero(row.original.diasDeAtraso)} días
        </span>
      ),
      meta: { alinear: "derecha", etiquetaCsv: "Días de atraso" },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <SectionCard
        titulo="Saldo por antigüedad"
        extra={<span className="text-xs text-texto-secundario">Solo cuentas en MXN</span>}
      >
        <GraficaBarras
          datos={datosGrafica}
          claveX="rango"
          series={[{ clave: "monto", etiqueta: "Saldo", tono: "serie1" }]}
          formatoValor={formatMonedaCompacta}
          etiqueta="Saldo pendiente por rango de antigüedad"
          alto={240}
        />
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
          {rangos.map((rango) => (
            <div key={rango.rango} className="flex flex-col gap-0.5">
              <dt className="text-xs text-texto-secundario">
                {ETIQUETA_RANGO_ANTIGUEDAD[rango.rango]}
              </dt>
              <dd className="font-medium tabular-nums">
                {formatMoneda(rango.monto)}
                <span className="ml-1 text-xs font-normal text-texto-secundario">
                  · {formatNumero(rango.cuentas)}{" "}
                  {rango.cuentas === 1 ? "cuenta" : "cuentas"}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight">Con saldo vencido</h2>
        <DataTable
          columnas={columnas}
          datos={filas}
          cargando={cargando}
          idDeFila={(fila) => fila.terceroId}
          busqueda={{ marcador: `Buscar ${etiquetaTercero.toLowerCase()}` }}
          exportar={{ nombreArchivo: "saldos-vencidos" }}
          vacio={
            <EmptyState
              icono={CircleCheck}
              titulo="Nadie tiene saldo vencido"
              descripcion="Todas las cuentas en MXN están al corriente."
            />
          }
        />
      </section>
    </div>
  );
}
