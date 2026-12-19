import { beforeEach, describe, expect, it } from "vitest";

import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import {
  abrirCaso,
  primeraCorrida,
  repoCasosDeServicio,
  repoContratos,
  repoLocales,
} from "@/modulos/inmuebles";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ID_CLIENTE_DEMO_DEL_PORTAL } from "@/nucleo/sesion/semilla";

import type { OpcionesDelPortalCliente } from "../dominio/tipos";
import { leerDatosDelPortalCliente } from "./lectura";

const HOY = "2026-12-07";
const CLIENTE = ID_CLIENTE_DEMO_DEL_PORTAL;
const OTRO = "cli-0005";

const TODAS: OpcionesDelPortalCliente = {
  locales: true,
  oficinas: true,
  rentas: true,
  pagos: true,
  casos: true,
  salas: true,
  estadoDeCuenta: true,
};

const APAGADAS: OpcionesDelPortalCliente = {
  locales: false,
  oficinas: false,
  rentas: false,
  pagos: false,
  casos: false,
  salas: false,
  estadoDeCuenta: false,
};

/** Rentas de demostración: una del cliente en cada sucursal y una de otro cliente. */
async function sembrarRentas(): Promise<void> {
  const contrato = { fin: "2028-01-01", rentaMensual: 10_000, mesesGracia: 0 };
  const cuentas = [
    ...primeraCorrida(
      [
        {
          ...contrato,
          id: "ctr-x",
          sucursalId: "suc-001",
          clienteId: CLIENTE,
          inicio: "2025-01-03",
        },
      ],
      [],
      "2026-12-05",
    ),
    ...primeraCorrida(
      [
        {
          ...contrato,
          id: "ctr-y",
          sucursalId: "suc-002",
          clienteId: CLIENTE,
          inicio: "2025-01-04",
        },
      ],
      [],
      "2026-12-05",
    ),
    ...primeraCorrida(
      [
        {
          ...contrato,
          id: "ctr-z",
          sucursalId: "suc-001",
          clienteId: OTRO,
          inicio: "2025-01-04",
        },
      ],
      [],
      "2026-12-05",
    ),
  ];
  for (const [i, cuenta] of cuentas.entries()) {
    await repoCuentasPorCobrar.crear({
      ...cuenta,
      folio: `REN-PRUEBA-${i}`,
      notas: "Nota interna de cobranza",
    });
  }
}

/** Un caso del cliente sobre su local, con su bitácora interna. */
async function abrirCasoDelCliente(): Promise<void> {
  const contrato = (await repoContratos.listarTodas()).find(
    (c) => c.clienteId === CLIENTE && c.estado === "VIGENTE",
  );
  const local = (await repoLocales.listarTodas()).find((l) => l.id === contrato?.localId);
  if (!local) throw new Error("Falta la semilla del local del cliente");
  await abrirCaso({
    clienteId: CLIENTE,
    plazaId: local.plazaId,
    localId: local.id,
    tipo: "FUGA",
    descripcion: "Gotea el baño del local",
    canal: "PORTAL",
  });
}

