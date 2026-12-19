import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { kpisCartera } from "@/modulos/finanzas";
import { MODULOS } from "@/modulos/registro";
import { tareasDelTablero } from "@/modulos/tablero";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { sumarDias } from "@/nucleo/fechas";
import { storeConfiguracion } from "@/nucleo/modulos/configuracion";
import { sistemasEn } from "@/nucleo/modulos/fixtures-origen";
import { resolverRuta } from "@/nucleo/modulos/rutas";

import { cargarContextoDeOperacion, type ContextoDeOperacion } from "../datos/operacion";
import { HOY, alerta, filaDeEficiencia, textoDeRespuesta } from "../dominio/fixtures";
import { emparejar } from "../dominio/motor";
import { INTENCIONES_DE_OPERACION } from "./intenciones";

const solucionesOriginales = storeConfiguracion.getState().solucionesActivas;

const ALERTAS = [
  alerta({ id: "a", titulo: "CXC-1 vencida", fecha: sumarDias(HOY, -9) }),
  alerta({ id: "b", titulo: "CXC-2 por vencer", severidad: "ATENCION", fecha: HOY }),
];
const CON_ALERTAS = {
  alertas: ALERTAS,
  grupos: tareasDelTablero(ALERTAS, HOY, MODULOS),
};

const DEUDORES = [6, 5, 4, 3, 2, 1].map((n) => ({
  nombre: `Cliente ${n}`,
  saldoVencido: n * 100,
  diasDeAtraso: n,
}));

function contexto(parcial: Partial<ContextoDeOperacion> = {}): ContextoDeOperacion {
  return {
    hoy: HOY,
    cartera: {
      kpis: { ...kpisCartera([], HOY), saldo: 10_000, vencido: 2_500 },
      deudores: DEUDORES,
    },
    eficiencia: [
      filaDeEficiencia("Norte", [0.6, 1]),
      filaDeEficiencia("GENERAL", [0.8, 1]),
    ],
    ...CON_ALERTAS,
    faltantes: [],
    ...parcial,
  };
}

function responder(id: string, datos: ContextoDeOperacion) {
  const intencion = INTENCIONES_DE_OPERACION.find((i) => i.id === id);
  if (!intencion) throw new Error(`No existe la intención ${id}`);
  return intencion.responder(datos);
}

beforeEach(() => prepararDatosDePrueba({ hoy: HOY }));
afterEach(() => storeConfiguracion.setState({ solucionesActivas: solucionesOriginales }));

