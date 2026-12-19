import {
  semillaCategorias,
  semillaClientes,
  semillaProveedores,
  type Categoria,
  type ClasificacionGasto,
  type Cliente,
  type Proveedor,
} from "@/modulos/catalogos";
import { semillaProyectos, type Proyecto } from "@/modulos/proyectos";
import { TASA_IVA, redondearCentavos, sumar } from "@/nucleo/dinero";
import { diasEntre, inicioDeMes, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, type Prng } from "@/nucleo/prng";
import {
  IDS_SUCURSALES_DEMO,
  semillaEmpresas,
  semillaUsuarios,
} from "@/nucleo/sesion/semilla";
import type { FechaISO, Moneda, MomentoISO } from "@/nucleo/tipos";

import { saldoMinimo } from "../dominio/bancos";
import { generarFacturas, terceroDeFactura } from "../dominio/buzon";
import { vencimientoSugerido } from "../dominio/cuentas";
import type {
  CuentaBancaria,
  CuentaBase,
  CuentaPorCobrar,
  CuentaPorPagar,
  FacturaSat,
  MetodoPago,
  MovimientoBancario,
  Pago,
  ResultadoSeguimiento,
  Seguimiento,
  TipoSeguimiento,
} from "../dominio/tipos";

/*
 * Semilla de finanzas: pura y determinista (decisión 10). Se arma completa de
 * una vez porque las colecciones se enlazan entre sí: primero el buzón, luego
 * las cuentas, de ahí los pagos (que explican `pagado` y `saldo`), los
 * movimientos de los pagos con banco, el saldo inicial de cada banco y, al
 * final, los seguimientos de cobranza. Catálogos, proyectos, empresa y
 * usuarios salen de sus semillas, sin leer repositorios.
 */

const SEMILLA_FINANZAS = 2026_03_01;

const [SUCURSAL_MATRIZ, SUCURSAL_GUADALAJARA] = IDS_SUCURSALES_DEMO;

/** Estado al que se lleva cada cuenta sembrada; el real lo deriva `estadoDeCuenta`. */
type Objetivo = "PAGADA" | "PARCIAL" | "PENDIENTE" | "VENCIDA" | "CANCELADA";

/** Serie de folio de la cuenta; `null` si el folio ya viene dado (las del buzón). */
type SerieFolio = "A" | "M" | "P" | "FP";

interface Borrador<T extends CuentaBase> {
  cuenta: T;
  objetivo: Objetivo;
  dosAbonos: boolean;
  serie: SerieFolio | null;
}

const TOTAL_POR_COBRAR = 120;
const VENTAS_POR_COBRAR = 60;
const LIGADAS_POR_COBRAR = 40;
const TOTAL_POR_PAGAR = 140;
const ORDENES_POR_PAGAR = 30;
const LIGADAS_POR_PAGAR = 70;
const CANCELADAS_POR_COLECCION = 3;
/** Pagadas con dos abonos en cada colección (20 en total). */
const PAGADAS_CON_DOS_ABONOS = 10;
const SEGUIMIENTOS = 25;
const MOVIMIENTOS_MANUALES = 15;
/** Las ventas se emiten dentro de los últimos cuatro meses (con margen). */
const DIAS_VENTAS = 115;

/** Rango de subtotal (mínimo y máximo, en pesos). */
type Rango = readonly [minimo: number, maximo: number];

/*
 * Subtotal de cada cuenta por cobrar según el estado al que se lleva. La
 * escala sigue a la venta de los libros (unos 3.2 M al mes entre las dos
 * sucursales) y lo cobrado pesa más que lo abierto, para que la cartera quede
 * entre 40 y 65 días de venta y el vencido en 20% del saldo o menos (decisión
 * 20 del sub-plan 07). El estado se conoce antes de sortear el importe, así
 * que cambiar un rango no cambia el número de sorteos.
 */
const IMPORTES_VENTA: Readonly<Record<Objetivo, Rango>> = {
  PAGADA: [15_000, 120_000],
  PARCIAL: [20_000, 150_000],
  PENDIENTE: [15_000, 140_000],
  VENCIDA: [3_000, 25_000],
  CANCELADA: [8_000, 120_000],
};

const IMPORTES_PROYECTO: Readonly<Record<Objetivo, Rango>> = {
  PAGADA: [90_000, 450_000],
  PARCIAL: [80_000, 380_000],
  PENDIENTE: [60_000, 330_000],
  VENCIDA: [10_000, 55_000],
  CANCELADA: [60_000, 300_000],
};

const IMPORTES_SUELTOS: Readonly<Record<Objetivo, Rango>> = {
  PAGADA: [5_000, 80_000],
  PARCIAL: [3_000, 40_000],
  PENDIENTE: [3_000, 40_000],
  VENCIDA: [2_000, 20_000],
  CANCELADA: [5_000, 80_000],
};

/** Los cobros en dólares conservan su escala: no entran en la cartera en pesos. */
const IMPORTE_SUELTO_USD: Rango = [1_500, 40_000];

const TOTAL_FACTURAS_BUZON = 18;
const RONDAS_BUZON: readonly number[] = [-38, -27, -18, -10, -4, 0];
const REGISTRADAS_RECIBIDAS = 4;
const REGISTRADAS_EMITIDAS = 2;
const DESCARTADAS = 2;

const CONCEPTOS_VENTA: readonly string[] = [
  "Venta de materiales eléctricos",
  "Venta de acero de refuerzo",
  "Venta de block y cemento",
  "Suministro de tubería hidráulica",
  "Venta de herrajes y accesorios",
  "Venta de equipo de iluminación",
];

const CONCEPTOS_COBRO_PROYECTO: readonly string[] = [
  "Estimación de obra",
  "Anticipo de obra",
  "Finiquito de etapa",
  "Obra adicional",
];

const CONCEPTOS_COBRO_SUELTO: readonly string[] = [
  "Servicio de mantenimiento preventivo",
  "Reparación de instalaciones",
  "Renta de equipo",
  "Asesoría técnica de obra",
  "Impermeabilización de azotea",
];

const CONCEPTOS_PAGO: Record<ClasificacionGasto, readonly string[]> = {
  MATERIALES: [
    "Suministro de concreto premezclado",
    "Acero de refuerzo",
    "Block y mortero",
    "Material eléctrico",
    "Tubería y conexiones",
  ],
  MANO_DE_OBRA: [
    "Subcontrato de cimentación",
    "Subcontrato de albañilería",
    "Instalación eléctrica",
    "Acabados y pintura",
  ],
  OTROS: [
    "Renta de maquinaria",
    "Flete de materiales",
    "Gastos de oficina de obra",
    "Servicio de vigilancia",
  ],
};

