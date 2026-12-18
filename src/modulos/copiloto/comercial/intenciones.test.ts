import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { rutaDeCliente360 } from "@/modulos/catalogos";
import { MODULOS } from "@/modulos/registro";
import type { ActividadDeAgenda, PrioridadDeAgenda } from "@/modulos/ventas";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { resolverRuta } from "@/nucleo/modulos/rutas";

import { cargarContextoDeVentas, type ContextoDeVentas } from "../datos/comercial";
import {
  HOY,
  cliente,
  cotizacion,
  parada,
  pedido,
  rutaDeVisitas,
  textoDeRespuesta,
} from "../dominio/fixtures";
import { emparejar, intencionesVisibles } from "../dominio/motor";
import {
  INTENCIONES_DE_VENTAS,
  PERMISO_SUPERVISAR,
  responderCliente,
} from "./intenciones";

const VENDEDOR = "usr-010";
const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

function actividad(clave: string, prioridad: PrioridadDeAgenda): ActividadDeAgenda {
  return {
    clave,
    categoria: "SEGUIMIENTO",
    prioridad,
    titulo: `Contactar a ${clave}`,
    detalle: "",
    porQue: `Razón de ${clave}`,
    fecha: HOY,
    ruta: "/ventas/agenda",
    permiso: "ventas.agenda.ver",
    solucion: "ventas-y-crm",
  };
}

const AGRO = cliente("cli-0001", "Agroindustrias San Rafael");
const NUEVO = cliente("cli-0002", "Textiles Finos");

function contexto(parcial: Partial<ContextoDeVentas> = {}): ContextoDeVentas {
  return {
    hoy: HOY,
    vendedorId: VENDEDOR,
    clientes: [AGRO, NUEVO],
    nombres: new Map([
      [AGRO.id, AGRO.nombre],
      [NUEVO.id, NUEVO.nombre],
    ]),
    agenda: {
      actividades: [
        actividad("media", "MEDIA"),
        actividad("hecha", "ALTA"),
        actividad("alta", "ALTA"),
      ],
      hechas: ["hecha"],
    },
    visitas: {
      rutas: [rutaDeVisitas({ paradas: [parada(1, { estado: "VISITADA" }), parada(2)] })],
      candidatos: [
        { clienteId: NUEVO.id, motivo: "Visita de seguimiento", prioridad: "BAJA" },
      ],
    },
    ventas: {
      pedidos: [
        pedido({ id: "p-hoy", folio: "PED-HOY", fechaEntrega: HOY }),
        pedido({ id: "p-tarde", folio: "PED-TARDE", fechaEntrega: sumarDias(HOY, -3) }),
      ],
      cotizaciones: [cotizacion()],
      contactos: new Map([
        [AGRO.id, sumarDias(HOY, -40)],
        [NUEVO.id, null],
      ]),
    },
    creditos: new Map([
      [
        AGRO.id,
        {
          clienteId: AGRO.id,
          saldo: 1_000,
          vencido: 200,
          usado: 1_000,
          semaforo: "CON_VENCIDO",
        },
      ],
    ]),
    equipo: [
      { vendedorId: "a", nombre: "Ana", venta: 80, meta: 100, ritmo: -0.2 },
      { vendedorId: "b", nombre: "Beto", venta: 60, meta: 100, ritmo: -0.4 },
      { vendedorId: "c", nombre: "Carla", venta: 10, meta: undefined, ritmo: null },
    ],
    faltantes: [],
    ...parcial,
  };
}

function responder(id: string, datos: ContextoDeVentas) {
  const intencion = INTENCIONES_DE_VENTAS.find((i) => i.id === id);
  if (!intencion) throw new Error(`No existe la intención ${id}`);
  return intencion.responder(datos);
}

beforeEach(() => prepararDatosDePrueba({ hoy: HOY, usuarioId: VENDEDOR }));
afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

