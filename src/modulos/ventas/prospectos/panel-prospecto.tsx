"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, MessageSquarePlus, Pencil, Trophy, XCircle } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  MoneyAmount,
  PanelDetalle,
  StatusChip,
  Timeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import { DialogoMotivo } from "../comun/dialogo-motivo";
import { Dato, SinDato } from "../comun/piezas";
import { marcarPerdido, moverProspecto, registrarContacto } from "../datos/servicios";
import {
  ETIQUETA_ACTIVIDAD,
  ETIQUETA_ETAPA,
  ETIQUETA_ORIGEN,
  ETIQUETA_TEMPERATURA,
  TIPOS_ACTIVIDAD,
  TONO_ETAPA,
  diasSinContacto,
  prospectoActivo,
  siguienteEtapaProspecto,
  temperaturaProspecto,
} from "../dominio/prospectos";
import type { Prospecto } from "../dominio/tipos";
import { DialogoGanar } from "./dialogo-ganar";
import { DialogoProspecto } from "./dialogo-prospecto";
import { esquemaContacto, type ContactoFormulario } from "./esquemas";

/** Inspector de un prospecto: datos, actividad y las acciones de su etapa. */
export function PanelProspecto({
  abierto,
  onCerrar,
  prospecto,
  hoy,
  nombreVendedor,
  nombreCliente,
  vendedores,
  vendedorPorOmision,
  verEquipo,
}: {
  abierto: boolean;
  onCerrar: () => void;
  prospecto: Prospecto | undefined;
  hoy: FechaISO;
  nombreVendedor: string | undefined;
  nombreCliente: string | undefined;
  vendedores: readonly Usuario[];
  vendedorPorOmision: string;
  verEquipo: boolean;
}) {
  const puedeEditar = usePermiso("ventas.prospectos.editar");
  const [dialogo, setDialogo] = useState<
    "editar" | "contacto" | "perdida" | "ganar" | null
  >(null);

  const avanzar = useMutacion({
    ejecutar: (entrada: { id: string; etapa: Prospecto["etapa"] }) =>
      moverProspecto(entrada.id, entrada.etapa),
    exito: (salida) => `${salida.empresa} pasó a ${ETIQUETA_ETAPA[salida.etapa]}.`,
  });

  const perder = useMutacion({
    ejecutar: (entrada: { id: string; motivo: string }) =>
      marcarPerdido(entrada.id, entrada.motivo),
    exito: "Prospecto marcado como perdido.",
  });

  if (!prospecto) {
    return null;
  }

  const activo = prospectoActivo(prospecto);
  const siguiente = siguienteEtapaProspecto(prospecto.etapa);
  const dias = diasSinContacto(prospecto, hoy);
  const temperatura = temperaturaProspecto(dias);
  const cerrar = () => setDialogo(null);

  const acciones =
    puedeEditar && activo ? (
      <>
        <Button variant="outline" onClick={() => setDialogo("perdida")}>
          <XCircle aria-hidden />
          Marcar perdido
        </Button>
        <Button variant="outline" onClick={() => setDialogo("contacto")}>
          <MessageSquarePlus aria-hidden />
          Registrar contacto
        </Button>
        <Button variant="outline" onClick={() => setDialogo("editar")}>
          <Pencil aria-hidden />
          Editar
        </Button>
        {siguiente === "GANADO" ? (
          <Button onClick={() => setDialogo("ganar")}>
            <Trophy aria-hidden />
            Ganar
          </Button>
        ) : siguiente ? (
          <Button
            disabled={avanzar.pendiente}
            onClick={() => void avanzar.ejecutar({ id: prospecto.id, etapa: siguiente })}
          >
            <ArrowRight aria-hidden />
            Pasar a {ETIQUETA_ETAPA[siguiente]}
          </Button>
        ) : null}
      </>
    ) : undefined;

  const eventos = [...prospecto.actividad]
    .map((actividad, i) => ({ actividad, i }))
    .sort((a, b) => b.actividad.fecha.localeCompare(a.actividad.fecha) || b.i - a.i)
    .map(({ actividad, i }) => ({
      id: `${prospecto.id}-${i}`,
      titulo: ETIQUETA_ACTIVIDAD[actividad.tipo],
      detalle: actividad.nota,
      fecha: actividad.fecha,
    }));

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={prospecto.empresa}
        subtitulo={prospecto.contacto}
        estado={
          <StatusChip
            tono={TONO_ETAPA[prospecto.etapa]}
            etiqueta={ETIQUETA_ETAPA[prospecto.etapa]}
          />
        }
        secciones={[
          {
            titulo: "Datos",
            contenido: (
              <dl>
                <Dato etiqueta="Valor estimado">
                  <MoneyAmount valor={prospecto.valorEstimado} />
                </Dato>
                <Dato etiqueta="Origen">{ETIQUETA_ORIGEN[prospecto.origen]}</Dato>
                <Dato etiqueta="Vendedor">{nombreVendedor ?? <SinDato />}</Dato>
                <Dato etiqueta="Teléfono">
                  {prospecto.telefono ? (
                    <span className="tabular-nums">{prospecto.telefono}</span>
                  ) : (
                    <SinDato />
                  )}
                </Dato>
                <Dato etiqueta="Correo">{prospecto.correo ?? <SinDato />}</Dato>
                <Dato etiqueta="Alta">
                  {formatFecha(prospecto.creadoEn.slice(0, 10))}
                </Dato>
                {temperatura && dias !== null ? (
                  <Dato etiqueta="Último contacto">
                    {ETIQUETA_TEMPERATURA[temperatura]}, hace {dias}{" "}
                    {dias === 1 ? "día" : "días"}
                  </Dato>
                ) : null}
                {prospecto.clienteId ? (
                  <Dato etiqueta="Cliente">{nombreCliente ?? prospecto.clienteId}</Dato>
                ) : null}
                {prospecto.fechaCierre ? (
                  <Dato etiqueta="Cierre">{formatFecha(prospecto.fechaCierre)}</Dato>
                ) : null}
                {prospecto.motivoPerdida ? (
                  <Dato etiqueta="Motivo">{prospecto.motivoPerdida}</Dato>
                ) : null}
              </dl>
            ),
          },
          {
            titulo: "Actividad",
            contenido:
              eventos.length > 0 ? (
                <Timeline eventos={eventos} />
              ) : (
                <p className="text-texto-secundario">
                  Todavía no hay contactos registrados.
                </p>
              ),
          },
        ]}
        acciones={acciones}
      />
      <DialogoProspecto
        abierto={dialogo === "editar"}
        onAbiertoChange={(abrir) => setDialogo(abrir ? "editar" : null)}
        prospecto={prospecto}
        vendedores={vendedores}
        vendedorPorOmision={vendedorPorOmision}
        puedeElegirVendedor={verEquipo}
      />
      <DialogoContacto
        abierto={dialogo === "contacto"}
        onCerrar={cerrar}
        prospecto={prospecto}
        hoy={hoy}
      />
      <DialogoMotivo
        abierto={dialogo === "perdida"}
        onCerrar={cerrar}
        titulo="Marcar como perdido"
        descripcion={prospecto.empresa}
        marcador="Por qué no se concretó."
        mensajeVacio="Escribe por qué se perdió."
        tituloConfirmar={`¿Marcar ${prospecto.empresa} como perdido?`}
        descripcionConfirmar="Sale del tablero y ya no admite cambios de etapa. Seguirá en la lista con su motivo."
        textoConfirmar="Marcar perdido"
        onConfirmar={async (motivo) =>
          (await perder.ejecutar({ id: prospecto.id, motivo })).ok
        }
      />
      <DialogoGanar
        abierto={dialogo === "ganar"}
        onAbiertoChange={(abrir) => setDialogo(abrir ? "ganar" : null)}
        prospecto={prospecto}
      />
    </>
  );
}

