import type { TonoChip } from "@/components/shared";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatMoneda, normalizarBusqueda } from "@/nucleo/formato";
import type { EntidadDeSucursal, FechaISO, MomentoISO } from "@/nucleo/tipos";

import { normalizarFolio } from "./cuentas";
import type { CuentaBancaria, CuentaPorCobrar, MetodoPago } from "./tipos";

/*
 * Conciliación bancaria (decisiones 2 a 5 del sub-plan 07). El extracto del
 * banco es la colección de depósitos: cada depósito se empareja con un
 * cliente y se reparte en sus cuentas abiertas, la más antigua primero. Aquí
 * solo viven las reglas puras; los pagos los crea el servicio.
 */

export type EstadoDeposito = "RECIBIDO" | "IDENTIFICADO" | "APLICADO" | "SIN_IDENTIFICAR";

export type MetodoIdentificacion = "LIGA" | "CLABE" | "REFERENCIA" | "MONTO" | "MANUAL";

export type OrigenDeposito = "SPEI_STP" | "TARJETA_LIGA";

/** Lo que el depósito dejó en una cuenta: el pago que lo registra y su monto. */
export interface AplicacionDeDeposito {
  cuentaId: string;
  pagoId: string;
  monto: number;
}

export interface DepositoBancario extends EntidadDeSucursal {
  cuentaBancariaId: string;
  /** CLABE destino; el depósito de tarjeta no la lleva. */
  clabe?: string;
  origen: OrigenDeposito;
  fechaOperacion: FechaISO;
  recibidoEn: MomentoISO;
  monto: number;
  ordenante: string;
  claveRastreo: string;
  referencia?: string;
  ligaId?: string;
  estado: EstadoDeposito;
  metodoIdentificacion?: MetodoIdentificacion;
  clienteId?: string;
  aplicaciones: AplicacionDeDeposito[];
  /** Lo que sobró al aplicar: queda a la vista para revisarlo. */
  excedente: number;
  aplicadoEn?: MomentoISO;
  motivoSinIdentificar?: string;
  /** Quien lo identificó a mano. */
  identificadoPor?: string;
}

/** CLABE virtual de un cliente en una cuenta bancaria de la sucursal. */
export interface ClabeDeCliente extends EntidadDeSucursal {
  clienteId: string;
  cuentaBancariaId: string;
  clabe: string;
}

export const ETIQUETA_ESTADO_DEPOSITO: Record<EstadoDeposito, string> = {
  RECIBIDO: "Recibido",
  IDENTIFICADO: "Identificado",
  APLICADO: "Aplicado",
  SIN_IDENTIFICAR: "Sin identificar",
};

export const TONO_ESTADO_DEPOSITO: Record<EstadoDeposito, TonoChip> = {
  RECIBIDO: "azul",
  IDENTIFICADO: "ambar",
  APLICADO: "verde",
  SIN_IDENTIFICAR: "rojo",
};

export const ETIQUETA_ORIGEN_DEPOSITO: Record<OrigenDeposito, string> = {
  SPEI_STP: "SPEI vía STP",
  TARJETA_LIGA: "Tarjeta por liga de pago",
};

/** Cómo se lee la identificación en la lista de verificación (decisión 8). */
export const ETIQUETA_METODO_IDENTIFICACION: Record<MetodoIdentificacion, string> = {
  LIGA: "por liga de pago",
  CLABE: "por CLABE única",
  REFERENCIA: "por referencia",
  MONTO: "por monto",
  MANUAL: "a mano",
};

/** Los métodos que cuentan como conciliación automática. */
export const METODOS_AUTOMATICOS: readonly MetodoIdentificacion[] = [
  "LIGA",
  "CLABE",
  "REFERENCIA",
  "MONTO",
];

/**
 * Cómo se muestra quien registró un pago cuando fue el usuario `sistema`: la
 * conciliación aplica los depósitos a su nombre (decisión 6b).
 */
export const ETIQUETA_REGISTRO_AUTOMATICO = "Conciliación automática";

/** Método del pago que registra cada aplicación (decisión 5). */
export function metodoDePagoDeDeposito(origen: OrigenDeposito): MetodoPago {
  return origen === "TARJETA_LIGA" ? "TARJETA" : "TRANSFERENCIA";
}

/** «Identificado por CLABE única», «Identificado a mano»… */
export function textoDeIdentificacion(metodo: MetodoIdentificacion): string {
  return `Identificado ${ETIQUETA_METODO_IDENTIFICACION[metodo]}`;
}

