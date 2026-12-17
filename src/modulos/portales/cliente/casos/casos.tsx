"use client";

import { useState } from "react";
import { Headset, Plus } from "lucide-react";

import { EmptyState, SoloConPermiso, StatusChip, Timeline } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  ETIQUETA_ESTATUS_DE_CASO,
  ETIQUETA_TIPO_DE_CASO,
  TONO_ESTATUS_DE_CASO,
} from "@/modulos/inmuebles";
import { formatCantidad, formatMomento, haceCuanto } from "@/nucleo/formato";

import {
  MarcoDelPortalCliente,
  SolucionApagada,
  TarjetaDelPortal,
} from "../comun/piezas";
import { usePortalCliente } from "../comun/use-portal-cliente";
import { DialogoCaso } from "./dialogo-caso";
import { localesReportables } from "./esquemas";

/**
 * Mis casos (decisiones 14, 22 y 23): los casos del cliente con su estatus,
 * su calificación y sus hitos con fecha, sin textos internos de atención, y
 * «Reportar un caso» de uno de sus locales. Los casos de oficina quedan fuera.
 */
export function CasosDelCliente() {
  const portal = usePortalCliente();
  const [reportando, setReportando] = useState(false);
  return (
    <MarcoDelPortalCliente
      portal={portal}
      titulo="Mis casos"
      descripcion="Tus reportes de servicio y su avance."
    >
      {(datos) => {
        if (!portal.opciones.casos) {
          return (
            <SolucionApagada soluciones={["erp-de-plazas"]} que="Tus casos de servicio" />
          );
        }
        const locales = localesReportables(datos.inmuebles);
        const lugarDe = new Map(locales.map((local) => [local.localId, local.lugar]));
        return (
          <>
            {locales.length > 0 ? (
              <SoloConPermiso permiso="portales.cliente-casos.crear">
                <Button className="w-full" onClick={() => setReportando(true)}>
                  <Plus aria-hidden />
                  Reportar un caso
                </Button>
              </SoloConPermiso>
            ) : (
              <p className="rounded-md bg-superficie-hundida p-2 text-xs text-texto-secundario">
                Los casos se reportan sobre un local rentado. Para tu oficina, avisa en la
                recepción de tu sede.
              </p>
            )}
            {datos.casos.length === 0 ? (
              <EmptyState
                icono={Headset}
                titulo="No tienes casos"
                descripcion="Cuando reportes algo, aquí verás su avance."
              />
            ) : (
              <ul className="space-y-2">
                {datos.casos.map((caso) => (
                  <li key={caso.id}>
                    <TarjetaDelPortal className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {ETIQUETA_TIPO_DE_CASO[caso.tipo]}
                          </span>
                          <span className="font-mono text-xs text-texto-secundario">
                            {caso.folio}
                          </span>
                          {caso.localId && lugarDe.has(caso.localId) ? (
                            <span className="block text-xs text-texto-secundario">
                              {lugarDe.get(caso.localId)}
                            </span>
                          ) : null}
                        </span>
                        <StatusChip
                          tono={TONO_ESTATUS_DE_CASO[caso.estatus]}
                          etiqueta={ETIQUETA_ESTATUS_DE_CASO[caso.estatus]}
                        />
                      </div>
                      <Timeline
                        eventos={caso.hitos.map((hito) => ({
                          id: `${caso.id}-${hito.estatus}`,
                          titulo: ETIQUETA_ESTATUS_DE_CASO[hito.estatus],
                          fecha: hito.fecha.slice(0, 10),
                          detalle: `${formatMomento(hito.fecha)} · ${haceCuanto(hito.fecha)}`,
                          tono: TONO_ESTATUS_DE_CASO[hito.estatus],
                        }))}
                      />
                      {caso.calificacion !== undefined ? (
                        <p className="text-xs text-texto-secundario">
                          {`Tu calificación: ${formatCantidad(caso.calificacion, "estrella", "estrellas")} de 5`}
                        </p>
                      ) : null}
                    </TarjetaDelPortal>
                  </li>
                ))}
              </ul>
            )}
            {reportando ? (
              <DialogoCaso
                onCerrar={() => setReportando(false)}
                clienteId={datos.cliente.id}
                locales={locales}
              />
            ) : null}
          </>
        );
      }}
    </MarcoDelPortalCliente>
  );
}
