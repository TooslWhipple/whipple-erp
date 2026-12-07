"use client";

import { useState } from "react";
import { Database, Eraser, Info, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import {
  DialogoConfirmar,
  PageHeader,
  SectionCard,
  SoloConPermiso,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { MODULOS } from "@/modulos/registro";
import { registrarEvento } from "@/nucleo/auditoria/bitacora";
import { modoDatos, restablecerDatos, type ModoDatos } from "@/nucleo/datos/almacen";
import { useMutacion } from "@/nucleo/datos/hooks";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import {
  PERFILES,
  alEncender,
  modulosDePerfil,
  puedeApagarse,
  type IdPerfil,
} from "@/nucleo/modulos/perfiles";
import type { IdModulo } from "@/nucleo/modulos/tipos";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

const EVENTO_CONFIGURACION = {
  accion: "CONFIGURACION",
  coleccion: "nucleo.configuracion",
  etiqueta: "Configuración",
} as const;

const nombreDe = (id: IdModulo) => MODULOS.find((m) => m.id === id)?.nombre ?? id;

/** Pantalla de Módulos y datos: perfil, módulos encendidos y datos de la demo. */
export function PantallaModulosYDatos() {
  const { modulosActivos, perfil, aplicarPerfil, alternarModulo } = useConfiguracion();
  const puedeEditar = usePermiso("administracion.modulos.editar");
  const [motivo, setMotivo] = useState<{ id: IdModulo; texto: string } | null>(null);
  const [confirmar, setConfirmar] = useState<ModoDatos | null>(null);
  const modoActual = modoDatos();

  const cambiarPerfil = useMutacion({
    ejecutar: async (id: IdPerfil) => {
      aplicarPerfil(id);
      const nombre = PERFILES.find((p) => p.id === id)?.nombre ?? id;
      await registrarEvento({
        ...EVENTO_CONFIGURACION,
        descripcion: `Aplicó el perfil ${nombre}: ${modulosDePerfil(id).map(nombreDe).join(", ")}.`,
      });
      return nombre;
    },
    exito: (nombre) => `Perfil ${nombre} aplicado.`,
  });

  const cambiarModulo = useMutacion({
    ejecutar: async ({ id, descripcion }: { id: IdModulo; descripcion: string }) => {
      alternarModulo(id);
      await registrarEvento({ ...EVENTO_CONFIGURACION, descripcion });
      return descripcion;
    },
  });

  async function alternar(id: IdModulo, encender: boolean) {
    setMotivo(null);
    if (!encender) {
      const revision = puedeApagarse(id, modulosActivos, MODULOS);
      if (!revision.puede) {
        setMotivo({ id, texto: revision.motivo });
        return;
      }
      const resultado = await cambiarModulo.ejecutar({
        id,
        descripcion: `Apagó el módulo ${nombreDe(id)}.`,
      });
      if (resultado.ok) toast.success(`${nombreDe(id)} apagado.`);
      return;
    }
    const extra = alEncender(id, modulosActivos, MODULOS).filter(
      (m) => m !== id && !modulosActivos.includes(m),
    );
    const tambien =
      extra.length > 0 ? ` También se encendió ${extra.map(nombreDe).join(", ")}.` : "";
    const resultado = await cambiarModulo.ejecutar({
      id,
      descripcion: `Encendió el módulo ${nombreDe(id)}.${tambien}`,
    });
    if (resultado.ok) toast.success(`${nombreDe(id)} encendido.${tambien}`);
  }

  const reiniciar = useMutacion({
    ejecutar: async (modo: ModoDatos) => {
      restablecerDatos(modo);
      await registrarEvento({
        ...EVENTO_CONFIGURACION,
        descripcion:
          modo === "demo"
            ? "Restableció los datos demo."
            : "Empezó en blanco: solo quedan los datos esenciales.",
      });
    },
  });

  async function confirmarReinicio() {
    if (!confirmar) return;
    const resultado = await reiniciar.ejecutar(confirmar);
    if (resultado.ok) {
      window.location.reload();
    }
  }

  return (
    <>
      <PageHeader
        titulo="Módulos y datos"
        descripcion="Qué módulos usa esta empresa y con qué datos arranca la demo."
      />

      {!puedeEditar ? (
        <p className="rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm text-texto-secundario">
          Solo lectura: tu rol puede ver los módulos, pero no cambiarlos.
        </p>
      ) : null}

      <SectionCard
        titulo="Perfil de empresa"
        extra={
          perfil === "personalizado" ? (
            <Badge variant="outline">Personalizado</Badge>
          ) : null
        }
      >
        <div
          role="radiogroup"
          aria-label="Perfil de empresa"
          className="grid gap-3 md:grid-cols-3"
        >
          {PERFILES.map((opcion) => {
            const elegido = perfil === opcion.id;
            return (
              <button
                key={opcion.id}
                type="button"
                role="radio"
                aria-checked={elegido}
                disabled={!puedeEditar || cambiarPerfil.pendiente}
                onClick={() => {
                  setMotivo(null);
                  void cambiarPerfil.ejecutar(opcion.id);
                }}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors duration-150 ease-salida disabled:cursor-not-allowed",
                  elegido
                    ? "border-marca bg-marca-sutil"
                    : "cursor-pointer border-borde bg-superficie hover:border-borde-fuerte hover:bg-superficie-hundida",
                )}
              >
                <span className="text-sm font-semibold text-texto">{opcion.nombre}</span>
                <span className="text-xs text-texto-secundario">
                  {opcion.descripcion}
                </span>
                <span className="mt-1 text-xs text-texto-terciario tabular-nums">
                  {opcion.modulos.length} módulos
                </span>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard titulo="Módulos" sinPadding>
        <ul className="divide-y divide-borde">
          {MODULOS.map((modulo) => {
            const activo = modulosActivos.includes(modulo.id);
            const Icono = modulo.icono;
            const idInterruptor = `modulo-${modulo.id}`;
            return (
              <li key={modulo.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-md",
                      activo
                        ? "bg-marca-sutil text-marca"
                        : "bg-superficie-hundida text-texto-terciario",
                    )}
                  >
                    <Icono aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={idInterruptor}
                      className="flex items-center gap-2 text-sm font-medium text-texto"
                    >
                      {modulo.nombre}
                      {modulo.esencial ? (
                        <Badge variant="secondary">Esencial</Badge>
                      ) : null}
                    </label>
                    <p className="text-xs text-texto-secundario">
                      {modulo.descripcion}
                      {modulo.requiere.length > 0
                        ? ` Requiere ${modulo.requiere.map(nombreDe).join(", ")}.`
                        : ""}
                    </p>
                  </div>
                  <Switch
                    id={idInterruptor}
                    checked={activo}
                    disabled={modulo.esencial || !puedeEditar || cambiarModulo.pendiente}
                    onCheckedChange={(encender) => void alternar(modulo.id, encender)}
                  />
                </div>
                {motivo?.id === modulo.id ? (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 pl-11 text-xs text-atencion"
                  >
                    <Info aria-hidden className="size-3.5 shrink-0" />
                    {motivo.texto}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </SectionCard>

      <SectionCard titulo="Datos de la demo">
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-texto-secundario">
            <Database aria-hidden className="size-4" />
            {modoActual === "demo"
              ? "La demo usa datos de ejemplo de todos los módulos."
              : "La demo empezó en blanco: solo hay usuarios, roles, sucursales, la empresa y los catálogos esenciales."}
          </p>
          <p className="text-sm text-texto-secundario">
            Las dos acciones borran lo que se haya capturado y conservan la marca, los
            módulos, el tema, la densidad y tu sesión. La aplicación se recarga al
            terminar.
          </p>
          <SoloConPermiso permiso="administracion.modulos.editar">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setConfirmar("demo")}>
                <RotateCcw aria-hidden />
                Restablecer datos demo
              </Button>
              <Button variant="destructive" onClick={() => setConfirmar("vacio")}>
                <Eraser aria-hidden />
                Empezar en blanco
              </Button>
            </div>
          </SoloConPermiso>
        </div>
      </SectionCard>

      <DialogoConfirmar
        abierto={confirmar !== null}
        onAbiertoChange={(abrir) => {
          if (!abrir) setConfirmar(null);
        }}
        titulo={
          confirmar === "vacio" ? "¿Empezar en blanco?" : "¿Restablecer los datos demo?"
        }
        descripcion={
          confirmar === "vacio"
            ? "Se borran todos los datos capturados y de ejemplo. Quedan solo usuarios, roles, sucursales, la empresa y los catálogos esenciales."
            : "Se borra lo capturado y se vuelven a sembrar los datos de ejemplo de todos los módulos."
        }
        textoConfirmar={confirmar === "vacio" ? "Empezar en blanco" : "Restablecer datos"}
        destructivo
        onConfirmar={confirmarReinicio}
      />
    </>
  );
}
