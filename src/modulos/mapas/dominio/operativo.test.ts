import { describe, expect, it } from "vitest";

import {
  crearCuentaPorCobrar,
  crearCuentaPorPagar,
  crearProyecto,
  crearUbicacion,
} from "./fixtures";
import {
  indicadoresDeObra,
  normalizarZona,
  obrasOperativas,
  peorSemaforo,
  proyectosSinUbicar,
  resumirPorZona,
  semaforoOperativo,
  tamanosPorTercios,
  tiempoTranscurrido,
  zonasDeSucursal,
} from "./operativo";
import type { ObraOperativa } from "./tipos";

/** A la mitad exacta del plazo de `crearProyecto` (2026-01-01 a 2026-12-31: 364 días). */
const MITAD = "2026-07-02";

describe("indicadoresDeObra", () => {
  it("una obra con ejercido mayor que su presupuesto sale POR_VALIDAR con su excedente", () => {
    const proyecto = crearProyecto();
    const indicadores = indicadoresDeObra(
      proyecto,
      [],
      [crearCuentaPorPagar({ total: 1_200_000 })],
      [],
      MITAD,
    );
    expect(indicadores).toMatchObject({
      presupuesto: 1_000_000,
      ejercido: 1_200_000,
      porEjercer: 0,
      excedente: 200_000,
    });
    expect(semaforoOperativo(proyecto, indicadores, MITAD)).toBe("POR_VALIDAR");
  });

  it("el ejercido es lo pagado, no el total comprometido", () => {
    const indicadores = indicadoresDeObra(
      crearProyecto(),
      [],
      [crearCuentaPorPagar({ total: 500_000, pagado: 200_000 })],
      [],
      MITAD,
    );
    expect(indicadores.ejercido).toBe(200_000);
    expect(indicadores.porEjercer).toBe(800_000);
    expect(indicadores.porcentajeEjercido).toBeCloseTo(0.2);
  });

  it("por facturar es la venta con IVA menos lo facturado y nunca es negativo", () => {
    const proyecto = crearProyecto();
    const parcial = indicadoresDeObra(
      proyecto,
      [crearCuentaPorCobrar({ total: 740_000 })],
      [],
      [],
      MITAD,
    );
    expect(parcial.porFacturar).toBe(1_000_000);
    const excedido = indicadoresDeObra(
      proyecto,
      [crearCuentaPorCobrar({ total: 2_000_000 })],
      [],
      [],
      MITAD,
    );
    expect(excedido.porFacturar).toBe(0);
  });
});

describe("tiempoTranscurrido", () => {
  it("se acota entre 0 y 1", () => {
    expect(tiempoTranscurrido(crearProyecto(), "2025-06-01")).toBe(0);
    expect(tiempoTranscurrido(crearProyecto(), MITAD)).toBeCloseTo(0.5);
    expect(tiempoTranscurrido(crearProyecto(), "2027-06-01")).toBe(1);
  });

  it("sin fin estimado, o con fin igual al inicio, es null", () => {
    expect(
      tiempoTranscurrido(crearProyecto({ fechaFinEstimada: undefined }), MITAD),
    ).toBeNull();
    expect(
      tiempoTranscurrido(crearProyecto({ fechaFinEstimada: "2026-01-01" }), MITAD),
    ).toBeNull();
  });
});

describe("semaforoOperativo", () => {
  const proyecto = crearProyecto();
  const conEjercido = (fraccion: number) => ({
    presupuesto: 1_000_000,
    ejercido: fraccion * 1_000_000,
  });

  it("a 50% de tiempo y 70% ejercido sale POR_AGOTARSE", () => {
    expect(semaforoOperativo(proyecto, conEjercido(0.7), MITAD)).toBe("POR_AGOTARSE");
  });

  it("a 90% ejercido sale POR_AGOTARSE aunque vaya al paso del tiempo", () => {
    expect(semaforoOperativo(proyecto, conEjercido(0.9), "2026-12-20")).toBe(
      "POR_AGOTARSE",
    );
  });

  it("de 5 a menos de 15 puntos por delante sale ATENCION", () => {
    expect(semaforoOperativo(proyecto, conEjercido(0.55), MITAD)).toBe("ATENCION");
    expect(semaforoOperativo(proyecto, conEjercido(0.64), MITAD)).toBe("ATENCION");
    expect(semaforoOperativo(proyecto, conEjercido(0.65), MITAD)).toBe("POR_AGOTARSE");
  });

  it("al paso o detrás del tiempo sale EN_RITMO", () => {
    expect(semaforoOperativo(proyecto, conEjercido(0.54), MITAD)).toBe("EN_RITMO");
    expect(semaforoOperativo(proyecto, conEjercido(0.2), MITAD)).toBe("EN_RITMO");
  });

  it("una obra sin fin estimado, o con fin igual al inicio, solo da POR_VALIDAR o EN_RITMO", () => {
    for (const fechaFinEstimada of [undefined, "2026-01-01"]) {
      const sinPlazo = crearProyecto({ fechaFinEstimada });
      expect(semaforoOperativo(sinPlazo, conEjercido(0.95), MITAD)).toBe("EN_RITMO");
      expect(semaforoOperativo(sinPlazo, conEjercido(0.7), MITAD)).toBe("EN_RITMO");
      expect(semaforoOperativo(sinPlazo, conEjercido(1.1), MITAD)).toBe("POR_VALIDAR");
    }
  });

  it("una obra terminada o sin presupuesto solo da POR_VALIDAR o EN_RITMO", () => {
    const terminado = crearProyecto({ estado: "TERMINADO" });
    expect(semaforoOperativo(terminado, conEjercido(0.95), MITAD)).toBe("EN_RITMO");
    expect(semaforoOperativo(proyecto, { presupuesto: 0, ejercido: 0 }, MITAD)).toBe(
      "EN_RITMO",
    );
    expect(semaforoOperativo(proyecto, { presupuesto: 0, ejercido: 10 }, MITAD)).toBe(
      "POR_VALIDAR",
    );
  });

  it("el peor semáforo sigue el orden de gravedad", () => {
    expect(peorSemaforo(["EN_RITMO", "ATENCION"])).toBe("ATENCION");
    expect(peorSemaforo(["POR_AGOTARSE", "POR_VALIDAR"])).toBe("POR_VALIDAR");
    expect(peorSemaforo([])).toBe("EN_RITMO");
  });
});

