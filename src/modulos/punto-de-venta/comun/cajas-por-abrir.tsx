"use client";

import { useMemo } from "react";
import { Wallet } from "lucide-react";

import { EmptyState } from "@/components/shared";
import { useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoCajas } from "../datos/repositorios";
import { AperturaDeCaja } from "./apertura-de-caja";
import { AvisoTurnoEnOtraSucursal } from "./avisos-de-sucursal";
import { useCaja } from "./use-caja";

/**
 * Sin turno abierto no se vende: aquí mismo se abre la caja, con su fondo y
 * paridad, en la pantalla de Caja, el mostrador y la venta rápida. Quien tiene
 * una caja asignada ve solo la suya.
 */
export function CajasPorAbrir() {
  const { usuario } = useSesion();
  const { sesiones, turnoEnOtraSucursal } = useCaja();
  const cajas = useLista(repoCajas);
  const usuarios = useLista(repoUsuarios);
  const nombres = useMemo(
    () => new Map(usuarios.datos.map((u) => [u.id, u.nombre])),
    [usuarios.datos],
  );

  if (!usuario || cajas.cargando || usuarios.cargando) return null;
  if (turnoEnOtraSucursal) {
    return <AvisoTurnoEnOtraSucursal turno={turnoEnOtraSucursal} />;
  }
  if (cajas.datos.length === 0) {
    return (
      <EmptyState
        icono={Wallet}
        titulo="La sucursal no tiene cajas"
        descripcion="Da de alta una caja para empezar a vender."
      />
    );
  }
  const propia = cajas.datos.find((c) => c.usuarioId === usuario.id);
  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-texto-secundario">
        Abre tu caja con su fondo inicial y la paridad del día para empezar a vender.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {(propia ? [propia] : cajas.datos).map((caja) => (
          <AperturaDeCaja
            key={caja.id}
            caja={caja}
            sesiones={sesiones}
            usuarioId={usuario.id}
            nombreDe={(id) => nombres.get(id) ?? id}
            hoy={hoy()}
          />
        ))}
      </div>
    </section>
  );
}
