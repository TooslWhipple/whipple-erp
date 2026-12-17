"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { AvatarUsuario } from "@/components/layout/avatar-usuario";
import { rutaDeEntrada } from "@/components/layout/navegacion";
import { Skeleton } from "@/components/ui/skeleton";
import { MODULOS } from "@/modulos/registro";
import { useLista } from "@/nucleo/datos/hooks";
import { useStoreHidratado } from "@/nucleo/hidratacion";
import { storeConfiguracion, useConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoRoles, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

/** Entrada a la demo: la marca a la izquierda y los usuarios activos, por rol, a la derecha. */
export function Entrar() {
  const router = useRouter();
  const { iniciar } = useSesion();
  const configuracionHidratada = useStoreHidratado(storeConfiguracion);
  const { marca, modulosActivos, solucionesActivas } = useConfiguracion();
  const usuarios = useLista(repoUsuarios);
  const roles = useLista(repoRoles);
  const sucursales = useLista(repoSucursales);

  const cargando =
    !configuracionHidratada || usuarios.cargando || roles.cargando || sucursales.cargando;
  const nombreSucursal = (id: string) =>
    sucursales.datos.find((s) => s.id === id)?.nombre ?? "";
  const grupos = roles.datos
    .map((rol) => ({
      rol,
      destino: rutaDeEntrada(rol, modulosActivos, solucionesActivas, MODULOS),
      usuarios: usuarios.datos.filter(
        (usuario) => usuario.activo && usuario.rolId === rol.id,
      ),
    }))
    .filter((grupo) => grupo.usuarios.length > 0);

  function entrar(usuarioId: string, destino: string) {
    iniciar(usuarioId);
    router.push(destino);
  }

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-fondo lg:grid-cols-[minmax(360px,420px)_1fr]">
      <aside className="flex flex-col justify-between gap-10 border-b border-borde bg-superficie p-10 max-lg:p-6 lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            {marca.logo ? (
              <Image
                src={marca.logo}
                alt=""
                width={40}
                height={40}
                unoptimized
                className="size-10 rounded-md object-contain"
              />
            ) : (
              <span className="flex size-10 items-center justify-center rounded-md bg-marca text-base font-semibold text-marca-texto">
                {marca.nombre.trim().slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="text-base font-semibold tracking-[-0.01em] text-texto">
              {marca.nombre}
            </span>
          </div>
          <div className="space-y-3">
            <p className="text-xl font-semibold tracking-[-0.01em] text-texto">
              {marca.lema}
            </p>
            <p className="text-sm text-texto-secundario">
              Demo navegable con datos de ejemplo. Elige con quién entrar: cada usuario ve
              lo que su rol permite.
            </p>
          </div>
        </div>
        <p className="text-xs text-texto-terciario">
          Los datos de la demo viven en este navegador. Puedes restablecerlos desde Datos
          de la demo.
        </p>
      </aside>

      <main className="p-10 max-lg:p-6">
        <div className="mx-auto max-w-5xl space-y-8">
          <h1 className="text-xl font-semibold tracking-[-0.01em] text-texto">
            Elige un usuario
          </h1>
          {cargando ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
              {Array.from({ length: 9 }, (_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 rounded-lg border border-borde bg-superficie p-3"
                >
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            grupos.map(({ rol, destino, usuarios: miembros }) => (
              <section
                key={rol.id}
                aria-labelledby={`rol-${rol.id}`}
                className="space-y-2.5"
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <h2 id={`rol-${rol.id}`} className="text-sm font-semibold text-texto">
                    {rol.nombre}
                  </h2>
                  <p className="text-xs text-texto-secundario">{rol.descripcion}</p>
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {miembros.map((usuario) => (
                    <li key={usuario.id} className="min-w-0">
                      <button
                        type="button"
                        disabled={!destino}
                        onClick={() => destino && entrar(usuario.id, destino)}
                        className={cn(
                          "group flex w-full items-center gap-3 rounded-lg border border-borde bg-superficie p-3 text-left transition-colors duration-150 ease-salida",
                          destino
                            ? "cursor-pointer hover:border-borde-fuerte hover:bg-superficie-hundida"
                            : "cursor-not-allowed opacity-60",
                        )}
                      >
                        <AvatarUsuario nombre={usuario.nombre} tamano="lg" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm font-medium text-texto">
                            {usuario.nombre}
                          </span>
                          <span className="truncate text-xs text-texto-secundario">
                            {usuario.cargo}
                          </span>
                          <span className="truncate text-xs text-texto-terciario">
                            {destino
                              ? nombreSucursal(usuario.sucursalId)
                              : "Sin pantallas en los módulos encendidos"}
                          </span>
                        </span>
                        {destino ? (
                          <ArrowRight
                            aria-hidden
                            className="size-4 shrink-0 text-texto-terciario transition-colors group-hover:text-texto"
                          />
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
