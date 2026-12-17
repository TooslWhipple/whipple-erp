"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  CampoFormulario,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { rutaDeOrden } from "@/modulos/mantenimiento";
import { useMutacion } from "@/nucleo/datos/hooks";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { solucionDe } from "@/nucleo/modulos/soluciones";
import { formatMomento, haceCuanto } from "@/nucleo/formato";
import type { MomentoISO } from "@/nucleo/tipos";

import {
  ETIQUETA_CANAL_DE_CASO,
  ETIQUETA_ESTADO_DE_META,
  ETIQUETA_ESTATUS_DE_CASO,
  ETIQUETA_PRIORIDAD_DE_CASO,
  ETIQUETA_TIPO_DE_CASO,
  TONO_ESTADO_DE_META,
  TONO_ESTATUS_DE_CASO,
  casoAbierto,
  errorDeTransicion,
  estadoDeMeta,
  puedeEscalar,
} from "../dominio/casos";
import type { CasoDeServicio } from "../dominio/tipos";
import {
  cerrarCaso,
  escalarAMantenimiento,
  resolverCaso,
  responderCaso,
} from "../datos/servicios-casos";
import { esquemaRespuesta, type RespuestaFormulario } from "./esquemas";

const PERMISO_ATENDER = "inmuebles.casos.atender";
const CALIFICACIONES = ["1", "2", "3", "4", "5"] as const;
const ITEMS_CALIFICACION: Record<string, string> = Object.fromEntries(
  CALIFICACIONES.map((valor) => [valor, `${valor} de 5`]),
);
const MOTIVO_SIN_MANTENIMIENTO = `Prende la solución «${solucionDe("mantenimiento-de-equipo").nombre}» para escalar a mantenimiento.`;

/** Nombres que el panel muestra en lugar de ids, ya resueltos por la pantalla. */
export interface NombresDeCaso {
  locatario: string;
  ubicacion: string;
  /** Folio de la orden a la que se escaló, si se encontró. */
  folioOrden?: string;
  /** Folio de la cuenta de una aclaración de factura, si se encontró. */
  folioCuenta?: string;
  usuarios: ReadonlyMap<string, string>;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 py-1">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Responder({ caso }: { caso: CasoDeServicio }) {
  const form = useForm<RespuestaFormulario>({
    resolver: zodResolver(esquemaRespuesta),
    defaultValues: { texto: "" },
  });
  const { errors } = form.formState;
  const responder = useMutacion({
    ejecutar: (valores: RespuestaFormulario) => responderCaso(caso.id, valores.texto),
    exito: (actualizado) => `Respuesta registrada en ${actualizado.folio}.`,
  });
  async function enviar(valores: RespuestaFormulario) {
    const resultado = await responder.ejecutar(valores);
    if (resultado.ok) form.reset({ texto: "" });
  }
  return (
    <form onSubmit={form.handleSubmit(enviar)} noValidate className="flex flex-col gap-2">
      <CampoFormulario
        etiqueta="Respuesta al locatario"
        htmlFor={`respuesta-${caso.id}`}
        error={errors.texto?.message}
        ayuda={
          caso.primeraRespuestaEl === undefined
            ? "La primera respuesta cumple la meta y pasa el caso a en atención."
            : undefined
        }
      >
        <Textarea
          id={`respuesta-${caso.id}`}
          rows={2}
          aria-invalid={errors.texto ? true : undefined}
          {...form.register("texto")}
        />
      </CampoFormulario>
      <Button type="submit" size="sm" className="self-end" disabled={responder.pendiente}>
        {responder.pendiente ? "Enviando…" : "Responder"}
      </Button>
    </form>
  );
}

