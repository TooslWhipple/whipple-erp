import {
  efectivoNetoAlDia,
  saldoBancosAlDia,
  saldoCarteraAlDia,
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  semillaMovimientosBancarios,
  semillaPagos,
  type CuentaBancaria,
  type CuentaPorCobrar,
  type CuentaPorPagar,
  type MovimientoBancario,
  type Pago,
} from "@/modulos/finanzas";
import { TASA_IVA, redondearCentavos, sumar } from "@/nucleo/dinero";
import { finDeMes, inicioDeMes, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { sumasPorCuenta } from "../dominio/balanza";
import {
  fechaLimiteDe,
  inicioDeObligacion,
  periodosConVencimientoEntre,
} from "../dominio/cumplimiento";
import { CUENTAS_DE_SISTEMA, type CuentaDeSistema } from "../dominio/cuentas";
import { PREFIJO_FOLIO_POLIZA } from "../dominio/polizas";
import type {
  Cumplimiento,
  MovimientoPoliza,
  Obligacion,
  Poliza,
  TipoPoliza,
} from "../dominio/tipos";
import { CODIGOS_SEMILLA, idDeCodigo } from "./catalogo-de-cuentas";

/*
 * Semilla contable (decisión 5): por cada sucursal demo, una póliza de saldos
 * iniciales y, por cada uno de los 14 meses anteriores al mes en curso, de 7
 * a 8 pólizas resumen cuadradas, independientes del detalle de finanzas.
 * Bancos, clientes y proveedores se siguen mes a mes para que nunca cierren
 * en negativo. El último mes cierra con una póliza de conciliación que lleva
 * caja, bancos, clientes y proveedores a lo que dan las semillas de finanzas
 * a esa fecha. El mes en curso no lleva pólizas: se generan desde finanzas
 * (decisión 4), y con ellas los libros siguen cuadrando con finanzas.
 * Pura y determinista.
 */

const SEMILLA_POLIZAS = 2026_07_07;
const SEMILLA_CUMPLIMIENTOS = 2026_09_09;

const MESES_SEMBRADOS = 14;

/** Venta mensual de referencia de la matriz (subtotal). */
const VENTA_BASE = 1_800_000;

/**
 * Volumen de cada sucursal frente a la matriz, en el orden de
 * `IDS_SUCURSALES_DEMO`. Sigue la cartera sembrada en finanzas, donde
 * Guadalajara factura cerca de cuatro quintos de lo de la matriz: así los días
 * de cobro de cada sucursal quedan en rango (sub-plan 07, decisión 20).
 */
const FACTORES_SUCURSAL: readonly number[] = [1, 0.8];

/** Meses flojos (índice dentro de los 14) y su fracción de la venta normal. */
const MESES_FLOJOS: ReadonlyMap<number, number> = new Map([
  [4, 0.4],
  [9, 0.55],
]);

/** Parte de la venta que se va en cada costo variable. */
const PROPORCION = {
  materiales: 0.45,
  subcontratos: 0.14,
  rentaMaquinaria: 0.04,
  manoDeObra: 0.14,
} as const;

/** Gastos fijos del mes como parte de la venta base de la sucursal. */
const FIJOS = {
  sueldos: 0.05,
  generales: 0.03,
  renta: 0.015,
  servicios: 0.006,
  honorarios: 0.01,
} as const;

/** Interés mensual de los préstamos bancarios. */
const TASA_MENSUAL_PRESTAMOS = 0.011;
/** Rendimiento mensual de lo que hay en bancos. */
const TASA_MENSUAL_INVERSION = 0.0015;

/** Saldos iniciales de la matriz que la semilla sigue mes a mes. */
const APERTURA = {
  bancos: 2_500_000,
  clientes: 1_200_000,
  proveedores: 950_000,
  prestamoCortoPlazo: 400_000,
  prestamoLargoPlazo: 1_800_000,
} as const;

/** Saldos iniciales de la matriz; las demás sucursales los escalan. */
const APERTURA_CARGOS: readonly [string, number][] = [
  [CUENTAS_DE_SISTEMA.BANCOS, APERTURA.bancos],
  [CUENTAS_DE_SISTEMA.CLIENTES, APERTURA.clientes],
  [CODIGOS_SEMILLA.INVENTARIO, 400_000],
  [CODIGOS_SEMILLA.ANTICIPOS_PROVEEDORES, 150_000],
  [CODIGOS_SEMILLA.SEGUROS_ANTICIPADOS, 60_000],
  [CODIGOS_SEMILLA.MAQUINARIA, 3_000_000],
  [CODIGOS_SEMILLA.TRANSPORTE, 1_200_000],
  [CODIGOS_SEMILLA.COMPUTO, 250_000],
  [CODIGOS_SEMILLA.MOBILIARIO, 180_000],
];

const APERTURA_ABONOS: readonly [string, number][] = [
  [CODIGOS_SEMILLA.DEPRECIACION_ACUMULADA, 900_000],
  [CUENTAS_DE_SISTEMA.PROVEEDORES, APERTURA.proveedores],
  [CODIGOS_SEMILLA.IMPUESTOS_POR_PAGAR, 120_000],
  [CODIGOS_SEMILLA.PRESTAMO_CORTO_PLAZO, APERTURA.prestamoCortoPlazo],
  [CODIGOS_SEMILLA.PRESTAMO_LARGO_PLAZO, APERTURA.prestamoLargoPlazo],
  [CODIGOS_SEMILLA.CAPITAL_SOCIAL, 3_000_000],
  [CODIGOS_SEMILLA.RESERVA_LEGAL, 200_000],
];

/** Abono mensual a capital del préstamo de largo plazo (a 36 meses). */
const MESES_AMORTIZACION = 36;

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

/** Importe con variación al azar de ±`margen` (fracción). */
function variar(prng: Prng, importe: number, margen: number): number {
  return redondearCentavos(importe * (1 - margen + prng.siguiente() * margen * 2));
}

function iva(base: number): number {
  return redondearCentavos(base * TASA_IVA);
}

type Renglon = [codigo: string, cargo: number, abono: number];

const sistema = (clave: CuentaDeSistema) => CUENTAS_DE_SISTEMA[clave];

/** Arma las pólizas sembradas: folio consecutivo por sucursal, tipo y año. */
function crearArmador() {
  const polizas: Poliza[] = [];
  const foliosPorSucursal = new Map<string, string[]>();
  return {
    polizas,
    agregar(
      sucursalId: string,
      tipo: TipoPoliza,
      fecha: FechaISO,
      concepto: string,
      renglones: readonly Renglon[],
    ): void {
      const movimientos: MovimientoPoliza[] = renglones
        .filter(([, cargo, abono]) => cargo > 0 || abono > 0)
        .map(([codigo, cargo, abono]) => ({
          cuentaId: idDeCodigo(codigo),
          cargo,
          abono,
        }));
      const folios = foliosPorSucursal.get(sucursalId) ?? [];
      const folio = siguienteFolio(
        PREFIJO_FOLIO_POLIZA[tipo],
        folios,
        Number(fecha.slice(0, 4)),
      );
      foliosPorSucursal.set(sucursalId, [...folios, folio]);
      polizas.push({
        id: idDe("pol", polizas.length),
        sucursalId,
        folio,
        tipo,
        fecha,
        concepto,
        estado: "APLICADA",
        origen: "SEMILLA",
        movimientos,
        creadoEn: momento(fecha),
        actualizadoEn: momento(fecha),
      });
    },
  };
}

/** Los 14 meses ("AAAA-MM") anteriores al mes de `hoy`, del más antiguo al más reciente. */
export function mesesSembrados(hoy: FechaISO): string[] {
  return Array.from({ length: MESES_SEMBRADOS }, (_, indice) =>
    mesDe(sumarMeses(inicioDeMes(hoy), indice - MESES_SEMBRADOS)),
  );
}

/** Las semillas de finanzas a la misma fecha de siembra que la contable. */
interface SemillasDeFinanzas {
  cuentasBancarias: readonly CuentaBancaria[];
  movimientos: readonly MovimientoBancario[];
  cuentasPorCobrar: readonly CuentaPorCobrar[];
  cuentasPorPagar: readonly CuentaPorPagar[];
  pagos: readonly Pago[];
}

function semillasDeFinanzas(hoy: FechaISO): SemillasDeFinanzas {
  return {
    cuentasBancarias: semillaCuentasBancarias(hoy),
    movimientos: semillaMovimientosBancarios(hoy),
    cuentasPorCobrar: semillaCuentasPorCobrar(hoy),
    cuentasPorPagar: semillaCuentasPorPagar(hoy),
    pagos: semillaPagos(hoy),
  };
}

/**
 * Renglones de la póliza que lleva caja, bancos, clientes y proveedores de la
 * sucursal a lo que dan las semillas de finanzas al `cierre` (decisión 1 del
 * sub-plan 06c). La diferencia va a utilidades retenidas, la misma cuenta que
 * cuadra los saldos iniciales. Sin diferencias no hay renglones.
 */
function conciliacionConFinanzas(
  propias: readonly Poliza[],
  sucursalId: string,
  cierre: FechaISO,
  finanzas: SemillasDeFinanzas,
): Renglon[] {
  const sumas = sumasPorCuenta(propias, null, cierre);
  const enLibros = (codigo: string): number => {
    const suma = sumas.get(idDeCodigo(codigo));
    return redondearCentavos((suma?.cargos ?? 0) - (suma?.abonos ?? 0));
  };
  // Saldo que debe quedar, con signo deudor (los pasivos, en negativo).
  const objetivos: readonly [codigo: string, saldoDeudor: number][] = [
    [
      sistema("CAJA"),
      efectivoNetoAlDia(
        finanzas.cuentasPorCobrar,
        finanzas.cuentasPorPagar,
        finanzas.pagos,
        sucursalId,
        cierre,
      ),
    ],
    [
      sistema("BANCOS"),
      saldoBancosAlDia(
        finanzas.cuentasBancarias,
        finanzas.movimientos,
        sucursalId,
        cierre,
      ),
    ],
    [
      sistema("CLIENTES"),
      saldoCarteraAlDia(finanzas.cuentasPorCobrar, finanzas.pagos, sucursalId, cierre),
    ],
    [
      sistema("PROVEEDORES"),
      -saldoCarteraAlDia(finanzas.cuentasPorPagar, finanzas.pagos, sucursalId, cierre),
    ],
  ];
  const ajustes = objetivos.map(([codigo, objetivo]): Renglon => {
    const diferencia = redondearCentavos(objetivo - enLibros(codigo));
    return diferencia >= 0 ? [codigo, diferencia, 0] : [codigo, 0, -diferencia];
  });
  if (ajustes.every(([, cargo, abono]) => cargo === 0 && abono === 0)) {
    return [];
  }
  const neto = redondearCentavos(
    sumar(ajustes.map(([, cargo]) => cargo)) - sumar(ajustes.map(([, , abono]) => abono)),
  );
  return [
    ...ajustes,
    neto >= 0
      ? [CODIGOS_SEMILLA.UTILIDADES_RETENIDAS, 0, neto]
      : [CODIGOS_SEMILLA.UTILIDADES_RETENIDAS, -neto, 0],
  ];
}

export function semillaPolizas(hoy: FechaISO): Poliza[] {
  const prng = crearPrng(SEMILLA_POLIZAS);
  const meses = mesesSembrados(hoy);
  const cierre = finDeMes(`${meses[meses.length - 1]}-01`);
  const finanzas = semillasDeFinanzas(hoy);
  const armador = crearArmador();

  IDS_SUCURSALES_DEMO.forEach((sucursalId, indiceSucursal) => {
    const factor = FACTORES_SUCURSAL[indiceSucursal] ?? FACTORES_SUCURSAL.at(-1) ?? 1;
    const escalar = (importe: number) => redondearCentavos(importe * factor);
    const ventaBase = VENTA_BASE * factor;

    // Saldos iniciales: las utilidades retenidas cuadran la póliza.
    const cargos = APERTURA_CARGOS.map(([codigo, importe]): Renglon => [
      codigo,
      escalar(importe),
      0,
    ]);
    const abonos = APERTURA_ABONOS.map(([codigo, importe]): Renglon => [
      codigo,
      0,
      escalar(importe),
    ]);
    const retenidas = redondearCentavos(
      sumar(cargos.map(([, cargo]) => cargo)) - sumar(abonos.map(([, , abono]) => abono)),
    );
    armador.agregar(sucursalId, "DIARIO", `${meses[0]}-01`, "Saldos iniciales", [
      ...cargos,
      ...abonos,
      [CODIGOS_SEMILLA.UTILIDADES_RETENIDAS, 0, retenidas],
    ]);

    const saldo = {
      bancos: escalar(APERTURA.bancos),
      clientes: escalar(APERTURA.clientes),
      proveedores: escalar(APERTURA.proveedores),
    };
    const prestamoCortoPlazo = escalar(APERTURA.prestamoCortoPlazo);
    let prestamoLargoPlazo = escalar(APERTURA.prestamoLargoPlazo);
    const amortizacion = redondearCentavos(prestamoLargoPlazo / MESES_AMORTIZACION);
    let ivaDelMesAnterior: { trasladado: number; acreditable: number } | null = null;

    meses.forEach((mes, indiceMes) => {
      const ritmo = MESES_FLOJOS.get(indiceMes) ?? 1;
      const venta = variar(prng, ventaBase * ritmo, 0.06);

      // 1. Ventas del mes.
      const ivaVenta = iva(venta);
      armador.agregar(
        sucursalId,
        "DIARIO",
        `${mes}-05`,
        "Ventas y estimaciones del mes",
        [
          [sistema("CLIENTES"), redondearCentavos(venta + ivaVenta), 0],
          [sistema("VENTAS"), 0, venta],
          [sistema("IVA_TRASLADADO"), 0, ivaVenta],
        ],
      );
      saldo.clientes = redondearCentavos(saldo.clientes + venta + ivaVenta);

      // 2. Compras de obra a crédito.
      const materiales = variar(prng, venta * PROPORCION.materiales, 0.05);
      const subcontratos = variar(prng, venta * PROPORCION.subcontratos, 0.08);
      const rentaMaquinaria = variar(prng, venta * PROPORCION.rentaMaquinaria, 0.1);
      const ivaCompras = iva(materiales + subcontratos + rentaMaquinaria);
      const compras = sumar([materiales, subcontratos, rentaMaquinaria, ivaCompras]);
      armador.agregar(
        sucursalId,
        "DIARIO",
        `${mes}-08`,
        "Compras de materiales y subcontratos",
        [
          [sistema("COSTO_MATERIALES"), materiales, 0],
          [CODIGOS_SEMILLA.SUBCONTRATOS, subcontratos, 0],
          [CODIGOS_SEMILLA.RENTA_MAQUINARIA, rentaMaquinaria, 0],
          [sistema("IVA_ACREDITABLE"), ivaCompras, 0],
          [sistema("PROVEEDORES"), 0, compras],
        ],
      );
      saldo.proveedores = redondearCentavos(saldo.proveedores + compras);

      // 3. Gastos de operación pagados.
      const generales = variar(prng, ventaBase * FIJOS.generales, 0.1);
      const renta = redondearCentavos(ventaBase * FIJOS.renta);
      const servicios = variar(prng, ventaBase * FIJOS.servicios, 0.2);
      const honorarios = variar(prng, ventaBase * FIJOS.honorarios, 0.1);
      const ivaGastos = iva(generales + renta + servicios + honorarios);
      const gastos = sumar([generales, renta, servicios, honorarios, ivaGastos]);
      armador.agregar(sucursalId, "EGRESO", `${mes}-12`, "Gastos de operación del mes", [
        [sistema("GASTOS_GENERALES"), generales, 0],
        [CODIGOS_SEMILLA.RENTA_OFICINAS, renta, 0],
        [CODIGOS_SEMILLA.SERVICIOS, servicios, 0],
        [CODIGOS_SEMILLA.HONORARIOS, honorarios, 0],
        [sistema("IVA_ACREDITABLE"), ivaGastos, 0],
        [sistema("BANCOS"), 0, gastos],
      ]);
      saldo.bancos = redondearCentavos(saldo.bancos - gastos);

      // 4. Entero del IVA del mes anterior (a partir del segundo mes).
      if (ivaDelMesAnterior) {
        const acreditado = Math.min(
          ivaDelMesAnterior.acreditable,
          ivaDelMesAnterior.trasladado,
        );
        const aPagar = redondearCentavos(ivaDelMesAnterior.trasladado - acreditado);
        armador.agregar(
          sucursalId,
          "EGRESO",
          `${mes}-17`,
          "Entero de IVA del mes anterior",
          [
            [sistema("IVA_TRASLADADO"), ivaDelMesAnterior.trasladado, 0],
            [sistema("IVA_ACREDITABLE"), 0, acreditado],
            [sistema("BANCOS"), 0, aPagar],
          ],
        );
        saldo.bancos = redondearCentavos(saldo.bancos - aPagar);
      }
      ivaDelMesAnterior = { trasladado: ivaVenta, acreditable: ivaCompras + ivaGastos };

      // 5. Cobranza: una parte de lo que deben los clientes.
      const cobranza = redondearCentavos(
        saldo.clientes * (0.5 + prng.siguiente() * 0.12),
      );
      armador.agregar(sucursalId, "INGRESO", `${mes}-18`, "Cobranza del mes", [
        [sistema("BANCOS"), cobranza, 0],
        [sistema("CLIENTES"), 0, cobranza],
      ]);
      saldo.clientes = redondearCentavos(saldo.clientes - cobranza);
      saldo.bancos = redondearCentavos(saldo.bancos + cobranza);

      // 6 y 7. Nómina y financieros del mes; se calculan antes para reservar el banco.
      const manoDeObra = variar(prng, venta * PROPORCION.manoDeObra, 0.05);
      const sueldos = redondearCentavos(ventaBase * FIJOS.sueldos);
      const nomina = sumar([manoDeObra, sueldos]);
      const intereses = redondearCentavos(
        (prestamoCortoPlazo + prestamoLargoPlazo) * TASA_MENSUAL_PRESTAMOS,
      );
      const comisiones = escalar(prng.entero(1_500, 3_500));

      // 8. Pago a proveedores, sin dejar bancos por debajo de un colchón al cierre.
      const colchon = ventaBase * 0.1;
      const disponible =
        saldo.bancos - nomina - intereses - comisiones - amortizacion - colchon;
      const pago = redondearCentavos(
        Math.max(
          0,
          Math.min(saldo.proveedores * (0.55 + prng.siguiente() * 0.15), disponible),
        ),
      );
      if (pago > 0) {
        armador.agregar(sucursalId, "EGRESO", `${mes}-22`, "Pago a proveedores", [
          [sistema("PROVEEDORES"), pago, 0],
          [sistema("BANCOS"), 0, pago],
        ]);
        saldo.proveedores = redondearCentavos(saldo.proveedores - pago);
        saldo.bancos = redondearCentavos(saldo.bancos - pago);
      }

      armador.agregar(sucursalId, "EGRESO", `${mes}-27`, "Nómina del mes", [
        [sistema("COSTO_MANO_DE_OBRA"), manoDeObra, 0],
        [CODIGOS_SEMILLA.SUELDOS_ADMINISTRATIVOS, sueldos, 0],
        [sistema("BANCOS"), 0, nomina],
      ]);
      saldo.bancos = redondearCentavos(saldo.bancos - nomina);

      const rendimientos = redondearCentavos(
        Math.max(0, saldo.bancos) * TASA_MENSUAL_INVERSION,
      );
      armador.agregar(
        sucursalId,
        "DIARIO",
        `${mes}-28`,
        "Préstamos, comisiones y rendimientos",
        [
          [CODIGOS_SEMILLA.PRESTAMO_LARGO_PLAZO, amortizacion, 0],
          [CODIGOS_SEMILLA.INTERESES_PAGADOS, intereses, 0],
          [CODIGOS_SEMILLA.COMISIONES_BANCARIAS, comisiones, 0],
          [sistema("BANCOS"), rendimientos, 0],
          [CODIGOS_SEMILLA.INTERESES_GANADOS, 0, rendimientos],
          [sistema("BANCOS"), 0, sumar([amortizacion, intereses, comisiones])],
        ],
      );
      prestamoLargoPlazo = redondearCentavos(prestamoLargoPlazo - amortizacion);
      saldo.bancos = redondearCentavos(
        saldo.bancos + rendimientos - amortizacion - intereses - comisiones,
      );
    });

    // 9. Cierre del último mes conciliado con finanzas.
    const conciliacion = conciliacionConFinanzas(
      armador.polizas.filter((poliza) => poliza.sucursalId === sucursalId),
      sucursalId,
      cierre,
      finanzas,
    );
    if (conciliacion.length > 0) {
      armador.agregar(
        sucursalId,
        "DIARIO",
        cierre,
        "Conciliación con finanzas",
        conciliacion,
      );
    }
  });

  return armador.polizas;
}

/* ------------------------------------------------------- cumplimiento */

type ObligacionSembrada = {
  nombre: string;
  diaLimite: number;
  diasGracia: number;
  responsable: "contador" | "finanzas";
} & ({ periodicidad: "MENSUAL" } | { periodicidad: "ANUAL"; mesLimite: number });

const OBLIGACIONES: readonly ObligacionSembrada[] = [
  {
    nombre: "Declaración mensual de IVA",
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsable: "contador",
  },
  {
    nombre: "Pago provisional de ISR",
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsable: "contador",
  },
  {
    nombre: "Retenciones de ISR e IVA",
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsable: "contador",
  },
  {
    nombre: "DIOT",
    periodicidad: "MENSUAL",
    diaLimite: 31,
    diasGracia: 0,
    responsable: "contador",
  },
  {
    nombre: "Contabilidad electrónica",
    periodicidad: "MENSUAL",
    diaLimite: 3,
    diasGracia: 2,
    responsable: "contador",
  },
  {
    nombre: "Cuotas IMSS",
    periodicidad: "MENSUAL",
    diaLimite: 17,
    diasGracia: 0,
    responsable: "finanzas",
  },
  {
    nombre: "Declaración anual",
    periodicidad: "ANUAL",
    diaLimite: 31,
    diasGracia: 0,
    mesLimite: 3,
    responsable: "contador",
  },
];

/**
 * Obligaciones de demostración (decisión 9): sin gracia y con un periodo
 * pendiente cuyo límite cae a `hoy` + días, para que se vean los estados en
 * riesgo, a tiempo y atrasada sin importar el día en que se siembre.
 */
const OBLIGACIONES_DEMO: readonly {
  nombre: string;
  dias: number;
  responsable: "contador" | "finanzas";
}[] = [
  { nombre: "Impuesto sobre nómina", dias: 2, responsable: "finanzas" },
  { nombre: "Aportaciones al INFONAVIT", dias: 10, responsable: "finanzas" },
  {
    nombre: "Declaración informativa de subcontratación",
    dias: -2,
    responsable: "contador",
  },
];

/** Meses de historial que se siembran. */
const MESES_HISTORIAL = 6;

function responsables(hoy: FechaISO): Record<"contador" | "finanzas", string> {
  const usuarios = semillaUsuarios(hoy);
  const deRol = (rolId: string) =>
    usuarios.find((usuario) => usuario.rolId === rolId)?.id ?? usuarios[0].id;
  return { contador: deRol("rol-contador"), finanzas: deRol("rol-finanzas") };
}

/** El periodo pendiente de cada obligación de demostración y su obligación. */
function obligacionesDemo(hoy: FechaISO, primerIndice: number) {
  const quienes = responsables(hoy);
  return OBLIGACIONES_DEMO.map((demo, indice) => {
    const limite = sumarDias(hoy, demo.dias);
    const alta = demo.dias > 0 ? hoy : sumarDias(limite, -1);
    const obligacion: Obligacion = {
      id: idDe("obl", primerIndice + indice),
      nombre: demo.nombre,
      periodicidad: "MENSUAL",
      diaLimite: Number(limite.slice(8, 10)),
      diasGracia: 0,
      responsableId: quienes[demo.responsable],
      creadoEn: momento(alta, "09:00:00"),
      actualizadoEn: momento(alta, "09:00:00"),
    };
    return { obligacion, periodo: mesDe(sumarMeses(inicioDeMes(limite), -1)) };
  });
}

export function semillaObligaciones(hoy: FechaISO): Obligacion[] {
  const quienes = responsables(hoy);
  const alta = momento(inicioDeMes(sumarMeses(hoy, -MESES_HISTORIAL)), "09:00:00");
  const base = OBLIGACIONES.map((definicion, indice): Obligacion => ({
    id: idDe("obl", indice),
    nombre: definicion.nombre,
    diaLimite: definicion.diaLimite,
    diasGracia: definicion.diasGracia,
    responsableId: quienes[definicion.responsable],
    ...(definicion.periodicidad === "ANUAL"
      ? { periodicidad: "ANUAL", mesLimite: definicion.mesLimite }
      : { periodicidad: "MENSUAL" }),
    creadoEn: alta,
    actualizadoEn: alta,
  }));
  return [...base, ...obligacionesDemo(hoy, base.length).map((demo) => demo.obligacion)];
}

/**
 * Historial de seis meses, casi todo presentado unos días antes del límite;
 * algunos periodos vencidos quedan sin registro (pendientes atrasados). Las
 * de demostración llevan su periodo pendiente registrado sin presentar.
 */
export function semillaCumplimientos(hoy: FechaISO): Cumplimiento[] {
  const prng = crearPrng(SEMILLA_CUMPLIMIENTOS);
  const obligaciones = semillaObligaciones(hoy).slice(0, OBLIGACIONES.length);
  const cumplimientos: Cumplimiento[] = [];
  const ayer = sumarDias(hoy, -1);

  for (const obligacion of obligaciones) {
    const periodos = periodosConVencimientoEntre(
      obligacion,
      inicioDeObligacion(obligacion),
      ayer,
    );
    for (const periodo of periodos) {
      // Uno de cada nueve queda sin presentar: aparece como atrasado.
      if (prng.prob(1 / 9)) {
        continue;
      }
      const presentada = sumarDias(
        fechaLimiteDe(obligacion, periodo),
        -prng.entero(0, 4),
      );
      cumplimientos.push({
        id: idDe("cum", cumplimientos.length),
        obligacionId: obligacion.id,
        periodo,
        fechaPresentacion: presentada,
        folioAcuse: `ACUSE-${periodo.replace("-", "")}-${prng.entero(100_000, 999_999)}`,
        creadoEn: momento(presentada, "13:00:00"),
        actualizadoEn: momento(presentada, "13:00:00"),
      });
    }
  }

  for (const { obligacion, periodo } of obligacionesDemo(hoy, OBLIGACIONES.length)) {
    cumplimientos.push({
      id: idDe("cum", cumplimientos.length),
      obligacionId: obligacion.id,
      periodo,
      creadoEn: obligacion.creadoEn,
      actualizadoEn: obligacion.creadoEn,
    });
  }
  return cumplimientos;
}
