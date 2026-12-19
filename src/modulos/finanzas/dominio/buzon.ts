import type { TonoChip } from "@/components/shared";
import type { Categoria, Cliente, Proveedor } from "@/modulos/catalogos";
import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { normalizarRfc } from "@/nucleo/rfc";
import type { DatosNuevos, FechaISO } from "@/nucleo/tipos";

import type {
  CuentaPorPagar,
  EstadoFacturaSat,
  FacturaSat,
  TipoFacturaSat,
} from "./tipos";

export const ETIQUETA_ESTADO_FACTURA_SAT: Record<EstadoFacturaSat, string> = {
  NUEVA: "Nueva",
  REGISTRADA: "Registrada",
  DESCARTADA: "Descartada",
};

export const TONO_ESTADO_FACTURA_SAT: Record<EstadoFacturaSat, TonoChip> = {
  NUEVA: "morado",
  REGISTRADA: "verde",
  DESCARTADA: "neutro",
};

export const ETIQUETA_TIPO_FACTURA_SAT: Record<TipoFacturaSat, string> = {
  RECIBIDA: "Recibida",
  EMITIDA: "Emitida",
};

/** Serie del folio según el tipo (decisión 12). */
export const SERIE_FACTURA_SAT: Record<TipoFacturaSat, string> = {
  RECIBIDA: "R",
  EMITIDA: "B",
};

/** Lo que una factura necesita saber de la empresa que consulta el buzón. */
export type EmpresaBuzon = { rfc: string; razonSocial: string };

/** Factura nueva, aún sin id: la crea el repositorio o la semilla. */
export type FacturaGenerada = DatosNuevos<FacturaSat>;

const SEMILLA_BUZON = 2026_03_06;

/** Mínimo y máximo de facturas que trae una sincronización. */
export const MINIMO_POR_SINCRONIZACION = 3;
export const MAXIMO_POR_SINCRONIZACION = 8;

/** Días hacia atrás que cubre una sincronización (hoy incluido). */
export const DIAS_POR_SINCRONIZACION = 5;

/**
 * Emisores que no están en el catálogo: dan el caso de "da de alta al
 * proveedor". Se descartan los que choquen con un RFC del catálogo.
 */
const EMISORES_SIN_ALTA: readonly { rfc: string; nombre: string }[] = [
  { rfc: "FLQ180412KZ7", nombre: "Ferretería La Quinta, S.A. de C.V." },
  { rfc: "TXN210830JW4", nombre: "Transportes del Norte Xalapa, S.A. de C.V." },
  { rfc: "SEV190227QM2", nombre: "Servicios Eléctricos Vega, S.A. de C.V." },
];

const CONCEPTOS_RECIBIDA: readonly string[] = [
  "Suministro de materiales de construcción",
  "Renta de maquinaria pesada",
  "Flete de materiales a obra",
  "Acero de refuerzo y alambrón",
  "Concreto premezclado",
  "Herramienta y consumibles",
  "Subcontrato de instalaciones eléctricas",
  "Mantenimiento de equipo",
];

const CONCEPTOS_EMITIDA: readonly string[] = [
  "Estimación de obra",
  "Servicio de mantenimiento",
  "Venta de materiales",
  "Anticipo de obra",
  "Obra civil complementaria",
];

function hex(prng: Prng, digitos: number): string {
  return Array.from({ length: digitos }, () => prng.entero(0, 15).toString(16)).join("");
}

/** UUID con la forma de un folio fiscal (versión 4), en mayúsculas. */
export function uuidFicticio(prng: Prng): string {
  const variante = (8 + prng.entero(0, 3)).toString(16);
  return `${hex(prng, 8)}-${hex(prng, 4)}-4${hex(prng, 3)}-${variante}${hex(prng, 3)}-${hex(prng, 12)}`.toUpperCase();
}

function importeAleatorio(prng: Prng, minimo: number, maximo: number): number {
  return redondearCentavos(prng.entero(minimo * 100, maximo * 100) / 100);
}

/**
 * Lo que trae una sincronización (decisión 6): entre 3 y 8 facturas nuevas,
 * deterministas respecto a cuántas hay ya, fechadas en los últimos 5 días.
 * Siempre trae al menos una recibida de un proveedor activo del catálogo;
 * las demás son recibidas (a veces de un RFC sin alta) o emitidas a clientes
 * activos. Los folios siguen la serie `R` o `B` y no repiten los existentes.
 */
