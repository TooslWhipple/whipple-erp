import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { estadoDeOficina } from "../dominio/oficinas";
import { repoApartados, repoContratosDeOficina, repoEspacios } from "./repositorios";
import {
  actualizarFotosDeEspacio,
  apartarOficina,
  generarContratoDeOficina,
  guardarEspacio,
  liberarApartado,
  publicarEspacio,
  terminarContratoDeOficina,
  type EntradaDeEspacio,
} from "./servicios";

const HOY = "2026-12-07";

function entrada(cambios: Partial<EntradaDeEspacio> = {}): EntradaDeEspacio {
  return {
    sedeId: "sed-0001",
    pisoId: "sed-0001-p1",
    lugarId: "l7",
    tipo: "OFICINA_PRIVADA",
    nombre: "Oficina 107",
    capacidad: 4,
    superficieM2: 16,
    servicios: ["Internet"],
    fotos: [],
    publicacion: {
      enDisponibilidad: true,
      enLinkProspectos: true,
      reservableEnApp: false,
    },
    ...cambios,
  };
}

const FOTO = {
  id: "foto-subida",
  nombre: "oficina.webp",
  tipo: "image/webp",
  tamano: 1000,
  origen: "SUBIDO" as const,
  creadoEn: "2026-12-07T10:00:00-06:00",
};

async function estadoDe(espacioId: string): Promise<string> {
  return estadoDeOficina(
    espacioId,
    await repoContratosDeOficina.listarTodas(),
    await repoApartados.listarTodas(),
    HOY,
    "2026-12-07T10:00:00-06:00",
  );
}

describe("alta y publicación de espacios", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("un borrador exige solo sede, piso, lugar y nombre", async () => {
    const borrador = await guardarEspacio(
      entrada({ capacidad: 0, superficieM2: 0, servicios: [] }),
    );
    expect(borrador.estado).toBe("BORRADOR");
    expect(borrador.sucursalId).toBe("suc-001");
    await expect(
      guardarEspacio(entrada({ nombre: "  ", lugarId: "l8" })),
    ).rejects.toThrow("Escribe el nombre");
  });

  it("rechaza un lugar ocupado por otro espacio o de otro piso", async () => {
    await expect(guardarEspacio(entrada({ lugarId: "l1" }))).rejects.toThrow(
      "ya lo ocupa otro espacio",
    );
    await expect(guardarEspacio(entrada({ lugarId: "l99" }))).rejects.toThrow(
      "no es del piso",
    );
    await expect(guardarEspacio(entrada({ pisoId: "sed-0002-p1" }))).rejects.toThrow(
      "no es de la sede",
    );
  });

  it("la sede de otra sucursal no se ve", async () => {
    await expect(
      guardarEspacio(entrada({ sedeId: "sed-0002", pisoId: "sed-0002-p1" })),
    ).rejects.toThrow("No se encontró la sede");
  });

  it("publicar sin foto da el motivo y con foto publica", async () => {
    const borrador = await guardarEspacio(entrada());
    await expect(publicarEspacio(borrador.id)).rejects.toThrow(
      "No se puede publicar: Sube al menos una foto.",
    );
    await guardarEspacio(entrada({ fotos: [FOTO] }), borrador.id);
    expect((await publicarEspacio(borrador.id)).estado).toBe("PUBLICADO");
  });

  it("editar un publicado conserva su estado y vuelve a exigir lo de publicar", async () => {
    const actual = await repoEspacios.obtener("esp-0001");
    if (!actual) throw new Error("Falta la semilla");
    const editado = await guardarEspacio(
      { ...actual, nombre: "Oficina 101 A" },
      actual.id,
    );
    expect(editado.estado).toBe("PUBLICADO");
    expect(editado.nombre).toBe("Oficina 101 A");
    await expect(guardarEspacio({ ...actual, fotos: [] }, actual.id)).rejects.toThrow(
      "Sube al menos una foto.",
    );
  });

  it("las fotos de un guardado cambian al momento y un publicado conserva al menos una", async () => {
    const borrador = await guardarEspacio(entrada());
    expect((await actualizarFotosDeEspacio(borrador.id, [FOTO])).fotos).toEqual([FOTO]);
    expect((await actualizarFotosDeEspacio(borrador.id, [])).fotos).toEqual([]);
    await expect(actualizarFotosDeEspacio("esp-0001", [])).rejects.toThrow(
      "al menos una foto",
    );
  });

  it("con contrato vigente no cambian el lugar ni el tipo", async () => {
    const rentada = await repoEspacios.obtener("esp-0002");
    if (!rentada) throw new Error("Falta la semilla");
    await expect(
      guardarEspacio({ ...rentada, lugarId: "l7" }, rentada.id),
    ).rejects.toThrow("no cambian su sede, piso, lugar ni tipo");
    await expect(
      guardarEspacio({ ...rentada, tipo: "OFICINA_COMPARTIDA" }, rentada.id),
    ).rejects.toThrow("no cambian");
    expect(
      (await guardarEspacio({ ...rentada, capacidad: 7 }, rentada.id)).capacidad,
    ).toBe(7);
  });
});

