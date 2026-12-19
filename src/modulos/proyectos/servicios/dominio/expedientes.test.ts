import { describe, expect, it } from "vitest";

import type { ArchivoAdjunto } from "@/nucleo/archivos";

import {
  FILTRO_DE_SERVICIOS_INICIAL,
  abastoDeServicio,
  enlaceDeEtapa,
  enlacesDeServicio,
  filtrarServicios,
  focosDe,
  hayFiltrosDeServicios,
  indicadoresDeServicios,
  respaldoDe,
  resumenDeAbasto,
} from "./expedientes";
import { ETAPAS_DE_SERVICIO } from "./servicios";
import type {
  EstadoDeEtapa,
  PartidaDeServicio,
  ServicioContratado,
  TipoDeServicio,
} from "./tipos";

const HOY = "2026-12-17";

const FOTO: ArchivoAdjunto = {
  id: "arc-1",
  nombre: "foto.jpg",
  tipo: "image/jpeg",
  tamano: 1_000,
  origen: "SUBIDO",
  creadoEn: "2026-12-17T10:00:00-06:00",
};

function servicio(
  id: string,
  opciones: {
    tipo?: TipoDeServicio;
    estados?: readonly EstadoDeEtapa[];
    fechaPlan?: string;
    partidas?: PartidaDeServicio[];
    conEvidencia?: number;
  } = {},
): ServicioContratado {
  return {
    id,
    sucursalId: "suc-001",
    creadoEn: "2026-12-01T09:00:00-06:00",
    actualizadoEn: "2026-12-01T09:00:00-06:00",
    folio: `SRV-2026-${id.slice(-4)}`,
    tipo: opciones.tipo ?? "ARRENDAMIENTO",
    nombre: `Servicio ${id}`,
    clienteId: "cli-0001",
    zona: "Saltillo",
    linea: "RENTA_DE_EQUIPO",
    responsableId: "usr-007",
    inicio: "2026-12-01",
    fin: "2027-01-31",
    importe: 100_000,
    activoIds: [],
    partidas: opciones.partidas ?? [],
    etapas: ETAPAS_DE_SERVICIO.map((etapa, i) => ({
      etapa,
      estado: opciones.estados?.[i] ?? "PENDIENTE",
      fechaPlan: opciones.fechaPlan ?? "2026-12-30",
      evidencia: i < (opciones.conEvidencia ?? 0) ? [FOTO] : [],
    })),
  };
}

const CERRADO: readonly EstadoDeEtapa[] = ETAPAS_DE_SERVICIO.map(() => "COMPLETA");

describe("abasto", () => {
  it("fill rate de 106 surtidos sobre 161 requeridos da 0.658, con 55 pendientes", () => {
    const resumen = resumenDeAbasto([
      servicio("srv-0001", {
        partidas: [{ id: "p1", descripcion: "Cable", requerido: 100, surtido: 70 }],
      }),
      servicio("srv-0002", {
        partidas: [{ id: "p2", descripcion: "Tubo", requerido: 61, surtido: 36 }],
      }),
    ]);
    expect(resumen.requerido).toBe(161);
    expect(resumen.surtido).toBe(106);
    expect(resumen.pendiente).toBe(55);
    expect(resumen.fillRate).toBeCloseTo(0.658, 3);
  });

  it("un servicio sin partidas tiene fill rate null", () => {
    expect(abastoDeServicio(servicio("srv-0001")).fillRate).toBeNull();
  });
});

describe("respaldo", () => {
  it("cuenta etapas con archivos, no estados", () => {
    const completoSinFotos = servicio("srv-0001", { estados: CERRADO });
    const conDos = servicio("srv-0002", { conEvidencia: 2 });
    expect(respaldoDe([completoSinFotos])).toBe(0);
    expect(respaldoDe([completoSinFotos, conDos])).toBeCloseTo(2 / 12);
  });

  it("es null sin servicios", () => {
    expect(respaldoDe([])).toBeNull();
  });
});

