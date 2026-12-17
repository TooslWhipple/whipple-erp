import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes } from "@/modulos/catalogos";
import { repoCuentasPorCobrar, repoPagos } from "@/modulos/finanzas";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { TASA_IVA } from "@/nucleo/dinero";
import { sumarDias } from "@/nucleo/fechas";
import { ejecutarTarea } from "@/nucleo/programador";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import {
  contratoIdDeCuenta,
  esCuentaDeRenta,
  esRecargo,
  type ContratoFacturable,
} from "../dominio/rentas";
import { repoContratos } from "../../datos/repositorios";
import { tareaEmisionDeRentas } from "../tareas";
import { contratoFactura } from "./contratos-que-facturan";
import {
  cobrarRenta,
  emitirRentas,
  emitirRentasDeContratos,
  ligaDeCobro,
} from "./servicios-rentas";

const HOY = "2026-12-07";

function moverReloj(hoy: string) {
  const contexto = { ...contextoDatos(), hoy, ahora: `${hoy}T10:00:00-06:00` };
  configurarContextoDatos(() => contexto);
}

async function cuentasDeRenta() {
  return (await repoCuentasPorCobrar.listarTodas()).filter(esCuentaDeRenta);
}

async function contratoDePrueba(): Promise<ContratoFacturable> {
  const [cliente] = await repoClientes.listarTodas();
  return {
    id: "ctr-prueba",
    sucursalId: "suc-001",
    clienteId: cliente.id,
    inicio: "2025-06-07",
    fin: "2027-06-06",
    rentaMensual: 18_000,
    mesesGracia: 0,
  };
}

const descripcion = (_: ContratoFacturable, mes: string) => `Renta ${mes} de prueba`;

beforeEach(() => prepararDatosDePrueba({ hoy: HOY, ahora: `${HOY}T10:00:00-06:00` }));

describe("emitirRentas", () => {
  it("emite rentas con folio REN, IVA al 16% y una segunda corrida no duplica", async () => {
    const primera = await emitirRentas();
    expect(primera.rentas).toBeGreaterThan(0);
    const rentas = (await cuentasDeRenta()).filter((c) => !esRecargo(c));
    expect(rentas).toHaveLength(primera.rentas);
    for (const renta of rentas) {
      expect(renta.folio).toMatch(/^REN-\d{4}-\d{4}$/);
      expect(renta.iva).toBeCloseTo(renta.subtotal * TASA_IVA, 2);
      expect(renta.sucursalId).toBe("suc-001");
      expect(renta.descripcion).toMatch(/^Renta .+ · .+ · Local .+$/);
    }
    expect(await emitirRentas()).toEqual({ rentas: 0, recargos: 0 });
    expect(await cuentasDeRenta()).toHaveLength(primera.rentas + primera.recargos);
  });

  it("solo emite los contratos de la lista: uno vigente fuera de ella no factura", async () => {
    await emitirRentas();
    const facturados = new Set(
      (await cuentasDeRenta()).flatMap((c) =>
        c.origenId === undefined ? [] : [contratoIdDeCuenta(c.origenId)],
      ),
    );
    const vigentes = (await repoContratos.listar()).filter(
      (c) => c.estado === "VIGENTE" && c.fin >= HOY,
    );
    const fuera = vigentes.filter((c) => !contratoFactura(c));
    expect(fuera.length).toBeGreaterThan(0);
    for (const contrato of fuera) {
      expect(facturados.has(contrato.id)).toBe(false);
    }
    for (const id of facturados) {
      expect(vigentes.some((c) => c.id === id && contratoFactura(c))).toBe(true);
    }
  });

  it("dos corridas simultáneas de la tarea dejan un solo juego de rentas", async () => {
    await Promise.all([
      ejecutarTarea(tareaEmisionDeRentas, false),
      ejecutarTarea(tareaEmisionDeRentas, false),
    ]);
    const llaves = (await cuentasDeRenta()).map((c) => c.origenId);
    expect(llaves.length).toBeGreaterThan(0);
    expect(new Set(llaves).size).toBe(llaves.length);
  });

  it("la tarea resume lo que hizo", async () => {
    const ejecucion = await ejecutarTarea(tareaEmisionDeRentas, false);
    expect(ejecucion.resumen).toMatch(/rentas? emitidas?, \d+ recargos? cargados?/);
  });
});

