import { repoClientes } from "@/modulos/catalogos";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import type { FechaISO } from "@/nucleo/tipos";

import { encuestasDelPeriodo, type EncuestaDeSatisfaccion } from "../dominio/encuestas";
import { repoEncuestas } from "./repositorios";

/** Lo que sabe el centro de inteligencia. */
export interface ContextoDeInteligencia {
  hoy: FechaISO;
  /** Las del periodo, de la sucursal activa o, con «Todas», de todas. */
  encuestas: readonly EncuestaDeSatisfaccion[];
  nombreDeCliente: (id: string) => string;
  nombreDeSucursal: (id: string) => string;
}

/** El nombre de cada fila por su id; si ya no existe, el propio id. */
function nombresPorId(
  filas: readonly { id: string; nombre: string }[],
): (id: string) => string {
  const nombres = new Map(filas.map((fila) => [fila.id, fila.nombre]));
  return (id) => nombres.get(id) ?? id;
}

/** Reúne una vez las encuestas del periodo y los nombres que citan. Solo lee. */
export async function cargarContextoDeInteligencia(): Promise<ContextoDeInteligencia> {
  const { hoy } = contextoDatos();
  const [encuestas, clientes, sucursales] = await Promise.all([
    repoEncuestas.listar(),
    repoClientes.listarTodas(),
    repoSucursales.listarTodas(),
  ]);
  return {
    hoy,
    encuestas: encuestasDelPeriodo(encuestas, hoy),
    nombreDeCliente: nombresPorId(clientes),
    nombreDeSucursal: nombresPorId(sucursales),
  };
}
