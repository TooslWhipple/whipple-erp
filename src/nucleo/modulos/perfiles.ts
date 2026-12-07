import type { IdModulo, ManifiestoModulo } from "./tipos";

export type IdPerfil = "constructora" | "comercializadora" | "servicios";

export interface Perfil {
  id: IdPerfil;
  nombre: string;
  descripcion: string;
  modulos: readonly IdModulo[];
}

const MODULOS_COMPLETOS: readonly IdModulo[] = [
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

export const PERFILES: readonly Perfil[] = [
  {
    id: "constructora",
    nombre: "Constructora",
    descripcion: "Todos los módulos, con proyectos y control de obra.",
    modulos: MODULOS_COMPLETOS,
  },
  {
    id: "comercializadora",
    nombre: "Comercializadora",
    descripcion: "Compra, almacena y vende; sin proyectos ni obra.",
    modulos: MODULOS_COMPLETOS.filter((id) => id !== "proyectos" && id !== "obra"),
  },
  {
    id: "servicios",
    nombre: "Servicios",
    descripcion: "Vende y cobra servicios; sin proyectos, obra, compras ni inventario.",
    modulos: MODULOS_COMPLETOS.filter(
      (id) => !["proyectos", "obra", "compras", "inventario"].includes(id),
    ),
  },
];

/** Los módulos que enciende un perfil. */
export function modulosDePerfil(id: IdPerfil): IdModulo[] {
  const perfil = PERFILES.find((p) => p.id === id);
  return perfil ? [...perfil.modulos] : [...MODULOS_COMPLETOS];
}

/** Si el módulo se puede apagar: no si es esencial o si otro módulo encendido lo requiere. */
export function puedeApagarse(
  id: IdModulo,
  activos: readonly IdModulo[],
  modulos: readonly ManifiestoModulo[],
): { puede: true } | { puede: false; motivo: string } {
  const manifiesto = modulos.find((m) => m.id === id);
  if (manifiesto?.esencial) {
    return { puede: false, motivo: `${manifiesto.nombre} es un módulo esencial.` };
  }
  const dependientes = modulos.filter(
    (m) => m.id !== id && activos.includes(m.id) && m.requiere.includes(id),
  );
  if (dependientes.length > 0) {
    const nombres = dependientes.map((m) => m.nombre).join(", ");
    return {
      puede: false,
      motivo: `Primero apaga ${nombres}: ${dependientes.length === 1 ? "lo necesita" : "lo necesitan"}.`,
    };
  }
  return { puede: true };
}

/** Los módulos activos después de encender `id`, junto con todo lo que requiere (en el orden del registro). */
export function alEncender(
  id: IdModulo,
  activos: readonly IdModulo[],
  modulos: readonly ManifiestoModulo[],
): IdModulo[] {
  const encendidos = new Set<IdModulo>(activos);
  const pendientes: IdModulo[] = [id];
  while (pendientes.length > 0) {
    const actual = pendientes.pop() as IdModulo;
    if (encendidos.has(actual) && actual !== id) {
      continue;
    }
    encendidos.add(actual);
    const manifiesto = modulos.find((m) => m.id === actual);
    for (const requerido of manifiesto?.requiere ?? []) {
      if (!encendidos.has(requerido)) {
        pendientes.push(requerido);
      }
    }
  }
  return modulos.map((m) => m.id).filter((m) => encendidos.has(m));
}
