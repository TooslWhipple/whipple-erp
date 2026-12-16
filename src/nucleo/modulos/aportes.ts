import type { FechaISO } from "../tipos";
import { todosLosPermisos } from "./rutas";
import type { AporteDeModulo, ManifiestoModulo } from "./tipos";

type Cargador<T> = () => Promise<readonly T[]>;

/** Encadena dos cargadores perezosos: el combinado devuelve los de ambos, en orden. */
function encadenar<T>(
  primero: Cargador<T> | undefined,
  segundo: Cargador<T> | undefined,
): Cargador<T> | undefined {
  if (!primero || !segundo) {
    return primero ?? segundo;
  }
  return async () => {
    const [a, b] = await Promise.all([primero(), segundo()]);
    return [...a, ...b];
  };
}

type Semillas = ManifiestoModulo["autorizacionesDemo"];

function sumarSemillas(primero: Semillas, segundo: Semillas): Semillas {
  if (!primero || !segundo) {
    return primero ?? segundo;
  }
  return (hoy: FechaISO) => [...primero(hoy), ...segundo(hoy)];
}

type Tipos = ManifiestoModulo["tiposAutorizacion"];

function sumarTipos(primero: Tipos, segundo: Tipos): Tipos {
  if (!primero || !segundo) {
    return primero ?? segundo;
  }
  const repetido = Object.keys(segundo).find((tipo) => tipo in primero);
  if (repetido) {
    throw new Error(
      `El tipo de autorización ${repetido} está repetido en el registro de módulos.`,
    );
  }
  return { ...primero, ...segundo };
}

function aplicarAporte(
  manifiesto: ManifiestoModulo,
  aporte: AporteDeModulo,
): ManifiestoModulo {
  const soluciones = [...manifiesto.soluciones];
  for (const id of aporte.soluciones ?? []) {
    if (!soluciones.includes(id)) {
      soluciones.push(id);
    }
  }
  const combinado: ManifiestoModulo = {
    ...manifiesto,
    navegacion: [...manifiesto.navegacion, ...(aporte.navegacion ?? [])],
    recursos: [...manifiesto.recursos, ...(aporte.recursos ?? [])],
    soluciones,
  };
  const alertas = encadenar(manifiesto.alertas, aporte.alertas);
  const tareas = encadenar(manifiesto.tareas, aporte.tareas);
  const autorizacionesDemo = sumarSemillas(
    manifiesto.autorizacionesDemo,
    aporte.autorizacionesDemo,
  );
  const tiposAutorizacion = sumarTipos(
    manifiesto.tiposAutorizacion,
    aporte.tiposAutorizacion,
  );
  if (tiposAutorizacion) combinado.tiposAutorizacion = tiposAutorizacion;
  if (alertas) combinado.alertas = alertas;
  if (tareas) combinado.tareas = tareas;
  if (autorizacionesDemo) combinado.autorizacionesDemo = autorizacionesDemo;
  return combinado;
}

function primerRepetido(valores: readonly string[]): string | undefined {
  const vistos = new Set<string>();
  for (const valor of valores) {
    if (vistos.has(valor)) {
      return valor;
    }
    vistos.add(valor);
  }
  return undefined;
}

/**
 * Suma a cada manifiesto lo que le aportan otros sub-planes: navegación,
 * recursos, soluciones, nombres de tipos de autorización y autorizaciones de demostración; encadena sus alertas
 * y tareas. Lanza `Error` si un aporte apunta a un módulo sin manifiesto o si
 * el resultado repite una ruta, un código de permiso o un tipo de autorización.
 */
export function combinarManifiestos(
  manifiestos: readonly ManifiestoModulo[],
  aportes: readonly AporteDeModulo[],
): ManifiestoModulo[] {
  const porId = new Map(manifiestos.map((m) => [m.id, m]));
  for (const aporte of aportes) {
    const manifiesto = porId.get(aporte.modulo);
    if (!manifiesto) {
      throw new Error(
        `Hay un aporte al módulo ${aporte.modulo}, que no tiene manifiesto.`,
      );
    }
    porId.set(aporte.modulo, aplicarAporte(manifiesto, aporte));
  }
  const combinados = manifiestos.map((m) => porId.get(m.id) ?? m);

  const ruta = primerRepetido(combinados.flatMap((m) => m.navegacion.map((i) => i.ruta)));
  if (ruta) {
    throw new Error(`La ruta ${ruta} está repetida en el registro de módulos.`);
  }
  const permiso = primerRepetido(todosLosPermisos(combinados));
  if (permiso) {
    throw new Error(`El permiso ${permiso} está repetido en el registro de módulos.`);
  }
  const tipo = primerRepetido(
    combinados.flatMap((m) => Object.keys(m.tiposAutorizacion ?? {})),
  );
  if (tipo) {
    throw new Error(
      `El tipo de autorización ${tipo} está repetido en el registro de módulos.`,
    );
  }
  return combinados;
}
