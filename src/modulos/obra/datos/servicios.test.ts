import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { repoProveedores } from "@/modulos/catalogos";
import {
  crearCuentaPorPagar,
  registrarPago,
  repoCuentasPorPagar,
  vencimientoSugerido,
} from "@/modulos/finanzas";
import { repoProyectos } from "@/modulos/proyectos";
import { repoBitacora } from "@/nucleo/auditoria/bitacora";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { lunesDeSemana, sumarDias } from "@/nucleo/fechas";

import {
  acumuladoEstimado,
  folioCuentaDeEstimacion,
  volumenPorEstimar,
} from "../dominio/estimaciones";
import {
  acumuladoComprometido,
  acumuladoValidado,
  siguienteFolioObra,
} from "../dominio/obra";
import type { ContratoObra, EstimacionObra } from "../dominio/tipos";
import {
  repoContratosObra,
  repoCortes,
  repoCronograma,
  repoEstimaciones,
  repoLicitaciones,
} from "./repositorios";
import { PROVEEDOR_PORTAL, PROYECTO_RECORRIDO } from "./semillas";
import {
  adjudicarLicitacion,
  autorizarEstimacion,
  cancelarAutorizacion,
  cerrarRonda,
  crearLicitacion,
  rechazarCorte,
  rechazarEstimacion,
  registrarCorte,
  registrarEstimacion,
  responderLicitacion,
  validarCorte,
} from "./servicios";

const HOY = "2026-12-07";
const SIN_SUCURSAL = "Selecciona una sucursal para operar.";

