"use client";

import { useState, type ComponentType } from "react";
import {
  Award,
  Ban,
  ClipboardEdit,
  ClipboardList,
  Lock,
  PenLine,
  Send,
} from "lucide-react";

import { DialogoConfirmar } from "@/components/shared";
import { Button } from "@/components/ui/button";
import type { Proveedor } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";
import type { FechaISO } from "@/nucleo/tipos";

import { cerrarRonda } from "../datos/servicios";
import { rondaAbierta, tieneCatalogo } from "../dominio/licitacion";
import type { ContratoObra, Licitacion } from "../dominio/tipos";
import { motivosAcciones } from "./agregados";
import { DialogoAdjudicar } from "./dialogo-adjudicar";
import { DialogoDescarte } from "./dialogo-descarte";
import { DialogoInvitaciones } from "./dialogo-invitaciones";
import { DialogoRespuesta, DialogoRonda } from "./dialogo-ronda";
import { EditorCatalogo } from "./editor-catalogo";

type Dialogo =
  | "catalogo"
  | "invitaciones"
  | "respuesta"
  | "cerrar"
  | "ronda"
  | "descarte"
  | "adjudicar";

interface Accion {
  id: Dialogo;
  etiqueta: string;
  icono: ComponentType<{ "aria-hidden": true }>;
  motivo: string | undefined;
  primaria?: true;
}

/**
 * Acciones de control de obra sobre una licitación, según su estado. Cada
 * acción no disponible dice por qué con el mensaje de su validador.
 */
export function AccionesLicitacion({
  licitacion,
  proveedores,
  hoy,
  onAdjudicada,
}: {
  licitacion: Licitacion;
  proveedores: readonly Proveedor[];
  hoy: FechaISO;
  onAdjudicada: (contrato: ContratoObra | undefined) => void;
}) {
  const [abierto, setAbierto] = useState<Dialogo | null>(null);
  const motivos = motivosAcciones(licitacion);
  const conCatalogo = tieneCatalogo(licitacion);
  const abierta = rondaAbierta(licitacion);
  const siguiente = licitacion.rondas.length + 1;

  const cerrar = useMutacion({
    ejecutar: (id: string) => cerrarRonda(id),
    exito: "Ronda cerrada.",
  });

  if (licitacion.estado === "ADJUDICADA") {
    return (
      <p className="text-sm text-texto-secundario">
        La licitación está adjudicada: ya no admite rondas ni cambios.
      </p>
    );
  }

  const acciones: Accion[] = [
    {
      id: "catalogo",
      etiqueta: conCatalogo ? "Editar catálogo" : "Definir catálogo",
      icono: ClipboardList,
      motivo: motivos.catalogo,
    },
    {
      id: "invitaciones",
      etiqueta:
        abierta || licitacion.rondas.length === 0
          ? "Enviar invitaciones"
          : `Abrir ronda ${siguiente}`,
      icono: Send,
      motivo: motivos.invitaciones,
    },
    ...(conCatalogo
      ? [
          {
            id: "respuesta" as const,
            etiqueta: "Capturar respuesta",
            icono: PenLine,
            motivo: motivos.respuesta,
          },
          {
            id: "cerrar" as const,
            etiqueta: "Cerrar ronda",
            icono: Lock,
            motivo: motivos.cerrarRonda,
          },
        ]
      : [
          {
            id: "ronda" as const,
            etiqueta: `Registrar ronda ${siguiente}`,
            icono: ClipboardEdit,
            motivo: motivos.registrarRonda,
          },
        ]),
    { id: "descarte", etiqueta: "Descartar", icono: Ban, motivo: motivos.descartar },
    {
      id: "adjudicar",
      etiqueta: "Adjudicar",
      icono: Award,
      motivo: motivos.adjudicar,
      primaria: true,
    },
  ];
  const deshabilitadas = acciones.filter((a) => a.motivo !== undefined);
  const idMotivo = (id: Dialogo) => `licitacion-${licitacion.id}-motivo-${id}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {acciones.map((accion) => {
          const Icono = accion.icono;
          return (
            <Button
              key={accion.id}
              variant={accion.primaria ? "default" : "outline"}
              disabled={accion.motivo !== undefined}
              aria-describedby={accion.motivo ? idMotivo(accion.id) : undefined}
              onClick={() => setAbierto(accion.id)}
            >
              <Icono aria-hidden />
              {accion.etiqueta}
            </Button>
          );
        })}
      </div>
      {deshabilitadas.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-xs text-texto-secundario">
          {deshabilitadas.map((accion) => (
            <li key={accion.id} id={idMotivo(accion.id)}>
              <span className="font-medium text-texto">{accion.etiqueta}:</span>{" "}
              {accion.motivo}
            </li>
          ))}
        </ul>
      ) : null}

      <EditorCatalogo
        abierto={abierto === "catalogo"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "catalogo" : null)}
        licitacion={licitacion}
      />
      <DialogoInvitaciones
        abierto={abierto === "invitaciones"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "invitaciones" : null)}
        licitacion={licitacion}
        proveedores={proveedores}
      />
      <DialogoRespuesta
        abierto={abierto === "respuesta"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "respuesta" : null)}
        licitacion={licitacion}
        proveedores={proveedores}
      />
      <DialogoRonda
        abierto={abierto === "ronda"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "ronda" : null)}
        licitacion={licitacion}
        proveedores={proveedores}
      />
      <DialogoDescarte
        abierto={abierto === "descarte"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "descarte" : null)}
        licitacion={licitacion}
        proveedores={proveedores}
      />
      <DialogoAdjudicar
        abierto={abierto === "adjudicar"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "adjudicar" : null)}
        licitacion={licitacion}
        proveedores={proveedores}
        hoy={hoy}
        onAdjudicada={onAdjudicada}
      />
      <DialogoConfirmar
        abierto={abierto === "cerrar"}
        onAbiertoChange={(abrir) => setAbierto(abrir ? "cerrar" : null)}
        titulo={`¿Cerrar la ronda ${abierta?.numero ?? ""}?`}
        descripcion="Ya no se reciben respuestas. Quien no respondió queda fuera de las siguientes rondas."
        textoConfirmar="Cerrar ronda"
        onConfirmar={async () => {
          const resultado = await cerrar.ejecutar(licitacion.id);
          if (resultado.ok) setAbierto(null);
        }}
      />
    </div>
  );
}