/* ------------------------------------------------------------ reparto */

type CuentaParaReparto = Pick<
  CuentaPorCobrar,
  "id" | "saldo" | "fechaEmision" | "fechaVencimiento"
>;

/** Lo que se aplicará a una cuenta, antes de crear su pago. */
export interface Reparto {
  cuentaId: string;
  monto: number;
}

export interface ResultadoReparto {
  repartos: Reparto[];
  excedente: number;
}

/** Más antigua primero: por vencimiento (sin él, por su emisión), luego por emisión. */
function compararAntiguedad(a: CuentaParaReparto, b: CuentaParaReparto): number {
  return (
    (a.fechaVencimiento ?? a.fechaEmision).localeCompare(
      b.fechaVencimiento ?? b.fechaEmision,
    ) ||
    a.fechaEmision.localeCompare(b.fechaEmision) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Reparte `monto` en las cuentas con saldo, la más antigua primero; la cuenta
 * `primeraId` (la del folio o la de la liga) va antes que todas. Lo que no
 * cabe queda como excedente.
 */
export function repartirEnCuentas(
  cuentas: readonly CuentaParaReparto[],
  monto: number,
  primeraId?: string,
): ResultadoReparto {
  const ordenadas = cuentas
    .filter((cuenta) => redondearCentavos(cuenta.saldo) > 0)
    .sort(
      (a, b) =>
        Number(b.id === primeraId) - Number(a.id === primeraId) ||
        compararAntiguedad(a, b),
    );
  let restante = redondearCentavos(monto);
  const repartos: Reparto[] = [];
  for (const cuenta of ordenadas) {
    if (restante <= 0) break;
    const parte = redondearCentavos(Math.min(restante, cuenta.saldo));
    repartos.push({ cuentaId: cuenta.id, monto: parte });
    restante = redondearCentavos(restante - parte);
  }
  return { repartos, excedente: Math.max(0, restante) };
}

/* ------------------------------------------------------------ emparejador */

const SUFIJO_SOCIETARIO = /\s+(?:sa|sapi|sab|sas|sc|ac|s de rl|s en c)(?:\s+de\s+cv)?$/;

/** Nombre para comparar: sin acentos, puntos ni comas, y sin «S.A. de C.V.» y similares. */
export function nombreComparable(nombre: string): string {
  return normalizarBusqueda(nombre)
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(SUFIJO_SOCIETARIO, "")
    .trim();
}

/** Folios que trae una referencia libre, normalizados. */
function foliosEnReferencia(referencia: string): Set<string> {
  return new Set(
    normalizarFolio(referencia)
      .split(/[^A-Z0-9-]+/)
      .filter((token) => token.length > 0),
  );
}

export type DepositoPorEmparejar = Pick<
  DepositoBancario,
  "cuentaBancariaId" | "clabe" | "monto" | "ordenante" | "referencia" | "ligaId"
>;

export interface ContextoEmparejamiento {
  cuentaBancaria: Pick<CuentaBancaria, "id" | "sucursalId" | "moneda">;
  cuentasPorCobrar: readonly Pick<
    CuentaPorCobrar,
    | "id"
    | "folio"
    | "clienteId"
    | "sucursalId"
    | "moneda"
    | "cancelada"
    | "saldo"
    | "fechaEmision"
    | "fechaVencimiento"
  >[];
  clabes: readonly Pick<ClabeDeCliente, "clabe" | "clienteId" | "cuentaBancariaId">[];
  ligas: readonly { id: string; cuentaId: string; clienteId: string }[];
  clientes: readonly { id: string; nombre: string }[];
}

export type ResultadoEmparejamiento =
  | {
      identificado: true;
      metodo: Exclude<MetodoIdentificacion, "MANUAL">;
      clienteId: string;
      repartos: Reparto[];
      excedente: number;
    }
  | { identificado: false; motivo: string };

/** Cuentas en pesos, vigentes y con saldo de la sucursal dada. */
export function cuentasAbiertas<
  T extends Pick<CuentaPorCobrar, "sucursalId" | "moneda" | "cancelada" | "saldo">,
>(cuentas: readonly T[], sucursalId: string): T[] {
  return cuentas.filter(
    (cuenta) =>
      cuenta.sucursalId === sucursalId &&
      cuenta.moneda === "MXN" &&
      !cuenta.cancelada &&
      redondearCentavos(cuenta.saldo) > 0,
  );
}

/**
 * Empareja un depósito con un cliente (decisión 4), en este orden: la liga
 * de pago, la CLABE destino, un folio abierto en la referencia y, por último,
 * un monto igual al saldo de una sola cuenta abierta cuyo cliente se llama
 * como el ordenante. Solo en pesos y solo con cuentas de la sucursal de la
 * cuenta bancaria. Si ninguna regla acierta, devuelve el motivo.
 */
export function emparejarDeposito(
  deposito: DepositoPorEmparejar,
  contexto: ContextoEmparejamiento,
): ResultadoEmparejamiento {
  const { cuentaBancaria } = contexto;
  if (cuentaBancaria.moneda !== "MXN") {
    return {
      identificado: false,
      motivo: "Solo se concilian depósitos en cuentas bancarias en pesos.",
    };
  }
  const abiertas = cuentasAbiertas(contexto.cuentasPorCobrar, cuentaBancaria.sucursalId);
  const delCliente = (clienteId: string) =>
    abiertas.filter((cuenta) => cuenta.clienteId === clienteId);
  const resultado = (
    metodo: Exclude<MetodoIdentificacion, "MANUAL">,
    clienteId: string,
    primeraId?: string,
  ): ResultadoEmparejamiento => ({
    identificado: true,
    metodo,
    clienteId,
    ...repartirEnCuentas(delCliente(clienteId), deposito.monto, primeraId),
  });

  if (deposito.ligaId !== undefined) {
    const liga = contexto.ligas.find((candidata) => candidata.id === deposito.ligaId);
    if (liga) return resultado("LIGA", liga.clienteId, liga.cuentaId);
  }

  if (deposito.clabe !== undefined) {
    const clabe = contexto.clabes.find(
      (candidata) =>
        candidata.clabe === deposito.clabe &&
        candidata.cuentaBancariaId === deposito.cuentaBancariaId,
    );
    if (clabe) return resultado("CLABE", clabe.clienteId);
  }

  if (deposito.referencia) {
    const folios = foliosEnReferencia(deposito.referencia);
    const conFolio = abiertas
      .filter((cuenta) => folios.has(normalizarFolio(cuenta.folio)))
      .sort(compararAntiguedad)[0];
    if (conFolio) return resultado("REFERENCIA", conFolio.clienteId, conFolio.id);
  }

  const ordenante = nombreComparable(deposito.ordenante);
  const nombreDe = new Map(
    contexto.clientes.map((cliente) => [cliente.id, nombreComparable(cliente.nombre)]),
  );
  const porMonto = abiertas.filter(
    (cuenta) =>
      redondearCentavos(cuenta.saldo) === redondearCentavos(deposito.monto) &&
      ordenante !== "" &&
      nombreDe.get(cuenta.clienteId) === ordenante,
  );
  if (porMonto.length === 1) {
    return resultado("MONTO", porMonto[0].clienteId, porMonto[0].id);
  }

  return {
    identificado: false,
    motivo: motivoSinIdentificar(deposito, porMonto.length),
  };
}

function motivoSinIdentificar(deposito: DepositoPorEmparejar, porMonto: number): string {
  const partes = [
    deposito.clabe === undefined
      ? "no trae CLABE"
      : `la CLABE ${deposito.clabe} no está asignada a ningún cliente de esta cuenta`,
    deposito.referencia
      ? "la referencia no trae el folio de una cuenta abierta"
      : "no trae referencia",
    porMonto > 1
      ? `${porMonto} cuentas del ordenante tienen saldo de ${formatMoneda(deposito.monto)}`
      : "ningún saldo del ordenante coincide con el monto",
  ];
  const [primera, ...resto] = partes;
  return `${primera.charAt(0).toUpperCase()}${primera.slice(1)}, ${resto.join(" y ")}.`;
}

/** Estado del depósito tras emparejarlo y repartirlo (decisión 5). */
export function estadoTrasAplicar(
  identificado: boolean,
  aplicado: number,
  excedente: number,
): EstadoDeposito {
  if (!identificado) return "SIN_IDENTIFICAR";
  return redondearCentavos(excedente) > 0 || aplicado <= 0 ? "IDENTIFICADO" : "APLICADO";
}

/** Suma de lo que el depósito ya dejó en cuentas. */
export function montoAplicado(deposito: Pick<DepositoBancario, "aplicaciones">): number {
  return sumar(deposito.aplicaciones.map((aplicacion) => aplicacion.monto));
}
