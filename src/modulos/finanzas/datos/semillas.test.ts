import { describe, expect, it } from "vitest";

import { semillaClientes } from "@/modulos/catalogos";
import { semillaProyectos } from "@/modulos/proyectos";
import { TASA_IVA, redondearCentavos } from "@/nucleo/dinero";
import { inicioDeMes, mesDe, sumarDias, sumarMeses } from "@/nucleo/fechas";
import { semillaUsuarios } from "@/nucleo/sesion/semilla";

import { saldosDiarios } from "../dominio/bancos";
import { estadoDeCuenta } from "../dominio/cuentas";
import {
  semillaCuentasBancarias,
  semillaCuentasPorCobrar,
  semillaCuentasPorPagar,
  semillaFacturasSat,
  semillaMovimientosBancarios,
  semillaPagos,
  semillaSeguimientos,
} from "./semillas";

const HOY = "2026-12-07";
const cobrar = semillaCuentasPorCobrar(HOY);
const pagar = semillaCuentasPorPagar(HOY);
const pagos = semillaPagos(HOY);
const bancos = semillaCuentasBancarias(HOY);
const movimientos = semillaMovimientosBancarios(HOY);
const facturas = semillaFacturasSat(HOY);
const seguimientos = semillaSeguimientos(HOY);

