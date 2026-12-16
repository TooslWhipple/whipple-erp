import { beforeEach, describe, expect, it } from "vitest";

import { repoFacturasSat } from "@/modulos/finanzas";
import { fotosDeCatalogo } from "@/nucleo/archivos";
import { repoBitacora } from "@/nucleo/auditoria/bitacora";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { conContextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ejecutarTarea } from "@/nucleo/programador";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { sobregiroVigente } from "../dominio/presupuesto";
import { tareaGenerarPreventivos } from "../tareas";
import { repoOrdenes, repoPresupuestos } from "./repositorios";
import {
  cancelarOrden,
  crearOrden,
  desligarFactura,
  editarOrden,
  finalizarOrden,
  fijarPresupuesto,
  generarPreventivos,
  guardarPlan,
  iniciarOrden,
  agregarEvidencia,
  ligarFactura,
  solicitarSobregiroDeNuevo,
  type EntradaOrden,
} from "./servicios";

const HOY = "2026-12-13";
/** Centro general de Guadalajara: la semilla lo deja 10,500 por encima de su presupuesto. */
const CENTRO_EN_SOBREGIRO = "cmt-0002";
const SOBREGIRO_SEMBRADO = 10_500;
const JEFE_DE_MANTENIMIENTO = "usr-015";
const OTRO_USUARIO = "usr-007";

function entrada(parcial: Partial<EntradaOrden> = {}): EntradaOrden {
  return {
    centroId: CENTRO_EN_SOBREGIRO,
    equipo: "Planta de emergencia",
    titulo: "Cambio de baterías",
    descripcion: "",
    tipo: "CORRECTIVO",
    categoria: "ELECTRICA",
    fechaProgramada: "2026-12-20",
    costoEstimado: 8_000,
    ...parcial,
  };
}

async function vigenteDe(ordenId: string) {
  return sobregiroVigente(ordenId, await repoAutorizaciones.listarTodas());
}

/** La autorización vigente, que la prueba sabe que existe. */
async function exigirVigente(ordenId: string) {
  const vigente = await vigenteDe(ordenId);
  if (!vigente) throw new Error(`La orden ${ordenId} no tiene autorización.`);
  return vigente;
}

beforeEach(() => {
  prepararDatosDePrueba({
    usuarioId: JEFE_DE_MANTENIMIENTO,
    sucursalActivaId: "suc-002",
    hoy: HOY,
    ahora: `${HOY}T10:00:00-06:00`,
  });
});

describe("sobregiro de una orden", () => {
  it("crear una orden que pasa el presupuesto exige el motivo y pide la autorización", async () => {
    await expect(crearOrden(entrada())).rejects.toThrow(/escribe el motivo/);
    const orden = await crearOrden(entrada({ motivoSobregiro: "Urge" }));
    const vigente = await vigenteDe(orden.id);
    expect(vigente?.estado).toBe("PENDIENTE");
    expect(vigente?.solicitadaPor).toBe(JEFE_DE_MANTENIMIENTO);
    expect(vigente?.importe, "el excedente incluye lo que el centro ya se pasó").toBe(
      SOBREGIRO_SEMBRADO + 8_000,
    );
    expect(vigente?.origen.ruta).toBe(`/mantenimiento/ordenes?id=${orden.id}`);
    await expect(iniciarOrden(orden.id)).rejects.toThrow(/espera la autorización/);
  });

  it("iniciar una orden en sobregiro sin autorización se rechaza y pide la autorización", async () => {
    await fijarPresupuesto(CENTRO_EN_SOBREGIRO, 2026, 500_000);
    const orden = await crearOrden(entrada());
    expect(await vigenteDe(orden.id)).toBeUndefined();
    await fijarPresupuesto(CENTRO_EN_SOBREGIRO, 2026, 50_000);
    const error = await iniciarOrden(orden.id).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect((await repoOrdenes.obtener(orden.id))?.estatus).toBe("PROGRAMADA");
    expect((await vigenteDe(orden.id))?.estado).toBe("PENDIENTE");
  });

  it("con la autorización resuelta a favor, la orden se inicia y se finaliza con foto y costo", async () => {
    const orden = await crearOrden(entrada({ motivoSobregiro: "Urge" }));
    const vigente = await exigirVigente(orden.id);
    await repoAutorizaciones.actualizar(vigente.id, { estado: "AUTORIZADA" });
    const iniciada = await iniciarOrden(orden.id);
    expect(iniciada).toMatchObject({ estatus: "EN_PROCESO", fechaInicio: HOY });
    await expect(finalizarOrden(orden.id, 7_500)).rejects.toThrow(/foto de después/);
    await agregarEvidencia(
      orden.id,
      "DESPUES",
      fotosDeCatalogo("mantenimiento-electrico", "x", 1)[0],
    );
    const lista = await finalizarOrden(orden.id, 7_500);
    expect(lista).toMatchObject({
      estatus: "FINALIZADA",
      costoReal: 7_500,
      fechaFin: HOY,
    });
    const eventos = (await repoBitacora.listarTodas()).filter(
      (e) => e.entidadId === orden.id && e.accion === "ESTADO",
    );
    expect(eventos.map((e) => e.descripcion)).toEqual([
      expect.stringMatching(/sobregiro de/),
      expect.stringMatching(/Programada → En taller/),
      expect.stringMatching(/En taller → Lista/),
    ]);
  });

  it("editar el costo con una PENDIENTE de menor importe: la reemplaza su solicitante; otro usuario recibe un error", async () => {
    const orden = await crearOrden(entrada({ motivoSobregiro: "Urge" }));
    const mayor = entrada({ costoEstimado: 12_000, motivoSobregiro: "Subió" });
    await conContextoDatos({ usuarioId: OTRO_USUARIO }, async () => {
      await expect(editarOrden(orden.id, mayor)).rejects.toThrow(
        /solo quien lo solicitó/,
      );
    });
    const anterior = await exigirVigente(orden.id);
    await editarOrden(orden.id, mayor);
    expect((await repoAutorizaciones.obtener(anterior.id))?.estado).toBe("CANCELADA");
    const nueva = await vigenteDe(orden.id);
    expect(nueva).toMatchObject({
      estado: "PENDIENTE",
      importe: SOBREGIRO_SEMBRADO + 12_000,
    });
  });

  it("una rechazada bloquea; «Solicitar de nuevo» pide otra", async () => {
    const orden = await crearOrden(entrada({ motivoSobregiro: "Urge" }));
    const vigente = await exigirVigente(orden.id);
    await repoAutorizaciones.actualizar(vigente.id, { estado: "RECHAZADA" });
    await expect(iniciarOrden(orden.id)).rejects.toThrow(/rechazado o cancelado/);
    await solicitarSobregiroDeNuevo(orden.id, "Ya hay cotización");
    expect((await vigenteDe(orden.id))?.estado).toBe("PENDIENTE");
  });
});

