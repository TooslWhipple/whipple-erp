/*
 * CLABE (Clave Bancaria Estandarizada, 18 dígitos): institución (3), plaza
 * (3), cuenta (11) y dígito verificador. El verificador es el del algoritmo
 * oficial de Banxico: cada uno de los 17 primeros dígitos se multiplica por
 * los pesos 3, 7 y 1 en ciclo, se suma el último dígito de cada producto y el
 * verificador es lo que falta para la siguiente decena.
 *
 * Las CLABE virtuales de la demo son de STP (institución 646, plaza 180), una
 * por cliente y cuenta bancaria (decisión 3 del sub-plan 07).
 */

const PESOS = [3, 7, 1] as const;

export const LONGITUD_CLABE = 18;

/** Institución de STP en el SPEI. */
export const INSTITUCION_STP = "646";

/** Plaza de las CLABE de STP. */
export const PLAZA_STP = "180";

const DIGITOS_CUENTA = 11;

/** Mayor consecutivo que cabe en los once dígitos de la cuenta. */
export const MAXIMO_CONSECUTIVO_CLABE = 10 ** DIGITOS_CUENTA - 1;

/** Dígito verificador de los 17 primeros dígitos de una CLABE. */
export function digitoVerificadorClabe(primeros17: string): number {
  if (!/^\d{17}$/.test(primeros17)) {
    throw new Error("El dígito verificador se calcula sobre 17 dígitos.");
  }
  const suma = [...primeros17].reduce(
    (total, digito, indice) => total + ((Number(digito) * PESOS[indice % 3]) % 10),
    0,
  );
  return (10 - (suma % 10)) % 10;
}

/** 18 dígitos con su dígito verificador correcto. */
export function esClabeValida(clabe: string): boolean {
  if (!/^\d{18}$/.test(clabe)) return false;
  return digitoVerificadorClabe(clabe.slice(0, 17)) === Number(clabe[17]);
}

/** CLABE virtual de STP para el consecutivo dado (de 1 al máximo de once dígitos). */
export function clabeVirtual(consecutivo: number): string {
  if (
    !Number.isInteger(consecutivo) ||
    consecutivo < 1 ||
    consecutivo > MAXIMO_CONSECUTIVO_CLABE
  ) {
    throw new Error("El consecutivo de una CLABE virtual va de 1 a 99,999,999,999.");
  }
  const primeros17 = `${INSTITUCION_STP}${PLAZA_STP}${String(consecutivo).padStart(DIGITOS_CUENTA, "0")}`;
  return `${primeros17}${digitoVerificadorClabe(primeros17)}`;
}

/** Consecutivo de una CLABE virtual de STP; `undefined` si no es una. */
export function consecutivoDeClabe(clabe: string): number | undefined {
  if (!esClabeValida(clabe) || !clabe.startsWith(`${INSTITUCION_STP}${PLAZA_STP}`)) {
    return undefined;
  }
  return Number(clabe.slice(6, 17));
}

/** La CLABE en grupos legibles: «646 180 00000000012 7». */
export function formatoClabe(clabe: string): string {
  return `${clabe.slice(0, 3)} ${clabe.slice(3, 6)} ${clabe.slice(6, 17)} ${clabe.slice(17)}`;
}