const CONCEPTOS_ORDEN: readonly string[] = [
  "Materiales de la orden de compra",
  "Suministro de acero según orden de compra",
  "Cemento y agregados según orden de compra",
  "Herramienta y consumibles según orden de compra",
];

const NOTAS_SEGUIMIENTO: Record<ResultadoSeguimiento, readonly string[]> = {
  CONTACTADO: [
    "Confirmó que recibió la factura; está en revisión con su área de pagos.",
    "Contestó el contador; pide la orden de compra firmada para liberar el pago.",
  ],
  NO_CONTACTADO: [
    "No contestó; se dejó recado con recepción.",
    "El correo de cobranza rebotó; hay que actualizar el contacto.",
  ],
  PROMESA_DE_PAGO: [
    "Se compromete a pagar en su próxima corrida de pagos.",
    "Promete transferir el saldo la próxima semana.",
  ],
  EN_DISPUTA: [
    "Reclama diferencias en los volúmenes de la estimación.",
    "Pide revisar el material dañado antes de pagar.",
  ],
  OTRO: [
    "Se envió el estado de cuenta actualizado.",
    "Se reenviaron el XML y el PDF de la factura.",
  ],
};

const TIPOS_SEGUIMIENTO_SEMILLA: readonly TipoSeguimiento[] = [
  "LLAMADA",
  "LLAMADA",
  "CORREO",
  "WHATSAPP",
  "VISITA",
];

const RESULTADOS_SEMILLA: readonly ResultadoSeguimiento[] = [
  "CONTACTADO",
  "NO_CONTACTADO",
  "PROMESA_DE_PAGO",
  "PROMESA_DE_PAGO",
  "EN_DISPUTA",
  "OTRO",
];

interface DefinicionBanco {
  sucursalId: string;
  banco: string;
  alias: string;
  terminacion: string;
  moneda: Moneda;
  /** Colchón sobre el saldo mínimo que dejan los movimientos. */
  base: number;
}

/** Al menos una cuenta MXN activa por sucursal y una en USD (decisión 10). */
const BANCOS: readonly DefinicionBanco[] = [
  {
    sucursalId: SUCURSAL_MATRIZ,
    banco: "BBVA",
    alias: "Operación Monterrey",
    terminacion: "4821",
    moneda: "MXN",
    base: 850_000,
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    banco: "Banorte",
    alias: "Proveedores Monterrey",
    terminacion: "1937",
    moneda: "MXN",
    base: 420_000,
  },
  {
    sucursalId: SUCURSAL_GUADALAJARA,
    banco: "Santander",
    alias: "Operación Guadalajara",
    terminacion: "6610",
    moneda: "MXN",
    base: 600_000,
  },
  {
    sucursalId: SUCURSAL_MATRIZ,
    banco: "BBVA",
    alias: "Dólares",
    terminacion: "0375",
    moneda: "USD",
    base: 25_000,
  },
];

/* ------------------------------------------------------------------ utilidades */

function idDe(prefijo: string, indice: number): string {
  return `${prefijo}-${String(indice + 1).padStart(4, "0")}`;
}

function momento(fecha: FechaISO, hora = "10:00:00"): MomentoISO {
  return `${fecha}T${hora}`;
}

/** Fecha al azar entre `desde` y `hasta` (ambas incluidas); si se cruzan, `hasta`. */
function fechaEntre(prng: Prng, desde: FechaISO, hasta: FechaISO): FechaISO {
  const dias = diasEntre(desde, hasta);
  return dias <= 0 ? hasta : sumarDias(desde, prng.entero(0, dias));
}

function minFecha(a: FechaISO, b: FechaISO): FechaISO {
  return a < b ? a : b;
}

function importe(prng: Prng, minimo: number, maximo: number): number {
  return redondearCentavos(prng.entero(minimo * 100, maximo * 100) / 100);
}

function importeEn(prng: Prng, [minimo, maximo]: Rango): number {
  return importe(prng, minimo, maximo);
}

/** Una parte del total, entre los porcentajes dados, siempre mayor que cero y menor que el total. */
function parteDe(prng: Prng, total: number, minimo: number, maximo: number): number {
  const parte = redondearCentavos((total * prng.entero(minimo, maximo)) / 100);
  return Math.min(Math.max(parte, 0.01), redondearCentavos(total - 0.01));
}

function ivaDe(subtotal: number): number {
  return redondearCentavos(subtotal * TASA_IVA);
}

function categoriaPorNombre(categorias: readonly Categoria[], nombre: string): Categoria {
  const categoria = categorias.find((c) => c.nombre === nombre);
  if (!categoria) {
    throw new Error(`La semilla de catálogos no trae la categoría «${nombre}».`);
  }
  return categoria;
}

/** Cerca de 45% pagadas, 20% parciales, 15% vencidas y el resto pendientes, barajadas. */
function repartoObjetivos(prng: Prng, cantidad: number): Objetivo[] {
  const pagadas = Math.round(cantidad * 0.45);
  const parciales = Math.round(cantidad * 0.2);
  const vencidas = Math.round(cantidad * 0.15);
  const pendientes = cantidad - pagadas - parciales - vencidas;
  return prng.barajar([
    ...Array<Objetivo>(pagadas).fill("PAGADA"),
    ...Array<Objetivo>(parciales).fill("PARCIAL"),
    ...Array<Objetivo>(vencidas).fill("VENCIDA"),
    ...Array<Objetivo>(pendientes).fill("PENDIENTE"),
  ]);
}

/**
 * Emisión y vencimiento coherentes con el estado buscado: una vencida ya pasó
 * su vencimiento; una pendiente o parcial vence hoy o después. `maxAtras`
 * acota qué tan vieja puede ser la emisión.
 */
function fechasSegunObjetivo(
  objetivo: Objetivo,
  prng: Prng,
  hoy: FechaISO,
  maxAtras: number,
): { emision: FechaISO; vencimiento: FechaISO } {
  if (objetivo === "VENCIDA") {
    const plazo = prng.elegir([15, 30]);
    const atraso = prng.entero(3, Math.max(5, maxAtras - plazo));
    const vencimiento = sumarDias(hoy, -atraso);
    return { emision: sumarDias(vencimiento, -plazo), vencimiento };
  }
  if (objetivo === "PAGADA" || objetivo === "CANCELADA") {
    const emision = sumarDias(hoy, -prng.entero(10, maxAtras));
    return { emision, vencimiento: sumarDias(emision, prng.elegir([15, 30, 45, 60])) };
  }
  const emision = sumarDias(hoy, -prng.entero(0, 40));
  const transcurridos = diasEntre(emision, hoy);
  const plazo = Math.max(prng.elegir([30, 45, 60]), transcurridos + prng.entero(0, 20));
  return { emision, vencimiento: sumarDias(emision, plazo) };
}

