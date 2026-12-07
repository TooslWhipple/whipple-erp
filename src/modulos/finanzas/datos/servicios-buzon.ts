import {
  repoCategorias,
  repoClientes,
  repoProveedores,
  rfcEnUso,
  type Proveedor,
} from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { esRfcValido, normalizarRfc } from "@/nucleo/rfc";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio, type FechaISO } from "@/nucleo/tipos";

import { generarFacturas, puedeRegistrarse, terceroDeFactura } from "../dominio/buzon";
import type { CuentaPorCobrar, CuentaPorPagar, FacturaSat } from "../dominio/tipos";
import {
  repoCuentasPorCobrar,
  repoCuentasPorPagar,
  repoFacturasSat,
} from "./repositorios";
import { crearCuentaPorCobrar, crearCuentaPorPagar } from "./servicios";

export const MENSAJE_PIDE_ALTA_PROVEEDOR = "Pide que den de alta al proveedor";
export const MENSAJE_ALTA_CLIENTE = "Da de alta al cliente en Catálogos";
export const MENSAJE_PROVEEDOR_INACTIVO =
  "El proveedor está inactivo; reactívalo en Catálogos";
export const MENSAJE_CLIENTE_INACTIVO =
  "El cliente está inactivo; reactívalo en Catálogos";

/** Días de crédito con que se da de alta a un proveedor desde el buzón. */
const DIAS_CREDITO_ALTA = 30;

async function obtenerFactura(facturaId: string): Promise<FacturaSat> {
  const factura = await repoFacturasSat.obtener(facturaId);
  if (!factura) {
    throw new ErrorDeNegocio("No se encontró la factura en el buzón.");
  }
  return factura;
}

/**
 * Simula una sincronización con el SAT: agrega entre 3 y 8 facturas nuevas de
 * los últimos 5 días, deterministas respecto a cuántas hay ya (decisión 6).
 */
export async function sincronizarBuzon(): Promise<FacturaSat[]> {
  const [existentes, proveedores, clientes, empresas] = await Promise.all([
    repoFacturasSat.listarTodas(),
    repoProveedores.listarTodas(),
    repoClientes.listarTodas(),
    repoEmpresas.listarTodas(),
  ]);
  const empresa = empresas.find((e) => e.activa) ?? empresas[0];
  if (!empresa) {
    throw new ErrorDeNegocio("Da de alta la empresa antes de sincronizar el buzón.");
  }
  const nuevas = generarFacturas(
    existentes,
    proveedores,
    clientes,
    empresa,
    contextoDatos().hoy,
  );
  const creadas: FacturaSat[] = [];
  for (const factura of nuevas) {
    creadas.push(await repoFacturasSat.crear(factura));
  }
  return creadas;
}

/**
 * Da de alta al emisor de una factura recibida que no está en el catálogo, con
 * el nombre y el RFC de la factura. La pantalla solo lo ofrece a quien tiene
 * `catalogos.proveedores.crear`.
 */
export async function darDeAltaProveedorDeFactura(facturaId: string): Promise<Proveedor> {
  const factura = await obtenerFactura(facturaId);
  if (factura.tipo !== "RECIBIDA") {
    throw new ErrorDeNegocio("Solo se da de alta al proveedor de una factura recibida.");
  }
  const rfc = normalizarRfc(factura.rfcEmisor);
  if (!esRfcValido(rfc)) {
    throw new ErrorDeNegocio("El RFC de la factura no tiene un formato válido.");
  }
  if (rfcEnUso(rfc, await repoProveedores.listarTodas())) {
    throw new ErrorDeNegocio("Ya hay un proveedor con ese RFC.");
  }
  return repoProveedores.crear({
    nombre: factura.nombreEmisor,
    rfc,
    diasCredito: DIAS_CREDITO_ALTA,
    esContratista: false,
    partidasObra: [],
    activo: true,
  });
}

export interface DatosRegistroFactura {
  categoriaId?: string;
  proyectoId?: string;
  /** Sin él, se calcula con los días de crédito del tercero. */
  fechaVencimiento?: FechaISO;
}

/**
 * Registra una factura nueva como cuenta: una recibida como cuenta por pagar
 * al proveedor emisor, una emitida como cuenta por cobrar al cliente
 * receptor. La cuenta toma la sucursal activa y el folio de la factura, y la
 * factura queda enlazada a ella. Un UUID no se registra dos veces.
 */
export async function registrarFacturaSat(
  facturaId: string,
  datos: DatosRegistroFactura,
): Promise<CuentaPorCobrar | CuentaPorPagar> {
  const factura = await obtenerFactura(facturaId);
  if (!puedeRegistrarse(factura)) {
    throw new ErrorDeNegocio("Esta factura ya se registró o se descartó.");
  }
  const cuentas = [
    ...(await repoCuentasPorCobrar.listarTodas()),
    ...(await repoCuentasPorPagar.listarTodas()),
  ];
  if (cuentas.some((cuenta) => !cuenta.cancelada && cuenta.uuidFiscal === factura.uuid)) {
    throw new ErrorDeNegocio("Ya hay una cuenta con el UUID de esta factura.");
  }
  const [proveedores, clientes] = await Promise.all([
    repoProveedores.listarTodas(),
    repoClientes.listarTodas(),
  ]);
  const tercero = terceroDeFactura(factura, proveedores, clientes);
  const recibida = factura.tipo === "RECIBIDA";
  if (!tercero) {
    throw new ErrorDeNegocio(
      recibida ? MENSAJE_PIDE_ALTA_PROVEEDOR : MENSAJE_ALTA_CLIENTE,
    );
  }
  if (!tercero.activo) {
    throw new ErrorDeNegocio(
      recibida ? MENSAJE_PROVEEDOR_INACTIVO : MENSAJE_CLIENTE_INACTIVO,
    );
  }

  const comun = {
    folio: factura.folio,
    descripcion: factura.concepto,
    fechaEmision: factura.fecha,
    subtotal: factura.subtotal,
    iva: factura.iva,
    moneda: factura.moneda,
    origen: "BUZON_SAT" as const,
    uuidFiscal: factura.uuid,
    origenId: factura.id,
    fechaVencimiento: datos.fechaVencimiento,
    proyectoId: datos.proyectoId,
    categoriaId: datos.categoriaId,
  };
  let cuenta: CuentaPorCobrar | CuentaPorPagar;
  if (recibida) {
    const categoria = datos.categoriaId
      ? await repoCategorias.obtener(datos.categoriaId)
      : undefined;
    cuenta = await crearCuentaPorPagar({
      ...comun,
      proveedorId: tercero.id,
      clasificacion: categoria?.clasificacion,
    });
  } else {
    cuenta = await crearCuentaPorCobrar({ ...comun, clienteId: tercero.id });
  }
  await repoFacturasSat.actualizar(factura.id, {
    estado: "REGISTRADA",
    cuentaId: cuenta.id,
  });
  return cuenta;
}

/** Descarta una factura nueva: sale de las pendientes y no genera cuenta. */
export async function descartarFacturaSat(facturaId: string): Promise<FacturaSat> {
  const factura = await obtenerFactura(facturaId);
  if (!puedeRegistrarse(factura)) {
    throw new ErrorDeNegocio("Solo se descarta una factura nueva.");
  }
  return repoFacturasSat.actualizar(factura.id, { estado: "DESCARTADA" });
}
