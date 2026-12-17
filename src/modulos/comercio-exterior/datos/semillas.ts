import { semillaProveedores } from "@/modulos/catalogos";
import {
  ETAPAS_DE_PEDIDO,
  pedidoAbierto,
  semillaOrdenesCompra,
  semillaSeguimientos,
  type OrdenCompra,
} from "@/modulos/compras";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { redondearCentavos } from "@/nucleo/dinero";
import { anioDe, menorFecha, sumarDias } from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";
import type { FechaISO, Moneda, MomentoISO } from "@/nucleo/tipos";

import {
  NAVIERAS,
  PUERTOS_DE_DESTINO,
  PUERTOS_DE_ORIGEN,
  TIPOS_DE_CONTENEDOR,
} from "../dominio/catalogos";
import { CONCEPTOS_DE_COSTO } from "../dominio/costos";
import {
  ESTADOS_DE_EMBARQUE,
  PREFIJO_FOLIO_EMBARQUE,
  TEXTO_AL_ENTRAR,
} from "../dominio/estados";
import {
  DOCUMENTOS_ADUANALES,
  PREFIJO_FOLIO_EXPEDIENTE,
  formatearFraccion,
  formatearPedimento,
} from "../dominio/expedientes";
import type {
  ConceptoDeCosto,
  Contenedor,
  DocumentoAduanal,
  Embarque,
  EstadoDeEmbarque,
  ExpedienteAduanal,
  LineaDeCosto,
  TipoDeDocumentoAduanal,
} from "../dominio/tipos";
import {
  EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
  EMBARQUE_EN_ADUANA_DEMO_ID,
  EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
  EMBARQUE_ETA_VENCIDA_DEMO_ID,
  SUCURSAL_DEMO,
} from "./demo";

/*
 * Semillas de comercio exterior (decisión 16 del sub-plan 15): 36 embarques,
 * hasta 28 expedientes y hasta 180 líneas de costo, deterministas y
 * calculados desde `hoy`. Primero van los cuatro embarques de demostración,
 * en la Matriz; los demás se reparten entre las sucursales demo, con más
 * activos que cerrados. Las fechas de cada estado salen hacia atrás y hacia
 * delante del día en que el embarque entró a su estado actual.
 */

/** Embarques al azar por estado (32; con los cuatro de demostración, 36). */
const EMBARQUES_POR_ESTADO: Record<EstadoDeEmbarque, number> = {
  FABRICACION: 5,
  PUERTO_ORIGEN: 4,
  EN_TRANSITO: 6,
  EN_ADUANA: 4,
  TERRESTRE: 4,
  ENTREGADO: 4,
  CERRADO: 5,
};

/** Hace cuántos días entró al estado actual un embarque al azar, por estado. */
const DIAS_EN_EL_ESTADO: Record<EstadoDeEmbarque, readonly [number, number]> = {
  FABRICACION: [1, 10],
  PUERTO_ORIGEN: [0, 2],
  EN_TRANSITO: [3, 25],
  EN_ADUANA: [1, 7],
  TERRESTRE: [1, 4],
  ENTREGADO: [2, 15],
  CERRADO: [5, 60],
};

/**
 * Días entre un estado y el siguiente: fabricación, puerto de origen, zarpe
 * (ETD), llegada a puerto (ETA), terrestre, entrega y cierre.
 */
const BRECHAS: readonly (readonly [number, number])[] = [
  [10, 20],
  [2, 5],
  [26, 34],
  [2, 8],
  [1, 4],
  [5, 12],
];

/** Brechas fijas de los embarques de demostración: sus fechas no dependen del azar. */
const BRECHAS_DEMO: readonly number[] = [14, 3, 30, 5, 2, 8];

/** Desfase del costo real sobre el presupuesto: de 12% abajo a 16% arriba. */
const DESFASE_COMUN = [-0.12, 0.16] as const;
/** El cerrado de demostración pasa la tolerancia en todos sus conceptos. */
const DESFASE_CON_SOBRECOSTO = [0.18, 0.3] as const;

const INDICE_ETD = ESTADOS_DE_EMBARQUE.indexOf("EN_TRANSITO");
const INDICE_ETA = ESTADOS_DE_EMBARQUE.indexOf("EN_ADUANA");

