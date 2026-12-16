import type {
  CambioDePrecio,
  ContratoRenta,
  Local,
  Plaza,
  ReglaActualizacion,
} from "./tipos";

/** Constructores de datos mínimos para las pruebas del módulo de inmuebles. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

export const REGLA_INPC: ReglaActualizacion = {
  tipo: "INPC",
  cuando: "ENERO",
  modo: "AUTOMATICO",
};

/** Plaza en operación en Monterrey, con una planta y regla INPC automática. */
export function crearPlaza(parcial: Partial<Plaza> = {}): Plaza {
  return {
    ...BASE,
    id: "plz-1",
    nombre: "Plaza de prueba",
    ciudad: "Monterrey",
    estado: "Nuevo León",
    estatus: "EN_OPERACION",
    coordenadas: { lat: 25.68, lng: -100.31 },
    plantas: [{ id: "plz-1-pb", nombre: "Planta baja" }],
    reglaDefault: REGLA_INPC,
    metaCumplimientoPct: 98,
    ...parcial,
  };
}

/** Local disponible de la plaza `plz-1`: lista $10,000 y mínimo $9,000, con su alta en 2023. */
export function crearLocal(parcial: Partial<Local> = {}): Local {
  return {
    ...BASE,
    id: "loc-1",
    plazaId: "plz-1",
    plantaId: "plz-1-pb",
    codigo: "L-01",
    estatus: "DISPONIBLE",
    areaM2: 50,
    precioVigente: 10_000,
    precioMinimo: 9_000,
    rentaPlaneada: 9_800,
    regla: REGLA_INPC,
    origenRegla: "HEREDADA",
    geometria: { x: 0, y: 0, w: 100, h: 100 },
    historial: [
      { fecha: "2023-01-01", precio: 10_000, motivo: "Alta", concepto: "LISTA" },
      { fecha: "2023-01-01", precio: 9_000, motivo: "Alta", concepto: "MINIMO" },
    ],
    ...parcial,
  };
}

/** Contrato vigente del local `loc-1` de 2023-01-01 a 2027-12-31 por $9,500 al mes. */
export function crearContrato(parcial: Partial<ContratoRenta> = {}): ContratoRenta {
  return {
    ...BASE,
    id: "ctr-1",
    folio: "CTR-2023-0001",
    localId: "loc-1",
    clienteId: "cli-0001",
    inicio: "2023-01-01",
    fin: "2027-12-31",
    rentaMensual: 9_500,
    estado: "VIGENTE",
    depositoMeses: 2,
    mesesGracia: 0,
    reglaPactada: REGLA_INPC,
    ...parcial,
  };
}

/** Cambio anual pendiente del local `loc-1` para 2026. */
export function crearCambio(parcial: Partial<CambioDePrecio> = {}): CambioDePrecio {
  return {
    ...BASE,
    id: "cdp-1",
    localId: "loc-1",
    anio: 2026,
    precioActual: 10_000,
    precioPropuesto: 10_364,
    minimoActual: 9_000,
    minimoPropuesto: 9_328,
    variacionPct: 3.64,
    origen: "ANUAL",
    estado: "PENDIENTE",
    ...parcial,
  };
}
