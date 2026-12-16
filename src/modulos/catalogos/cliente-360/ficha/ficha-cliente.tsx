"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  FilePlus2,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  UserX,
} from "lucide-react";

import {
  EmptyState,
  EstadoError,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { repoCotizaciones } from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import { useModuloActivo, useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoClientes } from "../../datos/repositorios";
import { situacionDeRegistro } from "../../identidad/dominio/coincidencia";
import { repoFuentesDeCliente } from "../../identidad/datos/repositorios";
import { asegurarIdentidad } from "../../identidad/datos/servicios";
import { actividadDelCliente, comprasDelCliente } from "../agregados";
import { cargarEntradaDeFichas } from "../carga";
import { CLAVE_FICHAS } from "../cliente-360";
import { ETIQUETA_CLASE, TONO_CLASE, armarFichas } from "../dominio/ficha";
import { RUTA_CLIENTE_360 } from "../ruta";
import { DialogoContacto, type TipoContacto } from "./dialogo-contacto";
import { PestanaActividad } from "./pestana-actividad";
import { PestanaCompras } from "./pestana-compras";
import { PestanaFuentes, type FuenteVinculada } from "./pestana-fuentes";
import { ResumenFicha } from "./resumen-ficha";

type Pestana = "RESUMEN" | "COMPRAS" | "FUENTES" | "ACTIVIDAD";
const PESTANAS: readonly Pestana[] = ["RESUMEN", "COMPRAS", "FUENTES", "ACTIVIDAD"];

function NecesitaVentas() {
  return (
    <EmptyState
      icono={ShoppingBag}
      titulo="Se necesita el módulo Ventas"
      descripcion="Prende Ventas en el catálogo de soluciones para ver las compras y la actividad del cliente."
    />
  );
}

/**
 * Ficha del cliente (captura p18-3): encabezado con su UNI, clase,
 * identidad y riesgo; pestañas Resumen, Compras, Fuentes y Actividad; y las
 * acciones de llamar, registrar visita, WhatsApp y cotizar. Cada sección se
 * pinta solo si su módulo está activo y su solución prendida.
 */
export function FichaCliente({ clienteId }: { clienteId: string }) {
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const conVentas = useModuloActivo("ventas");
  const conVentasYCrm = useSolucionActiva("ventas-y-crm");
  const conAvisos = useSolucionActiva("avisos-por-whatsapp");
  const conIdentidad = useSolucionActiva("identidad-unica-de-cliente");
  const verAvisos = usePermiso("ventas.avisos.ver");
  const editarAvisos = usePermiso("ventas.avisos.editar");
  const crearCotizaciones = usePermiso("ventas.cotizaciones.crear");
  const usuarios = useLista(repoUsuarios);
  const datos = useConsulta([...CLAVE_FICHAS, "ficha", clienteId, fechaHoy], async () => {
    const entrada = await cargarEntradaDeFichas();
    return {
      entrada,
      ficha: armarFichas(entrada, fechaHoy).find((f) => f.cliente.id === clienteId),
    };
  });
  const cotizaciones = useConsulta([repoCotizaciones.coleccion, "todas"], () =>
    repoCotizaciones.listarTodas(),
  );
  const fuentes = useConsulta([repoFuentesDeCliente.coleccion, "todas"], () =>
    repoFuentesDeCliente.listarTodas(),
  );
  const identidad = useConsulta(
    ["catalogos.identidades", "asegurar", clienteId],
    async () =>
      (await repoClientes.obtener(clienteId)) ? asegurarIdentidad(clienteId) : null,
  );
  const [pestana, setPestana] = useState<Pestana>("RESUMEN");
  const [contacto, setContacto] = useState<TipoContacto | null>(null);

  const error = datos.error ?? cotizaciones.error ?? fuentes.error ?? identidad.error;
  if (error) {
    return (
      <EstadoError
        error={error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }
  if (datos.cargando || !datos.datos) {
    return (
      <div aria-busy className="flex flex-col gap-4">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64 rounded-lg" />
      </div>
    );
  }

  const { entrada, ficha } = datos.datos;
  if (!ficha) {
    return (
      <EmptyState
        icono={UserX}
        titulo="No se encontró el cliente"
        descripcion="Puede que el enlace sea de un cliente que ya no está en el catálogo."
        accion={
          <Link
            href={RUTA_CLIENTE_360}
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft aria-hidden />
            Ver Cliente 360
          </Link>
        }
      />
    );
  }

  const { cliente } = ficha;
  const nombres = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));
  const compras = comprasDelCliente(
    {
      facturas: entrada.facturas,
      pedidos: entrada.pedidos,
      cotizaciones: cotizaciones.datos ?? [],
    },
    clienteId,
    fechaHoy,
  );
  const vinculadas: FuenteVinculada[] = (fuentes.datos ?? []).flatMap((registro) => {
    const situacion = situacionDeRegistro(registro, entrada.clientes);
    if (situacion.tipo !== "VINCULADO" || situacion.clienteId !== clienteId) {
      return [];
    }
    const decision = registro.decision;
    const motivo =
      situacion.por === "RFC"
        ? "Vinculado solo: el RFC es igual al del cliente"
        : `Unido por ${(decision && nombres.get(decision.decididoPor)) ?? "un usuario"}${
            decision ? ` el ${formatFecha(decision.decididoEn.slice(0, 10))}` : ""
          }`;
    return [{ registro, motivo }];
  });

  const puedeWhatsapp = conAvisos && verAvisos && editarAvisos;
  const puedeCotizar = conVentasYCrm && crearCotizaciones;

  return (
    <>
      <PageHeader
        titulo={cliente.nombre}
        descripcion={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{cliente.rfc}</span>
            {identidad.datos ? (
              <StatusChip tono="neutro" etiqueta={identidad.datos.uni} />
            ) : null}
            {conVentas ? (
              <StatusChip
                tono={TONO_CLASE[ficha.clase]}
                etiqueta={ETIQUETA_CLASE[ficha.clase]}
              />
            ) : null}
            {conIdentidad ? (
              <StatusChip
                tono={ficha.identidadVerificada ? "verde" : "ambar"}
                etiqueta={
                  ficha.identidadVerificada
                    ? "Identidad verificada"
                    : "Identidad por revisar"
                }
              />
            ) : null}
            {conVentas && ficha.situacion === "EN_RIESGO" ? (
              <StatusChip tono="rojo" etiqueta="En riesgo" />
            ) : null}
          </span>
        }
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={RUTA_CLIENTE_360}
              className={buttonVariants({ variant: "ghost" })}
            >
              <ArrowLeft aria-hidden />
              Cliente 360
            </Link>
            {conVentas ? (
              <SoloConPermiso permiso="catalogos.cliente-360.registrar">
                <Button variant="outline" onClick={() => setContacto("LLAMADA")}>
                  <Phone aria-hidden />
                  Llamar
                </Button>
                <Button variant="outline" onClick={() => setContacto("VISITA")}>
                  <MapPin aria-hidden />
                  Registrar visita
                </Button>
              </SoloConPermiso>
            ) : null}
            {puedeWhatsapp ? (
              <Link
                href={`/ventas/avisos?cliente=${cliente.id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <MessageCircle aria-hidden />
                WhatsApp
              </Link>
            ) : null}
            {puedeCotizar ? (
              <Link
                href={`/ventas/cotizaciones?cliente=${cliente.id}`}
                className={buttonVariants()}
              >
                <FilePlus2 aria-hidden />
                Cotizar
              </Link>
            ) : null}
          </div>
        }
      />

      <Tabs
        value={pestana}
        onValueChange={(valor) =>
          setPestana(PESTANAS.find((p) => p === valor) ?? "RESUMEN")
        }
      >
        <TabsList>
          <TabsTrigger value="RESUMEN">Resumen</TabsTrigger>
          <TabsTrigger value="COMPRAS">Compras</TabsTrigger>
          {conIdentidad ? (
            <TabsTrigger value="FUENTES">Fuentes ({vinculadas.length})</TabsTrigger>
          ) : null}
          <TabsTrigger value="ACTIVIDAD">Actividad</TabsTrigger>
        </TabsList>
        <TabsContent value="RESUMEN">
          <ResumenFicha
            ficha={ficha}
            nombreVendedor={
              cliente.vendedorId ? nombres.get(cliente.vendedorId) : undefined
            }
          />
        </TabsContent>
        <TabsContent value="COMPRAS">
          {conVentas ? <PestanaCompras compras={compras} /> : <NecesitaVentas />}
        </TabsContent>
        {conIdentidad ? (
          <TabsContent value="FUENTES">
            <PestanaFuentes
              vinculadas={vinculadas}
              cruces={entrada.cruces}
              clienteId={clienteId}
            />
          </TabsContent>
        ) : null}
        <TabsContent value="ACTIVIDAD">
          {conVentas ? (
            <PestanaActividad
              eventos={actividadDelCliente(
                {
                  contactos: entrada.contactos,
                  avisos: entrada.avisos,
                  facturas: entrada.facturas,
                  pedidos: entrada.pedidos,
                },
                clienteId,
              )}
            />
          ) : (
            <NecesitaVentas />
          )}
        </TabsContent>
      </Tabs>

      {contacto ? (
        <DialogoContacto
          abierto
          onAbiertoChange={(abrir) => !abrir && setContacto(null)}
          cliente={cliente}
          tipoInicial={contacto}
        />
      ) : null}
    </>
  );
}
