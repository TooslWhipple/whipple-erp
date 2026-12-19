import { beforeEach, describe, expect, it } from "vitest";

import { repoClientes, type Cliente } from "@/modulos/catalogos";
import { prepararDatosDePrueba } from "@/nucleo/datos/pruebas";

import { simularValidacion } from "../dominio/solicitudes-credito";
import { repoLineasDeCredito, repoSolicitudesDeCredito } from "./repositorios-credito";
import {
  aceptarSolicitud,
  enviarARevision,
  guardarLinea,
  guardarSolicitud,
  reactivarLinea,
  rechazarSolicitud,
  suspenderLinea,
} from "./servicios-solicitudes";

/** Un cliente activo cuyo RFC da un score aprobatorio en la validación simulada. */
async function clienteAprobable(): Promise<Cliente> {
  const cliente = (await repoClientes.listarTodas()).find(
    (c) => c.activo && simularValidacion(c.rfc).score >= 500,
  );
  if (!cliente) throw new Error("No hay cliente aprobable en la semilla");
  return cliente;
}

const PROSPECTO = {
  tipo: "NUEVO" as const,
  nombre: "Herrajes del Golfo, S.A. de C.V.",
  rfc: "HGO200114PL7",
  telefono: "8331204455",
  correo: "compras@herrajesgolfo.mx",
  domicilio: "Av. Hidalgo 900, Tampico, Tamps.",
  ventasMensuales: 80_000,
};

describe("servicios de solicitudes y líneas de crédito", () => {
  beforeEach(() => prepararDatosDePrueba());

  it("aceptar una ampliación de 160 000 deja la línea del cliente y su plazo", async () => {
    const cliente = await clienteAprobable();
    const borrador = await guardarSolicitud({
      tipo: "AMPLIACION",
      clienteId: cliente.id,
      nombre: cliente.nombre,
      rfc: cliente.rfc,
      telefono: "8112345678",
      domicilio: "Av. Juárez 100, Monterrey",
      ventasMensuales: 80_000,
    });
    expect(borrador.folio).toMatch(/^SC-2026-\d{4}$/);
    const enviada = await enviarARevision(borrador.id);
    expect(enviada.estado).toBe("PENDIENTE");
    expect(enviada.lineaSugerida).toBeGreaterThan(0);
    const aceptada = await aceptarSolicitud(enviada.id, 160_000);
    expect(aceptada.estado).toBe("ACEPTADA");
    const linea = (await repoLineasDeCredito.listarTodas()).find(
      (l) => l.clienteId === cliente.id,
    );
    expect(linea).toMatchObject({ limite: 160_000, solicitudId: aceptada.id });
    expect((await repoClientes.obtener(cliente.id))?.diasCredito).toBe(
      enviada.plazoSugerido,
    );
    await expect(aceptarSolicitud(enviada.id, 160_000)).rejects.toThrow(
      "Solo se acepta una solicitud pendiente",
    );
  });

  it("aceptar una solicitud nueva crea el cliente y su línea", async () => {
    const enviada = await enviarARevision((await guardarSolicitud(PROSPECTO)).id);
    // Score simulado de 665 para este RFC: 1.5 veces las ventas, a 30 días.
    expect(enviada).toMatchObject({ lineaSugerida: 120_000, plazoSugerido: 30 });
    const aceptada = await aceptarSolicitud(enviada.id, 100_000);
    const cliente = await repoClientes.obtener(aceptada.clienteId ?? "");
    expect(cliente).toMatchObject({ rfc: PROSPECTO.rfc, activo: true });
    expect(
      (await repoLineasDeCredito.listarTodas()).find((l) => l.clienteId === cliente?.id)
        ?.limite,
    ).toBe(100_000);
  });

  it("con el RFC de un cliente existente no se da de alta", async () => {
    const existente = await clienteAprobable();
    const enviada = await enviarARevision(
      (await guardarSolicitud({ ...PROSPECTO, rfc: existente.rfc })).id,
    );
    await repoSolicitudesDeCredito.actualizar(enviada.id, { lineaSugerida: 80_000 });
    await expect(aceptarSolicitud(enviada.id, 80_000)).rejects.toThrow(
      "Ya hay un cliente",
    );
  });

  it("rechazar sin motivo falla; aceptar una de score 480 falla", async () => {
    const enviada = await enviarARevision((await guardarSolicitud(PROSPECTO)).id);
    await expect(rechazarSolicitud(enviada.id, "  ")).rejects.toThrow("motivo");
    await repoSolicitudesDeCredito.actualizar(enviada.id, {
      validacion: { ...simularValidacion(PROSPECTO.rfc), score: 480 },
      lineaSugerida: 0,
      plazoSugerido: 0,
    });
    await expect(aceptarSolicitud(enviada.id, 50_000)).rejects.toThrow(
      "recomienda rechazar",
    );
    expect((await rechazarSolicitud(enviada.id, "Score bajo")).estado).toBe("RECHAZADA");
  });

  it("una solicitud incompleta no se envía y dice qué falta", async () => {
    const borrador = await guardarSolicitud({ ...PROSPECTO, telefono: "" });
    await expect(enviarARevision(borrador.id)).rejects.toThrow("Teléfono");
  });

  it("un monto fuera de límites no se acepta", async () => {
    const enviada = await enviarARevision((await guardarSolicitud(PROSPECTO)).id);
    await repoSolicitudesDeCredito.actualizar(enviada.id, { lineaSugerida: 80_000 });
    await expect(aceptarSolicitud(enviada.id, 5_000)).rejects.toThrow("al menos");
  });

  it("suspender una línea la deja suspendida y reactivarla la regresa", async () => {
    const cliente = await clienteAprobable();
    const linea = await guardarLinea({
      clienteId: cliente.id,
      limite: 50_000,
      plazoDias: 30,
    });
    expect((await suspenderLinea(linea.id)).estado).toBe("SUSPENDIDA");
    expect((await reactivarLinea(linea.id)).estado).toBe("ACTIVA");
  });
});
