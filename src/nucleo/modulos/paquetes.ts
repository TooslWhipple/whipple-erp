import {
  AREAS,
  SOLUCIONES,
  solucionDe,
  solucionesDisponibles,
  type AreaSolucion,
  type IdSolucion,
} from "./soluciones";
import type { IdModulo, ManifiestoModulo } from "./tipos";

export type IdPaquete =
  "constructora" | "distribuidora" | "plazas" | "servicios-industriales" | "completo";

/** Un paquete prende las soluciones disponibles de sus áreas (y siempre las de Plataforma). */
export interface Paquete {
  id: IdPaquete;
  nombre: string;
  descripcion: string;
  areas: readonly AreaSolucion[];
}

export const PAQUETES: readonly Paquete[] = [
  {
    id: "constructora",
    nombre: "Constructora",
    descripcion: "Obra, terrenos, mantenimiento y campo, con finanzas y abasto.",
    areas: [
      "Proyectos y obra",
      "Inmobiliario y terrenos",
      "Mantenimiento y activos",
      "Campo y logística",
      "Finanzas y SAT",
      "Compras e inventario",
      "Dirección y analítica",
      "IA y agentes",
    ],
  },
  {
    id: "distribuidora",
    nombre: "Distribuidora",
    descripcion: "Vende, compra, almacena y reparte; sin proyectos ni obra.",
    areas: [
      "Ventas y CRM",
      "Compras e inventario",
      "Campo y logística",
      "Finanzas y SAT",
      "IA y agentes",
      "Dirección y analítica",
    ],
  },
  {
    id: "plazas",
    nombre: "Plazas e inmobiliarias",
    descripcion: "Locales, rentas y mantenimiento, con portales para clientes.",
    areas: [
      "Inmobiliario y terrenos",
      "Mantenimiento y activos",
      "Finanzas y SAT",
      "Portales y clientes",
      "Dirección y analítica",
    ],
  },
  {
    id: "servicios-industriales",
    nombre: "Servicios industriales",
    descripcion: "Mantenimiento, cuadrillas de campo, proyectos y personal.",
    areas: [
      "Mantenimiento y activos",
      "Campo y logística",
      "Proyectos y obra",
      "RH y personal",
      "IA y agentes",
    ],
  },
  {
    id: "completo",
    nombre: "Completo",
    descripcion: "Todas las soluciones disponibles.",
    areas: AREAS,
  },
];

export function paqueteDe(id: IdPaquete): Paquete {
  const paquete = PAQUETES.find((p) => p.id === id);
  if (!paquete) {
    throw new Error(`El paquete ${id} no existe.`);
  }
  return paquete;
}

/** La solución que, una vez disponible, nunca se apaga: resuelve excepciones y sobregiros. */
const AUTORIZACIONES: IdSolucion = "autorizaciones";

type Revision = { puede: true } | { puede: false; motivo: string };

function enOrdenDelCatalogo(ids: ReadonlySet<IdSolucion>): IdSolucion[] {
  return SOLUCIONES.map((s) => s.id).filter((id) => ids.has(id));
}

function basesDe(modulo: IdModulo): IdSolucion[] {
  return SOLUCIONES.filter((s) => s.modulo === modulo && s.tipo === "BASE").map(
    (s) => s.id,
  );
}

/** La primera solución base del módulo, en el orden del catálogo (la que entra al requerirlo). */
function primeraBase(modulo: IdModulo): IdSolucion | undefined {
  return basesDe(modulo)[0];
}

/** Las soluciones que siempre están prendidas: las bases de los esenciales y `autorizaciones` si existe. */
export function solucionesSiempreActivas(
  modulos: readonly ManifiestoModulo[],
): IdSolucion[] {
  const fijas = modulos.filter((m) => m.esencial).flatMap((m) => basesDe(m.id));
  if (solucionesDisponibles(modulos).includes(AUTORIZACIONES)) {
    fijas.push(AUTORIZACIONES);
  }
  return fijas;
}

/** Los módulos que requieren, de forma transitiva, los de `origen` (sin incluirlos). */
function requeridosDe(
  origen: readonly IdModulo[],
  modulos: readonly ManifiestoModulo[],
): IdModulo[] {
  const vistos = new Set<IdModulo>();
  const pendientes = [...origen];
  for (let actual = pendientes.pop(); actual !== undefined; actual = pendientes.pop()) {
    const manifiesto = modulos.find((m) => m.id === actual);
    for (const requerido of manifiesto?.requiere ?? []) {
      if (!vistos.has(requerido)) {
        vistos.add(requerido);
        pendientes.push(requerido);
      }
    }
  }
  return [...vistos];
}

