import { repoProductos } from "@/modulos/catalogos";
import { repoDanos } from "@/modulos/inventario";
import { sumarMeses } from "@/nucleo/fechas";
import type { FechaISO } from "@/nucleo/tipos";

import { comprasPorProveedor } from "../dominio/compras";
import {
  VENTANA_SCORECARD_MESES,
  calcularScorecard,
  clasesDeProveedores,
  desgloseDeScorecard,
  ordenarScorecards,
  type DatosDeScorecard,
  type FilaDeScorecard,
  type ScorecardDeProveedor,
} from "../dominio/scorecard";
import { repoOrdenesCompra, repoRecepciones } from "./repositorios";
import { repoLlegadas, repoSeguimientosDePedido } from "./repositorios-abasto";

/*
 * Datos del Scorecard de proveedores (decisión 16 del sub-plan 10b): de toda
 * la empresa, porque un proveedor es de la empresa. Los daños son los del 10;
 * con su solución apagada siguen existiendo y el scorecard los cuenta.
 */

interface Ventana {
  datos: DatosDeScorecard;
  desde: FechaISO;
  hasta: FechaISO;
}

async function cargarVentana(hoy: FechaISO): Promise<Ventana> {
  const [ordenes, recepciones, seguimientos, danos, llegadas, productos] =
    await Promise.all([
      repoOrdenesCompra.listarTodas(),
      repoRecepciones.listarTodas(),
      repoSeguimientosDePedido.listarTodas(),
      repoDanos.listarTodas(),
      repoLlegadas.listarTodas(),
      repoProductos.listarTodas(),
    ]);
  return {
    datos: {
      ordenes,
      recepciones,
      seguimientos,
      danos,
      llegadas,
      costos: new Map(productos.map((p) => [p.id, p.costo])),
    },
    desde: sumarMeses(hoy, -VENTANA_SCORECARD_MESES),
    hasta: hoy,
  };
}

function calcularTodos(
  { datos, desde, hasta }: Ventana,
  hoy: FechaISO,
): ScorecardDeProveedor[] {
  const compras = comprasPorProveedor(datos.ordenes, desde, hasta);
  const clases = clasesDeProveedores(compras);
  return ordenarScorecards(
    compras.flatMap(({ proveedorId }) => {
      const scorecard = calcularScorecard(
        proveedorId,
        datos,
        clases.get(proveedorId) ?? "C",
        desde,
        hasta,
        hoy,
      );
      return scorecard ? [scorecard] : [];
    }),
  );
}

/** Los scorecards de todas las sucursales, ventana de 6 meses, de mayor a menor puntaje. */
export async function scorecardsDeProveedores(
  hoy: FechaISO,
): Promise<ScorecardDeProveedor[]> {
  return calcularTodos(await cargarVentana(hoy), hoy);
}

/** El scorecard de un proveedor con su desglose por orden. */
export async function detalleDeScorecard(
  proveedorId: string,
  hoy: FechaISO,
): Promise<{ scorecard?: ScorecardDeProveedor; filas: FilaDeScorecard[] }> {
  const ventana = await cargarVentana(hoy);
  const scorecard = calcularTodos(ventana, hoy).find(
    (s) => s.proveedorId === proveedorId,
  );
  return {
    ...(scorecard ? { scorecard } : {}),
    filas: desgloseDeScorecard(
      proveedorId,
      ventana.datos,
      ventana.desde,
      ventana.hasta,
      hoy,
    ),
  };
}
