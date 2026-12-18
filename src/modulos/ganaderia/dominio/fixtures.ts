import type { CicloDeEngorda, ConsumoDiario, ListaDePrecio, Pesaje } from "./tipos";

/** Constructores de datos mínimos para las pruebas de ganadería. */

const MOMENTO = "2026-12-07T09:00:00-06:00";

const BASE = { creadoEn: MOMENTO, actualizadoEn: MOMENTO };

/** Ciclo abierto de clase B de 198 días que empezó el 2026-10-19, con peso de trabajo 296. */
export function unCiclo(parcial: Partial<CicloDeEngorda> = {}): CicloDeEngorda {
  return {
    ...BASE,
    id: "cic-1",
    sucursalId: "suc-001",
    folio: "C-2026-0001",
    corralId: "crl-1",
    proveedorId: "pga-1",
    zona: "NORTE",
    clase: "B",
    cabezas: 120,
    inicio: "2026-10-19",
    diasDelCiclo: 198,
    pesoOrigen: 320,
    pesoJaula: 290,
    pesoTrabajo: 296,
    precioCompraPorKilo: 58,
    horasEnRuta: 9,
    idsDuplicados: 0,
    remisionRecibida: true,
    cambiosDeFase: [],
    estado: "ABIERTO",
    ...parcial,
  };
}

/** Pesaje de rutina del ciclo por omisión en su día 0. */
export function unPesaje(parcial: Partial<Pesaje> = {}): Pesaje {
  return {
    ...BASE,
    id: "psj-1",
    sucursalId: "suc-001",
    cicloId: "cic-1",
    fecha: "2026-10-19",
    dia: 0,
    pesoPromedio: 296,
    tipo: "RUTINA",
    ...parcial,
  };
}

/** Consumo de 10 kg por cabeza del ciclo por omisión en su primer día. */
export function unConsumo(parcial: Partial<ConsumoDiario> = {}): ConsumoDiario {
  return {
    ...BASE,
    id: "cdi-1",
    sucursalId: "suc-001",
    cicloId: "cic-1",
    fecha: "2026-10-20",
    kgPorCabeza: 10,
    ...parcial,
  };
}

/** Lista de venta de la clase B de la semana del 2026-12-07. */
export function unaLista(parcial: Partial<ListaDePrecio> = {}): ListaDePrecio {
  return {
    ...BASE,
    id: "lpr-1",
    tipo: "VENTA",
    clase: "B",
    semana: "2026-12-07",
    precioPorKilo: 48,
    ...parcial,
  };
}
