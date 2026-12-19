"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { UserPlus } from "lucide-react";

import { AccionesFormulario, CampoFormulario, MoneyAmount } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Categoria, Cliente, Proveedor } from "@/modulos/catalogos";
import type { Proyecto } from "@/modulos/proyectos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { SelectOpcional } from "../comun/campos-cuenta";
import { Dato } from "../comun/piezas";
import { categoriaSugerida, terceroDeFactura } from "../dominio/buzon";
import { vencimientoSugerido } from "../dominio/cuentas";
import type { CuentaPorCobrar, CuentaPorPagar, FacturaSat } from "../dominio/tipos";
import {
  MENSAJE_ALTA_CLIENTE,
  MENSAJE_CLIENTE_INACTIVO,
  MENSAJE_PIDE_ALTA_PROVEEDOR,
  MENSAJE_PROVEEDOR_INACTIVO,
  darDeAltaProveedorDeFactura,
  registrarFacturaSat,
} from "../datos/servicios-buzon";
import { avisoDeRegistro, type PolizaAlRegistrar } from "./agregados";
import {
  datosDeRegistro,
  esquemaRegistro,
  registroVacio,
  type RegistroFormulario,
} from "./esquemas";

function Aviso({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-md border border-borde bg-superficie-hundida px-3 py-2 text-sm text-texto"
    >
      {children}
    </p>
  );
}

/**
 * Lo que se hace con la cuenta recién registrada (la póliza sugerida de la
 * contabilidad automática): devuelve el folio de la póliza, o nada.
 */
export type AlRegistrarFactura = (
  cuenta: CuentaPorCobrar | CuentaPorPagar,
) => Promise<{ folio: string } | undefined>;

/** Corre `alRegistrar` sin dejar que su fallo deshaga el registro, que ya ocurrió. */
async function polizaAlRegistrar(
  alRegistrar: AlRegistrarFactura | undefined,
  cuenta: CuentaPorCobrar | CuentaPorPagar,
): Promise<PolizaAlRegistrar> {
  if (!alRegistrar) return { tipo: "SIN_POLIZA" };
  try {
    const poliza = await alRegistrar(cuenta);
    return poliza ? { tipo: "SUGERIDA", folio: poliza.folio } : { tipo: "SIN_POLIZA" };
  } catch (error) {
    return {
      tipo: "ERROR",
      motivo: error instanceof Error ? error.message : "error desconocido.",
    };
  }
}

/**
 * Registrar una factura del buzón como cuenta. Si el emisor de una recibida no
 * está en el catálogo, un primer paso lo da de alta (solo con permiso); una
 * emitida a un cliente que no existe, o un tercero inactivo, no se registra.
 * `alRegistrar` se llama solo después de registrar con éxito.
 */