describe("obrasOperativas y proyectosSinUbicar", () => {
  const vigente = crearProyecto();
  const cancelado = crearProyecto({ id: "proy-2", estado: "CANCELADO" });
  const sinUbicar = crearProyecto({ id: "proy-3" });
  const ubicaciones = [
    crearUbicacion(),
    crearUbicacion({ id: "ubi-2", proyectoId: "proy-2" }),
    crearUbicacion({ id: "ubi-3", tipo: "BASE", proyectoId: undefined, nombre: "Base" }),
  ];

  it("una cancelada no entra al mapa ni a la lista de sin ubicar", () => {
    const obras = obrasOperativas({
      ubicaciones,
      proyectos: [vigente, cancelado, sinUbicar],
      cuentasPorCobrar: [],
      cuentasPorPagar: [],
      categorias: [],
      hoy: MITAD,
    });
    expect(obras.map((o) => o.proyecto.id)).toEqual(["proy-1"]);
    const otroCancelado = crearProyecto({ id: "proy-4", estado: "CANCELADO" });
    expect(
      proyectosSinUbicar([vigente, cancelado, sinUbicar, otroCancelado], ubicaciones).map(
        (p) => p.id,
      ),
    ).toEqual(["proy-3"]);
  });
});

describe("tamanosPorTercios", () => {
  it("el tamaño del pin reparte las obras por tercios", () => {
    expect(tamanosPorTercios([60, 10, 50, 20, 40, 30])).toEqual([
      "lg",
      "sm",
      "lg",
      "sm",
      "md",
      "md",
    ]);
  });

  it("valores iguales caen en el mismo tercio; todos iguales o uno solo es md", () => {
    expect(tamanosPorTercios([10, 10, 30])).toEqual(["sm", "sm", "lg"]);
    expect(tamanosPorTercios([5, 5])).toEqual(["md", "md"]);
    expect(tamanosPorTercios([5])).toEqual(["md"]);
    expect(tamanosPorTercios([])).toEqual([]);
  });
});

describe("resumirPorZona", () => {
  function obra(
    id: string,
    sucursalId: string,
    zona: string,
    presupuesto: number,
    ejercido: number,
  ) {
    const proyecto = crearProyecto({ id, sucursalId });
    const indicadores = indicadoresDeObra(
      proyecto,
      [],
      [crearCuentaPorPagar({ id: `cxp-${id}`, proyectoId: id, total: ejercido })],
      [],
      MITAD,
    );
    const ajustados = {
      ...indicadores,
      presupuesto,
      porEjercer: Math.max(0, presupuesto - ejercido),
      excedente: Math.max(0, ejercido - presupuesto),
      porcentajeEjercido: ejercido / presupuesto,
    };
    return {
      ubicacion: crearUbicacion({ id: `ubi-${id}`, sucursalId, zona, proyectoId: id }),
      proyecto,
      indicadores: ajustados,
      semaforo: semaforoOperativo(proyecto, ajustados, MITAD),
    } satisfies ObraOperativa;
  }

  const obras = [
    obra("p1", "suc-001", "Centro", 1_000, 500),
    obra("p2", "suc-001", "Centro", 1_000, 1_200),
    obra("p3", "suc-002", "Centro", 2_000, 100),
  ];

  it("con «Todas», separa dos zonas del mismo nombre de sucursales distintas", () => {
    const zonas = resumirPorZona(obras, true);
    expect(zonas.map((z) => z.clave)).toEqual(["suc-001|Centro", "suc-002|Centro"]);
    expect(zonas[0]).toMatchObject({
      zona: "Centro",
      sucursalId: "suc-001",
      obras: 2,
      presupuesto: 2_000,
      ejercido: 1_700,
      porEjercer: 300,
      excedente: 200,
      semaforo: "POR_VALIDAR",
    });
    expect(zonas[0].porcentajeEjercido).toBeCloseTo(0.85);
  });

  it("con una sucursal, agrupa solo por zona", () => {
    const zonas = resumirPorZona(obras, false);
    expect(zonas).toHaveLength(1);
    expect(zonas[0]).toMatchObject({ clave: "Centro", obras: 3 });
    expect(zonas[0].sucursalId).toBeUndefined();
  });
});

describe("zonas", () => {
  const ubicaciones = [
    crearUbicacion({ zona: "Poniente" }),
    crearUbicacion({ id: "ubi-2", zona: "Norte" }),
    crearUbicacion({ id: "ubi-3", zona: "Norte" }),
    crearUbicacion({ id: "ubi-4", zona: "Sur", sucursalId: "suc-002" }),
  ];

  it("lista las zonas de la sucursal sin repetir", () => {
    expect(zonasDeSucursal(ubicaciones, "suc-001")).toEqual(["Norte", "Poniente"]);
  });

  it("guarda la zona sin espacios sobrantes y con la grafía existente", () => {
    expect(normalizarZona("  norte ", ["Norte", "Poniente"])).toBe("Norte");
    expect(normalizarZona(" Valle   alto ", ["Norte"])).toBe("Valle alto");
  });
});