describe("focos", () => {
  it("suma etapas vencidas y partidas con pendiente", () => {
    const vencido = servicio("srv-0001", {
      estados: ["COMPLETA"],
      fechaPlan: "2026-12-10",
      partidas: [
        { id: "p1", descripcion: "Cable", requerido: 10, surtido: 4 },
        { id: "p2", descripcion: "Tubo", requerido: 5, surtido: 5 },
      ],
    });
    // Cinco etapas sin completar con fecha plan pasada y una partida pendiente.
    expect(focosDe(vencido, HOY)).toBe(6);
    expect(focosDe(servicio("srv-0002"), HOY)).toBe(0);
  });
});

describe("servicios activos", () => {
  const lista = [
    servicio("srv-0001", { tipo: "ARRENDAMIENTO" }),
    servicio("srv-0002", { tipo: "PROYECTO_BAJO_CONTRATO", fechaPlan: "2026-12-10" }),
    servicio("srv-0003", { tipo: "SERVICIO_BAJO_CONTRATO", estados: CERRADO }),
    servicio("srv-0004", { tipo: "SERVICIO_BAJO_CONTRATO" }),
  ];

  it("los indicadores cuentan solo los no cerrados", () => {
    expect(indicadoresDeServicios(lista, HOY)).toEqual({
      arrendamientos: 1,
      proyectos: 1,
      servicios: 1,
      conFocos: 1,
    });
  });

  it("el filtro por omisión excluye los cerrados y pone primero a los que tienen focos", () => {
    const filtrados = filtrarServicios(lista, FILTRO_DE_SERVICIOS_INICIAL, HOY);
    expect(filtrados.map((s) => s.id)).toEqual(["srv-0002", "srv-0001", "srv-0004"]);
  });

  it("sabe si hay filtros activos", () => {
    expect(hayFiltrosDeServicios(FILTRO_DE_SERVICIOS_INICIAL)).toBe(false);
    expect(
      hayFiltrosDeServicios({ ...FILTRO_DE_SERVICIOS_INICIAL, zona: "Saltillo" }),
    ).toBe(true);
    expect(
      hayFiltrosDeServicios({ ...FILTRO_DE_SERVICIOS_INICIAL, busqueda: "  " }),
    ).toBe(false);
  });

  it("con «Incluir cerrados» aparecen, y filtra por tipo y búsqueda", () => {
    const todos = filtrarServicios(
      lista,
      {
        ...FILTRO_DE_SERVICIOS_INICIAL,
        incluirCerrados: true,
        tipo: "SERVICIO_BAJO_CONTRATO",
      },
      HOY,
    );
    expect(todos.map((s) => s.id).sort()).toEqual(["srv-0003", "srv-0004"]);
    const buscados = filtrarServicios(
      lista,
      { ...FILTRO_DE_SERVICIOS_INICIAL, busqueda: "srv-2026-0004" },
      HOY,
    );
    expect(buscados.map((s) => s.id)).toEqual(["srv-0004"]);
  });
});

describe("enlaces", () => {
  it("da los cuatro atajos con el expediente del servicio", () => {
    expect(enlacesDeServicio({ id: "srv-0001" }).map((e) => e.ruta)).toEqual([
      "/proyectos/expedientes?id=srv-0001",
      "/mantenimiento/activos",
      "/mantenimiento/talleres",
      "/compras/pedidos",
    ]);
  });

  it("la etapa de contrato lleva al proyecto ligado, y evidencias no lleva enlace", () => {
    expect(enlaceDeEtapa({ proyectoId: "proy-0001" }, "CONTRATO")?.ruta).toBe(
      "/proyectos/proy-0001",
    );
    expect(enlaceDeEtapa({}, "CONTRATO")?.ruta).toBe("/proyectos");
    expect(enlaceDeEtapa({}, "EVIDENCIAS")).toBeUndefined();
  });
});