const MAXIMO_EXPEDIENTES = 28;
const MAXIMO_COSTOS = 180;

const MERCANCIAS: readonly { descripcion: string; fraccion: string }[] = [
  { descripcion: "Guantes de nitrilo", fraccion: "40151999" },
  { descripcion: "Válvulas de acero inoxidable", fraccion: "84818099" },
  { descripcion: "Lámina galvanizada en rollo", fraccion: "72104999" },
  { descripcion: "Herramienta eléctrica de mano", fraccion: "84672999" },
  { descripcion: "Luminarias LED", fraccion: "94054299" },
  { descripcion: "Motores eléctricos trifásicos", fraccion: "85015299" },
  { descripcion: "Paneles solares", fraccion: "85414301" },
  { descripcion: "Rodamientos de bolas", fraccion: "84821001" },
];

const PROVEEDORES_DEL_EXTRANJERO: readonly string[] = [
  "Shenzhen Hengtai Industrial Co.",
  "Ningbo Ocean Tools Ltd.",
  "Guangzhou Bright Lighting Co.",
  "Qingdao Steelworks Co.",
  "Busan Precision Parts Co.",
  "Kaohsiung Polymer Corp.",
  "Klang Rubber Products Sdn. Bhd.",
  "Shanghai Motor Works Ltd.",
];

const AGENTES_ADUANALES: readonly { nombre: string; patente: string }[] = [
  { nombre: "Grupo Aduanal del Pacífico", patente: "3807" },
  { nombre: "Agencia Aduanal Martínez Rivas", patente: "1652" },
  { nombre: "Servicios Aduanales del Golfo", patente: "3125" },
  { nombre: "Despachos Aduanales del Norte", patente: "4410" },
];

/** Clave de la aduana de cada puerto de destino, para el pedimento. */
const ADUANA_DE_PUERTO: Record<string, string> = {
  Manzanillo: "16",
  "Lázaro Cárdenas": "51",
  Veracruz: "43",
  Altamira: "81",
  Mazatlán: "26",
};

/** Estado desde el que cada concepto ya trae costo real (se factura). */
const SE_FACTURA_EN: Record<ConceptoDeCosto, EstadoDeEmbarque> = {
  FLETE_MARITIMO: "EN_ADUANA",
  SEGURO: "EN_ADUANA",
  AGENTE_ADUANAL: "TERRESTRE",
  IMPUESTOS_Y_DERECHOS: "TERRESTRE",
  FLETE_TERRESTRE: "ENTREGADO",
  ALMACENAJE_Y_DEMORAS: "ENTREGADO",
  MANIOBRAS: "ENTREGADO",
};

/** Conceptos que no todo embarque trae. */
const CONCEPTOS_OPCIONALES: readonly ConceptoDeCosto[] = [
  "ALMACENAJE_Y_DEMORAS",
  "MANIOBRAS",
];

/** Rango del presupuesto de cada concepto; los fletes, por contenedor. */
const PRESUPUESTO_DE_CONCEPTO: Record<
  ConceptoDeCosto,
  { moneda: Moneda; min: number; max: number; porContenedor: boolean }
> = {
  FLETE_MARITIMO: { moneda: "USD", min: 2_600, max: 4_200, porContenedor: true },
  SEGURO: { moneda: "USD", min: 250, max: 600, porContenedor: false },
  FLETE_TERRESTRE: { moneda: "MXN", min: 26_000, max: 48_000, porContenedor: true },
  AGENTE_ADUANAL: { moneda: "MXN", min: 9_000, max: 16_000, porContenedor: false },
  IMPUESTOS_Y_DERECHOS: {
    moneda: "MXN",
    min: 60_000,
    max: 240_000,
    porContenedor: false,
  },
  ALMACENAJE_Y_DEMORAS: { moneda: "MXN", min: 4_000, max: 15_000, porContenedor: false },
  MANIOBRAS: { moneda: "MXN", min: 6_000, max: 12_000, porContenedor: false },
};

