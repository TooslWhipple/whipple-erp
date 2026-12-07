import type { FechaISO } from "@/nucleo/tipos";

import { CUENTAS_DE_SISTEMA, NATURALEZA_DE_TIPO } from "../dominio/cuentas";
import type {
  CuentaContable,
  MarcaIndicador,
  Naturaleza,
  RubroCuenta,
  TipoCuenta,
} from "../dominio/tipos";

/*
 * Catálogo de cuentas esencial (decisión 1): dos niveles, código numérico,
 * agrupadoras de primer nivel y subcuentas afectables. No es el código
 * agrupador del SAT. Las cuentas de sistema toman su código de
 * `CUENTAS_DE_SISTEMA`; se siembra también en modo "Empezar en blanco".
 */

interface CuentaDelCatalogo {
  codigo: string;
  nombre: string;
  tipo: TipoCuenta;
  rubro: RubroCuenta;
  /** Código de la agrupadora; sin él es de primer nivel. */
  padre?: string;
  /** Si no se da, la habitual de su tipo. */
  naturaleza?: Naturaleza;
  marca?: MarcaIndicador;
}

const AC = "ACTIVO_CIRCULANTE";
const ANC = "ACTIVO_NO_CIRCULANTE";
const PCP = "PASIVO_CORTO_PLAZO";
const PLP = "PASIVO_LARGO_PLAZO";
const RES = "RESULTADOS";

/** Códigos de las cuentas que la semilla de pólizas usa además de las de sistema. */
export const CODIGOS_SEMILLA = {
  CAJA: "1101",
  INVENTARIO: "1301",
  ANTICIPOS_PROVEEDORES: "1401",
  SEGUROS_ANTICIPADOS: "1402",
  MAQUINARIA: "1501",
  TRANSPORTE: "1502",
  COMPUTO: "1503",
  MOBILIARIO: "1504",
  DEPRECIACION_ACUMULADA: "1505",
  IMPUESTOS_POR_PAGAR: "2104",
  PRESTAMO_CORTO_PLAZO: "2106",
  PRESTAMO_LARGO_PLAZO: "2201",
  CAPITAL_SOCIAL: "3101",
  RESERVA_LEGAL: "3102",
  UTILIDADES_RETENIDAS: "3103",
  SUBCONTRATOS: "5103",
  RENTA_MAQUINARIA: "5104",
  SUELDOS_ADMINISTRATIVOS: "6102",
  RENTA_OFICINAS: "6103",
  SERVICIOS: "6104",
  HONORARIOS: "6105",
  DEPRECIACION: "6107",
  INTERESES_PAGADOS: "6201",
  COMISIONES_BANCARIAS: "6202",
  INTERESES_GANADOS: "4201",
} as const;

const C = CODIGOS_SEMILLA;
const S = CUENTAS_DE_SISTEMA;

