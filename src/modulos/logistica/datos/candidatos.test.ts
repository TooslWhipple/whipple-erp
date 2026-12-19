import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { agendaDelDia, repoPedidos } from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import {
  MOTIVO_DE_SEGUIMIENTO,
  pedidosPorRepartirAhora,
  visitasSugeridas,
} from "./candidatos";
import { repoRutas } from "./repositorios";

describe("lectura de candidatos", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("no ofrece un pedido ya en una ruta programada ni uno cancelado", async () => {
    // Sin las rutas sembradas, que ya llevan los pedidos de la semana.
    for (const ruta of await repoRutas.listar()) await repoRutas.eliminar(ruta.id);
    const antes = await pedidosPorRepartirAhora();
    expect(antes.length).toBeGreaterThan(1);
    const [enRuta, cancelado] = antes;
    await repoRutas.crear({
      folio: "RUT-2026-9000",
      tipo: "REPARTO",
      fecha: "2026-12-07",
      nombre: "Prueba",
      estado: "PROGRAMADA",
      salida: "10:00",
      unidadId: "uni-0002",
      paradas: [
        {
          id: "p-1",
          orden: 1,
          clienteId: enRuta.clienteId,
          pedidoId: enRuta.id,
          motivo: "x",
          estado: "PENDIENTE",
        },
      ],
    });
    await repoPedidos.actualizar(cancelado.id, { estado: "CANCELADO" });
    const ids = (await pedidosPorRepartirAhora()).map((p) => p.id);
    expect(ids).not.toContain(enRuta.id);
    expect(ids).not.toContain(cancelado.id);
  });

  it("no ofrece clientes inactivos ni de otro vendedor y trae primero los de la agenda", async () => {
    const vendedorId = "usr-010";
    const clientes = await repoClientes.listar();
    const suyos = new Set(
      clientes.filter((c) => c.activo && c.vendedorId === vendedorId).map((c) => c.id),
    );
    const sugeridas = await visitasSugeridas(vendedorId);
    expect(sugeridas.length).toBeGreaterThan(0);
    expect(sugeridas.every((c) => suyos.has(c.clienteId))).toBe(true);
    expect(new Set(sugeridas.map((c) => c.clienteId)).size).toBe(sugeridas.length);

    const agenda = await agendaDelDia({
      usuarioId: vendedorId,
      verEquipo: false,
      verIdentidad: false,
    });
    const urgentes = agenda.actividades.filter(
      (a) => a.clienteId && suyos.has(a.clienteId) && a.prioridad !== "BAJA",
    );
    if (urgentes.length > 0) {
      expect(sugeridas[0].motivo).not.toBe(MOTIVO_DE_SEGUIMIENTO);
    }
    const primerSeguimiento = sugeridas.findIndex(
      (c) => c.motivo === MOTIVO_DE_SEGUIMIENTO,
    );
    const ultimaUrgente = sugeridas.map((c) => c.prioridad).lastIndexOf("MEDIA");
    expect(primerSeguimiento === -1 || ultimaUrgente < primerSeguimiento).toBe(true);
  });

  it("sin clientes devuelve una lista vacía", async () => {
    expect(await visitasSugeridas("usr-001")).toEqual([]);
  });
});
