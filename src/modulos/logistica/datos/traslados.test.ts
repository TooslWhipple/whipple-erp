import { beforeEach, describe, expect, it } from "vitest";

import { repoPedidos } from "@/modulos/ventas";
import { repoAutorizaciones, type Autorizacion } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { anioDe, finDeMes, inicioDeMes, sumarMeses } from "@/nucleo/fechas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { crearParada } from "../dominio/fixtures";
import type { RutaDeReparto } from "../dominio/tipos";
import { costoDeTraslado } from "../dominio/traslados";
import { TIPO_AUTORIZACION_GASOLINA } from "./demo";
import { repoRutas } from "./repositorios";
import { kmPlaneadosDe } from "./ubicacion";
import {
  costoDeTrasladosPorSucursal,
  gasolinaDelMes,
  guardarParametrosDeTraslado,
  parametrosDeTraslado,
  solicitarGasolinaAdicional,
  ventaDelDiaDeVendedor,
} from "./traslados";

const HOY = "2026-12-07";

type NuevaRuta = Omit<RutaDeReparto, "id" | "creadoEn" | "actualizadoEn">;

function visitas(parcial: Partial<NuevaRuta>): NuevaRuta {
  return {
    sucursalId: "suc-001",
    folio: "RUT-2026-9000",
    tipo: "VISITAS",
    fecha: "2026-12-03",
    nombre: "Prueba",
    estado: "COMPLETADA",
    salida: "09:00",
    operadorId: "usr-010",
    paradas: [
      crearParada(1, { clienteId: "cli-0002", estado: "VISITADA" }),
      crearParada(2, { clienteId: "cli-0006", estado: "VISITADA" }),
    ],
    ...parcial,
  };
}

async function sinRutas() {
  await conContextoDatos({ sucursalActivaId: null }, async () => {
    for (const r of await repoRutas.listarTodas()) {
      await conContextoDatos({ sucursalActivaId: r.sucursalId }, () =>
        repoRutas.eliminar(r.id),
      );
    }
  });
}

async function autorizacion(
  estado: Autorizacion["estado"],
  importe: number,
  origen: string,
) {
  return repoAutorizaciones.crear({
    folio: `AUT-2026-9${importe}`,
    tipo: TIPO_AUTORIZACION_GASOLINA,
    titulo: "Gasolina",
    detalle: "",
    importe,
    origen: { id: origen, ruta: "/logistica/ruta-del-dia", etiqueta: "Gasolina" },
    solicitadaPor: "usr-010",
    motivo: "Prueba",
    pasos: [{ permiso: "logistica.gasolina.autorizar", etiqueta: "Autorizar" }],
    estado,
  });
}

