"use client";

import { MapPin, Store } from "lucide-react";

import { EmptyState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useLista } from "@/nucleo/datos/hooks";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import type { SesionDeCaja } from "../dominio/tipos";
import { useCaja } from "./use-caja";

/** El turno del usuario está en otra sucursal: quien puede cambiar de sucursal vuelve a él. */
export function AvisoTurnoEnOtraSucursal({ turno }: { turno: SesionDeCaja }) {
  const { rol, cambiarSucursal } = useSesion();
  const sucursales = useLista(repoSucursales);
  const nombre =
    sucursales.datos.find((s) => s.id === turno.sucursalId)?.nombre ?? "otra sucursal";
  return (
    <EmptyState
      icono={MapPin}
      titulo={`Tu turno está abierto en ${nombre}`}
      descripcion="Se tiene un solo turno a la vez: vende desde esa sucursal o haz ahí el corte final para abrir otra caja."
      accion={
        rol?.alcance === "GLOBAL" ? (
          <Button onClick={() => cambiarSucursal(turno.sucursalId)}>Ir a {nombre}</Button>
        ) : undefined
      }
    />
  );
}

/** Con «Todas» no hay caja ni almacén: se va a la sucursal del turno o se pide elegir una. */
export function AvisoSinSucursal() {
  const { turnoEnOtraSucursal } = useCaja();
  return turnoEnOtraSucursal ? (
    <AvisoTurnoEnOtraSucursal turno={turnoEnOtraSucursal} />
  ) : (
    <EmptyState
      icono={Store}
      titulo="Elige una sucursal"
      descripcion="La caja y la venta son de una sucursal: elígela en el selector de sucursal."
    />
  );
}
