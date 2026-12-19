"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { FileText, ImageOff, ImagePlus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  eliminarArchivo,
  guardarArchivo,
  TIPOS_PERMITIDOS,
  urlDeArchivo,
  type ArchivoAdjunto,
} from "@/nucleo/archivos";
import { useMutacion } from "@/nucleo/datos/hooks";

import { EmptyState } from "./empty-state";

function pesoLegible(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

type EstadoUrl =
  { estado: "cargando" } | { estado: "lista"; url: string } | { estado: "no-disponible" };

/** Resuelve la dirección del archivo y libera la temporal al desmontar o cambiar de archivo. */
function useUrlDeArchivo(adjunto: ArchivoAdjunto): EstadoUrl {
  const [resultado, setResultado] = useState<{ id: string; estado: EstadoUrl }>({
    id: adjunto.id,
    estado: { estado: "cargando" },
  });

  useEffect(() => {
    let vigente = true;
    let temporal: string | null = null;
    urlDeArchivo(adjunto)
      .then((url) => {
        if (adjunto.origen === "SUBIDO") {
          temporal = url;
        }
        if (vigente) {
          setResultado({ id: adjunto.id, estado: { estado: "lista", url } });
        } else if (temporal) {
          URL.revokeObjectURL(temporal);
        }
      })
      .catch(() => {
        if (vigente) {
          setResultado({ id: adjunto.id, estado: { estado: "no-disponible" } });
        }
      });
    return () => {
      vigente = false;
      if (temporal) {
        URL.revokeObjectURL(temporal);
      }
    };
  }, [adjunto]);

  return resultado.id === adjunto.id ? resultado.estado : { estado: "cargando" };
}

function FichaNoDisponible({ nombre }: { nombre: string }) {
  return (
    <div
      className="flex size-full flex-col items-center justify-center gap-1 bg-superficie-hundida p-2 text-center text-xs text-texto-secundario"
      title={nombre}
    >
      <ImageOff aria-hidden className="size-4" />
      Archivo no disponible
    </div>
  );
}

function Miniatura({
  adjunto,
  onQuitar,
  quitando,
}: {
  adjunto: ArchivoAdjunto;
  onQuitar?: (adjunto: ArchivoAdjunto) => void;
  quitando: boolean;
}) {
  const url = useUrlDeArchivo(adjunto);
  const [ampliada, setAmpliada] = useState(false);
  const [fallo, setFallo] = useState(false);
  const esImagen = adjunto.tipo.startsWith("image/");
  const noDisponible = url.estado === "no-disponible" || (esImagen && fallo);

  let contenido;
  if (noDisponible) {
    contenido = <FichaNoDisponible nombre={adjunto.nombre} />;
  } else if (url.estado === "cargando") {
    contenido = <div className="size-full animate-pulse bg-superficie-hundida" />;
  } else if (esImagen) {
    contenido = (
      <button
        type="button"
        onClick={() => setAmpliada(true)}
        aria-label={`Abrir ${adjunto.nombre}`}
        className="relative block size-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
      >
        <Image
          src={url.url}
          alt={adjunto.nombre}
          fill
          sizes="(min-width: 1024px) 160px, 45vw"
          unoptimized={url.url.startsWith("blob:")}
          className="object-cover"
          onError={() => setFallo(true)}
        />
      </button>
    );
  } else {
    contenido = (
      <a
        href={url.url}
        target="_blank"
        rel="noreferrer"
        className="flex size-full flex-col items-center justify-center gap-1 bg-superficie-hundida p-2 text-center text-xs text-texto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
      >
        <FileText aria-hidden className="size-5 text-texto-secundario" />
        <span className="line-clamp-2 break-all">{adjunto.nombre}</span>
        <span className="text-texto-secundario">{pesoLegible(adjunto.tamano)}</span>
      </a>
    );
  }

  return (
    <li className="space-y-1">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-borde">
        {contenido}
        {onQuitar ? (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="absolute top-1.5 right-1.5"
            aria-label={`Quitar ${adjunto.nombre}`}
            disabled={quitando}
            onClick={() => onQuitar(adjunto)}
          >
            <Trash2 aria-hidden />
          </Button>
        ) : null}
      </div>
      <p className="truncate text-xs text-texto-secundario" title={adjunto.nombre}>
        {adjunto.nombre}
      </p>
      {esImagen && url.estado === "lista" ? (
        <Dialog open={ampliada} onOpenChange={setAmpliada}>
          <DialogContent ancho="lg">
            <DialogHeader>
              <DialogTitle>{adjunto.nombre}</DialogTitle>
              <DialogDescription className="sr-only">
                Vista ampliada de la imagen
              </DialogDescription>
            </DialogHeader>
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-superficie-hundida">
              <Image
                src={url.url}
                alt={adjunto.nombre}
                fill
                sizes="(min-width: 768px) 680px, 90vw"
                unoptimized={url.url.startsWith("blob:")}
                className="object-contain"
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </li>
  );
}

/**
 * Evidencia en miniaturas (imágenes) y fichas (PDF). De lectura; con `onAgregar`
 * ofrece subir archivos y con `onQuitar` quitarlos. Quien la usa guarda la lista
 * de `ArchivoAdjunto` en su propia entidad. Los de catálogo nunca se borran del almacén.
 */
export function GaleriaEvidencia({
  adjuntos,
  onAgregar,
  onQuitar,
  vacio = "Sin archivos adjuntos.",
}: {
  adjuntos: readonly ArchivoAdjunto[];
  onAgregar?: (adjunto: ArchivoAdjunto) => Promise<void>;
  onQuitar?: (adjunto: ArchivoAdjunto) => Promise<void>;
  vacio?: string;
}) {
  const entrada = useRef<HTMLInputElement>(null);

  const subir = useMutacion({
    ejecutar: async (archivo: File) => {
      const adjunto = await guardarArchivo(archivo);
      try {
        await onAgregar?.(adjunto);
      } catch (error) {
        await eliminarArchivo(adjunto.id);
        throw error;
      }
    },
    exito: "Archivo agregado.",
  });

  const quitar = useMutacion({
    ejecutar: async (adjunto: ArchivoAdjunto) => {
      await onQuitar?.(adjunto);
      if (adjunto.origen === "SUBIDO") {
        await eliminarArchivo(adjunto.id);
      }
    },
    exito: "Archivo quitado.",
  });

  async function alElegir(archivos: FileList | null) {
    const archivo = archivos?.[0];
    if (entrada.current) {
      entrada.current.value = "";
    }
    if (archivo) {
      await subir.ejecutar(archivo);
    }
  }

  return (
    <div className="space-y-3">
      {adjuntos.length === 0 ? (
        <EmptyState icono={ImagePlus} titulo={vacio} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {adjuntos.map((adjunto) => (
            <Miniatura
              key={adjunto.id}
              adjunto={adjunto}
              quitando={quitar.pendiente}
              onQuitar={onQuitar ? (a) => void quitar.ejecutar(a) : undefined}
            />
          ))}
        </ul>
      )}
      {onAgregar ? (
        <div>
          <input
            ref={entrada}
            type="file"
            accept={TIPOS_PERMITIDOS.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(evento) => void alElegir(evento.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            disabled={subir.pendiente}
            onClick={() => entrada.current?.click()}
          >
            <ImagePlus aria-hidden />
            Agregar archivo
          </Button>
        </div>
      ) : null}
    </div>
  );
}