describe("semillas de finanzas", () => {
  it("la misma fecha da las mismas filas", () => {
    expect(semillaCuentasPorCobrar(HOY)).toEqual(cobrar);
    expect(semillaCuentasPorPagar(HOY)).toEqual(pagar);
    expect(semillaPagos(HOY)).toEqual(pagos);
    expect(semillaMovimientosBancarios(HOY)).toEqual(movimientos);
    expect(semillaFacturasSat(HOY)).toEqual(facturas);
    // Otra fecha intercalada no altera lo que da la primera.
    semillaCuentasPorCobrar("2027-03-15");
    expect(semillaCuentasPorCobrar(HOY)).toEqual(cobrar);
  });

  it("trae los tamaños de la decisión 10 y ninguna colección pasa de 300 filas", () => {
    expect(cobrar).toHaveLength(120);
    expect(pagar).toHaveLength(140);
    expect(seguimientos).toHaveLength(25);
    expect(bancos).toHaveLength(4);
    expect(facturas).toHaveLength(18);
    for (const coleccion of [
      cobrar,
      pagar,
      pagos,
      bancos,
      movimientos,
      facturas,
      seguimientos,
    ]) {
      expect(coleccion.length).toBeLessThanOrEqual(300);
    }
    expect(pagos.length).toBeLessThanOrEqual(280);
    expect(movimientos.filter((m) => m.pagoId === undefined)).toHaveLength(15);
  });

  it("siembra al menos 60 ventas de los últimos cuatro meses con el origenId del contrato", () => {
    const ventas = cobrar.filter((c) => c.origen === "FACTURA_VENTA");
    expect(ventas.length).toBeGreaterThanOrEqual(60);
    const limite = sumarMeses(HOY, -4);
    for (const cuenta of ventas) {
      expect(cuenta.fechaEmision >= limite && cuenta.fechaEmision <= HOY).toBe(true);
      expect(cuenta.origenId).toBe(`fac-${cuenta.id}`);
      expect(cuenta.moneda).toBe("MXN");
      expect(cuenta.proyectoId).toBeUndefined();
      expect(cuenta.folio).toMatch(/^A-\d{4}-\d{4}$/);
    }
  });

  it("siembra al menos 30 cuentas de órdenes de compra con el origenId del contrato", () => {
    const ordenes = pagar.filter((c) => c.origen === "ORDEN_COMPRA");
    expect(ordenes.length).toBeGreaterThanOrEqual(30);
    for (const cuenta of ordenes) {
      expect(cuenta.origenId).toBe(`oc-${cuenta.id}`);
      expect(cuenta.moneda).toBe("MXN");
      expect(cuenta.clasificacion).toBe("MATERIALES");
      expect(cuenta.iva).toBe(redondearCentavos(cuenta.subtotal * TASA_IVA));
      expect(cuenta.folio).toMatch(/^FP-\d{4}-\d{4}$/);
    }
  });

  it("las canceladas son manuales y no tienen pagos", () => {
    for (const cuentas of [cobrar, pagar]) {
      const canceladas = cuentas.filter((c) => c.cancelada);
      expect(canceladas).toHaveLength(3);
      for (const cuenta of canceladas) {
        expect(cuenta.origen).toBe("MANUAL");
        expect(pagos.some((p) => p.cuentaId === cuenta.id)).toBe(false);
      }
    }
  });

  it("ningún folio A- se repite entre sucursales y son consecutivos por año", () => {
    const folios = cobrar.filter((c) => c.folio.startsWith("A-")).map((c) => c.folio);
    expect(new Set(folios).size).toBe(folios.length);
    const porAnio = new Map<string, number[]>();
    for (const folio of folios) {
      const [, anio, numero] = folio.split("-");
      porAnio.set(anio, [...(porAnio.get(anio) ?? []), Number(numero)]);
    }
    for (const numeros of porAnio.values()) {
      expect([...numeros].sort((a, b) => a - b)).toEqual(numeros.map((_, i) => i + 1));
    }
  });

  it("cada venta está en la sucursal del vendedor de su cliente y lleva IVA de 16%", () => {
    const clientes = new Map(semillaClientes(HOY).map((c) => [c.id, c]));
    const usuarios = new Map(semillaUsuarios(HOY).map((u) => [u.id, u]));
    for (const cuenta of cobrar.filter((c) => c.origen === "FACTURA_VENTA")) {
      const vendedorId = clientes.get(cuenta.clienteId)?.vendedorId;
      expect(vendedorId).toBeDefined();
      expect(cuenta.sucursalId).toBe(usuarios.get(vendedorId ?? "")?.sucursalId);
      expect(cuenta.iva).toBe(redondearCentavos(cuenta.subtotal * TASA_IVA));
    }
  });

  it("una cuenta ligada a un proyecto lleva su sucursal, su cliente y una categoría de su clasificación", () => {
    const proyectos = new Map(semillaProyectos(HOY).map((p) => [p.id, p]));
    const ligadasCobrar = cobrar.filter((c) => c.proyectoId !== undefined);
    const ligadasPagar = pagar.filter((c) => c.proyectoId !== undefined);
    expect(ligadasCobrar).toHaveLength(40);
    expect(ligadasPagar).toHaveLength(70);
    for (const cuenta of ligadasCobrar) {
      const proyecto = proyectos.get(cuenta.proyectoId ?? "");
      expect(cuenta.sucursalId).toBe(proyecto?.sucursalId);
      expect(cuenta.clienteId).toBe(proyecto?.clienteId);
    }
    for (const cuenta of ligadasPagar) {
      expect(cuenta.sucursalId).toBe(proyectos.get(cuenta.proyectoId ?? "")?.sucursalId);
      expect(cuenta.clasificacion).toBeDefined();
    }
  });

  it("cada pago con banco usa uno de su sucursal y moneda y tiene exactamente un movimiento igual", () => {
    const cuentas = new Map([...cobrar, ...pagar].map((c) => [c.id, c]));
    const conBanco = pagos.filter((p) => p.cuentaBancariaId !== undefined);
    expect(conBanco.length).toBeGreaterThan(100);
    for (const pago of conBanco) {
      const banco = bancos.find((b) => b.id === pago.cuentaBancariaId);
      const cuenta = cuentas.get(pago.cuentaId);
      expect(banco?.activa).toBe(true);
      expect(banco?.sucursalId).toBe(pago.sucursalId);
      expect(banco?.moneda).toBe(cuenta?.moneda);
      const propios = movimientos.filter((m) => m.pagoId === pago.id);
      expect(propios).toHaveLength(1);
      expect(propios[0]).toMatchObject({
        monto: pago.monto,
        fecha: pago.fecha,
        tipo: pago.tipo === "COBRO" ? "INGRESO" : "EGRESO",
        cuentaBancariaId: pago.cuentaBancariaId,
      });
    }
    expect(movimientos.filter((m) => m.pagoId !== undefined)).toHaveLength(
      conBanco.length,
    );
  });

  it("a los proveedores se les paga desde el banco, nunca en efectivo", () => {
    const aProveedores = pagos.filter((p) => p.tipo === "PAGO");
    expect(aProveedores.length).toBeGreaterThan(0);
    for (const pago of aProveedores) {
      expect(pago.metodo).not.toBe("EFECTIVO");
      expect(pago.cuentaBancariaId).toBeDefined();
    }
  });

  it("ningún movimiento bancario manual cae en el mes en curso", () => {
    for (const fecha of [HOY, "2026-12-02", "2026-12-17", "2026-12-30", "2027-01-03"]) {
      const manuales = semillaMovimientosBancarios(fecha).filter(
        (m) => m.pagoId === undefined,
      );
      expect(manuales).toHaveLength(15);
      expect(manuales.every((m) => mesDe(m.fecha) < mesDe(fecha))).toBe(true);
    }
  });

  it("cada factura registrada enlaza a una cuenta del buzón con su UUID y su id", () => {
    const registradas = facturas.filter((f) => f.estado === "REGISTRADA");
    expect(registradas).toHaveLength(6);
    expect(facturas.filter((f) => f.estado === "NUEVA")).toHaveLength(10);
    expect(facturas.filter((f) => f.estado === "DESCARTADA")).toHaveLength(2);
    const cuentas = [...cobrar, ...pagar];
    for (const factura of registradas) {
      const cuenta = cuentas.find((c) => c.id === factura.cuentaId);
      expect(cuenta).toMatchObject({
        origen: "BUZON_SAT",
        uuidFiscal: factura.uuid,
        origenId: factura.id,
        folio: factura.folio,
        total: factura.total,
      });
    }
    expect(cuentas.filter((c) => c.origen === "BUZON_SAT")).toHaveLength(6);
  });

  it("ningún saldo diario de una cuenta bancaria es negativo", () => {
    for (const banco of bancos) {
      const propios = movimientos.filter((m) => m.cuentaBancariaId === banco.id);
      expect(propios.every((m) => m.fecha > banco.fechaSaldoInicial)).toBe(true);
      const dias = saldosDiarios(banco, movimientos, banco.fechaSaldoInicial, HOY);
      expect(dias.every((dia) => dia.saldo >= 0)).toBe(true);
    }
    for (const sucursalId of ["suc-001", "suc-002"]) {
      expect(
        bancos.some((b) => b.sucursalId === sucursalId && b.moneda === "MXN" && b.activa),
      ).toBe(true);
    }
    expect(bancos.some((b) => b.moneda === "USD")).toBe(true);
  });

  it("la mezcla de estados es realista y casi todo va en pesos", () => {
    for (const cuentas of [cobrar, pagar]) {
      const vigentes = cuentas.filter((c) => !c.cancelada);
      const conteo = (estado: string) =>
        vigentes.filter((c) => estadoDeCuenta(c, HOY) === estado).length /
        vigentes.length;
      expect(conteo("PAGADA")).toBeGreaterThan(0.35);
      expect(conteo("PARCIAL")).toBeGreaterThan(0.1);
      expect(conteo("PENDIENTE")).toBeGreaterThan(0.1);
      expect(conteo("VENCIDA")).toBeGreaterThan(0.1);
      const usd = cuentas.filter((c) => c.moneda === "USD").length / cuentas.length;
      expect(usd).toBeGreaterThan(0);
      expect(usd).toBeLessThanOrEqual(0.06);
    }
  });

  it("los seguimientos van sobre cuentas por cobrar vigentes con saldo", () => {
    for (const seguimiento of seguimientos) {
      const cuenta = cobrar.find((c) => c.id === seguimiento.cuentaId);
      expect(cuenta?.cancelada).toBe(false);
      expect(cuenta?.sucursalId).toBe(seguimiento.sucursalId);
      expect(seguimiento.creadoEn.slice(0, 10) <= HOY).toBe(true);
    }
  });

  it("se arma con cualquier fecha de siembra, también al cruzar de año", () => {
    for (let dias = 0; dias < 365; dias += 23) {
      const fecha = sumarDias("2027-01-02", dias);
      expect(semillaFacturasSat(fecha)).toHaveLength(18);
      expect(semillaCuentasPorCobrar(fecha)).toHaveLength(120);
    }
  });
});