/* ------------------------------------------------------------------ buzón */

interface FacturaRegistrada {
  factura: FacturaSat;
  terceroId: string;
  diasCredito: number;
}

/**
 * 18 facturas de seis sincronizaciones pasadas: 10 nuevas, 6 registradas (4
 * recibidas y 2 emitidas, de terceros activos del catálogo) y 2 descartadas.
 * Las registradas apuntan a las cuentas que se siembran con origen
 * `BUZON_SAT`. Las emitidas registradas son las más antiguas; las 4 recibidas
 * registradas llegan en una sincronización del mes en curso (sub-plan 09 del
 * catálogo 88, decisión 7): así la contabilidad automática tiene CFDI que
 * sugerir como pólizas por confirmar en una demo recién sembrada.
 */
function sembrarBuzon(
  hoy: FechaISO,
  proveedores: readonly Proveedor[],
  clientes: readonly Cliente[],
  idsCuentas: { recibidas: readonly string[]; emitidas: readonly string[] },
): {
  facturas: FacturaSat[];
  recibidas: FacturaRegistrada[];
  emitidas: FacturaRegistrada[];
} {
  const empresa = semillaEmpresas(hoy)[0];
  const generadas: FacturaSat[] = [];
  for (const desfase of RONDAS_BUZON) {
    const fechaRonda = sumarDias(hoy, desfase);
    const creadoEn = momento(fechaRonda, "09:15:00");
    for (const nueva of generarFacturas(
      generadas,
      proveedores,
      clientes,
      empresa,
      fechaRonda,
    )) {
      if (generadas.length < TOTAL_FACTURAS_BUZON) {
        generadas.push({
          ...nueva,
          id: idDe("fsat", generadas.length),
          creadoEn,
          actualizadoEn: creadoEn,
        });
      }
    }
  }

  const recibidas: FacturaRegistrada[] = [];
  const emitidas: FacturaRegistrada[] = [];
  for (const factura of generadas) {
    const tercero = terceroDeFactura(factura, proveedores, clientes);
    if (!tercero?.activo) continue;
    const destino = factura.tipo === "RECIBIDA" ? recibidas : emitidas;
    const ids = factura.tipo === "RECIBIDA" ? idsCuentas.recibidas : idsCuentas.emitidas;
    if (destino.length < ids.length) {
      destino.push({
        factura: { ...factura, estado: "REGISTRADA", cuentaId: ids[destino.length] },
        terceroId: tercero.id,
        diasCredito: tercero.diasCredito,
      });
    }
  }
  const delMes = recibidas.map((registrada) => ({
    ...registrada,
    factura: alMesEnCurso(registrada.factura, hoy),
  }));
  const registradas = new Map(
    [...delMes, ...emitidas].map(({ factura }) => [factura.id, factura]),
  );
  const descartadas = new Set(
    generadas
      .filter(
        (factura) =>
          !registradas.has(factura.id) &&
          terceroDeFactura(factura, proveedores, clientes) !== undefined,
      )
      .slice(0, DESCARTADAS)
      .map((factura) => factura.id),
  );
  if (
    generadas.length !== TOTAL_FACTURAS_BUZON ||
    recibidas.length !== idsCuentas.recibidas.length ||
    emitidas.length !== idsCuentas.emitidas.length ||
    descartadas.size !== DESCARTADAS
  ) {
    throw new Error("La semilla del buzón SAT no alcanzó las facturas que se esperan.");
  }
  const facturas = generadas.map(
    (factura): FacturaSat =>
      registradas.get(factura.id) ??
      (descartadas.has(factura.id) ? { ...factura, estado: "DESCARTADA" } : factura),
  );
  return { facturas, recibidas: delMes, emitidas };
}

/**
 * Lleva una factura registrada a la sincronización del mes en curso, que es
 * hoy: conserva cuántos días antes de su sincronización se emitió, sin salir
 * del mes. Una factura nunca lleva fecha posterior a su sincronización.
 */
function alMesEnCurso(factura: FacturaSat, hoy: FechaISO): FacturaSat {
  const antes = diasEntre(factura.fecha, factura.creadoEn.slice(0, 10));
  const fecha = sumarDias(hoy, -antes);
  const sincronizada = momento(hoy, "09:15:00");
  return {
    ...factura,
    fecha: fecha < inicioDeMes(hoy) ? inicioDeMes(hoy) : fecha,
    creadoEn: sincronizada,
    actualizadoEn: sincronizada,
  };
}

/* ------------------------------------------------------------------ cuentas */

interface Referencias {
  hoy: FechaISO;
  prng: Prng;
  clientes: readonly Cliente[];
  proveedores: readonly Proveedor[];
  contratistas: readonly Proveedor[];
  noContratistas: readonly Proveedor[];
  categorias: readonly Categoria[];
  proyectos: readonly Proyecto[];
  sucursalDeUsuario: ReadonlyMap<string, string>;
}

/** Días hacia atrás que admite una cuenta de un proyecto: no antes de su inicio. */
function maxAtrasDeProyecto(proyecto: Proyecto, hoy: FechaISO): number {
  return Math.max(45, Math.min(240, diasEntre(proyecto.fechaInicio, hoy)));
}

function baseDeCuenta(
  id: string,
  sucursalId: string,
  emision: FechaISO,
  vencimiento: FechaISO | undefined,
  subtotal: number,
  iva: number,
  moneda: Moneda,
  cancelada: boolean,
): Omit<CuentaBase, "folio" | "descripcion" | "origen"> {
  const total = redondearCentavos(subtotal + iva);
  return {
    id,
    sucursalId,
    fechaEmision: emision,
    ...(vencimiento === undefined ? {} : { fechaVencimiento: vencimiento }),
    subtotal,
    iva,
    total,
    pagado: 0,
    saldo: total,
    moneda,
    cancelada,
    creadoEn: momento(emision),
    actualizadoEn: momento(emision),
  };
}

