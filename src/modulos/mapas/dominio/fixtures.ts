import type { CuentaPorCobrar, CuentaPorPagar } from "@/modulos/finanzas";
import type { Proyecto } from "@/modulos/proyectos";

import type { UbicacionOperativa } from "./tipos";

/** Constructores de datos mínimos para las pruebas del módulo de mapas. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Proyecto en curso de 2026-01-01 a 2026-12-31 con presupuesto de $1,000,000 y venta de $1,740,000 con IVA. */
export function crearProyecto(parcial: Partial<Proyecto> = {}): Proyecto {
  return {
    ...BASE,
    id: "proy-1",
    clave: "PRY-MTY-2026-0001",
    nombre: "Torre de prueba",
    clienteId: "cli-0001",
    responsableId: "usr-007",
    estado: "EN_CURSO",
    fechaInicio: "2026-01-01",
    fechaFinEstimada: "2026-12-31",
    subtotalVenta: 1_500_000,
    ivaVenta: 240_000,
    valorVenta: 1_740_000,
    presupuesto: { MATERIALES: 600_000, MANO_DE_OBRA: 300_000, OTROS: 100_000 },
    ...parcial,
  };
}

/** Cuenta por pagar en MXN del proyecto `proy-1`, pagada por completo. */
export function crearCuentaPorPagar(
  parcial: Partial<CuentaPorPagar> = {},
): CuentaPorPagar {
  const total = parcial.total ?? 100_000;
  const pagado = parcial.pagado ?? total;
  return {
    ...BASE,
    id: "cxp-1",
    folio: "F-1",
    descripcion: "Material",
    fechaEmision: "2026-03-01",
    subtotal: total,
    iva: 0,
    total,
    pagado,
    saldo: total - pagado,
    moneda: "MXN",
    cancelada: false,
    proyectoId: "proy-1",
    origen: "MANUAL",
    proveedorId: "prov-0001",
    ...parcial,
  };
}

/** Cuenta por cobrar en MXN del proyecto `proy-1`, sin cobrar. */
export function crearCuentaPorCobrar(
  parcial: Partial<CuentaPorCobrar> = {},
): CuentaPorCobrar {
  const total = parcial.total ?? 100_000;
  const pagado = parcial.pagado ?? 0;
  return {
    ...BASE,
    id: "cxc-1",
    folio: "A-1",
    descripcion: "Estimación",
    fechaEmision: "2026-03-01",
    subtotal: total,
    iva: 0,
    total,
    pagado,
    saldo: total - pagado,
    moneda: "MXN",
    cancelada: false,
    proyectoId: "proy-1",
    origen: "MANUAL",
    clienteId: "cli-0001",
    ...parcial,
  };
}

/** Obra del proyecto `proy-1` en la zona Norte de Monterrey. */
export function crearUbicacion(
  parcial: Partial<UbicacionOperativa> = {},
): UbicacionOperativa {
  return {
    ...BASE,
    id: "ubi-1",
    tipo: "OBRA",
    nombre: "Torre de prueba",
    zona: "Norte",
    coordenadas: { lat: 25.7, lng: -100.3 },
    proyectoId: "proy-1",
    ...parcial,
  };
}
