"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Forklift } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { repoActivos, repoTiposDeEquipo } from "../datos/repositorios";
import { ETIQUETA_ESTATUS_ACTIVO, TONO_ESTATUS_ACTIVO } from "../dominio/activos";
import {
  ETIQUETA_MODO_RENTA,
  MODOS_RENTA,
  equiposPorEstatus,
  type Armado,
  type ModoRenta,
} from "../dominio/armables";
import type { TipoDeEquipo } from "../dominio/tipos";
import { tiposDeRenta, vistaDeRenta } from "./agregados";

/** Nombres de las piezas que limitan, o «varía por zona». */
function textoLimita(tipo: TipoDeEquipo, limita: readonly string[] | "VARIA"): string {
  if (limita === "VARIA") return "varía por zona";
  return tipo.componentes
    .filter((c) => limita.includes(c.clave))
    .map((c) => c.nombre)
    .join(", ");
}

/** Lo armable de una zona (o del total): armables, piezas sueltas, lo que limita y cada pieza. */
function DetalleArmado({
  tipo,
  armado,
  limita,
}: {
  tipo: TipoDeEquipo;
  armado: Armado;
  limita: readonly string[] | "VARIA";
}) {
  const mayor = Math.max(1, ...armado.piezas.map((p) => p.disponibles));
  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold text-texto tabular-nums">
          {formatNumero(armado.armables)}
        </span>
        <span className="text-sm text-texto-secundario">armables</span>
      </div>
      <p className="text-sm text-texto-secundario">
        {formatNumero(armado.sueltas)} piezas sueltas
        {armado.piezas.some((p) => p.disponibles > 0)
          ? ` · limita: ${textoLimita(tipo, limita)}`
          : null}
      </p>
      <ul className="space-y-2">
        {armado.piezas.map((pieza) => (
          <li key={pieza.clave} className="space-y-1">
            <div className="flex justify-between text-xs text-texto-secundario">
              <span>{pieza.nombre}</span>
              <span className="tabular-nums">
                {formatNumero(pieza.disponibles)} · {formatNumero(pieza.sueltas)} sueltas
              </span>
            </div>
            <BarraProgreso
              valor={pieza.disponibles / mayor}
              tono={
                limita !== "VARIA" && limita.includes(pieza.clave) ? "ambar" : "marca"
              }
              etiqueta={`${pieza.nombre} disponibles`}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Conteo de equipos completos de una tarjeta. */
function Conteo({ equipos, modo }: { equipos: number; modo: ModoRenta }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-2xl font-semibold text-texto tabular-nums">
        {formatNumero(equipos)}
      </span>
      <span className="text-sm text-texto-secundario">
        {modo === "ARMABLES" ? "disponibles" : ETIQUETA_MODO_RENTA[modo].toLowerCase()}
      </span>
    </div>
  );
}

/**
 * Inventario de equipos en renta (captura `p05-1`, decisión 14): equipos por
 * estatus con su porcentaje, y por tipo y zona cuántos se arman con el
 * inventario de piezas, listos y certificados, operando o en mantenimiento.
 */
export function PantallaEquiposEnRenta() {
  const clienteConsultas = useQueryClient();
  const activos = useLista(repoActivos);
  const tipos = useLista(repoTiposDeEquipo);
  const hoy = hoyReal();
  const [modo, setModo] = useState<ModoRenta>("ARMABLES");
  const [tipoElegido, setTipoElegido] = useState<string | undefined>(undefined);

  const error = activos.error ?? tipos.error;
  const cargando = activos.cargando || tipos.cargando;
  const ordenados = tiposDeRenta(tipos.datos);
  const tipoClave = ordenados.some((t) => t.clave === tipoElegido)
    ? tipoElegido
    : ordenados[0]?.clave;
  const vista =
    !cargando && tipoClave
      ? vistaDeRenta(tipos.datos, activos.datos, tipoClave, modo, hoy)
      : undefined;
  const porEstatus = equiposPorEstatus(activos.datos);

  return (
    <>
      <PageHeader
        titulo="Equipos en renta"
        descripcion="Armable no significa listo para usar: un equipo armado con piezas del inventario todavía necesita revisión y certificación."
      />
      <KpiRow>
        {porEstatus.map((fila) => (
          <KpiCard
            key={fila.estatus}
            etiqueta={ETIQUETA_ESTATUS_ACTIVO[fila.estatus]}
            valor={formatNumero(fila.equipos)}
            subtexto={`${formatPorcentaje(fila.fraccion, 0)} de los equipos`}
            cargando={cargando}
          />
        ))}
      </KpiRow>
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <SegmentedControl
            etiqueta="Qué contar"
            opciones={MODOS_RENTA.map((m) => ({
              valor: m,
              etiqueta: ETIQUETA_MODO_RENTA[m],
            }))}
            valor={modo}
            onChange={setModo}
          />
          {ordenados.length > 0 ? (
            <PillsFiltro<string>
              etiqueta="Tipo de equipo"
              valor={tipoClave ?? ""}
              onChange={setTipoElegido}
              opciones={ordenados.map((t) => ({ valor: t.clave, etiqueta: t.nombre }))}
            />
          ) : null}
          {!vista || vista.zonas.length === 0 ? (
            <EmptyState
              icono={Forklift}
              titulo="Sin equipos en la sucursal"
              descripcion="Aquí se ven los equipos y piezas por zona, y cuántos se arman con el inventario."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {vista.zonas.map((zona) => (
                <SectionCard key={zona.zona} titulo={zona.zona}>
                  {zona.armado ? (
                    <DetalleArmado
                      tipo={vista.tipo}
                      armado={zona.armado}
                      limita={zona.armado.limita}
                    />
                  ) : (
                    <Conteo equipos={zona.equipos} modo={modo} />
                  )}
                </SectionCard>
              ))}
              <SectionCard
                titulo="Total"
                extra={
                  <StatusChip
                    tono={TONO_ESTATUS_ACTIVO.DISPONIBLE}
                    etiqueta={vista.tipo.nombre}
                  />
                }
              >
                {vista.total.armado ? (
                  <DetalleArmado
                    tipo={vista.tipo}
                    armado={vista.total.armado}
                    limita={vista.total.armado.limitaTotal}
                  />
                ) : (
                  <Conteo equipos={vista.total.equipos} modo={modo} />
                )}
              </SectionCard>
            </div>
          )}
        </div>
      )}
    </>
  );
}
