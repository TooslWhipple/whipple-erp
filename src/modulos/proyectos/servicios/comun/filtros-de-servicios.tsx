"use client";

import { useState } from "react";
import { Search } from "lucide-react";

import { BarraFiltros, ListaDesplegable, PillsFiltro } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { formatCantidad } from "@/nucleo/formato";
import { useZonaPorSucursal } from "@/nucleo/sesion/use-por-sucursal";
import type { FechaISO } from "@/nucleo/tipos";

import {
  FILTRO_DE_SERVICIOS_INICIAL,
  filtrarServicios,
  hayFiltrosDeServicios,
  type FiltroDeServicios,
} from "../dominio/expedientes";
import {
  ETIQUETA_LINEA_DE_SERVICIO,
  ETIQUETA_TIPO_DE_SERVICIO,
  LINEAS_DE_SERVICIO,
  TIPOS_DE_SERVICIO,
} from "../dominio/servicios";
import type {
  LineaDeServicio,
  ServicioContratado,
  TipoDeServicio,
} from "../dominio/tipos";

/** Valor de «todas» en las listas: el filtro guarda `undefined`. */
const TODAS = "TODAS";

const OPCIONES_TIPO: readonly {
  valor: TipoDeServicio | typeof TODAS;
  etiqueta: string;
}[] = [
  { valor: TODAS, etiqueta: "Todos los tipos" },
  ...TIPOS_DE_SERVICIO.map((tipo) => ({
    valor: tipo,
    etiqueta: ETIQUETA_TIPO_DE_SERVICIO[tipo],
  })),
];

/**
 * El filtro de servicios de una pantalla. La zona vale solo en la sucursal en
 * que se eligió y mientras siga entre `zonas`; los demás filtros se conservan.
 */
export function useFiltroDeServicios(
  zonas: readonly string[],
): readonly [FiltroDeServicios, (filtro: FiltroDeServicios) => void] {
  const [elegido, setElegido] = useState<FiltroDeServicios>(FILTRO_DE_SERVICIOS_INICIAL);
  const [zona, setZona] = useZonaPorSucursal(zonas);
  const cambiar = (filtro: FiltroDeServicios) => {
    setElegido(filtro);
    setZona(filtro.zona);
  };
  return [{ ...elegido, zona }, cambiar];
}

/**
 * Filtros de servicios activos y del expediente (decisión 5): línea en
 * pestañas con su conteo, zona, tipo, «Incluir cerrados» y búsqueda por
 * folio o nombre. Los conteos de cada línea respetan los demás filtros.
 */
export function FiltrosDeServicios({
  id,
  servicios,
  zonas,
  filtro,
  onChange,
  hoy,
  mostrarConteo,
}: {
  /** Prefijo de los ids de los controles. */
  id: string;
  servicios: readonly ServicioContratado[];
  zonas: readonly string[];
  filtro: FiltroDeServicios;
  onChange: (filtro: FiltroDeServicios) => void;
  hoy: FechaISO;
  /** Los conteos (de cada línea y el total) solo cuando las listas ya cargaron. */
  mostrarConteo: boolean;
}) {
  const sinLinea = filtrarServicios(servicios, { ...filtro, linea: undefined }, hoy);
  const visibles = filtro.linea
    ? sinLinea.filter((s) => s.linea === filtro.linea)
    : sinLinea;
  // Mientras las listas cargan no hay conteos que mostrar.
  const conteoDe = (n: number) => (mostrarConteo ? n : undefined);
  const opcionesLinea: readonly {
    valor: LineaDeServicio | typeof TODAS;
    etiqueta: string;
    conteo?: number;
  }[] = [
    { valor: TODAS, etiqueta: "Todas", conteo: conteoDe(sinLinea.length) },
    ...LINEAS_DE_SERVICIO.map((linea) => ({
      valor: linea,
      etiqueta: ETIQUETA_LINEA_DE_SERVICIO[linea],
      conteo: conteoDe(sinLinea.filter((s) => s.linea === linea).length),
    })),
  ];
  const opcionesZona = [
    { valor: TODAS, etiqueta: "Todas las zonas" },
    ...zonas.map((zona) => ({ valor: zona, etiqueta: zona })),
  ];

  return (
    <div className="flex flex-col">
      <BarraFiltros>
        <PillsFiltro
          etiqueta="Línea de servicio"
          opciones={opcionesLinea}
          valor={filtro.linea ?? TODAS}
          onChange={(linea) =>
            onChange({ ...filtro, linea: linea === TODAS ? undefined : linea })
          }
        />
      </BarraFiltros>
      <BarraFiltros
        onLimpiar={
          hayFiltrosDeServicios(filtro)
            ? () => onChange(FILTRO_DE_SERVICIOS_INICIAL)
            : undefined
        }
      >
        <InputGroup className="w-full py-1.5 sm:w-64">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Buscar servicio"
            placeholder="Folio o nombre"
            value={filtro.busqueda}
            onChange={(e) => onChange({ ...filtro, busqueda: e.target.value })}
          />
        </InputGroup>
        <div className="w-full py-1.5 sm:w-48">
          <ListaDesplegable
            id={`${id}-zona`}
            etiqueta="Zona"
            opciones={opcionesZona}
            valor={filtro.zona ?? TODAS}
            onChange={(zona) =>
              onChange({ ...filtro, zona: zona === TODAS ? undefined : zona })
            }
          />
        </div>
        <div className="w-full py-1.5 sm:w-52">
          <ListaDesplegable
            id={`${id}-tipo`}
            etiqueta="Tipo"
            opciones={OPCIONES_TIPO}
            valor={filtro.tipo ?? TODAS}
            onChange={(tipo) =>
              onChange({ ...filtro, tipo: tipo === TODAS ? undefined : tipo })
            }
          />
        </div>
        <Label className="py-1.5 text-sm font-normal">
          <Checkbox
            checked={filtro.incluirCerrados}
            onCheckedChange={(marcado) =>
              onChange({ ...filtro, incluirCerrados: marcado === true })
            }
          />
          Incluir cerrados
        </Label>
        {mostrarConteo ? (
          <p
            aria-live="polite"
            className="py-1.5 text-sm text-texto-secundario tabular-nums"
          >
            {formatCantidad(visibles.length, "servicio", "servicios")}
          </p>
        ) : null}
      </BarraFiltros>
    </div>
  );
}
