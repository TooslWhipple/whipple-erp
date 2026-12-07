"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Lock, Power, PowerOff } from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  DialogoConfirmar,
  SegmentedControl,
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
import { useMutacion } from "@/nucleo/datos/hooks";

import { guardarCuentaContable } from "../datos/servicios";
import {
  ETIQUETA_MARCA,
  ETIQUETA_NATURALEZA,
  ETIQUETA_RUBRO,
  ETIQUETA_TIPO_CUENTA,
  MARCAS_INDICADOR,
  NATURALEZAS,
  NATURALEZA_DE_TIPO,
  RUBROS_DE_TIPO,
  TIPOS_CUENTA,
  esCuentaDeSistema,
  puedeDesactivarse,
  tieneMovimientos,
  tieneSubcuentas,
} from "../dominio/cuentas";
import type {
  CuentaContable,
  MarcaIndicador,
  Naturaleza,
  Poliza,
  RubroCuenta,
  TipoCuenta,
} from "../dominio/tipos";
import { padresPosibles } from "./agregados";
import {
  CUENTA_VACIA,
  esquemaCuenta,
  formularioDeCuenta,
  type CuentaFormulario,
  type CuentaValidada,
} from "./esquemas";

/** Valor del selector para "sin cuenta padre" y "sin marca". */
const NINGUNA = "ninguna";

const OPCIONES_NATURALEZA = NATURALEZAS.map((valor) => ({
  valor,
  etiqueta: ETIQUETA_NATURALEZA[valor],
}));

/**
 * Alta y edición de una cuenta del catálogo con las reglas del dominio. Una
 * cuenta de sistema no cambia de código, tipo ni naturaleza; una con
 * movimientos no cambia de tipo ni naturaleza; una agrupadora con subcuentas
 * no cambia de tipo. `polizas` son las de todas las sucursales. `cuenta`
 * indefinida es un alta.
 */
