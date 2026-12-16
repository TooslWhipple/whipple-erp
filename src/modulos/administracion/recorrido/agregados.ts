import type { IdPaquete } from "@/nucleo/modulos/paquetes";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import type { ManifiestoModulo } from "@/nucleo/modulos/tipos";
import type { Usuario } from "@/nucleo/sesion/tipos";

import type { PasoDeRecorrido, RecorridoDePaquete } from "./tipos";

/*
 * Vista-modelo pura del Recorrido de demo: qué pasos se ven con las
 * soluciones prendidas, cuáles ya se vieron y cuál sigue. No lee el registro
 * ni los stores: recibe todo como argumento.
 */

/** La clave con que se guarda un paso visto: `"<paquete>/<flujo>/<paso>"`. */
export function claveDePaso(paquete: IdPaquete, flujoId: string, pasoId: string): string {
  return `${paquete}/${flujoId}/${pasoId}`;
}

export interface PasoVisible {
  paso: PasoDeRecorrido;
  clave: string;
  /** El nombre de la pantalla, tal como lo da el menú. */
  pantalla: string;
  visto: boolean;
}

export interface FlujoVisible {
  id: string;
  titulo: string;
  gancho: string;
  pasos: PasoVisible[];
  vistos: number;
}

export interface VistaDeRecorrido {
  paquete: IdPaquete;
  frase: string;
  diferenciador: string;
  /** Solo los flujos con algún paso visible. */
  flujos: FlujoVisible[];
  /** Pasos visibles. */
  total: number;
  /** Pasos visibles ya vistos. */
  vistos: number;
  /** Pasos que no se muestran: su solución está apagada o su pantalla no existe. */
  omitidos: number;
}

function pasoActivo(paso: PasoDeRecorrido, activas: ReadonlySet<IdSolucion>): boolean {
  return [paso.solucion, ...(paso.requiereTambien ?? [])].every((id) => activas.has(id));
}

/**
 * El recorrido de un paquete con lo que hoy se puede enseñar: un paso sale si
 * su solución y las de `requiereTambien` están prendidas y su ruta es de una
 * pantalla del menú. Un flujo sin pasos visibles se oculta.
 */
export function vistaDeRecorrido(entrada: {
  recorrido: RecorridoDePaquete;
  activas: readonly IdSolucion[];
  vistos: readonly string[];
  modulos: readonly ManifiestoModulo[];
}): VistaDeRecorrido {
  const { recorrido, modulos } = entrada;
  const activas = new Set(entrada.activas);
  const vistos = new Set(entrada.vistos);
  let omitidos = 0;
  const flujos: FlujoVisible[] = [];
  for (const flujo of recorrido.flujos) {
    const pasos: PasoVisible[] = [];
    for (const paso of flujo.pasos) {
      const resuelta = resolverRuta(paso.ruta, modulos);
      if (resuelta?.item.ruta !== paso.ruta || !pasoActivo(paso, activas)) {
        omitidos += 1;
        continue;
      }
      const clave = claveDePaso(recorrido.paquete, flujo.id, paso.id);
      pasos.push({
        paso,
        clave,
        pantalla: resuelta.item.etiqueta,
        visto: vistos.has(clave),
      });
    }
    if (pasos.length === 0) continue;
    flujos.push({
      id: flujo.id,
      titulo: flujo.titulo,
      gancho: flujo.gancho,
      pasos,
      vistos: pasos.filter((p) => p.visto).length,
    });
  }
  return {
    paquete: recorrido.paquete,
    frase: recorrido.frase,
    diferenciador: recorrido.diferenciador,
    flujos,
    total: flujos.reduce((suma, flujo) => suma + flujo.pasos.length, 0),
    vistos: flujos.reduce((suma, flujo) => suma + flujo.vistos, 0),
    omitidos,
  };
}

/** Marca la clave si no estaba vista y la desmarca si ya lo estaba. */
export function alternarVisto(vistos: readonly string[], clave: string): string[] {
  return vistos.includes(clave) ? vistos.filter((v) => v !== clave) : [...vistos, clave];
}

/** Las claves vistas sin las del paquete dado. */
export function sinVistosDe(vistos: readonly string[], paquete: IdPaquete): string[] {
  const prefijo = `${paquete}/`;
  return vistos.filter((v) => !v.startsWith(prefijo));
}

/** El primer paso sin ver, en el orden del recorrido; `undefined` si todo está visto. */
export function siguientePaso(vista: VistaDeRecorrido): PasoVisible | undefined {
  for (const flujo of vista.flujos) {
    const pendiente = flujo.pasos.find((p) => !p.visto);
    if (pendiente) return pendiente;
  }
  return undefined;
}

/** Nombre y cargo del usuario demo sugerido; `undefined` si ya no existe. */
export function personaDePaso(
  usuarios: readonly Usuario[],
  paso: PasoDeRecorrido,
): { nombre: string; cargo: string } | undefined {
  const usuario = usuarios.find((u) => u.id === paso.usuarioId);
  return usuario ? { nombre: usuario.nombre, cargo: usuario.cargo } : undefined;
}
