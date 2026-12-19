import type { Alerta, SeveridadAlerta } from "@/nucleo/alertas/tipos";
import { PESO_SEVERIDAD, type ReglaApagada } from "@/nucleo/alertas";
import type { IdModulo } from "@/nucleo/modulos/tipos";

export interface FiltrosAlertas {
  modulo?: IdModulo;
  severidad?: SeveridadAlerta;
}

export interface GrupoDeRegla {
  regla: string;
  etiquetaRegla: string;
  modulo: IdModulo;
  /** La más grave de sus alertas. */
  severidad: SeveridadAlerta;
  casos: Alerta[];
}

/** Alertas que cumplen los filtros de módulo y severidad. */
export function filtrarAlertas(
  alertas: readonly Alerta[],
  filtros: FiltrosAlertas,
): Alerta[] {
  return alertas.filter(
    (alerta) =>
      (filtros.modulo === undefined || alerta.modulo === filtros.modulo) &&
      (filtros.severidad === undefined || alerta.severidad === filtros.severidad),
  );
}

/**
 * Las alertas agrupadas por regla, con sus casos en el orden recibido; los grupos
 * van de la regla más grave a la menos y, a igual gravedad, la de más casos.
 */
export function agruparPorRegla(alertas: readonly Alerta[]): GrupoDeRegla[] {
  const grupos = new Map<string, GrupoDeRegla>();
  for (const alerta of alertas) {
    const grupo = grupos.get(alerta.regla);
    if (grupo) {
      grupo.casos.push(alerta);
      if (PESO_SEVERIDAD[alerta.severidad] < PESO_SEVERIDAD[grupo.severidad]) {
        grupo.severidad = alerta.severidad;
      }
    } else {
      grupos.set(alerta.regla, {
        regla: alerta.regla,
        etiquetaRegla: alerta.etiquetaRegla,
        modulo: alerta.modulo,
        severidad: alerta.severidad,
        casos: [alerta],
      });
    }
  }
  return [...grupos.values()].sort(
    (a, b) =>
      PESO_SEVERIDAD[a.severidad] - PESO_SEVERIDAD[b.severidad] ||
      b.casos.length - a.casos.length ||
      a.etiquetaRegla.localeCompare(b.etiquetaRegla, "es-MX"),
  );
}

/** Cuántas alertas hay de cada severidad. */
export function indicadoresPorSeveridad(
  alertas: readonly Alerta[],
): Record<SeveridadAlerta, number> {
  const conteo: Record<SeveridadAlerta, number> = { URGENTE: 0, ATENCION: 0, INFO: 0 };
  for (const alerta of alertas) {
    conteo[alerta.severidad] += 1;
  }
  return conteo;
}

/** Los módulos que tienen alertas, sin repetir y en el orden en que aparecen. */
export function modulosConAlertas(alertas: readonly Alerta[]): IdModulo[] {
  return [...new Set(alertas.map((alerta) => alerta.modulo))];
}

/**
 * Las reglas apagadas que se muestran, con o sin casos (la fila guarda su
 * etiqueta); con filtro de módulo, solo las de ese módulo.
 */
export function reglasApagadasDe(
  reglas: readonly ReglaApagada[],
  modulo: IdModulo | undefined,
): ReglaApagada[] {
  return reglas
    .filter((regla) => modulo === undefined || regla.modulo === modulo)
    .sort((a, b) => a.etiquetaRegla.localeCompare(b.etiquetaRegla, "es-MX"));
}
