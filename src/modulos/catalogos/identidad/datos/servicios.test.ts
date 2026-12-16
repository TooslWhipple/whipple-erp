import { beforeEach, describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { repoClientes } from "../../datos/repositorios";
import { coincidenciasPendientes } from "../dominio/coincidencia";
import { repoFuentesDeCliente, repoIdentidades } from "./repositorios";
import { asegurarIdentidad, marcarComoDistinto, unirRegistro } from "./servicios";

beforeEach(() => {
  prepararDatosDePrueba();
});

async function primerCruce() {
  const [registros, clientes] = await Promise.all([
    repoFuentesDeCliente.listarTodas(),
    repoClientes.listarTodas(),
  ]);
  const [cruce] = coincidenciasPendientes(registros, clientes);
  return { cruce, registros, clientes };
}

describe("servicios de la identidad única", () => {
  it("unir guarda el cliente, quién y cuándo, y el registro deja la cola", async () => {
    const { cruce } = await primerCruce();
    const clienteId = cruce.candidatos[0].clienteId;
    const unido = await unirRegistro(cruce.registro.id, clienteId);
    expect(unido.decision).toEqual({
      tipo: "UNIDO",
      clienteId,
      decididoPor: "usr-001",
      decididoEn: "2026-12-07T10:00:00-06:00",
    });
    const despues = await primerCruce();
    expect(despues.cruce.registro.id).not.toBe(cruce.registro.id);
  });

  it("«no es el mismo» descarta el registro", async () => {
    const { cruce } = await primerCruce();
    const distinto = await marcarComoDistinto(cruce.registro.id);
    expect(distinto.decision?.tipo).toBe("DISTINTO");
    const [registros, clientes] = await Promise.all([
      repoFuentesDeCliente.listarTodas(),
      repoClientes.listarTodas(),
    ]);
    expect(
      coincidenciasPendientes(registros, clientes).some(
        (c) => c.registro.id === cruce.registro.id,
      ),
    ).toBe(false);
  });

  it("ambos fallan si el registro ya tiene decisión o no existe", async () => {
    const { cruce } = await primerCruce();
    await marcarComoDistinto(cruce.registro.id);
    await expect(marcarComoDistinto(cruce.registro.id)).rejects.toThrow("ya se revisó");
    await expect(
      unirRegistro(cruce.registro.id, cruce.candidatos[0].clienteId),
    ).rejects.toThrow("ya se revisó");
    await expect(marcarComoDistinto("fue-9999")).rejects.toThrow("No se encontró");
  });

  it("asegurarIdentidad no repite el UNI y crea el del cliente nuevo", async () => {
    const existente = await asegurarIdentidad("cli-0001");
    expect(existente.uni).toBe("UNI-000001");
    expect((await asegurarIdentidad("cli-0001")).id).toBe(existente.id);
    const nuevo = await repoClientes.crear({
      nombre: "Cliente Nuevo de Prueba",
      rfc: "CNP200101AA1",
      tipoPersona: "MORAL",
      diasCredito: 0,
      activo: true,
    });
    const identidad = await asegurarIdentidad(nuevo.id);
    expect(identidad.uni).toBe("UNI-000041");
    expect(await asegurarIdentidad(nuevo.id)).toEqual(identidad);
    expect((await repoIdentidades.listarTodas()).length).toBe(41);
  });
});
