import { repoClientes } from "@/modulos/catalogos";
import {
  deudores,
  kpisCartera,
  repoCuentasPorCobrar,
  type KpisCartera,
} from "@/modulos/finanzas";
import { repoActivos, type Activo } from "@/modulos/mantenimiento";
import { repoServicios } from "@/modulos/proyectos";
import {
  matrizDeEficiencia,
  type FilaDeEficiencia,
  type GrupoDeTareas,
} from "@/modulos/tablero";
import { kpisEquipo, repoFacturasVenta, repoVentasHistoricas } from "@/modulos/ventas";
import type { Alerta } from "@/nucleo/alertas";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { solucionPrendida } from "@/nucleo/modulos/solucion-prendida";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";
import type { FechaISO } from "@/nucleo/tipos";

export interface DeudorConNombre {
  nombre: string;
  saldoVencido: number;
  diasDeAtraso: number;
}

/** Lo que sabe el copiloto de operación; una parte ausente es una solución apagada. */
export interface ContextoDeOperacion {
  hoy: FechaISO;
  /** El mes en curso contra el mes anterior completo. */
  ventas?: ReturnType<typeof kpisEquipo>;
  /** Los deudores, de mayor a menor saldo vencido. */
  cartera?: { kpis: KpisCartera; deudores: readonly DeudorConNombre[] };
  activos?: readonly Activo[];
  /** La pestaña «General» de la matriz de eficiencia. */
  eficiencia?: readonly FilaDeEficiencia[];
  /**
   * Las alertas que ve el usuario y sus tareas por módulo: las pone la pantalla
   * desde la bandeja (decisión 44). `undefined` es la solución apagada; una
   * lista vacía, que no hay nada pendiente.
   */
  alertas?: readonly Alerta[];
  grupos?: readonly GrupoDeTareas[];
  faltantes: readonly IdSolucion[];
}

async function leerVentas(hoy: FechaISO) {
  const [facturas, historicas] = await Promise.all([
    repoFacturasVenta.listar(),
    repoVentasHistoricas.listar(),
  ]);
  return kpisEquipo(facturas, historicas, hoy);
}

async function leerCartera(hoy: FechaISO) {
  const [cuentas, clientes] = await Promise.all([
    repoCuentasPorCobrar.listar(),
    repoClientes.listar(),
  ]);
  const nombres = new Map(clientes.map((c) => [c.id, c.nombre]));
  return {
    kpis: kpisCartera(cuentas, hoy),
    deudores: deudores(cuentas, hoy).map(({ terceroId, saldoVencido, diasDeAtraso }) => ({
      nombre: nombres.get(terceroId) ?? terceroId,
      saldoVencido,
      diasDeAtraso,
    })),
  };
}

/**
 * Reúne una vez ventas, cartera, equipos y eficiencia de la sucursal activa.
 * Las alertas no se leen aquí: las agrega la pantalla.
 */
export async function cargarContextoDeOperacion(): Promise<ContextoDeOperacion> {
  const { hoy } = contextoDatos();
  const [conVentas, conCartera, conActivos, conEficiencia] = await Promise.all([
    solucionPrendida("ventas-y-crm"),
    solucionPrendida("cuentas-por-cobrar-y-pagar"),
    solucionPrendida("busqueda-por-serie"),
    solucionPrendida("eficiencia-semanal"),
  ]);
  const [ventas, cartera, activos, servicios] = await Promise.all([
    conVentas ? leerVentas(hoy) : Promise.resolve(undefined),
    conCartera ? leerCartera(hoy) : Promise.resolve(undefined),
    conActivos ? repoActivos.listar() : Promise.resolve(undefined),
    conEficiencia ? repoServicios.listar() : Promise.resolve(undefined),
  ]);

  const faltantes: IdSolucion[] = [];
  if (!conVentas) faltantes.push("ventas-y-crm");
  if (!conCartera) faltantes.push("cuentas-por-cobrar-y-pagar");
  if (!conActivos) faltantes.push("busqueda-por-serie");
  if (!conEficiencia) faltantes.push("eficiencia-semanal");

  return {
    hoy,
    ...(ventas ? { ventas } : {}),
    ...(cartera ? { cartera } : {}),
    ...(activos ? { activos } : {}),
    ...(servicios ? { eficiencia: matrizDeEficiencia(servicios, "GENERAL", hoy) } : {}),
    faltantes,
  };
}