function Cerrar({ caso }: { caso: CasoDeServicio }) {
  const [calificacion, setCalificacion] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const cerrar = useMutacion({
    ejecutar: (valor: number) => cerrarCaso(caso.id, valor),
    exito: (cerrado) => `Caso ${cerrado.folio} cerrado.`,
  });
  const idCampo = `calificacion-${caso.id}`;
  async function enviar() {
    const valor = calificacion === null ? undefined : Number(calificacion);
    const motivo = errorDeTransicion(caso, "CERRADO", valor);
    setError(motivo);
    if (motivo === undefined && valor !== undefined) await cerrar.ejecutar(valor);
  }
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <CampoFormulario
          etiqueta="Calificación del locatario"
          htmlFor={idCampo}
          requerido
          error={error}
        >
          <Select
            items={ITEMS_CALIFICACION}
            value={calificacion}
            onValueChange={(valor) => {
              setCalificacion(valor === null ? null : String(valor));
              setError(undefined);
            }}
          >
            <SelectTrigger
              id={idCampo}
              className="w-full"
              aria-invalid={error ? true : undefined}
            >
              <SelectValue placeholder="Elige de 1 a 5" />
            </SelectTrigger>
            <SelectContent>
              {CALIFICACIONES.map((valor) => (
                <SelectItem key={valor} value={valor}>
                  {ITEMS_CALIFICACION[valor]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CampoFormulario>
      </div>
      <Button size="sm" disabled={cerrar.pendiente} onClick={() => void enviar()}>
        {cerrar.pendiente ? "Cerrando…" : "Cerrar caso"}
      </Button>
    </div>
  );
}

/**
 * Panel de un caso: sus datos, la meta, los enlaces a la orden y a la cuenta,
 * la bitácora y las acciones de atención (responder, resolver, cerrar con
 * calificación y escalar a mantenimiento).
 */
export function PanelCaso({
  caso,
  nombres,
  ahora,
  onCerrar,
}: {
  caso: CasoDeServicio | undefined;
  nombres: NombresDeCaso | undefined;
  ahora: MomentoISO;
  onCerrar: () => void;
}) {
  const conMantenimiento = useSolucionActiva("mantenimiento-de-equipo");
  const resolver = useMutacion({
    ejecutar: (casoId: string) => resolverCaso(casoId),
    exito: (resuelto) => `Caso ${resuelto.folio} resuelto.`,
  });
  const escalar = useMutacion({
    ejecutar: (casoId: string) => escalarAMantenimiento(casoId),
    exito: (escalado) => `Caso ${escalado.folio} escalado a mantenimiento.`,
  });

  if (!caso || !nombres) {
    return (
      <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="Caso" secciones={[]} />
    );
  }

  const meta = estadoDeMeta(caso, ahora);
  const escalable = puedeEscalar(caso);
  const abierto = casoAbierto(caso);

  const secciones = [
    {
      titulo: "Caso",
      contenido: (
        <dl>
          <Dato etiqueta="Locatario">{nombres.locatario}</Dato>
          <Dato etiqueta="Ubicación">{nombres.ubicacion}</Dato>
          <Dato etiqueta="Tipo">{ETIQUETA_TIPO_DE_CASO[caso.tipo]}</Dato>
          <Dato etiqueta="Prioridad">{ETIQUETA_PRIORIDAD_DE_CASO[caso.prioridad]}</Dato>
          <Dato etiqueta="Canal">{ETIQUETA_CANAL_DE_CASO[caso.canal]}</Dato>
          <Dato etiqueta="Primera respuesta">
            <StatusChip
              tono={TONO_ESTADO_DE_META[meta]}
              etiqueta={ETIQUETA_ESTADO_DE_META[meta]}
            />
          </Dato>
          <Dato etiqueta="Abierto">
            {formatMomento(caso.abiertoEl)} · {haceCuanto(caso.abiertoEl, ahora)}
          </Dato>
          {caso.calificacion !== undefined ? (
            <Dato etiqueta="Calificación">{caso.calificacion} de 5</Dato>
          ) : null}
        </dl>
      ),
    },
    { titulo: "Descripción", contenido: <p>{caso.descripcion}</p> },
    ...(caso.cuentaId
      ? [
          {
            titulo: "Factura en aclaración",
            contenido: (
              <SoloConPermiso
                permiso="finanzas.cuentas-por-cobrar.ver"
                alterno={<span>{nombres.folioCuenta ?? caso.cuentaId}</span>}
              >
                <Link
                  href={`/finanzas/cuentas-por-cobrar?id=${caso.cuentaId}`}
                  className="text-marca underline-offset-4 hover:underline"
                >
                  {nombres.folioCuenta ?? caso.cuentaId}
                </Link>
              </SoloConPermiso>
            ),
          },
        ]
      : []),
    ...(caso.ordenId
      ? [
          {
            titulo: "Orden de mantenimiento",
            contenido: conMantenimiento ? (
              <SoloConPermiso
                permiso="mantenimiento.ordenes.ver"
                alterno={<span>{nombres.folioOrden ?? caso.ordenId}</span>}
              >
                <Link
                  href={rutaDeOrden(caso.ordenId)}
                  className="text-marca underline-offset-4 hover:underline"
                >
                  {nombres.folioOrden ?? caso.ordenId}
                </Link>
              </SoloConPermiso>
            ) : (
              <span>
                {nombres.folioOrden ?? caso.ordenId} (Mantenimiento está apagado)
              </span>
            ),
          },
        ]
      : []),
    ...(abierto
      ? [
          {
            titulo: "Responder",
            contenido: (
              <SoloConPermiso
                permiso={PERMISO_ATENDER}
                alterno={
                  <p className="text-texto-secundario">
                    Tu rol puede ver el caso, no atenderlo.
                  </p>
                }
              >
                <Responder key={caso.id} caso={caso} />
              </SoloConPermiso>
            ),
          },
        ]
      : []),
    ...(caso.estatus === "RESUELTO"
      ? [
          {
            titulo: "Cerrar",
            contenido: (
              <SoloConPermiso permiso={PERMISO_ATENDER}>
                <Cerrar key={caso.id} caso={caso} />
              </SoloConPermiso>
            ),
          },
        ]
      : []),
    {
      titulo: "Bitácora",
      contenido: (
        <Timeline
          eventos={caso.bitacora.map((evento, indice) => ({
            id: `${caso.id}-${indice}`,
            titulo: evento.texto,
            detalle: `${nombres.usuarios.get(evento.usuarioId) ?? evento.usuarioId} · ${formatMomento(evento.momento)}`,
          }))}
        />
      ),
    },
  ];

  const motivoEscalar =
    escalable && !conMantenimiento ? MOTIVO_SIN_MANTENIMIENTO : undefined;

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={caso.folio}
      subtitulo={nombres.ubicacion}
      estado={
        <StatusChip
          tono={TONO_ESTATUS_DE_CASO[caso.estatus]}
          etiqueta={ETIQUETA_ESTATUS_DE_CASO[caso.estatus]}
        />
      }
      secciones={secciones}
      acciones={
        <SoloConPermiso permiso={PERMISO_ATENDER}>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            {escalable ? (
              <div className="flex flex-col items-end gap-1">
                <Button
                  variant="outline"
                  disabled={motivoEscalar !== undefined || escalar.pendiente}
                  aria-describedby={
                    motivoEscalar ? `motivo-escalar-${caso.id}` : undefined
                  }
                  onClick={() => void escalar.ejecutar(caso.id)}
                >
                  {escalar.pendiente ? "Escalando…" : "Escalar a mantenimiento"}
                </Button>
                {motivoEscalar ? (
                  <MotivoDeshabilitado
                    id={`motivo-escalar-${caso.id}`}
                    motivo={motivoEscalar}
                  />
                ) : null}
              </div>
            ) : null}
            {caso.estatus === "EN_ATENCION" ? (
              <Button
                disabled={resolver.pendiente}
                onClick={() => void resolver.ejecutar(caso.id)}
              >
                {resolver.pendiente ? "Resolviendo…" : "Resolver"}
              </Button>
            ) : null}
          </div>
        </SoloConPermiso>
      }
    />
  );
}
