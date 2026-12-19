"use client";

import Link from "next/link";
import { Fingerprint } from "lucide-react";

import { EmptyState, SectionCard, StatusChip } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_FUENTE,
  type CruceDeIdentidad,
  type RegistroDeFuente,
} from "../../identidad/dominio/coincidencia";

/** Un registro de una fuente vinculado al cliente y el motivo del vínculo. */
export interface FuenteVinculada {
  registro: RegistroDeFuente;
  motivo: string;
}

/**
 * Registros de las fuentes (simuladas) vinculados al cliente y los cruces
 * por revisar en que aparece; la cola se abre con el permiso de identidad.
 */
export function PestanaFuentes({
  vinculadas,
  cruces,
  clienteId,
}: {
  vinculadas: readonly FuenteVinculada[];
  cruces: readonly CruceDeIdentidad[];
  clienteId: string;
}) {
  const verIdentidad = usePermiso("catalogos.identidad.ver");
  const delCliente = cruces.filter((cruce) =>
    cruce.candidatos.some((c) => c.clienteId === clienteId),
  );

  return (
    <div className="flex flex-col gap-4">
      {delCliente.length > 0 ? (
        <SectionCard
          titulo="Cruces por revisar"
          extra={
            verIdentidad ? (
              <Link
                href="/catalogos/identidad"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Revisar en Identidad de clientes
              </Link>
            ) : null
          }
        >
          <ul className="space-y-2 text-sm">
            {delCliente.map((cruce) => {
              const candidato = cruce.candidatos.find((c) => c.clienteId === clienteId);
              return (
                <li key={cruce.registro.id} className="flex flex-wrap items-center gap-2">
                  <StatusChip
                    tono={cruce.fuerte ? "rojo" : "ambar"}
                    etiqueta={`${candidato?.puntaje ?? cruce.puntaje} puntos`}
                  />
                  <span className="font-medium">{cruce.registro.nombre}</span>
                  <span className="text-texto-secundario">
                    {ETIQUETA_FUENTE[cruce.registro.fuente]} ·{" "}
                    {candidato?.motivos.join(", ")}
                  </span>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      ) : null}
      {vinculadas.length === 0 ? (
        <EmptyState
          icono={Fingerprint}
          titulo="Sin registros vinculados"
          descripcion="Ninguna fuente (CRM, facturación o WhatsApp) está vinculada aún a este cliente."
        />
      ) : (
        <SectionCard titulo="Registros vinculados" sinPadding>
          <ul className="divide-y divide-borde text-sm">
            {vinculadas.map(({ registro, motivo }) => (
              <li
                key={registro.id}
                className="grid gap-1 px-4 py-3 sm:grid-cols-[120px_1fr]"
              >
                <StatusChip tono="azul" etiqueta={ETIQUETA_FUENTE[registro.fuente]} />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium">{registro.nombre}</p>
                  <p className="text-texto-secundario">
                    {[registro.rfc, registro.telefono, registro.correo]
                      .filter(Boolean)
                      .join(" · ") || "Sin RFC ni contacto"}
                  </p>
                  <p className="text-xs text-texto-terciario">{motivo}</p>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
