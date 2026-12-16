import { esRfcValido } from "@/nucleo/rfc";

import type { Cliente } from "../../dominio/tipos";
import { rfcIdentificador } from "./coincidencia";

const PREFIJO_UNI = "UNI-";
const DIGITOS_UNI = 6;

/** El siguiente consecutivo propio: `UNI-` y seis dígitos, uno más que el mayor existente. */
export function siguienteUni(existentes: readonly string[]): string {
  const mayor = existentes.reduce((max, uni) => {
    const numero = uni.startsWith(PREFIJO_UNI)
      ? Number(uni.slice(PREFIJO_UNI.length))
      : NaN;
    return Number.isInteger(numero) && numero > max ? numero : max;
  }, 0);
  return `${PREFIJO_UNI}${String(mayor + 1).padStart(DIGITOS_UNI, "0")}`;
}

/** Identidad verificada: RFC válido y no genérico, y ningún cruce por revisar. */
export function identidadVerificada(
  cliente: Pick<Cliente, "rfc">,
  tieneCrucesPorRevisar: boolean,
): boolean {
  return (
    esRfcValido(cliente.rfc) &&
    rfcIdentificador(cliente.rfc) !== undefined &&
    !tieneCrucesPorRevisar
  );
}
