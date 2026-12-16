import { describe, expect, it } from "vitest";

import {
  faltantesParaEnviar,
  type EstadoSolicitud,
  type SolicitudDeCredito,
} from "../dominio/solicitudes-credito";
import {
  conteoPorPestanaSolicitud,
  filtrarSolicitudes,
  kpisSolicitudes,
} from "./agregados";

function solicitud(
  id: string,
  estado: EstadoSolicitud,
  nombre: string,
  cambios: Partial<SolicitudDeCredito> = {},
): SolicitudDeCredito {
  return {
    id,
    sucursalId: "suc-001",
    folio: `SC-2026-${id}`,
    tipo: "NUEVO",
    estado,
    nombre,
    rfc: "FES120315AB1",
    telefono: "8112345678",
    domicilio: "Monterrey",
    ventasMensuales: 50_000,
    creadoEn: `2026-12-${id}T09:00:00`,
    actualizadoEn: `2026-12-${id}T09:00:00`,
    ...cambios,
  };
}

const SOLICITUDES = [
  solicitud("01", "BORRADOR", "Ferretería La Escuadra", { telefono: undefined }),
  solicitud("02", "PENDIENTE", "Materiales Atlas"),
  solicitud("03", "ACEPTADA", "Acabados Finos", { montoAprobado: 100_000 }),
  solicitud("04", "RECHAZADA", "Obras del Bajío"),
  solicitud("05", "PENDIENTE", "Distribuidora Cumbres"),
];

describe("agregados de solicitudes de crédito", () => {
  it("cada pestaña trae las suyas y Todas incluye los borradores", () => {
    const ids = (pestana: Parameters<typeof filtrarSolicitudes>[1]) =>
      filtrarSolicitudes(SOLICITUDES, pestana, "").map((s) => s.id);
    expect(ids("TODAS")).toEqual(["05", "04", "03", "02", "01"]);
    expect(ids("PENDIENTES")).toEqual(["05", "02"]);
    expect(ids("ACEPTADAS")).toEqual(["03"]);
    expect(ids("RECHAZADAS")).toEqual(["04"]);
    expect(conteoPorPestanaSolicitud(SOLICITUDES, "")).toEqual({
      TODAS: 5,
      PENDIENTES: 2,
      ACEPTADAS: 1,
      RECHAZADAS: 1,
    });
  });

  it("la búsqueda por nombre o folio recorta", () => {
    expect(
      filtrarSolicitudes(SOLICITUDES, "TODAS", "ferreteria").map((s) => s.id),
    ).toEqual(["01"]);
    expect(
      filtrarSolicitudes(SOLICITUDES, "TODAS", "SC-2026-03").map((s) => s.id),
    ).toEqual(["03"]);
  });

  it("la solicitud sin teléfono lista Teléfono entre sus faltantes", () => {
    expect(faltantesParaEnviar(SOLICITUDES[0])).toContain("Teléfono");
  });

  it("los indicadores cuentan por estado y suman lo aprobado", () => {
    expect(kpisSolicitudes(SOLICITUDES)).toEqual({
      pendientes: 2,
      borradores: 1,
      aceptadas: 1,
      montoAprobado: 100_000,
    });
  });
});
