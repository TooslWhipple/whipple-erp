import { formatMoneda } from "@/nucleo/formato";
import type { Moneda } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";

/** Importe con cifras tabulares; con `conSigno`, positivo en verde con "+" y negativo en rojo. */
export function MoneyAmount({
  valor,
  moneda = "MXN",
  conSigno,
  className,
}: {
  valor: number;
  moneda?: Moneda;
  conSigno?: boolean;
  className?: string;
}) {
  const signo = conSigno
    ? valor > 0
      ? "+"
      : valor < 0
        ? "−"
        : ""
    : valor < 0
      ? "−"
      : "";
  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        conSigno && valor > 0 && "text-exito",
        conSigno && valor < 0 && "text-peligro",
        className,
      )}
    >
      {signo}
      {formatMoneda(Math.abs(valor), moneda)}
    </span>
  );
}
