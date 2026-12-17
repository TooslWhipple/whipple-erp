import { describe, expect, it } from "vitest";

import { apartado, contratoDeOficina, espacio, PISO_DE_PRUEBA, tarifa } from "./fixtures";
import {
  HORAS_DE_APARTADO,
  comoFacturable,
  estadoDeOficina,
  lugaresLibres,
  problemasDePublicacion,
  resumenDelPiso,
  siguienteFolioDeContrato,
  siguienteLugarLibre,
  textoDeTarifa,
} from "./oficinas";
import type { EstadoDeOficina } from "./tipos";

const HOY = "2026-12-07";
const AHORA = "2026-12-07T10:00:00-06:00";

describe("estadoDeOficina", () => {
  it("es libre sin contrato ni apartado", () => {
    expect(estadoDeOficina("esp-0001", [], [], HOY, AHORA)).toBe("LIBRE");
  });

  it("un apartado vigente la aparta y uno vencido la deja libre", () => {
    expect(estadoDeOficina("esp-0001", [], [apartado()], HOY, AHORA)).toBe("APARTADA");
    const vencido = apartado({ venceEl: "2026-12-07T09:59:00-06:00" });
    expect(estadoDeOficina("esp-0001", [], [vencido], HOY, AHORA)).toBe("LIBRE");
  });

  it("vence a la hora exacta, también a la medianoche", () => {
    const medianoche = apartado({ venceEl: "2026-12-08T00:00:00-06:00" });
    expect(
      estadoDeOficina("esp-0001", [], [medianoche], HOY, "2026-12-07T23:59:59-06:00"),
    ).toBe("APARTADA");
    expect(
      estadoDeOficina(
        "esp-0001",
        [],
        [medianoche],
        "2026-12-08",
        "2026-12-08T00:00:00-06:00",
      ),
    ).toBe("LIBRE");
  });

  it("un apartado liberado no cuenta", () => {
    const liberado = apartado({ liberadoEl: "2026-12-07T09:00:00-06:00" });
    expect(estadoDeOficina("esp-0001", [], [liberado], HOY, AHORA)).toBe("LIBRE");
  });

  it("el contrato vigente gana al apartado, aunque no haya empezado", () => {
    expect(
      estadoDeOficina("esp-0001", [contratoDeOficina()], [apartado()], HOY, AHORA),
    ).toBe("RENTADA");
    const porEmpezar = contratoDeOficina({ inicio: "2027-01-10", fin: "2028-01-10" });
    expect(estadoDeOficina("esp-0001", [porEmpezar], [], HOY, AHORA)).toBe("RENTADA");
  });

  it("un contrato terminado no cuenta y deja ver el apartado", () => {
    const terminado = contratoDeOficina({ estado: "TERMINADO", terminadoEl: HOY });
    expect(estadoDeOficina("esp-0001", [terminado], [apartado()], HOY, AHORA)).toBe(
      "APARTADA",
    );
  });

  it("el apartado dura lo mismo que el de un local", () => {
    expect(HORAS_DE_APARTADO).toBe(72);
  });
});

describe("resumenDelPiso", () => {
  it("cuenta lo que dibuja el plano, con las salas aparte", () => {
    const dibujados = [
      espacio({ id: "a" }),
      espacio({ id: "b" }),
      espacio({ id: "c" }),
      espacio({ id: "d", tipo: "SALA_DE_JUNTAS" }),
    ];
    const estados = new Map<string, EstadoDeOficina>([
      ["a", "LIBRE"],
      ["b", "APARTADA"],
      ["c", "RENTADA"],
    ]);
    expect(resumenDelPiso(dibujados, estados)).toEqual({
      libres: 1,
      apartadas: 1,
      rentadas: 1,
      salas: 1,
    });
    const total = resumenDelPiso(dibujados, estados);
    expect(total.libres + total.apartadas + total.rentadas + total.salas).toBe(
      dibujados.length,
    );
  });
});

describe("problemasDePublicacion", () => {
  it("vacío con todo en orden", () => {
    expect(problemasDePublicacion(espacio(), tarifa())).toEqual([]);
  });

  it("sin foto da el motivo", () => {
    expect(problemasDePublicacion(espacio({ fotos: [] }), tarifa())).toEqual([
      "Sube al menos una foto.",
    ]);
  });

  it("sin tarifa, o con la de otra sede o tipo, da el motivo", () => {
    const motivo = "La sede no tiene tarifa para oficina privada.";
    expect(problemasDePublicacion(espacio(), undefined)).toEqual([motivo]);
    expect(problemasDePublicacion(espacio(), tarifa({ sedeId: "sed-0002" }))).toEqual([
      motivo,
    ]);
    expect(
      problemasDePublicacion(espacio(), tarifa({ tipo: "OFICINA_COMPARTIDA" })),
    ).toEqual([motivo]);
  });

  it("exige nombre, capacidad y superficie positivas", () => {
    expect(
      problemasDePublicacion(
        espacio({ nombre: " ", capacidad: 0, superficieM2: -1 }),
        tarifa(),
      ),
    ).toEqual([
      "Falta el nombre o número del espacio.",
      "La capacidad debe ser mayor que cero.",
      "La superficie debe ser mayor que cero.",
    ]);
  });
});

describe("comoFacturable", () => {
  it("lleva cero meses de gracia y los datos del contrato", () => {
    expect(comoFacturable(contratoDeOficina())).toEqual({
      id: "cof-0001",
      sucursalId: "suc-001",
      clienteId: "cli-0002",
      inicio: "2026-11-03",
      fin: "2027-11-03",
      rentaMensual: 12_000,
      mesesGracia: 0,
    });
  });
});

describe("folios y lugares", () => {
  it("el siguiente folio COF es uno más que el mayor del año", () => {
    expect(siguienteFolioDeContrato(["COF-2026-0004", "COF-2025-0009"], HOY)).toBe(
      "COF-2026-0005",
    );
    expect(siguienteFolioDeContrato([], HOY)).toBe("COF-2026-0001");
  });

  it("los lugares libres excluyen los ocupados del mismo piso", () => {
    const ocupados = [
      espacio({ id: "a", lugarId: "l1" }),
      espacio({ id: "b", lugarId: "l3", pisoId: "otro-piso" }),
    ];
    expect(lugaresLibres(PISO_DE_PRUEBA, ocupados).map((l) => l.id)).toEqual([
      "l2",
      "l3",
    ]);
    expect(siguienteLugarLibre(PISO_DE_PRUEBA, ocupados)?.id).toBe("l2");
    expect(lugaresLibres(PISO_DE_PRUEBA, ocupados, "a").map((l) => l.id)).toEqual([
      "l1",
      "l2",
      "l3",
    ]);
  });
});

describe("textoDeTarifa", () => {
  it("da el monto con su unidad: al mes para oficinas y por hora para salas", () => {
    expect(textoDeTarifa(tarifa())).toBe("$12,000.00 al mes");
    expect(
      textoDeTarifa(tarifa({ tipo: "SALA_DE_JUNTAS", monto: 450, unidad: "HORA" })),
    ).toBe("$450.00 por hora");
  });
});
