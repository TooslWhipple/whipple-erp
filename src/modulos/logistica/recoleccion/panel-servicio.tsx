"use client";

import { useState } from "react";

import { CampoFormulario, PanelDetalle, StatusChip, Timeline } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConsulta, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatKilos } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { formatCo2e } from "./agregados";
import type { FilaDeServicio } from "./datos/lectura";
import {
  asignarARutaDeReparto,
  esReasignable,
  estaAbierta,
  etiquetaDeRuta,
  fechaDeAsignacion,
  rutasDeLaFecha,
} from "./datos/rutas";
import { avanzarServicio, iniciarRecoleccion } from "./datos/servicios";
import { DialogoCancelacion } from "./dialogo-cancelacion";
import { DialogoRecoleccion } from "./dialogo-recoleccion";
import { TIPO_DE_RESIDUO } from "./dominio/residuos";
import {
  ETIQUETA_ESTADO_SERVICIO,
  HITOS_DE_TRAZABILIDAD,
  TONO_ESTADO_SERVICIO,
  esCancelable,
  eventosDeTrazabilidad,
  siguienteEstado,
} from "./dominio/trazabilidad";
import type { ServicioDeRecoleccion } from "./dominio/tipos";

const PERMISO_OPERAR = "logistica.recoleccion.operar";
const PERMISO_CANCELAR = "logistica.recoleccion.cancelar";

