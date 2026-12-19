import { describe, expect, it } from "vitest";

import { semillaClientes } from "../../datos/semillas";
import { coincidenciasPendientes, situacionDeRegistro } from "../dominio/coincidencia";
import { semillaFuentesDeCliente, semillaIdentidades } from "./semillas";

const HOY = "2026-12-07";

describe("semillas de la identidad única", () => {
  const clientes = semillaClientes(HOY);
  const fuentes = semillaFuentesDeCliente(HOY);
  const identidades = semillaIdentidades(HOY);

  it("son deterministas", () => {
    expect(semillaFuentesDeCliente(HOY)).toEqual(fuentes);
    expect(semillaIdentidades(HOY)).toEqual(identidades);
  });

  it("traen al menos 6 registros por revisar y al menos uno con cruce fuerte", () => {
    const cola = coincidenciasPendientes(fuentes, clientes);
    expect(cola.length).toBeGreaterThanOrEqual(6);
    expect(cola.some((cruce) => cruce.fuerte)).toBe(true);
  });

  it("ningún registro por revisar tiene RFC distinto al de su candidato", () => {
    for (const cruce of coincidenciasPendientes(fuentes, clientes)) {
      for (const candidato of cruce.candidatos) {
        const cliente = clientes.find((c) => c.id === candidato.clienteId);
        if (cruce.registro.rfc) {
          expect(cruce.registro.rfc).toBe(cliente?.rfc);
        }
      }
    }
  });

  it("trae vinculados por RFC, sin coincidencia, uno unido y uno distinto", () => {
    const situaciones = fuentes.map((registro) =>
      situacionDeRegistro(registro, clientes),
    );
    const conteo = (tipo: string) => situaciones.filter((s) => s.tipo === tipo).length;
    expect(conteo("VINCULADO")).toBeGreaterThanOrEqual(25);
    expect(conteo("SIN_COINCIDENCIA")).toBe(3);
    expect(conteo("DISTINTO")).toBe(1);
    expect(
      situaciones.filter((s) => s.tipo === "VINCULADO" && s.por === "DECISION"),
    ).toHaveLength(1);
    expect(fuentes.length).toBeGreaterThanOrEqual(40);
  });

  it("ningún cliente repite UNI y cada cliente tiene el suyo", () => {
    expect(new Set(identidades.map((i) => i.uni)).size).toBe(identidades.length);
    expect(new Set(identidades.map((i) => i.clienteId))).toEqual(
      new Set(clientes.map((c) => c.id)),
    );
  });

  it("ninguna colección pasa de 300 filas", () => {
    expect(fuentes.length).toBeLessThanOrEqual(300);
    expect(identidades.length).toBeLessThanOrEqual(300);
  });
});
