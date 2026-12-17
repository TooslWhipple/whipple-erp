"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  EstadoError,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { repoClientes } from "@/modulos/catalogos";
import { repoCuentasPorCobrar } from "@/modulos/finanzas";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatMoneda } from "@/nucleo/formato";

import { repoContratos, repoLocales, repoPlazas } from "../../datos/repositorios";
import {
  ETIQUETA_CANAL_DE_CASO,
  ETIQUETA_PRIORIDAD_DE_CASO,
  ETIQUETA_TIPO_DE_CASO,
  PRIORIDADES_DE_CASO,
  TIPOS_DE_CASO,
} from "../dominio/casos";
import type { CasoDeServicio } from "../dominio/tipos";
import { abrirCaso } from "../datos/servicios-casos";
import { localesOcupadosConLocatario, locatariosDePlaza } from "./agregados";
import {
  CANALES_INTERNOS,
  CASO_VACIO,
  entradaDeCaso,
  esquemaCaso,
  type CasoFormulario,
} from "./esquemas";

const SIN_LOCAL = "sin-local";
const SIN_CUENTA = "sin-cuenta";

const ITEMS_TIPO: Record<string, string> = { ...ETIQUETA_TIPO_DE_CASO };
const ITEMS_PRIORIDAD: Record<string, string> = { ...ETIQUETA_PRIORIDAD_DE_CASO };
const ITEMS_CANAL: Record<string, string> = Object.fromEntries(
  CANALES_INTERNOS.map((canal) => [canal, ETIQUETA_CANAL_DE_CASO[canal]]),
);

/**
 * «Nuevo caso» (decisiones 10 y 21j): con un local elegido, el locatario es el
 * cliente de su contrato vigente y no se edita; sin local, se elige entre los
 * clientes con contrato vigente en la plaza. Solo una aclaración de factura
 * lleva cuenta, elegida entre las del locatario.
 */
