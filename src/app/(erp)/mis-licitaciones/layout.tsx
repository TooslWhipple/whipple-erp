import { VistaDeContratista } from "@/modulos/obra/portal/vista-de-contratista";

export default function LayoutMisLicitaciones({
  children,
}: LayoutProps<"/mis-licitaciones">) {
  return <VistaDeContratista>{children}</VistaDeContratista>;
}