describe("preguntas del copiloto de ventas", () => {
  it("cada pregunta sugerida se empareja con su propia intención", () => {
    expect(INTENCIONES_DE_VENTAS).toHaveLength(7);
    for (const intencion of INTENCIONES_DE_VENTAS) {
      expect(emparejar(intencion.pregunta, INTENCIONES_DE_VENTAS)?.id).toBe(intencion.id);
    }
  });

  it("«Mi equipo» solo se ve como supervisor y con su permiso", () => {
    const grupos = (perfil: "VENDEDOR" | "SUPERVISOR", supervisa: boolean) => [
      ...new Set(
        intencionesVisibles(
          INTENCIONES_DE_VENTAS,
          perfil,
          (permiso) => supervisa && permiso === PERMISO_SUPERVISAR,
        ).map((i) => i.grupo),
      ),
    ];
    expect(grupos("SUPERVISOR", true)).toEqual(["Mi equipo"]);
    expect(grupos("SUPERVISOR", false)).toEqual([]);
    expect(grupos("VENDEDOR", true)).toEqual([
      "Agenda y entregas",
      "Clientes y cotizaciones",
    ]);
  });
});

describe("agenda y entregas", () => {
  it("qué hago hoy pone primero las altas, con su porqué y sin las hechas", () => {
    const respuesta = responder("que-hago-hoy", contexto());
    expect(respuesta.titulo).toBe("2 actividades por hacer hoy");
    expect(respuesta.filas).toEqual([
      { etiqueta: "Contactar a alta · Razón de alta", valor: "Alta", tono: "rojo" },
      { etiqueta: "Contactar a media · Razón de media", valor: "Media", tono: "ambar" },
    ]);
  });

  it("con todo hecho lo dice, y no es lo mismo que una agenda vacía", () => {
    const todoHecho = { actividades: [actividad("a", "ALTA")], hechas: ["a"] };
    expect(responder("que-hago-hoy", contexto({ agenda: todoHecho })).resumen).toBe(
      "Ya hiciste todo lo de hoy.",
    );
    const vacia = { actividades: [], hechas: [] };
    expect(responder("que-hago-hoy", contexto({ agenda: vacia })).resumen).toContain(
      "No hay actividades",
    );
  });

  it("la siguiente visita es la parada pendiente de la ruta de hoy", () => {
    const respuesta = responder("siguiente-visita", contexto());
    expect(respuesta.titulo).toBe(AGRO.nombre);
    expect(respuesta.filas[1].valor).toBe("2 de 2");
  });

  it("sin ruta de hoy cae al primer candidato", () => {
    const base = contexto();
    const sinRuta = contexto({
      visitas: base.visitas && { ...base.visitas, rutas: [] },
    });
    expect(responder("siguiente-visita", sinRuta).titulo).toBe(NUEVO.nombre);
  });

  it("las entregas ponen primero la atrasada, en rojo", () => {
    const respuesta = responder("entregas", contexto());
    expect(respuesta.filas).toEqual([
      {
        etiqueta: `PED-TARDE · ${AGRO.nombre}`,
        valor: "Atrasada 3 días",
        tono: "rojo",
      },
      { etiqueta: `PED-HOY · ${AGRO.nombre}`, valor: "Hoy" },
    ]);
  });
});

describe("clientes y cotizaciones", () => {
  it("las cotizaciones por vencer dicen cuándo vencen", () => {
    const respuesta = responder("cotizaciones-por-vencer", contexto());
    expect(respuesta.titulo).toBe("1 cotización por vencer");
    expect(respuesta.filas[0].valor).toContain("vence en 1 día");
  });

  it("primero el cliente que nunca tuvo contacto y luego el de más días", () => {
    expect(
      responder("clientes-sin-contacto", contexto()).filas.map((f) => [
        f.etiqueta,
        f.valor,
      ]),
    ).toEqual([
      [NUEVO.nombre, "Sin contacto registrado"],
      [AGRO.nombre, "40 días sin contacto"],
    ]);
  });
});

describe("mi equipo", () => {
  it("muestra el ritmo de cada uno y «Sin meta» a quien no tiene", () => {
    const respuesta = responder("equipo-contra-meta", contexto());
    expect(respuesta.titulo).toBe("0 de 2 vendedores ya en su meta");
    expect(respuesta.filas.map((f) => f.progreso)).toEqual([0.8, 0.6, undefined]);
    expect(respuesta.filas[2].valor).toContain("Sin meta");
  });

  it("necesita ayuda el de peor ritmo", () => {
    expect(responder("quien-necesita-ayuda", contexto()).titulo).toBe("Beto");
  });
});

