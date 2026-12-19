import { repoClientes, type Cliente } from "@/modulos/catalogos";
import { resumenDeCreditoDeCliente, type ResumenDeCredito } from "@/modulos/finanzas";
import {
  repoRutas,
  visitasSugeridas,
  type CandidatoDeVisita,
  type RutaDeReparto,
} from "@/modulos/logistica";
import {
  agendaDelDia,
  fechasDeContacto,
  metaDe,
  periodosDelMes,
  repoAvisos,
  repoContactosDeCliente,
  repoCotizaciones,
  repoFacturasVenta,
  repoMetas,
  repoPedidos,
  repoProspectos,
  repoVentasHistoricas,
  ritmoDeVendedor,
  ultimoContactoDeCliente,
  vendedoresDeSucursal,
  ventasPorVendedor,
  type AgendaDelDia,
  type Cotizacion,
  type Pedido,
} from "@/modulos/ventas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { anioDe } from "@/nucleo/fechas";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { FechaISO } from "@/nucleo/tipos";

export interface VendedorDelEquipo {
  vendedorId: string;
  nombre: string;
  /** Venta del mes en curso. */
  venta: number;
  meta: number | undefined;
  /** Contra la meta, en fracción; `null` sin meta. */
  ritmo: number | null;
}

/** Lo que sabe el copiloto de ventas de un vendedor; una parte ausente es una solución apagada. */
export interface ContextoDeVentas {
  hoy: FechaISO;
  vendedorId: string;
  /** Los clientes activos del vendedor: el alcance de una pregunta por nombre. */
  clientes: readonly Cliente[];
  /** Nombres de clientes y prospectos por id, para los documentos. */
  nombres: ReadonlyMap<string, string>;
  agenda?: AgendaDelDia;
  visitas?: {
    rutas: readonly RutaDeReparto[];
    candidatos: readonly CandidatoDeVisita[];
  };
  /** Pedidos, cotizaciones y último contacto por cliente (`null` si nunca hubo). */
  ventas?: {
    pedidos: readonly Pedido[];
    cotizaciones: readonly Cotizacion[];
    contactos: ReadonlyMap<string, FechaISO | null>;
  };
  /** Crédito por cliente. */
  creditos?: ReadonlyMap<string, ResumenDeCredito>;
  /** Solo en el perfil Supervisor. */
  equipo?: readonly VendedorDelEquipo[];
  faltantes: readonly IdSolucion[];
}

async function leerVisitas(vendedorId: string) {
  const [rutas, candidatos] = await Promise.all([
    repoRutas.listar(),
    visitasSugeridas(vendedorId),
  ]);
  return { rutas, candidatos };
}

async function leerVentas(vendedorId: string, clientes: readonly Cliente[]) {
  const [pedidos, cotizaciones, contactos, prospectos, avisos] = await Promise.all([
    repoPedidos.listar(),
    repoCotizaciones.listar(),
    repoContactosDeCliente.listarTodas(),
    repoProspectos.listarTodas(),
    repoAvisos.listarTodas(),
  ]);
  return {
    pedidos: pedidos.filter((p) => p.vendedorId === vendedorId),
    cotizaciones: cotizaciones.filter((c) => c.vendedorId === vendedorId),
    contactos: new Map(
      clientes.map(({ id }) => [
        id,
        ultimoContactoDeCliente(fechasDeContacto(id, { contactos, prospectos, avisos })),
      ]),
    ),
  };
}

async function leerCreditos(clientes: readonly Cliente[]) {
  const resumenes = await Promise.all(
    clientes.map(({ id }) => resumenDeCreditoDeCliente(id)),
  );
  return new Map(resumenes.map((resumen) => [resumen.clienteId, resumen]));
}

/** Los vendedores de la sucursal activa con su venta del mes, su meta y su ritmo. */
async function leerEquipo(
  hoy: FechaISO,
  sucursalActivaId: string | null,
): Promise<VendedorDelEquipo[]> {
  const [usuarios, facturas, historicas, metas] = await Promise.all([
    repoUsuarios.listar(),
    repoFacturasVenta.listar(),
    repoVentasHistoricas.listar(),
    repoMetas.listar(),
  ]);
  const { desde, hasta } = periodosDelMes(hoy).actual;
  const ventas = new Map(
    ventasPorVendedor(facturas, historicas, desde, hasta).map((v) => [
      v.vendedorId,
      v.total,
    ]),
  );
  return vendedoresDeSucursal(usuarios, sucursalActivaId).map(({ id, nombre }) => {
    const venta = ventas.get(id) ?? 0;
    const meta = metaDe(metas, id, anioDe(hoy));
    return { vendedorId: id, nombre, venta, meta, ritmo: ritmoDeVendedor(venta, meta) };
  });
}

/**
 * Reúne una vez lo que responde el copiloto de ventas sobre un vendedor y, con
 * `equipo`, sobre los vendedores de la sucursal activa. Solo lee.
 */
export async function cargarContextoDeVentas(
  vendedorId: string,
  equipo: boolean,
): Promise<ContextoDeVentas> {
  const { hoy, sucursalActivaId } = contextoDatos();
  const [conAgenda, conRuta, conVentas, conCredito] = await Promise.all([
    solucionPrendida("agenda-priorizada"),
    solucionPrendida("ruta-del-dia"),
    solucionPrendida("ventas-y-crm"),
    solucionPrendida("credito-y-estado-de-cuenta"),
  ]);
  const [todos, prospectos] = await Promise.all([
    repoClientes.listar(),
    repoProspectos.listarTodas(),
  ]);
  const clientes = todos.filter((c) => c.activo && c.vendedorId === vendedorId);
  const [agenda, visitas, ventas, creditos, delEquipo] = await Promise.all([
    conAgenda
      ? agendaDelDia({ usuarioId: vendedorId, verEquipo: false, verIdentidad: false })
      : Promise.resolve(undefined),
    conRuta ? leerVisitas(vendedorId) : Promise.resolve(undefined),
    conVentas ? leerVentas(vendedorId, clientes) : Promise.resolve(undefined),
    conCredito ? leerCreditos(clientes) : Promise.resolve(undefined),
    equipo && conVentas ? leerEquipo(hoy, sucursalActivaId) : Promise.resolve(undefined),
  ]);

  const faltantes: IdSolucion[] = [];
  if (!conAgenda) faltantes.push("agenda-priorizada");
  if (!conRuta) faltantes.push("ruta-del-dia");
  if (!conVentas) faltantes.push("ventas-y-crm");
  if (!conCredito) faltantes.push("credito-y-estado-de-cuenta");

  return {
    hoy,
    vendedorId,
    clientes,
    nombres: new Map([
      ...todos.map((c) => [c.id, c.nombre] as const),
      ...prospectos.map((p) => [p.id, p.empresa] as const),
    ]),
    ...(agenda ? { agenda } : {}),
    ...(visitas ? { visitas } : {}),
    ...(ventas ? { ventas } : {}),
    ...(creditos ? { creditos } : {}),
    ...(delEquipo ? { equipo: delEquipo } : {}),
    faltantes,
  };
}