beforeEach(() => {
  prepararDatosDePrueba();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function porAutorizar(): Promise<EstimacionObra> {
  const estimacion = (await repoEstimaciones.listar()).find(
    (e) => e.estado === "VALIDADA_SUPERVISOR",
  );
  if (!estimacion)
    throw new Error("La semilla no trae una estimación por autorizar en la matriz.");
  return estimacion;
}

async function contratoDe(estimacion: EstimacionObra): Promise<ContratoObra> {
  const contrato = await repoContratosObra.obtener(estimacion.contratoObraId);
  if (!contrato) throw new Error("La estimación no tiene contrato.");
  return contrato;
}

/** Contrato en ejecución del proyecto del recorrido, sin corte en la semana en curso. */
async function contratoCapturable(): Promise<ContratoObra> {
  const semana = lunesDeSemana(HOY);
  const cortes = await repoCortes.listar();
  const contrato = (await repoContratosObra.listar()).find(
    (c) =>
      c.proyectoId === PROYECTO_RECORRIDO &&
      c.inicioPlan <= HOY &&
      lunesDeSemana(c.finPlan) >= semana &&
      !cortes.some((k) => k.contratoObraId === c.id && k.semana === semana),
  );
  if (!contrato) throw new Error("La semilla no trae un contrato capturable.");
  return contrato;
}

async function licitacionDelPortal() {
  const licitacion = (await repoLicitaciones.listar()).find(
    (l) => l.proyectoId === PROYECTO_RECORRIDO && l.estado === "EN_CURSO",
  );
  if (!licitacion) throw new Error("La semilla no trae la licitación del portal.");
  return licitacion;
}

describe("autorizarEstimacion", () => {
  it("crea una cuenta por pagar con origen ESTIMACION, subtotal igual al neto y el proveedor del contrato", async () => {
    const estimacion = await porAutorizar();
    const contrato = await contratoDe(estimacion);
    const proveedor = await repoProveedores.obtener(contrato.proveedorId);
    const proyecto = await repoProyectos.obtener(contrato.proyectoId);

    const { estimacion: autorizada, cuenta } = await autorizarEstimacion(estimacion.id);

    expect(cuenta).toMatchObject({
      folio: folioCuentaDeEstimacion(contrato, estimacion),
      descripcion: `Estimación ${String(estimacion.numero).padStart(2, "0")} del contrato ${contrato.folio}`,
      origen: "ESTIMACION",
      origenId: estimacion.id,
      proveedorId: contrato.proveedorId,
      proyectoId: proyecto?.id,
      clasificacion: "MANO_DE_OBRA",
      fechaEmision: HOY,
      subtotal: estimacion.importeNeto,
      iva: redondearCentavos(estimacion.importeNeto * TASA_IVA),
      sucursalId: contrato.sucursalId,
    });
    // Sin fecha de vencimiento enviada: finanzas la calcula con los días de crédito.
    expect(cuenta.fechaVencimiento).toBe(
      vencimientoSugerido(HOY, proveedor?.diasCredito ?? 0),
    );
    expect(await repoCuentasPorPagar.obtener(cuenta.id)).toEqual(cuenta);
    expect(autorizada).toMatchObject({
      estado: "AUTORIZADA_PMO",
      autorizadaPor: "usr-001",
      resueltaEn: HOY,
      cuentaPorPagarId: cuenta.id,
    });
    const eventos = await repoBitacora.listar();
    expect(
      eventos.some((e) => e.accion === "ESTADO" && e.entidadId === estimacion.id),
    ).toBe(true);
  });

  it("si la cuenta no se puede crear, la estimación sigue sin autorizar", async () => {
    const estimacion = await porAutorizar();
    const contrato = await contratoDe(estimacion);
    await crearCuentaPorPagar({
      folio: folioCuentaDeEstimacion(contrato, estimacion),
      descripcion: "Folio ocupado",
      fechaEmision: HOY,
      subtotal: 100,
      iva: 16,
      origen: "MANUAL",
      proveedorId: contrato.proveedorId,
    });
    await expect(autorizarEstimacion(estimacion.id)).rejects.toThrow(/folio/);
    expect((await repoEstimaciones.obtener(estimacion.id))?.estado).toBe(
      "VALIDADA_SUPERVISOR",
    );
    const ligadas = (await repoCuentasPorPagar.listarTodas()).filter(
      (c) => c.origenId === estimacion.id,
    );
    expect(ligadas).toEqual([]);
  });

  it("una estimación ya resuelta no se vuelve a autorizar", async () => {
    const estimacion = await porAutorizar();
    await autorizarEstimacion(estimacion.id);
    await expect(autorizarEstimacion(estimacion.id)).rejects.toThrow(
      "Esta estimación ya se resolvió.",
    );
  });

  it("dos estimaciones de contratos de proyectos distintos del mismo proveedor se autorizan sin choque de folio", async () => {
    const proveedorId = "prov-0003";
    const proyectos = (await repoProyectos.listar()).filter(
      (p) => p.estado === "EN_CURSO",
    );
    const semana = sumarDias(lunesDeSemana(HOY), -14);
    const cuentas = [];
    for (const proyecto of proyectos.slice(0, 2)) {
      const contrato = await repoContratosObra.crear({
        folio: siguienteFolioObra(
          "CO",
          proyecto.clave,
          (await repoContratosObra.listarTodas()).map((c) => c.folio),
        ),
        proyectoId: proyecto.id,
        partida: "TERRACERIAS",
        proveedorId,
        conceptos: [
          {
            id: "c1",
            clave: "TER-01",
            descripcion: "Excavación",
            unidad: "M3",
            volumenContratado: 100,
            precioUnitario: 200,
          },
        ],
        inicioPlan: semana,
        finPlan: sumarDias(semana, 60),
        anticipoPct: 0.3,
        fondoGarantiaPct: 0.05,
      });
      await repoCortes.crear({
        contratoObraId: contrato.id,
        semana,
        volumenes: [{ conceptoId: "c1", volumen: 10 }],
        estado: "VALIDADO_PMO",
        capturadoPor: "usr-008",
        validadoPor: "usr-007",
        validadoEn: sumarDias(semana, 8),
      });
      const estimacion = await registrarEstimacion({
        contratoObraId: contrato.id,
        volumenes: [{ conceptoId: "c1", volumen: 10 }],
      });
      cuentas.push((await autorizarEstimacion(estimacion.id)).cuenta);
    }
    expect(cuentas).toHaveLength(2);
    expect(cuentas[0].proveedorId).toBe(cuentas[1].proveedorId);
    expect(cuentas[0].folio).not.toBe(cuentas[1].folio);
  });
});

describe("cancelarAutorizacion", () => {
  it("cancela la cuenta y deja la estimación rechazada con el motivo", async () => {
    const estimacion = await porAutorizar();
    const { cuenta } = await autorizarEstimacion(estimacion.id);
    const cancelada = await cancelarAutorizacion(estimacion.id, "  Error en volúmenes ");
    expect(cancelada).toMatchObject({
      estado: "RECHAZADA",
      comentario: "Error en volúmenes",
    });
    expect((await repoCuentasPorPagar.obtener(cuenta.id))?.cancelada).toBe(true);
  });

  it("se rechaza si la cuenta tiene pagos", async () => {
    const estimacion = await porAutorizar();
    const { cuenta } = await autorizarEstimacion(estimacion.id);
    await registrarPago({
      tipo: "PAGO",
      cuentaId: cuenta.id,
      monto: 100,
      fecha: HOY,
      metodo: "TRANSFERENCIA",
    });
    await expect(cancelarAutorizacion(estimacion.id, "Error")).rejects.toThrow(/pagos/);
    expect((await repoEstimaciones.obtener(estimacion.id))?.estado).toBe(
      "AUTORIZADA_PMO",
    );
    expect((await repoCuentasPorPagar.obtener(cuenta.id))?.cancelada).toBe(false);
  });

  it("exige el motivo y no aplica a una estimación histórica sin cuenta", async () => {
    const historica = (await repoEstimaciones.listar()).find(
      (e) => e.estado === "AUTORIZADA_PMO" && e.cuentaPorPagarId === undefined,
    );
    if (!historica) throw new Error("La semilla no trae estimaciones históricas.");
    await expect(cancelarAutorizacion(historica.id, " ")).rejects.toThrow(
      "Escribe el motivo del rechazo.",
    );
    await expect(cancelarAutorizacion(historica.id, "Error")).rejects.toThrow(
      /histórico/,
    );
  });
});

describe("rechazarEstimacion", () => {
  it("exige el motivo y deja la estimación rechazada", async () => {
    const estimacion = await porAutorizar();
    await expect(rechazarEstimacion(estimacion.id, "")).rejects.toThrow(
      "Escribe el motivo del rechazo.",
    );
    const rechazada = await rechazarEstimacion(estimacion.id, "Falta soporte");
    expect(rechazada).toMatchObject({ estado: "RECHAZADA", comentario: "Falta soporte" });
  });
});

describe("cortes", () => {
  async function porValidar() {
    const corte = (await repoCortes.listar()).find(
      (c) => c.estado === "FIRMADO_SUPERVISOR",
    );
    if (!corte) throw new Error("La semilla no trae un corte por validar.");
    return corte;
  }

  it("rechazar un corte sin comentario se rechaza", async () => {
    const corte = await porValidar();
    await expect(rechazarCorte(corte.id, "   ")).rejects.toThrow(
      "Escribe el motivo del rechazo.",
    );
    expect((await repoCortes.obtener(corte.id))?.estado).toBe("FIRMADO_SUPERVISOR");
    const rechazado = await rechazarCorte(corte.id, "No coincide con la bitácora");
    expect(rechazado).toMatchObject({
      estado: "RECHAZADO",
      comentario: "No coincide con la bitácora",
      validadoPor: "usr-001",
    });
  });

  it("validar deja el corte inmutable y un evento ESTADO", async () => {
    const corte = await porValidar();
    const validado = await validarCorte(corte.id);
    expect(validado).toMatchObject({ estado: "VALIDADO_PMO", validadoEn: HOY });
    await expect(validarCorte(corte.id)).rejects.toThrow("Este corte ya se resolvió.");
    const eventos = await repoBitacora.listar();
    expect(eventos.some((e) => e.accion === "ESTADO" && e.entidadId === corte.id)).toBe(
      true,
    );
  });

  it("registrar un corte valida contra lo contratado y lo firma", async () => {
    const contrato = await contratoCapturable();
    const concepto = contrato.conceptos[0];
    const semana = lunesDeSemana(HOY);
    await expect(
      registrarCorte({
        contratoObraId: contrato.id,
        semana,
        volumenes: [{ conceptoId: concepto.id, volumen: concepto.volumenContratado + 1 }],
      }),
    ).rejects.toThrow(/Excede lo contratado/);
    const corte = await registrarCorte({
      contratoObraId: contrato.id,
      semana,
      volumenes: [{ conceptoId: concepto.id, volumen: 1 }],
      nota: "Avance de la semana",
    });
    expect(corte).toMatchObject({
      estado: "FIRMADO_SUPERVISOR",
      capturadoPor: "usr-001",
      sucursalId: contrato.sucursalId,
      nota: "Avance de la semana",
    });
  });
});

describe("registrarEstimacion", () => {
  it("toma el volumen validado por estimar y numera la estimación", async () => {
    const contrato = await contratoCapturable();
    const cortes = await repoCortes.listar();
    const previas = (await repoEstimaciones.listar()).filter(
      (e) => e.contratoObraId === contrato.id,
    );
    const porEstimar = volumenPorEstimar(contrato, cortes, previas, HOY);
    const volumenes = Object.entries(porEstimar).map(([conceptoId, volumen]) => ({
      conceptoId,
      volumen,
    }));
    await expect(
      registrarEstimacion({
        contratoObraId: contrato.id,
        volumenes: volumenes.map((v) => ({ ...v, volumen: v.volumen + 1 })),
      }),
    ).rejects.toThrow(/Excede lo validado/);
    const estimacion = await registrarEstimacion({
      contratoObraId: contrato.id,
      volumenes,
    });
    expect(estimacion).toMatchObject({
      estado: "VALIDADA_SUPERVISOR",
      numero: previas.length + 1,
      registradaPor: "usr-001",
    });
  });
});

describe("licitaciones", () => {
  it("adjudicar una licitación con catálogo crea un contrato con los precios del ganador", async () => {
    const licitacion = await licitacionDelPortal();
    const precios = licitacion.conceptos.map((c, i) => ({
      conceptoId: c.id,
      precioUnitario: 100 + i,
    }));
    await responderLicitacion(licitacion.id, PROVEEDOR_PORTAL, precios, "CONTRATISTA");
    await cerrarRonda(licitacion.id);
    const proyecto = await repoProyectos.obtener(licitacion.proyectoId);
    const folioEsperado = siguienteFolioObra(
      "CO",
      proyecto?.clave ?? "",
      (await repoContratosObra.listarTodas()).map((c) => c.folio),
    );
    const fechas = { inicioPlan: sumarDias(HOY, 7), finPlan: sumarDias(HOY, 70) };

    const { licitacion: adjudicada, contrato } = await adjudicarLicitacion(
      licitacion.id,
      {
        ganadorId: PROVEEDOR_PORTAL,
        motivo: "Mejor precio",
        fechas,
      },
    );

    expect(contrato).toMatchObject({
      folio: folioEsperado,
      proyectoId: licitacion.proyectoId,
      proveedorId: PROVEEDOR_PORTAL,
      partida: licitacion.partida,
      licitacionId: licitacion.id,
      ...fechas,
    });
    expect(contrato?.conceptos.map((c) => c.precioUnitario)).toEqual(
      precios.map((p) => p.precioUnitario),
    );
    expect(adjudicada).toMatchObject({
      estado: "ADJUDICADA",
      ganadorId: PROVEEDOR_PORTAL,
      contratoObraId: contrato?.id,
    });
    expect(
      (await repoCronograma.listar()).some((a) => a.contratoObraId === contrato?.id),
    ).toBe(true);
  });

  it.each([
    ["crear la actividad del cronograma", () => vi.spyOn(repoCronograma, "crear")],
    ["guardar la licitación", () => vi.spyOn(repoLicitaciones, "actualizar")],
  ])("si falla %s, no queda contrato ni actividad", async (_paso, espiar) => {
    const licitacion = await licitacionDelPortal();
    await responderLicitacion(
      licitacion.id,
      PROVEEDOR_PORTAL,
      licitacion.conceptos.map((c) => ({ conceptoId: c.id, precioUnitario: 100 })),
      "CONTRATISTA",
    );
    await cerrarRonda(licitacion.id);
    const contratosAntes = (await repoContratosObra.listarTodas()).length;
    const actividadesAntes = (await repoCronograma.listarTodas()).length;
    espiar().mockRejectedValueOnce(new Error("Falla de escritura"));

    await expect(
      adjudicarLicitacion(licitacion.id, {
        ganadorId: PROVEEDOR_PORTAL,
        motivo: "Mejor precio",
        fechas: { inicioPlan: sumarDias(HOY, 7), finPlan: sumarDias(HOY, 70) },
      }),
    ).rejects.toThrow("Falla de escritura");

    expect((await repoContratosObra.listarTodas()).length).toBe(contratosAntes);
    expect((await repoCronograma.listarTodas()).length).toBe(actividadesAntes);
    expect((await repoLicitaciones.obtener(licitacion.id))?.estado).not.toBe(
      "ADJUDICADA",
    );
  });

  it("si falla guardar la licitación y también borrar la actividad, el contrato se borra y sale el error original", async () => {
    const licitacion = await licitacionDelPortal();
    await responderLicitacion(
      licitacion.id,
      PROVEEDOR_PORTAL,
      licitacion.conceptos.map((c) => ({ conceptoId: c.id, precioUnitario: 100 })),
      "CONTRATISTA",
    );
    await cerrarRonda(licitacion.id);
    const contratosAntes = (await repoContratosObra.listarTodas()).length;
    vi.spyOn(repoLicitaciones, "actualizar").mockRejectedValueOnce(
      new Error("Falla al guardar"),
    );
    vi.spyOn(repoCronograma, "eliminar").mockRejectedValueOnce(
      new Error("Falla al borrar"),
    );

    await expect(
      adjudicarLicitacion(licitacion.id, {
        ganadorId: PROVEEDOR_PORTAL,
        motivo: "Mejor precio",
        fechas: { inicioPlan: sumarDias(HOY, 7), finPlan: sumarDias(HOY, 70) },
      }),
    ).rejects.toThrow("Falla al guardar");

    expect((await repoContratosObra.listarTodas()).length).toBe(contratosAntes);
  });

  it("el contratista no responde una licitación a la que no está invitado", async () => {
    const licitacion = await licitacionDelPortal();
    await expect(
      responderLicitacion(licitacion.id, "prov-0099", [], "CONTRATISTA"),
    ).rejects.toThrow(/invitación/);
  });

  it("crear una licitación arma el folio LIC-<clave>-NN", async () => {
    const proyecto = await repoProyectos.obtener(PROYECTO_RECORRIDO);
    const existentes = (await repoLicitaciones.listarTodas()).map((l) => l.folio);
    const licitacion = await crearLicitacion({
      proyectoId: PROYECTO_RECORRIDO,
      partida: "TECHOS",
      presupuestoBase: 500_000,
      invitados: ["prov-0008"],
    });
    expect(licitacion.folio).toBe(
      siguienteFolioObra("LIC", proyecto?.clave ?? "", existentes),
    );
    expect(licitacion.estado).toBe("EN_CURSO");
  });
});

describe("con la sucursal «Todas»", () => {
  it("autorizar, cancelar una autorización y adjudicar se rechazan sin crear nada", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    const estimacion = (await repoEstimaciones.listar()).find(
      (e) => e.estado === "VALIDADA_SUPERVISOR",
    );
    const autorizada = (await repoEstimaciones.listar()).find(
      (e) => e.estado === "AUTORIZADA_PMO",
    );
    const licitacion = (await repoLicitaciones.listar()).find(
      (l) => l.estado === "EN_CURSO",
    );
    const cuentasAntes = (await repoCuentasPorPagar.listarTodas()).length;
    const contratosAntes = (await repoContratosObra.listarTodas()).length;

    await expect(autorizarEstimacion(estimacion?.id ?? "")).rejects.toThrow(SIN_SUCURSAL);
    await expect(cancelarAutorizacion(autorizada?.id ?? "", "Error")).rejects.toThrow(
      SIN_SUCURSAL,
    );
    await expect(
      adjudicarLicitacion(licitacion?.id ?? "", {
        ganadorId: PROVEEDOR_PORTAL,
        motivo: "Mejor precio",
        fechas: { inicioPlan: sumarDias(HOY, 7), finPlan: sumarDias(HOY, 70) },
      }),
    ).rejects.toThrow(SIN_SUCURSAL);

    expect((await repoCuentasPorPagar.listarTodas()).length).toBe(cuentasAntes);
    expect((await repoContratosObra.listarTodas()).length).toBe(contratosAntes);
    expect((await repoEstimaciones.obtener(estimacion?.id ?? ""))?.estado).toBe(
      "VALIDADA_SUPERVISOR",
    );
  });
});

describe("semilla de obra", () => {
  it("ninguna estimación excede el volumen validado ni ningún corte el contratado", async () => {
    prepararDatosDePrueba({ sucursalActivaId: null });
    const contratos = await repoContratosObra.listar();
    const cortes = await repoCortes.listar();
    const estimaciones = await repoEstimaciones.listar();
    for (const contrato of contratos) {
      const validado = acumuladoValidado(contrato.id, cortes, HOY);
      const estimado = acumuladoEstimado(contrato.id, estimaciones);
      const comprometido = acumuladoComprometido(contrato.id, cortes);
      for (const concepto of contrato.conceptos) {
        expect(estimado[concepto.id] ?? 0).toBeLessThanOrEqual(
          (validado[concepto.id] ?? 0) + 1e-6,
        );
        expect(comprometido[concepto.id] ?? 0).toBeLessThanOrEqual(
          concepto.volumenContratado + 1e-6,
        );
      }
    }
  });
});
