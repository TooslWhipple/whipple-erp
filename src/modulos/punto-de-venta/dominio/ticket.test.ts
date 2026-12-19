import { describe, expect, it } from "vitest";

import { formatMoneda } from "@/nucleo/formato";
import { ANCHO_TICKET } from "@/nucleo/texto-de-ticket";
import { TASA_IVA } from "@/nucleo/dinero";

import { lineasDeTicketDeVenta } from "./ticket";

const VENTA = { folio: "VM-2026-0001", fecha: "2026-12-07" };
const PARTIDAS = [
  {
    productoId: "a",
    descripcion: 'Varilla corrugada 3/8" de 12 m, grado 42, para construcción',
    cantidad: 25,
    unidad: "PZA" as const,
    precioUnitario: 1_234_567.5,
    descuento: 10,
  },
  {
    productoId: "b",
    descripcion: "Alambre recocido",
    cantidad: 12.5,
    unidad: "KG" as const,
    precioUnitario: 48,
    descuento: 0,
  },
];
const DATOS = {
  empresa: "Grupo Demo, S.A. de C.V.",
  sucursal: "Matriz Monterrey",
  cliente: "Público en general",
  cajero: "Diana Robles Cantú",
  tasaIva: TASA_IVA,
};

describe("ticket de venta", () => {
  it("ninguna línea pasa de 32 columnas y trae forma, recibido y cambio", () => {
    const lineas = lineasDeTicketDeVenta(
      VENTA,
      PARTIDAS,
      { cobro: { forma: "EFECTIVO", monto: 500, recibido: 600, cambio: 100 } },
      DATOS,
    );
    expect(lineas.every((linea) => linea.length <= ANCHO_TICKET)).toBe(true);
    const texto = lineas.join("\n");
    expect(texto).toContain("VM-2026-0001");
    expect(texto).toContain(formatMoneda(600));
    expect(texto).toContain("Descuento");
    expect(texto).toContain("Gracias por su compra");
    expect(texto).toContain("Cajero: Diana Robles Cantú");
  });

  it("una venta sin cobro imprime «Por cobrar, vence» con la fecha", () => {
    const lineas = lineasDeTicketDeVenta(
      VENTA,
      PARTIDAS.slice(1),
      { vence: "2027-01-06" },
      DATOS,
    );
    const texto = lineas.join("\n");
    expect(texto).toContain("Por cobrar, vence 06 ene 2027");
    expect(texto).not.toContain("Efectivo");
    expect(texto).not.toContain("Descuento");
  });
});