function DialogoContacto({
  abierto,
  onCerrar,
  prospecto,
  hoy,
}: {
  abierto: boolean;
  onCerrar: () => void;
  prospecto: Prospecto;
  hoy: FechaISO;
}) {
  const form = useForm<ContactoFormulario>({
    resolver: zodResolver(esquemaContacto(hoy)),
    defaultValues: { fecha: hoy, tipo: "LLAMADA", nota: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset({ fecha: hoy, tipo: "LLAMADA", nota: "" });
    }
  }, [abierto, hoy, form]);

  const registrar = useMutacion({
    ejecutar: (valores: ContactoFormulario) => registrarContacto(prospecto.id, valores),
    exito: "Contacto registrado.",
  });

  async function enviar(valores: ContactoFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) {
      onCerrar();
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !abrir && !registrar.pendiente && onCerrar()}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Registrar contacto</DialogTitle>
          <DialogDescription>{prospecto.empresa}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <CampoFormulario
            etiqueta="Fecha"
            htmlFor="contacto-fecha"
            requerido
            error={errors.fecha?.message}
          >
            <Input
              id="contacto-fecha"
              type="date"
              max={hoy}
              aria-invalid={errors.fecha ? true : undefined}
              {...form.register("fecha")}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Tipo" htmlFor="contacto-tipo" requerido>
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <Select
                  items={ETIQUETA_ACTIVIDAD}
                  value={field.value}
                  onValueChange={(valor) => valor && field.onChange(valor)}
                >
                  <SelectTrigger id="contacto-tipo" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_ACTIVIDAD.map((tipo) => (
                      <SelectItem key={tipo} value={tipo}>
                        {ETIQUETA_ACTIVIDAD[tipo]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Nota"
              htmlFor="contacto-nota"
              requerido
              error={errors.nota?.message}
            >
              <Textarea
                id="contacto-nota"
                placeholder="Qué se habló y qué sigue."
                aria-invalid={errors.nota ? true : undefined}
                {...form.register("nota")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={onCerrar}
              pendiente={registrar.pendiente}
              textoGuardar="Registrar contacto"
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
