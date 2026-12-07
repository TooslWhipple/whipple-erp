"use client";

import { useRouter } from "next/navigation";
import { LogOut, Monitor, Moon, Rows3, Rows4, Sun, UserRoundCog } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useConfiguracion,
  type Densidad,
  type Tema,
} from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { AvatarUsuario } from "./avatar-usuario";

/** Menú de usuario: tema, densidad, cambiar de usuario y salir. */
export function MenuUsuario({
  compacto,
  lado = "bottom",
}: {
  compacto?: boolean;
  lado?: "bottom" | "right";
}) {
  const router = useRouter();
  const { usuario, rol, cerrar } = useSesion();
  const { tema, densidad, fijarTema, fijarDensidad } = useConfiguracion();
  if (!usuario) {
    return null;
  }

  function salir() {
    cerrar();
    router.push("/entrar");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Menú de ${usuario.nombre}`}
        className={cn(
          "inline-flex cursor-pointer items-center gap-2 rounded-md transition-colors duration-150 ease-salida hover:bg-superficie-hundida",
          compacto
            ? "size-10 justify-center max-lg:size-11"
            : "h-control px-1.5 max-lg:h-11",
        )}
      >
        <AvatarUsuario nombre={usuario.nombre} />
        {compacto ? null : (
          <span className="max-w-36 truncate text-sm font-medium text-texto max-lg:hidden">
            {usuario.nombre}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={lado} className="w-64">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <AvatarUsuario nombre={usuario.nombre} tamano="lg" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium text-texto">
              {usuario.nombre}
            </span>
            <span className="truncate text-xs text-texto-secundario">
              {usuario.cargo}
              {rol ? ` · ${rol.nombre}` : ""}
            </span>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Tema</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={tema}
            onValueChange={(valor) => fijarTema(valor as Tema)}
          >
            <DropdownMenuRadioItem value="claro">
              <Sun aria-hidden />
              Claro
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="oscuro">
              <Moon aria-hidden />
              Oscuro
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="sistema">
              <Monitor aria-hidden />
              Como el sistema
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Densidad</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={densidad}
            onValueChange={(valor) => fijarDensidad(valor as Densidad)}
          >
            <DropdownMenuRadioItem value="comoda">
              <Rows3 aria-hidden />
              Cómoda
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="compacta">
              <Rows4 aria-hidden />
              Compacta
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={salir}>
          <UserRoundCog aria-hidden />
          Cambiar de usuario
        </DropdownMenuItem>
        <DropdownMenuItem onClick={salir}>
          <LogOut aria-hidden />
          Salir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