/** Lo que se decide de un embarque antes de armarlo. */
interface PlanDeEmbarque {
  id: string;
  sucursalId: string;
  estado: EstadoDeEmbarque;
  /** Días que lleva en el estado actual. */
  diasEnEstado: number;
  brechas: readonly number[];
  naviera: (typeof NAVIERAS)[number];
  puertoOrigen: string;
  puertoDestino: string;
  mercancia: (typeof MERCANCIAS)[number];
  proveedor: string;
  tiposDeContenedor: readonly Contenedor["tipo"][];
  ordenCompraId?: string;
  /** Rango del desfase del costo real sobre el presupuesto. */
  desfaseDeCosto: readonly [number, number];
}

/** Un embarque armado con las fechas de cada estado del ciclo. */
interface EmbarqueSembrado {
  plan: PlanDeEmbarque;
  embarque: Embarque;
  /** Fecha de entrada a cada estado del ciclo, pasados y proyectados. */
  fechas: readonly FechaISO[];
}

function momento(fecha: FechaISO, prng: Prng): MomentoISO {
  const hora = String(prng.entero(8, 17)).padStart(2, "0");
  const minuto = String(prng.entero(0, 59)).padStart(2, "0");
  return `${fecha}T${hora}:${minuto}:00-06:00`;
}

function brechasAlAzar(prng: Prng): number[] {
  return BRECHAS.map(([min, max]) => prng.entero(min, max));
}

/** Fechas de entrada a cada estado: hacia atrás y hacia delante del actual. */
function fechasDelCiclo(
  estado: EstadoDeEmbarque,
  desde: FechaISO,
  brechas: readonly number[],
): FechaISO[] {
  const actual = ESTADOS_DE_EMBARQUE.indexOf(estado);
  const fechas: FechaISO[] = [];
  fechas[actual] = desde;
  for (let i = actual - 1; i >= 0; i--) fechas[i] = sumarDias(fechas[i + 1], -brechas[i]);
  for (let i = actual + 1; i < ESTADOS_DE_EMBARQUE.length; i++) {
    fechas[i] = sumarDias(fechas[i - 1], brechas[i - 1]);
  }
  return fechas;
}

/** Las órdenes abiertas de la Matriz para ligar: la de tránsito, con su seguimiento antes de aduana. */
function ordenesParaLigar(hoy: FechaISO): {
  enTransito?: OrdenCompra;
  enAduana?: OrdenCompra;
} {
  const abiertas = semillaOrdenesCompra(hoy).filter(
    (orden) => orden.sucursalId === SUCURSAL_DEMO && pedidoAbierto(orden),
  );
  const etapas = new Map(semillaSeguimientos(hoy).map((s) => [s.ordenId, s.etapa]));
  const limite = ETAPAS_DE_PEDIDO.indexOf("ADUANA");
  const enTransito = abiertas.find((orden) => {
    const etapa = etapas.get(orden.id);
    return etapa !== undefined && ETAPAS_DE_PEDIDO.indexOf(etapa) < limite;
  });
  return { enTransito, enAduana: abiertas.find((orden) => orden !== enTransito) };
}

