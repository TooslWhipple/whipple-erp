import { repoClientes } from "@/modulos/catalogos";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import {
  conContextoDatos,
  contextoDatos,
  USUARIO_SISTEMA,
} from "@/nucleo/datos/contexto";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { enviarMensaje, renderPlantilla, type MensajeEnviado } from "@/nucleo/mensajeria";
import { semillaDeTexto } from "@/nucleo/prng";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { clabeVirtual, consecutivoDeClabe } from "../dominio/clabe";
import {
  ETIQUETA_METODO_IDENTIFICACION,
  cuentasAbiertas,
  emparejarDeposito,
  estadoTrasAplicar,
  metodoDePagoDeDeposito,
  montoAplicado,
  repartirEnCuentas,
  type AplicacionDeDeposito,
  type ClabeDeCliente,
  type DepositoBancario,
  type MetodoIdentificacion,
  type OrigenDeposito,
} from "../dominio/conciliacion";
import {
  estadoDeLiga,
  esLigaPagable,
  montoAPagarDeLiga,
  tokenDeLiga,
  urlDeLiga,
  vencimientoDeLiga,
  type LigaDePago,
} from "../dominio/liga";
import type { CuentaBancaria, CuentaPorCobrar } from "../dominio/tipos";
import {
  repoCuentasBancarias,
  repoCuentasPorCobrar,
  repoMovimientosBancarios,
} from "./repositorios";
import { repoClabes, repoDepositos, repoLigasDePago } from "./repositorios-pagos";
import { cambiarConciliacion, registrarPago } from "./servicios";

/*
 * Pagos STP, liga de pago y conciliación (sub-plan 07, decisiones 2 a 10).
 * Todo es simulado: no hay STP, banco ni pasarela de verdad. Aplicar un
 * depósito crea un pago por cuenta con `registrarPago`, como el usuario
 * `sistema` (decisión 6b), y deja su movimiento conciliado.
 */

const MENSAJE_SIN_SUCURSAL = "Selecciona una sucursal para operar.";

const PLANTILLA_LIGA =
  "Hola {{nombre}}, te compartimos la liga para pagar {{monto}} de la factura {{folio}}: {{liga}}. Vence el {{vence}}.";
const ASUNTO_LIGA = "Liga de pago de la factura {{folio}}";

/* ------------------------------------------------------------ utilidades */

async function obtenerDeposito(id: string): Promise<DepositoBancario> {
  const deposito = await repoDepositos.obtener(id);
  if (!deposito) {
    throw new ErrorDeNegocio(
      "No se encontró el depósito. Puede que sea de otra sucursal.",
    );
  }
  return deposito;
}

async function obtenerLiga(id: string): Promise<LigaDePago> {
  const liga = await repoLigasDePago.obtener(id);
  if (!liga) {
    throw new ErrorDeNegocio("No se encontró la liga de pago.");
  }
  return liga;
}

async function obtenerCuentaPorCobrar(id: string): Promise<CuentaPorCobrar> {
  const cuenta = (await repoCuentasPorCobrar.listarTodas()).find(
    (candidata) => candidata.id === id,
  );
  if (!cuenta) {
    throw new ErrorDeNegocio("No se encontró la cuenta por cobrar.");
  }
  return cuenta;
}

async function obtenerBanco(id: string): Promise<CuentaBancaria> {
  const banco = (await repoCuentasBancarias.listarTodas()).find(
    (candidato) => candidato.id === id,
  );
  if (!banco) {
    throw new ErrorDeNegocio("No se encontró la cuenta bancaria.");
  }
  return banco;
}

/** El primer banco en pesos y activo de la sucursal: el de la CLABE de la liga (decisión 7). */
async function bancoParaLiga(sucursalId: string): Promise<CuentaBancaria> {
  const banco = (await repoCuentasBancarias.listarTodas()).find(
    (candidato) =>
      candidato.sucursalId === sucursalId &&
      candidato.activa &&
      candidato.moneda === "MXN",
  );
  if (!banco) {
    throw new ErrorDeNegocio("La sucursal no tiene una cuenta bancaria activa en pesos.");
  }
  return banco;
}

/**
 * Todo lo que `registrarPago` revisaría del banco y la fecha, antes de crear
 * el primer pago: así un depósito no queda aplicado a medias por un error
 * que se podía ver antes.
 */
