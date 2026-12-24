import { VistaDeInversionista } from "@/modulos/portales/inversionista/comun/vista-de-inversionista";

export default function LayoutPortalInversionista({
  children,
}: LayoutProps<"/portales/inversionista">) {
  return <VistaDeInversionista>{children}</VistaDeInversionista>;
}
