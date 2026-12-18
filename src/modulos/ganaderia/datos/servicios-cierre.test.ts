import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { porCerrar } from "../dominio/cierre";
import { entradaDeMargen, margenProyectado } from "../dominio/proyeccion";
import type { CicloDeEngorda } from "../dominio/tipos";
import {
  repoCiclos,
  repoConsumos,
  repoListasDePrecio,
  repoPesajes,
} from "./repositorios";
import { registrarPesaje } from "./servicios";
import { cerrarCiclo, marcarRemision, resolverIdDuplicado } from "./servicios-cierre";

const HOY = "2026-12-07";

/** Los dos por cerrar de la semilla: uno limpio y otro con ID duplicado, sin remisión y con huecos. */
async function porCerrarDeLaSemilla(): Promise<{
  limpio: CicloDeEngorda;
  conPendientes: CicloDeEngorda;
}> {
  const ciclos = porCerrar(await repoCiclos.listarTodas(), HOY);
  const conPendientes = ciclos.find((c) => c.idsDuplicados > 0);
  const limpio = ciclos.find((c) => c.idsDuplicados === 0 && c.remisionRecibida);
  if (!conPendientes || !limpio) {
    throw new Error("La semilla trae dos ciclos por cerrar.");
  }
  return { limpio, conPendientes };
}

function ticket(ciclo: CicloDeEngorda, pesoPromedio = 590) {
  return registrarPesaje({ cicloId: ciclo.id, tipo: "SALIDA", fecha: HOY, pesoPromedio });
}

function cierre(
  ciclo: CicloDeEngorda,
  cambios: Partial<Parameters<typeof cerrarCiclo>[0]> = {},
) {
  return cerrarCiclo({
    cicloId: ciclo.id,
    cabezasEnRastro: ciclo.cabezas,
    pesoFinal: 590,
    precioVenta: 50,
    comentario: "",
    ...cambios,
  });
}

describe("servicios del cierre de ciclo", () => {
  beforeEach(() => prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: "suc-002" }));

  it("cerrar con el ticket faltante se rechaza nombrando «Ticket de báscula»", async () => {
    const { conPendientes } = await porCerrarDeLaSemilla();
    await expect(cierre(conPendientes)).rejects.toThrow(/Ticket de báscula/);
  });

  it("tras el ticket, el ID duplicado y la remisión, se cierra con su margen real", async () => {
    const { conPendientes } = await porCerrarDeLaSemilla();
    await ticket(conPendientes);
    const resuelto = await resolverIdDuplicado(
      conPendientes.id,
      "  Arete corregido en báscula.  ",
    );
    expect(resuelto.idsDuplicados).toBe(0);
    expect(resuelto.notaIdsDuplicados).toBe("Arete corregido en báscula.");
    expect((await marcarRemision(conPendientes.id)).remisionRecibida).toBe(true);

    const [pesajes, consumos, listas] = await Promise.all([
      repoPesajes.listarTodas(),
      repoConsumos.listarTodas(),
      repoListasDePrecio.listarTodas(),
    ]);
    const base = entradaDeMargen(resuelto, pesajes, consumos, listas, HOY);
    if (!base) throw new Error("La semilla trae listas vigentes.");
    const esperado = margenProyectado({
      ...base,
      pesoFinal: 590,
      precioVenta: 50,
    }).margen;

    // Los dos días sin consumo de este ciclo son ámbar: sin comentario no cierra.
    await expect(cierre(resuelto)).rejects.toThrow(/comentario/);
    const cerrado = await cierre(resuelto, { comentario: "Dos días sin bitácora." });
    expect(cerrado.estado).toBe("CERRADO");
    expect(cerrado.cierre).toMatchObject({
      fecha: HOY,
      cabezasEnRastro: resuelto.cabezas,
      pesoFinal: 590,
      precioVentaPorKilo: 50,
      comentario: "Dos días sin bitácora.",
      usuarioId: "usr-001",
    });
    expect(cerrado.cierre?.margenReal).toBeCloseTo(esperado, 10);
  });

  it("con una cabeza menos en rastro, sin comentario se rechaza y con comentario se acepta", async () => {
    const { limpio } = await porCerrarDeLaSemilla();
    await ticket(limpio);
    const menos = { cabezasEnRastro: limpio.cabezas - 1 };
    await expect(cierre(limpio, menos)).rejects.toThrow(/comentario/);
    const cerrado = await cierre(limpio, { ...menos, comentario: "Una baja en rastro." });
    expect(cerrado.cierre?.cabezasEnRastro).toBe(limpio.cabezas - 1);
  });

  it("cerrar dos veces se rechaza", async () => {
    const { limpio } = await porCerrarDeLaSemilla();
    await ticket(limpio);
    await cierre(limpio);
    await expect(cierre(limpio)).rejects.toThrow(/ya está cerrado/);
  });

  it("más cabezas en rastro que en el ciclo se rechaza en el servicio", async () => {
    const { limpio } = await porCerrarDeLaSemilla();
    await ticket(limpio);
    await expect(cierre(limpio, { cabezasEnRastro: limpio.cabezas + 1 })).rejects.toThrow(
      ErrorDeNegocio,
    );
    expect((await repoCiclos.obtener(limpio.id))?.estado).toBe("ABIERTO");
  });

  it("resolver el ID duplicado con una nota vacía se rechaza", async () => {
    const { conPendientes } = await porCerrarDeLaSemilla();
    await expect(resolverIdDuplicado(conPendientes.id, "   ")).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(resolverIdDuplicado(conPendientes.id, "x".repeat(201))).rejects.toThrow(
      ErrorDeNegocio,
    );
  });

  it("sin listas de precio el cierre se rechaza con su motivo", async () => {
    const { limpio } = await porCerrarDeLaSemilla();
    await ticket(limpio);
    for (const lista of await repoListasDePrecio.listarTodas()) {
      await repoListasDePrecio.eliminar(lista.id);
    }
    await expect(cierre(limpio)).rejects.toThrow(
      "Faltan listas de precio vigentes para calcular el margen",
    );
  });

  it("con «Todas», resolver, marcar y cerrar un ciclo de Guadalajara se guardan en Guadalajara", async () => {
    prepararDatosDePrueba({ hoy: HOY, sucursalActivaId: null });
    const { conPendientes } = await porCerrarDeLaSemilla();
    expect(conPendientes.sucursalId).toBe("suc-002");
    await ticket(conPendientes);
    expect((await resolverIdDuplicado(conPendientes.id, "Corregido.")).sucursalId).toBe(
      "suc-002",
    );
    expect((await marcarRemision(conPendientes.id)).sucursalId).toBe("suc-002");
    const cerrado = await cierre(conPendientes, { comentario: "Huecos de bitácora." });
    expect(cerrado.sucursalId).toBe("suc-002");
    const enSuSucursal = (await repoCiclos.listarTodas()).find(
      (c) => c.id === conPendientes.id,
    );
    expect(enSuSucursal?.estado).toBe("CERRADO");
  });
});
