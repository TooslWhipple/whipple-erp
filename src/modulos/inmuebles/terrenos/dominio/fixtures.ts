import type { Desarrollo, Lote } from "./tipos";

/** Constructores de datos mínimos para las pruebas de terrenos y lotes. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Desarrollo en preventa del 2026-01-01 al 2027-01-01, con 50% de avance. */
export function crearDesarrollo(parcial: Partial<Desarrollo> = {}): Desarrollo {
  return {
    ...BASE,
    id: "des-1",
    nombre: "Desarrollo de prueba",
    ciudad: "Monterrey",
    etapa: "PREVENTA",
    avancePct: 50,
    inicio: "2026-01-01",
    fechaObjetivo: "2027-01-01",
    responsableId: "usr-009",
    areaM2: 50_000,
    costoAdquisicion: 25_000_000,
    hitos: [],
    ...parcial,
  };
}

/** Lote disponible M1-L1 del desarrollo `des-1`: 160 m² habitacional a $800,000. */
export function crearLote(parcial: Partial<Lote> = {}): Lote {
  return {
    ...BASE,
    id: "lot-1",
    desarrolloId: "des-1",
    manzana: 1,
    numero: 1,
    clave: "M1-L1",
    superficieM2: 160,
    uso: "HABITACIONAL",
    precio: 800_000,
    estado: "DISPONIBLE",
    responsable: "Área comercial",
    expediente: [],
    historial: [],
    ...parcial,
  };
}