describe("datos de traslados", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("guardar un tope menor que el presupuesto falla y no cambia la fila", async () => {
    const antes = await parametrosDeTraslado();
    await expect(
      guardarParametrosDeTraslado({
        ...antes,
        topeGasolinaMes: antes.presupuestoGasolinaMes - 1,
      }),
    ).rejects.toBeInstanceOf(ErrorDeNegocio);
    expect(await parametrosDeTraslado()).toEqual(antes);
    const guardados = await guardarParametrosDeTraslado({ ...antes, costoPorKm: 3 });
    expect(guardados.costoPorKm).toBe(3);
  });

  it("el costo por sucursal suma solo rutas no canceladas del periodo y separa las sucursales", async () => {
    await sinRutas();
    const matriz = await repoRutas.crear(visitas({}));
    await repoRutas.crear(visitas({ estado: "CANCELADA", operadorId: "usr-011" }));
    await repoRutas.crear(visitas({ fecha: "2026-11-20" }));
    const gdl = await repoRutas.crear(
      visitas({
        sucursalId: "suc-002",
        operadorId: "usr-012",
        paradas: [crearParada(1, { clienteId: "cli-0004" })],
      }),
    );
    const parametros = await parametrosDeTraslado();
    const costos = await costoDeTrasladosPorSucursal("2026-12-01", "2026-12-31");
    expect(costos).toEqual({
      "suc-001": costoDeTraslado(kmPlaneadosDe(matriz), parametros),
      "suc-002": costoDeTraslado(kmPlaneadosDe(gdl), parametros),
    });
  });

  it("la gasolina del mes suma las rutas del vendedor del mes y no las de otros ni de otro mes", async () => {
    await sinRutas();
    const suya = await repoRutas.crear(visitas({}));
    await repoRutas.crear(visitas({ operadorId: "usr-011" }));
    await repoRutas.crear(visitas({ fecha: "2026-11-28" }));
    await repoRutas.crear(visitas({ fecha: "2026-12-04", estado: "CANCELADA" }));
    const parametros = await parametrosDeTraslado();
    const gasolina = await gasolinaDelMes("usr-010", HOY);
    expect(gasolina.resumen.gastado).toBe(
      costoDeTraslado(kmPlaneadosDe(suya), parametros),
    );
    expect(gasolina.rutaDeHoy).toBeUndefined();
    expect(gasolina.kmQueFaltan).toBe(0);
  });

  it("hoy no se cuenta dos veces: lo recorrido más lo que falta es la ruta", async () => {
    await sinRutas();
    const anterior = await repoRutas.crear(visitas({}));
    const deHoy = await repoRutas.crear(
      visitas({
        fecha: HOY,
        estado: "EN_CURSO",
        paradas: [
          crearParada(1, { clienteId: "cli-0002", estado: "VISITADA" }),
          crearParada(2, { clienteId: "cli-0006" }),
          crearParada(3, { clienteId: "cli-0014" }),
        ],
      }),
    );
    const parametros = await parametrosDeTraslado();
    const gasolina = await gasolinaDelMes("usr-010", HOY);
    expect(gasolina.kmDeHoy).toBeGreaterThan(0);
    expect(gasolina.kmDeHoy + gasolina.kmQueFaltan).toBeCloseTo(kmPlaneadosDe(deHoy), 5);
    expect(gasolina.resumen.gastado).toBeCloseTo(
      costoDeTraslado(kmPlaneadosDe(anterior), parametros) +
        costoDeTraslado(gasolina.kmDeHoy, parametros),
      2,
    );
  });

  it("las gasolinas autorizadas del mes suman su tope extra; la rechazada y la de otro mes no", async () => {
    await autorizacion("AUTORIZADA", 200, "usr-010:2026-12");
    await autorizacion("AUTORIZADA", 150, "usr-010:2026-12");
    await autorizacion("RECHAZADA", 500, "usr-010:2026-12");
    await autorizacion("AUTORIZADA", 400, "usr-010:2026-11");
    const gasolina = await gasolinaDelMes("usr-010", HOY);
    expect(gasolina.topeExtra).toBe(350);
    expect(gasolina.resumen.topeEfectivo).toBe(gasolina.parametros.topeGasolinaMes + 350);
  });

  it("una segunda solicitud pendiente del mes se rechaza y el importe debe ser positivo", async () => {
    prepararDatosDePrueba({ usuarioId: "usr-010" });
    const primera = await solicitarGasolinaAdicional({
      vendedorId: "usr-010",
      monto: 300,
      motivo: "Ruta larga",
    });
    expect(primera).toMatchObject({
      estado: "PENDIENTE",
      importe: 300,
      origen: { id: "usr-010:2026-12" },
    });
    await expect(
      solicitarGasolinaAdicional({ vendedorId: "usr-010", monto: 100, motivo: "Otra" }),
    ).rejects.toThrow(/pendiente/);
    await expect(
      solicitarGasolinaAdicional({ vendedorId: "usr-010", monto: 0, motivo: "Nada" }),
    ).rejects.toThrow(/mayor que cero/);
  });

  it("la venta del día suma el subtotal de hoy y no el de un cancelado ni el de ayer", async () => {
    const suyos = (await repoPedidos.listar()).filter((p) => p.vendedorId === "usr-010");
    for (const p of suyos) await repoPedidos.actualizar(p.id, { fecha: "2026-12-06" });
    const [deHoy, cancelado] = suyos;
    await repoPedidos.actualizar(deHoy.id, { fecha: HOY, estado: "ABIERTO" });
    await repoPedidos.actualizar(cancelado.id, { fecha: HOY, estado: "CANCELADO" });
    expect(await ventaDelDiaDeVendedor("usr-010", HOY)).toBe(deHoy.subtotal);
  });
});

/*
 * Con la semilla del día, el mes anterior completo tiene rutas de visitas en
 * las dos sucursales (pendiente «b» para Allan): a media semana, el primer día
 * hábil del mes (sin historia del mes en curso) y en enero (la historia de
 * diciembre lleva folios del año anterior).
 */
for (const fecha of ["2026-12-16", "2026-12-01", "2027-01-05"] as const) {
  describe(`traslados del mes anterior con la semilla del ${fecha}`, () => {
    beforeEach(() =>
      prepararDatosDePrueba({ hoy: fecha, ahora: `${fecha}T10:00:00-06:00` }),
    );

    const mesAnterior = sumarMeses(fecha, -1);
    const desde = inicioDeMes(mesAnterior);
    const hasta = finDeMes(mesAnterior);

    it("las dos sucursales tienen costo y duplicar el costo por km lo duplica", async () => {
      const base = await costoDeTrasladosPorSucursal(desde, hasta);
      expect(base["suc-001"]).toBeGreaterThan(0);
      expect(base["suc-002"]).toBeGreaterThan(0);
      const parametros = await parametrosDeTraslado();
      await guardarParametrosDeTraslado({
        ...parametros,
        costoPorKm: parametros.costoPorKm * 2,
      });
      const doble = await costoDeTrasladosPorSucursal(desde, hasta);
      expect(doble["suc-001"]).toBeCloseTo(base["suc-001"] * 2, 2);
      expect(doble["suc-002"]).toBeCloseTo(base["suc-002"] * 2, 2);
    });

    it("los folios no se repiten y llevan el año de su ruta", async () => {
      const rutas = await conContextoDatos({ sucursalActivaId: null }, () =>
        repoRutas.listarTodas(),
      );
      expect(new Set(rutas.map((r) => r.folio)).size).toBe(rutas.length);
      expect(rutas.every((r) => r.folio.startsWith(`RUT-${anioDe(r.fecha)}-`))).toBe(
        true,
      );
      expect(rutas.some((r) => r.fecha < desde)).toBe(false);
    });
  });
}
