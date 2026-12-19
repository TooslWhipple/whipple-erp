import { describe, expect, it } from "vitest";

import { redondearCentavos } from "@/nucleo/dinero";
import { sumarDias, sumarMeses } from "@/nucleo/fechas";

import { unaLista, unCiclo } from "./fixtures";
import { TOLERANCIA_DE_MERMA } from "./parametros";
import {
  etiquetaDeReferencia,
  mermaEsperada,
  precioDeReferencia,
  simularCompra,
  type EntradaDeSimulacion,
} from "./simulador";
import type { CicloDeEngorda, ProveedorDeGanado } from "./tipos";

const HOY = "2026-12-17";

const NORTE: Pick<ProveedorDeGanado, "id" | "zona"> = { id: "pga-1", zona: "NORTE" };
const BAJIO: Pick<ProveedorDeGanado, "id" | "zona"> = { id: "pga-5", zona: "BAJIO" };

const LISTAS = [
  unaLista({ id: "lpr-1", tipo: "VENTA", clase: "B", precioPorKilo: 48 }),
  unaLista({ id: "lpr-2", tipo: "VENTA", clase: "C", precioPorKilo: 45 }),
  unaLista({ id: "lpr-3", tipo: "MAIZ", clase: undefined, precioPorKilo: 3.5 }),
];

/** Un embarque del proveedor con la merma dada sobre 300 kg de origen. */
function embarque(
  indice: number,
  proveedor: Pick<ProveedorDeGanado, "id" | "zona">,
  merma: number,
  parcial: Partial<CicloDeEngorda> = {},
): CicloDeEngorda {
  return unCiclo({
    id: `cic-${proveedor.id}-${indice}`,
    proveedorId: proveedor.id,
    zona: proveedor.zona,
    inicio: sumarDias(HOY, -10 * (indice + 1)),
    pesoOrigen: 300,
    pesoJaula: 300 * (1 - merma),
    ...parcial,
  });
}

function entrada(parcial: Partial<EntradaDeSimulacion> = {}): EntradaDeSimulacion {
  return {
    proveedor: NORTE,
    cabezas: 100,
    pesoOrigen: 300,
    precioOfrecido: 55,
    horasEnRuta: 9,
    ciclos: [0, 1, 2].map((i) => embarque(i, NORTE, 0.118)),
    listas: LISTAS,
    hoy: HOY,
    ...parcial,
  };
}

function simular(parcial: Partial<EntradaDeSimulacion> = {}) {
  const resultado = simularCompra(entrada(parcial));
  if (!resultado) throw new Error("Con listas vigentes hay simulación.");
  return resultado;
}