function borradoresPorCobrar(
  ref: Referencias,
  emitidas: readonly FacturaRegistrada[],
): Borrador<CuentaPorCobrar>[] {
  const { prng, hoy } = ref;
  const ventaMateriales = categoriaPorNombre(ref.categorias, "Venta de materiales");
  const ventaObra = categoriaPorNombre(ref.categorias, "Venta de obra");
  const ingresosSueltos = [
    categoriaPorNombre(ref.categorias, "Servicios de mantenimiento"),
    categoriaPorNombre(ref.categorias, "Otros ingresos"),
  ];
  const conVendedor = ref.clientes.filter(
    (cliente) =>
      cliente.vendedorId !== undefined && ref.sucursalDeUsuario.has(cliente.vendedorId),
  );

  const sueltasDesde = VENTAS_POR_COBRAR + LIGADAS_POR_COBRAR;
  const indicesBuzon = emitidas.map((_, i) => sueltasDesde + i);
  const usdDesde = sueltasDesde + emitidas.length;
  const indicesUsd = new Set([0, 1, 2, 3, 4].map((i) => usdDesde + i));
  const sinVencimientoDesde = usdDesde + indicesUsd.size;
  const indicesSinVencimiento = new Set([0, 1, 2].map((i) => sinVencimientoDesde + i));
  const canceladasDesde = TOTAL_POR_COBRAR - CANCELADAS_POR_COLECCION;

  const genericas =
    TOTAL_POR_COBRAR -
    CANCELADAS_POR_COLECCION -
    emitidas.length -
    indicesSinVencimiento.size;
  const objetivos = repartoObjetivos(prng, genericas);
  let siguienteObjetivo = 0;
  const tomarObjetivo = (): Objetivo => objetivos[siguienteObjetivo++];

  const borradores: Borrador<CuentaPorCobrar>[] = [];
  for (let i = 0; i < TOTAL_POR_COBRAR; i++) {
    const id = idDe("cxc", i);

    if (i < VENTAS_POR_COBRAR) {
      const cliente = prng.elegir(conVendedor);
      const objetivo = tomarObjetivo();
      const { emision, vencimiento } = fechasSegunObjetivo(
        objetivo,
        prng,
        hoy,
        DIAS_VENTAS,
      );
      const subtotal = importeEn(prng, IMPORTES_VENTA[objetivo]);
      borradores.push({
        cuenta: {
          ...baseDeCuenta(
            id,
            ref.sucursalDeUsuario.get(cliente.vendedorId ?? "") ?? SUCURSAL_MATRIZ,
            emision,
            vencimiento,
            subtotal,
            ivaDe(subtotal),
            "MXN",
            false,
          ),
          folio: "",
          descripcion: prng.elegir(CONCEPTOS_VENTA),
          origen: "FACTURA_VENTA",
          origenId: `fac-${id}`,
          categoriaId: ventaMateriales.id,
          clienteId: cliente.id,
        },
        objetivo,
        dosAbonos: false,
        serie: "A",
      });
      continue;
    }

    if (i < sueltasDesde) {
      const proyecto = ref.proyectos[(i - VENTAS_POR_COBRAR) % ref.proyectos.length];
      const objetivo = tomarObjetivo();
      const { emision, vencimiento } = fechasSegunObjetivo(
        objetivo,
        prng,
        hoy,
        maxAtrasDeProyecto(proyecto, hoy),
      );
      const subtotal = importeEn(prng, IMPORTES_PROYECTO[objetivo]);
      borradores.push({
        cuenta: {
          ...baseDeCuenta(
            id,
            proyecto.sucursalId,
            emision,
            vencimiento,
            subtotal,
            ivaDe(subtotal),
            "MXN",
            false,
          ),
          folio: "",
          descripcion: `${prng.elegir(CONCEPTOS_COBRO_PROYECTO)} · ${proyecto.nombre}`,
          origen: "MANUAL",
          proyectoId: proyecto.id,
          categoriaId: ventaObra.id,
          clienteId: proyecto.clienteId,
        },
        objetivo,
        dosAbonos: false,
        serie: "M",
      });
      continue;
    }

    const indiceBuzon = indicesBuzon.indexOf(i);
    if (indiceBuzon >= 0) {
      const { factura, terceroId, diasCredito } = emitidas[indiceBuzon];
      const objetivo = prng.elegir<Objetivo>(["PENDIENTE", "PARCIAL", "PAGADA"]);
      const registro = minFecha(hoy, sumarDias(factura.creadoEn.slice(0, 10), 1));
      const cliente = ref.clientes.find((c) => c.id === terceroId);
      borradores.push({
        cuenta: {
          ...baseDeCuenta(
            id,
            ref.sucursalDeUsuario.get(cliente?.vendedorId ?? "") ?? SUCURSAL_MATRIZ,
            factura.fecha,
            vencimientoSugerido(factura.fecha, diasCredito),
            factura.subtotal,
            factura.iva,
            factura.moneda,
            false,
          ),
          folio: factura.folio,
          descripcion: factura.concepto,
          origen: "BUZON_SAT",
          uuidFiscal: factura.uuid,
          origenId: factura.id,
          categoriaId: prng.elegir(ingresosSueltos).id,
          clienteId: terceroId,
          creadoEn: momento(registro, "11:30:00"),
          actualizadoEn: momento(registro, "11:30:00"),
        },
        objetivo,
        dosAbonos: false,
        serie: null,
      });
      continue;
    }

    const cancelada = i >= canceladasDesde;
    const sinVencimiento = indicesSinVencimiento.has(i);
    const usd = indicesUsd.has(i);
    const objetivo: Objetivo = cancelada
      ? "CANCELADA"
      : sinVencimiento
        ? "PENDIENTE"
        : tomarObjetivo();
    const cliente = prng.elegir(ref.clientes);
    const { emision, vencimiento } = fechasSegunObjetivo(objetivo, prng, hoy, 200);
    const subtotal = importeEn(
      prng,
      usd ? IMPORTE_SUELTO_USD : IMPORTES_SUELTOS[objetivo],
    );
    borradores.push({
      cuenta: {
        ...baseDeCuenta(
          id,
          usd ? SUCURSAL_MATRIZ : prng.elegir(IDS_SUCURSALES_DEMO),
          emision,
          sinVencimiento ? undefined : vencimiento,
          subtotal,
          ivaDe(subtotal),
          usd ? "USD" : "MXN",
          cancelada,
        ),
        folio: "",
        descripcion: prng.elegir(CONCEPTOS_COBRO_SUELTO),
        origen: "MANUAL",
        categoriaId: prng.elegir(ingresosSueltos).id,
        clienteId: cliente.id,
        ...(cancelada ? { notas: "Se canceló porque el cliente pidió refacturar." } : {}),
      },
      objetivo,
      dosAbonos: false,
      serie: "M",
    });
  }
  return borradores;
}