function validarParaAplicar(deposito: DepositoBancario, banco: CuentaBancaria): void {
  if (!banco.activa) {
    throw new ErrorDeNegocio("La cuenta bancaria del depósito está inactiva.");
  }
  if (banco.sucursalId !== deposito.sucursalId) {
    throw new ErrorDeNegocio("La cuenta bancaria del depósito es de otra sucursal.");
  }
  if (banco.moneda !== "MXN") {
    throw new ErrorDeNegocio(
      "Solo se concilian depósitos en cuentas bancarias en pesos.",
    );
  }
  if (deposito.fechaOperacion > contextoDatos().hoy) {
    throw new ErrorDeNegocio("La fecha del depósito no puede ser futura.");
  }
  if (deposito.fechaOperacion <= banco.fechaSaldoInicial) {
    throw new ErrorDeNegocio(
      `La fecha del depósito debe ser posterior al saldo inicial de la cuenta bancaria (${formatFecha(banco.fechaSaldoInicial)}).`,
    );
  }
}

/* ------------------------------------------------------------ CLABE */

/** La CLABE del cliente en la cuenta bancaria; se crea al primer uso (decisión 3). */
export async function clabeDeCliente(
  clienteId: string,
  cuentaBancariaId: string,
): Promise<ClabeDeCliente> {
  const todas = await repoClabes.listarTodas();
  const existente = todas.find(
    (clabe) =>
      clabe.clienteId === clienteId && clabe.cuentaBancariaId === cuentaBancariaId,
  );
  if (existente) return existente;
  const banco = await obtenerBanco(cuentaBancariaId);
  if (banco.moneda !== "MXN") {
    throw new ErrorDeNegocio("Las CLABE de STP son solo para cuentas en pesos.");
  }
  if (!(await repoClientes.obtener(clienteId))) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  const consecutivo =
    Math.max(0, ...todas.map((clabe) => consecutivoDeClabe(clabe.clabe) ?? 0)) + 1;
  return repoClabes.crear({
    clienteId,
    cuentaBancariaId,
    clabe: clabeVirtual(consecutivo),
    sucursalId: banco.sucursalId,
  });
}

/* ------------------------------------------------------------ ligas de pago */

/** Liga por el saldo de la cuenta; falla si no es en pesos, no tiene saldo o ya hay una activa. */
export async function crearLigaDePago(cuentaId: string): Promise<LigaDePago> {
  const cuenta = await repoCuentasPorCobrar.obtener(cuentaId);
  if (!cuenta || cuenta.cancelada) {
    throw new ErrorDeNegocio("No se encontró la cuenta por cobrar o está cancelada.");
  }
  if (cuenta.moneda !== "MXN") {
    throw new ErrorDeNegocio("Las ligas de pago son solo para cuentas en pesos.");
  }
  if (redondearCentavos(cuenta.saldo) <= 0) {
    throw new ErrorDeNegocio("La cuenta ya no tiene saldo por cobrar.");
  }
  const { hoy, ahora } = contextoDatos();
  const activa = (await repoLigasDePago.listarTodas()).find(
    (liga) =>
      liga.cuentaId === cuenta.id && estadoDeLiga(liga, hoy, cuenta.saldo) === "ACTIVA",
  );
  if (activa) {
    throw new ErrorDeNegocio(
      `La cuenta ${cuenta.folio} ya tiene una liga de pago activa.`,
    );
  }
  return repoLigasDePago.crear({
    sucursalId: cuenta.sucursalId,
    cuentaId: cuenta.id,
    clienteId: cuenta.clienteId,
    monto: cuenta.saldo,
    token: tokenDeLiga(cuenta.id, ahora),
    vence: vencimientoDeLiga(hoy),
    cancelada: false,
  });
}

/** Solo una liga activa se cancela; queda en la bitácora. */
export async function cancelarLigaDePago(ligaId: string): Promise<LigaDePago> {
  const liga = await obtenerLiga(ligaId);
  const cuenta = await obtenerCuentaPorCobrar(liga.cuentaId);
  if (estadoDeLiga(liga, contextoDatos().hoy, cuenta.saldo) !== "ACTIVA") {
    throw new ErrorDeNegocio("Solo se cancela una liga de pago activa.");
  }
  const cancelada = await repoLigasDePago.actualizar(liga.id, { cancelada: true });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoLigasDePago.coleccion,
    etiqueta: "Ligas de pago",
    entidadId: liga.id,
    descripcion: `Liga de pago de ${cuenta.folio} cancelada`,
  });
  return cancelada;
}

