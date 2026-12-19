import { describe, expect, it } from "vitest";

import { sumarDias } from "@/nucleo/fechas";

import {
  semillaCiclos,
  semillaCorrales,
  semillaListasDePrecio,
  semillaPesajes,
  semillaProveedoresDeGanado,
} from "../datos/semillas";
import {
  checklistDeCierre,
  filasDeHistorico,
  pideComentario,
  porCerrar,
  puedeCerrarse,
  tarjetasDeCierre,
  type IdDePunto,
  type PuntoDelChecklist,
} from "./cierre";
import { unaLista, unCiclo, unConsumo, unPesaje } from "./fixtures";
import type { EntradaDeMargen } from "./proyeccion";
import type { CicloDeEngorda, Corral, ProveedorDeGanado } from "./tipos";

const HOY = "2026-12-17";

/** Abierto a 3 días de su fin, con todo en orden salvo lo que cambie cada prueba. */
const CICLO = unCiclo({ inicio: sumarDias(HOY, -195), cabezas: 100 });

const SALIDA = unPesaje({ id: "psj-sal", tipo: "SALIDA", fecha: HOY, pesoPromedio: 590 });

/** Consumo de cada día de la ventana, de hoy − 13 a ayer, salvo los días `sin`. */
function bitacora(ciclo: CicloDeEngorda, sin: readonly number[] = []) {
  const consumos = [];
  for (let hace = 13; hace >= 1; hace -= 1) {
    if (sin.includes(hace)) continue;
    consumos.push(
      unConsumo({
        id: `cdi-${hace}`,
        cicloId: ciclo.id,
        fecha: sumarDias(HOY, -hace),
        kgPorCabeza: 13,
      }),
    );
  }
  return consumos;
}

function puntoDe(checklist: readonly PuntoDelChecklist[], id: IdDePunto) {
  const encontrado = checklist.find((p) => p.id === id);
  if (!encontrado) throw new Error(`El checklist trae el punto ${id}.`);
  return encontrado;
}

/** Una entrada del margen con ingreso de 10,000 y el margen pedido; sin alimento salvo que se pida. */
function entradaConMargen(margen: number, costoRacion = 0): EntradaDeMargen {
  return {
    cabezas: 1,
    pesoFinal: 100,
    precioVenta: 100,
    pesoOrigen: 1,
    precioCompra: 10_000 * (1 - margen) - 1_000 * costoRacion,
    consumoPorCabezaDia: 10,
    dias: 100,
    costoRacion,
  };
}

const CORRALES: Corral[] = [
  {
    id: "crl-1",
    sucursalId: "suc-001",
    creadoEn: "2026-01-01T09:00:00-06:00",
    actualizadoEn: "2026-01-01T09:00:00-06:00",
    clave: "104-A",
    capacidad: 200,
    responsableDeTurno: "Héctor Lozano",
  },
];

const PROVEEDORES: ProveedorDeGanado[] = [
  {
    id: "pga-1",
    creadoEn: "2026-01-01T09:00:00-06:00",
    actualizadoEn: "2026-01-01T09:00:00-06:00",
    nombre: "Ganadera Los Encinos",
    zona: "NORTE",
    activo: true,
  },
];

function cerrado(id: string, fecha: string): CicloDeEngorda {
  return unCiclo({
    id,
    folio: `C-2026-${id}`,
    inicio: sumarDias(fecha, -198),
    estado: "CERRADO",
    cierre: {
      fecha,
      cabezasEnRastro: 118,
      pesoFinal: 593,
      precioVentaPorKilo: 50,
      margenReal: 0.08,
      usuarioId: "usr-001",
    },
  });
}

