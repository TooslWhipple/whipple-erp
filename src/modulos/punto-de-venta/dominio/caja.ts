import {
  diferenciaDeEfectivo,
  type FormaDeCobro,
  type Validacion,
} from "@/modulos/finanzas";
import { aPesos, redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatMoneda } from "@/nucleo/formato";

import type {
  Caja,
  ConteoDeEfectivo,
  CorteFinal,
  MovimientoDeCaja,
  SesionDeCaja,
  TipoDeMovimientoDeCaja,
} from "./tipos";

/*
 * Reglas de la caja (decisión 7 del sub-plan 14; de las reglas de cajas de
 * origen y la captura de apertura, el resto es diseño propio, por validar con
 * Allan): una sesión abierta por caja y por cajero, efectivo disponible,
 * retiros que no lo exceden y corte final por denominación.
 */

export const ETIQUETA_MOVIMIENTO_DE_CAJA: Readonly<
  Record<TipoDeMovimientoDeCaja, string>
> = {
  VENTA: "Venta",
  RETIRO: "Retiro",
  CORTE_PARCIAL: "Corte parcial",
};

/** Límite de efectivo de una caja nueva: arriba de él hace falta un retiro. */
export const LIMITE_DE_EFECTIVO_POR_OMISION = 20_000;

/** Fondo sugerido para una caja que nunca se ha abierto. */
export const FONDO_INICIAL_POR_OMISION = 1_500;

export interface Denominacion {
  /** La llave en `ConteoDeEfectivo.piezas`. */
  clave: string;
  valor: number;
  etiqueta: string;
}

function denominacion(valor: number, etiqueta: string): Denominacion {
  return { clave: String(valor), valor, etiqueta };
}

/**
 * Billetes de 1 000 a 20 y monedas de 20 a 50 centavos. El billete y la
 * moneda de 20 valen lo mismo y se cuentan juntos.
 */
export const DENOMINACIONES_MXN: readonly Denominacion[] = [
  denominacion(1000, "Billete de $1,000"),
  denominacion(500, "Billete de $500"),
  denominacion(200, "Billete de $200"),
  denominacion(100, "Billete de $100"),
  denominacion(50, "Billete de $50"),
  denominacion(20, "Billete o moneda de $20"),
  denominacion(10, "Moneda de $10"),
  denominacion(5, "Moneda de $5"),
  denominacion(2, "Moneda de $2"),
  denominacion(1, "Moneda de $1"),
  denominacion(0.5, "Moneda de 50 centavos"),
];

type MovimientoParaEfectivo = Pick<
  MovimientoDeCaja,
  "sesionId" | "tipo" | "forma" | "monto"
>;

function movimientosDeSesion<T extends Pick<MovimientoDeCaja, "sesionId">>(
  sesion: Pick<SesionDeCaja, "id">,
  movimientos: readonly T[],
): T[] {
  return movimientos.filter((movimiento) => movimiento.sesionId === sesion.id);
}

/** Lo que entra en efectivo suma; los retiros y los cortes parciales restan. */
function efectoEnEfectivo(movimiento: MovimientoParaEfectivo): number {
  switch (movimiento.tipo) {
    case "VENTA":
      return movimiento.forma === "EFECTIVO" ? movimiento.monto : 0;
    case "RETIRO":
    case "CORTE_PARCIAL":
      return -movimiento.monto;
  }
}

/** Fondo más ventas en efectivo menos retiros y cortes parciales de la sesión. */
export function efectivoDisponible(
  sesion: Pick<SesionDeCaja, "id" | "fondoInicial">,
  movimientos: readonly MovimientoParaEfectivo[],
): number {
  return sumar([
    sesion.fondoInicial,
    ...movimientosDeSesion(sesion, movimientos).map(efectoEnEfectivo),
  ]);
}

/** Lo vendido por forma de cobro (los movimientos que recibe, sin filtrar por sesión). */
export function esperadoPorForma(
  movimientos: readonly Pick<MovimientoDeCaja, "tipo" | "forma" | "monto">[],
): Record<FormaDeCobro, number> {
  const esperado: Record<FormaDeCobro, number> = {
    EFECTIVO: 0,
    TRANSFERENCIA: 0,
    TARJETA: 0,
    CHEQUE: 0,
  };
  for (const movimiento of movimientos) {
    if (movimiento.tipo === "VENTA" && movimiento.forma !== undefined) {
      esperado[movimiento.forma] = redondearCentavos(
        esperado[movimiento.forma] + movimiento.monto,
      );
    }
  }
  return esperado;
}

/**
 * ¿Puede `cajeroId` abrir la caja? No si la caja ya tiene una sesión abierta,
 * si está asignada a otra persona o si el cajero tiene otra sesión abierta.
 */
