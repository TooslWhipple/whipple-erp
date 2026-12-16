"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCheck } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { useBandeja } from "@/components/layout/use-bandeja";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_SEVERIDAD,
  TONO_SEVERIDAD,
  bloquesDeBandeja,
  rutaDeAutorizacion,
} from "./agregados";
import { Fila, Lista } from "./fila";

/**
 * Mi bandeja: lo que tiene esta persona por atender. Junta las autorizaciones
 * que puede resolver, sus solicitudes pendientes y sus alertas urgentes y de
 * atención; cada fila lleva a su detalle o a su pantalla de origen.
 */
export function PantallaMiBandeja() {
  const { usuario, rol } = useSesion();
  const bandeja = useBandeja();
  const clienteConsultas = useQueryClient();

  if (bandeja.error) {
    return (
      <EstadoError
        error={bandeja.error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }

  const bloques = bloquesDeBandeja({
    autorizaciones: bandeja.autorizaciones,
    alertas: bandeja.alertas,
    usuarioId: usuario?.id ?? "",
    rol,
    esAccesible: bandeja.esAccesible,
  });
  const urgentes = bloques.alertas.filter((a) => a.severidad === "URGENTE").length;
  const vacia =
    bloques.porResolver.length === 0 &&
    bloques.misSolicitudes.length === 0 &&
    bloques.alertas.length === 0;

  return (
    <>
      <PageHeader
        titulo="Mi bandeja"
        conteo={bandeja.contador}
        descripcion="Lo que necesita tu atención: autorizaciones por resolver, tus solicitudes y las alertas de tu operación."
      />

      {bandeja.cargando ? (
        <Skeleton className="h-64 w-full" />
      ) : vacia ? (
        <SectionCard>
          <EmptyState
            icono={CheckCheck}
            titulo="No tienes pendientes"
            descripcion="Cuando haya algo que resolver o vigilar, aparece aquí."
          />
        </SectionCard>
      ) : (
        <>
          <KpiRow>
            {bandeja.conAutorizaciones ? (
              <>
                <KpiCard
                  etiqueta="Por resolver"
                  valor={formatNumero(bloques.porResolver.length)}
                  subtexto="Autorizaciones en tu turno"
                  tono={bloques.porResolver.length > 0 ? "alerta" : "neutro"}
                />
                <KpiCard
                  etiqueta="Mis solicitudes"
                  valor={formatNumero(bloques.misSolicitudes.length)}
                  subtexto="Pendientes de respuesta"
                />
              </>
            ) : null}
            <KpiCard
              etiqueta="Alertas urgentes"
              valor={formatNumero(urgentes)}
              subtexto={`${formatNumero(bloques.alertas.length)} en total`}
              tono={urgentes > 0 ? "peligro" : "neutro"}
            />
          </KpiRow>

          {bandeja.conAutorizaciones ? (
            <>
              <SectionCard titulo="Por resolver" sinPadding>
                {bloques.porResolver.length === 0 ? (
                  <EmptyState
                    icono={CheckCheck}
                    titulo="Nada por resolver"
                    descripcion="Las autorizaciones que te toquen aparecen aquí."
                  />
                ) : (
                  <Lista>
                    {bloques.porResolver.map((autorizacion) => (
                      <Fila
                        key={autorizacion.id}
                        href={rutaDeAutorizacion(autorizacion)}
                        titulo={`${autorizacion.folio} · ${autorizacion.titulo}`}
                        detalle={autorizacion.detalle}
                        chip={<StatusChip tono="ambar" etiqueta="Por resolver" />}
                      />
                    ))}
                  </Lista>
                )}
              </SectionCard>

              <SectionCard titulo="Mis solicitudes" sinPadding>
                {bloques.misSolicitudes.length === 0 ? (
                  <EmptyState
                    icono={CheckCheck}
                    titulo="Sin solicitudes pendientes"
                    descripcion="Lo que pidas autorizar y siga abierto aparece aquí."
                  />
                ) : (
                  <Lista>
                    {bloques.misSolicitudes.map((autorizacion) => (
                      <Fila
                        key={autorizacion.id}
                        href={rutaDeAutorizacion(autorizacion)}
                        titulo={`${autorizacion.folio} · ${autorizacion.titulo}`}
                        detalle={autorizacion.detalle}
                        chip={<StatusChip tono="azul" etiqueta="En espera" />}
                      />
                    ))}
                  </Lista>
                )}
              </SectionCard>
            </>
          ) : null}

          <SectionCard titulo="Alertas" sinPadding>
            {bloques.alertas.length === 0 ? (
              <EmptyState
                icono={CheckCheck}
                titulo="Sin alertas urgentes ni de atención"
                descripcion="Todo en orden por ahora."
              />
            ) : (
              <Lista>
                {bloques.alertas.map((alerta) => (
                  <Fila
                    key={alerta.id}
                    href={alerta.ruta}
                    titulo={alerta.titulo}
                    detalle={`${alerta.detalle} · ${formatFecha(alerta.fecha)}`}
                    chip={
                      <StatusChip
                        tono={TONO_SEVERIDAD[alerta.severidad]}
                        etiqueta={ETIQUETA_SEVERIDAD[alerta.severidad]}
                      />
                    }
                  />
                ))}
              </Lista>
            )}
          </SectionCard>
        </>
      )}
    </>
  );
}
