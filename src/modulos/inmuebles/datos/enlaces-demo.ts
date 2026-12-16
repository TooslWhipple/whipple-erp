/*
 * Vínculos fijos entre las cotizaciones de renta que siembra el sub-plan 05 y
 * los locales y contratos que siembra este módulo. Son datos planos escritos a
 * mano: cambiar un id rompe el vínculo entre las dos semillas.
 */

/** Una cotización de renta sembrada, el local que cotiza y el contrato que generó. */
export interface EnlaceDemo {
  cotizacionId: string;
  localId: string;
  contratoId: string;
  /** `EN_FIRMA`: el local está en cotización; `VIGENTE`: el local ya está ocupado. */
  estado: "EN_FIRMA" | "VIGENTE";
}

export const ENLACES_DEMO: readonly EnlaceDemo[] = [
  {
    cotizacionId: "cre-0001",
    localId: "loc-0012",
    contratoId: "ctr-0001",
    estado: "EN_FIRMA",
  },
  {
    cotizacionId: "cre-0002",
    localId: "loc-0110",
    contratoId: "ctr-0002",
    estado: "EN_FIRMA",
  },
  {
    cotizacionId: "cre-0003",
    localId: "loc-0195",
    contratoId: "ctr-0003",
    estado: "EN_FIRMA",
  },
  {
    cotizacionId: "cre-0004",
    localId: "loc-0030",
    contratoId: "ctr-0004",
    estado: "VIGENTE",
  },
  {
    cotizacionId: "cre-0005",
    localId: "loc-0070",
    contratoId: "ctr-0005",
    estado: "VIGENTE",
  },
  {
    cotizacionId: "cre-0006",
    localId: "loc-0170",
    contratoId: "ctr-0006",
    estado: "VIGENTE",
  },
  {
    cotizacionId: "cre-0007",
    localId: "loc-0240",
    contratoId: "ctr-0007",
    estado: "VIGENTE",
  },
];
