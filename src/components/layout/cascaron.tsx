"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { MODULOS } from "@/modulos/registro";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { BarraSuperior } from "./barra-superior";
import { moduloDeRuta, seccionesVisibles } from "./navegacion";
import { PaletaComandos } from "./paleta-comandos";
import { PanelNavegacion } from "./panel-navegacion";
import { RielModulos } from "./riel-modulos";

/**
 * Cascarón del ERP: riel de módulos, panel de navegación plegable (⌘B), barra
 * superior y paleta de comandos (⌘K). Bajo 1024 px, riel y panel van en un cajón.
 */
export function Cascaron({ children }: { children: ReactNode }) {
  const ruta = usePathname();
  const { rol } = useSesion();
  const { modulosActivos, panelPlegado, alternarPanel } = useConfiguracion();
  const [cajonAbierto, setCajonAbierto] = useState(false);
  const [paletaAbierta, setPaletaAbierta] = useState(false);

  const secciones = seccionesVisibles(MODULOS, modulosActivos, rol);
  const moduloActivo = moduloDeRuta(ruta, MODULOS)?.id;
  const seccionActiva =
    secciones.find((s) => s.modulo.id === moduloActivo) ?? secciones[0];

  useEffect(() => {
    function atajo(evento: KeyboardEvent) {
      if (!(evento.metaKey || evento.ctrlKey) || evento.altKey) return;
      const tecla = evento.key.toLowerCase();
      if (tecla === "k") {
        evento.preventDefault();
        setPaletaAbierta((abierta) => !abierta);
      } else if (tecla === "b") {
        evento.preventDefault();
        alternarPanel();
      }
    }
    window.addEventListener("keydown", atajo);
    return () => window.removeEventListener("keydown", atajo);
  }, [alternarPanel]);

  const cerrarCajon = () => setCajonAbierto(false);

  return (
    <div data-cascaron className="flex h-dvh overflow-hidden bg-fondo">
      <div data-cascaron-navegacion className="flex max-lg:hidden">
        <RielModulos secciones={secciones} moduloActivo={moduloActivo} />
        {panelPlegado ? null : (
          <PanelNavegacion seccion={seccionActiva} onPlegar={alternarPanel} />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <BarraSuperior
          panelPlegado={panelPlegado}
          onDesplegarPanel={alternarPanel}
          onAbrirCajon={() => setCajonAbierto(true)}
          onAbrirPaleta={() => setPaletaAbierta(true)}
        />
        <main
          data-cascaron-contenido
          className="flex-1 overflow-y-auto px-6 py-6 max-lg:px-4 max-lg:py-4"
        >
          <div className="mx-auto flex max-w-[1440px] flex-col gap-6">{children}</div>
        </main>
      </div>

      <Sheet open={cajonAbierto} onOpenChange={setCajonAbierto}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-auto max-w-none flex-row lg:hidden"
        >
          <SheetTitle className="sr-only">Navegación</SheetTitle>
          <SheetDescription className="sr-only">
            Módulos y pantallas del ERP
          </SheetDescription>
          <RielModulos
            secciones={secciones}
            moduloActivo={moduloActivo}
            onNavegar={cerrarCajon}
          />
          <PanelNavegacion seccion={seccionActiva} onNavegar={cerrarCajon} />
        </SheetContent>
      </Sheet>

      <PaletaComandos
        abierta={paletaAbierta}
        onAbiertaChange={setPaletaAbierta}
        secciones={secciones}
      />
    </div>
  );
}
