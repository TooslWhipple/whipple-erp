"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { MODULOS } from "@/modulos/registro";
import { useConfiguracion, useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { BarraSuperior } from "./barra-superior";
import { moduloDeRuta, seccionesVisibles } from "./navegacion";
import { PaletaComandos } from "./paleta-comandos";
import { PanelNavegacion } from "./panel-navegacion";
import { RielModulos } from "./riel-modulos";
import { useBandeja } from "./use-bandeja";

/**
 * Cascarón del ERP: riel de módulos, panel de navegación plegable (⌘B), barra
 * superior y paleta de comandos (⌘K). Bajo 1024 px, riel y panel van en un cajón.
 */
export function Cascaron({ children }: { children: ReactNode }) {
  const ruta = usePathname();
  const { rol } = useSesion();
  const { modulosActivos, solucionesActivas, panelPlegado, alternarPanel } =
    useConfiguracion();
  const [cajonAbierto, setCajonAbierto] = useState(false);
  const [paletaAbierta, setPaletaAbierta] = useState(false);

  // El número de la bandeja se calcula con la solución prendida, aunque el módulo siga activo por otro.
  const conBandeja = useSolucionActiva("alertas-y-mi-bandeja");
  const { contador: pendientesBandeja, cargando: cargandoBandeja } =
    useBandeja(conBandeja);
  // Mientras cargan las alertas el número aún no es el real: mejor sin insignia que con una falsa.
  const contadores =
    conBandeja && !cargandoBandeja ? { bandeja: pendientesBandeja } : undefined;

  const secciones = seccionesVisibles(MODULOS, modulosActivos, solucionesActivas, rol);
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

  // Los avisos viven fuera del cascarón: la marca en <html> les dice cuánto mide la navegación.
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.navegacion = panelPlegado ? "riel" : "completa";
    return () => {
      delete raiz.dataset.navegacion;
    };
  }, [panelPlegado]);

  const cerrarCajon = () => setCajonAbierto(false);

  return (
    <div data-cascaron className="flex h-dvh overflow-hidden bg-fondo">
      <div data-cascaron-navegacion className="flex max-lg:hidden">
        <RielModulos
          secciones={secciones}
          moduloActivo={moduloActivo}
          contadores={contadores}
        />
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
            contadores={contadores}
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