describe("un cliente por su nombre", () => {
  it("responde su crédito, su contacto y su cotización, con su ficha 360", () => {
    const respuesta = responderCliente("¿cómo va Agroindustrias?", contexto());
    expect(respuesta?.filas.map((f) => [f.etiqueta, f.valor])).toEqual([
      ["Crédito", "Con vencido"],
      ["Saldo", "$1,000.00, $200.00 vencidos"],
      ["Último contacto", "28 oct 2026"],
      ["Cotización abierta", "COT-2026-0001 · $580.00 · vence en 1 día"],
    ]);
    expect(respuesta?.fuentes.map((f) => f.ruta)).toEqual([rutaDeCliente360(AGRO.id)]);
  });

  it("sin nombrar a un cliente del alcance deja contestar al catálogo", () => {
    expect(responderCliente("¿qué hago hoy?", contexto())).toBeUndefined();
    expect(
      responderCliente("¿cómo va Agroindustrias?", contexto({ clientes: [NUEVO] })),
    ).toBeUndefined();
  });

  it("con el crédito apagado responde lo demás y lo nombra", () => {
    const respuesta = responderCliente(
      "Agroindustrias",
      contexto({ creditos: undefined }),
    );
    expect(respuesta?.filas).toHaveLength(2);
    expect(respuesta?.faltantes).toEqual(["Crédito y estado de cuenta"]);
  });

  it("con crédito y ventas apagados el resumen nombra las dos soluciones", () => {
    const respuesta = responderCliente(
      "Agroindustrias",
      contexto({ creditos: undefined, ventas: undefined }),
    );
    expect(respuesta?.filas).toEqual([]);
    expect(respuesta?.faltantes).toEqual([
      "Crédito y estado de cuenta",
      "Ventas y CRM básico",
    ]);
    expect(respuesta?.resumen).toBe(
      "Para responder falta prender «Crédito y estado de cuenta», «Ventas y CRM básico».",
    );
  });
});

describe("con las semillas", () => {
  it("sin ruta del día la siguiente visita la nombra en faltantes", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter((id) => id !== "ruta-del-dia"),
    });
    const cargado = await cargarContextoDeVentas(VENDEDOR, false);
    expect(cargado.faltantes).toEqual(["ruta-del-dia"]);
    expect(cargado.equipo).toBeUndefined();
    expect(responder("siguiente-visita", cargado).faltantes).toEqual([
      "Ruta del día con mapa",
    ]);
  });

  it("responde todo, cita pantallas del menú y no nombra un sistema de origen", async () => {
    const sembrado = await cargarContextoDeVentas(VENDEDOR, true);
    expect(sembrado.faltantes).toEqual([]);
    expect(sembrado.equipo?.length).toBeGreaterThan(0);
    expect(sembrado.clientes.length).toBeGreaterThan(0);
    for (const intencion of INTENCIONES_DE_VENTAS) {
      const respuesta = intencion.responder(sembrado);
      for (const { etiqueta, ruta } of respuesta.fuentes) {
        expect(resolverRuta(ruta, MODULOS)?.item, ruta).toMatchObject({ etiqueta, ruta });
      }
      expect(respuesta.faltantes, intencion.id).toEqual([]);
      expect(sistemasEn(`${intencion.pregunta}\n${textoDeRespuesta(respuesta)}`)).toEqual(
        [],
      );
    }
  });

  it("un cliente sembrado del vendedor responde por su nombre completo con su ficha", async () => {
    const sembrado = await cargarContextoDeVentas(VENDEDOR, false);
    const [primero] = sembrado.clientes;
    const respuesta = responderCliente(`¿Cómo va ${primero.nombre}?`, sembrado);
    expect(respuesta?.titulo).toBe(primero.nombre);
    expect(respuesta?.filas[0].etiqueta).toBe("Crédito");
    const [{ ruta }] = respuesta?.fuentes ?? [];
    expect(resolverRuta(ruta, MODULOS)?.item.ruta).toBe("/catalogos/cliente-360");
  });
});
