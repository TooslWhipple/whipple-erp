import { semillaClientes } from "@/modulos/catalogos";
import {
  anioDe,
  diasEntre,
  finDeMes,
  inicioDeMes,
  mesDe,
  sumarDias,
  sumarMeses,
} from "@/nucleo/fechas";
import { siguienteFolio } from "@/nucleo/folios";
import { crearPrng, semillaDeTexto, type Prng } from "@/nucleo/prng";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { horaDe } from "../../dominio/horario";
import { HITOS_DE_TRAZABILIDAD } from "../dominio/trazabilidad";
import {
  PREFIJO_FOLIO_RECOLECCION,
  type HitoDeServicio,
  type IdResiduo,
  type PartidaDeResiduo,
  type ServicioDeRecoleccion,
} from "../dominio/tipos";
import { TIPO_DE_RESIDUO } from "../dominio/residuos";
import {
  CLIENTE_GENERADOR_DEMO_ID,
  CLIENTES_GENERADORES_DEMO,
  type ClienteGeneradorDemo,
} from "./demo";

/*
 * Semillas de recolección (decisión 15): seis clientes generadores con entre
 * cuatro y seis recolecciones en cada uno de los tres últimos meses (el de hoy,
 * hasta ayer) y un servicio pendiente cada uno. Las fechas salen de `hoy`. La semilla
 * nunca deja servicios asignados ni en camino (los crea la tarea o la
 * operación) ni con ruta: la historia es previa a las rutas de la demo.
 */

/** Meses de historia: el de hoy y los dos anteriores. */
const MESES_DE_HISTORIA = 3;
/** Hasta cuántos días atrás una recolección todavía no completa su trazabilidad. */
const DIAS_DE_TRAZABILIDAD_PARCIAL = 3;

/** El momento de `fecha` a esos minutos desde la medianoche, en la hora de Monterrey. */
function momento(fecha: FechaISO, minutos: number): MomentoISO {
  return `${fecha}T${horaDe(minutos)}:00-06:00`;
}

/** Kilos de un tipo en una recolección: más de manejo especial que de peligrosos. */
function kilos(prng: Prng, tipo: IdResiduo): number {
  return TIPO_DE_RESIDUO[tipo].clasificacion === "PELIGROSO"
    ? prng.entero(2, 12) * 5
    : prng.entero(12, 34) * 5;
}

/**
 * Los hitos de una recolección del `fecha`: los cuatro si tiene más de tres
 * días (salida y planta al día siguiente) y, si no, de uno a tres, todos ese
 * día. `completa` fuerza los cuatro en el mismo día.
 */
function hitosDe(
  prng: Prng,
  fecha: FechaISO,
  diasAtras: number,
  completa: boolean,
): HitoDeServicio[] {
  const recolectado = prng.entero(9 * 60, 12 * 60);
  if (completa) {
    return HITOS_DE_TRAZABILIDAD.map((estado, i) => ({
      estado,
      momento: momento(fecha, recolectado + i * 180),
    }));
  }
  const almacen = recolectado + prng.entero(120, 240);
  if (diasAtras > DIAS_DE_TRAZABILIDAD_PARCIAL) {
    const siguiente = sumarDias(fecha, 1);
    const salida = prng.entero(8 * 60, 11 * 60);
    return [
      { estado: "RECOLECTADO", momento: momento(fecha, recolectado) },
      { estado: "EN_ALMACEN", momento: momento(fecha, almacen) },
      { estado: "SALIO_DE_ALMACEN", momento: momento(siguiente, salida) },
      {
        estado: "EN_PLANTA",
        momento: momento(siguiente, salida + prng.entero(180, 300)),
      },
    ];
  }
  const cuantos = prng.entero(1, 3);
  return HITOS_DE_TRAZABILIDAD.slice(0, cuantos).map((estado, i) => ({
    estado,
    momento: momento(fecha, i === 0 ? recolectado : almacen + (i - 1) * 150),
  }));
}

/** El cliente demo entrega todos sus residuos en cada servicio: del orden de 1.8 t al mes. */
function partidasDe(prng: Prng, cliente: ClienteGeneradorDemo): PartidaDeResiduo[] {
  const cuantos =
    cliente.clienteId === CLIENTE_GENERADOR_DEMO_ID
      ? cliente.residuos.length
      : prng.entero(2, cliente.residuos.length);
  return cliente.residuos
    .slice(0, cuantos)
    .map((tipo) => ({ tipo, kg: kilos(prng, tipo) }));
}

