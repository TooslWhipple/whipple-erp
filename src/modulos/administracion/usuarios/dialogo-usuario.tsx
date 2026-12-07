"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutacion } from "@/nucleo/datos/hooks";
import { ErrorDeNegocio } from "@/nucleo/tipos";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Rol, Sucursal, Usuario } from "@/nucleo/sesion/tipos";

import {
  ID_ROL_CONTRATISTA,
  correoEnUso,
  puedeCambiarRol,
  type ContextoUsuarios,
} from "./agregados";
import { esquemaUsuario, type UsuarioFormulario } from "./esquemas";

const VALORES_NUEVO: UsuarioFormulario = {
  nombre: "",
  correo: "",
  cargo: "",
  rolId: "",
  sucursalId: "",
  esVendedor: false,
};

function valoresDe(usuario: Usuario | undefined): UsuarioFormulario {
  return usuario
    ? {
        nombre: usuario.nombre,
        correo: usuario.correo,
        cargo: usuario.cargo,
        rolId: usuario.rolId,
        sucursalId: usuario.sucursalId,
        esVendedor: usuario.esVendedor,
      }
    : VALORES_NUEVO;
}

/** Alta y edición de un usuario. `usuario` indefinido es un alta. */
export function DialogoUsuario({
  abierto,
  onAbiertoChange,
  usuario,
  roles,
  sucursales,
  contexto,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  usuario?: Usuario;
  roles: readonly Rol[];
  sucursales: readonly Sucursal[];
  contexto: ContextoUsuarios;
}) {
  const form = useForm<UsuarioFormulario>({
    resolver: zodResolver(esquemaUsuario),
    defaultValues: valoresDe(usuario),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(valoresDe(usuario));
    }
  }, [abierto, usuario, form]);

  const opcionesRol = roles.filter(
    (rol) => rol.id !== ID_ROL_CONTRATISTA || rol.id === usuario?.rolId,
  );
  const opcionesSucursal = sucursales.filter(
    (sucursal) => sucursal.activa || sucursal.id === usuario?.sucursalId,
  );
  const itemsRol = Object.fromEntries(opcionesRol.map((rol) => [rol.id, rol.nombre]));
  const itemsSucursal = Object.fromEntries(
    opcionesSucursal.map((sucursal) => [sucursal.id, sucursal.nombre]),
  );

  const guardar = useMutacion({
    ejecutar: async (valores: UsuarioFormulario) => {
      // Se revalida contra los datos más recientes, no contra los de la pantalla.
      const usuarios = await repoUsuarios.listarTodas();
      if (correoEnUso(valores.correo, usuarios, usuario?.id)) {
        throw new ErrorDeNegocio("Ya existe un usuario con ese correo.");
      }
      if (usuario) {
        const actual = usuarios.find((u) => u.id === usuario.id) ?? usuario;
        const veredicto = puedeCambiarRol(actual, valores.rolId, {
          usuarios,
          roles: contexto.roles,
          usuarioSesionId: contexto.usuarioSesionId,
        });
        if (!veredicto.permitido) {
          throw new ErrorDeNegocio(veredicto.motivo);
        }
        return repoUsuarios.actualizar(usuario.id, valores);
      }
      return repoUsuarios.crear({ ...valores, activo: true });
    },
    exito: usuario ? "Usuario actualizado." : "Usuario creado.",
  });

  async function enviar(valores: UsuarioFormulario) {
    if (correoEnUso(valores.correo, contexto.usuarios, usuario?.id)) {
      form.setError("correo", { message: "Ya existe un usuario con ese correo." });
      return;
    }
    if (usuario) {
      const veredicto = puedeCambiarRol(usuario, valores.rolId, contexto);
      if (!veredicto.permitido) {
        form.setError("rolId", { message: veredicto.motivo });
        return;
      }
    }
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok) {
      onAbiertoChange(false);
    }
  }

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !guardar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>{usuario ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Nombre"
              htmlFor="usuario-nombre"
              requerido
              error={errors.nombre?.message}
            >
              <Input
                id="usuario-nombre"
                aria-invalid={errors.nombre ? true : undefined}
                {...form.register("nombre")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="Correo"
            htmlFor="usuario-correo"
            requerido
            error={errors.correo?.message}
          >
            <Input
              id="usuario-correo"
              type="email"
              aria-invalid={errors.correo ? true : undefined}
              {...form.register("correo")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Cargo"
            htmlFor="usuario-cargo"
            error={errors.cargo?.message}
          >
            <Input
              id="usuario-cargo"
              aria-invalid={errors.cargo ? true : undefined}
              {...form.register("cargo")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Rol"
            htmlFor="usuario-rol"
            requerido
            error={errors.rolId?.message}
          >
            <Controller
              control={form.control}
              name="rolId"
              render={({ field }) => (
                <Select
                  items={itemsRol}
                  value={field.value}
                  onValueChange={(valor) => field.onChange(valor ?? "")}
                >
                  <SelectTrigger
                    id="usuario-rol"
                    className="w-full"
                    aria-invalid={errors.rolId ? true : undefined}
                  >
                    <SelectValue placeholder="Elige un rol" />
                  </SelectTrigger>
                  <SelectContent>
                    {opcionesRol.map((rol) => (
                      <SelectItem key={rol.id} value={rol.id}>
                        {rol.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Sucursal"
            htmlFor="usuario-sucursal"
            requerido
            error={errors.sucursalId?.message}
          >
            <Controller
              control={form.control}
              name="sucursalId"
              render={({ field }) => (
                <Select
                  items={itemsSucursal}
                  value={field.value}
                  onValueChange={(valor) => field.onChange(valor ?? "")}
                >
                  <SelectTrigger
                    id="usuario-sucursal"
                    className="w-full"
                    aria-invalid={errors.sucursalId ? true : undefined}
                  >
                    <SelectValue placeholder="Elige una sucursal" />
                  </SelectTrigger>
                  <SelectContent>
                    {opcionesSucursal.map((sucursal) => (
                      <SelectItem key={sucursal.id} value={sucursal.id}>
                        {sucursal.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="esVendedor"
              render={({ field }) => (
                <Label className="text-sm font-normal">
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(marcado) => field.onChange(marcado === true)}
                  />
                  Es vendedor (aparece en Vendedores y metas)
                </Label>
              )}
            />
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={usuario ? "Guardar cambios" : "Crear usuario"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