/** Envía la liga por WhatsApp, o por correo si el cliente no tiene teléfono (decisión 7). */
export async function enviarLigaDePago(ligaId: string): Promise<MensajeEnviado> {
  const liga = await obtenerLiga(ligaId);
  const cuenta = await obtenerCuentaPorCobrar(liga.cuentaId);
  if (estadoDeLiga(liga, contextoDatos().hoy, cuenta.saldo) !== "ACTIVA") {
    throw new ErrorDeNegocio("Solo se envía una liga de pago activa.");
  }
  const cliente = await repoClientes.obtener(liga.clienteId);
  const telefono = cliente?.telefono?.trim();
  const correo = cliente?.correo?.trim();
  const canal = telefono || !correo ? "WHATSAPP" : "CORREO";
  const valores = {
    nombre: cliente?.contacto ?? cliente?.nombre ?? "cliente",
    monto: formatMoneda(liga.monto),
    folio: cuenta.folio,
    liga: urlDeLiga(liga),
    vence: formatFecha(liga.vence),
  };
  const mensaje = await enviarMensaje({
    canal,
    destinatario: {
      nombre: cliente?.nombre ?? "Cliente",
      ...((canal === "WHATSAPP" ? telefono : correo)
        ? { contacto: canal === "WHATSAPP" ? telefono : correo }
        : {}),
    },
    ...(canal === "CORREO"
      ? { asunto: renderPlantilla(ASUNTO_LIGA, valores).texto }
      : {}),
    cuerpo: renderPlantilla(PLANTILLA_LIGA, valores).texto,
    origen: { modulo: "finanzas", id: liga.id, etiqueta: `Liga de pago ${cuenta.folio}` },
    automatico: false,
    sucursalId: liga.sucursalId,
  });
  if (mensaje.estado === "ENVIADO") {
    await repoLigasDePago.actualizar(liga.id, { enviadaEn: mensaje.enviadoEn });
  }
  return mensaje;
}

/* ------------------------------------------------------------ depósitos */

export interface EntradaDeposito {
  cuentaBancariaId: string;
  monto: number;
  ordenante: string;
  origen: OrigenDeposito;
  clabe?: string;
  ligaId?: string;
  referencia?: string;
  /** Sin ella, hoy. */
  fechaOperacion?: FechaISO;
}

function claveDeRastreo(fecha: FechaISO, semilla: string): string {
  const numero = semillaDeTexto(semilla) % 100_000_000;
  return `STP${fecha.replace(/-/g, "")}${String(numero).padStart(8, "0")}`;
}

/**
 * Registra un depósito `RECIBIDO` (lo que el banco avisaría). El de una liga
 * lleva `ligaId`; el de tarjeta no lleva CLABE y siempre viene de una liga.
 */
export async function registrarDeposito(
  entrada: EntradaDeposito,
): Promise<DepositoBancario> {
  const banco = await obtenerBanco(entrada.cuentaBancariaId);
  if (!banco.activa || banco.moneda !== "MXN") {
    throw new ErrorDeNegocio(
      "Los depósitos llegan a una cuenta bancaria activa en pesos.",
    );
  }
  const monto = redondearCentavos(entrada.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new ErrorDeNegocio("El monto del depósito debe ser mayor que cero.");
  }
  if (
    entrada.origen === "TARJETA_LIGA" &&
    (entrada.ligaId === undefined || entrada.clabe)
  ) {
    throw new ErrorDeNegocio(
      "Un pago con tarjeta llega por una liga de pago y sin CLABE.",
    );
  }
  const { hoy, ahora } = contextoDatos();
  const fechaOperacion = entrada.fechaOperacion ?? hoy;
  const totales = (await repoDepositos.listarTodas()).length;
  const ordenante = entrada.ordenante.trim();
  return repoDepositos.crear({
    sucursalId: banco.sucursalId,
    cuentaBancariaId: banco.id,
    ...(entrada.clabe ? { clabe: entrada.clabe } : {}),
    origen: entrada.origen,
    fechaOperacion,
    recibidoEn: ahora,
    monto,
    ordenante,
    claveRastreo: claveDeRastreo(
      fechaOperacion,
      `${ahora}|${banco.id}|${monto}|${totales}`,
    ),
    ...(entrada.referencia?.trim() ? { referencia: entrada.referencia.trim() } : {}),
    ...(entrada.ligaId ? { ligaId: entrada.ligaId } : {}),
    estado: "RECIBIDO",
    aplicaciones: [],
    excedente: 0,
  });
}

