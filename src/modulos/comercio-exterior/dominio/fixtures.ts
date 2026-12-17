import { DOCUMENTOS_ADUANALES } from "./expedientes";
import type {
  Embarque,
  ExpedienteAduanal,
  LineaDeCosto,
  TipoDeDocumentoAduanal,
} from "./tipos";

/** Constructores de datos mínimos para las pruebas de comercio exterior. */

const MOMENTO = "2026-12-07T09:00:00-06:00";

const BASE = { creadoEn: MOMENTO, actualizadoEn: MOMENTO, sucursalId: "suc-001" };

/** Embarque en tránsito de Guangzhou a Manzanillo, con un contenedor y ETA futura. */
export function unEmbarque(parcial: Partial<Embarque> = {}): Embarque {
  return {
    ...BASE,
    id: "emb-1",
    referencia: "SHP-2026-0001",
    proveedor: "Guangzhou Bright Lighting Co.",
    mercancia: "Luminarias LED",
    naviera: "Maersk Line",
    booking: "MAEU-BK-1234567",
    bl: "MAEU230115501",
    puertoOrigen: "Guangzhou",
    puertoDestino: "Manzanillo",
    etd: "2026-11-20",
    eta: "2026-12-20",
    estado: "EN_TRANSITO",
    estadoDesde: "2026-11-20",
    contenedores: [{ numero: "MAEU1234567", tipo: "40HC" }],
    bitacora: [
      {
        momento: MOMENTO,
        estado: "FABRICACION",
        texto: "Embarque registrado.",
        usuarioId: "usr-006",
      },
    ],
    ...parcial,
  };
}

/** Expediente con los documentos dados como recibidos el 2026-12-05 y los demás en blanco. */
export function unExpediente(
  parcial: Partial<ExpedienteAduanal> = {},
  recibidos: readonly TipoDeDocumentoAduanal[] = [],
): ExpedienteAduanal {
  return {
    ...BASE,
    id: "exp-1",
    referencia: "EXP-2026-0001",
    embarqueId: "emb-1",
    agenteAduanal: "Grupo Aduanal del Pacífico",
    mercanciaDescrita: "Luminarias LED",
    documentos: DOCUMENTOS_ADUANALES.map((tipo) =>
      recibidos.includes(tipo) ? { tipo, recibidoEn: "2026-12-05" } : { tipo },
    ),
    ...parcial,
  };
}

/** Línea de costo en pesos, sin real. */
export function unaLinea(parcial: Partial<LineaDeCosto> = {}): LineaDeCosto {
  return {
    ...BASE,
    id: "cos-1",
    embarqueId: "emb-1",
    concepto: "FLETE_TERRESTRE",
    moneda: "MXN",
    tipoCambio: 1,
    presupuesto: 10_000,
    ...parcial,
  };
}
