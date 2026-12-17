import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { primeraCorrida } from "../dominio/rentas";
import { rentasDeCliente } from "./rentas-de-cliente";

beforeEach(() => prepararDatosDePrueba());

describe("rentasDeCliente", () => {
  it("devuelve solo las rentas del cliente, de varias sucursales, sin canceladas y la más reciente primero", async () => {
    const [cliente, otro] = await repoClientes.listarTodas();
    const contrato = {
      clienteId: cliente.id,
      fin: "2028-01-01",
      rentaMensual: 10_000,
      mesesGracia: 0,
    };
    // Rentas de dos meses en suc-001, una en suc-002 y una de otro cliente.
    const cuentas = [
      ...primeraCorrida(
        [{ ...contrato, id: "ctr-a", sucursalId: "suc-001", inicio: "2025-01-03" }],
        [],
        "2026-12-05",
      ),
      ...primeraCorrida(
        [{ ...contrato, id: "ctr-a", sucursalId: "suc-001", inicio: "2025-01-03" }],
        [],
        "2027-01-05",
      ),
      ...primeraCorrida(
        [{ ...contrato, id: "ctr-b", sucursalId: "suc-002", inicio: "2025-01-04" }],
        [],
        "2026-12-05",
      ),
      ...primeraCorrida(
        [
          {
            ...contrato,
            id: "ctr-c",
            sucursalId: "suc-001",
            inicio: "2025-01-04",
            clienteId: otro.id,
          },
        ],
        [],
        "2026-12-05",
      ),
    ];
    // El repositorio cambia el id provisional por uno propio.
    for (const [i, cuenta] of cuentas.entries()) {
      await repoCuentasPorCobrar.crear({ ...cuenta, folio: `REN-PRUEBA-${i}` });
    }
    const [cancelada] = (await repoCuentasPorCobrar.listarTodas()).filter(
      (c) => c.origenId === "ctr-a:2026-12",
    );
    await repoCuentasPorCobrar.actualizar(cancelada.id, { cancelada: true });

    const rentas = await rentasDeCliente(cliente.id);
    expect(rentas.map((c) => [c.origenId, c.sucursalId])).toEqual([
      ["ctr-a:2027-01", "suc-001"],
      ["ctr-b:2026-12", "suc-002"],
    ]);
  });
});
