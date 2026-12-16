"use client";

import { useEffect, useState } from "react";
import { ArrowDown, Info, RotateCcw, Route } from "lucide-react";

import {
  BarraProgreso,
  EmptyState,
  KpiCard,
  KpiRow,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MODULOS } from "@/modulos/registro";
import { useLista } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { useStoreHidratado } from "@/nucleo/hidratacion";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { PAQUETES, paqueteDe, type IdPaquete } from "@/nucleo/modulos/paquetes";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { useAplicarPaquete } from "../catalogo/aplicar-paquete";
import { personaDePaso, siguientePaso, vistaDeRecorrido } from "./agregados";
import { recorridoDe } from "./datos";
import { TarjetaPaso, anclaDePaso } from "./paso-de-recorrido";
import { storeRecorrido } from "./vistos";

const NOMBRES_DE_PAQUETE: Record<string, string> = Object.fromEntries(
  PAQUETES.map((p) => [p.id, p.nombre]),
);

/**
 * Recorrido de demo: el guion de quien presenta, por paquete. Cada flujo es
 * una secuencia de pantallas con el usuario sugerido, qué hacer y qué decir.
 * Solo enseña los pasos cuya solución está prendida; los vistos se guardan en
 * este navegador.
 */
export function PantallaRecorrido() {
  const { solucionesActivas, paquete } = useConfiguracion();
  const puedeAplicar = usePermiso("administracion.catalogo.editar");
  const aplicar = useAplicarPaquete();
  const usuarios = useLista(repoUsuarios).datos;
  const hidratado = useStoreHidratado(storeRecorrido);
  const vistos = storeRecorrido((estado) => estado.vistos);
  const alternar = storeRecorrido((estado) => estado.alternar);
  const reiniciar = storeRecorrido((estado) => estado.reiniciar);
  const [elegido, setElegido] = useState<IdPaquete>(
    paquete === "personalizado" ? "completo" : paquete,
  );

  useEffect(() => {
    void storeRecorrido.persist.rehydrate();
  }, []);

  const vista = vistaDeRecorrido({
    recorrido: recorridoDe(elegido),
    activas: solucionesActivas,
    vistos,
    modulos: MODULOS,
  });
  const siguiente = siguientePaso(vista);
  const nombreElegido = paqueteDe(elegido).nombre;

  return (
    <>
      <PageHeader
        titulo="Recorrido de demo"
        descripcion="El guion para presentar la demo por paquete: qué pantalla abrir, con qué usuario y qué decir."
        acciones={
          // En móvil, selector y botón se apilan con el mismo ancho: en fila
          // miden más que la pantalla y el botón se sale por la derecha.
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select
              items={NOMBRES_DE_PAQUETE}
              value={elegido}
              onValueChange={(valor) => {
                const opcion = PAQUETES.find((p) => p.id === valor);
                if (opcion) setElegido(opcion.id);
              }}
            >
              <SelectTrigger aria-label="Paquete del recorrido" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAQUETES.map((opcion) => (
                  <SelectItem key={opcion.id} value={opcion.id}>
                    {opcion.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              disabled={!puedeAplicar || elegido === paquete || aplicar.pendiente}
              onClick={() => void aplicar.ejecutar(elegido)}
            >
              Aplicar este paquete
            </Button>
          </div>
        }
      />

      <SectionCard
        titulo={nombreElegido}
        extra={
          elegido === paquete ? (
            <StatusChip tono="verde" etiqueta="Paquete activo" />
          ) : null
        }
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-texto-secundario">
              Frase clave del giro
            </dt>
            <dd className="text-sm text-texto">«{vista.frase}»</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-texto-secundario">
              Frente a su sistema actual
            </dt>
            <dd className="text-sm text-texto">{vista.diferenciador}</dd>
          </div>
        </dl>
      </SectionCard>

      <KpiRow>
        <KpiCard
          etiqueta="Pasos vistos"
          valor={`${formatNumero(vista.vistos)} de ${formatNumero(vista.total)}`}
          cargando={!hidratado}
        />
        <KpiCard
          etiqueta="Pasos omitidos"
          valor={formatNumero(vista.omitidos)}
          tono={vista.omitidos > 0 ? "alerta" : "neutro"}
        />
        <KpiCard
          etiqueta="Paquete activo"
          valor={
            paquete === "personalizado" ? "Personalizado" : paqueteDe(paquete).nombre
          }
        />
      </KpiRow>

      {hidratado ? (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-48 flex-1">
              <BarraProgreso
                valor={vista.total === 0 ? 0 : vista.vistos / vista.total}
                etiqueta="Avance del recorrido"
              />
            </div>
            {siguiente ? (
              <a
                href={`#${anclaDePaso(siguiente.clave)}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <ArrowDown aria-hidden />
                Ir al siguiente paso
              </a>
            ) : null}
            <Button
              variant="ghost"
              disabled={!vistos.some((v) => v.startsWith(`${elegido}/`))}
              onClick={() => reiniciar(elegido)}
            >
              <RotateCcw aria-hidden />
              Reiniciar recorrido
            </Button>
          </div>

          {vista.omitidos > 0 ? (
            <p
              role="status"
              className="flex items-start gap-2 rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm text-texto-secundario"
            >
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              {vista.omitidos === 1
                ? "Se omite 1 paso porque su solución está apagada o en construcción."
                : `Se omiten ${formatNumero(vista.omitidos)} pasos porque su solución está apagada o en construcción.`}
            </p>
          ) : null}

          {vista.flujos.length === 0 ? (
            <EmptyState
              icono={Route}
              titulo="Nada que enseñar con las soluciones prendidas"
              descripcion={`Aplica el paquete ${nombreElegido} o prende sus soluciones en el Catálogo de soluciones.`}
            />
          ) : (
            vista.flujos.map((flujo) => (
              <SectionCard
                key={flujo.id}
                titulo={flujo.titulo}
                extra={
                  <span className="text-sm text-texto-secundario tabular-nums">
                    {formatNumero(flujo.vistos)} de {formatNumero(flujo.pasos.length)}
                  </span>
                }
                sinPadding
              >
                <p className="border-b border-borde px-4 py-3 text-sm text-texto-secundario">
                  {flujo.gancho}
                </p>
                <ol className="divide-y divide-borde">
                  {flujo.pasos.map((visible, i) => (
                    <TarjetaPaso
                      key={visible.clave}
                      numero={i + 1}
                      visible={visible}
                      persona={personaDePaso(usuarios, visible.paso)}
                      onAlternar={alternar}
                    />
                  ))}
                </ol>
              </SectionCard>
            ))
          )}
        </>
      ) : null}
    </>
  );
}