describe("emitirRentasDeContratos", () => {
  it("rechaza sin emitir nada si el arrendatario no existe", async () => {
    const contrato = { ...(await contratoDePrueba()), clienteId: "cli-inexistente" };
    await expect(emitirRentasDeContratos([contrato], descripcion)).rejects.toThrow(
      ErrorDeNegocio,
    );
    expect(await cuentasDeRenta()).toEqual([]);
  });

  it("el recargo aparece al sexto día de vencida, con el 2% de la renta", async () => {
    const contrato = await contratoDePrueba();
    expect(await emitirRentasDeContratos([contrato], descripcion)).toEqual({
      rentas: 1,
      recargos: 0,
    });
    moverReloj(sumarDias(HOY, 10));
    expect(await emitirRentasDeContratos([contrato], descripcion)).toEqual({
      rentas: 0,
      recargos: 0,
    });
    moverReloj(sumarDias(HOY, 11));
    expect(await emitirRentasDeContratos([contrato], descripcion)).toEqual({
      rentas: 0,
      recargos: 1,
    });
    const recargo = (await cuentasDeRenta()).find(esRecargo);
    expect(recargo).toMatchObject({
      subtotal: 360,
      fechaEmision: sumarDias(HOY, 11),
      origenId: "ctr-prueba:2026-12:recargo-1",
    });
    expect(recargo?.folio).toMatch(/^REC-2026-\d{4}$/);
    expect(recargo?.descripcion).toMatch(/^Recargo 1 por atraso · REN-2026-\d{4}$/);
  });

  it("no carga recargo a la renta de un contrato que no se le pasó", async () => {
    const contrato = await contratoDePrueba();
    const otro: ContratoFacturable = {
      ...contrato,
      id: "ctr-otro",
      inicio: "2025-06-25",
    };
    await emitirRentasDeContratos([contrato], descripcion);
    moverReloj(sumarDias(HOY, 11));
    expect(await emitirRentasDeContratos([otro], descripcion)).toEqual({
      rentas: 0,
      recargos: 0,
    });
    expect((await cuentasDeRenta()).filter(esRecargo)).toEqual([]);
    expect(await emitirRentasDeContratos([contrato], descripcion)).toEqual({
      rentas: 0,
      recargos: 1,
    });
  });
});

describe("cobrarRenta", () => {
  it("cobrar la renta liquida también su recargo", async () => {
    const contrato = await contratoDePrueba();
    await emitirRentasDeContratos([contrato], descripcion);
    moverReloj(sumarDias(HOY, 11));
    await emitirRentasDeContratos([contrato], descripcion);
    const renta = (await cuentasDeRenta()).find((c) => !esRecargo(c));
    if (!renta) throw new Error("Debe haber una renta emitida.");

    const pagos = await cobrarRenta(renta.id, {
      fecha: sumarDias(HOY, 11),
      metodo: "TRANSFERENCIA",
      referencia: "SPEI 123",
    });
    expect(pagos).toHaveLength(2);
    expect(pagos.every((p) => p.referencia === "SPEI 123")).toBe(true);
    for (const cuenta of await cuentasDeRenta()) {
      expect(cuenta.saldo).toBe(0);
    }
    expect(
      (await repoPagos.listarTodas()).filter((p) => p.cuentaId === renta.id),
    ).toHaveLength(1);
    await expect(
      cobrarRenta(renta.id, { fecha: sumarDias(HOY, 11), metodo: "EFECTIVO" }),
    ).rejects.toThrow(/sin saldo|no tiene saldo/);
  });

  it("rechaza una cuenta que no es de renta", async () => {
    const [otra] = await repoCuentasPorCobrar.listar();
    await expect(
      cobrarRenta(otra.id, { fecha: HOY, metodo: "EFECTIVO" }),
    ).rejects.toThrow(ErrorDeNegocio);
  });
});

describe("ligaDeCobro", () => {
  it("dos veces sobre la misma renta da la misma liga", async () => {
    await emitirRentasDeContratos([await contratoDePrueba()], descripcion);
    const [renta] = await cuentasDeRenta();
    const primera = await ligaDeCobro(renta.id);
    const segunda = await ligaDeCobro(renta.id);
    expect(segunda.id).toBe(primera.id);
    expect(primera).toMatchObject({ cuentaId: renta.id, monto: renta.saldo });
  });

  it("rechaza una cuenta que no es de renta", async () => {
    const [otra] = await repoCuentasPorCobrar.listar();
    await expect(ligaDeCobro(otra.id)).rejects.toThrow(ErrorDeNegocio);
  });
});
