"use client";

import { useState } from "react";
import Link from "next/link";
import { Blocks, Database, Eraser, RotateCcw } from "lucide-react";

import {
  DialogoConfirmar,
  PageHeader,
  SectionCard,
  SoloConPermiso,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { vaciarArchivos } from "@/nucleo/archivos";
import { EVENTO_CONFIGURACION, registrarEvento } from "@/nucleo/auditoria/bitacora";
import { modoDatos, restablecerDatos, type ModoDatos } from "@/nucleo/datos/almacen";
import { useMutacion } from "@/nucleo/datos/hooks";

/** Pantalla Datos de la demo: restablecer los datos de ejemplo o empezar en blanco. */
export function PantallaModulosYDatos() {
  const [confirmar, setConfirmar] = useState<ModoDatos | null>(null);
  const modoActual = modoDatos();

  const reiniciar = useMutacion({
    ejecutar: async (modo: ModoDatos) => {
      restablecerDatos(modo);
      await vaciarArchivos();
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
        titulo="Datos de la demo"
        descripcion="Con qué datos arranca la demo y cómo volver a empezar. Las soluciones que usa la empresa se prenden en el Catálogo de soluciones."
        acciones={
          <SoloConPermiso permiso="administracion.catalogo.ver">
            <Link
              href="/administracion/catalogo"
              className={buttonVariants({ variant: "outline" })}
            >
              <Blocks aria-hidden />
              Catálogo de soluciones
            </Link>
          </SoloConPermiso>
        }
      />

      <SectionCard titulo="Datos">
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-texto-secundario">
            <Database aria-hidden className="size-4" />
            {modoActual === "demo"
              ? "La demo usa datos de ejemplo de todos los módulos."
              : "La demo empezó en blanco: solo hay usuarios, roles, sucursales, la empresa y los catálogos esenciales."}
          </p>
          <p className="text-sm text-texto-secundario">
            Las dos acciones borran lo que se haya capturado y conservan la marca, las
            soluciones prendidas, el tema, la densidad y tu sesión. La aplicación se
            recarga al terminar.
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
