"use client";

import type { ReactNode } from "react";
import { Download, TriangleAlert } from "lucide-react";

import { MoneyAmount, SectionCard } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatFecha } from "@/nucleo/formato";

import type { BalanceGeneral, LadoBalance } from "../dominio/estados";

function Renglon({
  etiqueta,
  valor,
  codigo,
  fuerte,
}: {
  etiqueta: ReactNode;
  valor: number;
  codigo?: string;
  fuerte?: boolean;
}) {
  return (
    <div
      className={
        fuerte
          ? "flex items-baseline justify-between gap-3 py-1.5 font-medium"
          : "flex items-baseline justify-between gap-3 py-1 pl-3 text-texto"
      }
    >
      <span className="min-w-0 truncate">
        {codigo ? (
          <span className="mr-2 font-mono text-xs text-texto-secundario">{codigo}</span>
        ) : null}
        {etiqueta}
      </span>
      <MoneyAmount valor={valor} />
    </div>
  );
}

function Rubros({ lado }: { lado: LadoBalance }) {
  return (
    <>
      {lado.rubros.map((rubro) => (
        <div key={rubro.rubro} className="border-b border-borde py-2 last:border-0">
          <Renglon etiqueta={rubro.etiqueta} valor={rubro.total} fuerte />
          {rubro.cuentas.length === 0 ? (
            <p className="py-1 pl-3 text-sm text-texto-terciario">Sin saldo</p>
          ) : (
            rubro.cuentas.map((renglon) => (
              <Renglon
                key={renglon.cuenta.id}
                codigo={renglon.cuenta.codigo}
                etiqueta={renglon.cuenta.nombre}
                valor={renglon.saldo}
              />
            ))
          )}
        </div>
      ))}
    </>
  );
}

function Total({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-borde-fuerte pt-3 text-base font-semibold">
      <span>{etiqueta}</span>
      <MoneyAmount valor={valor} />
    </div>
  );
}

/**
 * Balance general a fin del mes, en dos columnas: activo; pasivo y capital
 * con los dos renglones de resultado. Avisa si no cuadra.
 */
export function PestanaBalance({
  balance,
  cargando,
  onExportar,
}: {
  balance: BalanceGeneral;
  cargando: boolean;
  onExportar: () => void;
}) {
  if (cargando) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-96 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-texto-secundario">
          Saldos al {formatFecha(balance.fecha)}
        </p>
        <Button variant="outline" onClick={onExportar}>
          <Download aria-hidden />
          Exportar
        </Button>
      </div>
      {!balance.cuadra ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-peligro bg-peligro-sutil px-4 py-3 text-sm text-peligro"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            El balance no cuadra: el activo difiere del pasivo más el capital por{" "}
            <MoneyAmount valor={balance.diferencia} />. Revisa las pólizas aplicadas.
          </span>
        </div>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionCard titulo="Activo">
          <Rubros lado={balance.activo} />
          <Total etiqueta="Total de activo" valor={balance.activo.total} />
        </SectionCard>
        <SectionCard titulo="Pasivo y capital">
          <Rubros lado={balance.pasivo} />
          <Renglon etiqueta="Total de pasivo" valor={balance.pasivo.total} fuerte />
          <div className="mt-2 border-t border-borde pt-2">
            <Rubros lado={balance.capital} />
            <Renglon
              etiqueta="Resultado de ejercicios anteriores"
              valor={balance.resultadoEjerciciosAnteriores}
            />
            <Renglon
              etiqueta="Resultado del ejercicio"
              valor={balance.resultadoDelEjercicio}
            />
            <Renglon etiqueta="Total de capital" valor={balance.capitalContable} fuerte />
          </div>
          <Total etiqueta="Total de pasivo y capital" valor={balance.pasivoMasCapital} />
        </SectionCard>
      </div>
    </div>
  );
}
