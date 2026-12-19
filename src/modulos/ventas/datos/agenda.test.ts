import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import type { IdSolucion } from "@/nucleo/modulos/soluciones";

import type { ActividadDeAgenda } from "../dominio/agenda";
import { agendaDelDia } from "./agenda";
import { repoCotizaciones, repoPedidos, repoProspectos } from "./repositorios";
import { marcarActividadHecha } from "./servicios-comercial";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;
const DE_ESTE_HIJO: readonly IdSolucion[] = ["cliente-360", "identidad-unica-de-cliente"];

function conSoluciones(...prendidas: IdSolucion[]) {
  storeConfiguracion.setState({
    solucionesActivas: [
      ...solucionesOriginales.filter((id) => !DE_ESTE_HIJO.includes(id)),
      ...prendidas,
    ],
  });
}

const VENDEDOR = { usuarioId: "usr-010", verEquipo: false, verIdentidad: false };
const EQUIPO = { usuarioId: "usr-001", verEquipo: true, verIdentidad: true };

beforeEach(() => {
  prepararDatosDePrueba();
  conSoluciones(...DE_ESTE_HIJO);
});

afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

function idDe(actividad: ActividadDeAgenda): string {
  return actividad.clave.slice(actividad.clave.indexOf(":") + 1);
}

describe("agendaDelDia", () => {
  it("con un vendedor devuelve solo actividades de sus pedidos, cotizaciones y clientes", async () => {
    const { actividades } = await agendaDelDia(VENDEDOR);
    expect(actividades.length).toBeGreaterThan(0);
    const [pedidos, cotizaciones, prospectos, clientes] = await Promise.all([
      repoPedidos.listarTodas(),
      repoCotizaciones.listarTodas(),
      repoProspectos.listarTodas(),
      repoClientes.listarTodas(),
    ]);
    const dueno = new Map<string, string | undefined>([
      ...pedidos.map((p) => [p.id, p.vendedorId] as const),
      ...cotizaciones.map((c) => [c.id, c.vendedorId] as const),
      ...prospectos.map((p) => [p.id, p.vendedorId] as const),
      ...clientes.map((c) => [c.id, c.vendedorId] as const),
    ]);
    for (const actividad of actividades) {
      expect(dueno.get(idDe(actividad))).toBe("usr-010");
    }
    expect(actividades.some((a) => a.categoria === "IDENTIDAD")).toBe(false);
  });

  it("quien ve al equipo recibe al menos tantas como un vendedor", async () => {
    const delVendedor = await agendaDelDia(VENDEDOR);
    const delEquipo = await agendaDelDia(EQUIPO);
    expect(delEquipo.actividades.length).toBeGreaterThanOrEqual(
      delVendedor.actividades.length,
    );
    expect(delEquipo.actividades.some((a) => a.categoria === "IDENTIDAD")).toBe(true);
  });

  it("con la sucursal suc-001 no hay actividades de documentos de suc-002", async () => {
    const { actividades } = await agendaDelDia(EQUIPO);
    const deGuadalajara = new Set([
      ...(await repoPedidos.listarTodas())
        .filter((p) => p.sucursalId === "suc-002")
        .map((p) => p.id),
      ...(await repoCotizaciones.listarTodas())
        .filter((c) => c.sucursalId === "suc-002")
        .map((c) => c.id),
    ]);
    const documentos = actividades.filter(
      (a) => a.categoria === "ENTREGA" || a.categoria === "COTIZACION",
    );
    expect(documentos.length).toBeGreaterThan(0);
    expect(documentos.some((a) => deGuadalajara.has(idDe(a)))).toBe(false);
  });

  it("con cliente-360 apagada no hay recompra ni seguimiento de clientes", async () => {
    conSoluciones("identidad-unica-de-cliente");
    const { actividades } = await agendaDelDia(EQUIPO);
    expect(actividades.some((a) => a.categoria === "RECOMPRA")).toBe(false);
    expect(actividades.some((a) => a.clave.startsWith("SEGUIMIENTO:cli-"))).toBe(false);
  });

  it("sin verIdentidad o con la solución apagada no hay actividades de identidad", async () => {
    const sinPermiso = await agendaDelDia({ ...EQUIPO, verIdentidad: false });
    expect(sinPermiso.actividades.some((a) => a.categoria === "IDENTIDAD")).toBe(false);
    conSoluciones("cliente-360");
    const apagada = await agendaDelDia(EQUIPO);
    expect(apagada.actividades.some((a) => a.categoria === "IDENTIDAD")).toBe(false);
  });

  it("una actividad marcada hoy por el usuario aparece en hechas y una de otro usuario no", async () => {
    const { actividades } = await agendaDelDia(EQUIPO);
    const [primera, segunda] = actividades;
    await marcarActividadHecha(primera.clave);
    const base = contextoDatos();
    configurarContextoDatos(() => ({ ...base, usuarioId: "usr-010" }));
    await marcarActividadHecha(segunda.clave);
    configurarContextoDatos(() => base);
    const { hechas } = await agendaDelDia(EQUIPO);
    expect(hechas).toEqual([primera.clave]);
  });
});
