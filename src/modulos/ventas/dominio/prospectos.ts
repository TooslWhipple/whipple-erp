import type { TonoChip } from "@/components/shared";
import { sumar } from "@/nucleo/dinero";
import { diasEntre } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import type { EtapaProspecto, OrigenProspecto, Prospecto, TipoActividad } from "./tipos";

/** Las seis etapas en orden (decisión 15). */
export const ETAPAS_PROSPECTO: readonly EtapaProspecto[] = [
  "NUEVO",
  "CONTACTADO",
  "COTIZADO",
  "NEGOCIACION",
  "GANADO",
  "PERDIDO",
];

/** Columnas del tablero: hasta Ganado; Perdido solo aparece en la lista. */
export const ETAPAS_TABLERO: readonly EtapaProspecto[] = ETAPAS_PROSPECTO.filter(
  (etapa) => etapa !== "PERDIDO",
);

export const ETIQUETA_ETAPA: Record<EtapaProspecto, string> = {
  NUEVO: "Nuevo",
  CONTACTADO: "Contactado",
  COTIZADO: "Cotizado",
  NEGOCIACION: "Negociación",
  GANADO: "Ganado",
  PERDIDO: "Perdido",
};

export const TONO_ETAPA: Record<EtapaProspecto, TonoChip> = {
  NUEVO: "morado",
  CONTACTADO: "azul",
  COTIZADO: "azul",
  NEGOCIACION: "ambar",
  GANADO: "verde",
  PERDIDO: "neutro",
};

export const ETIQUETA_ORIGEN: Record<OrigenProspecto, string> = {
  REFERIDO: "Referido",
  SITIO_WEB: "Sitio web",
  LLAMADA: "Llamada entrante",
  EXPOSICION: "Exposición",
  REDES: "Redes sociales",
  CARTERA: "Cartera propia",
};

export const ORIGENES_PROSPECTO = Object.keys(ETIQUETA_ORIGEN) as OrigenProspecto[];

export const ETIQUETA_ACTIVIDAD: Record<TipoActividad, string> = {
  LLAMADA: "Llamada",
  CORREO: "Correo",
  VISITA: "Visita",
  WHATSAPP: "WhatsApp",
  REUNION: "Reunión",
};

export const TIPOS_ACTIVIDAD = Object.keys(ETIQUETA_ACTIVIDAD) as TipoActividad[];

/** Sigue vivo mientras no se gane ni se pierda. */
export function prospectoActivo(prospecto: Pick<Prospecto, "etapa">): boolean {
  return prospecto.etapa !== "GANADO" && prospecto.etapa !== "PERDIDO";
}

/** Etapa a la que avanza un prospecto vivo; `null` si ya se cerró. */
export function siguienteEtapaProspecto(etapa: EtapaProspecto): EtapaProspecto | null {
  if (etapa === "GANADO" || etapa === "PERDIDO") {
    return null;
  }
  return ETAPAS_PROSPECTO[ETAPAS_PROSPECTO.indexOf(etapa) + 1] ?? null;
}

/** Fecha del último contacto: la actividad más reciente o, sin actividad, el alta. */
export function fechaUltimoContacto(
  prospecto: Pick<Prospecto, "actividad" | "creadoEn">,
): FechaISO {
  return prospecto.actividad.reduce(
    (max, actividad) => (actividad.fecha > max ? actividad.fecha : max),
    prospecto.creadoEn.slice(0, 10),
  );
}

/** Días desde el último contacto; `null` si el prospecto ya se cerró. */
export function diasSinContacto(
  prospecto: Pick<Prospecto, "actividad" | "creadoEn" | "etapa">,
  hoy: FechaISO,
): number | null {
  if (!prospectoActivo(prospecto)) {
    return null;
  }
  return Math.max(0, diasEntre(fechaUltimoContacto(prospecto), hoy));
}

export const DIAS_TIBIO = 15;
export const DIAS_FRIO = 30;

export type TemperaturaProspecto = "AL_DIA" | "TIBIO" | "FRIO";

export const ETIQUETA_TEMPERATURA: Record<TemperaturaProspecto, string> = {
  AL_DIA: "Al día",
  TIBIO: "Tibio",
  FRIO: "Frío",
};

export const TONO_TEMPERATURA: Record<TemperaturaProspecto, TonoChip> = {
  AL_DIA: "verde",
  TIBIO: "ambar",
  FRIO: "rojo",
};

/** Tibio desde 15 días sin contacto y frío desde 30; `null` si no aplica. */
export function temperaturaProspecto(dias: number | null): TemperaturaProspecto | null {
  if (dias === null) {
    return null;
  }
  if (dias >= DIAS_FRIO) {
    return "FRIO";
  }
  return dias >= DIAS_TIBIO ? "TIBIO" : "AL_DIA";
}

export interface PasoEmbudo {
  etapa: EtapaProspecto;
  cantidad: number;
  valor: number;
}

/** Cuántos prospectos y cuánto valor estimado hay en cada etapa, en orden y con ceros. */
export function embudoProspectos(
  prospectos: readonly Pick<Prospecto, "etapa" | "valorEstimado">[],
): PasoEmbudo[] {
  return ETAPAS_PROSPECTO.map((etapa) => {
    const deEtapa = prospectos.filter((p) => p.etapa === etapa);
    return {
      etapa,
      cantidad: deEtapa.length,
      valor: sumar(deEtapa.map((p) => p.valorEstimado)),
    };
  });
}

/** Ganados entre ganados más perdidos; `null` si aún no se cierra ninguno. */
export function tasaDeCierre(
  prospectos: readonly Pick<Prospecto, "etapa">[],
): number | null {
  const ganados = prospectos.filter((p) => p.etapa === "GANADO").length;
  const perdidos = prospectos.filter((p) => p.etapa === "PERDIDO").length;
  return ganados + perdidos === 0 ? null : ganados / (ganados + perdidos);
}
