import { beforeEach, describe, expect, it } from "vitest";

import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import {
  TIPO_AUTORIZACION_SOBREGIRO,
  repoCentros,
  repoOrdenes,
} from "@/modulos/mantenimiento";
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { configurarContextoDatos, contextoDatos } from "@/nucleo/datos/contexto";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { repoContratos, repoLocales } from "../../datos/repositorios";
import { contratoVigenteDe } from "../../dominio/ocupacion";
import {
  abrirCaso,
  cerrarCaso,
  escalarAMantenimiento,
  resolverCaso,
  responderCaso,
  type EntradaDeCaso,
} from "./servicios-casos";

function conSucursal(sucursalActivaId: string | null) {
  const contexto = { ...contextoDatos(), sucursalActivaId };
  configurarContextoDatos(() => contexto);
}

/** Un local ocupado de la sucursal, con el locatario de su contrato vigente. */
async function entradaEn(
  sucursalId: string,
  cambios: Partial<EntradaDeCaso> = {},
): Promise<EntradaDeCaso> {
  const { hoy } = contextoDatos();
  const contratos = await repoContratos.listarTodas();
  const local = (await repoLocales.listarTodas()).find(
    (l) =>
      l.sucursalId === sucursalId &&
      l.estatus === "OCUPADO" &&
      contratoVigenteDe(l.id, contratos, hoy) !== undefined,
  );
  const contrato = local && contratoVigenteDe(local.id, contratos, hoy);
  if (!local || !contrato) throw new Error("La semilla debe traer locales ocupados.");
  return {
    clienteId: contrato.clienteId,
    plazaId: local.plazaId,
    localId: local.id,
    tipo: "FUGA",
    canal: "TELEFONO",
    descripcion: "Gotea el baño.",
    ...cambios,
  };
}

beforeEach(() => prepararDatosDePrueba());

describe("abrirCaso", () => {
  it("nace recibido, con folio CAS y prioridad media por omisión", async () => {
    const caso = await abrirCaso(await entradaEn("suc-001"));
    expect(caso).toMatchObject({ estatus: "RECIBIDO", prioridad: "MEDIA" });
    expect(caso.folio).toMatch(/^CAS-\d{4}-\d{4}$/);
    expect(caso.bitacora).toHaveLength(1);
  });

  it("una plaza de suc-002 con suc-001 activa lo crea en suc-002", async () => {
    conSucursal("suc-001");
    const caso = await abrirCaso(await entradaEn("suc-002"));
    expect(caso.sucursalId).toBe("suc-002");
  });

  it("rechaza una cuenta inexistente, de otro cliente o en un tipo que no es aclaración", async () => {
    const entrada = await entradaEn("suc-001", { tipo: "ACLARACION_FACTURA" });
    await expect(abrirCaso({ ...entrada, cuentaId: "cxc-9999" })).rejects.toThrow(
      ErrorDeNegocio,
    );
    const cuentas = await repoCuentasPorCobrar.listarTodas();
    const ajena = cuentas.find((c) => c.clienteId !== entrada.clienteId);
    if (!ajena) throw new Error("La semilla debe traer cuentas de varios clientes.");
    await expect(abrirCaso({ ...entrada, cuentaId: ajena.id })).rejects.toThrow(
      /no es de este locatario/,
    );
    const propia = cuentas.find((c) => c.clienteId === entrada.clienteId) ?? ajena;
    await expect(
      abrirCaso({ ...entrada, tipo: "FALLA", cuentaId: propia.id }),
    ).rejects.toThrow(/aclaración de factura/);
  });
});

describe("ciclo del caso", () => {
  it("responder pasa a en atención y un caso se cierra solo con calificación", async () => {
    const caso = await abrirCaso(await entradaEn("suc-001", { tipo: "CONSULTA" }));
    const atendido = await responderCaso(caso.id, "Lo revisamos hoy.");
    expect(atendido.estatus).toBe("EN_ATENCION");
    expect(atendido.primeraRespuestaEl).toBeDefined();
    await expect(cerrarCaso(caso.id, 4)).rejects.toThrow(/no puede pasar/);
    await resolverCaso(caso.id);
    await expect(cerrarCaso(caso.id, 0)).rejects.toThrow(/calificación/);
    const cerrado = await cerrarCaso(caso.id, 4);
    expect(cerrado).toMatchObject({ estatus: "CERRADO", calificacion: 4 });
    await expect(responderCaso(caso.id, "¿Algo más?")).rejects.toThrow(ErrorDeNegocio);
  });
});

describe("escalarAMantenimiento", () => {
  it("una fuga crea una orden de plomería sin sobregiro en el centro de la plaza", async () => {
    const caso = await abrirCaso(await entradaEn("suc-001"));
    const escalado = await escalarAMantenimiento(caso.id);
    const orden = (await repoOrdenes.listarTodas()).find(
      (o) => o.id === escalado.ordenId,
    );
    expect(orden).toMatchObject({
      tipo: "CORRECTIVO",
      categoria: "PLOMERIA",
      costoEstimado: 0,
      estatus: "PROGRAMADA",
      sucursalId: "suc-001",
    });
    expect(orden?.equipo).toMatch(/^Local .+ · .+$/);
    const centro = (await repoCentros.listarTodas()).find(
      (c) => c.id === orden?.centroId,
    );
    expect(centro).toMatchObject({
      tipo: "INMUEBLE",
      referencia: { modulo: "inmuebles", id: caso.plazaId },
    });
    const sobregiros = (await repoAutorizaciones.listarTodas()).filter(
      (a) => a.tipo === TIPO_AUTORIZACION_SOBREGIRO && a.origen.id === orden?.id,
    );
    expect(sobregiros).toEqual([]);
    await expect(escalarAMantenimiento(caso.id)).rejects.toThrow(/ya se escaló/);

    const otro = await abrirCaso(await entradaEn("suc-001", { tipo: "FALLA" }));
    const segundo = await escalarAMantenimiento(otro.id);
    const ordenes = await repoOrdenes.listarTodas();
    expect(ordenes.find((o) => o.id === segundo.ordenId)?.centroId).toBe(centro?.id);
  });

  it("una consulta no se escala", async () => {
    const caso = await abrirCaso(await entradaEn("suc-001", { tipo: "CONSULTA" }));
    await expect(escalarAMantenimiento(caso.id)).rejects.toThrow(ErrorDeNegocio);
  });

  it("con «Todas las sucursales» crea la orden y el centro en la sucursal del caso", async () => {
    const caso = await abrirCaso(await entradaEn("suc-002"));
    conSucursal(null);
    const escalado = await escalarAMantenimiento(caso.id);
    const orden = (await repoOrdenes.listarTodas()).find(
      (o) => o.id === escalado.ordenId,
    );
    const centro = (await repoCentros.listarTodas()).find(
      (c) => c.id === orden?.centroId,
    );
    expect(orden?.sucursalId).toBe("suc-002");
    expect(centro?.sucursalId).toBe("suc-002");
  });
});