/**
 * Crea un pago por cada parte con `registrarPago` como el usuario `sistema`,
 * deja su movimiento conciliado y guarda la aplicación en el depósito al
 * crearla, para que un reintento la salte.
 */
async function aplicarRepartos(
  deposito: DepositoBancario,
  repartos: readonly { cuentaId: string; monto: number }[],
): Promise<AplicacionDeDeposito[]> {
  const aplicaciones = [...deposito.aplicaciones];
  for (const reparto of repartos) {
    const pago = await conContextoDatos({ usuarioId: USUARIO_SISTEMA }, () =>
      registrarPago({
        tipo: "COBRO",
        cuentaId: reparto.cuentaId,
        monto: reparto.monto,
        fecha: deposito.fechaOperacion,
        metodo: metodoDePagoDeDeposito(deposito.origen),
        referencia: `${deposito.origen === "TARJETA_LIGA" ? "Liga" : "SPEI"} ${deposito.claveRastreo}`,
        cuentaBancariaId: deposito.cuentaBancariaId,
        notas: `Depósito ${deposito.id}`,
      }),
    );
    const movimiento = (await repoMovimientosBancarios.listarTodas()).find(
      (candidato) => candidato.pagoId === pago.id,
    );
    if (movimiento) {
      await cambiarConciliacion(movimiento.id, true);
    }
    aplicaciones.push({ cuentaId: reparto.cuentaId, pagoId: pago.id, monto: pago.monto });
    await repoDepositos.actualizar(deposito.id, { aplicaciones: [...aplicaciones] });
  }
  return aplicaciones;
}

/** Aplica al cliente ya identificado lo que falta del depósito y cierra su estado. */
async function aplicarAlCliente(
  deposito: DepositoBancario,
  clienteId: string,
  metodo: MetodoIdentificacion,
  primeraId?: string,
): Promise<DepositoBancario> {
  const yaAplicadas = new Set(
    deposito.aplicaciones.map((aplicacion) => aplicacion.cuentaId),
  );
  const pendiente = redondearCentavos(deposito.monto - montoAplicado(deposito));
  const cuentas = cuentasAbiertas(
    await repoCuentasPorCobrar.listarTodas(),
    deposito.sucursalId,
  ).filter((cuenta) => cuenta.clienteId === clienteId && !yaAplicadas.has(cuenta.id));
  const { repartos, excedente } = repartirEnCuentas(cuentas, pendiente, primeraId);
  const aplicaciones = await aplicarRepartos(deposito, repartos);
  const aplicado = sumar(aplicaciones.map((aplicacion) => aplicacion.monto));
  const estado = estadoTrasAplicar(true, aplicado, excedente);
  const final = await repoDepositos.actualizar(deposito.id, {
    estado,
    clienteId,
    metodoIdentificacion: metodo,
    aplicaciones,
    excedente,
    motivoSinIdentificar: undefined,
    ...(aplicaciones.length > 0 ? { aplicadoEn: contextoDatos().ahora } : {}),
  });
  if (deposito.ligaId !== undefined && aplicaciones.length > 0) {
    await repoLigasDePago.actualizar(deposito.ligaId, { depositoId: deposito.id });
  }
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoDepositos.coleccion,
    etiqueta: "Depósitos bancarios",
    entidadId: deposito.id,
    descripcion: `Depósito ${deposito.claveRastreo} identificado ${ETIQUETA_METODO_IDENTIFICACION[metodo]}: ${formatMoneda(aplicado)} aplicado${excedente > 0 ? `, ${formatMoneda(excedente)} de excedente` : ""}`,
  });
  return final;
}

/**
 * Empareja y aplica un depósito recibido (decisiones 4 y 5). Uno ya
 * aplicado, identificado o sin identificar se devuelve tal cual: no se
 * aplica dos veces. Un reintento tras un fallo a medias sigue con el mismo
 * cliente y salta las cuentas ya aplicadas.
 */
