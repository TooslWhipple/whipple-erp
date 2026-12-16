"use client";

import { useState } from "react";
import { Gauge, Pencil, Wrench } from "lucide-react";

import { CampoFormulario, PanelDetalle, StatusChip, Timeline } from "@/components/shared";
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
import { repoProveedores } from "@/modulos/catalogos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatNumero } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { repoIngresos, repoOrdenes, repoSedes } from "../datos/repositorios";
import { registrarHoras } from "../datos/servicios-activos";
import {
  ETIQUETA_ESTATUS_ACTIVO,
  TONO_ESTATUS_ACTIVO,
  describirUbicacion,
  etiquetaDeActivo,
  historialDeActivo,
} from "../dominio/activos";
import { servicioPorHoras } from "../dominio/ordenes";
import type { Activo, TipoDeEquipo } from "../dominio/tipos";
import { Dato, SIN_DATO } from "../ordenes/detalle-orden";
import { DialogoOrden } from "../ordenes/dialogo-orden";
import { DialogoActivo } from "./dialogo-activo";

/** Fecha con su estado: vigente o vencida. */
function Vigencia({ fecha, hoy }: { fecha: FechaISO | undefined; hoy: FechaISO }) {
  if (!fecha) return SIN_DATO;
  const vencida = fecha < hoy;
  return (
    <StatusChip
      tono={vencida ? "rojo" : "verde"}
      etiqueta={`${vencida ? "Venció el" : "Hasta el"} ${formatFecha(fecha)}`}
    />
  );
}

/**
 * Ficha de un activo (decisión 12): ubicación, estatus, garantía,
 * certificación, horas de uso con su siguiente servicio, y el historial de
 * movimientos, ingresos a taller y órdenes.
 */
