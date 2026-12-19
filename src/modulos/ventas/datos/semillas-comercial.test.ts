import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { restablecerDatos } from "@/nucleo/datos/almacen";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { EVENTOS_DE_AVISO, motivoSinEnvio } from "../dominio/avisos";
import {
  diasSinContactoDeCliente,
  fechasDeContacto,
  ultimoContactoDeCliente,
} from "../dominio/contactos";
import { repoAvisos, repoPlantillasDeAviso } from "./repositorios-comercial";
import {
  semillaAvisos,
  semillaContactosDeCliente,
  semillaPlantillasDeAviso,
} from "./semillas-comercial";
import {
  semillaCotizaciones,
  semillaFacturasVenta,
  semillaPedidos,
  semillaProspectos,
} from "./semillas";

const HOY = "2026-12-07";

describe("semillas comerciales", () => {
  const clientes = semillaClientes(HOY);
  const contactos = semillaContactosDeCliente(HOY);
  const avisos = semillaAvisos(HOY);
  const plantillas = semillaPlantillasDeAviso(HOY);
  const fuentes = { contactos, prospectos: semillaProspectos(HOY), avisos };
  const dias = new Map(
    clientes
      .filter((cliente) => cliente.activo)
      .map((cliente) => [
        cliente.id,
        diasSinContactoDeCliente(
          ultimoContactoDeCliente(fechasDeContacto(cliente.id, fuentes)),
          HOY,
        ),
      ]),
  );

  it("son deterministas", () => {
    expect(semillaContactosDeCliente(HOY)).toEqual(contactos);
    expect(semillaAvisos(HOY)).toEqual(avisos);
  });

  it("hay clientes en los tres grupos de días sin contacto y unos sin contacto", () => {
    const valores = [...dias.values()];
    expect(valores.some((d) => d !== null && d < 15)).toBe(true);
    expect(valores.some((d) => d !== null && d >= 15 && d < 30)).toBe(true);
    expect(valores.some((d) => d !== null && d >= 31 && d <= 70)).toBe(true);
    expect(valores.some((d) => d === null)).toBe(true);
  });

  it("al menos 3 clientes con facturas vigentes llevan 30 días o más sin contacto", () => {
    const conFacturas = new Set(
      semillaFacturasVenta(HOY)
        .filter((factura) => factura.estado === "VIGENTE")
        .map((factura) => factura.clienteId),
    );
    const enRiesgo = [...dias].filter(
      ([clienteId, d]) => conFacturas.has(clienteId) && d !== null && d >= 30,
    );
    expect(enRiesgo.length).toBeGreaterThanOrEqual(3);
  });

  it("hay exactamente un borrador sin teléfono y su motivo lo dice", () => {
    const sinTelefono = avisos.filter((a) => a.estado === "BORRADOR" && !a.telefono);
    expect(sinTelefono).toHaveLength(1);
    expect(motivoSinEnvio(sinTelefono[0])).toMatch(/Teléfono no capturado/);
  });

  it("trae borradores, enviados y un descartado, todos con cuerpo completo", () => {
    const conteo = (estado: string) => avisos.filter((a) => a.estado === estado).length;
    expect(conteo("BORRADOR")).toBe(6);
    expect(conteo("ENVIADO")).toBe(4);
    expect(conteo("DESCARTADO")).toBe(1);
    for (const aviso of avisos) {
      expect(aviso.cuerpo).not.toMatch(/\{\{/);
    }
  });

  it("cada aviso apunta a un pedido o una cotización que existe en las semillas", () => {
    const pedidos = new Set(semillaPedidos(HOY).map((p) => p.id));
    const cotizaciones = new Set(semillaCotizaciones(HOY).map((c) => c.id));
    for (const aviso of avisos) {
      if (aviso.origen.tipo === "PEDIDO") expect(pedidos.has(aviso.origen.id)).toBe(true);
      if (aviso.origen.tipo === "COTIZACION") {
        expect(cotizaciones.has(aviso.origen.id)).toBe(true);
      }
    }
  });

  it("los enviados son solo de clientes con contacto reciente", () => {
    for (const aviso of avisos.filter((a) => a.estado === "ENVIADO" && a.clienteId)) {
      const d = dias.get(aviso.clienteId ?? "");
      expect(d).not.toBeNull();
      expect(d).toBeLessThan(15);
    }
  });

  it("hay una plantilla por evento", () => {
    expect(plantillas.map((p) => p.evento).sort()).toEqual([...EVENTOS_DE_AVISO].sort());
  });

  it("la tabla de plantillas se siembra también en el modo «vacío»", async () => {
    prepararDatosDePrueba();
    restablecerDatos("vacio");
    expect(await repoPlantillasDeAviso.listarTodas()).toHaveLength(5);
    expect(await repoAvisos.listarTodas()).toHaveLength(0);
  });

  it("ninguna colección pasa de 300 filas", () => {
    expect(contactos.length).toBeLessThanOrEqual(300);
    expect(avisos.length).toBeLessThanOrEqual(300);
  });
});
