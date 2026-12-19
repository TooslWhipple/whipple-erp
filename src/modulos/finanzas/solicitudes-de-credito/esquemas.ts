import { z } from "zod";

import { esRfcValido } from "@/nucleo/rfc";

import type { SolicitudDeCredito, TipoSolicitud } from "../dominio/solicitudes-credito";
import type { EntradaSolicitud } from "../datos/servicios-solicitudes";

/**
 * Captura de una solicitud de crédito. El borrador se guarda aunque falten
 * datos (se exigen al enviar a revisión), pero el RFC, si se escribe, debe
 * tener forma válida y una ampliación exige su cliente.
 */
export const esquemaSolicitud = z
  .object({
    tipo: z.enum(["NUEVO", "AMPLIACION"]),
    clienteId: z.string(),
    nombre: z.string().trim().min(1, "Escribe el nombre del solicitante."),
    rfc: z
      .string()
      .trim()
      .refine(
        (rfc) => rfc === "" || esRfcValido(rfc),
        "El RFC no tiene un formato válido.",
      ),
    telefono: z.string().trim(),
    correo: z
      .string()
      .trim()
      .pipe(
        z.union([
          z.literal(""),
          z.email("Escribe un correo válido, por ejemplo nombre@empresa.com."),
        ]),
      ),
    domicilio: z.string().trim(),
    ventasMensuales: z
      .number({ error: "Escribe las ventas mensuales estimadas." })
      .min(0, "Las ventas no pueden ser negativas."),
  })
  .refine((valores) => valores.tipo === "NUEVO" || valores.clienteId !== "", {
    message: "Elige el cliente de la ampliación.",
    path: ["clienteId"],
  });

export type SolicitudFormulario = z.input<typeof esquemaSolicitud>;

export function solicitudVacia(tipo: TipoSolicitud = "NUEVO"): SolicitudFormulario {
  return {
    tipo,
    clienteId: "",
    nombre: "",
    rfc: "",
    telefono: "",
    correo: "",
    domicilio: "",
    ventasMensuales: Number.NaN,
  };
}

export function formularioDeSolicitud(
  solicitud: SolicitudDeCredito,
): SolicitudFormulario {
  return {
    tipo: solicitud.tipo,
    clienteId: solicitud.clienteId ?? "",
    nombre: solicitud.nombre,
    rfc: solicitud.rfc,
    telefono: solicitud.telefono ?? "",
    correo: solicitud.correo ?? "",
    domicilio: solicitud.domicilio ?? "",
    ventasMensuales: solicitud.ventasMensuales,
  };
}

export function entradaDeSolicitud(
  valores: SolicitudFormulario,
  id: string | undefined,
): EntradaSolicitud {
  return {
    ...(id ? { id } : {}),
    tipo: valores.tipo,
    nombre: valores.nombre,
    rfc: valores.rfc,
    telefono: valores.telefono,
    correo: valores.correo,
    domicilio: valores.domicilio,
    ventasMensuales: Number.isFinite(valores.ventasMensuales)
      ? valores.ventasMensuales
      : 0,
    ...(valores.tipo === "AMPLIACION" ? { clienteId: valores.clienteId } : {}),
  };
}

/** Aceptar: el monto aprobado, que el servicio valida contra los límites. */
export const esquemaAceptar = z.object({
  monto: z
    .number({ error: "Escribe el monto aprobado." })
    .positive("El monto debe ser mayor que cero."),
});

export type AceptarFormulario = z.input<typeof esquemaAceptar>;

/** Rechazar: el motivo es obligatorio. */
export const esquemaRechazar = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, "Escribe el motivo del rechazo.")
    .max(300, "Usa hasta 300 caracteres."),
});

export type RechazarFormulario = z.input<typeof esquemaRechazar>;