describe("cancelar una orden con autorización PENDIENTE", () => {
  it("con un usuario distinto del solicitante cancela la orden y deja la autorización PENDIENTE", async () => {
    const orden = await crearOrden(entrada({ motivoSobregiro: "Urge" }));
    const cancelada = await conContextoDatos({ usuarioId: OTRO_USUARIO }, () =>
      cancelarOrden(orden.id),
    );
    expect(cancelada.estatus).toBe("CANCELADA");
    expect((await vigenteDe(orden.id))?.estado).toBe("PENDIENTE");
  });

  it("con el solicitante cancela también la autorización", async () => {
    const orden = await crearOrden(entrada({ motivoSobregiro: "Urge" }));
    await cancelarOrden(orden.id);
    expect((await vigenteDe(orden.id))?.estado).toBe("CANCELADA");
  });
});

describe("generar los preventivos del mes", () => {
  it("dos veces no duplica; la orden que crea la tarea como sistema, sin rol, no trae autorización", async () => {
    const plan = await guardarPlan({
      centroId: CENTRO_EN_SOBREGIRO,
      titulo: "Revisión de extintores",
      categoria: "LIMPIEZA",
      meses: [12],
      costoEstimado: 3_000,
      activo: true,
    });
    expect(tareaGenerarPreventivos.solucion).toBe("mantenimiento-de-equipo");
    const primera = await ejecutarTarea(tareaGenerarPreventivos, false);
    const segunda = await ejecutarTarea(tareaGenerarPreventivos, false);
    expect(primera.resumen).toContain(": 1 orden preventiva creada");
    expect(segunda.resumen).not.toContain(": 1 orden preventiva creada");
    expect(segunda.resumen).toContain(": 0 órdenes preventivas creadas");
    const generadas = (await repoOrdenes.listarTodas()).filter(
      (o) => o.planId === plan.id,
    );
    expect(generadas).toHaveLength(1);
    expect(generadas[0]).toMatchObject({
      estatus: "PROGRAMADA",
      fechaProgramada: HOY,
      sucursalId: "suc-002",
    });
    expect(await vigenteDe(generadas[0].id)).toBeUndefined();
    const creacion = (await repoBitacora.listarTodas()).find(
      (e) => e.entidadId === generadas[0].id && e.accion === "CREAR",
    );
    const usuarios = (await repoUsuarios.listarTodas()).map((u) => u.id);
    expect(creacion?.usuarioId).toBeDefined();
    expect(usuarios).not.toContain(creacion?.usuarioId);
  });

  it("los planes sembrados ya tienen su orden del mes: la primera corrida no crea nada", async () => {
    expect(await generarPreventivos(HOY)).toEqual([]);
  });
});

describe("factura del Buzón SAT y presupuesto", () => {
  it("liga una factura recibida a una orden lista, no la repite en otra y la desliga", async () => {
    const ordenes = await repoOrdenes.listarTodas();
    const [una, otra] = (await repoOrdenes.listar()).filter(
      (o) => o.estatus === "FINALIZADA" && !o.facturaSatId,
    );
    const factura = (await repoFacturasSat.listarTodas()).find(
      (f) =>
        f.tipo === "RECIBIDA" &&
        f.estado !== "DESCARTADA" &&
        !ordenes.some((o) => o.facturaSatId === f.id),
    );
    if (!factura) throw new Error("Sin facturas ligables en la semilla");
    expect((await ligarFactura(una.id, factura.id)).facturaSatId).toBe(factura.id);
    await expect(ligarFactura(otra.id, factura.id)).rejects.toThrow(/ya está ligada/);
    expect((await desligarFactura(una.id)).facturaSatId).toBeUndefined();
  });

  it("fijar el monto en un centro sin presupuesto del año lo crea", async () => {
    const creado = await fijarPresupuesto(CENTRO_EN_SOBREGIRO, 2027, 120_000);
    expect(creado).toMatchObject({ anio: 2027, monto: 120_000, sucursalId: "suc-002" });
    await expect(fijarPresupuesto(CENTRO_EN_SOBREGIRO, 2027, 0)).rejects.toThrow(
      /mayor que cero/,
    );
    const delAnio = (await repoPresupuestos.listar()).filter(
      (p) => p.centroId === CENTRO_EN_SOBREGIRO,
    );
    expect(delAnio).toHaveLength(2);
  });
});
