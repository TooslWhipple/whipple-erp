import { describe, expect, it } from "vitest";

import { semillaProveedores } from "@/modulos/catalogos";
import { semillaOrdenesCompra } from "@/modulos/compras";
import { IDS_SUCURSALES_DEMO } from "@/nucleo/sesion/semilla";

import {
  bajaAlFinalizar,
  danoAbierto,
  errorDeTransicion,
  estadoDeCargo,
  exigeProveedor,
} from "../dominio/danos";
import { existenciaDe } from "../dominio/existencias";
import { PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL, PROVEEDOR_DEL_PORTAL } from "./demo";
import { semillaMovimientos } from "./semillas";
import { PROVEEDORES_CON_ORDENES_SEMBRADAS, semillaDanos } from "./semillas-danos";

const HOY = "2026-12-15";
const danos = semillaDanos(HOY);
const movimientos = semillaMovimientos(HOY);

describe("semilla de mercancía dañada", () => {
  it("siembra de 30 a 50 daños deterministas en los cuatro estatus y las dos sucursales", () => {
    expect(semillaDanos(HOY)).toEqual(danos);
    expect(danos.length).toBeGreaterThanOrEqual(30);
    expect(danos.length).toBeLessThanOrEqual(50);
    expect(danos.length).toBeLessThanOrEqual(300);
    expect(new Set(danos.map((d) => d.estatus))).toEqual(
      new Set(["POR_REALIZAR", "REALIZANDO", "FINALIZADA", "CANCELADA"]),
    );
    expect(new Set(danos.map((d) => d.sucursalId))).toEqual(new Set(IDS_SUCURSALES_DEMO));
    expect(new Set(danos.map((d) => d.folio)).size).toBe(danos.length);
    for (const dano of danos) {
      expect(dano.folio).toMatch(/^DAN-\d{4}-\d{4}$/);
      expect(dano.adjuntos).toEqual([]);
      expect(Number.isInteger(dano.cantidad) && dano.cantidad > 0).toBe(true);
    }
  });

  it("cada daño cumple las reglas de transición: proveedor, evaluación, motivo y cierre", () => {
    for (const dano of danos) {
      if (exigeProveedor(dano.disposicion)) expect(dano.proveedorId).toBeDefined();
      if (dano.estatus === "REALIZANDO" || dano.estatus === "FINALIZADA") {
        // Que haya podido pasar de por realizar a realizando.
        expect(
          errorDeTransicion({ ...dano, estatus: "POR_REALIZAR" }, "REALIZANDO"),
        ).toBeNull();
      }
      if (dano.estatus === "CANCELADA") {
        expect(dano.cargoDescontadoEn).toBeUndefined();
        expect(dano.motivoCancelacion).toBeTruthy();
        expect(estadoDeCargo(dano)).toBe("SIN_CARGO");
      }
      if (danoAbierto(dano)) {
        expect(dano.cerradoEn).toBeUndefined();
      } else {
        expect(dano.cerradoEn && dano.cerradoEn > dano.creadoEn).toBe(true);
      }
      expect(dano.creadoEn.slice(0, 10)).toBe(dano.fecha);
      expect(dano.creadoEn).toMatch(/T\d{2}:\d{2}/);
      if (dano.cargoDescontadoEn) {
        expect(estadoDeCargo(dano)).toBe("DESCONTADO");
        expect(
          dano.cargoDescontadoEn >= dano.fecha && dano.cargoDescontadoEn <= HOY,
        ).toBe(true);
      }
    }
  });

  it("ningún finalizado es devolución ni liquidación (no hay baja sembrada en el kárdex)", () => {
    for (const dano of danos.filter((d) => d.estatus === "FINALIZADA")) {
      expect(bajaAlFinalizar(dano)).toBe(false);
    }
  });

  it("las piezas de los daños abiertos de devolución o liquidación caben en la existencia de su almacén", () => {
    const abiertos = danos.filter((d) => danoAbierto(d) && bajaAlFinalizar(d));
    expect(abiertos.length).toBeGreaterThan(0);
    for (const dano of abiertos) {
      const comprometidas = abiertos
        .filter((d) => d.productoId === dano.productoId && d.almacenId === dano.almacenId)
        .reduce((suma, d) => suma + d.cantidad, 0);
      expect(comprometidas).toBeLessThanOrEqual(
        existenciaDe(movimientos, dano.productoId, dano.almacenId).cantidad,
      );
    }
  });

  it("los proveedores son no contratistas, unos ocho, todos con órdenes sembradas", () => {
    const proveedores = semillaProveedores(HOY);
    const conOrdenes = new Set(semillaOrdenesCompra(HOY).map((o) => o.proveedorId));
    const usados = new Set(danos.flatMap((d) => (d.proveedorId ? [d.proveedorId] : [])));
    expect(usados.size).toBeGreaterThanOrEqual(6);
    expect(usados.size).toBeLessThanOrEqual(10);
    for (const id of [...usados, ...PROVEEDORES_CON_ORDENES_SEMBRADAS]) {
      const proveedor = proveedores.find((p) => p.id === id);
      expect(proveedor?.esContratista, id).toBe(false);
      expect(conOrdenes.has(id), id).toBe(true);
    }
  });

  it("el proveedor del portal tiene al menos 3 daños de sus productos en las dos sucursales, uno pendiente y uno descontado", () => {
    const delPortal = danos.filter((d) => d.proveedorId === PROVEEDOR_DEL_PORTAL);
    expect(delPortal.length).toBeGreaterThanOrEqual(3);
    for (const dano of delPortal) {
      expect(PRODUCTOS_DEL_PROVEEDOR_DEL_PORTAL).toContain(dano.productoId);
    }
    expect(new Set(delPortal.map((d) => d.sucursalId))).toEqual(
      new Set(IDS_SUCURSALES_DEMO),
    );
    const estados = delPortal.map(estadoDeCargo);
    expect(estados).toContain("PENDIENTE");
    expect(estados).toContain("DESCONTADO");
    const proveedor = semillaProveedores(HOY).find((p) => p.id === PROVEEDOR_DEL_PORTAL);
    expect(proveedor?.esContratista).toBe(false);
    expect(proveedor?.partidasObra).toEqual([]);
  });

  it("trae daños por realizar de más de 7 y de más de 30 días para la alerta", () => {
    const porRealizar = danos.filter((d) => d.estatus === "POR_REALIZAR");
    expect(porRealizar.some((d) => d.fecha < "2026-12-08")).toBe(true);
    expect(porRealizar.some((d) => d.fecha < "2026-11-15")).toBe(true);
  });
});
