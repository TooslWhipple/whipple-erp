import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { primeraCorrida, semillaContratos } from "@/modulos/inmuebles";
import { diasEntre, sumarDias } from "@/nucleo/fechas";
import { ID_CLIENTE_DEMO_DEL_PORTAL } from "@/nucleo/sesion/semilla";

import {
  comoFacturable,
  contratoVigenteDeOficina,
  estadoDeOficina,
  lugaresLibres,
} from "../dominio/oficinas";
import {
  ESPACIO_DEL_CLIENTE_DEMO,
  semillaApartados,
  semillaContratosDeOficina,
  semillaEspacios,
  semillaReservasDeSala,
  semillaSedesDeEspacios,
  semillaTarifas,
  semillaVisitas,
} from "./semillas";

const HOY = "2026-12-16";
const AHORA = "2026-12-16T10:00:00-06:00";

describe("semillas de espacios", () => {
  const sedes = semillaSedesDeEspacios(HOY);
  const espacios = semillaEspacios(HOY);
  const contratos = semillaContratosDeOficina(HOY);
  const apartados = semillaApartados(HOY);
  const reservas = semillaReservasDeSala(HOY);
  const visitas = semillaVisitas(HOY);
  const tarifas = semillaTarifas(HOY);

  it("son deterministas", () => {
    expect(semillaEspacios(HOY)).toEqual(espacios);
    expect(semillaContratosDeOficina(HOY)).toEqual(contratos);
    expect(semillaReservasDeSala(HOY)).toEqual(reservas);
  });

  it("siembran las cantidades del plan, cada colección con 300 filas o menos", () => {
    expect(sedes.map((s) => [s.nombre, s.sucursalId, s.pisos.length])).toEqual([
      ["Corporativo Monterrey", "suc-001", 2],
      ["Providencia Guadalajara", "suc-002", 2],
    ]);
    expect(sedes.every((s) => s.pisos.every((p) => p.lugares.length === 8))).toBe(true);
    expect(espacios).toHaveLength(24);
    expect(espacios.filter((e) => e.estado === "BORRADOR")).toHaveLength(1);
    for (const sede of sedes) {
      const salas = espacios.filter(
        (e) => e.sedeId === sede.id && e.tipo === "SALA_DE_JUNTAS",
      ).length;
      expect(salas).toBeGreaterThanOrEqual(2);
      expect(salas).toBeLessThanOrEqual(3);
    }
    expect(tarifas).toHaveLength(6);
    expect(contratos).toHaveLength(10);
    expect(apartados).toHaveLength(3);
    const colecciones = [
      sedes,
      espacios,
      tarifas,
      contratos,
      apartados,
      reservas,
      visitas,
    ];
    expect(colecciones.every((filas) => filas.length <= 300)).toBe(true);
  });

  it("los publicados traen servicios, dos fotos de catálogo y su tarifa", () => {
    for (const espacio of espacios.filter((e) => e.estado === "PUBLICADO")) {
      expect(espacio.fotos).toHaveLength(2);
      expect(espacio.fotos.every((f) => f.origen === "CATALOGO")).toBe(true);
      expect(espacio.servicios.length).toBeGreaterThan(0);
      expect(
        tarifas.some((t) => t.sedeId === espacio.sedeId && t.tipo === espacio.tipo),
      ).toBe(true);
    }
  });

  it("cada piso deja al menos dos lugares sin espacio y ningún lugar se repite", () => {
    for (const sede of sedes) {
      for (const piso of sede.pisos) {
        const delPiso = espacios.filter((e) => e.pisoId === piso.id);
        expect(new Set(delPiso.map((e) => e.lugarId)).size).toBe(delPiso.length);
        expect(lugaresLibres(piso, espacios).length).toBeGreaterThanOrEqual(2);
        expect(delPiso.every((e) => e.sedeId === sede.id)).toBe(true);
      }
    }
  });

  it("el piso 1 de Monterrey tiene una oficina libre, una apartada, una rentada y una sala", () => {
    const piso1 = espacios.filter((e) => e.pisoId === "sed-0001-p1");
    const estados = piso1
      .filter((e) => e.tipo !== "SALA_DE_JUNTAS")
      .map((e) => estadoDeOficina(e.id, contratos, apartados, HOY, AHORA));
    expect(estados).toEqual(expect.arrayContaining(["LIBRE", "APARTADA", "RENTADA"]));
    expect(piso1.some((e) => e.tipo === "SALA_DE_JUNTAS")).toBe(true);
  });

  it("dos apartados vigentes y uno vencido", () => {
    const vigentes = apartados.filter(
      (a) =>
        estadoDeOficina(a.espacioId, contratos, apartados, HOY, AHORA) === "APARTADA",
    );
    expect(vigentes).toHaveLength(2);
  });

  it("un solo contrato vigente por oficina, nunca en una sala, sin chocar con los ids de locales", () => {
    const porOficina = new Set(contratos.map((c) => c.espacioId));
    expect(porOficina.size).toBe(contratos.length);
    const salas = new Set(
      espacios.filter((e) => e.tipo === "SALA_DE_JUNTAS").map((e) => e.id),
    );
    expect(contratos.some((c) => salas.has(c.espacioId))).toBe(false);
    expect(contratos.every((c) => /^cof-\d{4}$/.test(c.id))).toBe(true);
    expect(contratos.every((c) => /^COF-\d{4}-\d{4}$/.test(c.folio))).toBe(true);
    const deLocales = new Set(semillaContratos(HOY).map((c) => c.id));
    expect(contratos.some((c) => deLocales.has(c.id))).toBe(false);
    const clientes = new Set(semillaClientes(HOY).map((c) => c.id));
    expect(contratos.every((c) => clientes.has(c.clienteId))).toBe(true);
  });

  it("el cliente demo tiene un contrato vigente en Monterrey y una reserva en su sede", () => {
    const suyo = contratoVigenteDeOficina(ESPACIO_DEL_CLIENTE_DEMO, contratos, HOY);
    expect(suyo?.clienteId).toBe(ID_CLIENTE_DEMO_DEL_PORTAL);
    expect(suyo?.sucursalId).toBe("suc-001");
    const reserva = reservas.find((r) => r.clienteId === ID_CLIENTE_DEMO_DEL_PORTAL);
    expect(espacios.find((e) => e.id === reserva?.espacioId)?.sedeId).toBe("sed-0001");
  });

  it("para cualquier hoy, el cliente demo y otro de Monterrey reciben su mensualidad en la primera corrida, sin vencer", () => {
    for (let dia = 0; dia < 366; dia++) {
      const hoy = sumarDias("2027-01-01", dia);
      const enVentana = semillaContratosDeOficina(hoy).filter(
        (c) =>
          c.sucursalId === "suc-001" &&
          primeraCorrida([comoFacturable(c)], [], hoy).length > 0,
      );
      expect(enVentana.length, hoy).toBeGreaterThanOrEqual(2);
      expect(
        enVentana.some((c) => c.clienteId === ID_CLIENTE_DEMO_DEL_PORTAL),
        hoy,
      ).toBe(true);
      const emitidas = enVentana.flatMap((c) =>
        primeraCorrida([comoFacturable(c)], [], hoy),
      );
      expect(
        emitidas.every((cuenta) => (cuenta.fechaVencimiento ?? "") >= hoy),
        hoy,
      ).toBe(true);
    }
  });

  it("ninguna reserva se traslapa y cada una es de un titular con contrato en la sede de la sala", () => {
    for (const a of reservas) {
      const choques = reservas.filter(
        (b) =>
          b.id !== a.id &&
          b.espacioId === a.espacioId &&
          b.fecha === a.fecha &&
          b.horaInicio < a.horaFin &&
          a.horaInicio < b.horaFin,
      );
      expect(choques).toEqual([]);
      const sede = espacios.find((e) => e.id === a.espacioId)?.sedeId;
      const titulares = contratos
        .filter((c) => espacios.find((e) => e.id === c.espacioId)?.sedeId === sede)
        .map((c) => c.clienteId);
      expect(titulares).toContain(a.clienteId);
    }
  });

  it("las fechas salen de hoy", () => {
    const otroDia = "2027-03-10";
    expect(semillaReservasDeSala(otroDia).map((r) => r.fecha)).toEqual(
      reservas.map((r) => sumarDias(r.fecha, diasEntre(HOY, otroDia))),
    );
    expect(visitas.every((v) => v.llegadaEl.startsWith(HOY))).toBe(true);
    expect(visitas.some((v) => v.salidaEl === undefined)).toBe(true);
    expect(reservas.every((r) => r.fecha >= HOY)).toBe(true);
    expect(contratos.every((c) => c.fin > HOY)).toBe(true);
  });
});
