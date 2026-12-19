import type { EventoTimeline } from "@/components/shared";
import { repoClientes } from "@/modulos/catalogos";
import { mesDe, mesesDelPeriodo } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import {
  acumuladoPorDia,
  barrasPorDia,
  distribucionPorTipo,
  fechaDeRecoleccion,
  indicadoresDelMes,
  kgDeServicio,
  mesesDisponibles,
  type BarraDelDia,
  type IndicadoresDelMes,
  type KgDeTipo,
  type PuntoAcumulado,
} from "../dominio/indicadores";
import type { LlegadaEstimada } from "../dominio/llegada";
import { co2eDe } from "../dominio/residuos";
import { estaActivo, eventosDeTrazabilidad } from "../dominio/trazabilidad";
import type { ClasificacionDeResiduo, ServicioDeRecoleccion } from "../dominio/tipos";
import { CLIENTE_GENERADOR_DEMO_ID } from "./demo";
import { repoServiciosDeRecoleccion } from "./repositorios";
import { llegadasDelDia, rutaDeServicio, type RutaDeReparto } from "./rutas";

/*
 * Lectura del tablero de un cliente generador (paso 8): todo ya armado para
 * la pantalla. Lee con `listar()`, así que ve solo la sucursal activa, como el
 * resto del ERP.
 */

export interface ClienteGenerador {
  id: string;
  nombre: string;
}

/** Un servicio de la tabla del mes, con su ruta si la tiene y sigue existiendo. */
export interface FilaDeServicio {
  servicio: ServicioDeRecoleccion;
  /** La de recolección o, si no se ha recolectado, la programada. */
  fecha: FechaISO;
  kg: number;
  co2eKg: number;
  ruta?: RutaDeReparto;
}

export interface ServicioActivo {
  servicio: ServicioDeRecoleccion;
  ruta?: RutaDeReparto;
  llegada?: LlegadaEstimada;
}

export interface TableroDeRecoleccion {
  clientes: ClienteGenerador[];
  cliente?: ClienteGenerador;
  meses: string[];
  indicadores: IndicadoresDelMes;
  acumulado: PuntoAcumulado[];
  barras: BarraDelDia[];
  distribucion: Readonly<Record<ClasificacionDeResiduo, KgDeTipo[]>>;
  activo?: ServicioActivo;
  /** La línea de tiempo del último servicio con hitos. */
  ultimo?: { servicio: ServicioDeRecoleccion; eventos: EventoTimeline[] };
  serviciosDelMes: FilaDeServicio[];
}

/** La fecha con la que un servicio cuenta en la tabla y en el mes. */
function fechaDeServicio(servicio: ServicioDeRecoleccion): FechaISO {
  return fechaDeRecoleccion(servicio) ?? servicio.fecha;
}

/**
 * El mes del tablero en que cuenta una fecha: el suyo y, si cae después del
 * mes de `hoy`, el de `hoy`, que es el último al que llega el selector. Solo
 * un servicio sin recolectar puede tener fecha futura: se ve en el mes en curso.
 */
export function mesEnElTablero(fecha: FechaISO, hoy: FechaISO): string {
  const mes = mesDe(fecha);
  const actual = mesDe(hoy);
  return mes > actual ? actual : mes;
}

/**
 * Los meses del selector: los de `mesesDisponibles` (del primero con
 * recolecciones al de `hoy`) y, antes de ellos, los de cualquier servicio que
 * caiga más atrás, como un pendiente que se quedó sin recolectar a fin de mes.
 * Así todo servicio de la tabla tiene su mes al alcance de las flechas.
 */
function mesesDelTablero(
  delCliente: readonly ServicioDeRecoleccion[],
  hoy: FechaISO,
): string[] {
  const disponibles = mesesDisponibles(delCliente, hoy);
  const desde = delCliente
    .map((s) => mesEnElTablero(fechaDeServicio(s), hoy))
    .reduce((min, mes) => (mes < min ? mes : min), disponibles[0]);
  return mesesDelPeriodo(`${desde}-01`, hoy);
}

