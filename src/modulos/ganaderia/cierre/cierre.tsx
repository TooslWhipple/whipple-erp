"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { EstadoError, PageHeader, SegmentedControl } from "@/components/shared";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";

import {
  repoCiclos,
  repoConsumos,
  repoCorrales,
  repoListasDePrecio,
  repoPesajes,
  repoProveedoresDeGanado,
} from "../datos/repositorios";
import { VistaHistorico } from "./historico";
import { VistaPorCerrar, type DatosDeCierre } from "./por-cerrar";

type Vista = "por-cerrar" | "historico";

const VISTAS: readonly { valor: Vista; etiqueta: string }[] = [
  { valor: "por-cerrar", etiqueta: "Por cerrar" },
  { valor: "historico", etiqueta: "Histórico" },
];

/**
 * Cierre de ciclo (pasos 5 y 6 del sub-plan 19b, captura p25-3): los ciclos
 * por cerrar con su checklist de seis puntos (un punto rojo impide cerrar y
 * uno ámbar pide comentario) y el histórico de los cerrados.
 */
export function PantallaCierre() {
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const ciclos = useLista(repoCiclos);
  const corrales = useLista(repoCorrales);
  const pesajes = useLista(repoPesajes);
  const consumos = useLista(repoConsumos);
  const listas = useLista(repoListasDePrecio);
  const proveedores = useLista(repoProveedoresDeGanado);
  const [vista, setVista] = useState<Vista>("por-cerrar");

  const todas = [ciclos, corrales, pesajes, consumos, listas, proveedores];
  const cargando = todas.some((lista) => lista.cargando);
  const error = todas.find((lista) => lista.error)?.error ?? null;
  const listo = !cargando && error === null;

  const datos: DatosDeCierre = {
    ciclos: ciclos.datos,
    corrales: corrales.datos,
    pesajes: pesajes.datos,
    consumos: consumos.datos,
    listas: listas.datos,
  };

  return (
    <>
      <PageHeader
        titulo="Cierre de ciclo"
        descripcion="Checklist de pre-cierre para cerrar cada ciclo sin pendientes: un punto rojo impide cerrar y uno ámbar pide comentario."
        acciones={
          <SegmentedControl
            etiqueta="Vista del cierre"
            opciones={VISTAS}
            valor={vista}
            onChange={setVista}
          />
        }
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : vista === "por-cerrar" ? (
        <VistaPorCerrar datos={datos} listo={listo} hoy={hoy} />
      ) : (
        <VistaHistorico datos={datos} proveedores={proveedores.datos} listo={listo} />
      )}
    </>
  );
}