/**
 * Agrega a `activas` la primera base de cada módulo que requieren (de forma
 * transitiva) los módulos de `origen`, si ese módulo no tiene ninguna base activa.
 */
function agregarBasesRequeridas(
  activas: Set<IdSolucion>,
  origen: readonly IdModulo[],
  modulos: readonly ManifiestoModulo[],
): void {
  for (const requerido of requeridosDe(origen, modulos)) {
    const base = primeraBase(requerido);
    if (base && !basesDe(requerido).some((id) => activas.has(id))) {
      activas.add(base);
    }
  }
}

/**
 * Las soluciones que prende un paquete: las disponibles de sus áreas y de
 * Plataforma, las bases de los esenciales y la primera base de cada módulo que
 * esas soluciones requieren.
 */
export function solucionesDePaquete(
  id: IdPaquete,
  modulos: readonly ManifiestoModulo[],
): IdSolucion[] {
  const areas = new Set<AreaSolucion>([...paqueteDe(id).areas, "Plataforma"]);
  const activas = new Set<IdSolucion>(
    solucionesDisponibles(modulos).filter((s) => areas.has(solucionDe(s).area)),
  );
  for (const fija of solucionesSiempreActivas(modulos)) {
    activas.add(fija);
  }
  const origen = [...activas].map((s) => solucionDe(s).modulo);
  agregarBasesRequeridas(activas, origen, modulos);
  return enOrdenDelCatalogo(activas);
}

/**
 * El paquete que corresponde a un conjunto de soluciones prendidas: el primero
 * de `PAQUETES` cuyas soluciones son exactamente esas, o «personalizado» si
 * ninguno coincide. Así, apagar una solución y volver a prenderla regresa al
 * paquete del que se partió.
 */
export function paqueteDeSoluciones(
  activas: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
): IdPaquete | "personalizado" {
  const conjunto = new Set(activas);
  const coincide = PAQUETES.find((paquete) => {
    const delPaquete = solucionesDePaquete(paquete.id, modulos);
    return (
      delPaquete.length === conjunto.size && delPaquete.every((id) => conjunto.has(id))
    );
  });
  return coincide?.id ?? "personalizado";
}

/**
 * Los módulos activos, en el orden del registro: los esenciales, los que
 * tienen alguna solución activa y los que estos requieren.
 */
export function modulosActivosDe(
  soluciones: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
): IdModulo[] {
  const conSolucion = new Set(soluciones.map((s) => solucionDe(s).modulo));
  const directos = modulos
    .filter((m) => m.esencial || conSolucion.has(m.id))
    .map((m) => m.id);
  const activos = new Set<IdModulo>([...directos, ...requeridosDe(directos, modulos)]);
  return modulos.map((m) => m.id).filter((id) => activos.has(id));
}

/**
 * Las soluciones activas después de prender `id`: la propia y la primera base
 * de cada módulo requerido (de forma transitiva) que no tenga ninguna base activa.
 */
export function alEncenderSolucion(
  id: IdSolucion,
  activas: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
): IdSolucion[] {
  const resultado = new Set<IdSolucion>([...activas, id]);
  agregarBasesRequeridas(resultado, [solucionDe(id).modulo], modulos);
  return enOrdenDelCatalogo(resultado);
}

/**
 * Si la solución se puede apagar: no si es base de un módulo esencial, si es
 * `autorizaciones` o si es la primera base de un módulo que otro módulo activo requiere.
 */
export function puedeApagarseSolucion(
  id: IdSolucion,
  activas: readonly IdSolucion[],
  modulos: readonly ManifiestoModulo[],
): Revision {
  const solucion = solucionDe(id);
  if (solucionesSiempreActivas(modulos).includes(id)) {
    return {
      puede: false,
      motivo:
        id === AUTORIZACIONES
          ? `${solucion.nombre} siempre está prendida: ahí se resuelven las solicitudes pendientes.`
          : `${solucion.nombre} es parte de un módulo esencial y siempre está prendida.`,
    };
  }
  if (primeraBase(solucion.modulo) !== id) {
    return { puede: true };
  }
  const restantes = activas.filter((s) => s !== id);
  const activos = modulosActivosDe(restantes, modulos);
  const dependientes = modulos.filter(
    (m) =>
      m.id !== solucion.modulo &&
      activos.includes(m.id) &&
      m.requiere.includes(solucion.modulo),
  );
  if (dependientes.length > 0) {
    const nombres = dependientes.map((m) => m.nombre).join(", ");
    return {
      puede: false,
      motivo: `Primero apaga ${nombres}: ${dependientes.length === 1 ? "la necesita" : "la necesitan"}.`,
    };
  }
  return { puede: true };
}