/**
 * El mes al que salta la pantalla al abrir un servicio: el suyo si está entre
 * los `meses` del tablero y, si no, el de `hoy`, que siempre es el último.
 * Así el selector nunca queda en un mes sin flechas.
 */
export function mesAlAbrir(
  fecha: FechaISO,
  meses: readonly string[],
  hoy: FechaISO,
): string {
  const mes = mesEnElTablero(fecha, hoy);
  return meses.includes(mes) ? mes : mesDe(hoy);
}

const masReciente = (a: ServicioDeRecoleccion, b: ServicioDeRecoleccion) =>
  b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio);

function ultimoMomento(servicio: ServicioDeRecoleccion): string {
  return servicio.hitos.reduce((max, h) => (h.momento > max ? h.momento : max), "");
}

async function servicioActivo(
  delCliente: readonly ServicioDeRecoleccion[],
  todos: readonly ServicioDeRecoleccion[],
): Promise<ServicioActivo | undefined> {
  const [servicio] = delCliente.filter(estaActivo).sort(masReciente);
  if (!servicio) return undefined;
  const ruta = await rutaDeServicio(servicio.rutaId);
  if (!ruta) return { servicio };
  return { servicio, ruta, llegada: llegadasDelDia(todos, [ruta]).get(servicio.id) };
}

/**
 * El tablero del cliente en el mes ("AAAA-MM"); un cliente sin servicios da
 * todo en cero. Sin cliente elegido, el demo si está en la lista de la
 * sucursal activa y, si no, el primero de la lista.
 */
export async function leerTableroDeRecoleccion(
  clienteElegido: string | undefined,
  mes: string,
  hoy: FechaISO,
): Promise<TableroDeRecoleccion> {
  const [todos, catalogo] = await Promise.all([
    repoServiciosDeRecoleccion.listar(),
    repoClientes.listar(),
  ]);
  const nombres = new Map(catalogo.map((c) => [c.id, c.nombre]));
  const clientes = [...new Set(todos.map((s) => s.clienteId))]
    .map((id) => ({ id, nombre: nombres.get(id) ?? id }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const clienteId =
    clienteElegido ??
    (clientes.some((c) => c.id === CLIENTE_GENERADOR_DEMO_ID)
      ? CLIENTE_GENERADOR_DEMO_ID
      : clientes[0]?.id);
  const delCliente = todos.filter((s) => s.clienteId === clienteId);

  const [ultimo] = delCliente
    .filter((s) => s.hitos.length > 0)
    .sort((a, b) => ultimoMomento(b).localeCompare(ultimoMomento(a)));

  const serviciosDelMes = await Promise.all(
    delCliente
      .filter((s) => mesEnElTablero(fechaDeServicio(s), hoy) === mes)
      .sort(
        (a, b) =>
          fechaDeServicio(b).localeCompare(fechaDeServicio(a)) ||
          b.folio.localeCompare(a.folio),
      )
      .map(async (servicio): Promise<FilaDeServicio> => {
        const ruta = await rutaDeServicio(servicio.rutaId);
        return {
          servicio,
          fecha: fechaDeServicio(servicio),
          kg: kgDeServicio(servicio),
          co2eKg: co2eDe(servicio.partidas),
          ...(ruta ? { ruta } : {}),
        };
      }),
  );

  const cliente = clientes.find((c) => c.id === clienteId);
  const activo = await servicioActivo(delCliente, todos);
  return {
    clientes,
    ...(cliente ? { cliente } : {}),
    meses: mesesDelTablero(delCliente, hoy),
    indicadores: indicadoresDelMes(delCliente, mes, hoy),
    acumulado: acumuladoPorDia(delCliente, mes),
    barras: barrasPorDia(delCliente, mes),
    distribucion: {
      MANEJO_ESPECIAL: distribucionPorTipo(delCliente, mes, "MANEJO_ESPECIAL"),
      PELIGROSO: distribucionPorTipo(delCliente, mes, "PELIGROSO"),
    },
    ...(activo ? { activo } : {}),
    ...(ultimo
      ? { ultimo: { servicio: ultimo, eventos: eventosDeTrazabilidad(ultimo) } }
      : {}),
    serviciosDelMes,
  };
}
