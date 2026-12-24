# Whipple ERP

ERP modular y de marca blanca, con un catálogo de 88 soluciones, todas
construidas, que se prenden por solución o por paquete (Constructora,
Distribuidora, Plazas e inmobiliarias, Servicios industriales y Completo). Es
una **demo sin servidor**: todo corre en el navegador, con usuarios de un clic y datos de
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
  `titular-de-portal.ts` decide de quién son los datos de un portal externo: un
  usuario externo ve lo suyo y un rol con «Ver los portales como su titular»
  (Dirección y Administración) elige como quién verlo.
- `src/nucleo/modulos`: tipos de manifiesto y de aporte, las 88 soluciones del
  catálogo (`soluciones.ts`), paquetes (`paquetes.ts`), aportes, rutas, huella de
  datos y configuración.
- `/guia-de-diseno` muestra todos los tokens y componentes en sus estados: es la
  referencia visual antes de construir una pantalla.

## Agregar un módulo

1. Crea la carpeta `src/modulos/<id>/` con su `manifiesto.ts` (un
   `ManifiestoModulo`): nombre, descripción, icono, `area` del catálogo, si es
   esencial, qué módulos `requiere`, sus pantallas (ruta, etiqueta, permiso
   `ver` y `solucion`), sus recursos con acciones y las `soluciones` del
   catálogo que ya construyó. El id ya existe en `IdModulo`
   (`src/nucleo/modulos/tipos.ts`).
2. Agrega su manifiesto a la lista de `MODULOS` en `src/modulos/registro.ts`.
   Con eso el módulo aparece en el menú, en la paleta de comandos, en los
   permisos y sus soluciones salen como disponibles en el Catálogo de
   soluciones.
3. Escribe su lógica en `dominio/` (funciones puras con `*.test.ts`), sus datos
   en `datos/` (`semillas.ts`, `repositorios.ts`, `servicios.ts`) y sus
   pantallas en carpetas propias.
4. Crea las páginas en `src/app/(erp)/<ruta>/page.tsx`: solo importan y pintan
   la pantalla del módulo. La guardia del grupo `(erp)` ya revisa sesión,
   módulo activo, solución prendida y permiso.
5. Lo que otros módulos usen se exporta desde `src/modulos/<id>/index.ts`.

### Ampliar un módulo ajeno con un aporte

Para agregar pantallas o soluciones a un módulo que creó otro, no se edita su
manifiesto: se crea `src/modulos/<id>/aporte-<tema>.ts`, que exporta un
`AporteDeModulo` (`modulo`, y opcionales `navegacion`, `recursos`,
`soluciones`, `alertas`, `tareas` y `autorizacionesDemo`), y se agrega a
`APORTES` en `src/modulos/registro.ts`. `combinarManifiestos`
(`src/nucleo/modulos/aportes.ts`) lo suma al módulo; lanza un error si el
módulo no tiene manifiesto o si una ruta o un permiso se repite.

### Soluciones y paquetes

- Cada pantalla declara su `solucion` (un `IdSolucion` de `SOLUCIONES`), y esa
  solución debe estar en las `soluciones` de su módulo. Solo las pantallas de
  los módulos esenciales pueden no declararla. Una pantalla se ve si su módulo
  está activo, su solución está prendida y el rol tiene su permiso.
- Un módulo está activo si es esencial, si tiene alguna solución prendida o si
  lo requiere otro módulo activo.
- Los paquetes (`PAQUETES` en `src/nucleo/modulos/paquetes.ts`) prenden las
  soluciones disponibles de sus áreas. Con un paquete elegido, lo recién
  construido aparece solo al abrir la aplicación; un cambio a mano deja el
  paquete como «personalizado».

El guion para presentar la demo está en **Administración → Recorrido de demo**,
que solo ven el Director general y el Administrador. Por paquete, enseña sus
flujos en orden: cada paso dice qué pantalla abrir, con qué usuario demo
entrar, qué hacer y qué decir; desde ahí se aplica el paquete y se marcan los
pasos vistos. Sus datos viven en `src/modulos/administracion/recorrido/`:
cada oleada tiene su archivo de flujos (`flujos-oleada-1.ts` y
`flujos-oleada-2.ts`), cada sub-plan de las oleadas 3 y 4 el suyo
(`flujos-<hijo>.ts`, p. ej. `flujos-logistica.ts`; los de la oleada 4 son
`flujos-copilotos.ts`, `flujos-fiscal-e-inteligencia.ts`,
`flujos-ganaderia.ts`, `flujos-ganaderia-compra-y-cierre.ts`,
`flujos-inversionistas.ts`, `flujos-salud.ts` y `flujos-integraciones.ts`) y
`datos.ts` los ordena por paquete. `datos.test.ts` impide que un paso apunte a
una pantalla que no existe, a otra solución o a un usuario sin el permiso de
esa pantalla, exige que el recorrido Completo cite toda solución con pantalla
y que cada paquete tenga un paso de cada solución de las oleadas 3 y 4 que
prende.

El comparativo de Tablero → Tablero por sucursal usa los últimos 30 días hasta
hoy y la utilidad de las dos sucursales sale positiva.

### Reglas para manifiestos y aportes

- Un manifiesto o un aporte importa de forma estática solo tipos y datos
  planos. `alertas` y `tareas` cargan su archivo con `import()` dinámico dentro
  de la función; si no, el registro cerraría un ciclo de imports.
- Si cambias una semilla que ya existía, sube `VERSION_SEMILLAS` en
  `src/nucleo/claves.ts`. Agregar colecciones, recursos o permisos no lo
  requiere: la huella de datos cambia sola.
- `src/modulos/presupuesto-de-datos.test.ts` siembra todas las colecciones de
  todos los repositorios en memoria y exige que ninguna pase de 300 filas y
  que el total serializado quede por debajo de 3.5 millones de caracteres
  (`localStorage` admite unos 5). Ninguna imagen ni archivo va como texto
  dentro de una colección.

## Cambiar a una API real

Las pantallas nunca leen el almacenamiento directo: pasan por los repositorios
(`crearRepositorio`) y los servicios de cada módulo. Para conectar un servidor
se reescribe la carpeta `datos/` de cada módulo para que llame a la API,
conservando las mismas firmas; los componentes y las reglas de `dominio/` no
cambian.

## Dónde viven los datos de la demo

- Datos: `localStorage`, claves `whipple-erp:v1:<colección>`. Se siembran la
  primera vez que se leen, relativos al día en que se abre la demo.
- Configuración (marca, soluciones prendidas, paquete, tema, densidad):
  `whipple-erp:configuracion`.
- Sesión (usuario y sucursal elegida): `whipple-erp:sesion`.
- Modo de datos (demo o en blanco): `whipple-erp:modo`.
- Pasos vistos del Recorrido de demo: `whipple-erp:recorrido`. Sobrevive al
  reinicio por huella y a «Restablecer datos demo».
- Huella de datos: `whipple-erp:huella`. Resume los permisos registrados y
  `VERSION_SEMILLAS`; si al abrir la aplicación no coincide con la guardada,
  se borran los datos de la demo (no la configuración ni la sesión) y se
  vuelven a sembrar.

Para prender o apagar soluciones, o aplicar un paquete, abre **Administración
→ Catálogo de soluciones**. Para volver a empezar con los datos, abre
**Administración → Datos de la demo**: «Restablecer datos demo» vuelve a
sembrar los ejemplos y «Empezar en blanco» deja solo lo esencial. Las dos
conservan la marca, las soluciones, el tema, la densidad y la sesión. Borrar el
almacenamiento del sitio en el navegador lo reinicia todo.