export function DialogoRegistrar({
  abierto,
  onAbiertoChange,
  factura,
  proveedores,
  clientes,
  categorias,
  proyectos,
  cuentasPorPagar,
  alRegistrar,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  factura: FacturaSat;
  proveedores: readonly Proveedor[];
  clientes: readonly Cliente[];
  categorias: readonly Categoria[];
  proyectos: readonly Proyecto[];
  cuentasPorPagar: readonly CuentaPorPagar[];
  alRegistrar?: AlRegistrarFactura;
}) {
  const { sucursalActivaId } = useSesion();
  const puedeDarDeAlta = usePermiso("catalogos.proveedores.crear");
  const conProyectos = useModuloActivo("proyectos");
  const recibida = factura.tipo === "RECIBIDA";
  const tercero = terceroDeFactura(factura, proveedores, clientes);
  const sugerido = tercero
    ? vencimientoSugerido(factura.fecha, tercero.diasCredito)
    : undefined;

  const categoriaInicial =
    recibida && tercero
      ? categoriaSugerida(tercero.id, cuentasPorPagar, categorias)
      : undefined;

  const esquema = useMemo(() => esquemaRegistro(factura.fecha), [factura.fecha]);
  const form = useForm<RegistroFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: registroVacio(sugerido, categoriaInicial),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(registroVacio(sugerido, categoriaInicial));
    }
  }, [abierto, sugerido, categoriaInicial, form]);

  const darDeAlta = useMutacion({
    ejecutar: () => darDeAltaProveedorDeFactura(factura.id),
    exito: (proveedor) => `${proveedor.nombre} quedó dado de alta como proveedor.`,
  });
  const registrar = useMutacion({
    ejecutar: async (valores: RegistroFormulario) => {
      const cuenta = await registrarFacturaSat(factura.id, datosDeRegistro(valores));
      return { cuenta, poliza: await polizaAlRegistrar(alRegistrar, cuenta) };
    },
    exito: ({ cuenta, poliza }) => avisoDeRegistro(recibida, cuenta, poliza),
  });

  async function enviar(valores: RegistroFormulario) {
    const resultado = await registrar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  const opcionesCategoria = categorias
    .filter((c) => c.activa && c.tipo === (recibida ? "EGRESO" : "INGRESO"))
    .map((c) => ({ valor: c.id, etiqueta: c.nombre }));
  const opcionesProyecto = proyectos
    .filter((p) => recibida || p.clienteId === tercero?.id)
    .map((p) => ({ valor: p.id, etiqueta: `${p.clave} · ${p.nombre}` }));

  /** Lo que impide registrar, o `null` si se puede. */
  function bloqueo() {
    if (!tercero) {
      if (!recibida) {
        return <Aviso>{MENSAJE_ALTA_CLIENTE}.</Aviso>;
      }
      return puedeDarDeAlta ? (
        <div className="flex flex-col gap-3 rounded-md border border-borde p-3">
          <p className="text-sm">
            El emisor no está en tu catálogo de proveedores. Primero dalo de alta con los
            datos de la factura (30 días de crédito); después podrás registrarla.
          </p>
          <Button
            variant="outline"
            className="self-start"
            disabled={darDeAlta.pendiente}
            onClick={() => void darDeAlta.ejecutar(undefined)}
          >
            <UserPlus aria-hidden />
            Dar de alta al proveedor
          </Button>
        </div>
      ) : (
        <Aviso>{MENSAJE_PIDE_ALTA_PROVEEDOR}: el emisor no está en el catálogo.</Aviso>
      );
    }
    if (!tercero.activo) {
      return (
        <Aviso>{recibida ? MENSAJE_PROVEEDOR_INACTIVO : MENSAJE_CLIENTE_INACTIVO}.</Aviso>
      );
    }
    if (sucursalActivaId === null) {
      return (
        <Aviso>
          Estás viendo todas las sucursales: elige una en la barra superior para registrar
          la factura en ella.
        </Aviso>
      );
    }
    return null;
  }

  const impedimento = bloqueo();

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !registrar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Registrar factura {factura.folio}</DialogTitle>
          <DialogDescription>
            {recibida
              ? "Se crea una cuenta por pagar al proveedor emisor."
              : "Se crea una cuenta por cobrar al cliente receptor."}
          </DialogDescription>
        </DialogHeader>
        <dl className="rounded-md border border-borde px-3 py-1.5">
          <Dato etiqueta={recibida ? "Emisor" : "Receptor"}>
            {recibida ? factura.nombreEmisor : factura.nombreReceptor}
            <span className="ml-1.5 font-mono text-xs text-texto-secundario">
              {recibida ? factura.rfcEmisor : factura.rfcReceptor}
            </span>
          </Dato>
          <Dato etiqueta="Fecha">{formatFecha(factura.fecha)}</Dato>
          <Dato etiqueta="Concepto">{factura.concepto}</Dato>
          <Dato etiqueta="Total">
            <MoneyAmount
              valor={factura.total}
              moneda={factura.moneda}
              className="font-medium"
            />
          </Dato>
        </dl>

        {impedimento ?? (
          <form
            onSubmit={form.handleSubmit(enviar)}
            noValidate
            className="grid gap-4 sm:grid-cols-2"
          >
            <CampoFormulario
              etiqueta={recibida ? "Categoría de egreso" : "Categoría de ingreso"}
              htmlFor="registro-categoria"
            >
              <Controller
                control={form.control}
                name="categoriaId"
                render={({ field }) => (
                  <SelectOpcional
                    id="registro-categoria"
                    valor={field.value}
                    onChange={field.onChange}
                    opciones={opcionesCategoria}
                    ninguna="Sin categoría"
                  />
                )}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Vencimiento"
              htmlFor="registro-vencimiento"
              error={errors.fechaVencimiento?.message}
              ayuda={
                sugerido && tercero
                  ? `Sugerido con ${tercero.diasCredito} días de crédito.`
                  : undefined
              }
            >
              <Input
                id="registro-vencimiento"
                type="date"
                min={factura.fecha}
                aria-invalid={errors.fechaVencimiento ? true : undefined}
                {...form.register("fechaVencimiento")}
              />
            </CampoFormulario>
            {conProyectos ? (
              <div className="sm:col-span-2">
                <CampoFormulario etiqueta="Proyecto" htmlFor="registro-proyecto">
                  <Controller
                    control={form.control}
                    name="proyectoId"
                    render={({ field }) => (
                      <SelectOpcional
                        id="registro-proyecto"
                        valor={field.value}
                        onChange={field.onChange}
                        opciones={opcionesProyecto}
                        ninguna="Sin proyecto"
                      />
                    )}
                  />
                </CampoFormulario>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <AccionesFormulario
                onCancelar={() => onAbiertoChange(false)}
                pendiente={registrar.pendiente}
                textoGuardar="Registrar factura"
              />
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
