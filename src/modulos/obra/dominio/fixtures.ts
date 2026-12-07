import type { ContratoObra, CorteSemanal, EstimacionObra, Licitacion } from "./tipos";

/** Constructores de datos mínimos para las pruebas de dominio. */

const MOMENTO = "2026-01-01T09:00:00-06:00";

const BASE = {
  sucursalId: "suc-001",
  creadoEn: MOMENTO,
  actualizadoEn: MOMENTO,
};

/** Contrato de 100 m³ a $1,000 del 2026-01-01 al 2026-01-11, con anticipo de 30% y fondo de 5%. */
export function crearContratoObra(parcial: Partial<ContratoObra> = {}): ContratoObra {
  return {
    ...BASE,
    id: "co-1",
    folio: "CO-PRY-MTY-2026-0001-01",
    proyectoId: "proy-1",
    partida: "CIMENTACION",
    proveedorId: "prov-0003",
    conceptos: [
      {
        id: "c-1",
        clave: "CIM-01",
        descripcion: "Zapatas de concreto",
        unidad: "M3",
        volumenContratado: 100,
        precioUnitario: 1_000,
      },
    ],
    inicioPlan: "2026-01-01",
    finPlan: "2026-01-11",
    anticipoPct: 0.3,
    fondoGarantiaPct: 0.05,
    ...parcial,
  };
}

/** Corte validado de 10 unidades del concepto `c-1` en la semana del lunes 2026-01-05. */
export function crearCorte(parcial: Partial<CorteSemanal> = {}): CorteSemanal {
  return {
    ...BASE,
    id: "cor-1",
    contratoObraId: "co-1",
    semana: "2026-01-05",
    volumenes: [{ conceptoId: "c-1", volumen: 10 }],
    estado: "VALIDADO_PMO",
    capturadoPor: "usr-008",
    firmadoPor: "usr-008",
    firmadoEn: "2026-01-09",
    validadoPor: "usr-007",
    validadoEn: "2026-01-12",
    ...parcial,
  };
}

/** Estimación autorizada de 4 m³ del contrato `co-1`, resuelta el 2026-01-12. */
export function crearEstimacion(parcial: Partial<EstimacionObra> = {}): EstimacionObra {
  return {
    ...BASE,
    id: "est-0001",
    contratoObraId: "co-1",
    numero: 1,
    periodo: { desde: "2026-01-01", hasta: "2026-01-12" },
    volumenes: [{ conceptoId: "c-1", volumen: 4 }],
    estado: "AUTORIZADA_PMO",
    importeBruto: 4_000,
    amortizacionAnticipo: 1_200,
    fondoGarantia: 200,
    importeNeto: 2_600,
    registradaPor: "usr-008",
    registradaEn: "2026-01-12",
    validadaPor: "usr-008",
    autorizadaPor: "usr-007",
    resueltaEn: "2026-01-12",
    ...parcial,
  };
}

/** Licitación en curso con dos rondas: A, B y C respondieron la primera; B salió; la segunda la hicieron A y C. */
export function crearLicitacion(parcial: Partial<Licitacion> = {}): Licitacion {
  return {
    ...BASE,
    id: "lic-x",
    folio: "LIC-PRY-X-01",
    proyectoId: "proy-x",
    partida: "MUROS",
    presupuestoBase: 1_000_000,
    invitados: ["A", "B", "C", "D"],
    descartados: [{ proveedorId: "B", ronda: 1, motivo: "Fuera de presupuesto" }],
    rondas: [
      {
        numero: 1,
        fecha: "2026-09-01",
        propuestas: [
          { proveedorId: "A", respondio: true, monto: 1_100_000 },
          { proveedorId: "B", respondio: true, monto: 1_300_000 },
          { proveedorId: "C", respondio: true, monto: 1_150_000 },
          { proveedorId: "D", respondio: false },
        ],
      },
      {
        numero: 2,
        fecha: "2026-09-15",
        propuestas: [
          { proveedorId: "A", respondio: true, monto: 1_000_000 },
          { proveedorId: "C", respondio: true, monto: 1_050_000 },
        ],
      },
    ],
    estado: "EN_CURSO",
    conceptos: [],
    invitaciones: [],
    ...parcial,
  };
}
