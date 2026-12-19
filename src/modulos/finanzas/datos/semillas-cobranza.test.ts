import { describe, expect, it } from "vitest";

import { semillaPagos } from "./semillas";
import { semillaTickets } from "./semillas-cobranza";

const HOY = "2026-12-15";
const tickets = semillaTickets(HOY);
const pagos = semillaPagos(HOY);

describe("semilla de tickets de cobro", () => {
  it("unos 10 tickets ligados a cobros sembrados, con su monto y su cuenta", () => {
    expect(tickets.length).toBeGreaterThanOrEqual(8);
    expect(tickets.length).toBeLessThanOrEqual(10);
    for (const ticket of tickets) {
      const pago = pagos.find((candidato) => candidato.id === ticket.pagoId);
      expect(pago?.tipo).toBe("COBRO");
      expect(pago?.monto).toBe(ticket.monto);
      expect(pago?.cuentaId).toBe(ticket.cuentaId);
      expect(pago?.metodo).toBe(ticket.forma);
      if (ticket.forma === "EFECTIVO") {
        expect((ticket.recibido ?? 0) - (ticket.cambio ?? 0)).toBeCloseTo(
          ticket.monto,
          2,
        );
      }
    }
  });

  it("los folios son consecutivos por año en orden de emisión", () => {
    const porAnio = new Map<string, number[]>();
    for (const ticket of [...tickets].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      expect(ticket.folio).toMatch(/^TK-\d{4}-\d{4}$/);
      const [, anio, numero] = ticket.folio.split("-");
      expect(anio).toBe(ticket.fecha.slice(0, 4));
      porAnio.set(anio, [...(porAnio.get(anio) ?? []), Number(numero)]);
    }
    for (const numeros of porAnio.values()) {
      expect(numeros).toEqual(numeros.map((_, indice) => indice + 1));
    }
  });

  it("no siembra pagos y se arma con otras fechas", () => {
    expect(semillaPagos(HOY)).toHaveLength(pagos.length);
    expect(semillaTickets("2027-01-03").length).toBeGreaterThan(0);
    expect(semillaTickets(HOY)).toEqual(tickets);
  });
});
