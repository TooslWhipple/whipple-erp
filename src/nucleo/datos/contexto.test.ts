import { afterEach, describe, expect, it } from "vitest";

import { conContextoDatos, configurarContextoDatos, contextoDatos } from "./contexto";

function conectar(usuarioId: string, sucursalActivaId: string | null, ahoraTexto = "T0") {
  configurarContextoDatos(() => ({
    usuarioId,
    sucursalActivaId,
    hoy: "2026-12-07",
    ahora: ahoraTexto,
  }));
}

afterEach(() => {
  conectar("usr-001", "suc-001");
});

describe("conContextoDatos", () => {
  it("mezcla la capa sobre el contexto vigente solo mientras corre", async () => {
    conectar("usr-001", "suc-001");
    const dentro = await conContextoDatos(
      { sucursalActivaId: "suc-002", usuarioId: "sistema" },
      async () => contextoDatos(),
    );
    expect(dentro).toMatchObject({
      usuarioId: "sistema",
      sucursalActivaId: "suc-002",
      hoy: "2026-12-07",
    });
    expect(contextoDatos()).toMatchObject({
      usuarioId: "usr-001",
      sucursalActivaId: "suc-001",
    });
  });

  it("restaura el contexto aunque la función lance", async () => {
    conectar("usr-001", "suc-001");
    await expect(
      conContextoDatos({ sucursalActivaId: "suc-002" }, async () => {
        throw new Error("falló");
      }),
    ).rejects.toThrow("falló");
    expect(contextoDatos().sucursalActivaId).toBe("suc-001");
  });

  it("un configurarContextoDatos hecho durante la función sobrevive", async () => {
    conectar("usr-001", "suc-001");
    await conContextoDatos({ sucursalActivaId: "suc-002" }, async () => {
      conectar("usr-002", "suc-003");
      expect(contextoDatos()).toMatchObject({
        usuarioId: "usr-002",
        sucursalActivaId: "suc-002",
      });
    });
    expect(contextoDatos()).toMatchObject({
      usuarioId: "usr-002",
      sucursalActivaId: "suc-003",
    });
  });

  it("lo que la capa no fija, como ahora, sigue corriendo", async () => {
    let reloj = 0;
    configurarContextoDatos(() => ({
      usuarioId: "usr-001",
      sucursalActivaId: "suc-001",
      hoy: "2026-12-07",
      ahora: `T${reloj++}`,
    }));
    await conContextoDatos({ usuarioId: "sistema" }, async () => {
      const primero = contextoDatos().ahora;
      expect(contextoDatos().ahora).not.toBe(primero);
    });
  });

  it("capas anidadas se retiran cada una en su turno", async () => {
    conectar("usr-001", "suc-001");
    await conContextoDatos({ sucursalActivaId: "suc-002" }, async () => {
      await conContextoDatos({ sucursalActivaId: "suc-003" }, async () => {
        expect(contextoDatos().sucursalActivaId).toBe("suc-003");
      });
      expect(contextoDatos().sucursalActivaId).toBe("suc-002");
    });
    expect(contextoDatos().sucursalActivaId).toBe("suc-001");
  });
});