export function DialogoCuenta({
  abierto,
  onAbiertoChange,
  cuenta,
  cuentas,
  polizas,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta?: CuentaContable;
  cuentas: readonly CuentaContable[];
  polizas: readonly Poliza[];
}) {
  const [confirmando, setConfirmando] = useState(false);
  const esquema = useMemo(
    () => esquemaCuenta(cuentas, polizas, cuenta),
    [cuentas, polizas, cuenta],
  );
  const form = useForm<CuentaFormulario, unknown, CuentaValidada>({
    resolver: zodResolver(esquema),
    defaultValues: cuenta ? formularioDeCuenta(cuenta) : CUENTA_VACIA,
  });
  const { errors } = form.formState;
  const tipo = useWatch({ control: form.control, name: "tipo" });

  useEffect(() => {
    if (abierto) {
      form.reset(cuenta ? formularioDeCuenta(cuenta) : CUENTA_VACIA);
    }
  }, [abierto, cuenta, form]);

  const deSistema = cuenta ? esCuentaDeSistema(cuenta) : false;
  const conMovimientos = cuenta ? tieneMovimientos(cuenta.id, polizas) : false;
  const tieneHijas = cuenta ? tieneSubcuentas(cuenta.id, cuentas) : false;
  const naturalezaBloqueada = deSistema || conMovimientos;
  // Una agrupadora con subcuentas no cambia de tipo: las dejaría bajo un padre de otro tipo.
  const tipoBloqueado = naturalezaBloqueada || tieneHijas;
  const desactivar = cuenta
    ? puedeDesactivarse(cuenta, polizas)
    : { puede: true as const };
  const padres = padresPosibles(cuentas, polizas, tipo, cuenta?.id);
  const rubros = RUBROS_DE_TIPO[tipo];

  const itemsPadre: Record<string, string> = {
    [NINGUNA]: "Sin cuenta padre (agrupadora)",
    ...Object.fromEntries(
      padres.map((padre) => [padre.id, `${padre.codigo} ${padre.nombre}`]),
    ),
  };
  const itemsMarca: Record<string, string> = {
    [NINGUNA]: "Sin marca",
    ...ETIQUETA_MARCA,
  };

  const guardar = useMutacion({
    ejecutar: (propuesta: CuentaValidada) => guardarCuentaContable(propuesta),
    exito: cuenta ? "Cuenta actualizada." : "Cuenta creada.",
  });

  const cambiarEstado = useMutacion({
    ejecutar: (objetivo: CuentaContable) =>
      guardarCuentaContable({ ...objetivo, activa: !objetivo.activa }),
    exito: (salida) => (salida.activa ? "Cuenta reactivada." : "Cuenta desactivada."),
  });

  async function enviar(valores: CuentaValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  function cambiarTipo(nuevo: TipoCuenta) {
    form.setValue("tipo", nuevo);
    form.setValue("naturaleza", NATURALEZA_DE_TIPO[nuevo]);
    form.setValue("rubro", RUBROS_DE_TIPO[nuevo][0]);
    form.setValue("padreId", null);
    form.clearErrors();
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{cuenta ? "Editar cuenta" : "Nueva cuenta"}</DialogTitle>
          <DialogDescription>
            Las subcuentas son las que se afectan en las pólizas; las cuentas sin padre
            solo agrupan.
          </DialogDescription>
        </DialogHeader>

        {deSistema ? (
          <p className="flex items-start gap-2 rounded-lg border border-borde bg-superficie-hundida px-3 py-2 text-sm text-texto-secundario">
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
            Es una cuenta de sistema: la usan las pólizas automáticas y no cambia su
            código, tipo ni naturaleza.
          </p>
        ) : conMovimientos ? (
          <p className="rounded-lg border border-borde bg-superficie-hundida px-3 py-2 text-sm text-texto-secundario">
            Tiene movimientos en pólizas vigentes: su tipo y su naturaleza ya no cambian.
          </p>
        ) : null}

        <form onSubmit={form.handleSubmit(enviar)} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <CampoFormulario
              etiqueta="Código"
              htmlFor="cuenta-codigo"
              requerido
              error={errors.codigo?.message}
              ayuda="Solo números."
            >
              <Input
                id="cuenta-codigo"
                inputMode="numeric"
                className="font-mono"
                readOnly={deSistema}
                aria-invalid={errors.codigo ? true : undefined}
                {...form.register("codigo")}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Nombre"
              htmlFor="cuenta-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="cuenta-nombre"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Tipo"
              htmlFor="cuenta-tipo"
              requerido
              error={errors.tipo?.message}
              ayuda={
                tieneHijas && !naturalezaBloqueada
                  ? "Tiene subcuentas: no cambia de tipo."
                  : undefined
              }
            >
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_TIPO_CUENTA}
                    value={field.value}
                    disabled={tipoBloqueado}
                    onValueChange={(valor) => {
                      if (valor) cambiarTipo(valor as TipoCuenta);
                    }}
                  >
                    <SelectTrigger
                      id="cuenta-tipo"
                      className="w-full"
                      aria-invalid={errors.tipo ? true : undefined}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIPOS_CUENTA.map((opcion) => (
                        <SelectItem key={opcion} value={opcion}>
                          {ETIQUETA_TIPO_CUENTA[opcion]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario etiqueta="Naturaleza" htmlFor="cuenta-naturaleza" requerido>
              <div id="cuenta-naturaleza">
                <Controller
                  control={form.control}
                  name="naturaleza"
                  render={({ field }) =>
                    naturalezaBloqueada ? (
                      <p className="flex h-control items-center text-sm text-texto">
                        {ETIQUETA_NATURALEZA[field.value]}
                      </p>
                    ) : (
                      <SegmentedControl<Naturaleza>
                        etiqueta="Naturaleza"
                        opciones={OPCIONES_NATURALEZA}
                        valor={field.value}
                        onChange={field.onChange}
                      />
                    )
                  }
                />
              </div>
            </CampoFormulario>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Rubro"
              htmlFor="cuenta-rubro"
              requerido
              error={errors.rubro?.message}
              ayuda="Dónde se presenta en el balance general."
            >
              <Controller
                control={form.control}
                name="rubro"
                render={({ field }) => (
                  <Select
                    items={ETIQUETA_RUBRO}
                    value={field.value}
                    disabled={rubros.length === 1}
                    onValueChange={(valor) => {
                      if (valor) field.onChange(valor as RubroCuenta);
                    }}
                  >
                    <SelectTrigger
                      id="cuenta-rubro"
                      className="w-full"
                      aria-invalid={errors.rubro ? true : undefined}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {rubros.map((rubro) => (
                        <SelectItem key={rubro} value={rubro}>
                          {ETIQUETA_RUBRO[rubro]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Cuenta padre"
              htmlFor="cuenta-padre"
              error={errors.padreId?.message}
              ayuda={
                tieneHijas
                  ? "Tiene subcuentas: sigue siendo agrupadora."
                  : "Una agrupadora del mismo tipo."
              }
            >
              <Controller
                control={form.control}
                name="padreId"
                render={({ field }) => (
                  <Select
                    items={itemsPadre}
                    value={field.value ?? NINGUNA}
                    disabled={tieneHijas}
                    onValueChange={(valor) =>
                      field.onChange(
                        valor === null || valor === NINGUNA ? null : String(valor),
                      )
                    }
                  >
                    <SelectTrigger
                      id="cuenta-padre"
                      className="w-full"
                      aria-invalid={errors.padreId ? true : undefined}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(itemsPadre).map(([valor, etiqueta]) => (
                        <SelectItem key={valor} value={valor}>
                          {etiqueta}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </CampoFormulario>
          </div>

          <CampoFormulario
            etiqueta="Marca para indicadores"
            htmlFor="cuenta-marca"
            ayuda="Opcional. Los indicadores financieros leen las cuentas marcadas."
          >
            <Controller
              control={form.control}
              name="marca"
              render={({ field }) => (
                <Select
                  items={itemsMarca}
                  value={field.value ?? NINGUNA}
                  onValueChange={(valor) =>
                    field.onChange(
                      valor === null || valor === NINGUNA
                        ? null
                        : (valor as MarcaIndicador),
                    )
                  }
                >
                  <SelectTrigger id="cuenta-marca" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NINGUNA}>Sin marca</SelectItem>
                    {MARCAS_INDICADOR.map((marca) => (
                      <SelectItem key={marca} value={marca}>
                        {ETIQUETA_MARCA[marca]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>

          {cuenta ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-borde px-4 py-3">
              <p className="max-w-sm text-sm text-texto-secundario">
                {!cuenta.activa
                  ? "Está inactiva: no aparece al capturar pólizas."
                  : desactivar.puede
                    ? "Está activa: aparece al capturar pólizas."
                    : `No se puede desactivar. ${desactivar.motivo}`}
              </p>
              <Button
                type="button"
                variant={cuenta.activa ? "destructive" : "outline"}
                disabled={cuenta.activa && !desactivar.puede}
                onClick={() => setConfirmando(true)}
              >
                {cuenta.activa ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                {cuenta.activa ? "Desactivar" : "Reactivar"}
              </Button>
            </div>
          ) : null}

          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar={cuenta ? "Guardar cambios" : "Crear cuenta"}
          />
        </form>

        {cuenta ? (
          <DialogoConfirmar
            abierto={confirmando}
            onAbiertoChange={setConfirmando}
            destructivo={cuenta.activa}
            titulo={
              cuenta.activa
                ? `¿Desactivar la cuenta ${cuenta.codigo}?`
                : `¿Reactivar la cuenta ${cuenta.codigo}?`
            }
            descripcion={
              cuenta.activa
                ? "Dejará de aparecer al capturar pólizas. Su historial se conserva."
                : "Volverá a aparecer al capturar pólizas."
            }
            textoConfirmar={cuenta.activa ? "Desactivar cuenta" : "Reactivar cuenta"}
            onConfirmar={async () => {
              const resultado = await cambiarEstado.ejecutar(cuenta);
              if (resultado.ok) {
                setConfirmando(false);
                onAbiertoChange(false);
              }
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
