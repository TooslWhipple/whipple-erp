# Whipple ERP

ERP modular y de marca blanca, pensado para constructoras. Es una **demo sin
servidor**: todo corre en el navegador, con usuarios de un clic y datos de
ejemplo que se guardan en `localStorage`. No necesita base de datos ni
variables de entorno.

## Instalar y arrancar

Requiere Node 22 y npm.

```bash
npm install
npm run dev        # http://localhost:3100
```

En producción local: `npm run build` y luego `npm start` (también en el
puerto 3100).

## Comandos

| Comando                | Qué hace                                        |
| ---------------------- | ----------------------------------------------- |
| `npm run lint`         | ESLint sobre todo el proyecto                   |
| `npm run typecheck`    | Genera los tipos de rutas de Next y corre `tsc` |
| `npm test`             | Pruebas de Vitest (lógica pura, entorno node)   |
| `npm run build`        | Compila la aplicación                           |
| `npm run format`       | Prettier sobre el repositorio                   |
| `npm run format:check` | Revisa el formato sin escribir                  |

## Mapa de carpetas

```
src/
  app/              rutas de Next: /entrar, /guia-de-diseno y el grupo (erp)
  components/
    ui/             primitivos (shadcn sobre @base-ui/react) con los tokens propios
    shared/         componentes del sistema de diseño: tabla, indicadores, formularios…
    layout/         cascarón: riel de módulos, panel, barra superior, guardia
  nucleo/           base común: datos, sesión, permisos, módulos, tema y formato
  modulos/          un módulo por carpeta, más registro.ts con la lista de módulos
```

- `src/nucleo/datos`: almacén, repositorios, bitácora y hooks de react-query.
- `src/nucleo/sesion`: usuarios, roles, sucursales, permisos y `useSesion`.
- `src/nucleo/modulos`: tipos de manifiesto, rutas, perfiles y configuración.
- `/guia-de-diseno` muestra todos los tokens y componentes en sus estados: es la
  referencia visual antes de construir una pantalla.

## Agregar un módulo

1. Crea la carpeta `src/modulos/<id>/` con su `manifiesto.ts`: nombre,
   descripción, icono, si es esencial, qué módulos requiere, sus pantallas
   (ruta, etiqueta, permiso `ver`) y sus recursos con acciones.
2. Agrega una línea en `src/modulos/registro.ts`. Con eso el módulo aparece en
   el menú, en la paleta de comandos, en los permisos y en Módulos y datos.
3. Escribe su lógica en `dominio/` (funciones puras con `*.test.ts`), sus datos
   en `datos/` (`semillas.ts`, `repositorios.ts`, `servicios.ts`) y sus
   pantallas en carpetas propias.
4. Crea las páginas en `src/app/(erp)/<ruta>/page.tsx`: solo importan y pintan
   la pantalla del módulo. La guardia del grupo `(erp)` ya revisa sesión,
   módulo encendido y permiso.
5. Lo que otros módulos usen se exporta desde `src/modulos/<id>/index.ts`.

## Cambiar a una API real

Las pantallas nunca leen el almacenamiento directo: pasan por los repositorios
(`crearRepositorio`) y los servicios de cada módulo. Para conectar un servidor
se reescribe la carpeta `datos/` de cada módulo para que llame a la API,
conservando las mismas firmas; los componentes y las reglas de `dominio/` no
cambian.

## Dónde viven los datos de la demo

- Datos: `localStorage`, claves `whipple-erp:v1:<colección>`. Se siembran la
  primera vez que se leen, relativos al día en que se abre la demo.
- Configuración (marca, módulos, tema, densidad): `whipple-erp:configuracion`.
- Sesión (usuario y sucursal elegida): `whipple-erp:sesion`.
- Modo de datos (demo o en blanco): `whipple-erp:modo`.

Para volver a empezar, entra como Administrador y abre **Administración →
Módulos y datos**: «Restablecer datos demo» vuelve a sembrar los ejemplos y
«Empezar en blanco» deja solo lo esencial. Las dos conservan la marca, los
módulos, el tema, la densidad y la sesión. Borrar el almacenamiento del sitio
en el navegador lo reinicia todo.
