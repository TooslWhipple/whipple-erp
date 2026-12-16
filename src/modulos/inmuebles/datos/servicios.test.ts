import { beforeEach, describe, expect, it } from "vitest";

import { repoBitacora } from "@/nucleo/auditoria/bitacora";
import { USUARIO_SISTEMA } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { contratoVigenteDe } from "../dominio/ocupacion";
import type { Local, ReglaActualizacion } from "../dominio/tipos";
import {
  repoCambiosDePrecio,
  repoContratos,
  repoLocales,
  repoPlazas,
} from "./repositorios";
import {
  COMENTARIO_LIBERACION,
  aprobarCambios,
  cambiarPrecioLista,
  cambiarPrecioMinimo,
  editarLocal,
  ejecutarActualizacion,
  fijarMetaPlaza,
  fijarReglaPlaza,
  liberarLocal,
  rechazarCambios,
  volverAHeredar,
} from "./servicios";

const HOY = "2026-12-07";

const FIJO_4: ReglaActualizacion = {
  tipo: "VALOR_FIJO",
  porcentajeFijo: 4,
  cuando: "ENERO",
  modo: "AUTOMATICO",
};

async function contratoVigente(localId: string) {
  return contratoVigenteDe(localId, await repoContratos.listarTodas(), HOY);
}

async function localesLibresConCambio(): Promise<Local[]> {
  const cambios = await repoCambiosDePrecio.listar();
  const conCambio = new Set(cambios.filter((c) => c.anio === 2026).map((c) => c.localId));
  return (await repoLocales.listar()).filter(
    (l) => l.estatus === "DISPONIBLE" && conCambio.has(l.id),
  );
}

/** Quita el cambio del año a un local libre y le pone la regla dada, para que la actualización lo tome. */
async function prepararParaActualizar(local: Local, regla: ReglaActualizacion) {
  for (const cambio of (await repoCambiosDePrecio.listar()).filter(
    (c) => c.localId === local.id,
  )) {
    await repoCambiosDePrecio.eliminar(cambio.id);
  }
  return repoLocales.actualizar(local.id, { regla });
}

/** Un local rentado de la matriz al que se le deja el último precio de lista en 2023. */
async function rentadoDesde2023(): Promise<Local> {
  const ocupado = (await repoLocales.listar()).find((l) => l.estatus === "OCUPADO");
  if (!ocupado) throw new Error("La semilla debe traer locales rentados en la matriz.");
  return repoLocales.actualizar(ocupado.id, {
    regla: { ...FIJO_4, cuando: "ANIVERSARIO" },
    precioVigente: 10_000,
    precioMinimo: 9_000,
    historial: [
      { fecha: "2023-01-01", precio: 10_000, motivo: "Alta", concepto: "LISTA" },
      { fecha: "2023-01-01", precio: 9_000, motivo: "Alta", concepto: "MINIMO" },
    ],
  });
}