export async function aplicarDeposito(depositoId: string): Promise<DepositoBancario> {
  const deposito = await obtenerDeposito(depositoId);
  if (deposito.estado !== "RECIBIDO") return deposito;
  const banco = await obtenerBanco(deposito.cuentaBancariaId);
  validarParaAplicar(deposito, banco);

  if (deposito.clienteId !== undefined && deposito.metodoIdentificacion !== undefined) {
    return aplicarAlCliente(deposito, deposito.clienteId, deposito.metodoIdentificacion);
  }

  const yaAplicadas = new Set(
    deposito.aplicaciones.map((aplicacion) => aplicacion.cuentaId),
  );
  const [cuentas, clabes, ligas, clientes] = await Promise.all([
    repoCuentasPorCobrar.listarTodas(),
    repoClabes.listarTodas(),
    repoLigasDePago.listarTodas(),
    repoClientes.listarTodas(),
  ]);
  const resultado = emparejarDeposito(
    { ...deposito, monto: redondearCentavos(deposito.monto - montoAplicado(deposito)) },
    {
      cuentaBancaria: banco,
      cuentasPorCobrar: cuentas.filter((cuenta) => !yaAplicadas.has(cuenta.id)),
      clabes,
      ligas,
      clientes,
    },
  );
  if (!resultado.identificado) {
    const final = await repoDepositos.actualizar(deposito.id, {
      estado: "SIN_IDENTIFICAR",
      motivoSinIdentificar: resultado.motivo,
    });
    await registrarEvento({
      accion: "ESTADO",
      coleccion: repoDepositos.coleccion,
      etiqueta: "Depósitos bancarios",
      entidadId: deposito.id,
      descripcion: `Depósito ${deposito.claveRastreo} sin identificar: ${resultado.motivo}`,
    });
    return final;
  }
  // Primero se fija el cliente: si algo falla a medias, el reintento sigue con él.
  const identificado = await repoDepositos.actualizar(deposito.id, {
    clienteId: resultado.clienteId,
    metodoIdentificacion: resultado.metodo,
  });
  const primeraId = resultado.repartos[0]?.cuentaId;
  return aplicarAlCliente(identificado, resultado.clienteId, resultado.metodo, primeraId);
}

/**
 * Identificación a mano desde la cola de sin identificar (decisión 6): el
 * depósito se aplica al cliente elegido; sus pagos conservan el método de su
 * origen y quien lo identificó queda en `identificadoPor` y en la bitácora.
 */
export async function identificarDeposito(
  depositoId: string,
  clienteId: string,
): Promise<DepositoBancario> {
  const deposito = await obtenerDeposito(depositoId);
  if (deposito.estado !== "SIN_IDENTIFICAR") {
    throw new ErrorDeNegocio("Solo se identifica a mano un depósito sin identificar.");
  }
  const cliente = await repoClientes.obtener(clienteId);
  if (!cliente) {
    throw new ErrorDeNegocio("No se encontró el cliente.");
  }
  validarParaAplicar(deposito, await obtenerBanco(deposito.cuentaBancariaId));
  const { usuarioId } = contextoDatos();
  // Vuelve a recibido con el cliente fijo: un reintento de `aplicarDeposito` sigue con él.
  const enCurso = await repoDepositos.actualizar(deposito.id, {
    estado: "RECIBIDO",
    clienteId,
    metodoIdentificacion: "MANUAL",
    identificadoPor: usuarioId,
  });
  await registrarEvento({
    accion: "ESTADO",
    coleccion: repoDepositos.coleccion,
    etiqueta: "Depósitos bancarios",
    entidadId: deposito.id,
    descripcion: `Depósito ${deposito.claveRastreo} identificado a mano como de ${cliente.nombre}`,
  });
  return aplicarAlCliente(enCurso, clienteId, "MANUAL");
}

export interface ResumenConciliacion {
  revisados: number;
  aplicados: number;
  identificados: number;
  sinIdentificar: number;
  montoAplicado: number;
}