/** Los cuatro de demostración primero (decisión 16) y luego los del azar. */
function planesDeEmbarque(hoy: FechaISO, prng: Prng): PlanDeEmbarque[] {
  const { enTransito, enAduana } = ordenesParaLigar(hoy);
  const proveedores = new Map(semillaProveedores(hoy).map((p) => [p.id, p.nombre]));
  const proveedorDe = (orden: OrdenCompra | undefined) =>
    (orden && proveedores.get(orden.proveedorId)) ??
    prng.elegir(PROVEEDORES_DEL_EXTRANJERO);
  const comunes = (): Pick<
    PlanDeEmbarque,
    "naviera" | "puertoOrigen" | "puertoDestino" | "mercancia" | "tiposDeContenedor"
  > => ({
    naviera: prng.elegir(NAVIERAS),
    puertoOrigen: prng.elegir(PUERTOS_DE_ORIGEN),
    puertoDestino: prng.elegir(PUERTOS_DE_DESTINO),
    mercancia: prng.elegir(MERCANCIAS),
    tiposDeContenedor: Array.from({ length: prng.entero(1, 2) }, () =>
      prng.elegir(TIPOS_DE_CONTENEDOR),
    ),
  });
  const demos: PlanDeEmbarque[] = [
    {
      id: EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID,
      sucursalId: SUCURSAL_DEMO,
      estado: "EN_TRANSITO",
      diasEnEstado: 12,
      brechas: BRECHAS_DEMO,
      ...comunes(),
      proveedor: proveedorDe(enTransito),
      ordenCompraId: enTransito?.id,
      desfaseDeCosto: DESFASE_COMUN,
    },
    {
      id: EMBARQUE_EN_ADUANA_DEMO_ID,
      sucursalId: SUCURSAL_DEMO,
      estado: "EN_ADUANA",
      diasEnEstado: 6,
      brechas: BRECHAS_DEMO,
      ...comunes(),
      proveedor: proveedorDe(enAduana),
      ordenCompraId: enAduana?.id,
      desfaseDeCosto: DESFASE_COMUN,
    },
    {
      id: EMBARQUE_ETA_VENCIDA_DEMO_ID,
      sucursalId: SUCURSAL_DEMO,
      estado: "EN_TRANSITO",
      diasEnEstado: 33,
      brechas: BRECHAS_DEMO,
      ...comunes(),
      proveedor: prng.elegir(PROVEEDORES_DEL_EXTRANJERO),
      desfaseDeCosto: DESFASE_COMUN,
    },
    {
      id: EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID,
      sucursalId: SUCURSAL_DEMO,
      estado: "CERRADO",
      diasEnEstado: 20,
      brechas: BRECHAS_DEMO,
      ...comunes(),
      proveedor: prng.elegir(PROVEEDORES_DEL_EXTRANJERO),
      desfaseDeCosto: DESFASE_CON_SOBRECOSTO,
    },
  ];

  const azar = ESTADOS_DE_EMBARQUE.flatMap((estado) =>
    Array.from({ length: EMBARQUES_POR_ESTADO[estado] }, () => estado),
  ).map((estado, i): PlanDeEmbarque => {
    const [min, max] = DIAS_EN_EL_ESTADO[estado];
    return {
      id: `emb-${String(demos.length + i + 1).padStart(4, "0")}`,
      sucursalId: prng.elegir(IDS_SUCURSALES_DEMO),
      estado,
      diasEnEstado: prng.entero(min, max),
      brechas: brechasAlAzar(prng),
      ...comunes(),
      proveedor: prng.elegir(PROVEEDORES_DEL_EXTRANJERO),
      desfaseDeCosto: DESFASE_COMUN,
    };
  });
  return [...demos, ...azar];
}

function armarEmbarques(hoy: FechaISO): EmbarqueSembrado[] {
  const prng = crearPrng(semillaDeTexto("comercio-exterior|embarques"));
  let contenedores = 0;
  const armados = planesDeEmbarque(hoy, prng).map((plan, i) => {
    const fechas = fechasDelCiclo(
      plan.estado,
      sumarDias(hoy, -plan.diasEnEstado),
      plan.brechas,
    );
    const actual = ESTADOS_DE_EMBARQUE.indexOf(plan.estado);
    const { prefijo, nombre } = plan.naviera;
    const bitacora = ESTADOS_DE_EMBARQUE.slice(0, actual + 1).map((estado, j) => ({
      momento: momento(fechas[j], prng),
      estado,
      texto: TEXTO_AL_ENTRAR[estado],
      usuarioId: USUARIO_SISTEMA,
    }));
    const embarque: Embarque = {
      id: plan.id,
      sucursalId: plan.sucursalId,
      referencia: "",
      proveedor: plan.proveedor,
      mercancia: plan.mercancia.descripcion,
      naviera: nombre,
      booking: `${prefijo}-BK-${String(7_000_000 + i * 12_347).padStart(7, "0")}`,
      bl: `${prefijo}${String(230_000_000 + i * 98_765)}`,
      puertoOrigen: plan.puertoOrigen,
      puertoDestino: plan.puertoDestino,
      etd: fechas[INDICE_ETD],
      eta: fechas[INDICE_ETA],
      estado: plan.estado,
      estadoDesde: fechas[actual],
      contenedores: plan.tiposDeContenedor.map((tipo) => ({
        numero: `${prefijo}${String(1_000_000 + contenedores++ * 104_729)}`,
        tipo,
      })),
      ...(plan.ordenCompraId ? { ordenCompraId: plan.ordenCompraId } : {}),
      bitacora,
      creadoEn: bitacora[0].momento,
      actualizadoEn: bitacora[bitacora.length - 1].momento,
    };
    return { plan, embarque, fechas };
  });
  // Los folios siguen el orden en que se registraron los embarques.
  const referencias: string[] = [];
  for (const sembrado of [...armados].sort((a, b) =>
    a.embarque.creadoEn.localeCompare(b.embarque.creadoEn),
  )) {
    const referencia = siguienteFolio(
      PREFIJO_FOLIO_EMBARQUE,
      referencias,
      anioDe(sembrado.fechas[0]),
    );
    referencias.push(referencia);
    sembrado.embarque.referencia = referencia;
  }
  return armados;
}