describe("actualización anual de precios", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("la automática deja su cambio APROBADO por «sistema» y la semiautomática PENDIENTE", async () => {
    const [a, b] = await localesLibresConCambio();
    await prepararParaActualizar(a, FIJO_4);
    await prepararParaActualizar(b, { ...FIJO_4, modo: "SEMIAUTOMATICO" });

    await ejecutarActualizacion(HOY);

    const cambios = await repoCambiosDePrecio.listar();
    expect(cambios.find((c) => c.localId === a.id && c.anio === 2026)).toMatchObject({
      estado: "APROBADO",
      resueltoPor: USUARIO_SISTEMA,
      origen: "ANUAL",
      precioPropuesto: Math.max(
        Math.round(a.precioVigente * 1.04),
        Math.round(a.precioMinimo * 1.04),
      ),
    });
    expect(cambios.find((c) => c.localId === b.id && c.anio === 2026)?.estado).toBe(
      "PENDIENTE",
    );
    const actualizado = await repoLocales.obtener(a.id);
    expect(actualizado?.precioVigente).toBe(Math.round(a.precioVigente * 1.04));
    expect(actualizado?.historial.length).toBe(a.historial.length + 2);
    expect((await repoLocales.obtener(b.id))?.precioVigente).toBe(b.precioVigente);
  });

  it("correrla dos veces el mismo año aplica el cambio una sola vez", async () => {
    const [a] = await localesLibresConCambio();
    await prepararParaActualizar(a, FIJO_4);

    const primera = await ejecutarActualizacion(HOY);
    const precio = (await repoLocales.obtener(a.id))?.precioVigente;
    const segunda = await ejecutarActualizacion(HOY);

    expect(primera.aplicados).toBeGreaterThan(0);
    expect(segunda).toEqual({ aplicados: 0, pendientes: 0 });
    expect((await repoLocales.obtener(a.id))?.precioVigente).toBe(precio);
    const delAnio = (await repoCambiosDePrecio.listar()).filter(
      (c) => c.localId === a.id && c.anio === 2026,
    );
    expect(delAnio).toHaveLength(1);
  });

  it("no toca locales con contrato vigente", async () => {
    const ocupados = (await repoLocales.listar()).filter((l) => l.estatus === "OCUPADO");
    await ejecutarActualizacion(HOY);
    const cambios = await repoCambiosDePrecio.listar();
    expect(cambios.some((c) => ocupados.some((l) => l.id === c.localId))).toBe(false);
  });

  it("con «Todas» se rechaza", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    await expect(ejecutarActualizacion(HOY)).rejects.toBeInstanceOf(ErrorDeNegocio);
  });
});

describe("precios de un local", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("un mínimo mayor que la lista se rechaza; con motivo y bajo la lista se guarda", async () => {
    const [local] = await repoLocales.listar();
    await expect(
      cambiarPrecioMinimo(local.id, local.precioVigente + 1, "Ajuste"),
    ).rejects.toThrow(/no puede ser mayor que el precio de lista/);
    await expect(
      cambiarPrecioMinimo(local.id, local.precioMinimo - 100, "  "),
    ).rejects.toThrow(/motivo/);
    const actualizado = await cambiarPrecioMinimo(
      local.id,
      local.precioMinimo - 100,
      "Negociación con Finanzas",
    );
    expect(actualizado.precioMinimo).toBe(local.precioMinimo - 100);
    expect(actualizado.historial.at(-1)).toMatchObject({
      concepto: "MINIMO",
      fecha: HOY,
      motivo: "Cambio de mínimo: Negociación con Finanzas",
    });
  });

  it("la lista nunca queda bajo el mínimo; igual al mínimo sí", async () => {
    const [local] = await repoLocales.listar();
    await expect(cambiarPrecioLista(local.id, local.precioMinimo - 1)).rejects.toThrow(
      /bajo el mínimo/,
    );
    expect((await cambiarPrecioLista(local.id, local.precioMinimo)).precioVigente).toBe(
      local.precioMinimo,
    );
  });

  it("editar un local cambia solo sus datos editables y exige área positiva", async () => {
    const libre = (await repoLocales.listar()).find((l) => l.estatus === "DISPONIBLE");
    if (!libre)
      throw new Error("La semilla debe traer locales disponibles en la matriz.");
    await expect(
      editarLocal(libre.id, { areaM2: 0, rentaPlaneada: 1000, ancla: false }),
    ).rejects.toThrow(/área/);
    await expect(
      editarLocal(libre.id, {
        areaM2: 80,
        rentaPlaneada: 1000,
        ancla: false,
        nombreComercial: "Café",
      }),
    ).rejects.toThrow(/nombre comercial/);
    const editado = await editarLocal(libre.id, {
      areaM2: 80,
      rentaPlaneada: 12_000,
      ancla: true,
      giro: "salud",
    });
    expect(editado).toMatchObject({
      areaM2: 80,
      rentaPlaneada: 12_000,
      ancla: true,
      giro: "salud",
    });
    expect(editado.precioVigente).toBe(libre.precioVigente);
  });
});

