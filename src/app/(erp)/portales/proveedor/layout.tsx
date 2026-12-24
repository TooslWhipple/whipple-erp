import { VistaDeProveedor } from "@/modulos/portales/proveedor/comun/vista-de-proveedor";

export default function LayoutPortalProveedor({
  children,
}: LayoutProps<"/portales/proveedor">) {
  return <VistaDeProveedor>{children}</VistaDeProveedor>;
}
