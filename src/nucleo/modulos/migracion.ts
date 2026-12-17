import {
  PAQUETES,
  modulosActivosDe,
  paqueteDeSoluciones,
  solucionesDePaquete,
  solucionesSiempreActivas,
  type IdPaquete,
} from "./paquetes";
import {
  SOLUCIONES,
  solucionDe,
  solucionesDisponibles,
  type IdSolucion,
} from "./soluciones";
import type { IdModulo, ManifiestoModulo } from "./tipos";

/** Lo que la configuración guarda de las soluciones, ya consistente con el registro. */
export interface ConfiguracionDeSoluciones {
  solucionesActivas: readonly IdSolucion[];
  paquete: IdPaquete | "personalizado";
  modulosActivos: readonly IdModulo[];
}

/** Los diez módulos de la versión 1: si estaban todos, la empresa usaba el paquete completo. */
const MODULOS_VERSION_1: readonly IdModulo[] = [
  "tablero",
  "proyectos",
  "obra",
  "finanzas",
  "ventas",
  "compras",
  "inventario",
  "contabilidad",
  "catalogos",
  "administracion",
];

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textos(valor: unknown): string[] {
  return Array.isArray(valor)
    ? valor.filter((v): v is string => typeof v === "string")
    : [];
}

function esPaquete(valor: unknown): valor is IdPaquete {
  return PAQUETES.some((p) => p.id === valor);
}

function esSolucion(valor: string): valor is IdSolucion {
  return SOLUCIONES.some((s) => s.id === valor);
}

/**
 * Sube un estado guardado a la versión 2. Desde la versión 1, las soluciones
 * activas son las disponibles de los módulos que estaban encendidos; el
 * paquete queda «completo» si estaban los diez y «personalizado» si no. El
 * perfil y los módulos guardados se descartan: `normalizarConfiguracion` los
 * recalcula al rehidratar.
 */
export function migrarConfiguracion(
  persistido: unknown,
  version: number,
  modulos: readonly ManifiestoModulo[],
): Record<string, unknown> {
  const estado = esObjeto(persistido) ? persistido : {};
  if (version >= 2) {
    return estado;
  }
  const encendidos = textos(estado.modulosActivos);
  const resto = { ...estado };
  delete resto.modulosActivos;
  delete resto.perfil;
  const completo = MODULOS_VERSION_1.every((id) => encendidos.includes(id));
  return {
    ...resto,
    solucionesActivas: solucionesDisponibles(modulos).filter((id) =>
      encendidos.includes(solucionDe(id).modulo),
    ),
    paquete: completo ? "completo" : "personalizado",
  };
}

/**
 * Deja las soluciones de un estado guardado consistentes con el registro: con
 * un paquete elegido las recalcula (así aparece lo recién construido); si es
 * «personalizado», descarta las que no están disponibles, agrega las que
 * siempre van prendidas y deriva el paquete del conjunto que queda
 * (`paqueteDeSoluciones`). `modulosActivos` se recalcula siempre.
 */
export function normalizarConfiguracion(
  persistido: unknown,
  modulos: readonly ManifiestoModulo[],
): ConfiguracionDeSoluciones {
  const estado = esObjeto(persistido) ? persistido : {};
  let paquete: IdPaquete | "personalizado" = "completo";
  let solucionesActivas: IdSolucion[];
  if (estado.paquete === "personalizado" && Array.isArray(estado.solucionesActivas)) {
    const disponibles = new Set(solucionesDisponibles(modulos));
    const guardadas = new Set(
      textos(estado.solucionesActivas)
        .filter(esSolucion)
        .filter((id) => disponibles.has(id)),
    );
    for (const fija of solucionesSiempreActivas(modulos)) {
      guardadas.add(fija);
    }
    solucionesActivas = SOLUCIONES.map((s) => s.id).filter((id) => guardadas.has(id));
    paquete = paqueteDeSoluciones(solucionesActivas, modulos);
  } else {
    if (esPaquete(estado.paquete)) {
      paquete = estado.paquete;
    }
    solucionesActivas = solucionesDePaquete(paquete, modulos);
  }
  return {
    solucionesActivas,
    paquete,
    modulosActivos: modulosActivosDe(solucionesActivas, modulos),
  };
}
