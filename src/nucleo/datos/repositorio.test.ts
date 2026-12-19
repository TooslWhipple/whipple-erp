import { beforeEach, describe, expect, it } from "vitest";

import { ErrorDeNegocio, type Entidad, type EntidadDeSucursal } from "../tipos";
import { almacenActivo, restablecerDatos } from "./almacen";
import { configurarContextoDatos, type ContextoDatos } from "./contexto";
import { COLECCION_BITACORA, type EventoBitacora } from "./eventos";
import { prepararDatosDePrueba } from "./pruebas";
import { crearRepositorio } from "./repositorio";

interface Cuenta extends EntidadDeSucursal {
  folio: string;
  total: number;
}

interface Banco extends Entidad {
  nombre: string;
}

const MOMENTO = "2026-12-01T09:00:00-06:00";

function cuenta(id: string, sucursalId: string, total: number): Cuenta {
  return {
    id,
    sucursalId,
    folio: id.toUpperCase(),
    total,
    creadoEn: MOMENTO,
    actualizadoEn: MOMENTO,
  };
}

let siembras = 0;
let fechaRecibida = "";

const repoCuentas = crearRepositorio<Cuenta>({
  coleccion: "prueba.cuentas",
  etiqueta: "Cuentas de prueba",
  prefijoId: "cxc",
  porSucursal: true,
  semilla: (hoy) => {
    siembras += 1;
    fechaRecibida = hoy;
    return [
      cuenta("cxc-0001", "suc-001", 100),
      cuenta("cxc-0002", "suc-002", 200),
      cuenta("cxc-0003", "suc-001", 300),
    ];
  },
  describir: (fila) => `Cuenta ${fila.folio}`,
});

const repoBancos = crearRepositorio<Banco>({
  coleccion: "prueba.bancos",
  etiqueta: "Bancos de prueba",
  prefijoId: "ban",
  esencial: true,
  semilla: () => [
    {
      id: "ban-0001",
      nombre: "Banco esencial",
      creadoEn: MOMENTO,
      actualizadoEn: MOMENTO,
    },
  ],
});

const repoRecortado = crearRepositorio<Cuenta>({
  coleccion: "prueba.recortada",
  etiqueta: "Filas recortadas",
  prefijoId: "rec",
  porSucursal: true,
  maximoFilas: 3,
  semilla: () => [],
});

interface Ejecucion extends Entidad {
  clave: string;
}

const repoSinSucursal = crearRepositorio<Ejecucion>({
  coleccion: "prueba.ejecuciones",
  etiqueta: "Ejecuciones de prueba",
  prefijoId: "eje",
  maximoFilas: 2,
  semilla: () => [],
});

function eventos(): EventoBitacora[] {
  return almacenActivo().leer<EventoBitacora>(COLECCION_BITACORA) ?? [];
}

function cambiarContexto(cambios: Partial<ContextoDatos>) {
  const actual: ContextoDatos = {
    usuarioId: "usr-001",
    sucursalActivaId: "suc-001",
    hoy: "2026-12-07",
    ahora: "2026-12-07T10:00:00-06:00",
    ...cambios,
  };
  configurarContextoDatos(() => actual);
}

beforeEach(() => {
  prepararDatosDePrueba();
  siembras = 0;
  fechaRecibida = "";
});