const CATALOGO: readonly CuentaDelCatalogo[] = [
  { codigo: "1100", nombre: "Efectivo y equivalentes", tipo: "ACTIVO", rubro: AC },
  { codigo: C.CAJA, nombre: "Caja", tipo: "ACTIVO", rubro: AC, padre: "1100" },
  {
    codigo: S.BANCOS,
    nombre: "Bancos",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1100",
    marca: "BANCOS",
  },
  { codigo: "1200", nombre: "Cuentas por cobrar", tipo: "ACTIVO", rubro: AC },
  {
    codigo: S.CLIENTES,
    nombre: "Clientes",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1200",
    marca: "CLIENTES",
  },
  {
    codigo: "1202",
    nombre: "Deudores diversos",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1200",
  },
  {
    codigo: S.IVA_ACREDITABLE,
    nombre: "IVA acreditable",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1200",
  },
  { codigo: "1300", nombre: "Inventarios", tipo: "ACTIVO", rubro: AC },
  {
    codigo: C.INVENTARIO,
    nombre: "Inventario de materiales",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1300",
    marca: "INVENTARIO",
  },
  { codigo: "1400", nombre: "Pagos anticipados", tipo: "ACTIVO", rubro: AC },
  {
    codigo: C.ANTICIPOS_PROVEEDORES,
    nombre: "Anticipos a proveedores",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1400",
    marca: "ANTICIPOS_PROVEEDORES",
  },
  {
    codigo: C.SEGUROS_ANTICIPADOS,
    nombre: "Seguros pagados por anticipado",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1400",
    marca: "PAGOS_ANTICIPADOS",
  },
  {
    codigo: "1403",
    nombre: "Rentas pagadas por anticipado",
    tipo: "ACTIVO",
    rubro: AC,
    padre: "1400",
    marca: "PAGOS_ANTICIPADOS",
  },
  { codigo: "1500", nombre: "Activo fijo", tipo: "ACTIVO", rubro: ANC },
  {
    codigo: C.MAQUINARIA,
    nombre: "Maquinaria y equipo de construcción",
    tipo: "ACTIVO",
    rubro: ANC,
    padre: "1500",
  },
  {
    codigo: C.TRANSPORTE,
    nombre: "Equipo de transporte",
    tipo: "ACTIVO",
    rubro: ANC,
    padre: "1500",
  },
  {
    codigo: C.COMPUTO,
    nombre: "Equipo de cómputo",
    tipo: "ACTIVO",
    rubro: ANC,
    padre: "1500",
  },
  {
    codigo: C.MOBILIARIO,
    nombre: "Mobiliario y equipo de oficina",
    tipo: "ACTIVO",
    rubro: ANC,
    padre: "1500",
  },
  {
    codigo: C.DEPRECIACION_ACUMULADA,
    nombre: "Depreciación acumulada",
    tipo: "ACTIVO",
    rubro: ANC,
    padre: "1500",
    naturaleza: "ACREEDORA",
  },
  { codigo: "1600", nombre: "Otros activos", tipo: "ACTIVO", rubro: ANC },
  {
    codigo: "1601",
    nombre: "Depósitos en garantía",
    tipo: "ACTIVO",
    rubro: ANC,
    padre: "1600",
  },

  { codigo: "2100", nombre: "Pasivo a corto plazo", tipo: "PASIVO", rubro: PCP },
  {
    codigo: S.PROVEEDORES,
    nombre: "Proveedores",
    tipo: "PASIVO",
    rubro: PCP,
    padre: "2100",
  },
  {
    codigo: "2102",
    nombre: "Acreedores diversos",
    tipo: "PASIVO",
    rubro: PCP,
    padre: "2100",
  },
  {
    codigo: S.IVA_TRASLADADO,
    nombre: "IVA trasladado",
    tipo: "PASIVO",
    rubro: PCP,
    padre: "2100",
  },
  {
    codigo: C.IMPUESTOS_POR_PAGAR,
    nombre: "Impuestos por pagar",
    tipo: "PASIVO",
    rubro: PCP,
    padre: "2100",
  },
  {
    codigo: "2105",
    nombre: "Anticipos de clientes",
    tipo: "PASIVO",
    rubro: PCP,
    padre: "2100",
  },
  {
    codigo: C.PRESTAMO_CORTO_PLAZO,
    nombre: "Préstamos bancarios a corto plazo",
    tipo: "PASIVO",
    rubro: PCP,
    padre: "2100",
  },
  { codigo: "2200", nombre: "Pasivo a largo plazo", tipo: "PASIVO", rubro: PLP },
  {
    codigo: C.PRESTAMO_LARGO_PLAZO,
    nombre: "Préstamos bancarios a largo plazo",
    tipo: "PASIVO",
    rubro: PLP,
    padre: "2200",
  },

  { codigo: "3100", nombre: "Capital contable", tipo: "CAPITAL", rubro: "CAPITAL" },
  {
    codigo: C.CAPITAL_SOCIAL,
    nombre: "Capital social",
    tipo: "CAPITAL",
    rubro: "CAPITAL",
    padre: "3100",
  },
  {
    codigo: C.RESERVA_LEGAL,
    nombre: "Reserva legal",
    tipo: "CAPITAL",
    rubro: "CAPITAL",
    padre: "3100",
  },
  {
    codigo: C.UTILIDADES_RETENIDAS,
    nombre: "Utilidades retenidas",
    tipo: "CAPITAL",
    rubro: "CAPITAL",
    padre: "3100",
  },

  { codigo: "4100", nombre: "Ingresos de operación", tipo: "INGRESO", rubro: RES },
  {
    codigo: S.VENTAS,
    nombre: "Ventas y servicios de obra",
    tipo: "INGRESO",
    rubro: RES,
    padre: "4100",
  },
  {
    codigo: "4102",
    nombre: "Otros ingresos",
    tipo: "INGRESO",
    rubro: RES,
    padre: "4100",
  },
  {
    codigo: "4200",
    nombre: "Productos financieros",
    tipo: "INGRESO",
    rubro: RES,
    marca: "PRODUCTOS_FINANCIEROS",
  },
  {
    codigo: C.INTERESES_GANADOS,
    nombre: "Intereses ganados",
    tipo: "INGRESO",
    rubro: RES,
    padre: "4200",
    marca: "PRODUCTOS_FINANCIEROS",
  },

  { codigo: "5100", nombre: "Costo de obra", tipo: "COSTO", rubro: RES },
  {
    codigo: S.COSTO_MATERIALES,
    nombre: "Costo de materiales",
    tipo: "COSTO",
    rubro: RES,
    padre: "5100",
  },
  {
    codigo: S.COSTO_MANO_DE_OBRA,
    nombre: "Costo de mano de obra",
    tipo: "COSTO",
    rubro: RES,
    padre: "5100",
  },
  {
    codigo: C.SUBCONTRATOS,
    nombre: "Subcontratos",
    tipo: "COSTO",
    rubro: RES,
    padre: "5100",
  },
  {
    codigo: C.RENTA_MAQUINARIA,
    nombre: "Renta de maquinaria",
    tipo: "COSTO",
    rubro: RES,
    padre: "5100",
  },

  { codigo: "6100", nombre: "Gastos de operación", tipo: "GASTO", rubro: RES },
  {
    codigo: S.GASTOS_GENERALES,
    nombre: "Gastos generales",
    tipo: "GASTO",
    rubro: RES,
    padre: "6100",
  },
  {
    codigo: C.SUELDOS_ADMINISTRATIVOS,
    nombre: "Sueldos administrativos",
    tipo: "GASTO",
    rubro: RES,
    padre: "6100",
  },
  {
    codigo: C.RENTA_OFICINAS,
    nombre: "Renta de oficinas",
    tipo: "GASTO",
    rubro: RES,
    padre: "6100",
  },
  {
    codigo: C.SERVICIOS,
    nombre: "Luz, agua y teléfono",
    tipo: "GASTO",
    rubro: RES,
    padre: "6100",
  },
  {
    codigo: C.HONORARIOS,
    nombre: "Honorarios profesionales",
    tipo: "GASTO",
    rubro: RES,
    padre: "6100",
  },
  { codigo: "6106", nombre: "Publicidad", tipo: "GASTO", rubro: RES, padre: "6100" },
  {
    codigo: C.DEPRECIACION,
    nombre: "Depreciación del ejercicio",
    tipo: "GASTO",
    rubro: RES,
    padre: "6100",
  },
  {
    codigo: "6200",
    nombre: "Gastos financieros",
    tipo: "GASTO",
    rubro: RES,
    marca: "GASTOS_FINANCIEROS",
  },
  {
    codigo: C.INTERESES_PAGADOS,
    nombre: "Intereses pagados",
    tipo: "GASTO",
    rubro: RES,
    padre: "6200",
    marca: "GASTOS_FINANCIEROS",
  },
  {
    codigo: C.COMISIONES_BANCARIAS,
    nombre: "Comisiones bancarias",
    tipo: "GASTO",
    rubro: RES,
    padre: "6200",
    marca: "GASTOS_FINANCIEROS",
  },
];