describe("simulador de compra", () => {
  it("un proveedor del Norte es clase B y uno del Bajío clase C", () => {
    expect(simular().clase).toBe("B");
    expect(simular({ proveedor: BAJIO }).clase).toBe("C");
  });

  it("la referencia toma mínimo, promedio y máximo, y un embarque de hace 7 meses no cuenta", () => {
    const ciclos = [
      embarque(0, NORTE, 0.1, { precioCompraPorKilo: 80 }),
      embarque(1, NORTE, 0.1, { precioCompraPorKilo: 82 }),
      embarque(2, NORTE, 0.1, { precioCompraPorKilo: 84 }),
      embarque(3, NORTE, 0.1, {
        precioCompraPorKilo: 40,
        inicio: sumarMeses(HOY, -7),
      }),
      embarque(4, BAJIO, 0.1, { precioCompraPorKilo: 99 }),
    ];
    expect(precioDeReferencia(ciclos, NORTE.id, HOY)).toEqual({
      minimo: 80,
      promedio: 82,
      maximo: 84,
      embarques: 3,
    });
    expect(precioDeReferencia(ciclos, "pga-sin-historial", HOY)).toBeUndefined();
  });

  it("la referencia solo toma los últimos 5 embarques", () => {
    const ciclos = [0, 1, 2, 3, 4, 5].map((i) =>
      embarque(i, NORTE, 0.1, { precioCompraPorKilo: 60 + i }),
    );
    expect(precioDeReferencia(ciclos, NORTE.id, HOY)).toMatchObject({
      minimo: 60,
      maximo: 64,
      embarques: 5,
    });
  });

  it("con tres embarques propios la merma es la del proveedor", () => {
    const esperada = mermaEsperada(entrada().ciclos, NORTE);
    expect(esperada?.origen).toBe("proveedor");
    expect(esperada?.merma).toBeCloseTo(0.118, 10);
  });

  it("con dos embarques propios la merma es la de su zona", () => {
    const otro = { id: "pga-2", zona: "NORTE" as const };
    const ciclos = [
      embarque(0, NORTE, 0.1),
      embarque(1, NORTE, 0.1),
      embarque(2, otro, 0.04),
      embarque(3, otro, 0.04),
      embarque(4, BAJIO, 0.3),
    ];
    const esperada = mermaEsperada(ciclos, NORTE);
    expect(esperada?.origen).toBe("zona");
    expect(esperada?.embarques).toBe(4);
    expect(esperada?.merma).toBeCloseTo(0.07, 10);
  });

  it("sin embarques en la zona la merma es indefinida y el simulador supone la tolerancia", () => {
    const ciclos = [embarque(0, NORTE, 0.1)];
    expect(mermaEsperada(ciclos, BAJIO)).toBeUndefined();
    const resultado = simular({ proveedor: BAJIO, ciclos });
    expect(resultado.merma).toBe(TOLERANCIA_DE_MERMA);
    expect(resultado.mermaSupuesta).toBe(true);
    expect(resultado.origenDeMerma).toBeUndefined();
  });

  it("una merma de 11.8 % con 9 h está dentro del 13 % y una de 14 % está fuera", () => {
    const dentro = simular();
    expect(dentro.tolerancia).toBeCloseTo(0.13, 10);
    expect(dentro.dentroDeTolerancia).toBe(true);
    expect(dentro.mermaSupuesta).toBe(false);
    const fuera = simular({ ciclos: [0, 1, 2].map((i) => embarque(i, NORTE, 0.14)) });
    expect(fuera.dentroDeTolerancia).toBe(false);
  });

  it("calcula el peso llegado y el costo por kilo llegado con la merma", () => {
    const resultado = simular();
    expect(resultado.pesoLlegado).toBeCloseTo(300 * 0.882, 10);
    expect(resultado.costoPorKiloLlegado).toBeCloseTo(55 / 0.882, 10);
  });

  it("con el precio igual al punto de equilibrio la utilidad es cero a centavos", () => {
    const { puntoDeEquilibrio } = simular();
    const enElPunto = simular({ precioOfrecido: puntoDeEquilibrio });
    expect(Math.abs(enElPunto.utilidad)).toBeLessThanOrEqual(0.01);
  });

  it("el punto redondeado a centavos no se marca y un centavo más sí", () => {
    const punto = redondearCentavos(simular().puntoDeEquilibrio);
    expect(simular({ precioOfrecido: punto }).pasaDelEquilibrio).toBe(false);
    expect(
      simular({ precioOfrecido: redondearCentavos(punto + 0.01) }).pasaDelEquilibrio,
    ).toBe(true);
  });

  it("sin listas de precio no hay simulación", () => {
    expect(simularCompra(entrada({ listas: [] }))).toBeUndefined();
    expect(simularCompra(entrada({ listas: LISTAS.slice(0, 2) }))).toBeUndefined();
  });
});

describe("etiquetaDeReferencia", () => {
  it("dice los embarques realmente usados", () => {
    expect(etiquetaDeReferencia(1)).toBe("$/kg último embarque");
    expect(etiquetaDeReferencia(2)).toBe("$/kg últimos 2 embarques");
    expect(etiquetaDeReferencia(5)).toBe("$/kg últimos 5 embarques");
  });
});