describe("intenciones de operación", () => {
  it("cada pregunta sugerida se empareja con su propia intención", () => {
    expect(INTENCIONES_DE_OPERACION).toHaveLength(7);
    for (const intencion of INTENCIONES_DE_OPERACION) {
      expect(intencion.perfiles).toEqual(["DIRECCION"]);
      expect(emparejar(intencion.pregunta, INTENCIONES_DE_OPERACION)?.id).toBe(
        intencion.id,
      );
    }
    expect(emparejar("dame los focos rojos", INTENCIONES_DE_OPERACION)?.id).toBe(
      "focos-rojos",
    );
    expect(emparejar("reporte de cobranza", INTENCIONES_DE_OPERACION)?.id).toBe(
      "cobranza",
    );
    expect(emparejar("hola", INTENCIONES_DE_OPERACION)).toBeUndefined();
  });

  it("los focos rojos salen del más vencido al menos, con su ruta como fuente", () => {
    const respuesta = responder("focos-rojos", contexto());
    expect(respuesta.titulo).toBe("2 focos rojos");
    expect(respuesta.filas).toEqual([
      {
        etiqueta: "Finanzas: CXC-1 vencida",
        valor: "Urgente · Vencida hace 9 d",
        tono: "rojo",
      },
      expect.objectContaining({ etiqueta: "Finanzas: CXC-2 por vencer" }),
    ]);
    expect(respuesta.fuentes.map((f) => f.ruta)).toEqual([
      "/tablero/operativo",
      "/finanzas/cuentas-por-cobrar",
      "/finanzas/cuentas-por-cobrar",
    ]);
  });

  it("sin nada pendiente no es lo mismo que las alertas apagadas", () => {
    const vacio = contexto({ alertas: [], grupos: [] });
    expect(responder("focos-rojos", vacio)).toMatchObject({ filas: [], faltantes: [] });
    expect(responder("focos-rojos", vacio).resumen).toContain("No hay focos rojos");
    expect(responder("vence-pronto", vacio).faltantes).toEqual([]);

    const apagado = contexto({ alertas: undefined, grupos: undefined });
    expect(responder("focos-rojos", apagado).faltantes).toEqual(["Alertas y Mi bandeja"]);
    expect(responder("vence-pronto", apagado).faltantes).toEqual([
      "Alertas y Mi bandeja",
    ]);
  });

  it("hoy o mañana lista solo las de esas fechas", () => {
    const respuesta = responder("vence-pronto", contexto());
    expect(respuesta.titulo).toBe("1 pendiente para hoy o mañana");
    expect(respuesta.filas.map((f) => [f.etiqueta, f.valor])).toEqual([
      ["CXC-2 por vencer", "Hoy"],
    ]);
  });

  it("la cobranza da el porcentaje vencido y los cinco mayores deudores por nombre", () => {
    const respuesta = responder("cobranza", contexto());
    expect(respuesta.titulo).toBe("25.0% de la cartera está vencida");
    expect(respuesta.filas.map((f) => f.etiqueta)).toEqual([
      "Cartera vencida",
      "Cliente 6",
      "Cliente 5",
      "Cliente 4",
      "Cliente 3",
      "Cliente 2",
    ]);
  });

  it("con saldo 0 no divide entre cero", () => {
    const sinSaldo = contexto({
      cartera: { kpis: kpisCartera([], HOY), deudores: [] },
    });
    expect(responder("cobranza", sinSaldo).resumen).toBe("No hay cartera con saldo.");
    const general = responder("estado-general", sinSaldo);
    expect(general.filas.map((f) => f.etiqueta)).not.toContain("Cartera vencida");
    for (const intencion of INTENCIONES_DE_OPERACION) {
      expect(textoDeRespuesta(intencion.responder(sinSaldo))).not.toContain("NaN");
    }
  });

  it("el estado general responde con lo que hay y nombra lo apagado", () => {
    const completo = responder("estado-general", contexto());
    expect(completo.filas.map((f) => f.etiqueta)).toEqual([
      "Tareas urgentes",
      "Tareas en atención",
      "Cartera vencida",
      "Eficiencia de la semana pasada",
    ]);
    expect(completo.faltantes).toEqual([]);

    const parcial = responder("estado-general", contexto({ eficiencia: undefined }));
    expect(parcial.filas).toHaveLength(3);
    expect(parcial.faltantes).toEqual(["Eficiencia semanal por línea"]);

    const nada = responder(
      "estado-general",
      contexto({
        alertas: undefined,
        grupos: undefined,
        cartera: undefined,
        eficiencia: undefined,
      }),
    );
    expect(nada.filas).toEqual([]);
    expect(nada.faltantes).toEqual([
      "Alertas y Mi bandeja",
      "Cuentas por cobrar y pagar",
      "Eficiencia semanal por línea",
    ]);
    expect(nada.resumen).toBe(
      "Para responder falta prender «Alertas y Mi bandeja», «Cuentas por cobrar y pagar», «Eficiencia semanal por línea».",
    );
  });

  it("el estado general sin filas nombra en el resumen cada solución apagada", () => {
    const sinSaldo = { kpis: kpisCartera([], HOY), deudores: [] };
    const apagado = responder(
      "estado-general",
      contexto({
        alertas: undefined,
        grupos: undefined,
        cartera: sinSaldo,
        eficiencia: undefined,
      }),
    );
    expect(apagado.filas).toEqual([]);
    expect(apagado.faltantes).toEqual([
      "Alertas y Mi bandeja",
      "Eficiencia semanal por línea",
    ]);
    expect(apagado.resumen).toContain("Todavía no hay datos que resumir.");
    for (const nombre of apagado.faltantes) {
      expect(apagado.resumen).toContain(`«${nombre}»`);
    }
  });

  it("la eficiencia compara la semana pasada con la meta y señala la región más baja", () => {
    const respuesta = responder("eficiencia", contexto());
    expect(respuesta.titulo).toBe("80.0% de eficiencia la semana pasada");
    expect(respuesta.resumen).toContain("por debajo de la meta de 85%");
    expect(respuesta.filas[1]).toMatchObject({ etiqueta: "Norte", progreso: 0.6 });
    expect(responder("eficiencia", contexto({ eficiencia: [] })).faltantes).toEqual([]);
  });

  it("con una solución apagada el contexto la anota y la respuesta la nombra", async () => {
    storeConfiguracion.setState({
      solucionesActivas: solucionesOriginales.filter(
        (id) => id !== "eficiencia-semanal" && id !== "busqueda-por-serie",
      ),
    });
    const cargado = await cargarContextoDeOperacion();
    expect(cargado.faltantes).toEqual(["busqueda-por-serie", "eficiencia-semanal"]);
    expect(responder("eficiencia", cargado).faltantes).toEqual([
      "Eficiencia semanal por línea",
    ]);
    expect(responder("equipos", cargado).faltantes).toEqual([
      "Búsqueda por número de serie",
    ]);
  });

  it("con las semillas responde todo, cita pantallas del menú y no nombra un sistema de origen", async () => {
    const sembrado = { ...(await cargarContextoDeOperacion()), ...CON_ALERTAS };
    expect(sembrado.faltantes).toEqual([]);
    for (const intencion of INTENCIONES_DE_OPERACION) {
      const respuesta = intencion.responder(sembrado);
      expect(respuesta.filas.length, intencion.id).toBeGreaterThan(0);
      expect(respuesta.fuentes.length, intencion.id).toBeGreaterThan(0);
      for (const { ruta } of respuesta.fuentes) {
        expect(resolverRuta(ruta, MODULOS), ruta).toBeDefined();
      }
      const [{ etiqueta, ruta }] = respuesta.fuentes;
      expect(resolverRuta(ruta, MODULOS)?.item.etiqueta, ruta).toBe(etiqueta);
      const texto = `${intencion.pregunta}\n${textoDeRespuesta(respuesta)}`;
      expect(sistemasEn(texto)).toEqual([]);
      expect(texto).not.toContain("NaN");
    }
  });
});