/** Concilia los depósitos recibidos de la sucursal activa. */
export async function conciliarDepositos(): Promise<ResumenConciliacion> {
  if (contextoDatos().sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  const recibidos = (await repoDepositos.listar()).filter(
    (deposito) => deposito.estado === "RECIBIDO",
  );
  const resumen: ResumenConciliacion = {
    revisados: 0,
    aplicados: 0,
    identificados: 0,
    sinIdentificar: 0,
    montoAplicado: 0,
  };
  for (const recibido of recibidos) {
    const antes = montoAplicado(recibido);
    const deposito = await aplicarDeposito(recibido.id);
    resumen.revisados += 1;
    if (deposito.estado === "APLICADO") resumen.aplicados += 1;
    if (deposito.estado === "IDENTIFICADO") resumen.identificados += 1;
    if (deposito.estado === "SIN_IDENTIFICAR") resumen.sinIdentificar += 1;
    resumen.montoAplicado = redondearCentavos(
      resumen.montoAplicado + montoAplicado(deposito) - antes,
    );
  }
  return resumen;
}

/** «3 depósitos aplicados, 1 sin identificar». */
export function textoDeResumenConciliacion(resumen: ResumenConciliacion): string {
  if (resumen.revisados === 0) return "Sin depósitos por conciliar";
  const partes = [
    `${resumen.aplicados} ${resumen.aplicados === 1 ? "depósito aplicado" : "depósitos aplicados"}`,
    ...(resumen.identificados > 0
      ? [
          `${resumen.identificados} ${resumen.identificados === 1 ? "identificado" : "identificados"} con excedente`,
        ]
      : []),
    ...(resumen.sinIdentificar > 0 ? [`${resumen.sinIdentificar} sin identificar`] : []),
  ];
  return partes.join(", ");
}

/* ------------------------------------------------------------ demostración */

/**
 * «Pagar ahora» desde el teléfono del cliente (decisión 7): crea un depósito
 * de demostración por el menor entre la liga y el saldo actual, con `ligaId`,
 * y lo concilia. El SPEI usa la CLABE del cliente; la tarjeta no lleva CLABE.
 */
export async function pagarLigaDeDemostracion(
  ligaId: string,
  forma: "TRANSFERENCIA" | "TARJETA",
): Promise<DepositoBancario> {
  const liga = await obtenerLiga(ligaId);
  const cuenta = await obtenerCuentaPorCobrar(liga.cuentaId);
  if (!esLigaPagable(liga, contextoDatos().hoy, cuenta.saldo)) {
    throw new ErrorDeNegocio("Esta liga ya no se puede pagar.");
  }
  const banco = await bancoParaLiga(cuenta.sucursalId);
  const cliente = await repoClientes.obtener(liga.clienteId);
  const clabe =
    forma === "TRANSFERENCIA"
      ? (await clabeDeCliente(liga.clienteId, banco.id)).clabe
      : undefined;
  const deposito = await registrarDeposito({
    cuentaBancariaId: banco.id,
    monto: montoAPagarDeLiga(liga, cuenta.saldo),
    ordenante: (cliente?.nombre ?? "Cliente").toUpperCase(),
    origen: forma === "TARJETA" ? "TARJETA_LIGA" : "SPEI_STP",
    ...(clabe ? { clabe } : {}),
    ligaId: liga.id,
    referencia: `LIGA ${liga.token}`,
  });
  return aplicarDeposito(deposito.id);
}

/**
 * «Recibir depósito de demostración» (decisión 10): un SPEI a la CLABE de un
 * cliente con cuenta abierta en la sucursal activa, por una parte de su
 * cuenta más antigua. Queda `RECIBIDO` para conciliarlo después.
 */
export async function recibirDepositoDeDemostracion(): Promise<DepositoBancario> {
  const { sucursalActivaId } = contextoDatos();
  if (sucursalActivaId === null) {
    throw new ErrorDeNegocio(MENSAJE_SIN_SUCURSAL);
  }
  const banco = await bancoParaLiga(sucursalActivaId);
  const abiertas = cuentasAbiertas(
    await repoCuentasPorCobrar.listarTodas(),
    sucursalActivaId,
  ).sort((a, b) => a.id.localeCompare(b.id));
  if (abiertas.length === 0) {
    throw new ErrorDeNegocio("No hay cuentas por cobrar abiertas en esta sucursal.");
  }
  const recibidos = (await repoDepositos.listarTodas()).length;
  const cuenta = abiertas[recibidos % abiertas.length];
  const cliente = await repoClientes.obtener(cuenta.clienteId);
  const { clabe } = await clabeDeCliente(cuenta.clienteId, banco.id);
  const parte = 40 + (semillaDeTexto(`${cuenta.id}|${recibidos}`) % 61);
  return registrarDeposito({
    cuentaBancariaId: banco.id,
    monto: Math.max(1, redondearCentavos((cuenta.saldo * parte) / 100)),
    ordenante: (cliente?.nombre ?? "Cliente").toUpperCase(),
    origen: "SPEI_STP",
    clabe,
    referencia: "PAGO",
  });
}