describe("apartados", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("aparta una oficina libre por 72 horas y la libera", async () => {
    const apartado = await apartarOficina("esp-0001", { nombre: " Prospecto Uno " });
    expect(apartado.prospecto).toEqual({ nombre: "Prospecto Uno" });
    expect(apartado.venceEl).toBe("2026-12-10T10:00:00-06:00");
    expect(await estadoDe("esp-0001")).toBe("APARTADA");
    await expect(apartarOficina("esp-0001", { nombre: "Otro" })).rejects.toThrow(
      "ya está apartada",
    );
    const liberado = await liberarApartado(apartado.id);
    expect(liberado.liberadoEl).toBe("2026-12-07T10:00:00-06:00");
    expect(await estadoDe("esp-0001")).toBe("LIBRE");
    await expect(liberarApartado(apartado.id)).rejects.toThrow("ya no está vigente");
  });

  it("una oficina rentada o una sala no se apartan", async () => {
    await expect(apartarOficina("esp-0002", { nombre: "Prospecto" })).rejects.toThrow(
      "está rentada",
    );
    await expect(apartarOficina("esp-0006", { nombre: "Prospecto" })).rejects.toThrow(
      "se reserva",
    );
  });
});

describe("contratos de oficina", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("toma la renta de la tarifa, calcula el fin y libera el apartado", async () => {
    expect(await estadoDe("esp-0003")).toBe("APARTADA");
    const contrato = await generarContratoDeOficina({
      espacioId: "esp-0003",
      clienteId: "cli-0005",
      inicio: HOY,
      plazoMeses: 12,
      depositoMeses: 1,
    });
    expect(contrato.rentaMensual).toBe(6_800);
    expect(contrato.fin).toBe("2027-12-07");
    expect(contrato.folio).toMatch(/^COF-2026-\d{4}$/);
    expect(contrato.estado).toBe("VIGENTE");
    expect(await estadoDe("esp-0003")).toBe("RENTADA");
    const apartado = (await repoApartados.listarTodas()).find((a) => a.id === "apo-0001");
    expect(apartado?.liberadoEl).toBe("2026-12-07T10:00:00-06:00");
  });

  it("un contrato por empezar impide un segundo, y al terminarlo la oficina queda libre", async () => {
    const porEmpezar = await generarContratoDeOficina({
      espacioId: "esp-0001",
      clienteId: "cli-0005",
      inicio: "2027-01-15",
      plazoMeses: 6,
      depositoMeses: 0,
    });
    expect(await estadoDe("esp-0001")).toBe("RENTADA");
    await expect(
      generarContratoDeOficina({
        espacioId: "esp-0001",
        clienteId: "cli-0006",
        inicio: HOY,
        plazoMeses: 6,
        depositoMeses: 0,
      }),
    ).rejects.toThrow(`ya tiene el contrato ${porEmpezar.folio} vigente`);
    const terminado = await terminarContratoDeOficina(porEmpezar.id);
    expect(terminado).toMatchObject({ estado: "TERMINADO", terminadoEl: HOY });
    expect(await estadoDe("esp-0001")).toBe("LIBRE");
    await expect(terminarContratoDeOficina(porEmpezar.id)).rejects.toThrow(
      "ya está terminado",
    );
  });

  it("rechaza un inicio pasado, un plazo fuera de rango, un cliente inexistente y un borrador", async () => {
    const base = {
      espacioId: "esp-0001",
      clienteId: "cli-0005",
      inicio: HOY,
      plazoMeses: 12,
      depositoMeses: 1,
    };
    await expect(
      generarContratoDeOficina({ ...base, inicio: "2026-12-06" }),
    ).rejects.toThrow("antes de hoy");
    await expect(generarContratoDeOficina({ ...base, plazoMeses: 5 })).rejects.toThrow(
      "de 6 a 36 meses",
    );
    await expect(generarContratoDeOficina({ ...base, plazoMeses: 37 })).rejects.toThrow(
      "de 6 a 36 meses",
    );
    await expect(
      generarContratoDeOficina({ ...base, clienteId: "cli-9999" }),
    ).rejects.toThrow("No se encontró el cliente");
    await expect(
      generarContratoDeOficina({ ...base, espacioId: "esp-0010" }),
    ).rejects.toThrow("Publica la oficina");
  });

  it("con «Todas» no se escribe", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(apartarOficina("esp-0001", { nombre: "Prospecto" })).rejects.toThrow(
      "Selecciona una sucursal",
    );
  });
});