describe("crearRepositorio", () => {
  it("siembra una sola vez", async () => {
    await repoCuentas.listar();
    await repoCuentas.listarTodas();
    await repoCuentas.obtener("cxc-0001");
    expect(siembras).toBe(1);
  });

  it("la semilla recibe la fecha de siembra, no el día en curso", async () => {
    await repoBancos.listar();
    cambiarContexto({ hoy: "2026-12-20" });
    await repoCuentas.listar();
    expect(fechaRecibida).toBe("2026-12-07");
  });

  it("filtra por la sucursal activa", async () => {
    const filas = await repoCuentas.listar();
    expect(filas.map((f) => f.id)).toEqual(["cxc-0001", "cxc-0003"]);
  });

  it('devuelve todo con sucursal null ("Todas")', async () => {
    cambiarContexto({ sucursalActivaId: null });
    expect(await repoCuentas.listar()).toHaveLength(3);
  });

  it("listarTodas no filtra por sucursal", async () => {
    expect(await repoCuentas.listarTodas()).toHaveLength(3);
  });

  it("obtener devuelve undefined para una fila de otra sucursal", async () => {
    expect(await repoCuentas.obtener("cxc-0002")).toBeUndefined();
    expect((await repoCuentas.obtener("cxc-0001"))?.total).toBe(100);
    cambiarContexto({ sucursalActivaId: null });
    expect((await repoCuentas.obtener("cxc-0002"))?.total).toBe(200);
  });

  it("rechaza crear sin sucursal con ErrorDeNegocio", async () => {
    cambiarContexto({ sucursalActivaId: null });
    await expect(repoCuentas.crear({ folio: "X", total: 1 })).rejects.toThrow(
      ErrorDeNegocio,
    );
    await expect(repoCuentas.crear({ folio: "X", total: 1 })).rejects.toThrow(
      "Selecciona una sucursal para operar.",
    );
    const creada = await repoCuentas.crear({
      folio: "X",
      total: 1,
      sucursalId: "suc-002",
    });
    expect(creada.sucursalId).toBe("suc-002");
  });

  it('con "Todas", actualizar y eliminar lanzan el mismo error', async () => {
    cambiarContexto({ sucursalActivaId: null });
    await expect(repoCuentas.actualizar("cxc-0001", { total: 5 })).rejects.toThrow(
      "Selecciona una sucursal para operar.",
    );
    await expect(repoCuentas.eliminar("cxc-0001")).rejects.toThrow(
      "Selecciona una sucursal para operar.",
    );
  });

  it("crear estampa la sucursal activa y produce el consecutivo que sigue a la semilla", async () => {
    const creada = await repoCuentas.crear({ folio: "NUEVA", total: 50 });
    expect(creada.id).toBe("cxc-0004");
    expect(creada.sucursalId).toBe("suc-001");
    expect(creada.creadoEn).toBe("2026-12-07T10:00:00-06:00");
    expect((await repoCuentas.crear({ folio: "OTRA", total: 1 })).id).toBe("cxc-0005");
  });

  it("cada escritura deja un evento en la bitácora", async () => {
    const creada = await repoCuentas.crear({ folio: "NUEVA", total: 50 });
    await repoCuentas.actualizar(creada.id, { total: 75 });
    await repoCuentas.eliminar(creada.id);
    const registro = eventos();
    expect(registro.map((e) => e.accion)).toEqual(["CREAR", "EDITAR", "ELIMINAR"]);
    expect(registro[0]).toMatchObject({
      usuarioId: "usr-001",
      sucursalId: "suc-001",
      coleccion: "prueba.cuentas",
      etiqueta: "Cuentas de prueba",
      entidadId: "cxc-0004",
      descripcion: "Cuenta NUEVA",
    });
    expect(registro.map((e) => e.id)).toEqual(["bit-0001", "bit-0002", "bit-0003"]);
  });

  it("actualizar conserva id y creadoEn y no ve filas de otra sucursal", async () => {
    const actualizada = await repoCuentas.actualizar("cxc-0001", { total: 999 });
    expect(actualizada).toMatchObject({ id: "cxc-0001", creadoEn: MOMENTO, total: 999 });
    expect(actualizada.actualizadoEn).toBe("2026-12-07T10:00:00-06:00");
    await expect(repoCuentas.actualizar("cxc-0002", { total: 1 })).rejects.toThrow(
      ErrorDeNegocio,
    );
  });

  it("en modo vacio solo se siembra lo esencial", async () => {
    restablecerDatos("vacio");
    expect(await repoCuentas.listarTodas()).toEqual([]);
    expect(siembras).toBe(0);
    expect(await repoBancos.listar()).toHaveLength(1);
  });

  it("restablecer en modo demo vuelve a sembrar", async () => {
    await repoCuentas.eliminar("cxc-0001");
    restablecerDatos("demo");
    expect(await repoCuentas.listarTodas()).toHaveLength(3);
    expect(siembras).toBe(2);
  });

  it("maximoFilas recorta al crear, conserva las más recientes y no escribe evento por fila borrada", async () => {
    for (const folio of ["A", "B", "C", "D", "E"]) {
      await repoRecortado.crear({ folio, total: 1 });
    }
    const filas = await repoRecortado.listarTodas();
    expect(filas.map((f) => f.folio)).toEqual(["C", "D", "E"]);
    expect(filas.map((f) => f.id)).toEqual(["rec-0003", "rec-0004", "rec-0005"]);
    expect(eventos().map((e) => e.accion)).toEqual(Array(5).fill("CREAR"));
  });

  it("maximoFilas también recorta una colección sin sucursal", async () => {
    for (const clave of ["a", "b", "c"]) {
      await repoSinSucursal.crear({ clave });
    }
    expect((await repoSinSucursal.listarTodas()).map((f) => f.clave)).toEqual(["b", "c"]);
    expect(eventos().filter((e) => e.accion === "ELIMINAR")).toEqual([]);
  });
});
