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
import {
  CLASIFICACIONES_GASTO,
  ETIQUETA_CLASIFICACION,
  repoCategorias,
  repoProveedores,
  type ClasificacionGasto,
} from "@/modulos/catalogos";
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
import type { CuentaPorPagar } from "../dominio/tipos";
import { crearCuentaPorPagar, editarCuentaPorPagar } from "../datos/servicios";
import {
  cambiosDeCuentaPorPagar,
  cuentaPorPagarVacia,
  entradaDeCuentaPorPagar,
  esquemaCuentaPorPagar,
  formularioDeCuentaPorPagar,
  type CuentaPorPagarFormulario,
  type CuentaPorPagarValidada,
} from "./esquemas";

const OPCIONES_CLASIFICACION = CLASIFICACIONES_GASTO.map((clasificacion) => ({
  valor: clasificacion,
  etiqueta: ETIQUETA_CLASIFICACION[clasificacion],
}));

/**
 * Alta y edición de una cuenta por pagar. La categoría es de egreso y, al
 * elegirla, propone su clasificación; el vencimiento se sugiere con los días
 * de crédito del proveedor.
 */
export function DialogoCuentaPorPagar({
  abierto,
  onAbiertoChange,
  cuenta,
  cuentas,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  cuenta?: CuentaPorPagar;
  /** Cuentas cargadas en la pantalla, para validar el folio por proveedor. */
  cuentas: readonly CuentaPorPagar[];
}) {
  const proveedores = useLista(repoProveedores);
  const proyectos = useLista(repoProyectos);
  const categorias = useLista(repoCategorias);
  const conProyectos = useModuloActivo("proyectos");
  const { sucursalActivaId } = useSesion();
  const permitida = edicionPermitida(cuenta);
  const fechaHoy = hoy();

  const sucursalId = cuenta?.sucursalId ?? sucursalActivaId;
  const esquema = useMemo(
    () =>
      esquemaCuentaPorPagar(
        cuentas.filter((c) => sucursalId === null || c.sucursalId === sucursalId),
        cuenta?.id,
      ),
    [cuentas, sucursalId, cuenta?.id],
  );
  const form = useForm<CuentaPorPagarFormulario, unknown, CuentaPorPagarValidada>({
    resolver: zodResolver(esquema),
    defaultValues: cuenta
      ? formularioDeCuentaPorPagar(cuenta)
      : cuentaPorPagarVacia(fechaHoy),
  });
  const { errors } = form.formState;
  const [proveedorId, fechaEmision, moneda, subtotal, modoIva, ivaMonto] = useWatch({
    control: form.control,
    name: ["proveedorId", "fechaEmision", "moneda", "subtotal", "modoIva", "ivaMonto"],
  });

  useEffect(() => {
    if (abierto) {
      form.reset(
        cuenta ? formularioDeCuentaPorPagar(cuenta) : cuentaPorPagarVacia(fechaHoy),
      );
    }
  }, [abierto, cuenta, fechaHoy, form]);

  const proveedor = proveedores.datos.find((p) => p.id === proveedorId);
  const sugerido =
    proveedor && fechaEmision
      ? vencimientoSugerido(fechaEmision, proveedor.diasCredito)
      : undefined;

  function proponerVencimiento(nuevoProveedorId: string, nuevaEmision: string) {
    const elegido = proveedores.datos.find((p) => p.id === nuevoProveedorId);
    if (elegido && nuevaEmision && !form.getFieldState("fechaVencimiento").isDirty) {
      form.setValue(
        "fechaVencimiento",
        vencimientoSugerido(nuevaEmision, elegido.diasCredito),
      );
    }
  }

  const opcionesProveedor = proveedores.datos
    .filter((p) => p.activo || p.id === cuenta?.proveedorId)
    .map((p) => ({ valor: p.id, etiqueta: p.nombre, descripcion: p.rfc }));
  const opcionesProyecto = proyectos.datos.map((p) => ({
    valor: p.id,
    etiqueta: `${p.clave} · ${p.nombre}`,
  }));
  // En cuentas de otro módulo la clasificación la fija su documento: solo categorías de ella.
  const categoriasEgreso = categorias.datos.filter(
    (c) =>
      c.tipo === "EGRESO" &&
      (c.activa || c.id === cuenta?.categoriaId) &&
      (permitida.proyecto ||
        cuenta?.clasificacion === undefined ||
        c.clasificacion === cuenta.clasificacion),
  );
  const opcionesCategoria = categoriasEgreso.map((c) => ({
    valor: c.id,
    etiqueta: c.nombre,
  }));

  const guardar = useMutacion({
    ejecutar: (valores: CuentaPorPagarValidada) =>
      cuenta
        ? editarCuentaPorPagar(cuenta.id, cambiosDeCuentaPorPagar(valores, cuenta))
        : crearCuentaPorPagar(entradaDeCuentaPorPagar(valores)),
    exito: (salida) =>
      cuenta ? `Cuenta ${salida.folio} actualizada.` : `Cuenta ${salida.folio} creada.`,
  });

  async function enviar(valores: CuentaPorPagarValidada) {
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
            {cuenta ? `Editar cuenta ${cuenta.folio}` : "Nueva cuenta por pagar"}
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
          {cuenta ? <AvisoOrigen origen={cuenta.origen} tercero="proveedor" /> : null}
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Proveedor"
              htmlFor="cxp-proveedor"
              requerido
              error={errors.proveedorId?.message}
            >
              <Controller
                control={form.control}
                name="proveedorId"
                render={({ field }) => (
                  <SelectorBuscable
                    id="cxp-proveedor"
                    opciones={opcionesProveedor}
                    valor={field.value || undefined}
                    onChange={(valor) => {
                      field.onChange(valor);
                      proponerVencimiento(valor, form.getValues("fechaEmision"));
                      void form.trigger("folio");
                    }}
                    marcador="Elige el proveedor"
                    vacio="Ningún proveedor activo coincide."
                    disabled={!permitida.datosFiscales}
                    aria-invalid={errors.proveedorId ? true : undefined}
                  />
                )}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Folio de la factura"
            htmlFor="cxp-folio"
            requerido
            error={errors.folio?.message}
          >
            <Input
              id="cxp-folio"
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
                id="cxp-moneda"
                valor={field.value}
                onChange={field.onChange}
                disabled={!permitida.moneda}
                ayuda={
                  cuenta && cuenta.pagado > 0
                    ? "No cambia porque ya tiene pagos."
                    : undefined
                }
              />
            )}
          />
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Descripción"
              htmlFor="cxp-descripcion"
              requerido
              error={errors.descripcion?.message}
            >
              <Input
                id="cxp-descripcion"
                aria-invalid={errors.descripcion ? true : undefined}
                {...form.register("descripcion")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Emisión"
            htmlFor="cxp-emision"
            requerido
            error={errors.fechaEmision?.message}
          >
            <Input
              id="cxp-emision"
              type="date"
              disabled={!permitida.datosFiscales}
              aria-invalid={errors.fechaEmision ? true : undefined}
              {...form.register("fechaEmision", {
                onChange: (evento: { target: { value: string } }) =>
                  proponerVencimiento(form.getValues("proveedorId"), evento.target.value),
              })}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Vencimiento"
            htmlFor="cxp-vencimiento"
            error={errors.fechaVencimiento?.message}
            ayuda={
              sugerido && proveedor
                ? `Sugerido: ${formatFecha(sugerido)} (${proveedor.diasCredito} días de crédito).`
                : "Vacío: se calcula con los días de crédito del proveedor."
            }
          >
            <Input
              id="cxp-vencimiento"
              type="date"
              aria-invalid={errors.fechaVencimiento ? true : undefined}
              {...form.register("fechaVencimiento")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CamposImportes
              idBase="cxp"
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
          <CampoFormulario
            etiqueta="Categoría de egreso"
            htmlFor="cxp-categoria"
            ayuda="Al elegirla se propone su clasificación."
          >
            <Controller
              control={form.control}
              name="categoriaId"
              render={({ field }) => (
                <SelectOpcional
                  id="cxp-categoria"
                  valor={field.value}
                  onChange={(valor) => {
                    field.onChange(valor);
                    const clasificacion = categoriasEgreso.find(
                      (c) => c.id === valor,
                    )?.clasificacion;
                    if (clasificacion && permitida.proyecto) {
                      form.setValue("clasificacion", clasificacion, {
                        shouldDirty: true,
                      });
                    }
                  }}
                  opciones={opcionesCategoria}
                  ninguna="Sin categoría"
                />
              )}
            />
          </CampoFormulario>
          <CampoFormulario etiqueta="Clasificación" htmlFor="cxp-clasificacion">
            <Controller
              control={form.control}
              name="clasificacion"
              render={({ field }) => (
                <SelectOpcional
                  id="cxp-clasificacion"
                  valor={field.value ?? ""}
                  onChange={(valor) => field.onChange(valor as ClasificacionGasto | "")}
                  opciones={OPCIONES_CLASIFICACION}
                  ninguna="Sin clasificación"
                  disabled={!permitida.proyecto}
                />
              )}
            />
          </CampoFormulario>
          {conProyectos ? (
            <div className="sm:col-span-2">
              <CampoFormulario etiqueta="Proyecto" htmlFor="cxp-proyecto">
                <Controller
                  control={form.control}
                  name="proyectoId"
                  render={({ field }) => (
                    <SelectOpcional
                      id="cxp-proyecto"
                      valor={field.value}
                      onChange={field.onChange}
                      opciones={opcionesProyecto}
                      ninguna="Sin proyecto"
                      disabled={!permitida.proyecto}
                    />
                  )}
                />
              </CampoFormulario>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Notas"
              htmlFor="cxp-notas"
              error={errors.notas?.message}
            >
              <Textarea id="cxp-notas" {...form.register("notas")} />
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
