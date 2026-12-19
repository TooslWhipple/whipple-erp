import { describe, expect, it } from "vitest";

import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { mesDe } from "@/nucleo/fechas";
import { esRfcValido, tipoPersonaDeRfc } from "@/nucleo/rfc";
import { IDS_VENDEDORES_DEMO } from "@/nucleo/sesion/semilla";

import { PARTIDAS_OBRA, TASAS_IVA, proveedoresDePartida } from "../dominio/reglas";
import { repoClientes } from "./repositorios";
import {
  ID_CLIENTE_PUBLICO_EN_GENERAL,
  clientePublicoEnGeneral,
  semillaCategorias,
  semillaClientes,
  semillaProductos,
  semillaProveedores,
} from "./semillas";

const HOY = "2026-12-07";

describe("semillas de catálogos", () => {
  it("son deterministas: la misma fecha da las mismas filas", () => {
    expect(semillaClientes(HOY)).toEqual(semillaClientes(HOY));
    expect(semillaProveedores(HOY)).toEqual(semillaProveedores(HOY));
    expect(semillaProductos(HOY)).toEqual(semillaProductos(HOY));
    expect(semillaCategorias(HOY)).toEqual(semillaCategorias(HOY));
  });

  it("siembran el tamaño acordado con ids fijos", () => {
    const clientes = semillaClientes(HOY);
    const proveedores = semillaProveedores(HOY);
    const productos = semillaProductos(HOY);
    const categorias = semillaCategorias(HOY);
    expect(clientes).toHaveLength(40);
    expect(proveedores).toHaveLength(30);
    expect(productos).toHaveLength(60);
    expect(categorias).toHaveLength(12);
    expect(clientes[0].id).toBe("cli-0001");
    expect(clientes[39].id).toBe("cli-0040");
    expect(proveedores[29].id).toBe("prov-0030");
    expect(productos[59].id).toBe("prod-0060");
    expect(categorias[11].id).toBe("cat-0012");
  });

  it("todos los RFC son válidos y únicos", () => {
    const rfcs = [
      ...semillaClientes(HOY).map((c) => c.rfc),
      ...semillaProveedores(HOY).map((p) => p.rfc),
    ];
    expect(rfcs.every(esRfcValido)).toBe(true);
    expect(new Set(rfcs).size).toBe(rfcs.length);
  });

  it("el tipo de persona del cliente sale de su RFC", () => {
    const clientes = semillaClientes(HOY);
    expect(clientes.every((c) => c.tipoPersona === tipoPersonaDeRfc(c.rfc))).toBe(true);
    expect(clientes.some((c) => c.tipoPersona === "FISICA")).toBe(true);
  });

  it("cada cliente tiene un vendedor demo", () => {
    expect(
      semillaClientes(HOY).every(
        (c) => c.vendedorId !== undefined && IDS_VENDEDORES_DEMO.includes(c.vendedorId),
      ),
    ).toBe(true);
  });

  it("entre 2 y 4 clientes se dieron de alta en el mes de hoy, y ninguno después de hoy", () => {
    const clientes = semillaClientes(HOY);
    const delMes = clientes.filter((c) => mesDe(c.creadoEn.slice(0, 10)) === mesDe(HOY));
    expect(delMes.length).toBeGreaterThanOrEqual(2);
    expect(delMes.length).toBeLessThanOrEqual(4);
    expect(clientes.every((c) => c.creadoEn.slice(0, 10) <= HOY)).toBe(true);
  });

  it("respeta las altas del mes aunque hoy sea día primero", () => {
    const primero = "2027-03-01";
    const delMes = semillaClientes(primero).filter(
      (c) => mesDe(c.creadoEn.slice(0, 10)) === "2027-03",
    );
    expect(delMes.length).toBeGreaterThanOrEqual(2);
    expect(delMes.every((c) => c.creadoEn.startsWith(primero))).toBe(true);
  });

  it("prov-0001 es contratista y está activo", () => {
    const primero = semillaProveedores(HOY)[0];
    expect(primero.id).toBe("prov-0001");
    expect(primero.esContratista).toBe(true);
    expect(primero.activo).toBe(true);
  });

  it("hay 12 contratistas y cada partida tiene al menos dos activos", () => {
    const proveedores = semillaProveedores(HOY);
    expect(proveedores.filter((p) => p.esContratista)).toHaveLength(12);
    for (const partida of PARTIDAS_OBRA) {
      expect(proveedoresDePartida(proveedores, partida).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("un proveedor que no es contratista no tiene partidas", () => {
    expect(
      semillaProveedores(HOY)
        .filter((p) => !p.esContratista)
        .every((p) => p.partidasObra.length === 0),
    ).toBe(true);
  });

  it("las cuentas bancarias capturadas tienen 18 dígitos", () => {
    const conCuenta = semillaProveedores(HOY).filter((p) => p.cuentaBancaria);
    expect(conCuenta.length).toBeGreaterThan(0);
    expect(conCuenta.every((p) => /^\d{18}$/.test(p.cuentaBancaria ?? ""))).toBe(true);
  });

  it("productos: 40 inventariables y 20 servicios, con marca y modelo en al menos 25", () => {
    const productos = semillaProductos(HOY);
    const inventariables = productos.filter((p) => p.tipo === "PRODUCTO");
    const servicios = productos.filter((p) => p.tipo === "SERVICIO");
    expect(inventariables).toHaveLength(40);
    expect(inventariables.every((p) => p.inventariable)).toBe(true);
    expect(servicios).toHaveLength(20);
    expect(servicios.every((p) => !p.inventariable)).toBe(true);
    expect(productos.filter((p) => p.marca && p.modelo).length).toBeGreaterThanOrEqual(
      25,
    );
    expect(new Set(productos.map((p) => p.clave)).size).toBe(60);
    expect(productos.every((p) => TASAS_IVA.includes(p.tasaIva))).toBe(true);
    expect(productos.every((p) => p.precioVenta >= p.costo && p.costo >= 0)).toBe(true);
  });

  it("categorías: 4 de ingreso sin clasificación y 8 de egreso con las tres clasificaciones", () => {
    const categorias = semillaCategorias(HOY);
    const ingresos = categorias.filter((c) => c.tipo === "INGRESO");
    const egresos = categorias.filter((c) => c.tipo === "EGRESO");
    expect(ingresos).toHaveLength(4);
    expect(ingresos.every((c) => c.clasificacion === undefined)).toBe(true);
    expect(egresos).toHaveLength(8);
    expect(new Set(egresos.map((c) => c.clasificacion))).toEqual(
      new Set(["MATERIALES", "MANO_DE_OBRA", "OTROS"]),
    );
  });
});

describe("cliente «Público en general»", () => {
  it("el repositorio lo trae con su id fijo, RFC genérico válido y único y sin crédito", async () => {
    prepararDatosDePrueba({ hoy: HOY });
    const clientes = await repoClientes.listar();
    const publico = clientes.find((c) => c.id === ID_CLIENTE_PUBLICO_EN_GENERAL);
    expect(publico).toMatchObject({
      nombre: "Público en general",
      rfc: "XAXX010101000",
      diasCredito: 0,
      activo: true,
    });
    expect(publico?.vendedorId).toBeUndefined();
    expect(publico?.contacto).toBeUndefined();
    expect(esRfcValido("XAXX010101000")).toBe(true);
    const rfcs = clientes.map((c) => c.rfc);
    expect(new Set(rfcs).size).toBe(rfcs.length);
  });

  it("semillaClientes no lo incluye y conserva sus clientes y sus ids", async () => {
    prepararDatosDePrueba({ hoy: HOY });
    const sembrados = semillaClientes(HOY);
    expect(sembrados.some((c) => c.id === ID_CLIENTE_PUBLICO_EN_GENERAL)).toBe(false);
    expect((await repoClientes.listar()).map((c) => c.id)).toEqual([
      ...sembrados.map((c) => c.id),
      clientePublicoEnGeneral(HOY).id,
    ]);
  });
});