export function puedeAbrirCaja(
  caja: Pick<Caja, "id" | "usuarioId">,
  sesiones: readonly Pick<SesionDeCaja, "cajaId" | "cajeroId" | "estado">[],
  cajeroId: string,
): Validacion {
  const abiertas = sesiones.filter((sesion) => sesion.estado === "ABIERTA");
  if (abiertas.some((sesion) => sesion.cajaId === caja.id)) {
    return { valido: false, motivo: "La caja ya tiene un turno abierto." };
  }
  if (caja.usuarioId !== undefined && caja.usuarioId !== cajeroId) {
    return { valido: false, motivo: "Esta caja está asignada a otra persona." };
  }
  if (turnoAbiertoDe(abiertas, cajeroId)) {
    return { valido: false, motivo: "Ya tienes otra caja abierta: córtala primero." };
  }
  return { valido: true };
}

/**
 * Lo que se sugiere al abrir una caja: el fondo de su último turno y la paridad
 * del turno más reciente de cualquier caja, porque la paridad es de la empresa.
 */
export function sugerenciaDeApertura(
  cajaId: string,
  sesiones: readonly Pick<
    SesionDeCaja,
    "cajaId" | "fondoInicial" | "tipoCambio" | "abiertaEn"
  >[],
  paridadPorOmision: number,
): { fondoInicial: number; tipoCambio: number } {
  const recientes = [...sesiones].sort((a, b) => b.abiertaEn.localeCompare(a.abiertaEn));
  return {
    fondoInicial:
      recientes.find((sesion) => sesion.cajaId === cajaId)?.fondoInicial ??
      FONDO_INICIAL_POR_OMISION,
    tipoCambio: recientes[0]?.tipoCambio ?? paridadPorOmision,
  };
}

/** El turno abierto de un cajero, en la sucursal que sea: solo puede tener uno. */
export function turnoAbiertoDe<T extends Pick<SesionDeCaja, "cajeroId" | "estado">>(
  sesiones: readonly T[],
  cajeroId: string,
): T | undefined {
  return sesiones.find(
    (sesion) => sesion.estado === "ABIERTA" && sesion.cajeroId === cajeroId,
  );
}

/** El turno sirve para vender solo en su sucursal; con otra activa (o «Todas») queda aparte. */
export function repartirTurno<T extends Pick<SesionDeCaja, "sucursalId">>(
  turno: T | undefined,
  sucursalActivaId: string | null,
): { sesion: T | undefined; turnoEnOtraSucursal: T | undefined } {
  return turno?.sucursalId === sucursalActivaId
    ? { sesion: turno, turnoEnOtraSucursal: undefined }
    : { sesion: undefined, turnoEnOtraSucursal: turno };
}

/** Un retiro o un corte parcial: sesión abierta, monto positivo y no mayor al efectivo disponible. */
export function puedeRetirar(
  sesion: Pick<SesionDeCaja, "id" | "fondoInicial" | "estado">,
  movimientos: readonly MovimientoParaEfectivo[],
  monto: number,
): Validacion {
  if (sesion.estado !== "ABIERTA") {
    return { valido: false, motivo: "El turno ya está cerrado: no admite movimientos." };
  }
  const importe = redondearCentavos(monto);
  if (!Number.isFinite(importe) || importe <= 0) {
    return { valido: false, motivo: "El monto debe ser mayor que cero." };
  }
  const disponible = efectivoDisponible(sesion, movimientos);
  if (importe > disponible) {
    return {
      valido: false,
      motivo: `El monto pasa del efectivo disponible (${formatMoneda(disponible)}).`,
    };
  }
  return { valido: true };
}

/** El efectivo contado en pesos: piezas por denominación más los dólares a la paridad. */
export function contarEfectivo(conteo: ConteoDeEfectivo, tipoCambio: number): number {
  return sumar([
    ...DENOMINACIONES_MXN.map(
      (denominacion) => (conteo.piezas[denominacion.clave] ?? 0) * denominacion.valor,
    ),
    aPesos(conteo.dolares, "USD", tipoCambio),
  ]);
}

/** Corte final de la sesión: el efectivo esperado, el contado y su diferencia. */
export function corteFinal(
  sesion: Pick<SesionDeCaja, "id" | "fondoInicial" | "tipoCambio">,
  movimientos: readonly MovimientoParaEfectivo[],
  conteo: ConteoDeEfectivo,
  notas?: string,
): CorteFinal {
  const esperado = efectivoDisponible(sesion, movimientos);
  const contado = contarEfectivo(conteo, sesion.tipoCambio);
  return {
    esperado,
    contado,
    diferencia: diferenciaDeEfectivo({ EFECTIVO: esperado }, contado),
    conteo,
    ...(notas ? { notas } : {}),
  };
}

/** ¿Tiene la caja más efectivo que su límite? Entonces hace falta un retiro. */
export function excedeElLimite(
  caja: Pick<Caja, "limiteDeEfectivo">,
  disponible: number,
): boolean {
  return disponible > caja.limiteDeEfectivo;
}
