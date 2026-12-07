"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { AccionesFormulario, CampoFormulario } from "@/components/shared";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutacion } from "@/nucleo/datos/hooks";
import { normalizarRfc } from "@/nucleo/rfc";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import type { Empresa } from "@/nucleo/sesion/tipos";
import { ErrorDeNegocio } from "@/nucleo/tipos";

import { rfcEnUso } from "./agregados";
import { esquemaEmpresa, type EmpresaFormulario } from "./esquemas";

const VALORES_NUEVA: EmpresaFormulario = {
  razonSocial: "",
  rfc: "",
  regimenFiscal: "",
  codigoPostal: "",
};

function valoresDe(empresa: Empresa | undefined): EmpresaFormulario {
  return empresa
    ? {
        razonSocial: empresa.razonSocial,
        rfc: empresa.rfc,
        regimenFiscal: empresa.regimenFiscal,
        codigoPostal: empresa.codigoPostal,
      }
    : VALORES_NUEVA;
}

/** Alta y edición de una empresa. `empresa` indefinida es un alta. */
export function DialogoEmpresa({
  abierto,
  onAbiertoChange,
  empresa,
  empresas,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  empresa?: Empresa;
  empresas: readonly Empresa[];
}) {
  const form = useForm<EmpresaFormulario>({
    resolver: zodResolver(esquemaEmpresa),
    defaultValues: valoresDe(empresa),
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (abierto) {
      form.reset(valoresDe(empresa));
    }
  }, [abierto, empresa, form]);

  const guardar = useMutacion({
    ejecutar: async (valores: EmpresaFormulario) => {
      const actuales = await repoEmpresas.listarTodas();
      if (rfcEnUso(valores.rfc, actuales, empresa?.id)) {
        throw new ErrorDeNegocio("Ya existe una empresa con ese RFC.");
      }
      const datos = { ...valores, rfc: normalizarRfc(valores.rfc) };
      return empresa
        ? repoEmpresas.actualizar(empresa.id, datos)
        : repoEmpresas.crear({ ...datos, activa: true });
    },
    exito: empresa ? "Empresa actualizada." : "Empresa creada.",
  });

  async function enviar(valores: EmpresaFormulario) {
    if (rfcEnUso(valores.rfc, empresas, empresa?.id)) {
      form.setError("rfc", { message: "Ya existe una empresa con ese RFC." });
      return;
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
          <DialogTitle>{empresa ? "Editar empresa" : "Nueva empresa"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(enviar)}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Razón social"
              htmlFor="empresa-razon"
              requerido
              error={errors.razonSocial?.message}
            >
              <Input
                id="empresa-razon"
                aria-invalid={errors.razonSocial ? true : undefined}
                {...form.register("razonSocial")}
              />
            </CampoFormulario>
          </div>
          <CampoFormulario
            etiqueta="RFC"
            htmlFor="empresa-rfc"
            requerido
            error={errors.rfc?.message}
          >
            <Input
              id="empresa-rfc"
              className="font-mono uppercase"
              aria-invalid={errors.rfc ? true : undefined}
              {...form.register("rfc")}
            />
          </CampoFormulario>
          <CampoFormulario
            etiqueta="Código postal"
            htmlFor="empresa-cp"
            requerido
            error={errors.codigoPostal?.message}
          >
            <Input
              id="empresa-cp"
              inputMode="numeric"
              maxLength={5}
              aria-invalid={errors.codigoPostal ? true : undefined}
              {...form.register("codigoPostal")}
            />
          </CampoFormulario>
          <div className="sm:col-span-2">
            <CampoFormulario
              etiqueta="Régimen fiscal"
              htmlFor="empresa-regimen"
              requerido
              error={errors.regimenFiscal?.message}
            >
              <Input
                id="empresa-regimen"
                aria-invalid={errors.regimenFiscal ? true : undefined}
                {...form.register("regimenFiscal")}
              />
            </CampoFormulario>
          </div>
          <div className="sm:col-span-2">
            <AccionesFormulario
              onCancelar={() => onAbiertoChange(false)}
              pendiente={guardar.pendiente}
              textoGuardar={empresa ? "Guardar cambios" : "Crear empresa"}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