export function DialogoCaso({
  abierto,
  onAbiertoChange,
  onAbierto,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  onAbierto: (caso: CasoDeServicio) => void;
}) {
  const plazas = useLista(repoPlazas);
  const locales = useLista(repoLocales);
  const contratos = useLista(repoContratos);
  const clientes = useLista(repoClientes);
  const cuentas = useLista(repoCuentasPorCobrar);
  const consultas = [plazas, locales, contratos, clientes, cuentas];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const fechaHoy = hoy();

  const form = useForm<CasoFormulario>({
    resolver: zodResolver(esquemaCaso),
    defaultValues: CASO_VACIO,
  });
  const { errors } = form.formState;
  const plazaId = useWatch({ control: form.control, name: "plazaId" });
  const localId = useWatch({ control: form.control, name: "localId" });
  const clienteId = useWatch({ control: form.control, name: "clienteId" });
  const tipo = useWatch({ control: form.control, name: "tipo" });

  useEffect(() => {
    if (abierto) form.reset(CASO_VACIO);
  }, [abierto, form]);

  const abrir = useMutacion({
    ejecutar: (valores: CasoFormulario) => abrirCaso(entradaDeCaso(valores)),
    exito: (caso) => `Caso ${caso.folio} abierto.`,
  });

  async function enviar(valores: CasoFormulario) {
    const resultado = await abrir.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
      onAbierto(resultado.salida);
    }
  }

  const nombreDe = new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre]));
  const ocupados = plazaId
    ? localesOcupadosConLocatario(locales.datos, contratos.datos, plazaId, fechaHoy)
    : [];
  const locatarios = plazaId
    ? locatariosDePlaza(locales.datos, contratos.datos, plazaId, fechaHoy)
    : [];
  const cuentasDelLocatario = cuentas.datos.filter(
    (cuenta) => cuenta.clienteId === clienteId && !cuenta.cancelada,
  );

  function elegirPlaza(id: string) {
    form.setValue("plazaId", id, { shouldValidate: true });
    form.setValue("localId", "");
    form.setValue("clienteId", "");
    form.setValue("cuentaId", "");
  }

  function elegirLocal(valor: string) {
    const ocupado = ocupados.find((o) => o.local.id === valor);
    form.setValue("localId", ocupado ? ocupado.local.id : "");
    form.setValue("clienteId", ocupado ? ocupado.clienteId : "", {
      shouldValidate: ocupado !== undefined,
    });
    form.setValue("cuentaId", "");
  }

  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>Nuevo caso</DialogTitle>
          <DialogDescription>
            El caso nace recibido; la meta de primera respuesta depende de la prioridad.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <EstadoError error={error} />
        ) : cargando ? (
          <p className="text-sm text-texto-secundario">Cargando plazas y locatarios…</p>
        ) : (
          <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoFormulario
                etiqueta="Plaza"
                htmlFor="caso-plaza"
                requerido
                error={errors.plazaId?.message}
              >
                <SelectorBuscable
                  id="caso-plaza"
                  opciones={plazas.datos.map((plaza) => ({
                    valor: plaza.id,
                    etiqueta: plaza.nombre,
                    descripcion: plaza.ciudad,
                  }))}
                  valor={plazaId || undefined}
                  onChange={elegirPlaza}
                  marcador="Buscar plaza"
                  aria-invalid={errors.plazaId ? true : undefined}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Local"
                htmlFor="caso-local"
                ayuda={plazaId ? "Solo locales ocupados." : "Elige primero la plaza."}
              >
                <SelectorBuscable
                  id="caso-local"
                  opciones={[
                    { valor: SIN_LOCAL, etiqueta: "Sin local (de la plaza)" },
                    ...ocupados.map((ocupado) => ({
                      valor: ocupado.local.id,
                      etiqueta: `Local ${ocupado.local.codigo}`,
                      descripcion: nombreDe.get(ocupado.clienteId) ?? ocupado.clienteId,
                    })),
                  ]}
                  valor={localId || SIN_LOCAL}
                  onChange={elegirLocal}
                  marcador="Buscar local"
                  disabled={!plazaId}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Locatario"
                htmlFor="caso-locatario"
                requerido
                error={errors.clienteId?.message}
                ayuda={
                  !plazaId
                    ? "Elige primero la plaza."
                    : localId
                      ? "El del contrato vigente del local."
                      : undefined
                }
              >
                <Controller
                  control={form.control}
                  name="clienteId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="caso-locatario"
                      opciones={locatarios.map((id) => ({
                        valor: id,
                        etiqueta: nombreDe.get(id) ?? id,
                      }))}
                      valor={field.value || undefined}
                      onChange={(valor) => {
                        field.onChange(valor);
                        form.setValue("cuentaId", "");
                      }}
                      marcador="Buscar locatario"
                      vacio="La plaza no tiene locatarios con contrato vigente."
                      disabled={!plazaId || localId !== ""}
                      aria-invalid={errors.clienteId ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
              <CampoFormulario etiqueta="Tipo" htmlFor="caso-tipo" requerido>
                <Controller
                  control={form.control}
                  name="tipo"
                  render={({ field }) => (
                    <Select
                      items={ITEMS_TIPO}
                      value={field.value}
                      onValueChange={(valor) => {
                        const elegido = TIPOS_DE_CASO.find((t) => t === valor);
                        if (!elegido) return;
                        field.onChange(elegido);
                        if (elegido !== "ACLARACION_FACTURA")
                          form.setValue("cuentaId", "");
                      }}
                    >
                      <SelectTrigger id="caso-tipo" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_DE_CASO.map((opcion) => (
                          <SelectItem key={opcion} value={opcion}>
                            {ETIQUETA_TIPO_DE_CASO[opcion]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
              <CampoFormulario etiqueta="Canal" htmlFor="caso-canal" requerido>
                <Controller
                  control={form.control}
                  name="canal"
                  render={({ field }) => (
                    <Select
                      items={ITEMS_CANAL}
                      value={field.value}
                      onValueChange={(valor) => {
                        const elegido = CANALES_INTERNOS.find((c) => c === valor);
                        if (elegido) field.onChange(elegido);
                      }}
                    >
                      <SelectTrigger id="caso-canal" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CANALES_INTERNOS.map((opcion) => (
                          <SelectItem key={opcion} value={opcion}>
                            {ETIQUETA_CANAL_DE_CASO[opcion]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
              <CampoFormulario etiqueta="Prioridad" htmlFor="caso-prioridad" requerido>
                <Controller
                  control={form.control}
                  name="prioridad"
                  render={({ field }) => (
                    <Select
                      items={ITEMS_PRIORIDAD}
                      value={field.value}
                      onValueChange={(valor) => {
                        const elegida = PRIORIDADES_DE_CASO.find((p) => p === valor);
                        if (elegida) field.onChange(elegida);
                      }}
                    >
                      <SelectTrigger id="caso-prioridad" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORIDADES_DE_CASO.map((opcion) => (
                          <SelectItem key={opcion} value={opcion}>
                            {ETIQUETA_PRIORIDAD_DE_CASO[opcion]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </CampoFormulario>
              {tipo === "ACLARACION_FACTURA" ? (
                <CampoFormulario
                  etiqueta="Cuenta por cobrar"
                  htmlFor="caso-cuenta"
                  error={errors.cuentaId?.message}
                  ayuda={
                    clienteId
                      ? "Opcional: la factura que se aclara."
                      : "Elige primero el locatario."
                  }
                >
                  <Controller
                    control={form.control}
                    name="cuentaId"
                    render={({ field }) => (
                      <SelectorBuscable
                        id="caso-cuenta"
                        opciones={[
                          { valor: SIN_CUENTA, etiqueta: "Sin cuenta" },
                          ...cuentasDelLocatario.map((cuenta) => ({
                            valor: cuenta.id,
                            etiqueta: cuenta.folio,
                            descripcion: formatMoneda(cuenta.total),
                          })),
                        ]}
                        valor={field.value || SIN_CUENTA}
                        onChange={(valor) =>
                          field.onChange(valor === SIN_CUENTA ? "" : valor)
                        }
                        marcador="Buscar folio"
                        disabled={!clienteId}
                      />
                    )}
                  />
                </CampoFormulario>
              ) : null}
            </div>
            <CampoFormulario
              etiqueta="Descripción"
              htmlFor="caso-descripcion"
              requerido
              error={errors.descripcion?.message}
            >
              <Textarea
                id="caso-descripcion"
                rows={3}
                aria-invalid={errors.descripcion ? true : undefined}
                {...form.register("descripcion")}
              />
            </CampoFormulario>
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={abrir.pendiente}
              textoGuardar="Abrir caso"
            />
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
