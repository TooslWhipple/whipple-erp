import type { ComponentType } from "react";

import { PestanaLicitaciones } from "../licitaciones/pestana-licitaciones";
import { visibilidadPestana, type ReglaVisibilidad } from "./agregados";
import type { ContextoExpediente } from "./contexto";
import { PestanaContratos } from "./pestana-contratos";
import { PestanaCortes } from "./pestana-cortes";
import { PestanaCronograma } from "./pestana-cronograma";
import { PestanaEstimaciones } from "./pestana-estimaciones";
import { PestanaFinanciero } from "./pestana-financiero";
import { PestanaResumen } from "./pestana-resumen";
import { PestanaValorGanado } from "./pestana-valor-ganado";

export interface PestanaExpediente {
  id: string;
  etiqueta: string;
  /** La pestaña solo aparece si el contexto lo permite (contratos, permisos). */
  visible: (contexto: ContextoExpediente) => boolean;
  Componente: ComponentType<ContextoExpediente>;
}

function pestana(
  id: string,
  etiqueta: string,
  regla: ReglaVisibilidad,
  Componente: ComponentType<ContextoExpediente>,
): PestanaExpediente {
  return {
    id,
    etiqueta,
    visible: (contexto) =>
      visibilidadPestana(regla, {
        hayContratos: contexto.contratos.length > 0,
        puedeVerFinanzas: contexto.puedeVerFinanzas,
      }),
    Componente,
  };
}

/** Pestañas del expediente en el orden de la decisión 8. Sumar una es agregar un elemento. */
export const PESTANAS: readonly PestanaExpediente[] = [
  pestana("resumen", "Resumen", "siempre", PestanaResumen),
  pestana("financiero", "Financiero", "financiero", PestanaFinanciero),
  pestana("cronograma", "Cronograma", "siempre", PestanaCronograma),
  pestana("contratos", "Contratos", "con-contratos", PestanaContratos),
  pestana("cortes", "Cortes", "con-contratos", PestanaCortes),
  pestana("estimaciones", "Estimaciones", "con-contratos", PestanaEstimaciones),
  pestana("valor-ganado", "Valor ganado", "con-contratos", PestanaValorGanado),
  pestana("licitaciones", "Licitaciones", "siempre", PestanaLicitaciones),
];
