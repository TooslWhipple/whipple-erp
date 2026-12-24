import { VistaDeCliente } from "@/modulos/portales/cliente/comun/vista-de-cliente";

export default function LayoutPortalCliente({
  children,
}: LayoutProps<"/portales/cliente">) {
  return <VistaDeCliente>{children}</VistaDeCliente>;
}
