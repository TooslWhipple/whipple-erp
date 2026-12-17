"use client";

import { Pencil, UserCheck, UserX } from "lucide-react";

import {
  MoneyAmount,
  MotivoDeshabilitado,
  PanelDetalle,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { formatCantidad, formatFecha } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { Dato, motivoSinSucursal } from "../comun/piezas";
import {
  ETIQUETA_ESTADO_EMPLEADO,
  TONO_ESTADO_EMPLEADO,
  antiguedadEnAnios,
  costoMensualConCargas,
  estadoDeEmpleado,
} from "../dominio/plantilla";
import type { Empleado } from "../dominio/tipos";
import {
  ETIQUETA_ESTADO_OBLIGATORIA,
  TONO_ESTADO_OBLIGATORIA,
  completasDe,
  type SituacionDeCurso,
} from "../dominio/vigencias";

const PERMISO_EDITAR = "personal.plantilla.editar";
const ID_MOTIVO = "empleado-acciones-motivo";

/**
 * Detalle de un empleado (decisión 17 del sub-plan 16b): sus datos, su costo
 * con cargas y su situación de capacitación obligatoria; editar, dar de baja y
 * reactivar con `personal.plantilla.editar`.
 */
export function PanelEmpleado({
  empleado,
  situacion,
  cargasSociales,
  nombreSucursal,
  nombreUsuario,
  hoy,
  sucursalActivaId,
  onCerrar,
  onEditar,
  onCambiarEstado,
}: {
  empleado: Empleado | undefined;
  situacion: readonly SituacionDeCurso[];
  cargasSociales: number | undefined;
  nombreSucursal: string;
  nombreUsuario: string | undefined;
  hoy: FechaISO;
  sucursalActivaId: string | null;
  onCerrar: () => void;
  onEditar: (empleado: Empleado) => void;
  onCambiarEstado: (empleado: Empleado) => void;
}) {
  if (!empleado) {
    return <PanelDetalle abierto={false} onCerrar={onCerrar} titulo="" secciones={[]} />;
  }

  const estado = estadoDeEmpleado(empleado);
  const completas = completasDe(situacion);
  const motivo = motivoSinSucursal(sucursalActivaId, "el empleado se opera en la suya.");
  const antiguedad = antiguedadEnAnios(empleado.ingreso, hoy);

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={empleado.nombre}
      subtitulo={`${empleado.numero} · ${empleado.puesto}`}
      estado={
        <StatusChip
          tono={TONO_ESTADO_EMPLEADO[estado]}
          etiqueta={ETIQUETA_ESTADO_EMPLEADO[estado]}
        />
      }
      secciones={[
        {
          titulo: "Datos",
          contenido: (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <Dato etiqueta="Departamento">{empleado.departamento}</Dato>
              <Dato etiqueta="Zona">{empleado.zona}</Dato>
              <Dato etiqueta="Sucursal">{nombreSucursal}</Dato>
              <Dato etiqueta="Ingreso">
                {formatFecha(empleado.ingreso)} ·{" "}
                {formatCantidad(antiguedad, "año", "años")}
              </Dato>
              <Dato etiqueta="Usuario ligado">
                {nombreUsuario ?? "Sin usuario ligado"}
              </Dato>
            </dl>
          ),
        },
        {
          titulo: "Sueldo",
          contenido: (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <Dato etiqueta="Sueldo mensual">
                <MoneyAmount valor={empleado.sueldoMensual} />
              </Dato>
              {cargasSociales === undefined ? null : (
                <Dato etiqueta="Costo con cargas sociales">
                  <MoneyAmount
                    valor={costoMensualConCargas(empleado.sueldoMensual, cargasSociales)}
                  />
                </Dato>
              )}
            </dl>
          ),
        },
        {
          titulo: `Capacitación obligatoria · ${completas}/${situacion.length}`,
          contenido:
            situacion.length === 0 ? (
              <p className="text-texto-secundario">No hay cursos obligatorios activos.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-borde">
                {situacion.map(({ curso, estado: estadoCurso, vence }) => (
                  <li
                    key={curso.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{curso.nombre}</span>
                      {vence ? (
                        <span className="text-xs text-texto-secundario">
                          Vence el {formatFecha(vence)}
                        </span>
                      ) : null}
                    </span>
                    <StatusChip
                      tono={TONO_ESTADO_OBLIGATORIA[estadoCurso]}
                      etiqueta={ETIQUETA_ESTADO_OBLIGATORIA[estadoCurso]}
                    />
                  </li>
                ))}
              </ul>
            ),
        },
      ]}
      acciones={
        <SoloConPermiso permiso={PERMISO_EDITAR}>
          <div className="flex flex-col items-end gap-1">
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant={empleado.activo ? "destructive" : "outline"}
                disabled={motivo !== undefined}
                aria-describedby={motivo ? ID_MOTIVO : undefined}
                onClick={() => onCambiarEstado(empleado)}
              >
                {empleado.activo ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
                {empleado.activo ? "Dar de baja" : "Reactivar"}
              </Button>
              <Button
                variant="outline"
                disabled={motivo !== undefined}
                aria-describedby={motivo ? ID_MOTIVO : undefined}
                onClick={() => onEditar(empleado)}
              >
                <Pencil aria-hidden />
                Editar
              </Button>
            </div>
            {motivo ? <MotivoDeshabilitado id={ID_MOTIVO} motivo={motivo} /> : null}
          </div>
        </SoloConPermiso>
      }
    />
  );
}