function clasificacionAlAzar(prng: Prng): ClasificacionGasto {
  const tirada = prng.siguiente();
  if (tirada < 0.5) return "MATERIALES";
  if (tirada < 0.85) return "MANO_DE_OBRA";
  return "OTROS";
}

function borradoresPorPagar(
  ref: Referencias,
  recibidas: readonly FacturaRegistrada[],
): Borrador<CuentaPorPagar>[] {
  const { prng, hoy } = ref;
  const egresos = ref.categorias.filter((categoria) => categoria.tipo === "EGRESO");
  const categoriasDe = (clasificacion: ClasificacionGasto) =>
    egresos.filter((categoria) => categoria.clasificacion === clasificacion);
  const proveedorPara = (clasificacion: ClasificacionGasto) =>
    prng.elegir(clasificacion === "MANO_DE_OBRA" ? ref.contratistas : ref.noContratistas);

  const sueltasDesde = ORDENES_POR_PAGAR + LIGADAS_POR_PAGAR;
  const indicesBuzon = recibidas.map((_, i) => sueltasDesde + i);
  const usdDesde = sueltasDesde + recibidas.length;
  const indicesUsd = new Set([0, 1, 2, 3, 4, 5, 6].map((i) => usdDesde + i));
  const sinVencimientoDesde = usdDesde + indicesUsd.size;
  const indicesSinVencimiento = new Set([0, 1].map((i) => sinVencimientoDesde + i));
  const canceladasDesde = TOTAL_POR_PAGAR - CANCELADAS_POR_COLECCION;

  const genericas =
    TOTAL_POR_PAGAR -
    CANCELADAS_POR_COLECCION -
    recibidas.length -
    indicesSinVencimiento.size;
  const objetivos = repartoObjetivos(prng, genericas);
  let siguienteObjetivo = 0;
  const tomarObjetivo = (): Objetivo => objetivos[siguienteObjetivo++];

  const borradores: Borrador<CuentaPorPagar>[] = [];
  for (let i = 0; i < TOTAL_POR_PAGAR; i++) {
    const id = idDe("cxp", i);

    if (i < ORDENES_POR_PAGAR) {
      const objetivo = tomarObjetivo();
      const { emision, vencimiento } = fechasSegunObjetivo(objetivo, prng, hoy, 200);
      const subtotal = importe(prng, 5_000, 250_000);
      borradores.push({
        cuenta: {
          ...baseDeCuenta(
            id,
            prng.elegir(IDS_SUCURSALES_DEMO),
            emision,
            vencimiento,
            subtotal,
            ivaDe(subtotal),
            "MXN",
            false,
          ),
          folio: "",
          descripcion: prng.elegir(CONCEPTOS_ORDEN),
          origen: "ORDEN_COMPRA",
          origenId: `oc-${id}`,
          categoriaId: prng.elegir(categoriasDe("MATERIALES")).id,
          clasificacion: "MATERIALES",
          proveedorId: proveedorPara("MATERIALES").id,
        },
        objetivo,
        dosAbonos: false,
        serie: "FP",
      });
      continue;
    }

    if (i < sueltasDesde) {
      const proyecto = ref.proyectos[(i - ORDENES_POR_PAGAR) % ref.proyectos.length];
      const clasificacion = clasificacionAlAzar(prng);
      const objetivo = tomarObjetivo();
      const { emision, vencimiento } = fechasSegunObjetivo(
        objetivo,
        prng,
        hoy,
        maxAtrasDeProyecto(proyecto, hoy),
      );
      const subtotal = importe(prng, 20_000, 900_000);
      borradores.push({
        cuenta: {
          ...baseDeCuenta(
            id,
            proyecto.sucursalId,
            emision,
            vencimiento,
            subtotal,
            ivaDe(subtotal),
            "MXN",
            false,
          ),
          folio: "",
          descripcion: `${prng.elegir(CONCEPTOS_PAGO[clasificacion])} · ${proyecto.nombre}`,
          origen: "MANUAL",
          proyectoId: proyecto.id,
          categoriaId: prng.elegir(categoriasDe(clasificacion)).id,
          clasificacion,
          proveedorId: proveedorPara(clasificacion).id,
        },
        objetivo,
        dosAbonos: false,
        serie: "P",
      });
      continue;
    }

    const indiceBuzon = indicesBuzon.indexOf(i);
    if (indiceBuzon >= 0) {
      const { factura, terceroId, diasCredito } = recibidas[indiceBuzon];
      const objetivo = prng.elegir<Objetivo>(["PENDIENTE", "PARCIAL", "PAGADA"]);
      const registro = minFecha(hoy, sumarDias(factura.creadoEn.slice(0, 10), 1));
      const categoria = prng.elegir(egresos);
      // Los CFDI recibidos se registran en la Matriz, la sucursal del Contador
      // demo (sub-plan 09 del catálogo 88). El sorteo de sucursal se conserva
      // para no mover la secuencia del resto de la semilla.
      prng.elegir(IDS_SUCURSALES_DEMO);
      borradores.push({
        cuenta: {
          ...baseDeCuenta(
            id,
            SUCURSAL_MATRIZ,
            factura.fecha,
            vencimientoSugerido(factura.fecha, diasCredito),
            factura.subtotal,
            factura.iva,
            factura.moneda,
            false,
          ),
          folio: factura.folio,
          descripcion: factura.concepto,
          origen: "BUZON_SAT",
          uuidFiscal: factura.uuid,
          origenId: factura.id,
          categoriaId: categoria.id,
          ...(categoria.clasificacion ? { clasificacion: categoria.clasificacion } : {}),
          proveedorId: terceroId,
          creadoEn: momento(registro, "11:30:00"),
          actualizadoEn: momento(registro, "11:30:00"),
        },
        objetivo,
        dosAbonos: false,
        serie: null,
      });
      continue;
    }

    const cancelada = i >= canceladasDesde;
    const sinVencimiento = indicesSinVencimiento.has(i);
    const usd = indicesUsd.has(i);
    const objetivo: Objetivo = cancelada
      ? "CANCELADA"
      : sinVencimiento
        ? "PENDIENTE"
        : tomarObjetivo();
    const categoria = prng.elegir(egresos);
    const clasificacion = categoria.clasificacion ?? "OTROS";
    const { emision, vencimiento } = fechasSegunObjetivo(objetivo, prng, hoy, 200);
    const subtotal = usd ? importe(prng, 800, 25_000) : importe(prng, 2_000, 120_000);
    borradores.push({
      cuenta: {
        ...baseDeCuenta(
          id,
          usd ? SUCURSAL_MATRIZ : prng.elegir(IDS_SUCURSALES_DEMO),
          emision,
          sinVencimiento ? undefined : vencimiento,
          subtotal,
          ivaDe(subtotal),
          usd ? "USD" : "MXN",
          cancelada,
        ),
        folio: "",
        descripcion: prng.elegir(CONCEPTOS_PAGO[clasificacion]),
        origen: "MANUAL",
        categoriaId: categoria.id,
        clasificacion,
        proveedorId: proveedorPara(clasificacion).id,
        ...(cancelada
          ? { notas: "Se canceló porque el proveedor emitió la factura con error." }
          : {}),
      },
      objetivo,
      dosAbonos: false,
      serie: "P",
    });
  }
  return borradores;
}