describe("liberar un local", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("termina su contrato y deja tres cambios LIBERACION aprobados que la actualización respeta", async () => {
    const local = await rentadoDesde2023();
    const contrato = await contratoVigente(local.id);

    const { pasos } = await liberarLocal(local.id);

    expect(pasos.map((p) => p.anio)).toEqual([2024, 2025, 2026]);
    expect((await repoContratos.obtener(contrato?.id ?? ""))?.estado).toBe("TERMINADO");
    const liberado = await repoLocales.obtener(local.id);
    expect(liberado).toMatchObject({
      estatus: "DISPONIBLE",
      libreDesde: HOY,
      precioVigente: 11_249,
      precioMinimo: 10_123,
    });
    expect(liberado?.clienteId).toBeUndefined();
    expect(liberado?.nombreComercial).toBeUndefined();
    const deLiberacion = (await repoCambiosDePrecio.listar()).filter(
      (c) => c.localId === local.id,
    );
    expect(deLiberacion.map((c) => [c.anio, c.origen, c.estado])).toEqual([
      [2024, "LIBERACION", "APROBADO"],
      [2025, "LIBERACION", "APROBADO"],
      [2026, "LIBERACION", "APROBADO"],
    ]);

    await ejecutarActualizacion(HOY);
    expect((await repoLocales.obtener(local.id))?.precioVigente).toBe(11_249);
    expect(
      (await repoCambiosDePrecio.listar()).filter((c) => c.localId === local.id),
    ).toHaveLength(3);
    const eventos = await repoBitacora.listarTodas();
    expect(eventos.some((e) => e.accion === "ESTADO" && e.entidadId === local.id)).toBe(
      true,
    );
  });

  it("con un cambio PENDIENTE del año lo rechaza por obsoleto y aplica ese año como LIBERACION", async () => {
    const local = await rentadoDesde2023();
    const pendiente = await repoCambiosDePrecio.crear({
      localId: local.id,
      anio: 2026,
      precioActual: local.precioVigente,
      precioPropuesto: 10_400,
      minimoActual: local.precioMinimo,
      minimoPropuesto: 9_360,
      variacionPct: 4,
      origen: "ANUAL",
      estado: "PENDIENTE",
    });

    await liberarLocal(local.id);

    expect(await repoCambiosDePrecio.obtener(pendiente.id)).toMatchObject({
      estado: "RECHAZADO",
      comentario: COMENTARIO_LIBERACION,
    });
    const del2026 = (await repoCambiosDePrecio.listar()).filter(
      (c) => c.localId === local.id && c.anio === 2026 && c.id !== pendiente.id,
    );
    expect(del2026.map((c) => [c.origen, c.estado])).toEqual([
      ["LIBERACION", "APROBADO"],
    ]);
    const eventos = await repoBitacora.listarTodas();
    expect(
      eventos.find((e) => e.accion === "ESTADO" && e.entidadId === pendiente.id)
        ?.descripcion,
    ).toContain(COMENTARIO_LIBERACION);
  });

  it("un local que no está rentado no se libera", async () => {
    const libre = (await repoLocales.listar()).find((l) => l.estatus === "DISPONIBLE");
    if (!libre)
      throw new Error("La semilla debe traer locales disponibles en la matriz.");
    await expect(liberarLocal(libre.id)).rejects.toThrow(/no está rentado/);
  });
});

