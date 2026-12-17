import {
  contratosVigentesDeOficina,
  type ContratoDeOficina,
  type Espacio,
  type SedeDeEspacios,
} from "@/modulos/espacios";
import {
  contratoVigenteDe,
  type ContratoRenta,
  type Local,
  type Plaza,
} from "@/modulos/inmuebles";
import type { FechaISO } from "@/nucleo/tipos";

import type { InmuebleDelCliente } from "./tipos";

/*
 * Los locales y oficinas que renta el cliente (decisión 15): cada uno con su
 * contrato vigente, sin precio de lista, mínimo, regla ni renta planeada.
 */

/** Los locales con contrato vigente del cliente, con su plaza. */
export function localesDelCliente(
  clienteId: string,
  locales: readonly Local[],
  contratos: readonly ContratoRenta[],
  plazas: readonly Plaza[],
  hoy: FechaISO,
): InmuebleDelCliente[] {
  const nombreDePlaza = new Map(plazas.map((plaza) => [plaza.id, plaza.nombre]));
  return locales.flatMap((local): InmuebleDelCliente[] => {
    const contrato = contratoVigenteDe(local.id, contratos, hoy);
    if (!contrato || contrato.clienteId !== clienteId) return [];
    return [
      {
        clave: `local:${local.id}`,
        tipo: "LOCAL",
        nombre: local.nombreComercial ?? `Local ${local.codigo}`,
        lugar: `${nombreDePlaza.get(local.plazaId) ?? local.plazaId} · Local ${local.codigo}`,
        rentaMensual: contrato.rentaMensual,
        desde: contrato.inicio,
        hasta: contrato.fin,
        plazaId: local.plazaId,
        localId: local.id,
      },
    ];
  });
}

/** Las oficinas con contrato vigente del cliente, con su sede. */
export function oficinasDelCliente(
  clienteId: string,
  espacios: readonly Espacio[],
  contratos: readonly ContratoDeOficina[],
  sedes: readonly SedeDeEspacios[],
  hoy: FechaISO,
): InmuebleDelCliente[] {
  const espacioPorId = new Map(espacios.map((espacio) => [espacio.id, espacio]));
  const nombreDeSede = new Map(sedes.map((sede) => [sede.id, sede.nombre]));
  return contratosVigentesDeOficina(contratos, hoy)
    .filter((contrato) => contrato.clienteId === clienteId)
    .flatMap((contrato): InmuebleDelCliente[] => {
      const espacio = espacioPorId.get(contrato.espacioId);
      if (!espacio) return [];
      return [
        {
          clave: `oficina:${espacio.id}`,
          tipo: "OFICINA",
          nombre: espacio.nombre,
          lugar: `${nombreDeSede.get(espacio.sedeId) ?? espacio.sedeId} · ${espacio.nombre}`,
          rentaMensual: contrato.rentaMensual,
          desde: contrato.inicio,
          hasta: contrato.fin,
          espacioId: espacio.id,
        },
      ];
    });
}

/** Las sedes donde el cliente tiene una oficina con contrato vigente. */
export function sedesDelCliente(
  oficinas: readonly InmuebleDelCliente[],
  espacios: readonly Espacio[],
): Set<string> {
  const sedeDe = new Map(espacios.map((espacio) => [espacio.id, espacio.sedeId]));
  return new Set(
    oficinas.flatMap((oficina) => {
      const sedeId = oficina.espacioId ? sedeDe.get(oficina.espacioId) : undefined;
      return sedeId ? [sedeId] : [];
    }),
  );
}
