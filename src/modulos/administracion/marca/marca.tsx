"use client";

import { useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import {
  HandCoins,
  ImageUp,
  LayoutDashboard,
  RotateCcw,
  Trash2,
  Users,
} from "lucide-react";

import {
  CampoFormulario,
  DialogoConfirmar,
  GraficaBarras,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMonedaCompacta } from "@/nucleo/formato";
import {
  MARCA_INICIAL,
  tonosParaMarca,
  useConfiguracion,
  type Marca,
  type TonosMarcaPorTema,
} from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import {
  contrasteSobre,
  esHexValido,
  normalizarHex,
  variablesDeMarca,
} from "@/nucleo/tema/color";
import { MARCAS_SUGERIDAS } from "@/nucleo/tema/marcas-sugeridas";
import { cn } from "@/lib/utils";

import {
  TIPOS_LOGO,
  errorDeArchivoLogo,
  esquemaMarca,
  type MarcaFormulario,
} from "./esquemas";

const DATOS_VISTA_PREVIA = [
  { mes: "sep", venta: 2.3, meta: 2.5 },
  { mes: "oct", venta: 2.8, meta: 2.5 },
  { mes: "nov", venta: 2.9, meta: 2.6 },
  { mes: "dic", venta: 1.9, meta: 2.6 },
];

/** Miniatura del ERP con la marca en edición, en un tema forzado. */
function VistaPrevia({
  tema,
  marca,
  tonos,
}: {
  tema: "claro" | "oscuro";
  marca: Pick<Marca, "nombre" | "lema" | "logo">;
  tonos: TonosMarcaPorTema;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-borde bg-fondo text-texto",
        tema === "oscuro" ? "dark" : "tema-claro",
      )}
      style={variablesDeMarca(tonos) as CSSProperties}
    >
      <div className="flex">
        <div className="flex w-12 shrink-0 flex-col items-center gap-1.5 border-r border-borde bg-superficie py-2">
          {marca.logo ? (
            <Image
              src={marca.logo}
              alt=""
              width={28}
              height={28}
              unoptimized
              className="size-7 rounded-md object-contain"
            />
          ) : (
            <span className="flex size-7 items-center justify-center rounded-md bg-marca text-xs font-semibold text-marca-texto">
              {(marca.nombre.trim() || "?").slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="relative mt-1 flex size-8 items-center justify-center rounded-md bg-marca-sutil text-marca before:absolute before:top-1.5 before:bottom-1.5 before:-left-2 before:w-0.5 before:rounded-full before:bg-marca">
            <LayoutDashboard aria-hidden className="size-4" />
          </span>
          <span className="flex size-8 items-center justify-center text-texto-secundario">
            <HandCoins aria-hidden className="size-4" />
          </span>
          <span className="flex size-8 items-center justify-center text-texto-secundario">
            <Users aria-hidden className="size-4" />
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-3 p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {marca.nombre || "Sin nombre"}
            </p>
            <p className="truncate text-xs text-texto-secundario">
              {marca.lema || "Sin lema"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" tabIndex={-1}>
              Registrar cobro
            </Button>
            <StatusChip tono="verde" etiqueta="Pagada" />
          </div>
          <div className="rounded-md border border-borde bg-superficie p-2">
            <GraficaBarras
              etiqueta={`Vista previa de una gráfica en tema ${tema}`}
              datos={DATOS_VISTA_PREVIA}
              claveX="mes"
              alto={110}
              formatoValor={(n) => formatMonedaCompacta(n * 1_000_000)}
              series={[
                { clave: "venta", etiqueta: "Venta", tono: "serie1" },
                { clave: "meta", etiqueta: "Meta", tono: "serie6" },
              ]}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Pantalla de Marca: nombre, lema, color y logo, con vista previa en claro y en oscuro. */
export function PantallaMarca() {
  const { marca, fijarMarca } = useConfiguracion();
  const puedeEditar = usePermiso("administracion.marca.editar");
  const [confirmarRestablecer, setConfirmarRestablecer] = useState(false);
  const entradaLogo = useRef<HTMLInputElement>(null);

  const form = useForm<MarcaFormulario>({
    resolver: zodResolver(esquemaMarca),
    defaultValues: {
      nombre: marca.nombre,
      lema: marca.lema,
      colorPrimario: marca.colorPrimario,
      logo: marca.logo,
    },
  });
  const { errors, isDirty } = form.formState;
  const [nombre, lema, colorPrimario, logo] = useWatch({
    control: form.control,
    name: ["nombre", "lema", "colorPrimario", "logo"],
  });
  const colorVista = esHexValido(colorPrimario)
    ? normalizarHex(colorPrimario)
    : marca.colorPrimario;
  const tonos = tonosParaMarca(colorVista);

  const guardar = useMutacion({
    ejecutar: async (nueva: Marca) => {
      fijarMarca(nueva);
      await registrarEvento({
        accion: "CONFIGURACION",
        coleccion: "nucleo.configuracion",
        etiqueta: "Configuración",
        descripcion: `Actualizó la marca: ${nueva.nombre}, color ${nueva.colorPrimario}${nueva.logo ? ", con logo" : ", sin logo"}.`,
      });
      return nueva;
    },
    exito: "Marca guardada.",
  });

  const restablecer = useMutacion({
    ejecutar: async () => {
      fijarMarca(MARCA_INICIAL);
      await registrarEvento({
        accion: "CONFIGURACION",
        coleccion: "nucleo.configuracion",
        etiqueta: "Configuración",
        descripcion: "Restableció la marca inicial.",
      });
    },
    exito: "Se restableció la marca inicial.",
  });

  async function enviar(valores: MarcaFormulario) {
    const nueva: Marca = {
      nombre: valores.nombre,
      lema: valores.lema,
      colorPrimario: normalizarHex(valores.colorPrimario),
      ...(valores.logo ? { logo: valores.logo } : {}),
    };
    const resultado = await guardar.ejecutar(nueva);
    if (resultado.ok) {
      form.reset({ ...nueva, logo: nueva.logo });
    }
  }

  function elegirColor(color: string) {
    form.setValue("colorPrimario", color, { shouldDirty: true, shouldValidate: true });
  }

  function leerLogo(archivo: File | undefined) {
    if (!archivo) return;
    const error = errorDeArchivoLogo(archivo);
    if (error) {
      form.setError("logo", { message: error });
      return;
    }
    const lector = new FileReader();
    lector.onload = () => {
      if (typeof lector.result === "string") {
        form.setValue("logo", lector.result, { shouldDirty: true, shouldValidate: true });
      }
    };
    lector.readAsDataURL(archivo);
  }

  return (
    <>
      <PageHeader
        titulo="Marca"
        descripcion="Nombre, lema, color y logo con que se presenta el ERP."
        acciones={
          <SoloConPermiso permiso="administracion.marca.editar">
            <Button variant="outline" onClick={() => setConfirmarRestablecer(true)}>
              <RotateCcw aria-hidden />
              Restablecer marca
            </Button>
            <Button
              type="submit"
              form="formulario-marca"
              disabled={!isDirty || guardar.pendiente}
            >
              {guardar.pendiente ? "Guardando…" : "Guardar cambios"}
            </Button>
          </SoloConPermiso>
        }
      />

      {!puedeEditar ? (
        <p className="rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm text-texto-secundario">
          Solo lectura: tu rol puede ver la marca, pero no cambiarla.
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,440px)]">
        <SectionCard titulo="Identidad">
          <form id="formulario-marca" onSubmit={form.handleSubmit(enviar)} noValidate>
            <fieldset disabled={!puedeEditar} className="grid gap-5 disabled:opacity-80">
              <CampoFormulario
                etiqueta="Nombre"
                htmlFor="marca-nombre"
                requerido
                error={errors.nombre?.message}
              >
                <Input
                  id="marca-nombre"
                  aria-invalid={errors.nombre ? true : undefined}
                  {...form.register("nombre")}
                />
              </CampoFormulario>
              <CampoFormulario
                etiqueta="Lema"
                htmlFor="marca-lema"
                error={errors.lema?.message}
                ayuda="Aparece en la pantalla de entrada."
              >
                <Input
                  id="marca-lema"
                  aria-invalid={errors.lema ? true : undefined}
                  {...form.register("lema")}
                />
              </CampoFormulario>

              <CampoFormulario
                etiqueta="Color primario"
                htmlFor="marca-color"
                requerido
                error={errors.colorPrimario?.message}
                ayuda={
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    Se ajusta solo para leerse bien en claro y en oscuro. Texto encima:
                    <span
                      aria-hidden
                      className="rounded-md px-1 font-medium"
                      style={{
                        backgroundColor: tonos.claro.primario,
                        color: contrasteSobre(tonos.claro.primario),
                      }}
                    >
                      Aa
                    </span>
                  </span>
                }
              >
                <div className="space-y-3">
                  <div
                    role="radiogroup"
                    aria-label="Colores sugeridos"
                    className="flex flex-wrap gap-2"
                  >
                    {MARCAS_SUGERIDAS.map((sugerida) => {
                      const elegida =
                        esHexValido(colorPrimario) &&
                        normalizarHex(colorPrimario) === sugerida.color;
                      return (
                        <button
                          key={sugerida.color}
                          type="button"
                          role="radio"
                          aria-checked={elegida}
                          aria-label={sugerida.nombre}
                          title={sugerida.nombre}
                          onClick={() => elegirColor(sugerida.color)}
                          className={cn(
                            "size-8 cursor-pointer rounded-md border border-borde transition-transform duration-150 ease-salida disabled:cursor-not-allowed max-lg:size-11",
                            elegida &&
                              "ring-2 ring-texto ring-offset-2 ring-offset-superficie",
                          )}
                          style={{ backgroundColor: sugerida.color }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Elegir otro color"
                      value={colorVista}
                      onChange={(evento) => elegirColor(evento.target.value)}
                      className="h-control w-12 cursor-pointer rounded-md border border-borde-fuerte bg-superficie p-1 disabled:cursor-not-allowed"
                    />
                    <Input
                      id="marca-color"
                      className="w-32 font-mono"
                      aria-invalid={errors.colorPrimario ? true : undefined}
                      {...form.register("colorPrimario")}
                    />
                  </div>
                </div>
              </CampoFormulario>

              <CampoFormulario
                etiqueta="Logo"
                htmlFor="marca-logo"
                error={errors.logo?.message}
                ayuda="PNG, JPG o SVG de hasta 200 KB. Se guarda en este navegador."
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex size-14 items-center justify-center overflow-hidden rounded-lg border border-borde bg-superficie-hundida">
                    {logo ? (
                      <Image
                        src={logo}
                        alt="Logo actual"
                        width={56}
                        height={56}
                        unoptimized
                        className="size-12 object-contain"
                      />
                    ) : (
                      <ImageUp aria-hidden className="size-5 text-texto-terciario" />
                    )}
                  </span>
                  <input
                    ref={entradaLogo}
                    id="marca-logo"
                    type="file"
                    accept={TIPOS_LOGO.join(",")}
                    className="sr-only"
                    onChange={(evento) => {
                      leerLogo(evento.target.files?.[0]);
                      evento.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => entradaLogo.current?.click()}
                  >
                    <ImageUp aria-hidden />
                    {logo ? "Cambiar logo" : "Subir logo"}
                  </Button>
                  {logo ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        form.setValue("logo", undefined, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                    >
                      <Trash2 aria-hidden />
                      Quitar
                    </Button>
                  ) : null}
                </div>
              </CampoFormulario>
            </fieldset>
          </form>
        </SectionCard>

        <SectionCard titulo="Vista previa">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-texto-secundario">Tema claro</p>
              <VistaPrevia tema="claro" marca={{ nombre, lema, logo }} tonos={tonos} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-texto-secundario">Tema oscuro</p>
              <VistaPrevia tema="oscuro" marca={{ nombre, lema, logo }} tonos={tonos} />
            </div>
          </div>
        </SectionCard>
      </div>

      <DialogoConfirmar
        abierto={confirmarRestablecer}
        onAbiertoChange={setConfirmarRestablecer}
        titulo="¿Restablecer la marca inicial?"
        descripcion="Vuelven el nombre Whipple ERP, su lema y su color azul, y se quita el logo. Los datos no cambian."
        textoConfirmar="Restablecer marca"
        onConfirmar={async () => {
          const resultado = await restablecer.ejecutar(undefined);
          if (resultado.ok) {
            form.reset({ ...MARCA_INICIAL, logo: undefined });
            setConfirmarRestablecer(false);
          }
        }}
      />
    </>
  );
}
