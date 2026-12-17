import { z } from "zod";

import { COBRO_VACIO, FORMAS_DE_COBRO } from "@/modulos/finanzas";

/*
 * Formularios del teléfono del asesor. El pedido valida su forma (cliente de
 * la ruta, renglones y firma); el precio y las reglas de las partidas las
 * aplica ventas al crear el pedido. El cobro solo valida la forma del
 * formulario: la regla de cada forma de pago es `validarCobro` de finanzas.
 */

/** Pedido nuevo: un cliente de la ruta, al menos un renglón y la firma. */
export function esquemaPedido(clientesDeRuta: readonly string[]) {
  return z.object({
    clienteId: z
      .string()
      .min(1, "Elige al cliente.")
      .refine((id) => clientesDeRuta.includes(id), {
        message: "El cliente no está en tu ruta de hoy.",
      }),
    renglones: z
      .array(
        z.object({
          productoId: z.string().min(1, "Elige el producto."),
          cantidad: z
            .number({ error: "Escribe la cantidad." })
            .int("La cantidad es en piezas enteras.")
            .positive("La cantidad debe ser mayor que cero."),
        }),
      )
      .min(1, "Agrega al menos un producto."),
    firmadoPor: z
      .string()
      .trim()
      .min(1, "Escribe el nombre de quien firma.")
      .max(120, "Usa un nombre de hasta 120 caracteres."),
  });
}

export type PedidoFormulario = z.infer<ReturnType<typeof esquemaPedido>>;

export const PEDIDO_VACIO: PedidoFormulario = {
  clienteId: "",
  renglones: [{ productoId: "", cantidad: Number.NaN }],
  firmadoPor: "",
};

/** Cobro en ruta: solo la forma (cuenta, forma, monto y campos de texto). */
export const esquemaCobro = z.object({
  clienteId: z.string(),
  cuentaId: z.string().min(1, "Elige la factura que se cobra."),
  forma: z.enum(FORMAS_DE_COBRO),
  monto: z
    .number({ error: "Escribe el monto." })
    .refine((monto) => Number.isFinite(monto), { message: "Escribe el monto." }),
  montoRecibido: z.union([z.number(), z.undefined()]),
  claveRastreo: z.string(),
  ultimosCuatro: z.string(),
  autorizacion: z.string(),
  bancoEmisor: z.string(),
  numeroCheque: z.string(),
  cuentaBancariaId: z.string(),
});

export type CobroEnRutaFormulario = z.infer<typeof esquemaCobro>;

export const COBRO_EN_RUTA_VACIO: CobroEnRutaFormulario = {
  ...COBRO_VACIO,
  monto: Number.NaN,
};
