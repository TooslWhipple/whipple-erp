"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building, Monitor, Moon, Rows3, Rows4, Sun, UserRoundCog } from "lucide-react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useLista } from "@/nucleo/datos/hooks";
import { normalizarBusqueda } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { repoSucursales } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { buscarPantallas, type SeccionNavegacion } from "./navegacion";

interface Accion {
  id: string;
  grupo: string;
  etiqueta: string;
  icono: typeof Sun;
  ejecutar: () => void;
}

/**
 * Paleta de comandos (⌘K): ir a cualquier pantalla permitida y cambiar de
 * sucursal, de tema, de densidad o de usuario.
 */
export function PaletaComandos({
  abierta,
  onAbiertaChange,
  secciones,
}: {
  abierta: boolean;
  onAbiertaChange: (abierta: boolean) => void;
  secciones: readonly SeccionNavegacion[];
}) {
  const router = useRouter();
  const [consulta, setConsulta] = useState("");
  const { rol, sucursalActivaId, cambiarSucursal, cerrar } = useSesion();
  const { fijarTema, fijarDensidad } = useConfiguracion();
  const { datos: sucursales } = useLista(repoSucursales);

  const pantallas = buscarPantallas(consulta, secciones);

  const acciones: Accion[] = [
    ...(rol?.alcance === "GLOBAL"
      ? [
          {
            id: "sucursal-todas",
            grupo: "Sucursal",
            etiqueta: "Ver todas las sucursales",
            icono: Building,
            ejecutar: () => cambiarSucursal(null),
          },
          ...sucursales
            .filter((sucursal) => sucursal.activa && sucursal.id !== sucursalActivaId)
            .map((sucursal) => ({
              id: `sucursal-${sucursal.id}`,
              grupo: "Sucursal",
              etiqueta: `Cambiar a ${sucursal.nombre}`,
              icono: Building,
              ejecutar: () => cambiarSucursal(sucursal.id),
            })),
        ]
      : []),
    {
      id: "tema-claro",
      grupo: "Preferencias",
      etiqueta: "Tema claro",
      icono: Sun,
      ejecutar: () => fijarTema("claro"),
    },
    {
      id: "tema-oscuro",
      grupo: "Preferencias",
      etiqueta: "Tema oscuro",
      icono: Moon,
      ejecutar: () => fijarTema("oscuro"),
    },
    {
      id: "tema-sistema",
      grupo: "Preferencias",
      etiqueta: "Tema como el sistema",
      icono: Monitor,
      ejecutar: () => fijarTema("sistema"),
    },
    {
      id: "densidad-comoda",
      grupo: "Preferencias",
      etiqueta: "Densidad cómoda",
      icono: Rows3,
      ejecutar: () => fijarDensidad("comoda"),
    },
    {
      id: "densidad-compacta",
      grupo: "Preferencias",
      etiqueta: "Densidad compacta",
      icono: Rows4,
      ejecutar: () => fijarDensidad("compacta"),
    },
    {
      id: "usuario",
      grupo: "Sesión",
      etiqueta: "Cambiar de usuario",
      icono: UserRoundCog,
      ejecutar: () => {
        cerrar();
        router.push("/entrar");
      },
    },
  ];
  const buscada = normalizarBusqueda(consulta);
  const accionesVisibles = acciones.filter((accion) =>
    normalizarBusqueda(accion.etiqueta).includes(buscada),
  );
  const grupos = [...new Set(accionesVisibles.map((accion) => accion.grupo))];

  function cambiarApertura(abrir: boolean) {
    if (!abrir) setConsulta("");
    onAbiertaChange(abrir);
  }

  function ejecutar(accion: () => void) {
    cambiarApertura(false);
    accion();
  }

  return (
    <CommandDialog
      open={abierta}
      onOpenChange={cambiarApertura}
      title="Paleta de comandos"
      description="Busca una pantalla o una acción."
    >
      {/* El filtrado lo hace buscarPantallas: sin acentos ni mayúsculas. */}
      <Command shouldFilter={false}>
        <CommandInput
          placeholder="Busca una pantalla o una acción…"
          value={consulta}
          onValueChange={setConsulta}
        />
        <CommandList>
          <CommandEmpty>Sin resultados para “{consulta}”.</CommandEmpty>
          {pantallas.length > 0 ? (
            <CommandGroup heading="Ir a">
              {pantallas.map(({ modulo, item }) => {
                const Icono = item.icono;
                return (
                  <CommandItem
                    key={item.ruta}
                    value={item.ruta}
                    onSelect={() => ejecutar(() => router.push(item.ruta))}
                  >
                    <Icono aria-hidden />
                    {item.etiqueta}
                    <CommandShortcut>{modulo.nombre}</CommandShortcut>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null}
          {grupos.map((grupo) => (
            <CommandGroup key={grupo} heading={grupo}>
              {accionesVisibles
                .filter((accion) => accion.grupo === grupo)
                .map((accion) => {
                  const Icono = accion.icono;
                  return (
                    <CommandItem
                      key={accion.id}
                      value={accion.id}
                      onSelect={() => ejecutar(accion.ejecutar)}
                    >
                      <Icono aria-hidden />
                      {accion.etiqueta}
                    </CommandItem>
                  );
                })}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
