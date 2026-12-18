import type { FacturaSat } from "@/modulos/finanzas";
import { TASA_IVA, redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre, mesDe } from "@/nucleo/fechas";
import { formatCantidad, formatMoneda, formatPorcentaje } from "@/nucleo/formato";
import { esRfcValido, normalizarRfc } from "@/nucleo/rfc";
import type { FechaISO } from "@/nucleo/tipos";

import { SEVERIDADES, type Severidad } from "./severidad";

/*
 * Reglas de la gestión fiscal (decisiones 2 a 4 del sub-plan 18b) sobre los
 * CFDI del Buzón SAT, sin contar los descartados. Diseño propio, por validar
 * con Allan: es un estimado de demostración, no un cálculo de declaración.
 */

/** Pesos que pueden separar dos importes sin que sea una anomalía. */
export const TOLERANCIA_DE_CUADRE = 0.5;

/** Días desde la emisión que puede esperar una recibida sin registrarse. */
export const DIAS_SIN_REGISTRAR = 15;

/** Proveedores que enseña la lista de los principales del mes. */
export const MAXIMO_DE_PROVEEDORES = 5;

export type ReglaDeAnomalia =
  | "RFC_INVALIDO"
  | "UUID_REPETIDO"
  | "TOTAL_NO_CUADRA"
  | "NO_ES_LA_EMPRESA"
  | "IVA_DISTINTO"
  | "EMISOR_SIN_ALTA"
  | "SIN_REGISTRAR";

/** Cada regla por su clave, con cómo se lee y qué tan grave es. */
export const REGLAS_DE_ANOMALIA: Readonly<
  Record<ReglaDeAnomalia, { etiqueta: string; severidad: Severidad }>
> = {
  RFC_INVALIDO: { etiqueta: "RFC inválido", severidad: "ALTA" },
  UUID_REPETIDO: { etiqueta: "UUID repetido", severidad: "ALTA" },
  TOTAL_NO_CUADRA: { etiqueta: "Total no cuadra", severidad: "ALTA" },
  NO_ES_LA_EMPRESA: { etiqueta: "No es de la empresa", severidad: "ALTA" },
  IVA_DISTINTO: { etiqueta: "IVA distinto de la tasa", severidad: "MEDIA" },
  EMISOR_SIN_ALTA: { etiqueta: "Emisor sin alta", severidad: "MEDIA" },
  SIN_REGISTRAR: { etiqueta: "Sin registrar", severidad: "BAJA" },
};

export interface AnomaliaDeCfdi {
  facturaId: string;
  folio: string;
  uuid: string;
  regla: ReglaDeAnomalia;
  severidad: Severidad;
  detalle: string;
}

function vigentes(facturas: readonly FacturaSat[]): FacturaSat[] {
  return facturas.filter((factura) => factura.estado !== "DESCARTADA");
}

/** Un UUID no distingue mayúsculas. */
function claveDeUuid(uuid: string): string {
  return uuid.trim().toUpperCase();
}

/** Los UUID que llevan dos CFDI o más, sin contar los descartados. */
export function uuidsRepetidos(facturas: readonly FacturaSat[]): string[] {
  const vistos = new Set<string>();
  const repetidos = new Set<string>();
  for (const factura of vigentes(facturas)) {
    const clave = claveDeUuid(factura.uuid);
    if (vistos.has(clave)) repetidos.add(clave);
    vistos.add(clave);
  }
  return [...repetidos];
}