/** Fechas de recolección de un mes: entre cuatro y seis días distintos, todos antes de hoy. */
function fechasDelMes(prng: Prng, primerDia: FechaISO, hoy: FechaISO): FechaISO[] {
  const ayer = sumarDias(hoy, -1);
  const ultimo = finDeMes(primerDia) < ayer ? finDeMes(primerDia) : ayer;
  const dias = diasEntre(primerDia, ultimo) + 1;
  const candidatas = Array.from({ length: Math.max(0, dias) }, (_, i) =>
    sumarDias(primerDia, i),
  );
  return prng.barajar(candidatas).slice(0, prng.entero(4, 6));
}

/**
 * Las fechas del cliente demo garantizan lo que enseña la pantalla: el
 * recolectado de ayer y kilos en el mes anterior antes del día de hoy, para
 * que el comparativo del mes en curso salga.
 */
function ajustarFechasDemo(meses: FechaISO[][], hoy: FechaISO): void {
  const ayer = sumarDias(hoy, -1);
  const delMesDeAyer = meses.find((fechas) =>
    fechas.some((f) => mesDe(f) === mesDe(ayer)),
  );
  if (delMesDeAyer && !delMesDeAyer.includes(ayer)) {
    delMesDeAyer[delMesDeAyer.length - 1] = ayer;
  }
  const corte = sumarMeses(hoy, -1);
  const anterior = meses[1];
  if (!anterior.some((f) => f <= corte)) {
    anterior[0] = inicioDeMes(corte);
  }
}

type SinFolioNiId = Omit<ServicioDeRecoleccion, "folio" | "id">;

export function semillaServiciosDeRecoleccion(hoy: FechaISO): ServicioDeRecoleccion[] {
  const prng = crearPrng(semillaDeTexto("logistica.serviciosDeRecoleccion"));
  const activos = new Set(
    semillaClientes(hoy)
      .filter((c) => c.activo)
      .map((c) => c.id),
  );
  const clientes = CLIENTES_GENERADORES_DEMO.filter((c) => activos.has(c.clienteId));
  const filas: SinFolioNiId[] = [];

  /* Primero los pendientes: el del cliente demo, primero de la lista, es `rco-0001`. */
  clientes.forEach((cliente, i) => {
    const fecha = sumarDias(hoy, cliente.clienteId === CLIENTE_GENERADOR_DEMO_ID ? 0 : i);
    filas.push({
      sucursalId: cliente.sucursalId,
      creadoEn: momento(sumarDias(hoy, -1), 17 * 60),
      actualizadoEn: momento(sumarDias(hoy, -1), 17 * 60),
      clienteId: cliente.clienteId,
      fecha,
      tiposDeResiduo: [...cliente.residuos],
      partidas: [],
      estado: "PENDIENTE",
      hitos: [],
    });
  });

  for (const cliente of clientes) {
    const esDemo = cliente.clienteId === CLIENTE_GENERADOR_DEMO_ID;
    const meses = Array.from({ length: MESES_DE_HISTORIA }, (_, m) =>
      fechasDelMes(prng, inicioDeMes(sumarMeses(hoy, -m)), hoy),
    );
    if (esDemo) ajustarFechasDemo(meses, hoy);
    for (const fecha of meses.flat()) {
      const diasAtras = diasEntre(fecha, hoy);
      const partidas = partidasDe(prng, cliente);
      const hitos = hitosDe(prng, fecha, diasAtras, esDemo && diasAtras === 1);
      const ultimo = hitos[hitos.length - 1];
      filas.push({
        sucursalId: cliente.sucursalId,
        creadoEn: momento(sumarDias(fecha, -3), 10 * 60),
        actualizadoEn: ultimo.momento,
        clienteId: cliente.clienteId,
        fecha,
        tiposDeResiduo: partidas.map((p) => p.tipo),
        partidas,
        estado: ultimo.estado,
        hitos,
      });
    }
  }

  return numerar(filas);
}

/** Ids `rco-NNNN` en orden de creación y folios `REC-AAAA-NNNN` en orden de fecha. */
function numerar(filas: readonly SinFolioNiId[]): ServicioDeRecoleccion[] {
  const folios: string[] = [];
  return filas
    .map((fila, i) => ({ ...fila, id: `rco-${String(i + 1).padStart(4, "0")}` }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
    .map((fila) => {
      const folio = siguienteFolio(PREFIJO_FOLIO_RECOLECCION, folios, anioDe(fila.fecha));
      folios.push(folio);
      return { ...fila, folio };
    });
}