/** Las primeras pagadas de la colección van en dos abonos. */
function marcarDosAbonos<T extends CuentaBase>(borradores: Borrador<T>[]): Borrador<T>[] {
  let restantes = PAGADAS_CON_DOS_ABONOS;
  return borradores.map((borrador) => {
    if (borrador.objetivo === "PAGADA" && restantes > 0) {
      restantes -= 1;
      return { ...borrador, dosAbonos: true };
    }
    return borrador;
  });
}

/** Folios consecutivos por serie y año de emisión, en orden de emisión (decisión 12). */
function asignarFolios<T extends CuentaBase>(borradores: Borrador<T>[]): Borrador<T>[] {
  const folios = new Map<string, string>();
  const porSerie = new Map<SerieFolio, Borrador<T>[]>();
  for (const borrador of borradores) {
    if (borrador.serie !== null) {
      porSerie.set(borrador.serie, [...(porSerie.get(borrador.serie) ?? []), borrador]);
    }
  }
  for (const [serie, grupo] of porSerie) {
    const asignados: string[] = [];
    const ordenados = [...grupo].sort(
      (a, b) =>
        a.cuenta.fechaEmision.localeCompare(b.cuenta.fechaEmision) ||
        a.cuenta.id.localeCompare(b.cuenta.id),
    );
    for (const { cuenta } of ordenados) {
      const folio = siguienteFolio(
        serie,
        asignados,
        Number(cuenta.fechaEmision.slice(0, 4)),
      );
      asignados.push(folio);
      folios.set(cuenta.id, folio);
    }
  }
  return borradores.map((borrador) => ({
    ...borrador,
    cuenta: {
      ...borrador.cuenta,
      folio: folios.get(borrador.cuenta.id) ?? borrador.cuenta.folio,
    },
  }));
}

/* ------------------------------------------------------------------ pagos y bancos */

interface Abono {
  monto: number;
  fecha: FechaISO;
}

/** Abonos que explican el estado buscado; la cancelada y la pendiente no tienen. */
function abonosDe(prng: Prng, borrador: Borrador<CuentaBase>, hoy: FechaISO): Abono[] {
  const { cuenta, objetivo } = borrador;
  const emision = cuenta.fechaEmision;
  const limite = minFecha(hoy, sumarDias(cuenta.fechaVencimiento ?? hoy, 20));
  if (objetivo === "PAGADA") {
    if (!borrador.dosAbonos) {
      return [
        { monto: cuenta.total, fecha: fechaEntre(prng, sumarDias(emision, 1), limite) },
      ];
    }
    const primero = parteDe(prng, cuenta.total, 30, 70);
    const mitad = sumarDias(
      emision,
      Math.max(1, Math.floor(diasEntre(emision, limite) / 2)),
    );
    const fechaPrimero = fechaEntre(prng, sumarDias(emision, 1), minFecha(mitad, limite));
    return [
      { monto: primero, fecha: fechaPrimero },
      {
        monto: redondearCentavos(cuenta.total - primero),
        fecha: fechaEntre(prng, sumarDias(fechaPrimero, 1), limite),
      },
    ];
  }
  if (objetivo === "PARCIAL") {
    return [
      {
        monto: parteDe(prng, cuenta.total, 20, 80),
        fecha: fechaEntre(prng, emision, hoy),
      },
    ];
  }
  if (objetivo === "VENCIDA" && prng.prob(1 / 3)) {
    return [
      {
        monto: parteDe(prng, cuenta.total, 15, 60),
        fecha: fechaEntre(prng, emision, hoy),
      },
    ];
  }
  return [];
}

/**
 * Método de un pago sembrado. A los proveedores se les paga siempre desde el
 * banco (transferencia o cheque): pagos en efectivo dejarían la caja de los
 * libros en negativo, porque solo se nutre de los cobros en efectivo.
 */
function metodoAlAzar(prng: Prng, tipo: Pago["tipo"]): MetodoPago {
  const tirada = prng.siguiente();
  if (tipo === "PAGO") {
    return tirada < 0.84 ? "TRANSFERENCIA" : "CHEQUE";
  }
  if (tirada < 0.65) return "TRANSFERENCIA";
  if (tirada < 0.8) return "CHEQUE";
  if (tirada < 0.9) return "TARJETA";
  return "EFECTIVO";
}

/** Referencia del pago; los pagos a proveedores siempre la llevan (la pantalla la exige). */
function referenciaDe(
  prng: Prng,
  metodo: MetodoPago,
  tipo: Pago["tipo"],
): string | undefined {
  switch (metodo) {
    case "TRANSFERENCIA":
      return `SPEI ${prng.entero(1_000_000, 9_999_999)}`;
    case "CHEQUE":
      return `CH-${prng.entero(1_000, 9_999)}`;
    case "TARJETA":
      return `TDC-${prng.entero(1_000, 9_999)}`;
    default:
      return tipo === "PAGO" ? `REC-${prng.entero(100, 999)}` : undefined;
  }
}

interface DatosSemilla {
  cuentasPorCobrar: CuentaPorCobrar[];
  cuentasPorPagar: CuentaPorPagar[];
  pagos: Pago[];
  seguimientos: Seguimiento[];
  cuentasBancarias: CuentaBancaria[];
  movimientos: MovimientoBancario[];
  facturas: FacturaSat[];
}

