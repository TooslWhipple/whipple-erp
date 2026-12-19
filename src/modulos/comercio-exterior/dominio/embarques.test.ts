import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import {
  REGLA_ADUANA_DETENIDA,
  REGLA_ETA_VENCIDA,
  SIN_FILTROS,
  alertaDeEmbarque,
  filtrarEmbarques,
  indicadoresDeEmbarques,
  navierasEn,
  validarEmbarque,
} from "./embarques";
import { unEmbarque } from "./fixtures";

const HOY = "2026-12-07";

describe("indicadores de embarques", () => {
  it("activos y contenedores en curso cuentan solo los activos", () => {
    const embarques = [
      unEmbarque({
        id: "a",
        estado: "EN_TRANSITO",
        contenedores: [
          { numero: "A1", tipo: "20" },
          { numero: "A2", tipo: "40" },
        ],
      }),
      unEmbarque({ id: "b", estado: "EN_ADUANA" }),
      unEmbarque({ id: "c", estado: "PUERTO_ORIGEN" }),
      unEmbarque({
        id: "d",
        estado: "ENTREGADO",
        contenedores: [
          { numero: "D1", tipo: "20" },
          { numero: "D2", tipo: "20" },
        ],
      }),
      unEmbarque({ id: "e", estado: "CERRADO" }),
    ];
    expect(indicadoresDeEmbarques(embarques)).toEqual({
      activos: 3,
      enAgua: 1,
      enPuertoOAduana: 2,
      contenedoresEnCurso: 4,
    });
  });

  it("«en agua» es solo en tránsito y «puerto o aduana» suma puerto origen y aduana", () => {
    const embarques = [
      unEmbarque({ estado: "TERRESTRE" }),
      unEmbarque({ estado: "FABRICACION" }),
      unEmbarque({ estado: "EN_ADUANA" }),
    ];
    const indicadores = indicadoresDeEmbarques(embarques);
    expect(indicadores.enAgua).toBe(0);
    expect(indicadores.enPuertoOAduana).toBe(1);
  });
});

describe("búsqueda y filtros", () => {
  const embarques = [
    unEmbarque({
      id: "a",
      referencia: "SHP-2026-0001",
      naviera: "Maersk Line",
      contenedores: [{ numero: "MAEU7654321", tipo: "40" }],
      booking: "MAEU-BK-1000001",
      bl: "MAEU900000001",
    }),
    unEmbarque({
      id: "b",
      referencia: "SHP-2026-0002",
      naviera: "Hapag-Lloyd",
      estado: "EN_ADUANA",
      contenedores: [{ numero: "HLCU1112223", tipo: "20" }],
      booking: "HLCU-BK-2000002",
      bl: "HLCUKUL2609921",
    }),
  ];

  it("encuentra por contenedor, BL y booking sin distinguir mayúsculas", () => {
    const ids = (texto: string) =>
      filtrarEmbarques(embarques, { ...SIN_FILTROS, texto }).map((e) => e.id);
    expect(ids("maeu765")).toEqual(["a"]);
    expect(ids("hlcukul")).toEqual(["b"]);
    expect(ids("bk-2000002")).toEqual(["b"]);
    expect(ids("  HÁPAG ")).toEqual(["b"]);
    expect(ids("shp-2026")).toEqual(["a", "b"]);
  });

  it("filtra por estado y por naviera", () => {
    expect(
      filtrarEmbarques(embarques, { ...SIN_FILTROS, estado: "EN_ADUANA" }).map(
        (e) => e.id,
      ),
    ).toEqual(["b"]);
    expect(
      filtrarEmbarques(embarques, { ...SIN_FILTROS, naviera: "Maersk Line" }).map(
        (e) => e.id,
      ),
    ).toEqual(["a"]);
  });

  it("las navieras del filtro salen sin repetir y en orden", () => {
    expect(navierasEn([...embarques, embarques[0]])).toEqual([
      "Hapag-Lloyd",
      "Maersk Line",
    ]);
  });
});

describe("alertas de embarque", () => {
  it("una ETA de hace 3 días da atención y una de hace 8, urgente", () => {
    const hace3 = alertaDeEmbarque(unEmbarque({ eta: sumarDias(HOY, -3) }), HOY);
    expect(hace3?.regla).toBe(REGLA_ETA_VENCIDA);
    expect(hace3?.severidad).toBe("ATENCION");
    const hace8 = alertaDeEmbarque(
      unEmbarque({ estado: "PUERTO_ORIGEN", eta: sumarDias(HOY, -8) }),
      HOY,
    );
    expect(hace8?.severidad).toBe("URGENTE");
    expect(alertaDeEmbarque(unEmbarque({ eta: HOY }), HOY)).toBeUndefined();
  });

  it("en aduana desde hace 4 días no alerta, desde hace 5 sí y desde hace 10 es urgente", () => {
    const enAduana = (dias: number) =>
      alertaDeEmbarque(
        unEmbarque({
          estado: "EN_ADUANA",
          estadoDesde: sumarDias(HOY, -dias),
          eta: sumarDias(HOY, -dias),
        }),
        HOY,
      );
    expect(enAduana(4)).toBeUndefined();
    expect(enAduana(5)?.regla).toBe(REGLA_ADUANA_DETENIDA);
    expect(enAduana(5)?.severidad).toBe("ATENCION");
    expect(enAduana(10)?.severidad).toBe("URGENTE");
  });

  it("entregado, terrestre y en aduana reciente con ETA pasada no dan ETA vencida", () => {
    const etaPasada = sumarDias(HOY, -20);
    for (const estado of ["ENTREGADO", "TERRESTRE", "CERRADO"] as const) {
      expect(alertaDeEmbarque(unEmbarque({ estado, eta: etaPasada }), HOY), estado).toBe(
        undefined,
      );
    }
    expect(
      alertaDeEmbarque(
        unEmbarque({
          estado: "EN_ADUANA",
          eta: etaPasada,
          estadoDesde: sumarDias(HOY, -2),
        }),
        HOY,
      ),
    ).toBeUndefined();
  });
});

describe("validación del embarque", () => {
  const valido = {
    booking: "BK-1",
    bl: "BL-1",
    etd: "2026-12-01",
    eta: "2026-12-30",
    contenedores: [{ numero: "MAEU1234567", tipo: "40" as const }],
  };

  it("un embarque completo pasa, también con la ETA igual a la ETD", () => {
    expect(validarEmbarque(valido)).toBeNull();
    expect(validarEmbarque({ ...valido, eta: valido.etd })).toBeNull();
  });

  it("rechaza la ETA anterior a la ETD", () => {
    expect(validarEmbarque({ ...valido, eta: "2026-11-30" })).toEqual({
      campo: "eta",
      motivo: "La ETA no puede ser anterior a la ETD.",
    });
  });

  it("rechaza sin contenedores y con contenedores repetidos", () => {
    expect(validarEmbarque({ ...valido, contenedores: [] })?.campo).toBe("contenedores");
    const repetido = validarEmbarque({
      ...valido,
      contenedores: [
        { numero: "MAEU1234567", tipo: "40" },
        { numero: "maeu 1234567", tipo: "20" },
      ],
    });
    expect(repetido).toEqual({
      campo: "contenedores",
      indice: 1,
      motivo: "El contenedor MAEU1234567 está repetido.",
    });
  });

  it("rechaza booking o BL vacíos", () => {
    expect(validarEmbarque({ ...valido, booking: "  " })?.campo).toBe("booking");
    expect(validarEmbarque({ ...valido, bl: "" })?.campo).toBe("bl");
  });
});
