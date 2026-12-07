import { z } from "zod";

import { TASA_IVA } from "@/nucleo/dinero";
import type { DatosNuevos } from "@/nucleo/tipos";

import { opcional } from "../clientes/esquemas";
import { TASAS_IVA, UNIDADES, claveEnUso, normalizarClave } from "../dominio/reglas";
import type { Producto } from "../dominio/tipos";

/**
 * Alta o edición de un producto o servicio. La clave no puede repetirse en
 * `productos` (salvo la del propio producto al editarlo); un servicio nunca es
 * inventariable.
 */
export function esquemaProducto(productos: readonly Producto[], idPropio?: string) {
  return z
    .object({
      clave: z
        .string()
        .trim()
        .min(1, { error: "Escribe la clave.", abort: true })
        .max(20, { error: "Usa una clave de hasta 20 caracteres.", abort: true })
        .refine(
          (clave) => !claveEnUso(clave, productos, idPropio),
          "Ya hay un producto con esa clave.",
        ),
      descripcion: z
        .string()
        .trim()
        .min(1, "Escribe la descripción.")
        .max(200, "Usa una descripción de hasta 200 caracteres."),
      tipo: z.enum(["PRODUCTO", "SERVICIO"]),
      unidad: z.enum(UNIDADES),
      moneda: z.enum(["MXN", "USD"]),
      costo: z
        .number({ error: "Escribe el costo; puede ser 0." })
        .min(0, "El costo no puede ser negativo."),
      precioVenta: z
        .number({ error: "Escribe el precio de venta; puede ser 0." })
        .min(0, "El precio de venta no puede ser negativo."),
      tasaIva: z
        .number({ error: "Elige la tasa de IVA." })
        .refine(
          (tasa) => TASAS_IVA.includes(tasa),
          "La tasa de IVA debe ser 0, 8 o 16 por ciento.",
        ),
      marca: z.string().trim().max(60, "Usa una marca de hasta 60 caracteres."),
      modelo: z.string().trim().max(60, "Usa un modelo de hasta 60 caracteres."),
      inventariable: z.boolean(),
    })
    .transform((valores) =>
      valores.tipo === "SERVICIO" ? { ...valores, inventariable: false } : valores,
    );
}

type EsquemaProducto = ReturnType<typeof esquemaProducto>;
export type ProductoFormulario = z.input<EsquemaProducto>;
export type ProductoValidado = z.output<EsquemaProducto>;

export const PRODUCTO_VACIO: ProductoFormulario = {
  clave: "",
  descripcion: "",
  tipo: "PRODUCTO",
  unidad: "PZA",
  moneda: "MXN",
  costo: 0,
  precioVenta: 0,
  tasaIva: TASA_IVA,
  marca: "",
  modelo: "",
  inventariable: true,
};

/** Valores del formulario para editar un producto existente. */
export function formularioDeProducto(producto: Producto): ProductoFormulario {
  return {
    clave: producto.clave,
    descripcion: producto.descripcion,
    tipo: producto.tipo,
    unidad: producto.unidad,
    moneda: producto.moneda,
    costo: producto.costo,
    precioVenta: producto.precioVenta,
    tasaIva: producto.tasaIva,
    marca: producto.marca ?? "",
    modelo: producto.modelo ?? "",
    inventariable: producto.inventariable,
  };
}

/** Datos del producto a partir del formulario validado, con la clave normalizada. */
export function datosDeProducto(
  valores: ProductoValidado,
): Omit<DatosNuevos<Producto>, "activo"> {
  return {
    clave: normalizarClave(valores.clave),
    descripcion: valores.descripcion,
    tipo: valores.tipo,
    unidad: valores.unidad,
    moneda: valores.moneda,
    costo: valores.costo,
    precioVenta: valores.precioVenta,
    tasaIva: valores.tasaIva,
    marca: opcional(valores.marca),
    modelo: opcional(valores.modelo),
    inventariable: valores.inventariable,
  };
}
