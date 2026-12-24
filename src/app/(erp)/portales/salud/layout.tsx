import { VistaDePaciente } from "@/modulos/portales/salud/comun/vista-de-paciente";

export default function LayoutPortalPaciente({
  children,
}: LayoutProps<"/portales/salud">) {
  return <VistaDePaciente>{children}</VistaDePaciente>;
}
