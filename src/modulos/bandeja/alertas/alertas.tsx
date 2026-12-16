"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellOff, CheckCheck } from "lucide-react";

import { useBandeja } from "@/components/layout/use-bandeja";
import {
  BarraFiltros,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { MODULOS } from "@/modulos/registro";
import { apagarRegla, prenderRegla } from "@/nucleo/alertas";
import type { Alerta, SeveridadAlerta } from "@/nucleo/alertas/tipos";
import { RAIZ_CONSULTAS, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { ETIQUETA_SEVERIDAD, TONO_SEVERIDAD } from "../mi-bandeja/agregados";
import {
  agruparPorRegla,
  filtrarAlertas,
  indicadoresPorSeveridad,
  modulosConAlertas,
  reglasApagadasDe,
} from "./agregados";
import { Fila, Lista } from "../mi-bandeja/fila";

const TODOS = "todos";

type FiltroModulo = IdModulo | typeof TODOS;

function nombreDeModulo(id: IdModulo): string {
  return MODULOS.find((modulo) => modulo.id === id)?.nombre ?? id;
}

/**
 * Alertas: lo que va mal o va a ir mal, agrupado por regla, con filtros por
 * módulo y severidad. Quien puede configurar apaga o prende cada regla.
 */
export function PantallaAlertas() {
  const bandeja = useBandeja();
  const clienteConsultas = useQueryClient();
  const puedeConfigurar = usePermiso("bandeja.alertas.configurar");
  const [modulo, setModulo] = useState<FiltroModulo>(TODOS);
  const [severidad, setSeveridad] = useState<SeveridadAlerta | undefined>(undefined);

  const apagar = useMutacion({
    ejecutar: (alerta: Pick<Alerta, "regla" | "etiquetaRegla" | "modulo">) =>
      apagarRegla(alerta),
    exito: (fila) => `Regla «${fila.etiquetaRegla}» apagada.`,
  });
  const prender = useMutacion({
    ejecutar: async (regla: { regla: string; etiquetaRegla: string }) => {
      await prenderRegla(regla.regla);
      return regla;
    },
    exito: (regla) => `Regla «${regla.etiquetaRegla}» prendida.`,
  });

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

  const moduloFiltro = modulo === TODOS ? undefined : modulo;
  const delModulo = filtrarAlertas(bandeja.alertas, { modulo: moduloFiltro });
  const visibles = filtrarAlertas(delModulo, { severidad });
  const grupos = agruparPorRegla(visibles);
  const indicadores = indicadoresPorSeveridad(delModulo);
  const apagadas = reglasApagadasDe(bandeja.reglasApagadas, moduloFiltro);
  const hayFiltros = modulo !== TODOS || severidad !== undefined;

  function alternarSeveridad(valor: SeveridadAlerta) {
    setSeveridad(severidad === valor ? undefined : valor);
  }

  return (
    <>
      <PageHeader
        titulo="Alertas"
        conteo={bandeja.alertas.length}
        descripcion="Las cuentas, obras, cotizaciones y obligaciones que necesitan atención, agrupadas por regla."
      />

      <KpiRow>
        {(["URGENTE", "ATENCION", "INFO"] as const).map((valor) => (
          <KpiCard
            key={valor}
            etiqueta={ETIQUETA_SEVERIDAD[valor]}
            valor={formatNumero(indicadores[valor])}
            tono={valor === "URGENTE" && indicadores[valor] > 0 ? "peligro" : "neutro"}
            cargando={bandeja.cargando}
            onClick={() => alternarSeveridad(valor)}
            activo={severidad === valor}
          />
        ))}
      </KpiRow>

      <BarraFiltros
        onLimpiar={
          hayFiltros
            ? () => {
                setModulo(TODOS);
                setSeveridad(undefined);
              }
            : undefined
        }
      >
        <PillsFiltro<FiltroModulo>
          etiqueta="Módulo"
          valor={modulo}
          onChange={setModulo}
          opciones={[
            { valor: TODOS, etiqueta: "Todos", conteo: bandeja.alertas.length },
            ...modulosConAlertas(bandeja.alertas).map((id) => ({
              valor: id,
              etiqueta: nombreDeModulo(id),
              conteo: bandeja.alertas.filter((alerta) => alerta.modulo === id).length,
            })),
          ]}
        />
      </BarraFiltros>

      {bandeja.cargando ? (
        <Skeleton className="h-64 w-full" />
      ) : grupos.length === 0 ? (
        <SectionCard>
          <EmptyState
            icono={CheckCheck}
            titulo={
              hayFiltros ? "Sin alertas con estos filtros" : "Sin alertas por ahora"
            }
            descripcion={
              hayFiltros
                ? "Quita un filtro para ver las demás."
                : "Cuando una regla detecte algo, aparece aquí."
            }
          />
        </SectionCard>
      ) : (
        grupos.map((grupo) => (
          <SectionCard
            key={grupo.regla}
            sinPadding
            titulo={
              <span className="flex items-center gap-2">
                {grupo.etiquetaRegla}
                <span className="text-sm font-normal text-texto-secundario tabular-nums">
                  {formatNumero(grupo.casos.length)}{" "}
                  {grupo.casos.length === 1 ? "caso" : "casos"}
                </span>
              </span>
            }
            extra={
              puedeConfigurar ? (
                <label className="flex items-center gap-2 text-xs text-texto-secundario">
                  Prendida
                  <Switch
                    checked
                    disabled={apagar.pendiente}
                    aria-label={`Apagar la regla ${grupo.etiquetaRegla}`}
                    onCheckedChange={() =>
                      void apagar.ejecutar({
                        regla: grupo.regla,
                        etiquetaRegla: grupo.etiquetaRegla,
                        modulo: grupo.modulo,
                      })
                    }
                  />
                </label>
              ) : null
            }
          >
            <Lista>
              {grupo.casos.map((alerta) => (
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
          </SectionCard>
        ))
      )}

      {apagadas.length > 0 ? (
        <SectionCard titulo="Reglas apagadas" sinPadding>
          <ul className="divide-y divide-borde">
            {apagadas.map((regla) => (
              <li
                key={regla.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm text-texto">
                  <BellOff aria-hidden className="size-4 shrink-0 text-texto-terciario" />
                  <span className="truncate">{regla.etiquetaRegla}</span>
                  <span className="text-xs text-texto-secundario">
                    {nombreDeModulo(regla.modulo)}
                  </span>
                </span>
                {puedeConfigurar ? (
                  <label className="flex items-center gap-2 text-xs text-texto-secundario">
                    Apagada
                    <Switch
                      checked={false}
                      disabled={prender.pendiente}
                      aria-label={`Prender la regla ${regla.etiquetaRegla}`}
                      onCheckedChange={() => void prender.ejecutar(regla)}
                    />
                  </label>
                ) : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </>
  );
}