/** Los documentos recibidos según el estado del embarque. */
function documentosDe(
  sembrado: EmbarqueSembrado,
  hoy: FechaISO,
  prng: Prng,
): { documentos: DocumentoAduanal[]; liberado: boolean } {
  const { plan, fechas } = sembrado;
  const actual = ESTADOS_DE_EMBARQUE.indexOf(plan.estado);
  const liberado = actual > INDICE_ETA;
  const enAduana = actual === INDICE_ETA;
  const fechaDe: Record<TipoDeDocumentoAduanal, FechaISO> = {
    FACTURA_COMERCIAL: fechas[1],
    LISTA_DE_EMPAQUE: fechas[1],
    CONOCIMIENTO_DE_EMBARQUE: sumarDias(fechas[INDICE_ETD], 1),
    CERTIFICADO_DE_ORIGEN: sumarDias(fechas[INDICE_ETD], 3),
    CLASIFICACION_ARANCELARIA: sumarDias(fechas[INDICE_ETA], -2),
    PEDIMENTO: sumarDias(fechas[INDICE_ETA], 1),
    PAGO_DE_CONTRIBUCIONES: sumarDias(fechas[INDICE_ETA], 1),
  };
  const recibido = (tipo: TipoDeDocumentoAduanal): boolean => {
    if (liberado) return true;
    if (tipo === "FACTURA_COMERCIAL" || tipo === "LISTA_DE_EMPAQUE") return true;
    if (!enAduana) return false;
    if (tipo === "CONOCIMIENTO_DE_EMBARQUE") return true;
    // El de demostración enseña lo que falta; los demás traen algo más.
    if (plan.id === EMBARQUE_EN_ADUANA_DEMO_ID) return false;
    if (tipo === "CERTIFICADO_DE_ORIGEN") return prng.prob(0.7);
    if (tipo === "CLASIFICACION_ARANCELARIA") return prng.prob(0.5);
    return false;
  };
  return {
    documentos: DOCUMENTOS_ADUANALES.map((tipo) =>
      recibido(tipo) ? { tipo, recibidoEn: menorFecha(fechaDe[tipo], hoy) } : { tipo },
    ),
    liberado,
  };
}

