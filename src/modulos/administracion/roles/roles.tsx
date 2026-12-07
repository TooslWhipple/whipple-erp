"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";

import {
  CampoFormulario,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { resolverRuta } from "@/nucleo/modulos/rutas";
import { normalizarPermisos } from "@/nucleo/sesion/permisos";
import { repoRoles, repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Rol, Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { ErrorDeNegocio } from "@/nucleo/tipos";
import { cn } from "@/lib/utils";
import { MODULOS } from "@/modulos/registro";

import {
  alternarPermiso,
  alternarPermisosDeModulo,
  alternarRecurso,
  construirMatriz,
  inicioPerdido,
  nombreDeCopia,
  nombreEnUso,
  puedeEliminarse,
  rutasIniciales,
} from "./agregados";
import { DialogoRol, ETIQUETA_ALCANCE } from "./dialogo-rol";
import { esquemaRol, type RolFormulario } from "./esquemas";
import { MatrizPermisos } from "./matriz-permisos";

const SIN_INICIO = "__sin-inicio";

function valoresDe(rol: Rol): RolFormulario {
  return {
    nombre: rol.nombre,
    descripcion: rol.descripcion,
    alcance: rol.alcance,
    rutaInicial: rol.rutaInicial,
    permisos: rol.permisos,
  };
}

/** Pantalla de Roles y permisos: lista de roles, datos del rol elegido y su matriz. */
export function PantallaRoles() {
  const roles = useLista(repoRoles);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();

  const error = roles.error ?? usuarios.error;
  if (error) {
    return (
      <>
        <PageHeader titulo="Roles y permisos" />
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      </>
    );
  }
  if (roles.cargando || usuarios.cargando) {
    return (
      <>
        <PageHeader titulo="Roles y permisos" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </>
    );
  }
  if (roles.datos.length === 0) {
    return <SinRoles />;
  }
  return <ContenidoRoles roles={roles.datos} usuarios={usuarios.datos} />;
}

function SinRoles() {
  const puedeCrear = usePermiso("administracion.roles.crear");
  const [dialogo, setDialogo] = useState(false);
  return (
    <>
      <PageHeader titulo="Roles y permisos" />
      <EmptyState
        icono={KeyRound}
        titulo="Todavía no hay roles"
        descripcion="Crea el primero para definir qué puede ver y hacer cada persona."
        accion={
          puedeCrear ? (
            <Button variant="outline" onClick={() => setDialogo(true)}>
              <Plus aria-hidden />
              Nuevo rol
            </Button>
          ) : undefined
        }
      />
      {puedeCrear ? (
        <DialogoRol abierto={dialogo} onAbiertoChange={setDialogo} onCreado={() => {}} />
      ) : null}
    </>
  );
}

function ContenidoRoles({
  roles,
  usuarios,
}: {
  roles: readonly Rol[];
  usuarios: readonly Usuario[];
}) {
  const { modulosActivos } = useConfiguracion();
  const puedeEditar = usePermiso("administracion.roles.editar");
  const puedeCrear = usePermiso("administracion.roles.crear");

  const [seleccionId, setSeleccionId] = useState(roles[0].id);
  const [dialogoNuevo, setDialogoNuevo] = useState(false);
  const [porEliminar, setPorEliminar] = useState(false);
  const [descartar, setDescartar] = useState<(() => void) | null>(null);

  const rol = roles.find((r) => r.id === seleccionId) ?? roles[0];
  const soloLectura = rol.deSistema || !puedeEditar;

  const form = useForm<RolFormulario>({
    resolver: zodResolver(esquemaRol),
    defaultValues: valoresDe(rol),
  });
  const { errors, isDirty } = form.formState;
  const [permisos, rutaInicial] = useWatch({
    control: form.control,
    name: ["permisos", "rutaInicial"],
  });

  // Aviso del navegador al recargar o cerrar con cambios sin guardar.
  useEffect(() => {
    if (!isDirty) return;
    const avisar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [isDirty]);

  const usuariosPorRol = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const usuario of usuarios) {
      cuenta.set(usuario.rolId, (cuenta.get(usuario.rolId) ?? 0) + 1);
    }
    return cuenta;
  }, [usuarios]);

  const matriz = useMemo(
    () => construirMatriz(MODULOS, modulosActivos, permisos),
    [modulosActivos, permisos],
  );

  const opcionesInicio = useMemo(() => {
    const rutas = rutasIniciales(permisos, MODULOS, modulosActivos).map((r) => ({
      valor: r.ruta,
      etiqueta: `${r.modulo} · ${r.etiqueta}`,
    }));
    if (rutaInicial !== "" && !rutas.some((r) => r.valor === rutaInicial)) {
      const pantalla = resolverRuta(rutaInicial, MODULOS);
      const motivo = inicioPerdido(rutaInicial, permisos)
        ? "sin permiso"
        : "módulo apagado";
      rutas.push({
        valor: rutaInicial,
        etiqueta: `${pantalla?.item.etiqueta ?? rutaInicial} (${motivo})`,
      });
    }
    return [{ valor: SIN_INICIO, etiqueta: "Sin pantalla de inicio" }, ...rutas];
  }, [permisos, modulosActivos, rutaInicial]);

  function protegido(accion: () => void) {
    if (isDirty) {
      setDescartar(() => accion);
    } else {
      accion();
    }
  }

  function mostrar(destino: Rol) {
    setSeleccionId(destino.id);
    form.reset(valoresDe(destino));
  }

  const guardar = useMutacion({
    ejecutar: async (valores: RolFormulario) => {
      if (rol.deSistema) {
        throw new ErrorDeNegocio("Un rol de sistema no se puede editar.");
      }
      const actuales = await repoRoles.listarTodas();
      if (nombreEnUso(valores.nombre, actuales, rol.id)) {
        throw new ErrorDeNegocio("Ya existe un rol con ese nombre.");
      }
      return repoRoles.actualizar(rol.id, {
        ...valores,
        permisos: normalizarPermisos(valores.permisos),
      });
    },
    exito: "Rol guardado.",
  });

  const duplicar = useMutacion({
    ejecutar: async (origen: Rol) => {
      const actuales = await repoRoles.listarTodas();
      return repoRoles.crear({
        nombre: nombreDeCopia(origen.nombre, actuales),
        descripcion: origen.descripcion,
        alcance: origen.alcance,
        deSistema: false,
        permisos: [...origen.permisos],
        rutaInicial: origen.rutaInicial,
      });
    },
    exito: (copia) => `Se creó "${copia.nombre}".`,
  });

  const eliminar = useMutacion({
    ejecutar: async (objetivo: Rol) => {
      const veredicto = puedeEliminarse(objetivo, await repoUsuarios.listarTodas());
      if (!veredicto.permitido) {
        throw new ErrorDeNegocio(veredicto.motivo);
      }
      await repoRoles.eliminar(objetivo.id);
    },
    exito: "Rol eliminado.",
  });

  async function enviar(valores: RolFormulario) {
    if (nombreEnUso(valores.nombre, roles, rol.id)) {
      form.setError("nombre", { message: "Ya existe un rol con ese nombre." });
      return;
    }
    if (inicioPerdido(valores.rutaInicial, valores.permisos)) {
      form.setError("rutaInicial", {
        message: "La pantalla de inicio ya no está permitida: elige otra.",
      });
      return;
    }
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      form.reset(valoresDe(resultado.salida));
    }
  }

  function cambiarPermisos(nuevos: string[]) {
    form.setValue("permisos", nuevos, { shouldDirty: true });
    form.clearErrors("rutaInicial");
  }

  const moduloPorId = (id: string) => MODULOS.find((modulo) => modulo.id === id);
  const conteoPermisos = (r: Rol) => formatNumero(r.permisos.length);
  const usuariosDe = (r: Rol) => usuariosPorRol.get(r.id) ?? 0;

  return (
    <>
      <PageHeader
        titulo="Roles y permisos"
        conteo={roles.length}
        descripcion="Qué puede ver y hacer cada rol, y en qué sucursales."
        acciones={
          <>
            <SoloConPermiso permiso="administracion.roles.crear">
              <Button
                variant="outline"
                onClick={() => protegido(() => setDialogoNuevo(true))}
              >
                <Plus aria-hidden />
                Nuevo rol
              </Button>
            </SoloConPermiso>
            <SoloConPermiso permiso="administracion.roles.editar">
              <Button
                type="submit"
                form="formulario-rol"
                disabled={!isDirty || guardar.pendiente || rol.deSistema}
              >
                {guardar.pendiente ? "Guardando…" : "Guardar cambios"}
              </Button>
            </SoloConPermiso>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
        <SectionCard titulo="Roles" sinPadding>
          <ul className="flex flex-col">
            {roles.map((r) => (
              <li key={r.id} className="border-b border-borde last:border-b-0">
                <button
                  type="button"
                  aria-pressed={r.id === rol.id}
                  onClick={() =>
                    r.id === rol.id ? undefined : protegido(() => mostrar(r))
                  }
                  className={cn(
                    "flex w-full cursor-pointer flex-col gap-1 px-4 py-2.5 text-left transition-colors duration-150 ease-salida hover:bg-superficie-hundida max-lg:min-h-11",
                    r.id === rol.id && "bg-marca-sutil",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "truncate text-sm text-texto",
                        r.id === rol.id ? "font-semibold" : "font-medium",
                      )}
                    >
                      {r.nombre}
                    </span>
                    {r.deSistema ? <StatusChip tono="azul" etiqueta="Sistema" /> : null}
                  </span>
                  <span className="text-xs text-texto-secundario tabular-nums">
                    {ETIQUETA_ALCANCE[r.alcance]} · {formatNumero(usuariosDe(r))}{" "}
                    {usuariosDe(r) === 1 ? "usuario" : "usuarios"} · {conteoPermisos(r)}{" "}
                    permisos
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </SectionCard>

        <div className="flex min-w-0 flex-col gap-6">
          {rol.deSistema ? (
            <p className="rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm text-texto-secundario">
              Solo lectura: un rol de sistema tiene todos los permisos y no se edita ni se
              elimina.
            </p>
          ) : !puedeEditar ? (
            <p className="rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm text-texto-secundario">
              Solo lectura: tu rol puede ver los roles, pero no cambiarlos.
            </p>
          ) : null}

          <SectionCard
            titulo={rol.nombre}
            extra={
              <>
                <SoloConPermiso permiso="administracion.roles.crear">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={duplicar.pendiente}
                    onClick={() =>
                      protegido(async () => {
                        const resultado = await duplicar.ejecutar(rol);
                        if (resultado.ok) {
                          mostrar(resultado.salida);
                        }
                      })
                    }
                  >
                    <Copy aria-hidden />
                    Duplicar
                  </Button>
                </SoloConPermiso>
                {!rol.deSistema ? (
                  <SoloConPermiso permiso="administracion.roles.eliminar">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => protegido(() => setPorEliminar(true))}
                    >
                      <Trash2 aria-hidden />
                      Eliminar
                    </Button>
                  </SoloConPermiso>
                ) : null}
              </>
            }
          >
            <form id="formulario-rol" onSubmit={form.handleSubmit(enviar)} noValidate>
              <fieldset disabled={soloLectura} className="grid gap-4 sm:grid-cols-2">
                <CampoFormulario
                  etiqueta="Nombre"
                  htmlFor="editar-rol-nombre"
                  requerido
                  error={errors.nombre?.message}
                >
                  <Input
                    id="editar-rol-nombre"
                    aria-invalid={errors.nombre ? true : undefined}
                    {...form.register("nombre")}
                  />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="Descripción"
                  htmlFor="editar-rol-descripcion"
                  error={errors.descripcion?.message}
                >
                  <Input id="editar-rol-descripcion" {...form.register("descripcion")} />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="Alcance"
                  htmlFor="editar-rol-alcance"
                  ayuda="Un rol de alcance global puede ver todas las sucursales."
                >
                  <Controller
                    control={form.control}
                    name="alcance"
                    render={({ field }) => (
                      <Select
                        items={ETIQUETA_ALCANCE}
                        value={field.value}
                        onValueChange={(valor) => field.onChange(valor ?? "SUCURSAL")}
                      >
                        <SelectTrigger id="editar-rol-alcance" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="SUCURSAL">
                            {ETIQUETA_ALCANCE.SUCURSAL}
                          </SelectItem>
                          <SelectItem value="GLOBAL">
                            {ETIQUETA_ALCANCE.GLOBAL}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="Pantalla de inicio"
                  htmlFor="editar-rol-inicio"
                  error={errors.rutaInicial?.message}
                  ayuda="Solo pantallas con permiso de ver."
                >
                  <Controller
                    control={form.control}
                    name="rutaInicial"
                    render={({ field }) => (
                      <Select
                        items={Object.fromEntries(
                          opcionesInicio.map((o) => [o.valor, o.etiqueta]),
                        )}
                        value={field.value === "" ? SIN_INICIO : field.value}
                        onValueChange={(valor) => {
                          field.onChange(
                            valor === null || valor === SIN_INICIO ? "" : valor,
                          );
                          form.clearErrors("rutaInicial");
                        }}
                      >
                        <SelectTrigger
                          id="editar-rol-inicio"
                          className="w-full"
                          aria-invalid={errors.rutaInicial ? true : undefined}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {opcionesInicio.map((opcion) => (
                            <SelectItem key={opcion.valor} value={opcion.valor}>
                              {opcion.etiqueta}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </CampoFormulario>
              </fieldset>
            </form>
          </SectionCard>

          <MatrizPermisos
            modulos={matriz}
            soloLectura={soloLectura}
            onAlternarPermiso={(codigo, marcado) =>
              cambiarPermisos(alternarPermiso(permisos, codigo, marcado))
            }
            onAlternarRecurso={(modulo, recursoId, marcado) => {
              const manifiesto = moduloPorId(modulo);
              if (manifiesto) {
                cambiarPermisos(
                  alternarRecurso(permisos, manifiesto, recursoId, marcado),
                );
              }
            }}
            onAlternarModulo={(modulo, marcado) => {
              const manifiesto = moduloPorId(modulo);
              if (manifiesto) {
                cambiarPermisos(alternarPermisosDeModulo(permisos, manifiesto, marcado));
              }
            }}
          />
        </div>
      </div>

      {puedeCrear ? (
        <DialogoRol
          abierto={dialogoNuevo}
          onAbiertoChange={setDialogoNuevo}
          onCreado={mostrar}
        />
      ) : null}

      <DialogoConfirmar
        abierto={porEliminar}
        onAbiertoChange={setPorEliminar}
        destructivo
        titulo={`¿Eliminar el rol "${rol.nombre}"?`}
        descripcion="El rol y sus permisos se borran y no se pueden recuperar. Solo se puede eliminar un rol sin usuarios asignados."
        textoConfirmar="Eliminar rol"
        onConfirmar={async () => {
          const resultado = await eliminar.ejecutar(rol);
          if (resultado.ok) {
            setPorEliminar(false);
            const siguiente = roles.find((r) => r.id !== rol.id);
            if (siguiente) {
              mostrar(siguiente);
            }
          }
        }}
      />

      <DialogoConfirmar
        abierto={descartar !== null}
        onAbiertoChange={(abrir) => !abrir && setDescartar(null)}
        titulo="Hay cambios sin guardar"
        descripcion="Si continúas, se pierden los cambios que hiciste en este rol."
        textoConfirmar="Descartar cambios"
        destructivo
        onConfirmar={() => {
          descartar?.();
          setDescartar(null);
        }}
      />
    </>
  );
}
