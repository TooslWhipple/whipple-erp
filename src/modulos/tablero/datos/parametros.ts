import { contextoDatos } from "@/nucleo/datos/contexto";
import { crearRepositorio, type Repositorio } from "@/nucleo/datos/repositorio";
import { formatMoneda } from "@/nucleo/formato";
import { ErrorDeNegocio, type Entidad, type FechaISO } from "@/nucleo/tipos";

/*
 * Parámetros del tablero (decisión 4 del sub-plan 17 del catálogo 88): una
 * sola fila de empresa con la venta mínima funcional de una plaza. El costo
 * por km es de `logistica` y las cargas sociales de `personal`; la pestaña
 * «Reglas» los edita por las funciones de sus dueños.
 */

export interface ParametrosDeTablero extends Entidad {
  /** Venta mensual que justifica una plaza de vendedor, en MXN. */
  ventaMinimaFuncional: number;
}

/** Valor inicial de la captura p19-2. */
export const VENTA_MINIMA_POR_OMISION = 180_000;

const ID_PARAMETROS = "ptb-0001";

function filaDeOmision(hoy: FechaISO): ParametrosDeTablero {
  const momento = `${hoy}T00:00:00-06:00`;
  return {
    id: ID_PARAMETROS,
    ventaMinimaFuncional: VENTA_MINIMA_POR_OMISION,
    creadoEn: momento,
    actualizadoEn: momento,
  };
}

/** Esencial: `parametrosDeTablero()` encuentra su fila también en modo «vacío». */
export const repoParametrosDeTablero: Repositorio<ParametrosDeTablero> =
  crearRepositorio<ParametrosDeTablero>({
    coleccion: "tablero.parametros",
    etiqueta: "Parámetros del tablero",
    prefijoId: "ptb",
    esencial: true,
    semilla: (hoy) => [filaDeOmision(hoy)],
    describir: (p) => `Venta mínima funcional ${formatMoneda(p.ventaMinimaFuncional)}`,
  });

/** La fila única de parámetros del tablero, o la de omisión si faltara. */
export async function parametrosDeTablero(): Promise<ParametrosDeTablero> {
  const [fila] = await repoParametrosDeTablero.listarTodas();
  return fila ?? filaDeOmision(contextoDatos().hoy);
}

/** Guarda la venta mínima funcional en la fila única; rechaza lo que no sea un número mayor que cero. */
export async function guardarParametrosDeTablero(
  entrada: Pick<ParametrosDeTablero, "ventaMinimaFuncional">,
): Promise<ParametrosDeTablero> {
  const { ventaMinimaFuncional } = entrada;
  if (!(Number.isFinite(ventaMinimaFuncional) && ventaMinimaFuncional > 0)) {
    throw new ErrorDeNegocio(
      "La venta mínima funcional debe ser un número mayor a cero.",
    );
  }
  const [fila] = await repoParametrosDeTablero.listarTodas();
  return fila
    ? repoParametrosDeTablero.actualizar(fila.id, { ventaMinimaFuncional })
    : repoParametrosDeTablero.crear({ ventaMinimaFuncional });
}