describe("checklist de cierre", () => {
  it("un ciclo con todo en orden y sin rastro capturado puede cerrarse sin comentario", () => {
    const checklist = checklistDeCierre(CICLO, [SALIDA], bitacora(CICLO), HOY);
    expect(checklist.map((p) => p.id)).toEqual([
      "MERMA",
      "TICKET",
      "ID_DUPLICADO",
      "DIAS_SIN_ALIMENTO",
      "REMISION",
      "RASTRO",
    ]);
    expect(puntoDe(checklist, "RASTRO")).toMatchObject({
      estado: "PENDIENTE",
      texto: "Se captura al cerrar",
    });
    expect(puedeCerrarse(checklist)).toEqual({ puede: true });
    expect(pideComentario(checklist)).toBe(false);
  });

  it("sin pesaje de salida el ticket está en rojo y no puede cerrarse", () => {
    const checklist = checklistDeCierre(CICLO, [], bitacora(CICLO), HOY);
    expect(puntoDe(checklist, "TICKET").estado).toBe("ROJO");
    const resultado = puedeCerrarse(checklist);
    expect(resultado.puede).toBe(false);
    if (!resultado.puede) expect(resultado.motivo).toContain("Ticket de báscula");
  });

  it("un ID duplicado sale «1 pendiente» en rojo y dos «2 pendientes»", () => {
    const uno = checklistDeCierre({ ...CICLO, idsDuplicados: 1 }, [SALIDA], [], HOY);
    expect(puntoDe(uno, "ID_DUPLICADO")).toMatchObject({
      estado: "ROJO",
      texto: "1 pendiente",
    });
    const dos = checklistDeCierre({ ...CICLO, idsDuplicados: 2 }, [SALIDA], [], HOY);
    expect(puntoDe(dos, "ID_DUPLICADO").texto).toBe("2 pendientes");
  });

  it("sin remisión el punto está en rojo", () => {
    const checklist = checklistDeCierre(
      { ...CICLO, remisionRecibida: false },
      [SALIDA],
      bitacora(CICLO),
      HOY,
    );
    expect(puntoDe(checklist, "REMISION").estado).toBe("ROJO");
  });

  it("dos días sin consumo en la ventana salen «2 días» en ámbar y piden comentario", () => {
    const checklist = checklistDeCierre(CICLO, [SALIDA], bitacora(CICLO, [5, 4]), HOY);
    expect(puntoDe(checklist, "DIAS_SIN_ALIMENTO")).toMatchObject({
      estado: "AMBAR",
      texto: "2 días",
    });
    expect(pideComentario(checklist)).toBe(true);
    expect(puedeCerrarse(checklist).puede).toBe(true);
  });

  it("un hueco anterior a la ventana no cuenta", () => {
    const consumos = bitacora(CICLO);
    const checklist = checklistDeCierre(CICLO, [SALIDA], consumos, HOY);
    expect(consumos.some((c) => c.fecha === sumarDias(HOY, -14))).toBe(false);
    expect(puntoDe(checklist, "DIAS_SIN_ALIMENTO").estado).toBe("OK");
  });

  it("un ciclo vencido hace 20 días no reporta días sin registro", () => {
    const vencido = unCiclo({ inicio: sumarDias(HOY, -218) });
    const checklist = checklistDeCierre(vencido, [SALIDA], [], HOY);
    expect(puntoDe(checklist, "DIAS_SIN_ALIMENTO")).toMatchObject({
      estado: "OK",
      texto: "Sin huecos",
    });
  });

  it("una merma de llegada sobre la tolerancia es ámbar", () => {
    const checklist = checklistDeCierre(
      { ...CICLO, pesoOrigen: 300, pesoJaula: 255, horasEnRuta: 9 },
      [SALIDA],
      bitacora(CICLO),
      HOY,
    );
    expect(puntoDe(checklist, "MERMA").estado).toBe("AMBAR");
  });

  it("100 cabezas contra 99 en rastro salen «−1 cab · evidencia» en ámbar y dan la conciliación", () => {
    const checklist = checklistDeCierre(CICLO, [SALIDA], bitacora(CICLO), HOY, 99);
    expect(puntoDe(checklist, "RASTRO")).toMatchObject({
      estado: "AMBAR",
      texto: "−1 cab · evidencia",
    });
    expect(pideComentario(checklist)).toBe(true);
    expect(
      tarjetasDeCierre({ ciclo: CICLO, cabezasEnRastro: 99 }).map((t) => t.id),
    ).toEqual(["CONCILIACION"]);
    expect(tarjetasDeCierre({ ciclo: CICLO, cabezasEnRastro: 100 })).toEqual([]);
    expect(tarjetasDeCierre({ ciclo: CICLO })).toEqual([]);
  });

  it("con cero en rastro también es ámbar", () => {
    const checklist = checklistDeCierre(CICLO, [SALIDA], bitacora(CICLO), HOY, 0);
    expect(puntoDe(checklist, "RASTRO")).toMatchObject({
      estado: "AMBAR",
      texto: "−100 cab · evidencia",
    });
  });
});

