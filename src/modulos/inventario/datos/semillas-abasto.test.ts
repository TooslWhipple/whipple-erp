import { describe, expect, it } from "vitest";

import { semillaClientes, semillaProductos } from "@/modulos/catalogos";
import { redondearCentavos, sumar } from "@/nucleo/dinero";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";
import type { Autorizacion } from "@/nucleo/autorizaciones/tipos";

import { DIAS_SALDO_VIEJO, saldoPorDevolver, saldosDeCascos } from "../dominio/cascos";
import { familiaDeProducto } from "../dominio/familias";
import { TIPO_AUTORIZACION_REPOSICION, estadoDeReposicion } from "../dominio/reposicion";
import {
  REPOSICION_GUADALAJARA,
  REPOSICION_MATRIZ,
  RESOLUTOR_REPOSICION_GUADALAJARA,
  SOLICITANTE_REPOSICION_GUADALAJARA,
  SOLICITANTE_REPOSICION_MATRIZ,
  SUCURSAL_GUADALAJARA,
  SUCURSAL_MATRIZ,
  autorizacionesDemo,
} from "./demo";
import { semillaAlmacenes } from "./semillas";
import { semillaCascos, semillaReposiciones } from "./semillas-abasto";

const HOY = "2026-12-15";
const solicitudes = semillaReposiciones(HOY);
const autorizaciones = autorizacionesDemo(HOY);
const cascos = semillaCascos(HOY);
const productos = semillaProductos(HOY);
const usuarios = semillaUsuarios(HOY);

/** Las autorizaciones de demostración como las deja el núcleo, con id y folio. */
const sembradas: Autorizacion[] = autorizaciones.map((a, i) => ({
  ...a,
  id: `aut-${i + 1}`,
  folio: `AUT-2026-000${i + 1}`,
  creadoEn: `${HOY}T09:00:00-06:00`,
  actualizadoEn: `${HOY}T09:00:00-06:00`,
}));

describe("semilla de reposiciones y sus autorizaciones de demostración", () => {
  it("trae rep-0001 de la Matriz y rep-0002 de Guadalajara, en el almacén general de cada una", () => {
    expect(solicitudes.map((s) => s.id)).toEqual(["rep-0001", "rep-0002"]);
    const almacenes = semillaAlmacenes(HOY);
    for (const solicitud of solicitudes) {
      const almacen = almacenes.find((a) => a.id === solicitud.almacenId);
      expect(almacen?.sucursalId).toBe(solicitud.sucursalId);
      expect(almacen?.proyectoId).toBeUndefined();
      expect(solicitud.folio).toMatch(/^REP-\d{4}-\d{4}$/);
    }
    expect(solicitudes[0].sucursalId).toBe(SUCURSAL_MATRIZ);
    expect(solicitudes[1].sucursalId).toBe(SUCURSAL_GUADALAJARA);
  });

  it("cada autorización coincide con su solicitud en origen, sucursal, solicitante e importe", () => {
    expect(autorizaciones).toHaveLength(2);
    solicitudes.forEach((solicitud, i) => {
      const autorizacion = autorizaciones[i];
      expect(autorizacion.tipo).toBe(TIPO_AUTORIZACION_REPOSICION);
      expect(autorizacion.origen.id).toBe(solicitud.id);
      expect(autorizacion.origen.ruta).toBe(
        `/inventario/cobertura?reposicion=${solicitud.id}`,
      );
      expect(autorizacion.sucursalId).toBe(solicitud.sucursalId);
      expect(autorizacion.solicitadaPor).toBe(solicitud.solicitadaPor);
      const importe = sumar(
        solicitud.partidas.map((p) => {
          const producto = productos.find((x) => x.id === p.productoId);
          return redondearCentavos(p.cantidad * (producto?.costo ?? Number.NaN));
        }),
      );
      expect(autorizacion.importe).toBe(importe);
    });
  });

  it("las partidas son de acero y estructura, con el costo de su semilla", () => {
    for (const partida of solicitudes.flatMap((s) => s.partidas)) {
      const producto = productos.find((p) => p.id === partida.productoId);
      expect(producto?.costo).toBe(partida.costoUnitario);
      expect(familiaDeProducto(producto?.descripcion ?? "")).toBe("Acero y estructura");
    }
  });

  it("la de la Matriz está pendiente y la de Guadalajara autorizada por el Director", () => {
    expect(autorizaciones.map((a) => a.estado)).toEqual(["PENDIENTE", "AUTORIZADA"]);
    expect(estadoDeReposicion(solicitudes[0], sembradas)).toBe("PENDIENTE");
    expect(estadoDeReposicion(solicitudes[1], sembradas)).toBe("AUTORIZADA");
    expect(autorizaciones[1].pasos[0]).toMatchObject({
      decision: "AUTORIZAR",
      resueltoPor: RESOLUTOR_REPOSICION_GUADALAJARA,
    });
  });

  it("los ids de demo.ts son los usuarios que dice la decisión 24", () => {
    const usuario = (id: string) => usuarios.find((u) => u.id === id);
    expect(usuario(SOLICITANTE_REPOSICION_MATRIZ)).toMatchObject({
      rolId: "rol-compras",
      sucursalId: SUCURSAL_MATRIZ,
    });
    expect(usuario(SOLICITANTE_REPOSICION_GUADALAJARA)?.rolId).toBe("rol-admin");
    expect(usuario(RESOLUTOR_REPOSICION_GUADALAJARA)?.rolId).toBe("rol-director");
    expect(REPOSICION_MATRIZ.solicitadaPor).toBe(SOLICITANTE_REPOSICION_MATRIZ);
    expect(REPOSICION_GUADALAJARA.solicitadaPor).toBe(SOLICITANTE_REPOSICION_GUADALAJARA);
  });
});

describe("semilla de cascos", () => {
  it("unos 60 movimientos de unos 10 clientes, sin pasar de 300 filas", () => {
    expect(semillaCascos(HOY)).toEqual(cascos);
    expect(cascos.length).toBeGreaterThanOrEqual(40);
    expect(cascos.length).toBeLessThanOrEqual(80);
    const clientes = new Set(cascos.map((c) => c.clienteId));
    expect(clientes.size).toBeGreaterThanOrEqual(8);
    const activos = new Set(
      semillaClientes(HOY)
        .filter((c) => c.activo)
        .map((c) => c.id),
    );
    for (const id of clientes) expect(activos.has(id)).toBe(true);
    for (const movimiento of cascos) {
      expect(movimiento.fecha <= HOY).toBe(true);
      expect(Number.isInteger(movimiento.cantidad) && movimiento.cantidad > 0).toBe(true);
    }
  });

  it("ningún saldo queda negativo en ningún momento y hay dos de más de 30 días", () => {
    const ordenados = [...cascos].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
    ordenados.forEach((movimiento, i) => {
      const hasta = ordenados.slice(0, i + 1);
      expect(
        saldoPorDevolver(
          hasta,
          movimiento.sucursalId,
          movimiento.clienteId,
          movimiento.tipo,
        ),
      ).toBeGreaterThanOrEqual(0);
    });
    const viejos = saldosDeCascos(cascos, HOY).filter(
      (s) => s.antiguedad > DIAS_SALDO_VIEJO,
    );
    expect(viejos).toHaveLength(2);
  });
});
