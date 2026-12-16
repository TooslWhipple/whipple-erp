import { semillaClientes } from "@/modulos/catalogos";
import { sumarDias } from "@/nucleo/fechas";
import { crearPrng, type Prng } from "@/nucleo/prng";
import { IDS_SUCURSALES_DEMO, semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { FechaISO, MomentoISO } from "@/nucleo/tipos";

import { TIPOS_DE_CASCO } from "../dominio/cascos";
import type {
  MovimientoDeCascos,
  SolicitudDeReposicion,
  TipoDeCasco,
} from "../dominio/tipos";
import { REPOSICIONES_DEMO, foliosDeReposicionDemo } from "./demo";
import { capturistaDe, semillaAlmacenes } from "./semillas";

/*
 * Semillas de reposición y de cascos (decisión 20). Las solicitudes copian los
 * datos planos de `demo.ts`, de donde salen también sus autorizaciones; los
 * cascos son unos 60 movimientos de 10 clientes, con dos saldos de más de 30
 * días y ninguno negativo.
 */

const SEMILLA_CASCOS = 2026_12_11;
const CLIENTES_CON_CASCOS = 10;
/** Clientes por sucursal que deben cascos desde hace más de 30 días: los primeros de cada una. */
const CLIENTES_MOROSOS = 1;

function momento(fecha: FechaISO, hora: number, minuto = 0): MomentoISO {
  return `${fecha}T${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}:00-06:00`;
}

/** Las dos solicitudes de la demostración, en el almacén general de su sucursal. */
export function semillaReposiciones(hoy: FechaISO): SolicitudDeReposicion[] {
  const almacenes = semillaAlmacenes(hoy);
  const folios = foliosDeReposicionDemo(hoy);
  return REPOSICIONES_DEMO.map((reposicion, i) => {
    const general = almacenes.find(
      (a) => a.sucursalId === reposicion.sucursalId && !a.proyectoId,
    );
    if (!general) {
      throw new Error(`La semilla no trae almacén general en ${reposicion.sucursalId}.`);
    }
    const fecha = sumarDias(hoy, -reposicion.desfaseDias);
    const alta = momento(fecha, 10, 15);
    return {
      id: reposicion.id,
      folio: folios[i],
      sucursalId: reposicion.sucursalId,
      almacenId: general.id,
      fecha,
      partidas: reposicion.partidas.map((partida) => ({ ...partida })),
      solicitadaPor: reposicion.solicitadaPor,
      creadoEn: alta,
      actualizadoEn: alta,
    };
  });
}

/** Movimiento antes de tener id. */
type Borrador = Omit<MovimientoDeCascos, "id">;

/**
 * Historia de un cliente con un tipo de casco. Al día: lo entregado hace más
 * de 25 días ya volvió y puede deber algo reciente. Moroso: debe parte de una
 * entrega de hace 45 a 70 días y no ha tenido otra.
 */
function historia(
  prng: Prng,
  base: Pick<Borrador, "sucursalId" | "clienteId" | "tipo" | "registradoPor">,
  hoy: FechaISO,
  moroso: boolean,
): Borrador[] {
  const movimiento = (
    sentido: MovimientoDeCascos["sentido"],
    dias: number,
    cantidad: number,
    referencia: string,
  ): Borrador => {
    const fecha = sumarDias(hoy, -dias);
    const alta = momento(fecha, prng.entero(9, 17), prng.entero(0, 59));
    return {
      ...base,
      sentido,
      fecha,
      cantidad,
      referencia,
      creadoEn: alta,
      actualizadoEn: alta,
    };
  };
  if (moroso) {
    const dias = prng.entero(45, 70);
    const cantidad = prng.entero(4, 8);
    return [
      movimiento("SALIDA", dias, cantidad, `Pedido ${prng.entero(1000, 9999)}`),
      movimiento(
        "ENTRADA",
        dias - prng.entero(5, 12),
        prng.entero(1, cantidad - 2),
        "Devolución parcial",
      ),
    ];
  }
  const salidas = Array.from({ length: prng.entero(2, 3) }, () => ({
    dias: prng.entero(1, 90),
    cantidad: prng.entero(1, 6),
  })).sort((a, b) => b.dias - a.dias);
  return salidas.flatMap((salida) => {
    const pedido = `Pedido ${prng.entero(1000, 9999)}`;
    const entregada = movimiento("SALIDA", salida.dias, salida.cantidad, pedido);
    // Lo de más de 25 días volvió entre 3 y 15 días después; lo reciente, a veces.
    if (salida.dias > 25 || (salida.dias > 3 && prng.prob(0.4))) {
      const despues = Math.min(salida.dias - 1, prng.entero(3, 15));
      return [
        entregada,
        movimiento("ENTRADA", salida.dias - despues, salida.cantidad, pedido),
      ];
    }
    return [entregada];
  });
}

/**
 * Unos 60 movimientos de cascos de 10 clientes repartidos en las dos
 * sucursales: el primero de cada sucursal es moroso (saldo de más de 30 días).
 */
export function semillaCascos(hoy: FechaISO): MovimientoDeCascos[] {
  const prng = crearPrng(SEMILLA_CASCOS);
  const usuarios = semillaUsuarios(hoy);
  const clientes = semillaClientes(hoy)
    .filter((c) => c.activo)
    .slice(0, CLIENTES_CON_CASCOS);
  const borradores = clientes.flatMap((cliente, i) => {
    const sucursalId = IDS_SUCURSALES_DEMO[i % IDS_SUCURSALES_DEMO.length];
    const moroso = Math.floor(i / IDS_SUCURSALES_DEMO.length) < CLIENTES_MOROSOS;
    const tipos = prng.barajar(TIPOS_DE_CASCO).slice(0, moroso ? 1 : prng.entero(1, 2));
    return tipos.flatMap((tipo: TipoDeCasco) =>
      historia(
        prng,
        {
          sucursalId,
          clienteId: cliente.id,
          tipo,
          registradoPor: capturistaDe(usuarios, sucursalId),
        },
        hoy,
        moroso,
      ),
    );
  });
  return borradores
    .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
    .map((borrador, i) => ({ ...borrador, id: `csc-${String(i + 1).padStart(4, "0")}` }));
}
