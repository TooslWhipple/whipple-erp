"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Share2 } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  InsigniaDemostracion,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  PageHeader,
  SectionCard,
  SegmentedControl,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal, hoy as hoyReal } from "@/nucleo/fechas";
import { formatCantidad, formatFechaLarga, formatNumero } from "@/nucleo/formato";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  repoApartados,
  repoContratosDeOficina,
  repoEspacios,
  repoReservasDeSala,
  repoSedesDeEspacios,
  repoTarifas,
} from "../datos/repositorios";
import {
  apartadoVigenteDe,
  clientesConOficinaEnSede,
  contratoVigenteDeOficina,
  tarifaDe,
} from "../dominio/oficinas";
import type { SedeDeEspacios } from "../dominio/tipos";
import { espaciosDelLink, linkDelPlano, planoDelPiso } from "./agregados";
import { PanelEspacio } from "./panel-espacio";
import { LeyendaDelPlano, PlanoSvg, estadoDelLugar } from "./plano-svg";

const MOTIVO_SIN_SUCURSAL = "Elige una sucursal para operar el plano.";

/** «Compartir plano»: el link de demostración para prospectos y cuántos espacios lleva. */
function DialogoCompartir({
  abierto,
  onAbiertoChange,
  sede,
  incluidos,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  sede: SedeDeEspacios;
  incluidos: number;
}) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartir plano</DialogTitle>
          <DialogDescription>
            {`El link para prospectos de ${sede.nombre} incluye ${formatCantidad(incluidos, "espacio", "espacios")} con la casilla «En el link para prospectos».`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <InsigniaDemostracion />
          <div className="grid gap-1.5">
            <Label htmlFor="plano-link">Link para prospectos</Label>
            <Input
              id="plano-link"
              readOnly
              value={linkDelPlano(sede)}
              onFocus={(evento) => evento.currentTarget.select()}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Plano de disponibilidad (sub-plan 12b, captura p29-1; decisiones 2, 3, 5 y
 * 8): por sede y piso, las oficinas libres, apartadas y rentadas y las salas
 * con sus huecos del día; el resumen se cuenta del propio plano. Desde el
 * panel de un espacio se aparta una oficina o se reserva una sala.
 */
export function PantallaPlanoDeEspacios() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const sedes = useLista(repoSedesDeEspacios);
  const espacios = useLista(repoEspacios);
  const tarifas = useLista(repoTarifas);
  const contratos = useLista(repoContratosDeOficina);
  const apartados = useLista(repoApartados);
  const reservas = useLista(repoReservasDeSala);
  const clientes = useLista(repoClientes);
  const consultas = [sedes, espacios, tarifas, contratos, apartados, reservas, clientes];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const [sedeElegidaId, setSedeElegidaId] = useState<string | undefined>(undefined);
  const [pisoElegidoId, setPisoElegidoId] = useState<string | undefined>(undefined);
  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(null);
  const [compartir, setCompartir] = useState(false);

  const hoy = hoyReal();
  const ahora = ahoraReal();
  const sede = sedes.datos.find((s) => s.id === sedeElegidaId) ?? sedes.datos[0];
  const piso = sede?.pisos.find((p) => p.id === pisoElegidoId) ?? sede?.pisos[0];
  const nombreDe = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const nombreDeCliente = (id: string) => nombreDe.get(id) ?? id;

  const plano =
    piso && !cargando
      ? planoDelPiso({
          piso,
          espacios: espacios.datos,
          contratos: contratos.datos,
          apartados: apartados.datos,
          reservas: reservas.datos,
          hoy,
          ahora,
        })
      : undefined;
  const seleccionado = plano?.lugares.find((l) => l.espacio.id === seleccionadoId);
  const titulares = sede
    ? [...clientesConOficinaEnSede(contratos.datos, espacios.datos, sede.id, hoy)].map(
        (id) => ({ valor: id, etiqueta: nombreDeCliente(id) }),
      )
    : [];
  const motivoSinSucursal = sucursalActivaId === null ? MOTIVO_SIN_SUCURSAL : undefined;

  const reintentar = () =>
    void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] });

  function elegirSede(id: string) {
    setSedeElegidaId(id);
    setPisoElegidoId(undefined);
    setSeleccionadoId(null);
  }

  return (
    <>
      <PageHeader
        titulo="Plano de disponibilidad"
        descripcion={`${formatFechaLarga(hoy)} · ${ahora.slice(11, 16)} h`}
        acciones={
          sede ? (
            <Button variant="outline" onClick={() => setCompartir(true)}>
              <Share2 aria-hidden />
              Compartir plano
            </Button>
          ) : null
        }
      />
      {error ? (
        <EstadoError error={error} onReintentar={reintentar} />
      ) : cargando ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : !sede || !piso || !plano ? (
        <EmptyState
          icono={Building2}
          titulo="No hay sedes de espacios en esta sucursal"
          descripcion="Cambia de sucursal para ver el plano de otra sede."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            {sedes.datos.length > 1 ? (
              <div className="w-full sm:w-72">
                <ListaDesplegable
                  id="plano-sede"
                  etiqueta="Sede"
                  opciones={sedes.datos.map((s) => ({
                    valor: s.id,
                    etiqueta: `${s.nombre} · ${s.ciudad}`,
                  }))}
                  valor={sede.id}
                  onChange={elegirSede}
                />
              </div>
            ) : (
              <p className="text-sm font-medium text-texto">{`${sede.nombre} · ${sede.ciudad}`}</p>
            )}
            <SegmentedControl
              etiqueta="Piso"
              opciones={sede.pisos.map((p) => ({ valor: p.id, etiqueta: p.nombre }))}
              valor={piso.id}
              onChange={(id) => {
                setPisoElegidoId(id);
                setSeleccionadoId(null);
              }}
            />
          </div>
          <KpiRow>
            <KpiCard
              etiqueta="Oficinas libres"
              valor={formatNumero(plano.resumen.libres)}
              tono="positivo"
            />
            <KpiCard
              etiqueta="Apartadas"
              valor={formatNumero(plano.resumen.apartadas)}
              tono={plano.resumen.apartadas > 0 ? "alerta" : "neutro"}
            />
            <KpiCard etiqueta="Rentadas" valor={formatNumero(plano.resumen.rentadas)} />
            <KpiCard
              etiqueta="Salas de juntas"
              valor={formatNumero(plano.resumen.salas)}
            />
          </KpiRow>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
            <SectionCard
              titulo={`${sede.nombre} · ${piso.nombre}`}
              extra={<LeyendaDelPlano />}
            >
              {plano.lugares.length === 0 ? (
                <EmptyState
                  icono={Building2}
                  titulo="Este piso no tiene espacios publicados"
                  descripcion="Publica una oficina o una sala con la casilla «Visible en disponibilidad» para verla aquí."
                />
              ) : (
                <PlanoSvg
                  plano={plano}
                  nombrePiso={`${sede.nombre}, ${piso.nombre}`}
                  seleccionadoId={seleccionadoId}
                  onSeleccionar={setSeleccionadoId}
                />
              )}
            </SectionCard>
            <SectionCard titulo="Espacios del piso" sinPadding>
              <ul className="divide-y divide-borde">
                {plano.lugares.map((lugar) => {
                  const { tono, etiqueta } = estadoDelLugar(lugar);
                  return (
                    <li key={lugar.espacio.id}>
                      <button
                        type="button"
                        onClick={() => setSeleccionadoId(lugar.espacio.id)}
                        className={cn(
                          "flex w-full min-w-0 flex-col items-start gap-1 px-4 py-2.5 text-left text-sm transition-colors hover:bg-superficie-hundida focus-visible:bg-superficie-hundida focus-visible:outline-none",
                          lugar.espacio.id === seleccionadoId && "bg-superficie-hundida",
                        )}
                      >
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="truncate font-medium text-texto">
                            {lugar.espacio.nombre}
                          </span>
                          <StatusChip tono={tono} etiqueta={etiqueta} />
                        </span>
                        {lugar.tipo === "SALA" ? (
                          <span className="text-xs text-texto-secundario">
                            {lugar.franjas}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </SectionCard>
          </div>
          <DialogoCompartir
            abierto={compartir}
            onAbiertoChange={setCompartir}
            sede={sede}
            incluidos={espaciosDelLink(espacios.datos, sede.id).length}
          />
        </div>
      )}
      <PanelEspacio
        lugar={seleccionado}
        onCerrar={() => setSeleccionadoId(null)}
        ubicacion={sede && piso ? `${sede.nombre} · ${piso.nombre}` : ""}
        tarifa={
          seleccionado
            ? tarifaDe(
                tarifas.datos,
                seleccionado.espacio.sedeId,
                seleccionado.espacio.tipo,
              )
            : undefined
        }
        contrato={
          seleccionado
            ? contratoVigenteDeOficina(seleccionado.espacio.id, contratos.datos, hoy)
            : undefined
        }
        apartado={
          seleccionado
            ? apartadoVigenteDe(seleccionado.espacio.id, apartados.datos, ahora)
            : undefined
        }
        nombreDeCliente={nombreDeCliente}
        reservas={reservas.datos}
        titulares={titulares}
        hoy={hoy}
        ahora={ahora}
        motivoSinSucursal={motivoSinSucursal}
      />
    </>
  );
}