/** Los residuos programados con su peso, o «por pesar» antes de recolectar. */
function Residuos({ servicio }: { servicio: ServicioDeRecoleccion }) {
  const kgPorTipo = new Map(servicio.partidas.map((p) => [p.tipo, p.kg]));
  const recolectado = servicio.hitos.length > 0;
  return (
    <ul className="space-y-1.5">
      {servicio.tiposDeResiduo.map((tipo) => (
        <li key={tipo} className="flex items-center justify-between gap-3">
          <span className="text-texto-secundario">{TIPO_DE_RESIDUO[tipo].nombre}</span>
          <span className="tabular-nums">
            {recolectado ? formatKilos(kgPorTipo.get(tipo) ?? 0) : "por pesar"}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Elegir la ruta de reparto: «Asignar a ruta» o, si su ruta ya no está abierta, «Reasignar ruta». */
function Asignacion({
  servicio,
  hoy,
}: {
  servicio: ServicioDeRecoleccion;
  hoy: FechaISO;
}) {
  const fecha = fechaDeAsignacion(servicio, hoy);
  const rutas = useConsulta(
    ["logistica.rutas", "abiertas", fecha, servicio.sucursalId],
    () => rutasDeLaFecha(fecha, servicio.sucursalId),
  );
  const [elegida, setElegida] = useState<string | null>(null);
  const asignar = useMutacion({
    ejecutar: (rutaId: string) => asignarARutaDeReparto(servicio.id, rutaId, hoy),
    exito: (asignado) => `Se asignó ${asignado.folio} a la ruta.`,
  });
  const reasigna = servicio.estado === "ASIGNADO";
  const opciones = rutas.datos ?? [];
  const items = Object.fromEntries(opciones.map((r) => [r.id, etiquetaDeRuta(r)]));
  const idCampo = `asignar-ruta-${servicio.id}`;

  if (rutas.error) {
    return (
      <p className="text-peligro">
        No se pudieron cargar las rutas: {rutas.error.message}
      </p>
    );
  }
  if (rutas.cargando) {
    return <p className="text-texto-secundario">Cargando las rutas de reparto…</p>;
  }
  if (opciones.length === 0) {
    return (
      <p className="text-texto-secundario">
        No hay rutas de reparto programadas ni en curso el {formatFecha(fecha)}.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <CampoFormulario
          etiqueta={`Ruta de reparto del ${formatFecha(fecha)}`}
          htmlFor={idCampo}
        >
          <Select
            items={items}
            value={elegida}
            onValueChange={(valor) => setElegida(valor ?? null)}
          >
            <SelectTrigger id={idCampo} className="w-full">
              <SelectValue placeholder="Elige la ruta" />
            </SelectTrigger>
            <SelectContent>
              {opciones.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {etiquetaDeRuta(r)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CampoFormulario>
      </div>
      <Button
        disabled={elegida === null || asignar.pendiente}
        onClick={() => {
          if (elegida !== null) void asignar.ejecutar(elegida);
        }}
      >
        {reasigna ? "Reasignar ruta" : "Asignar a ruta"}
      </Button>
    </div>
  );
}

function TextoDeRuta({ fila }: { fila: FilaDeServicio }) {
  const { servicio, ruta } = fila;
  if (!servicio.rutaId)
    return <p className="text-texto-secundario">Sin ruta registrada</p>;
  if (!ruta)
    return <p className="text-texto-secundario">La ruta ya no está disponible.</p>;
  return (
    <p>
      {etiquetaDeRuta(ruta)} · {formatFecha(ruta.fecha)}
      {servicio.estado === "ASIGNADO" && !estaAbierta(ruta) ? (
        <span className="block text-texto-secundario">
          La ruta ya no está abierta: reasigna el servicio.
        </span>
      ) : null}
    </p>
  );
}

/**
 * Detalle de un servicio (paso 11): residuos y pesos, ruta, trazabilidad y las
 * acciones de su estado, según `logistica.recoleccion.operar` y `.cancelar`.
 */
export function PanelServicio({
  fila,
  hoy,
  onCerrar,
}: {
  fila: FilaDeServicio | undefined;
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const puedeOperar = usePermiso(PERMISO_OPERAR);
  const puedeCancelar = usePermiso(PERMISO_CANCELAR);
  const [dialogo, setDialogo] = useState<"recoleccion" | "cancelacion" | null>(null);
  const iniciar = useMutacion({
    ejecutar: (entrada: { servicioId: string; rutaAbierta: boolean }) =>
      iniciarRecoleccion(entrada.servicioId, entrada.rutaAbierta),
    exito: (servicio) => `${servicio.folio}: servicio en camino.`,
  });
  const avanzar = useMutacion({
    ejecutar: (servicioId: string) => avanzarServicio(servicioId),
    exito: (servicio) =>
      `${servicio.folio}: ${ETIQUETA_ESTADO_SERVICIO[servicio.estado]}.`,
  });

  if (!fila) {
    return (
      <PanelDetalle
        abierto={false}
        onCerrar={onCerrar}
        titulo="Servicio"
        secciones={[]}
      />
    );
  }
  const { servicio, ruta } = fila;
  /* Solo se avanza a mano de «Recolectado» en adelante; antes, cada paso tiene su acción. */
  const avanzarA = HITOS_DE_TRAZABILIDAD.includes(servicio.estado)
    ? siguienteEstado(servicio.estado)
    : undefined;
  const eventos = eventosDeTrazabilidad(servicio);
  const pendiente = iniciar.pendiente || avanzar.pendiente;

  const acciones = (
    <>
      {puedeCancelar && esCancelable(servicio.estado) ? (
        <Button variant="destructive" onClick={() => setDialogo("cancelacion")}>
          Cancelar
        </Button>
      ) : null}
      {puedeOperar && servicio.estado === "ASIGNADO" && estaAbierta(ruta) ? (
        <Button
          disabled={pendiente}
          onClick={() =>
            void iniciar.ejecutar({
              servicioId: servicio.id,
              rutaAbierta: estaAbierta(ruta),
            })
          }
        >
          Iniciar recolección
        </Button>
      ) : null}
      {puedeOperar && servicio.estado === "EN_CAMINO" ? (
        <Button onClick={() => setDialogo("recoleccion")}>Registrar recolección</Button>
      ) : null}
      {puedeOperar && avanzarA !== undefined ? (
        <Button disabled={pendiente} onClick={() => void avanzar.ejecutar(servicio.id)}>
          Avanzar a «{ETIQUETA_ESTADO_SERVICIO[avanzarA]}»
        </Button>
      ) : null}
    </>
  );

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={servicio.folio}
        subtitulo={`Programado para el ${formatFecha(servicio.fecha)}`}
        estado={
          <StatusChip
            tono={TONO_ESTADO_SERVICIO[servicio.estado]}
            etiqueta={ETIQUETA_ESTADO_SERVICIO[servicio.estado]}
          />
        }
        secciones={[
          {
            titulo: "Residuos",
            contenido: (
              <div className="space-y-2">
                <Residuos servicio={servicio} />
                {fila.kg > 0 ? (
                  <p className="text-texto-secundario">
                    Total {formatKilos(fila.kg)} · {formatCo2e(fila.co2eKg)}
                  </p>
                ) : null}
              </div>
            ),
          },
          {
            titulo: "Ruta",
            contenido: (
              <div className="space-y-3">
                <TextoDeRuta fila={fila} />
                {puedeOperar && esReasignable(servicio, ruta, hoy) ? (
                  <Asignacion servicio={servicio} hoy={hoy} />
                ) : null}
              </div>
            ),
          },
          {
            titulo: "Trazabilidad",
            contenido:
              eventos.length > 0 ? (
                <Timeline eventos={eventos} />
              ) : (
                <p className="text-texto-secundario">
                  Los hitos empiezan al registrar la recolección.
                </p>
              ),
          },
          ...(servicio.notas ? [{ titulo: "Notas", contenido: servicio.notas }] : []),
          ...(servicio.motivoDeCancelacion
            ? [
                {
                  titulo: "Motivo de cancelación",
                  contenido: servicio.motivoDeCancelacion,
                },
              ]
            : []),
        ]}
        acciones={acciones}
      />
      <DialogoRecoleccion
        servicio={servicio}
        abierto={dialogo === "recoleccion"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "recoleccion" : null)}
      />
      <DialogoCancelacion
        servicio={servicio}
        abierto={dialogo === "cancelacion"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "cancelacion" : null)}
      />
    </>
  );
}