export function generarFacturas(
  existentes: readonly Pick<FacturaSat, "uuid" | "folio">[],
  proveedores: readonly Proveedor[],
  clientes: readonly Cliente[],
  empresa: EmpresaBuzon,
  hoy: FechaISO,
): FacturaGenerada[] {
  const prng = crearPrng(SEMILLA_BUZON + existentes.length * 7919);
  const proveedoresActivos = proveedores.filter((proveedor) => proveedor.activo);
  const clientesActivos = clientes.filter((cliente) => cliente.activo);
  if (proveedoresActivos.length === 0) {
    return [];
  }
  const rfcsDelCatalogo = new Set(
    [...proveedores, ...clientes].map((tercero) => normalizarRfc(tercero.rfc)),
  );
  const sinAlta = EMISORES_SIN_ALTA.filter(
    (emisor) => !rfcsDelCatalogo.has(normalizarRfc(emisor.rfc)),
  );

  const uuids = new Set(existentes.map((factura) => factura.uuid));
  const folios = existentes.map((factura) => factura.folio);
  const cantidad = prng.entero(MINIMO_POR_SINCRONIZACION, MAXIMO_POR_SINCRONIZACION);
  const generadas: FacturaGenerada[] = [];

  for (let i = 0; i < cantidad; i++) {
    const tipo: TipoFacturaSat =
      i === 0 || clientesActivos.length === 0 || prng.prob(0.6) ? "RECIBIDA" : "EMITIDA";
    const fecha = sumarDias(hoy, -prng.entero(0, DIAS_POR_SINCRONIZACION - 1));
    const serie = SERIE_FACTURA_SAT[tipo];
    const folio = siguienteFolio(serie, folios, Number(fecha.slice(0, 4)));
    folios.push(folio);

    let uuid = uuidFicticio(prng);
    while (uuids.has(uuid)) {
      uuid = uuidFicticio(prng);
    }
    uuids.add(uuid);

    const subtotal =
      tipo === "RECIBIDA"
        ? importeAleatorio(prng, 2_500, 180_000)
        : importeAleatorio(prng, 15_000, 450_000);
    const iva = redondearCentavos(subtotal * TASA_IVA);
    const comun = {
      tipo,
      uuid,
      serie,
      folio,
      fecha,
      subtotal,
      iva,
      total: redondearCentavos(subtotal + iva),
      moneda: "MXN" as const,
      estado: "NUEVA" as const,
    };

    if (tipo === "RECIBIDA") {
      const emisor =
        i > 0 && sinAlta.length > 0 && prng.prob(0.2)
          ? prng.elegir(sinAlta)
          : prng.elegir(proveedoresActivos);
      generadas.push({
        ...comun,
        rfcEmisor: normalizarRfc(emisor.rfc),
        nombreEmisor: emisor.nombre,
        rfcReceptor: normalizarRfc(empresa.rfc),
        nombreReceptor: empresa.razonSocial,
        concepto: prng.elegir(CONCEPTOS_RECIBIDA),
      });
    } else {
      const receptor = prng.elegir(clientesActivos);
      generadas.push({
        ...comun,
        rfcEmisor: normalizarRfc(empresa.rfc),
        nombreEmisor: empresa.razonSocial,
        rfcReceptor: normalizarRfc(receptor.rfc),
        nombreReceptor: receptor.nombre,
        concepto: prng.elegir(CONCEPTOS_EMITIDA),
      });
    }
  }
  return generadas;
}

/**
 * El tercero de la factura en el catálogo, por RFC normalizado: el proveedor
 * emisor de una recibida o el cliente receptor de una emitida.
 */
export function terceroDeFactura(
  factura: Pick<FacturaSat, "tipo" | "rfcEmisor" | "rfcReceptor">,
  proveedores: readonly Proveedor[],
  clientes: readonly Cliente[],
): Proveedor | Cliente | undefined {
  if (factura.tipo === "RECIBIDA") {
    const rfc = normalizarRfc(factura.rfcEmisor);
    return proveedores.find((proveedor) => normalizarRfc(proveedor.rfc) === rfc);
  }
  const rfc = normalizarRfc(factura.rfcReceptor);
  return clientes.find((cliente) => normalizarRfc(cliente.rfc) === rfc);
}

/** Solo una factura nueva se registra o se descarta. */
export function puedeRegistrarse(factura: Pick<FacturaSat, "estado">): boolean {
  return factura.estado === "NUEVA";
}

/**
 * Categoría de egreso que se sugiere al registrar una factura recibida: la de
 * la cuenta por pagar más reciente del proveedor (por emisión y luego por
 * creación), sin contar canceladas ni cuentas sin categoría, y solo si la
 * categoría es de egreso y está activa. Sin historial no sugiere nada.
 */
export function categoriaSugerida(
  proveedorId: string,
  cuentasPorPagar: readonly Pick<
    CuentaPorPagar,
    "proveedorId" | "cancelada" | "categoriaId" | "fechaEmision" | "creadoEn"
  >[],
  categorias: readonly Pick<Categoria, "id" | "tipo" | "activa">[],
): string | undefined {
  const validas = new Set(
    categorias.filter((c) => c.tipo === "EGRESO" && c.activa).map((c) => c.id),
  );
  const candidatas = cuentasPorPagar
    .filter(
      (cuenta) =>
        cuenta.proveedorId === proveedorId &&
        !cuenta.cancelada &&
        cuenta.categoriaId !== undefined &&
        validas.has(cuenta.categoriaId),
    )
    .sort(
      (a, b) =>
        b.fechaEmision.localeCompare(a.fechaEmision) ||
        b.creadoEn.localeCompare(a.creadoEn),
    );
  return candidatas[0]?.categoriaId;
}