/** Id fijo de una cuenta sembrada a partir de su lugar en el catálogo: "cta-0001". */
function idDeIndice(indice: number): string {
  return `cta-${String(indice + 1).padStart(4, "0")}`;
}

/** Id de la cuenta sembrada con ese código (para la semilla de pólizas). */
export function idDeCodigo(codigo: string): string {
  const indice = CATALOGO.findIndex((cuenta) => cuenta.codigo === codigo);
  if (indice < 0) {
    throw new Error(`El catálogo sembrado no tiene la cuenta ${codigo}.`);
  }
  return idDeIndice(indice);
}

/** Pura y determinista: el catálogo esencial con ids fijos. */
export function semillaCuentasContables(hoy: FechaISO): CuentaContable[] {
  const creadoEn = `${hoy}T08:00:00`;
  return CATALOGO.map((cuenta, indice): CuentaContable => ({
    id: idDeIndice(indice),
    codigo: cuenta.codigo,
    nombre: cuenta.nombre,
    tipo: cuenta.tipo,
    naturaleza: cuenta.naturaleza ?? NATURALEZA_DE_TIPO[cuenta.tipo],
    rubro: cuenta.rubro,
    ...(cuenta.marca ? { marca: cuenta.marca } : {}),
    ...(cuenta.padre ? { padreId: idDeCodigo(cuenta.padre) } : {}),
    activa: true,
    creadoEn,
    actualizadoEn: creadoEn,
  }));
}
