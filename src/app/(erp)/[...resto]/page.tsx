import { PantallaNoDisponible } from "@/components/layout/pantalla-no-disponible";

/** Ruta comodín del ERP: lo que no tiene página propia se pinta como "No disponible". */
export default function PaginaNoDisponible() {
  return <PantallaNoDisponible motivo="no-existe" />;
}
