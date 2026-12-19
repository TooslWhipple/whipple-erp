import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { CLIENTE_GENERADOR_DEMO_ID, SERVICIO_PENDIENTE_DEMO_ID } from "./demo";
import { repoServiciosDeRecoleccion } from "./repositorios";
import {
  asignarARuta,
  avanzarServicio,
  cancelarServicio,
  iniciarRecoleccion,
  programarServicio,
  registrarRecoleccion,
} from "./servicios";

const HOY = "2026-12-07";

async function enCamino(): Promise<string> {
  await asignarARuta(SERVICIO_PENDIENTE_DEMO_ID, "rut-0001");
  await iniciarRecoleccion(SERVICIO_PENDIENTE_DEMO_ID, true);
  return SERVICIO_PENDIENTE_DEMO_ID;
}

describe("servicios de recolección", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("programar crea un servicio pendiente con folio consecutivo", async () => {
    const folios = (await repoServiciosDeRecoleccion.listarTodas())
      .map((s) => s.folio)
      .filter((f) => f.startsWith("REC-2026-"))
      .sort();
    const mayor = Number(folios.at(-1)?.slice(-4));
    const servicio = await programarServicio({
      clienteId: CLIENTE_GENERADOR_DEMO_ID,
      fecha: HOY,
      tiposDeResiduo: ["carton", "carton", "solventes"],
      notas: "  Acceso por el andén 3  ",
    });
    expect(servicio).toMatchObject({
      estado: "PENDIENTE",
      sucursalId: "suc-001",
      tiposDeResiduo: ["carton", "solventes"],
      partidas: [],
      hitos: [],
      notas: "Acceso por el andén 3",
      folio: `REC-2026-${String(mayor + 1).padStart(4, "0")}`,
    });
    const otro = await programarServicio({
      clienteId: CLIENTE_GENERADOR_DEMO_ID,
      fecha: HOY,
      tiposDeResiduo: ["madera"],
    });
    expect(otro.folio).toBe(`REC-2026-${String(mayor + 2).padStart(4, "0")}`);
  });

  it("programar sin tipos de residuo o con fecha pasada se rechaza", async () => {
    await expect(
      programarServicio({ clienteId: "cli-0002", fecha: HOY, tiposDeResiduo: [] }),
    ).rejects.toThrow(/tipo de residuo/);
    await expect(
      programarServicio({
        clienteId: "cli-0002",
        fecha: "2026-12-06",
        tiposDeResiduo: ["carton"],
      }),
    ).rejects.toThrow(/anterior a hoy/);
  });

  it("iniciar sin ruta se rechaza", async () => {
    await expect(iniciarRecoleccion(SERVICIO_PENDIENTE_DEMO_ID, true)).rejects.toThrow(
      /no puede pasar/,
    );
  });

  it("iniciar con la ruta no abierta se rechaza", async () => {
    await asignarARuta(SERVICIO_PENDIENTE_DEMO_ID, "rut-0001");
    await expect(iniciarRecoleccion(SERVICIO_PENDIENTE_DEMO_ID, false)).rejects.toThrow(
      /ruta abierta/,
    );
    expect(
      (await repoServiciosDeRecoleccion.obtener(SERVICIO_PENDIENTE_DEMO_ID))?.estado,
    ).toBe("ASIGNADO");
  });

  it("reasignar un servicio ASIGNADO a otra ruta se admite y uno EN_CAMINO no", async () => {
    await asignarARuta(SERVICIO_PENDIENTE_DEMO_ID, "rut-0001");
    const reasignado = await asignarARuta(SERVICIO_PENDIENTE_DEMO_ID, "rut-0002");
    expect(reasignado).toMatchObject({ estado: "ASIGNADO", rutaId: "rut-0002" });
    await iniciarRecoleccion(SERVICIO_PENDIENTE_DEMO_ID, true);
    await expect(asignarARuta(SERVICIO_PENDIENTE_DEMO_ID, "rut-0001")).rejects.toThrow(
      /no puede pasar/,
    );
  });

  it("el ciclo completo de un servicio deja cuatro hitos en orden", async () => {
    const id = await enCamino();
    await registrarRecoleccion(id, [
      { tipo: "carton", kg: 120 },
      { tipo: "basura", kg: 0 },
    ]);
    await avanzarServicio(id);
    await avanzarServicio(id);
    const final = await avanzarServicio(id);
    expect(final.estado).toBe("EN_PLANTA");
    expect(final.partidas).toEqual([{ tipo: "carton", kg: 120 }]);
    expect(final.hitos.map((h) => h.estado)).toEqual([
      "RECOLECTADO",
      "EN_ALMACEN",
      "SALIO_DE_ALMACEN",
      "EN_PLANTA",
    ]);
    await expect(avanzarServicio(id)).rejects.toThrow(/no avanza/);
  });

  it("avanzar un servicio sin recolectar se rechaza", async () => {
    const id = await enCamino();
    await expect(avanzarServicio(id)).rejects.toThrow(/no avanza/);
  });

  it("registrar kilos de un tipo no programado, todos en cero o negativos se rechaza", async () => {
    const id = await enCamino();
    await expect(
      registrarRecoleccion(id, [{ tipo: "solventes", kg: 10 }]),
    ).rejects.toThrow(/programados/);
    await expect(registrarRecoleccion(id, [{ tipo: "carton", kg: 0 }])).rejects.toThrow(
      /al menos un tipo/,
    );
    await expect(registrarRecoleccion(id, [{ tipo: "carton", kg: -5 }])).rejects.toThrow(
      /negativos/,
    );
  });

  it("registrar sin estar en camino se rechaza", async () => {
    await expect(
      registrarRecoleccion(SERVICIO_PENDIENTE_DEMO_ID, [{ tipo: "carton", kg: 10 }]),
    ).rejects.toThrow(/no puede pasar/);
  });

  it("cancelar uno recolectado o en camino se rechaza", async () => {
    const id = await enCamino();
    await expect(cancelarServicio(id, "Ya no se necesita")).rejects.toThrow(
      /no puede pasar/,
    );
    await registrarRecoleccion(id, [{ tipo: "carton", kg: 50 }]);
    await expect(cancelarServicio(id, "Ya no se necesita")).rejects.toThrow(
      /no puede pasar/,
    );
  });

  it("cancelar uno pendiente y uno asignado se admite; sin motivo se rechaza", async () => {
    const pendiente = await programarServicio({
      clienteId: CLIENTE_GENERADOR_DEMO_ID,
      fecha: HOY,
      tiposDeResiduo: ["carton"],
    });
    await expect(cancelarServicio(pendiente.id, "   ")).rejects.toThrow(/motivo/);
    expect(await cancelarServicio(pendiente.id, " Cliente cerrado ")).toMatchObject({
      estado: "CANCELADO",
      motivoDeCancelacion: "Cliente cerrado",
    });
    await asignarARuta(SERVICIO_PENDIENTE_DEMO_ID, "rut-0001");
    expect(
      (await cancelarServicio(SERVICIO_PENDIENTE_DEMO_ID, "Sin acceso")).estado,
    ).toBe("CANCELADO");
  });
});