describe("lectura del portal del cliente", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("un cliente solo ve sus locales, oficinas, rentas, casos y reservas", async () => {
    await sembrarRentas();
    await abrirCasoDelCliente();
    const datos = await leerDatosDelPortalCliente(CLIENTE, HOY, TODAS);

    expect(datos.cliente.id).toBe(CLIENTE);
    const contratos = await repoContratos.listarTodas();
    const locales = datos.inmuebles.filter((i) => i.tipo === "LOCAL");
    expect(locales.length).toBeGreaterThan(0);
    for (const local of locales) {
      expect(
        contratos.some((c) => c.localId === local.localId && c.clienteId === CLIENTE),
      ).toBe(true);
    }
    expect(
      datos.inmuebles.filter((i) => i.tipo === "OFICINA").map((i) => i.espacioId),
    ).toEqual(["esp-0002"]);

    const propias = new Set(
      (await repoCuentasPorCobrar.listarTodas())
        .filter((c) => c.clienteId === CLIENTE)
        .map((c) => c.id),
    );
    expect(datos.rentas.length).toBeGreaterThan(0);
    expect(datos.rentas.every((r) => propias.has(r.id))).toBe(true);

    const casos = await repoCasosDeServicio.listarTodas();
    expect(datos.casos.length).toBeGreaterThan(0);
    expect(
      datos.casos.every(
        (c) => casos.find((caso) => caso.id === c.id)?.clienteId === CLIENTE,
      ),
    ).toBe(true);

    expect(datos.reservas.length).toBeGreaterThan(0);
    expect(datos.reservas.every((r) => r.clienteId === CLIENTE)).toBe(true);
  });

  it("ningún caso trae bitácora ni ninguna renta notas", async () => {
    await sembrarRentas();
    await abrirCasoDelCliente();
    const datos = await leerDatosDelPortalCliente(CLIENTE, HOY, TODAS);
    expect(datos.casos.some((c) => "bitacora" in c)).toBe(false);
    expect(datos.casos.some((c) => "prioridad" in c || "ordenId" in c)).toBe(false);
    expect(datos.rentas.some((r) => "notas" in r || "origenId" in r)).toBe(false);
    expect(datos.inmuebles.some((i) => "precioMinimo" in i || "regla" in i)).toBe(false);
    const [nuevo] = datos.casos;
    expect(nuevo.hitos).toEqual([{ estatus: "RECIBIDO", fecha: nuevo.abiertoEl }]);
  });

  it("las rentas de otra sucursal sí aparecen", async () => {
    await sembrarRentas();
    const datos = await leerDatosDelPortalCliente(CLIENTE, HOY, TODAS);
    expect(datos.rentas.map((r) => r.sucursalId)).toEqual(
      expect.arrayContaining(["suc-001", "suc-002"]),
    );
  });

  it("las salas reservables son de la sede de su oficina, con la ocupación sin el cliente", async () => {
    const datos = await leerDatosDelPortalCliente(CLIENTE, HOY, TODAS);
    expect(datos.salasReservables.map((s) => s.sala.id)).toEqual([
      "esp-0006",
      "esp-0012",
    ]);
    const ocupacion = datos.salasReservables.flatMap((s) => s.ocupacion);
    expect(ocupacion.length).toBeGreaterThan(0);
    for (const fila of ocupacion) {
      expect(Object.keys(fila).sort()).toEqual([
        "espacioId",
        "estado",
        "fecha",
        "horaFin",
        "horaInicio",
      ]);
    }
  });

  it("el estado de cuenta suma todas las cuentas no canceladas del cliente", async () => {
    await sembrarRentas();
    const datos = await leerDatosDelPortalCliente(CLIENTE, HOY, TODAS);
    const abiertas = (await repoCuentasPorCobrar.listarTodas()).filter(
      (c) => c.clienteId === CLIENTE && !c.cancelada && c.moneda === "MXN",
    );
    const saldo = abiertas.reduce((total, c) => total + c.saldo, 0);
    expect(datos.estadoDeCuenta?.saldoActual).toBeCloseTo(saldo, 2);
  });

  it("con las soluciones apagadas no lee nada", async () => {
    await sembrarRentas();
    const datos = await leerDatosDelPortalCliente(CLIENTE, HOY, APAGADAS);
    expect(datos).toEqual({
      cliente: { id: CLIENTE, nombre: datos.cliente.nombre },
      inmuebles: [],
      rentas: [],
      casos: [],
      reservas: [],
      salasReservables: [],
    });
  });

  it("rechaza un cliente que no existe", async () => {
    await expect(leerDatosDelPortalCliente("cli-9999", HOY, TODAS)).rejects.toThrow(
      "ya no está en el catálogo",
    );
  });
});