function construir(hoy: FechaISO): DatosSemilla {
  const prng = crearPrng(SEMILLA_FINANZAS);
  const usuarios = semillaUsuarios(hoy);
  const sucursalDeUsuario = new Map(
    usuarios.map((usuario) => [usuario.id, usuario.sucursalId]),
  );
  const finanzasDe = (sucursalId: string): string =>
    usuarios.find((u) => u.rolId === "rol-finanzas" && u.sucursalId === sucursalId)?.id ??
    usuarios[0].id;
  const todosLosProveedores = semillaProveedores(hoy);
  const todosLosClientes = semillaClientes(hoy);
  const proveedores = todosLosProveedores.filter((proveedor) => proveedor.activo);
  const clientes = todosLosClientes.filter((cliente) => cliente.activo);
  const ref: Referencias = {
    hoy,
    prng,
    clientes,
    proveedores,
    contratistas: proveedores.filter((proveedor) => proveedor.esContratista),
    noContratistas: proveedores.filter((proveedor) => !proveedor.esContratista),
    categorias: semillaCategorias(hoy),
    proyectos: semillaProyectos(hoy).filter(
      (proyecto) => proyecto.estado !== "PLANEACION",
    ),
    sucursalDeUsuario,
  };

  const sueltasCobrar = VENTAS_POR_COBRAR + LIGADAS_POR_COBRAR;
  const sueltasPagar = ORDENES_POR_PAGAR + LIGADAS_POR_PAGAR;
  const buzon = sembrarBuzon(hoy, todosLosProveedores, todosLosClientes, {
    recibidas: Array.from({ length: REGISTRADAS_RECIBIDAS }, (_, i) =>
      idDe("cxp", sueltasPagar + i),
    ),
    emitidas: Array.from({ length: REGISTRADAS_EMITIDAS }, (_, i) =>
      idDe("cxc", sueltasCobrar + i),
    ),
  });

  const porCobrar = asignarFolios(
    marcarDosAbonos(borradoresPorCobrar(ref, buzon.emitidas)),
  );
  const porPagar = asignarFolios(
    marcarDosAbonos(borradoresPorPagar(ref, buzon.recibidas)),
  );

  const cuentasBancarias: CuentaBancaria[] = BANCOS.map((banco, i) => ({
    id: idDe("cb", i),
    sucursalId: banco.sucursalId,
    banco: banco.banco,
    alias: banco.alias,
    terminacion: banco.terminacion,
    moneda: banco.moneda,
    saldoInicial: 0,
    fechaSaldoInicial: hoy,
    activa: true,
    creadoEn: momento(hoy),
    actualizadoEn: momento(hoy),
  }));

  const pagos: Pago[] = [];
  const movimientos: MovimientoBancario[] = [];
  function registrarAbonos<T extends CuentaBase>(
    borrador: Borrador<T>,
    tipo: Pago["tipo"],
    tercero: string,
  ): T {
    const { cuenta } = borrador;
    const abonos = abonosDe(prng, borrador, hoy);
    for (const abono of abonos) {
      const metodo = metodoAlAzar(prng, tipo);
      const bancos = cuentasBancarias.filter(
        (banco) =>
          banco.activa &&
          banco.sucursalId === cuenta.sucursalId &&
          banco.moneda === cuenta.moneda,
      );
      const banco =
        metodo !== "EFECTIVO" && bancos.length > 0 ? prng.elegir(bancos) : undefined;
      const referencia = referenciaDe(prng, metodo, tipo);
      const pago: Pago = {
        id: idDe("pag", pagos.length),
        sucursalId: cuenta.sucursalId,
        tipo,
        cuentaId: cuenta.id,
        monto: abono.monto,
        fecha: abono.fecha,
        metodo,
        ...(referencia === undefined ? {} : { referencia }),
        ...(banco ? { cuentaBancariaId: banco.id } : {}),
        registradoPor: finanzasDe(cuenta.sucursalId),
        creadoEn: momento(abono.fecha, "12:00:00"),
        actualizadoEn: momento(abono.fecha, "12:00:00"),
      };
      pagos.push(pago);
      if (banco) {
        movimientos.push({
          id: idDe("mov", movimientos.length),
          sucursalId: cuenta.sucursalId,
          cuentaBancariaId: banco.id,
          fecha: abono.fecha,
          concepto: `${tipo === "COBRO" ? "Cobro" : "Pago"} ${cuenta.folio} · ${tercero}`,
          tipo: tipo === "COBRO" ? "INGRESO" : "EGRESO",
          monto: abono.monto,
          conciliado: diasEntre(abono.fecha, hoy) > 7 && prng.prob(0.9),
          pagoId: pago.id,
          creadoEn: pago.creadoEn,
          actualizadoEn: pago.creadoEn,
        });
      }
    }
    const pagado = sumar(abonos.map((abono) => abono.monto));
    return { ...cuenta, pagado, saldo: redondearCentavos(cuenta.total - pagado) };
  }

  const nombreCliente = new Map(todosLosClientes.map((c) => [c.id, c.nombre]));
  const nombreProveedor = new Map(todosLosProveedores.map((p) => [p.id, p.nombre]));
  const cuentasPorCobrar = porCobrar.map((borrador) =>
    registrarAbonos(
      borrador,
      "COBRO",
      nombreCliente.get(borrador.cuenta.clienteId) ?? "",
    ),
  );
  const cuentasPorPagar = porPagar.map((borrador) =>
    registrarAbonos(
      borrador,
      "PAGO",
      nombreProveedor.get(borrador.cuenta.proveedorId) ?? "",
    ),
  );

  movimientos.push(
    ...movimientosManuales(prng, hoy, cuentasBancarias, movimientos.length),
  );

  const primerMovimiento = movimientos.reduce(
    (minimo, movimiento) => minFecha(minimo, movimiento.fecha),
    hoy,
  );
  const fechaSaldoInicial = sumarDias(primerMovimiento, -1);
  const bancosConSaldo = cuentasBancarias.map((banco, i): CuentaBancaria => {
    const minimo = saldoMinimo({ id: banco.id, saldoInicial: 0 }, movimientos);
    const alta = momento(fechaSaldoInicial, "08:00:00");
    return {
      ...banco,
      saldoInicial: redondearCentavos(BANCOS[i].base - minimo),
      fechaSaldoInicial,
      creadoEn: alta,
      actualizadoEn: alta,
    };
  });

  return {
    cuentasPorCobrar,
    cuentasPorPagar,
    pagos,
    seguimientos: sembrarSeguimientos(prng, hoy, cuentasPorCobrar, finanzasDe),
    cuentasBancarias: bancosConSaldo,
    movimientos,
    facturas: buzon.facturas,
  };
}

/**
 * Comisiones mensuales, intereses y un traspaso entre las cuentas de la matriz.
 * Todos caen a más tardar el último día del mes anterior a `hoy`: no tienen
 * póliza automática, así que en el mes en curso descuadrarían bancos contra
 * los libros (la semilla contable los concilia al cierre de ese mes).
 */
