import { z } from "zod";

import { CLASIFICACIONES_GASTO, type ClasificacionGasto } from "@/modulos/catalogos";
import { TASA_IVA } from "@/nucleo/dinero";
import type { FechaISO } from "@/nucleo/tipos";

import {
  camposCuenta,
  cambiosDeValores,
  edicionPermitida,
  entradaDeValores,
  validarFechasCuenta,
  valoresCuentaVacia,
  valoresDeCuenta,
} from "../comun/esquemas";
import { folioDisponible } from "../dominio/cuentas";
import type { CuentaPorPagar, EntradaCuenta } from "../dominio/tipos";
import type { CambiosCuentaPorPagar } from "../datos/servicios";

/**
 * Alta o edición de una cuenta por pagar. El folio no se repite para el mismo
 * proveedor dentro de la sucursal (`existentes` ya viene acotado); con otro
 * proveedor, sí puede (decisión 7).
 */
export function esquemaCuentaPorPagar(
  existentes: readonly {
    id: string;
    folio: string;
    proveedorId: string;
    cancelada?: boolean;
  }[],
  idPropio?: string,
) {
  return z
    .object({
      ...camposCuenta,
      proveedorId: z.string().min(1, "Elige el proveedor."),
      clasificacion: z.union([z.enum(CLASIFICACIONES_GASTO), z.literal("")]),
    })
    .superRefine((valores, contexto) => {
      validarFechasCuenta(valores, contexto);
      if (
        valores.proveedorId !== "" &&
        !folioDisponible(valores.folio, existentes, {
          terceroId: valores.proveedorId,
          excluirId: idPropio,
        })
      ) {
        contexto.addIssue({
          code: "custom",
          path: ["folio"],
          message: "Este proveedor ya tiene una cuenta con ese folio en la sucursal.",
        });
      }
    });
}

type EsquemaCuenta = ReturnType<typeof esquemaCuentaPorPagar>;
export type CuentaPorPagarFormulario = z.input<EsquemaCuenta>;
export type CuentaPorPagarValidada = z.output<EsquemaCuenta>;

export function cuentaPorPagarVacia(hoy: FechaISO): CuentaPorPagarFormulario {
  return {
    ...valoresCuentaVacia(hoy, String(TASA_IVA)),
    proveedorId: "",
    clasificacion: "",
  };
}

export function formularioDeCuentaPorPagar(
  cuenta: CuentaPorPagar,
): CuentaPorPagarFormulario {
  return {
    ...valoresDeCuenta(cuenta),
    proveedorId: cuenta.proveedorId,
    clasificacion: cuenta.clasificacion ?? "",
  };
}

function clasificacionDe(valor: ClasificacionGasto | ""): ClasificacionGasto | undefined {
  return valor === "" ? undefined : valor;
}

export function entradaDeCuentaPorPagar(
  valores: CuentaPorPagarValidada,
): EntradaCuenta & { proveedorId: string; clasificacion?: ClasificacionGasto } {
  return {
    ...entradaDeValores(valores),
    proveedorId: valores.proveedorId,
    clasificacion: clasificacionDe(valores.clasificacion),
  };
}

export function cambiosDeCuentaPorPagar(
  valores: CuentaPorPagarValidada,
  cuenta: CuentaPorPagar,
): CambiosCuentaPorPagar {
  const permitida = edicionPermitida(cuenta);
  return {
    ...cambiosDeValores(valores, cuenta),
    // La clasificación sigue a la categoría; en cuentas de otro módulo la fija su documento.
    ...(permitida.proyecto
      ? { clasificacion: clasificacionDe(valores.clasificacion) }
      : {}),
    ...(permitida.datosFiscales ? { proveedorId: valores.proveedorId } : {}),
  };
}
