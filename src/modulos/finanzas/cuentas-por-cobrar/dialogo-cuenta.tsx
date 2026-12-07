"use client";

import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  AccionesFormulario,
  CampoFormulario,
  SelectorBuscable,
} from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { repoCategorias, repoClientes } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { AvisoOrigen, CampoMonedaCuenta, SelectOpcional } from "../comun/campos-cuenta";
import { edicionPermitida } from "../comun/esquemas";
import { CamposImportes } from "../comun/importes";
import { vencimientoSugerido } from "../dominio/cuentas";
import type { CuentaPorCobrar } from "../dominio/tipos";
import { crearCuentaPorCobrar, editarCuentaPorCobrar } from "../datos/servicios";
import {
  cambiosDeCuentaPorCobrar,
  cuentaPorCobrarVacia,
  entradaDeCuentaPorCobrar,
  esquemaCuentaPorCobrar,
  formularioDeCuentaPorCobrar,
  type CuentaPorCobrarFormulario,
  type CuentaPorCobrarValidada,
} from "./esquemas";

/**
 * Alta y edición de una cuenta por cobrar. El vencimiento se sugiere con los
 * días de crédito del cliente; en cuentas de otro módulo solo se editan los
 * datos generales (decisión 13).
 */
export function DialogoCuentaPorCobrar({
  abierto,
  onAbiertoChange,
  cuenta,
  cuentas,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta?: CuentaPorCobrar;
  /** Cuentas cargadas en la pantalla, para validar que el folio no se repita. */
  cuentas: readonly CuentaPorCobrar[];
}) {
  const clientes = useLista(repoClientes);
  const proyectos = useLista(repoProyectos);
  const categorias = useLista(repoCategorias);
  const conProyectos = useModuloActivo("proyectos");
  const { sucursalActivaId } = useSesion();
  const permitida = edicionPermitida(cuenta);
  const fechaHoy = hoy();

  const sucursalId = cuenta?.sucursalId ?? sucursalActivaId;
  const esquema = useMemo(
    () =>
      esquemaCuentaPorCobrar(
        cuentas.filter((c) => sucursalId === null || c.sucursalId === sucursalId),
        cuenta?.id,
      ),
    [cuentas, sucursalId, cuenta?.id],
  );
  const form = useForm<CuentaPorCobrarFormulario, unknown, CuentaPorCobrarValidada>({
    resolver: zodResolver(esquema),
    defaultValues: cuenta
      ? formularioDeCuentaPorCobrar(cuenta)
      : cuentaPorCobrarVacia(fechaHoy),
  });
  const { errors } = form.formState;
  const [clienteId, fechaEmision, moneda, subtotal, modoIva, ivaMonto] = useWatch({
    control: form.control,
    name: ["clienteId", "fechaEmision", "moneda", "subtotal", "modoIva", "ivaMonto"],
  });

  useEffect(() => {
    if (abierto) {
      form.reset(
        cuenta ? formularioDeCuentaPorCobrar(cuenta) : cuentaPorCobrarVacia(fechaHoy),
      );
    }
  }, [abierto, cuenta, fechaHoy, form]);

  const cliente = clientes.datos.find((c) => c.id === clienteId);
  const sugerido =
    cliente && fechaEmision
      ? vencimientoSugerido(fechaEmision, cliente.diasCredito)
      : undefined;

  /** Al cambiar cliente o emisión, propone el vencimiento si no se capturó a mano. */
  function proponerVencimiento(nuevoClienteId: string, nuevaEmision: string) {
    const elegido = clientes.datos.find((c) => c.id === nuevoClienteId);
    if (elegido && nuevaEmision && !form.getFieldState("fechaVencimiento").isDirty) {
      form.setValue(
        "fechaVencimiento",
        vencimientoSugerido(nuevaEmision, elegido.diasCredito),
      );
    }
  }

  const opcionesCliente = clientes.datos
    .filter((c) => c.activo || c.id === cuenta?.clienteId)
    .map((c) => ({ valor: c.id, etiqueta: c.nombre, descripcion: c.rfc }));
  const opcionesProyecto = proyectos.datos
    .filter((p) => p.clienteId === clienteId || p.id === cuenta?.proyectoId)
    .map((p) => ({ valor: p.id, etiqueta: `${p.clave} · ${p.nombre}` }));
  const opcionesCategoria = categorias.datos
    .filter((c) => c.tipo === "INGRESO" && (c.activa || c.id === cuenta?.categoriaId))
    .map((c) => ({ valor: c.id, etiqueta: c.nombre }));

  const guardar = useMutacion({
    ejecutar: (valores: CuentaPorCobrarValidada) =>
      cuenta
        ? editarCuentaPorCobrar(cuenta.id, cambiosDeCuentaPorCobrar(valores, cuenta))
        : crearCuentaPorCobrar(entradaDeCuentaPorCobrar(valores)),
    exito: (salida) =>
      cuenta ? `Cuenta ${salida.folio} actualizada.` : `Cuenta ${salida.folio} creada.`,
  });

  async function enviar(valores: CuentaPorCobrarValidada) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="lg">
        <DialogHeader>
          <DialogTitle>
            {cuenta ? `Editar cuenta ${cuenta.folio}` : "Nueva cuenta por cobrar"}
          </DialogTitle>
          <DialogDescription>
            {cuenta
              ? "Los campos con asterisco son obligatorios."
              : "Se registra en la sucursal activa. Los campos con asterisco son obligatorios."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          {cuenta ? <AvisoOrigen origen={cuenta.origen} tercero="cliente" /> : null}
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Cliente"
              htmlFor="cxc-cliente"
              requerido
              error={errors.clienteId?.message}
            >
              <Controller
                control={form.control}
                name="clienteId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="cxc-cliente"
                    opciones={opcionesCliente}
                    valor={field.value || undefined}
                    onChange={(valor) => {
                      field.onChange(valor);
                      proponerVencimiento(valor, form.getValues("fechaEmision"));
                    }}
                    marcador="Elige el cliente"
                    vacio="Ningún cliente activo coincide."
                    disabled={!permitida.datosFiscales}
                    aria-invalid={errors.clienteId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Folio de la factura"
            htmlFor="cxc-folio"
            requerido
            error={errors.folio?.message}
          >
            <Input
              id="cxc-folio"
              className="font-mono"
              autoComplete="off"
              disabled={!permitida.datosFiscales}
              aria-invalid={errors.folio ? true : undefined}
              {...form.register("folio")}
            />
          </CampoFormulario>
          <Controller
            control={form.control}
            name="moneda"
            render={({ field }) => (
              <CampoMonedaCuenta
                id="cxc-moneda"
                valor={field.value}
                onChange={field.onChange}
                disabled={!permitida.moneda}
                ayuda={
                  cuenta && cuenta.pagado > 0
                    ? "No cambia porque ya tiene cobros."
                    : undefined
                }
              />
            )}
          />
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Descripción"
              htmlFor="cxc-descripcion"
              requerido
              error={errors.descripcion?.message}
            >
              <Input
                id="cxc-descripcion"
                aria-invalid={errors.descripcion ? true : undefined}
                {...form.register("descripcion")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Emisión"
            htmlFor="cxc-emision"
            requerido
            error={errors.fechaEmision?.message}
          >
            <Input
              id="cxc-emision"
              type="date"
              disabled={!permitida.datosFiscales}
              aria-invalid={errors.fechaEmision ? true : undefined}
              {...form.register("fechaEmision", {
                onChange: (evento: { target: { value: string } }) =>
                  proponerVencimiento(form.getValues("clienteId"), evento.target.value),
              })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Vencimiento"
            htmlFor="cxc-vencimiento"
            error={errors.fechaVencimiento?.message}
            ayuda={
              sugerido && cliente
                ? `Sugerido: ${formatFecha(sugerido)} (${cliente.diasCredito} días de crédito).`
                : "Vacío: se calcula con los días de crédito del cliente."
            }
          >
            <Input
              id="cxc-vencimiento"
              type="date"
              aria-invalid={errors.fechaVencimiento ? true : undefined}
              {...form.register("fechaVencimiento")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CamposImportes
              idBase="cxc"
              moneda={moneda}
              subtotal={subtotal}
              modoIva={modoIva}
              ivaMonto={ivaMonto}
              onSubtotal={(valor) =>
                form.setValue("subtotal", valor, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              onModoIva={(modo) => form.setValue("modoIva", modo, { shouldDirty: true })}
              onIvaMonto={(valor) =>
                form.setValue("ivaMonto", valor, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              errorSubtotal={errors.subtotal?.message}
              errorIva={errors.ivaMonto?.message}
              deshabilitado={!permitida.datosFiscales}
            />
          </div>
          {conProyectos ? (
            <CampoFormulario
              etiqueta="Proyecto"
              htmlFor="cxc-proyecto"
              ayuda={clienteId ? undefined : "Elige primero el cliente."}
            >
              <Controller
                control={form.control}
                name="proyectoId"
                render={({ field }) => (
                  <SelectOpcional
                    id="cxc-proyecto"
                    valor={field.value}
                    onChange={field.onChange}
                    opciones={opcionesProyecto}
                    ninguna="Sin proyecto"
                    disabled={!permitida.proyecto}
                  />
                )}
              />
            </CampoFormulario>
          ) : null}
          <CampoFormulario etiqueta="Categoría de ingreso" htmlFor="cxc-categoria">
            <Controller
              control={form.control}
              name="categoriaId"
              render={({ field }) => (
                <SelectOpcional
                  id="cxc-categoria"
                  valor={field.value}
                  onChange={field.onChange}
                  opciones={opcionesCategoria}
                  ninguna="Sin categoría"
                />
              )}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="cxc-notas"
              error={errors.notas?.message}
            >
              <Textarea id="cxc-notas" {...form.register("notas")} />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={cuenta ? "Guardar cambios" : "Crear cuenta"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
