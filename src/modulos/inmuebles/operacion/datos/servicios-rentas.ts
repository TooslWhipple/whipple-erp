import { repoClientes } from "@/modulos/catalogos";
import {
  crearCuentaPorCobrar,
  crearLigaDePago,
  estadoDeLiga,
  registrarPago,
  repoCuentasPorCobrar,
  repoLigasDePago,
  type LigaDePago,
  type MetodoPago,
  type Pago,
} from "@/modulos/finanzas";
import { conContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe, mesDe } from "@/nucleo/fechas";
import { formatMesAnio } from "@/nucleo/formato";
import { siguienteFolio } from "@/nucleo/folios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { repoContratos, repoLocales, repoPlazas } from "../../datos/repositorios";
import {
  TIPO_ORIGEN_RENTA,
  cuentasQueSeCobranCon,
  esCuentaDeRenta,
  esRecargo,
  numeroDeRecargo,
  origenIdDeRenta,
  primeraCorrida,
  type ContratoFacturable,
} from "../dominio/rentas";
import { contratosQueEmiten } from "./contratos-que-facturan";

/*
 * Emisión y cobro de rentas (decisiones 1 a 9 del sub-plan 12). Cada renta y
 * cada recargo es una cuenta por cobrar de Finanzas con origen `RENTA`: así la
 * reusan sin código nuevo la cobranza automática, la liga de pago, el estado de
 * cuenta y la póliza sugerida.
 */

export interface ResultadoDeEmision {
  rentas: number;
  recargos: number;
}

const PREFIJO_RENTA = "REN";
const PREFIJO_RECARGO = "REC";

function sucursalActiva(): string {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio("Selecciona una sucursal para emitir rentas.");
  }
  return sucursalActivaId;
}

/** Siguiente folio de la serie dentro de la sucursal, y lo aparta en la lista. */
function apartarFolio(prefijo: string, folios: string[], fecha: FechaISO): string {
  const folio = siguienteFolio(prefijo, folios, anioDe(fecha));
  folios.push(folio);
  return folio;
}

/**
 * Emite las rentas por aniversario de los contratos recibidos de la sucursal
 * activa y carga los recargos que ya cayeron sobre sus rentas con saldo: crea
 * lo que da `primeraCorrida` (la misma regla que mide la cartera sana) y solo
 * le pone folio y descripción. Nunca carga recargos a contratos que no recibió.
 * Antes de escribir comprueba que cada arrendatario exista: si falta uno, no
 * emite nada.
 */
export async function emitirRentasDeContratos(
  contratos: readonly ContratoFacturable[],
  descripcionDe: (contrato: ContratoFacturable, mes: string) => string,
): Promise<ResultadoDeEmision> {
  const sucursalId = sucursalActiva();
  const { hoy } = contextoDatos();
  const deLaSucursal = (await repoCuentasPorCobrar.listarTodas()).filter(
    (cuenta) => cuenta.sucursalId === sucursalId,
  );
  const rentasExistentes = deLaSucursal.filter(esCuentaDeRenta);
  // `primeraCorrida` contrato por contrato, para saber de cuál es cada cuenta;
  // las rentas van antes que los recargos y cada grupo por fecha de emisión.
  const porCrear = contratos
    .filter((contrato) => contrato.sucursalId === sucursalId)
    .flatMap((contrato) =>
      primeraCorrida([contrato], rentasExistentes, hoy).map((cuenta) => ({
        contrato,
        cuenta,
      })),
    )
    .sort(
      (a, b) =>
        Number(esRecargo(a.cuenta)) - Number(esRecargo(b.cuenta)) ||
        a.cuenta.fechaEmision.localeCompare(b.cuenta.fechaEmision) ||
        a.cuenta.id.localeCompare(b.cuenta.id),
    );

  const clientes = new Set(
    (await repoClientes.listarTodas()).map((cliente) => cliente.id),
  );
  const sinCliente = porCrear.find(({ cuenta }) => !clientes.has(cuenta.clienteId));
  if (sinCliente) {
    throw new ErrorDeNegocio(
      `No se encontró el arrendatario del contrato ${sinCliente.contrato.id}: no se emitió ninguna renta.`,
    );
  }

  const folioDeRenta = new Map(
    rentasExistentes.map((cuenta) => [cuenta.origenId, cuenta.folio]),
  );
  const folios = deLaSucursal.map((cuenta) => cuenta.folio);
  const resultado: ResultadoDeEmision = { rentas: 0, recargos: 0 };
  for (const { contrato, cuenta } of porCrear) {
    // El id provisional de `primeraCorrida` es la llave (`origenId`) de la cuenta.
    const llave = cuenta.id;
    const recargo = esRecargo(cuenta);
    const creada = await crearCuentaPorCobrar({
      clienteId: cuenta.clienteId,
      folio: apartarFolio(
        recargo ? PREFIJO_RECARGO : PREFIJO_RENTA,
        folios,
        cuenta.fechaEmision,
      ),
      descripcion: recargo
        ? `Recargo ${numeroDeRecargo(llave)} por atraso · ${folioDeRenta.get(origenIdDeRenta(llave))}`
        : descripcionDe(contrato, mesDe(cuenta.fechaEmision)),
      fechaEmision: cuenta.fechaEmision,
      fechaVencimiento: cuenta.fechaVencimiento,
      subtotal: cuenta.subtotal,
      iva: cuenta.iva,
      origen: TIPO_ORIGEN_RENTA,
      origenId: llave,
    });
    if (recargo) {
      resultado.recargos++;
    } else {
      folioDeRenta.set(llave, creada.folio);
      resultado.rentas++;
    }
  }
  return resultado;
}