/** Las recibidas que nadie ha registrado, de la más antigua a la más reciente. */
export function recibidasSinRegistrar(facturas: readonly FacturaSat[]): FacturaSat[] {
  return facturas
    .filter((factura) => factura.tipo === "RECIBIDA" && factura.estado === "NUEVA")
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function fueraDeTolerancia(importe: number, esperado: number): boolean {
  return redondearCentavos(Math.abs(importe - esperado)) > TOLERANCIA_DE_CUADRE;
}

function detalleDeRfc({ rfcEmisor, rfcReceptor }: FacturaSat): string | undefined {
  const invalidos = [
    ...(esRfcValido(rfcEmisor) ? [] : [`emisor «${rfcEmisor}»`]),
    ...(esRfcValido(rfcReceptor) ? [] : [`receptor «${rfcReceptor}»`]),
  ];
  return invalidos.length === 0
    ? undefined
    : `Formato de RFC no válido: ${invalidos.join(" y ")}.`;
}

function detalleDeEmpresa(factura: FacturaSat, rfcEmpresa: string): string | undefined {
  const [papel, rfc, nombre] =
    factura.tipo === "RECIBIDA"
      ? (["receptor", factura.rfcReceptor, factura.nombreReceptor] as const)
      : (["emisor", factura.rfcEmisor, factura.nombreEmisor] as const);
  return normalizarRfc(rfc) === normalizarRfc(rfcEmpresa)
    ? undefined
    : `El ${papel} es ${nombre} (${rfc}), no la empresa.`;
}

/**
 * Las anomalías de los CFDI no descartados, de `ALTA` a `BAJA` y, dentro de cada
 * severidad, de la fecha más antigua a la más reciente. Un CFDI puede tener
 * varias. Sin `rfcEmpresa` no se juzga si el CFDI es de la empresa; `conAlta`
 * dice si el emisor de una recibida está en catálogos.
 */
export function anomaliasDeCfdi(
  facturas: readonly FacturaSat[],
  rfcEmpresa: string | undefined,
  conAlta: (factura: FacturaSat) => boolean,
  hoy: FechaISO,
): AnomaliaDeCfdi[] {
  const repetidos = new Set(uuidsRepetidos(facturas));

  const detallesDe = (
    factura: FacturaSat,
  ): readonly (readonly [ReglaDeAnomalia, string | undefined])[] => {
    const { subtotal, iva, total, moneda } = factura;
    const esperado = sumar([subtotal, iva]);
    const ivaDeLaTasa = redondearCentavos(subtotal * TASA_IVA);
    const recibida = factura.tipo === "RECIBIDA";
    const dias = diasEntre(factura.fecha, hoy);
    return [
      ["RFC_INVALIDO", detalleDeRfc(factura)],
      [
        "UUID_REPETIDO",
        repetidos.has(claveDeUuid(factura.uuid))
          ? `Otro CFDI lleva el mismo UUID ${factura.uuid}.`
          : undefined,
      ],
      [
        "TOTAL_NO_CUADRA",
        fueraDeTolerancia(total, esperado)
          ? `El total es ${formatMoneda(total, moneda)} y subtotal más IVA da ${formatMoneda(esperado, moneda)}.`
          : undefined,
      ],
      [
        "NO_ES_LA_EMPRESA",
        rfcEmpresa === undefined ? undefined : detalleDeEmpresa(factura, rfcEmpresa),
      ],
      [
        "IVA_DISTINTO",
        // Con IVA en cero no se juzga: puede ser tasa cero o exento.
        iva !== 0 && fueraDeTolerancia(iva, ivaDeLaTasa)
          ? `El IVA es ${formatMoneda(iva, moneda)} y la tasa de ${formatPorcentaje(TASA_IVA, 0)} da ${formatMoneda(ivaDeLaTasa, moneda)}.`
          : undefined,
      ],
      [
        "EMISOR_SIN_ALTA",
        recibida && !conAlta(factura)
          ? `${factura.nombreEmisor} no está dado de alta como proveedor.`
          : undefined,
      ],
      [
        "SIN_REGISTRAR",
        recibida && factura.estado === "NUEVA" && dias > DIAS_SIN_REGISTRAR
          ? `Se emitió hace ${formatCantidad(dias, "día", "días")} y sigue sin registrarse.`
          : undefined,
      ],
    ];
  };

  const anomalias = vigentes(facturas)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .flatMap((factura) =>
      detallesDe(factura).flatMap(([regla, detalle]): AnomaliaDeCfdi[] =>
        detalle === undefined
          ? []
          : [
              {
                facturaId: factura.id,
                folio: factura.folio,
                uuid: factura.uuid,
                regla,
                severidad: REGLAS_DE_ANOMALIA[regla].severidad,
                detalle,
              },
            ],
      ),
    );
  return SEVERIDADES.flatMap((severidad) =>
    anomalias.filter((anomalia) => anomalia.severidad === severidad),
  );
}

export interface ResumenFiscal {
  /** CFDI del mes en cualquier moneda, sin los descartados. */
  cfdi: number;
  /** Los que están en dólares: se cuentan aparte, no entran en ningún importe. */
  enDolares: number;
  emitido: number;
  recibido: number;
  ivaTrasladado: number;
  ivaAcreditable: number;
  /** Trasladado menos acreditable; negativo es a favor. */
  ivaPorPagar: number;
}

function delMes(facturas: readonly FacturaSat[], hoy: FechaISO): FacturaSat[] {
  return vigentes(facturas).filter((factura) => mesDe(factura.fecha) === mesDe(hoy));
}

/** Lo emitido, lo recibido y el IVA estimado del mes en curso, en pesos. */
export function resumenFiscalDelMes(
  facturas: readonly FacturaSat[],
  hoy: FechaISO,
): ResumenFiscal {
  const cfdi = delMes(facturas, hoy);
  const enPesos = cfdi.filter((factura) => factura.moneda === "MXN");
  const emitidos = enPesos.filter((factura) => factura.tipo === "EMITIDA");
  const recibidos = enPesos.filter((factura) => factura.tipo === "RECIBIDA");
  const ivaTrasladado = sumar(emitidos.map((factura) => factura.iva));
  const ivaAcreditable = sumar(
    recibidos
      .filter((factura) => factura.estado === "REGISTRADA")
      .map((factura) => factura.iva),
  );
  return {
    cfdi: cfdi.length,
    enDolares: cfdi.length - enPesos.length,
    emitido: sumar(emitidos.map((factura) => factura.total)),
    recibido: sumar(recibidos.map((factura) => factura.total)),
    ivaTrasladado,
    ivaAcreditable,
    ivaPorPagar: sumar([ivaTrasladado, -ivaAcreditable]),
  };
}

/** Cómo se llama el saldo de IVA según su signo. */
export function etiquetaDeIva(ivaPorPagar: number): string {
  return ivaPorPagar < 0 ? "IVA estimado a favor" : "IVA estimado por pagar";
}

export interface ProveedorPrincipal {
  rfc: string;
  nombre: string;
  total: number;
  cfdi: number;
}

/** Los emisores de las recibidas del mes en pesos, por RFC, de mayor a menor total. */
export function principalesProveedores(
  facturas: readonly FacturaSat[],
  hoy: FechaISO,
): ProveedorPrincipal[] {
  const porRfc = new Map<string, ProveedorPrincipal>();
  for (const factura of delMes(facturas, hoy)) {
    if (factura.tipo !== "RECIBIDA" || factura.moneda !== "MXN") continue;
    const rfc = normalizarRfc(factura.rfcEmisor);
    const previo = porRfc.get(rfc);
    porRfc.set(rfc, {
      rfc,
      nombre: previo?.nombre ?? factura.nombreEmisor,
      total: sumar([previo?.total ?? 0, factura.total]),
      cfdi: (previo?.cfdi ?? 0) + 1,
    });
  }
  return [...porRfc.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, MAXIMO_DE_PROVEEDORES);
}