export function FichaActivo({
  activo,
  tipo,
  hoy,
  onCerrar,
}: {
  activo: Activo;
  tipo: TipoDeEquipo;
  hoy: FechaISO;
  onCerrar: () => void;
}) {
  const ordenes = useLista(repoOrdenes);
  const ingresos = useLista(repoIngresos);
  const sedes = useLista(repoSedes);
  const proveedores = useLista(repoProveedores);
  const puedeEditar = usePermiso("mantenimiento.activos.editar");
  const puedeCrearOrden = usePermiso("mantenimiento.ordenes.crear");
  const [editando, setEditando] = useState(false);
  const [horas, setHoras] = useState(false);
  const [ordenPorHoras, setOrdenPorHoras] = useState(false);

  const cargando = ordenes.cargando || ingresos.cargando || sedes.cargando;
  const historial = cargando
    ? []
    : historialDeActivo(activo, ingresos.datos, ordenes.datos, sedes.datos);
  const servicio = servicioPorHoras(activo, tipo.intervaloHoras, ordenes.datos);
  const proveedor = proveedores.datos.find((p) => p.id === activo.proveedorId);
  const componente = tipo.componentes.find((c) => c.clave === activo.componenteClave);

  return (
    <>
      <PanelDetalle
        abierto
        onCerrar={onCerrar}
        titulo={activo.serie}
        subtitulo={activo.descripcion}
        estado={
          <StatusChip
            tono={TONO_ESTATUS_ACTIVO[activo.estatus]}
            etiqueta={ETIQUETA_ESTATUS_ACTIVO[activo.estatus]}
          />
        }
        secciones={[
          {
            titulo: "Datos del activo",
            contenido: (
              <dl>
                <Dato etiqueta="Tipo">
                  {tipo.nombre}
                  {componente ? ` · ${componente.nombre}` : null}
                </Dato>
                <Dato etiqueta="Ubicación">{describirUbicacion(activo.ubicacion)}</Dato>
                <Dato etiqueta="Zona">{activo.zona}</Dato>
                <Dato etiqueta="Compra">{formatFecha(activo.fechaCompra)}</Dato>
                {activo.fechaFabricacion ? (
                  <Dato etiqueta="Fabricación">
                    {formatFecha(activo.fechaFabricacion)}
                  </Dato>
                ) : null}
                <Dato etiqueta="Proveedor">{proveedor?.nombre ?? SIN_DATO}</Dato>
                <Dato etiqueta="Garantía">
                  <Vigencia fecha={activo.garantiaHasta} hoy={hoy} />
                </Dato>
                <Dato etiqueta="Certificación">
                  <Vigencia fecha={activo.certificacionHasta} hoy={hoy} />
                </Dato>
              </dl>
            ),
          },
          {
            titulo: "Horas de uso",
            contenido:
              activo.horasDeUso === undefined ? (
                <p className="text-texto-secundario">Sin horómetro capturado.</p>
              ) : (
                <dl>
                  <Dato etiqueta="Horómetro">
                    {formatNumero(activo.horasDeUso)} horas
                  </Dato>
                  {servicio ? (
                    <Dato etiqueta="Siguiente servicio">
                      {formatNumero(servicio.siguiente)} horas ·{" "}
                      {servicio.vencido ? (
                        <StatusChip tono="rojo" etiqueta="Vencido" />
                      ) : (
                        `faltan ${formatNumero(servicio.faltan)}`
                      )}
                    </Dato>
                  ) : null}
                </dl>
              ),
          },
          {
            titulo: "Historial",
            contenido:
              historial.length === 0 ? (
                <p className="text-texto-secundario">Sin movimientos registrados.</p>
              ) : (
                <Timeline eventos={historial} />
              ),
          },
        ]}
        acciones={
          <div className="flex flex-wrap justify-end gap-2">
            {puedeEditar ? (
              <>
                <Button variant="outline" onClick={() => setEditando(true)}>
                  <Pencil /> Editar
                </Button>
                <Button variant="outline" onClick={() => setHoras(true)}>
                  <Gauge /> Registrar horas
                </Button>
              </>
            ) : null}
            {servicio && puedeCrearOrden ? (
              <Button onClick={() => setOrdenPorHoras(true)}>
                <Wrench /> Orden por horas
              </Button>
            ) : null}
          </div>
        }
      />
      <DialogoActivo abierto={editando} onAbiertoChange={setEditando} activo={activo} />
      {horas ? <DialogoHoras activo={activo} onCerrar={() => setHoras(false)} /> : null}
      {servicio ? (
        <DialogoOrden
          abierto={ordenPorHoras}
          onAbiertoChange={setOrdenPorHoras}
          iniciales={{
            activoId: activo.id,
            equipo: etiquetaDeActivo(activo),
            horasObjetivo: servicio.siguiente,
            tipo: "PREVENTIVO",
          }}
        />
      ) : null}
    </>
  );
}

/** Captura manual del horómetro: no hay lectura automática (decisión 10). */
function DialogoHoras({ activo, onCerrar }: { activo: Activo; onCerrar: () => void }) {
  // Vacío se guarda como NaN: el servicio lo rechaza.
  const [horas, setHoras] = useState(activo.horasDeUso ?? Number.NaN);
  const registrar = useMutacion({
    ejecutar: (valor: number) => registrarHoras(activo.id, valor),
    exito: (a) => `Se registraron las horas de ${a.serie}.`,
  });
  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Horas de uso de {activo.serie}</DialogTitle>
          <DialogDescription>Lectura del horómetro; nunca baja.</DialogDescription>
        </DialogHeader>
        <CampoFormulario etiqueta="Horas" htmlFor="activo-horas-lectura" requerido>
          <Input
            id="activo-horas-lectura"
            type="number"
            inputMode="numeric"
            min={0}
            value={Number.isFinite(horas) ? horas : ""}
            onChange={(e) =>
              setHoras(e.target.value === "" ? Number.NaN : Number(e.target.value))
            }
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            disabled={!Number.isFinite(horas) || registrar.pendiente}
            onClick={async () => {
              const resultado = await registrar.ejecutar(horas);
              if (resultado.ok) onCerrar();
            }}
          >
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
