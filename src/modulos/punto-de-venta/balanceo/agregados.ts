import type { Validacion } from "@/modulos/finanzas";
import { formatCantidad } from "@/nucleo/formato";

import type { SugerenciaDeBalanceo } from "../dominio/balanceo";
import type { TraspasoEntreSucursales } from "../dominio/tipos";

/*
 * Lo que la pantalla de balanceo deriva de las sugerencias y los traspasos:
 * indicadores y quién puede enviar o recibir (decisión 16 del sub-plan 14).
 */

export interface IndicadoresDeBalanceo {
  productosConFaltante: number;
  piezasSugeridas: number;
  traspasosEnTransito: number;
}

export function indicadoresDeBalanceo(
  sugerencias: readonly SugerenciaDeBalanceo[],
  traspasos: readonly Pick<TraspasoEntreSucursales, "estado">[],
): IndicadoresDeBalanceo {
  return {
    productosConFaltante: new Set(sugerencias.map((s) => s.productoId)).size,
    piezasSugeridas: sugerencias.reduce((total, s) => total + s.cantidad, 0),
    traspasosEnTransito: traspasos.filter((t) => t.estado === "EN_TRANSITO").length,
  };
}

/** Días de cobertura redondeados, o «Sin consumo». */
export function textoDeCobertura(dias: number | null): string {
  return dias === null ? "Sin consumo" : formatCantidad(Math.round(dias), "día", "días");
}

/** Envía la sucursal de origen; con «Todas» no se envía. */
export function puedeEnviar(
  sugerencia: Pick<SugerenciaDeBalanceo, "origenSucursalId">,
  sucursalActivaId: string | null,
): Validacion {
  if (sucursalActivaId === null) {
    return { valido: false, motivo: "Elige la sucursal de origen para enviar." };
  }
  return sucursalActivaId === sugerencia.origenSucursalId
    ? { valido: true }
    : { valido: false, motivo: "Solo lo envía la sucursal de origen." };
}

/** Recibe la sucursal de destino un traspaso en tránsito. */
export function puedeRecibir(
  traspaso: Pick<TraspasoEntreSucursales, "estado" | "sucursalDestinoId">,
  sucursalActivaId: string | null,
): boolean {
  return (
    traspaso.estado === "EN_TRANSITO" && traspaso.sucursalDestinoId === sucursalActivaId
  );
}