describe("tarjetas de cierre", () => {
  it("un margen de 5.8 % en clase B da la tarjeta de bajo margen y uno de 8 % no", () => {
    const bajo = tarjetasDeCierre({ ciclo: CICLO, margen: entradaConMargen(0.058) });
    const tarjeta = bajo.find((t) => t.id === "BAJO_MARGEN");
    expect(tarjeta?.porQue).toBe("5.8% contra 7.5% objetivo de clase B.");
    const alto = tarjetasDeCierre({ ciclo: CICLO, margen: entradaConMargen(0.08) });
    expect(alto.some((t) => t.id === "BAJO_MARGEN")).toBe(false);
  });

  it("la tarjeta de oportunidad sale solo con ahorro positivo", () => {
    const sinAlimento = tarjetasDeCierre({
      ciclo: CICLO,
      margen: entradaConMargen(0.08),
    });
    expect(sinAlimento.some((t) => t.id === "OPORTUNIDAD")).toBe(false);
    const conAlimento = tarjetasDeCierre({
      ciclo: CICLO,
      margen: entradaConMargen(0.08, 4),
    });
    const oportunidad = conAlimento.find((t) => t.id === "OPORTUNIDAD");
    expect(oportunidad?.tono).toBe("verde");
    expect(oportunidad?.porQue).toBe("Alimento −5 % → +$200.00");
  });
});

describe("por cerrar", () => {
  it("un ciclo a 8 días de su fin no está por cerrar y uno a 7 sí", () => {
    const a8 = unCiclo({ id: "cic-8", inicio: sumarDias(HOY, -190) });
    const a7 = unCiclo({ id: "cic-7", inicio: sumarDias(HOY, -191) });
    const vencido = unCiclo({ id: "cic-v", inicio: sumarDias(HOY, -230) });
    const cerradoYa = unCiclo({
      id: "cic-c",
      inicio: sumarDias(HOY, -195),
      estado: "CERRADO",
    });
    expect(porCerrar([a8, a7, vencido, cerradoYa], HOY).map((c) => c.id)).toEqual([
      "cic-v",
      "cic-7",
    ]);
  });
});

describe("histórico de ciclos cerrados", () => {
  it("un cerrado sin consumos y anterior a toda lista da una proyección contra real numérica", () => {
    const ciclo = cerrado("cic-a", "2026-03-02");
    const listas = [
      unaLista({ id: "lpr-m", tipo: "MAIZ", clase: undefined, precioPorKilo: 3.5 }),
    ];
    const [fila] = filasDeHistorico({
      ciclos: [ciclo],
      corrales: CORRALES,
      proveedores: PROVEEDORES,
      pesajes: [],
      listas,
    });
    expect(typeof fila.contraReal).toBe("number");
    expect(Number.isFinite(fila.contraReal)).toBe(true);
  });

  it("dos cerrados salen del más reciente al más antiguo, con su corral y su proveedor, y un abierto no sale", () => {
    const filas = filasDeHistorico({
      ciclos: [cerrado("cic-a", "2026-09-01"), unCiclo(), cerrado("cic-b", "2026-11-20")],
      corrales: CORRALES,
      proveedores: PROVEEDORES,
      pesajes: [],
      listas: [unaLista({ tipo: "MAIZ", clase: undefined, precioPorKilo: 3.5 })],
    });
    expect(filas.map((f) => f.cicloId)).toEqual(["cic-b", "cic-a"]);
    expect(filas[0]).toMatchObject({
      corral: "104-A",
      proveedor: "Ganadera Los Encinos",
      cabezasEnRastro: 118,
      margenReal: 0.08,
    });
  });

  it("con las semillas, la proyección contra real de los 30 cerrados queda entre −10 y +10 puntos", () => {
    const filas = filasDeHistorico({
      ciclos: semillaCiclos(HOY),
      corrales: semillaCorrales(HOY),
      proveedores: semillaProveedoresDeGanado(HOY),
      pesajes: semillaPesajes(HOY),
      listas: semillaListasDePrecio(HOY),
    });
    expect(filas).toHaveLength(30);
    for (const fila of filas) {
      expect(fila.contraReal).toBeGreaterThanOrEqual(-0.1);
      expect(fila.contraReal).toBeLessThanOrEqual(0.1);
    }
  });
});