/**
 * Emite las rentas de los contratos que facturan en la sucursal activa
 * (`contratosQueEmiten`, decisión 5), con la descripción
 * «Renta <mes> · <plaza> · Local <código>».
 */
export async function emitirRentas(): Promise<ResultadoDeEmision> {
  const contratos = contratosQueEmiten(await repoContratos.listar(), contextoDatos().hoy);
  const plazas = new Map(
    (await repoPlazas.listar()).map((plaza) => [plaza.id, plaza.nombre]),
  );
  const ubicacionDeLocal = new Map(
    (await repoLocales.listar()).map((local) => [
      local.id,
      `${plazas.get(local.plazaId)} · Local ${local.codigo}`,
    ]),
  );
  const ubicacion = new Map(
    contratos.map((contrato) => [contrato.id, ubicacionDeLocal.get(contrato.localId)]),
  );
  return emitirRentasDeContratos(
    contratos,
    (contrato, mes) => `Renta ${formatMesAnio(mes)} · ${ubicacion.get(contrato.id)}`,
  );
}

/**
 * Cobra una renta y, con el mismo método, fecha y referencia, cada recargo
 * suyo con saldo (decisión 9). Sobre un recargo, cobra solo ese recargo. La
 * cuenta debe ser de la sucursal activa, como el resto de Finanzas.
 */
export async function cobrarRenta(
  cuentaId: string,
  datos: { fecha: FechaISO; metodo: MetodoPago; referencia?: string },
): Promise<Pago[]> {
  const todas = await repoCuentasPorCobrar.listarTodas();
  const cuenta = todas.find((c) => c.id === cuentaId);
  if (!cuenta || !esCuentaDeRenta(cuenta)) {
    throw new ErrorDeNegocio("La cuenta no es una renta de local.");
  }
  if (cuenta.cancelada || cuenta.saldo <= 0) {
    throw new ErrorDeNegocio(`La renta ${cuenta.folio} ya no tiene saldo por cobrar.`);
  }
  if (cuenta.sucursalId !== contextoDatos().sucursalActivaId) {
    throw new ErrorDeNegocio(
      `La renta ${cuenta.folio} es de otra sucursal: cámbiate a ella para cobrarla.`,
    );
  }
  const pagos: Pago[] = [];
  for (const porCobrar of cuentasQueSeCobranCon(cuenta, todas)) {
    pagos.push(
      await registrarPago({
        tipo: "COBRO",
        cuentaId: porCobrar.id,
        monto: porCobrar.saldo,
        fecha: datos.fecha,
        metodo: datos.metodo,
        referencia: datos.referencia,
      }),
    );
  }
  return pagos;
}

/**
 * La liga de pago de una renta o recargo: la activa si ya hay una o, si no,
 * una nueva en la sucursal de la cuenta. Es la única copia de esta regla: la
 * usan la pantalla de cobranza de rentas y el portal del cliente (12b), así que
 * pedirla dos veces no da error.
 */
export async function ligaDeCobro(cuentaId: string): Promise<LigaDePago> {
  const cuenta = (await repoCuentasPorCobrar.listarTodas()).find(
    (c) => c.id === cuentaId,
  );
  if (!cuenta || !esCuentaDeRenta(cuenta)) {
    throw new ErrorDeNegocio("La cuenta no es una renta de local.");
  }
  const { hoy } = contextoDatos();
  const activa = (await repoLigasDePago.listarTodas()).find(
    (liga) =>
      liga.cuentaId === cuenta.id && estadoDeLiga(liga, hoy, cuenta.saldo) === "ACTIVA",
  );
  return (
    activa ??
    conContextoDatos({ sucursalActivaId: cuenta.sucursalId }, () =>
      crearLigaDePago(cuenta.id),
    )
  );
}