function movimientosManuales(
  prng: Prng,
  hoy: FechaISO,
  bancos: readonly CuentaBancaria[],
  desde: number,
): MovimientoBancario[] {
  const cierreDelMesAnterior = sumarDias(inicioDeMes(hoy), -1);
  const haceDias = (dias: number): FechaISO =>
    minFecha(sumarDias(hoy, -dias), cierreDelMesAnterior);
  const enPesos = bancos.filter((banco) => banco.moneda === "MXN");
  const dolares = bancos.filter((banco) => banco.moneda === "USD");
  const definiciones: Omit<
    MovimientoBancario,
    "id" | "creadoEn" | "actualizadoEn" | "conciliado"
  >[] = [];
  for (const banco of enPesos) {
    for (const meses of [1, 2, 3]) {
      definiciones.push({
        sucursalId: banco.sucursalId,
        cuentaBancariaId: banco.id,
        fecha: haceDias(meses * 30 - prng.entero(0, 3)),
        concepto: "Comisión por manejo de cuenta",
        tipo: "EGRESO",
        monto: importe(prng, 150, 850),
      });
    }
    definiciones.push({
      sucursalId: banco.sucursalId,
      cuentaBancariaId: banco.id,
      fecha: haceDias(prng.entero(5, 25)),
      concepto: "Intereses de inversión a la vista",
      tipo: "INGRESO",
      monto: importe(prng, 300, 2_500),
    });
  }
  const matriz = enPesos.filter((banco) => banco.sucursalId === SUCURSAL_MATRIZ);
  if (matriz.length >= 2) {
    const fecha = haceDias(prng.entero(10, 40));
    const monto = importe(prng, 80_000, 150_000);
    definiciones.push(
      {
        sucursalId: SUCURSAL_MATRIZ,
        cuentaBancariaId: matriz[0].id,
        fecha,
        concepto: `Traspaso a ${matriz[1].banco} ${matriz[1].terminacion}`,
        tipo: "EGRESO",
        monto,
      },
      {
        sucursalId: SUCURSAL_MATRIZ,
        cuentaBancariaId: matriz[1].id,
        fecha,
        concepto: `Traspaso de ${matriz[0].banco} ${matriz[0].terminacion}`,
        tipo: "INGRESO",
        monto,
      },
    );
  }
  for (const banco of dolares) {
    definiciones.push({
      sucursalId: banco.sucursalId,
      cuentaBancariaId: banco.id,
      fecha: haceDias(prng.entero(5, 25)),
      concepto: "Comisión por transferencia internacional",
      tipo: "EGRESO",
      monto: importe(prng, 15, 45),
    });
  }
  return definiciones.slice(0, MOVIMIENTOS_MANUALES).map((definicion, i) => ({
    ...definicion,
    id: idDe("mov", desde + i),
    conciliado: diasEntre(definicion.fecha, hoy) > 7,
    creadoEn: momento(definicion.fecha, "08:30:00"),
    actualizadoEn: momento(definicion.fecha, "08:30:00"),
  }));
}

/** Seguimientos sobre cuentas con saldo: sobre todo vencidas, algunos en parciales y pendientes. */
function sembrarSeguimientos(
  prng: Prng,
  hoy: FechaISO,
  cuentas: readonly CuentaPorCobrar[],
  finanzasDe: (sucursalId: string) => string,
): Seguimiento[] {
  const conSaldo = cuentas.filter((cuenta) => !cuenta.cancelada && cuenta.saldo > 0);
  const vencidas = conSaldo.filter(
    (cuenta) => cuenta.fechaVencimiento !== undefined && cuenta.fechaVencimiento < hoy,
  );
  const alCorriente = conSaldo.filter((cuenta) => !vencidas.includes(cuenta));
  const elegidas = [
    ...prng.barajar(vencidas).slice(0, 17),
    ...prng.barajar(alCorriente).slice(0, 8),
  ].slice(0, SEGUIMIENTOS);
  return elegidas.map((cuenta, i): Seguimiento => {
    const resultado = prng.elegir(RESULTADOS_SEMILLA);
    const fecha = fechaEntre(
      prng,
      cuenta.fechaVencimiento && cuenta.fechaVencimiento < hoy
        ? cuenta.fechaVencimiento
        : cuenta.fechaEmision,
      hoy,
    );
    const conProxima = resultado === "PROMESA_DE_PAGO" || resultado === "NO_CONTACTADO";
    return {
      id: idDe("seg", i),
      sucursalId: cuenta.sucursalId,
      cuentaId: cuenta.id,
      tipo: prng.elegir(TIPOS_SEGUIMIENTO_SEMILLA),
      resultado,
      descripcion: prng.elegir(NOTAS_SEGUIMIENTO[resultado]),
      ...(conProxima ? { proximaFecha: sumarDias(fecha, prng.entero(2, 10)) } : {}),
      registradoPor: finanzasDe(cuenta.sucursalId),
      creadoEn: momento(fecha, "13:00:00"),
      actualizadoEn: momento(fecha, "13:00:00"),
    };
  });
}

/* ------------------------------------------------------------------ exportaciones */

/** La última semilla construida: las siete colecciones se siembran con la misma fecha. */
let ultima: { hoy: FechaISO; datos: DatosSemilla } | undefined;

function datosDe(hoy: FechaISO): DatosSemilla {
  if (ultima?.hoy !== hoy) {
    ultima = { hoy, datos: construir(hoy) };
  }
  return ultima.datos;
}

/* Cada exportación entrega copias: quien las recibe puede guardarlas sin tocar la caché. */

export function semillaCuentasPorCobrar(hoy: FechaISO): CuentaPorCobrar[] {
  return datosDe(hoy).cuentasPorCobrar.map((fila) => ({ ...fila }));
}

export function semillaCuentasPorPagar(hoy: FechaISO): CuentaPorPagar[] {
  return datosDe(hoy).cuentasPorPagar.map((fila) => ({ ...fila }));
}

export function semillaPagos(hoy: FechaISO): Pago[] {
  return datosDe(hoy).pagos.map((fila) => ({ ...fila }));
}

export function semillaSeguimientos(hoy: FechaISO): Seguimiento[] {
  return datosDe(hoy).seguimientos.map((fila) => ({ ...fila }));
}

export function semillaCuentasBancarias(hoy: FechaISO): CuentaBancaria[] {
  return datosDe(hoy).cuentasBancarias.map((fila) => ({ ...fila }));
}

export function semillaMovimientosBancarios(hoy: FechaISO): MovimientoBancario[] {
  return datosDe(hoy).movimientos.map((fila) => ({ ...fila }));
}

export function semillaFacturasSat(hoy: FechaISO): FacturaSat[] {
  return datosDe(hoy).facturas.map((fila) => ({ ...fila }));
}
