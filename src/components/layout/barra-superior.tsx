"use client";

import { Menu, PanelLeftOpen, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import { MenuUsuario } from "./menu-usuario";
import { Migas } from "./migas";
import { SelectorSucursal } from "./selector-sucursal";

/** Barra superior (48 px): migas a la izquierda; paleta, sucursal y usuario a la derecha. */
export function BarraSuperior({
  panelPlegado,
  onDesplegarPanel,
  onAbrirCajon,
  onAbrirPaleta,
}: {
  panelPlegado: boolean;
  onDesplegarPanel: () => void;
  onAbrirCajon: () => void;
  onAbrirPaleta: () => void;
}) {
  return (
    <header
      data-cascaron-navegacion
      className="flex h-12 shrink-0 items-center gap-2 border-b border-borde bg-superficie px-4 max-lg:h-14 max-lg:px-2"
    >
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Abrir menú"
        onClick={onAbrirCajon}
      >
        <Menu aria-hidden />
      </Button>
      {panelPlegado ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="max-lg:hidden"
                aria-label="Desplegar panel"
                onClick={onDesplegarPanel}
              />
            }
          >
            <PanelLeftOpen aria-hidden />
          </TooltipTrigger>
          <TooltipContent>Desplegar panel · ⌘B</TooltipContent>
        </Tooltip>
      ) : null}
      <div className="min-w-0 flex-1">
        <Migas />
      </div>
      <Button
        variant="outline"
        onClick={onAbrirPaleta}
        aria-label="Buscar pantallas y acciones"
        className="w-56 justify-start text-texto-terciario max-lg:w-auto max-lg:px-3"
      >
        <Search aria-hidden />
        <span className="flex-1 text-left font-normal max-lg:hidden">Buscar…</span>
        <kbd className="rounded-md border border-borde px-1 font-mono text-xs text-texto-terciario max-lg:hidden">
          ⌘K
        </kbd>
      </Button>
      <SelectorSucursal />
      <MenuUsuario />
    </header>
  );
}