describe("aprobar y rechazar cambios", () => {
  beforeEach(() => prepararDatosDePrueba());

  async function pendientes() {
    return (await repoCambiosDePrecio.listar()).filter((c) => c.estado === "PENDIENTE");
  }

  it("aprueba varios a la vez y actualiza lista, mínimo e historial", async () => {
    const [a, b] = await pendientes();
    await aprobarCambios([a.id, b.id]);
    for (const cambio of [a, b]) {
      expect(await repoCambiosDePrecio.obtener(cambio.id)).toMatchObject({
        estado: "APROBADO",
        resueltoPor: "usr-001",
      });
      const local = await repoLocales.obtener(cambio.localId);
      expect(local?.precioVigente).toBe(cambio.precioPropuesto);
      expect(local?.precioMinimo).toBe(cambio.minimoPropuesto);
    }
  });

  it("un cambio obsoleto (la lista cambió después) se rechaza sin aprobar los demás", async () => {
    const [a, b] = await pendientes();
    const local = await repoLocales.obtener(b.localId);
    if (!local)
      throw new Error("El cambio sembrado debe apuntar a un local de la matriz.");
    await cambiarPrecioLista(b.localId, local.precioVigente + 500);
    await expect(aprobarCambios([a.id, b.id])).rejects.toThrow(/obsoleto/);
    expect((await repoCambiosDePrecio.obtener(a.id))?.estado).toBe("PENDIENTE");
  });

  it("aprobar el cambio de un local con contrato vigente se rechaza", async () => {
    const ocupado = (await repoLocales.listar()).find((l) => l.estatus === "OCUPADO");
    if (!ocupado) throw new Error("La semilla debe traer locales rentados en la matriz.");
    const cambio = await repoCambiosDePrecio.crear({
      localId: ocupado.id,
      anio: 2026,
      precioActual: ocupado.precioVigente,
      precioPropuesto: ocupado.precioVigente + 100,
      minimoActual: ocupado.precioMinimo,
      minimoPropuesto: ocupado.precioMinimo + 100,
      variacionPct: 1,
      origen: "ANUAL",
      estado: "PENDIENTE",
    });
    await expect(aprobarCambios([cambio.id])).rejects.toThrow(/contrato vigente/);
  });

  it("rechazar exige comentario y deja el precio igual", async () => {
    const [a] = await pendientes();
    await expect(rechazarCambios([a.id], " ")).rejects.toThrow(/por qué/);
    await rechazarCambios([a.id], "Se revisa el año que entra");
    expect(await repoCambiosDePrecio.obtener(a.id)).toMatchObject({
      estado: "RECHAZADO",
      comentario: "Se revisa el año que entra",
    });
    expect((await repoLocales.obtener(a.localId))?.precioVigente).toBe(a.precioActual);
  });
});

describe("reglas y meta de la plaza", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("fijar la regla de la plaza cambia solo los locales que la heredan", async () => {
    const plazaId = "plz-0001";
    const antes = (await repoLocales.listar()).filter((l) => l.plazaId === plazaId);
    const propios = antes.filter((l) => l.origenRegla === "PERSONALIZADA");
    expect(propios.length).toBeGreaterThan(0);

    const nueva: ReglaActualizacion = { ...FIJO_4, porcentajeFijo: 7 };
    const { localesActualizados } = await fijarReglaPlaza(plazaId, nueva);

    const despues = (await repoLocales.listar()).filter((l) => l.plazaId === plazaId);
    expect(localesActualizados).toBe(antes.length - propios.length);
    for (const local of despues) {
      const previo = antes.find((l) => l.id === local.id);
      if (local.origenRegla === "HEREDADA") {
        expect(local.regla).toEqual({ ...nueva, cuando: previo?.regla.cuando });
      } else {
        expect(local.regla).toEqual(previo?.regla);
      }
    }
    expect((await repoPlazas.obtener(plazaId))?.reglaDefault).toEqual(nueva);
  });

  it("volver a heredar toma la regla de la plaza", async () => {
    const propio = (await repoLocales.listar()).find(
      (l) => l.origenRegla === "PERSONALIZADA",
    );
    if (!propio) throw new Error("La semilla debe traer locales con regla propia.");
    const plaza = await repoPlazas.obtener(propio.plazaId);
    const heredado = await volverAHeredar(propio.id);
    expect(heredado.origenRegla).toBe("HEREDADA");
    expect(heredado.regla).toEqual({
      ...plaza?.reglaDefault,
      cuando: propio.regla.cuando,
    });
    await expect(volverAHeredar(propio.id)).rejects.toThrow(/ya hereda/);
  });

  it("la meta va de 50 a 120", async () => {
    await expect(fijarMetaPlaza("plz-0001", 49)).rejects.toThrow(/50% a 120%/);
    expect((await fijarMetaPlaza("plz-0001", 105)).metaCumplimientoPct).toBe(105);
  });
});