describe("CFDI del Buzón SAT en el mes en curso (sub-plan 09 del catálogo 88)", () => {
  for (const fecha of [
    "2026-12-02",
    "2026-12-07",
    "2026-12-15",
    "2026-12-17",
    "2026-12-30",
    "2027-01-03",
  ]) {
    it(`${fecha}: al menos 3 cuentas del buzón de la Matriz se emitieron este mes`, () => {
      const delBuzon = [
        ...semillaCuentasPorCobrar(fecha),
        ...semillaCuentasPorPagar(fecha),
      ].filter((cuenta) => cuenta.origen === "BUZON_SAT");
      const delMes = delBuzon.filter(
        (cuenta) =>
          cuenta.sucursalId === "suc-001" &&
          cuenta.moneda === "MXN" &&
          !cuenta.cancelada &&
          cuenta.fechaEmision >= inicioDeMes(fecha) &&
          cuenta.fechaEmision <= fecha,
      );
      expect(delMes.length).toBeGreaterThanOrEqual(3);
      const porId = new Map(
        semillaFacturasSat(fecha).map((factura) => [factura.id, factura]),
      );
      const abonos = semillaPagos(fecha);
      for (const cuenta of delBuzon) {
        const factura = porId.get(cuenta.origenId ?? "");
        // La factura no es posterior a su sincronización, ni esta al registro, ni el registro a hoy.
        expect(factura && factura.fecha <= factura.creadoEn.slice(0, 10)).toBe(true);
        expect(factura && factura.creadoEn <= cuenta.creadoEn).toBe(true);
        expect(cuenta.creadoEn.slice(0, 10) <= fecha).toBe(true);
        expect(
          !cuenta.fechaVencimiento || cuenta.fechaVencimiento >= cuenta.fechaEmision,
        ).toBe(true);
        for (const abono of abonos.filter((pago) => pago.cuentaId === cuenta.id)) {
          expect(abono.fecha >= cuenta.fechaEmision, abono.id).toBe(true);
        }
      }
    });
  }
});