function armarExpedientes(
  hoy: FechaISO,
  embarques: readonly EmbarqueSembrado[],
): ExpedienteAduanal[] {
  const prng = crearPrng(semillaDeTexto("comercio-exterior|expedientes"));
  const candidatos = embarques.filter(({ plan }) => {
    const actual = ESTADOS_DE_EMBARQUE.indexOf(plan.estado);
    if (actual < INDICE_ETA) {
      // Antes de aduana el expediente es opcional; el de tránsito con orden no lo trae.
      return (
        actual >= 1 &&
        plan.id !== EMBARQUE_EN_TRANSITO_CON_ORDEN_DEMO_ID &&
        prng.prob(0.5)
      );
    }
    return true;
  });
  const elegidos = [
    ...candidatos.filter(
      ({ plan }) => plan.estado !== "PUERTO_ORIGEN" && plan.estado !== "EN_TRANSITO",
    ),
    ...candidatos.filter(
      ({ plan }) => plan.estado === "PUERTO_ORIGEN" || plan.estado === "EN_TRANSITO",
    ),
  ].slice(0, MAXIMO_EXPEDIENTES);

  const expedientes = elegidos.map((sembrado, i): ExpedienteAduanal => {
    const { plan, fechas, embarque } = sembrado;
    const agente = prng.elegir(AGENTES_ADUANALES);
    const { documentos, liberado } = documentosDe(sembrado, hoy, prng);
    const clasificada = documentos.some(
      (d) => d.tipo === "CLASIFICACION_ARANCELARIA" && d.recibidoEn !== undefined,
    );
    const abierto = `${fechas[1]}T10:00:00-06:00`;
    const pedimento = liberado
      ? formatearPedimento(
          `${String(anioDe(fechas[INDICE_ETA])).slice(2)}${ADUANA_DE_PUERTO[plan.puertoDestino]}${agente.patente}${String(6_000_001 + i).padStart(7, "0")}`,
        )
      : undefined;
    return {
      id: `exp-${String(i + 1).padStart(4, "0")}`,
      sucursalId: plan.sucursalId,
      referencia: "",
      embarqueId: embarque.id,
      agenteAduanal: agente.nombre,
      mercanciaDescrita: plan.mercancia.descripcion,
      ...(pedimento ? { pedimento } : {}),
      ...(clasificada
        ? { fraccionArancelaria: formatearFraccion(plan.mercancia.fraccion) }
        : {}),
      documentos,
      ...(liberado ? { liberadoEn: fechas[INDICE_ETA + 1] } : {}),
      creadoEn: abierto,
      actualizadoEn: abierto,
    };
  });
  const referencias: string[] = [];
  for (const expediente of [...expedientes].sort((a, b) =>
    a.creadoEn.localeCompare(b.creadoEn),
  )) {
    const referencia = siguienteFolio(
      PREFIJO_FOLIO_EXPEDIENTE,
      referencias,
      anioDe(expediente.creadoEn),
    );
    referencias.push(referencia);
    expediente.referencia = referencia;
  }
  return expedientes;
}

function armarCostos(
  hoy: FechaISO,
  embarques: readonly EmbarqueSembrado[],
): LineaDeCosto[] {
  const prng = crearPrng(semillaDeTexto("comercio-exterior|costos"));
  const lineas: LineaDeCosto[] = [];
  for (const { plan, embarque, fechas } of embarques) {
    const actual = ESTADOS_DE_EMBARQUE.indexOf(plan.estado);
    if (actual < INDICE_ETD) continue;
    const todos = plan.id === EMBARQUE_CERRADO_CON_SOBRECOSTO_DEMO_ID;
    for (const concepto of CONCEPTOS_DE_COSTO) {
      if (lineas.length >= MAXIMO_COSTOS) return lineas;
      if (!todos && CONCEPTOS_OPCIONALES.includes(concepto) && !prng.prob(0.6)) continue;
      const rango = PRESUPUESTO_DE_CONCEPTO[concepto];
      const unidades = rango.porContenedor ? embarque.contenedores.length : 1;
      const paso = rango.moneda === "USD" ? 50 : 100;
      const presupuesto =
        Math.round((prng.entero(rango.min, rango.max) * unidades) / paso) * paso;
      const tipoCambio =
        rango.moneda === "USD" ? redondearCentavos(17.8 + prng.siguiente() * 1.4) : 1;
      const facturaEn = ESTADOS_DE_EMBARQUE.indexOf(SE_FACTURA_EN[concepto]);
      const [min, max] = plan.desfaseDeCosto;
      const real =
        actual >= facturaEn
          ? redondearCentavos(presupuesto * (1 + min + prng.siguiente() * (max - min)))
          : undefined;
      const registrada = `${fechas[INDICE_ETD]}T11:00:00-06:00`;
      lineas.push({
        id: `cos-${String(lineas.length + 1).padStart(4, "0")}`,
        sucursalId: plan.sucursalId,
        embarqueId: embarque.id,
        concepto,
        moneda: rango.moneda,
        tipoCambio,
        presupuesto,
        ...(real === undefined
          ? {}
          : { real, fechaReal: menorFecha(fechas[facturaEn], hoy) }),
        creadoEn: registrada,
        actualizadoEn: registrada,
      });
    }
  }
  return lineas;
}

export function semillaEmbarques(hoy: FechaISO): Embarque[] {
  return armarEmbarques(hoy).map((s) => s.embarque);
}

export function semillaExpedientes(hoy: FechaISO): ExpedienteAduanal[] {
  return armarExpedientes(hoy, armarEmbarques(hoy));
}

export function semillaCostos(hoy: FechaISO): LineaDeCosto[] {
  return armarCostos(hoy, armarEmbarques(hoy));
}
