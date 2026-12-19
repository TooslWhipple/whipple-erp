import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { repoProductos } from "@/modulos/catalogos";
import { precioDeReferencia } from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";

import {
  repoDecisionesDeLicitacion,
  repoEscaneosDeLicitaciones,
  repoLicitacionesDeVenta,
} from "./repositorios-venta";
import {
  decidirLicitacion,
  escanearLicitaciones,
  preciosDeReferencia,
} from "./servicios-licitaciones-de-venta";

const HOY = "2026-12-07";
const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

beforeEach(() => {
  prepararDatosDePrueba({ usuarioId: "usr-009" });
});

afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

async function primeraPorValidar() {
  const licitaciones = await repoLicitacionesDeVenta.listar();
  const licitacion = licitaciones.find((l) => l.estado === "POR_VALIDAR");
  if (!licitacion) throw new Error("La semilla no trae licitaciones por validar.");
  return licitacion;
}

describe("decidirLicitacion", () => {
  it("validar la deja validada y escribe la decisión con el usuario", async () => {
    const licitacion = await primeraPorValidar();
    const antes = (await repoDecisionesDeLicitacion.listar()).length;
    const validada = await decidirLicitacion(licitacion.id, "VALIDAR");
    expect(validada.estado).toBe("VALIDADA");
    const decisiones = await repoDecisionesDeLicitacion.listar();
    expect(decisiones).toHaveLength(antes + 1);
    expect(decisiones.at(-1)).toMatchObject({
      licitacionId: licitacion.id,
      accion: "VALIDAR",
      usuarioId: "usr-009",
      fecha: "2026-12-07T10:00:00-06:00",
    });
  });

  it("ajustar cambia la pre-propuesta y no el estado", async () => {
    const licitacion = await primeraPorValidar();
    const cantidades = licitacion.prePropuesta.partidas.map((p) => p.cantidad + 1);
    const ajustada = await decidirLicitacion(licitacion.id, "AJUSTAR", {
      cambios: {
        alcance: "Solo refacciones",
        cantidades,
        notaDeAjuste: "Sin mano de obra",
      },
    });
    expect(ajustada.estado).toBe("POR_VALIDAR");
    expect(ajustada.prePropuesta.alcance).toBe("Solo refacciones");
    expect(ajustada.prePropuesta.partidas.map((p) => p.cantidad)).toEqual(cantidades);
    expect((await repoDecisionesDeLicitacion.listar()).at(-1)).toMatchObject({
      accion: "AJUSTAR",
      nota: "Sin mano de obra",
    });
  });

  it("un ajuste inválido falla sin escribir", async () => {
    const licitacion = await primeraPorValidar();
    const antes = (await repoDecisionesDeLicitacion.listar()).length;
    await expect(
      decidirLicitacion(licitacion.id, "AJUSTAR", {
        cambios: {
          alcance: "",
          cantidades: licitacion.prePropuesta.partidas.map((p) => p.cantidad),
        },
      }),
    ).rejects.toThrow("Escribe el alcance sugerido.");
    expect(await repoDecisionesDeLicitacion.listar()).toHaveLength(antes);
  });

  it("descartar sin motivo falla y con motivo guarda el motivo", async () => {
    const licitacion = await primeraPorValidar();
    await expect(
      decidirLicitacion(licitacion.id, "DESCARTAR", { nota: " " }),
    ).rejects.toThrow("Escribe el motivo del descarte.");
    const descartada = await decidirLicitacion(licitacion.id, "DESCARTAR", {
      nota: " Fuera de nuestra zona ",
    });
    expect(descartada.estado).toBe("DESCARTADA");
    expect(descartada.motivoDeDescarte).toBe("Fuera de nuestra zona");
  });

  it("decidir dos veces falla", async () => {
    const licitacion = await primeraPorValidar();
    await decidirLicitacion(licitacion.id, "VALIDAR");
    await expect(decidirLicitacion(licitacion.id, "VALIDAR")).rejects.toThrow(
      /ya está validada/,
    );
  });

  it("una licitación vencida no admite decisión", async () => {
    const licitacion = await primeraPorValidar();
    prepararDatosDePrueba({ usuarioId: "usr-009", hoy: "2027-02-01" });
    await repoLicitacionesDeVenta.actualizar(licitacion.id, { cierre: "2027-01-31" });
    await expect(decidirLicitacion(licitacion.id, "VALIDAR")).rejects.toThrow(
      /cerró sin decidir/,
    );
  });
});

describe("escanearLicitaciones", () => {
  it("dos escaneos el mismo día crean licitaciones solo la primera vez", async () => {
    const antes = (await repoLicitacionesDeVenta.listarTodas()).length;
    const primero = await escanearLicitaciones(HOY);
    expect(primero.yaEscaneado).toBe(false);
    expect(primero.creadas.length).toBeGreaterThanOrEqual(1);
    expect(primero.creadas.length).toBeLessThanOrEqual(3);
    expect(primero.escaneo).toMatchObject({ fecha: HOY, nuevas: primero.creadas.length });
    expect(primero.escaneo.porPortal.reduce((t, p) => t + p.nuevas, 0)).toBe(
      primero.creadas.length,
    );
    const despues = await repoLicitacionesDeVenta.listarTodas();
    expect(despues).toHaveLength(antes + primero.creadas.length);
    for (const creada of primero.creadas) {
      expect(creada).toMatchObject({ estado: "POR_VALIDAR", detectadaEn: HOY });
      expect(creada.folio).toMatch(/^LV-2026-\d{4}$/);
    }
    expect(new Set(despues.map((l) => l.folio)).size).toBe(despues.length);

    const segundo = await escanearLicitaciones(HOY);
    expect(segundo).toEqual({ escaneo: primero.escaneo, creadas: [], yaEscaneado: true });
    expect(await repoLicitacionesDeVenta.listarTodas()).toHaveLength(despues.length);
    expect(
      (await repoEscaneosDeLicitaciones.listarTodas()).filter((e) => e.fecha === HOY),
    ).toHaveLength(1);
  });

  it("escoge primero las oportunidades que la semilla no usó", async () => {
    const usadas = new Set(
      (await repoLicitacionesDeVenta.listarTodas()).map((l) => l.origenId),
    );
    const { creadas } = await escanearLicitaciones(HOY);
    for (const creada of creadas) expect(usadas.has(creada.origenId)).toBe(false);
  });
});

describe("preciosDeReferencia", () => {
  it("con el cotizador apagado no calcula nada", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter((s) => s !== "cotizador"),
    });
    const { prePropuesta } = await primeraPorValidar();
    expect(await preciosDeReferencia(prePropuesta.partidas)).toBeNull();
  });

  it("con el cotizador prendido da el precio de referencia de cada producto", async () => {
    storeConfiguracion.setState({
      solucionesActivas: [...new Set([...solucionesOriginales, "cotizador" as const])],
    });
    const { prePropuesta } = await primeraPorValidar();
    const precios = await preciosDeReferencia(prePropuesta.partidas);
    expect(precios?.size).toBe(
      new Set(prePropuesta.partidas.map((p) => p.productoId)).size,
    );
    for (const partida of prePropuesta.partidas) {
      const producto = await repoProductos.obtener(partida.productoId);
      if (!producto) throw new Error(partida.productoId);
      expect(precios?.get(partida.productoId)).toBe(precioDeReferencia(producto));
    }
  });
});
