import { emitirRentasDeContratos } from "@/modulos/inmuebles";
import { contextoDatos } from "@/nucleo/datos/contexto";
import { formatCantidad, formatMesAnio } from "@/nucleo/formato";
import type { TareaProgramada } from "@/nucleo/programador/tipos";

import {
  repoContratosDeOficina,
  repoEspacios,
  repoSedesDeEspacios,
} from "./datos/repositorios";
import { comoFacturable, contratosVigentesDeOficina } from "./dominio/oficinas";

/**
 * Emite las mensualidades de los contratos vigentes de oficina de la sucursal
 * activa con la emisión de rentas del sub-plan 12 (decisión 7): el mismo
 * aniversario, vencimiento y recargos que los locales, sin meses de gracia.
 */
async function emitirMensualidades(): Promise<string> {
  const contratos = contratosVigentesDeOficina(
    await repoContratosDeOficina.listar(),
    contextoDatos().hoy,
  );
  const sedes = new Map(
    (await repoSedesDeEspacios.listar()).map((sede) => [sede.id, sede.nombre]),
  );
  const ubicacionDeEspacio = new Map(
    (await repoEspacios.listar()).map((espacio) => [
      espacio.id,
      `${sedes.get(espacio.sedeId)} · ${espacio.nombre}`,
    ]),
  );
  const ubicacion = new Map(
    contratos.map((c) => [c.id, ubicacionDeEspacio.get(c.espacioId)]),
  );
  const { rentas, recargos } = await emitirRentasDeContratos(
    contratos.map(comoFacturable),
    (contrato, mes) =>
      `Mensualidad ${formatMesAnio(mes)} · ${ubicacion.get(contrato.id)}`,
  );
  return `${formatCantidad(rentas, "mensualidad emitida", "mensualidades emitidas")}, ${formatCantidad(recargos, "recargo", "recargos")}`;
}

/**
 * Mensualidades de oficinas: el programador la corre una vez por día y por
 * sucursal, solo con la solución Alta de espacio prendida.
 */
export const tareaMensualidadesDeOficinas: TareaProgramada = {
  clave: "espacios.mensualidades-de-oficinas",
  etiqueta: "Mensualidades de oficinas y recargos",
  modulo: "espacios",
  solucion: "alta-de-espacio",
  ejecutar: emitirMensualidades,
};

/** Las tareas de espacios; es lo que carga el manifiesto con `import()`. */
export function tareasDeEspacios(): TareaProgramada[] {
  return [tareaMensualidadesDeOficinas];
}
