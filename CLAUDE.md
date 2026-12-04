# Instrucciones para Claude – Intranet IES Blas Infante

Leer esto entero antes de empezar, y también `PLAN_DE_TRABAJO.md` (actualizarlo al terminar cada cambio).

## Con quién trabajas

- **Miguel Ángel González**, profesor e ingeniero informático del centro. Usa Linux.
- **Responder SIEMPRE en español.** Lenguaje claro, sin jerga ni nombres internos de herramientas.
- Cuando solo pregunta ("¿se podría…?", "¿cómo lo ves?"), **responder y proponer, sin tocar nada**.

## Lo que NUNCA se toca

La intranet copia código de las apps existentes, pero **no escribe en ellas**:

- `convivenciaiesbi/convivenciaiesbi.github.io` → **es la app de convivencia que está funcionando en el centro.**
  Ni su repositorio, ni su servidor de Apps Script (`API_Convivencia_BlasInfante`), ni sus datos de Drive.
- `mgonruz857-creator/ConvivenciaIesbiClaude` (copia de pruebas de convivencia) y
  `mgonruz857-creator/salidas-bano-iesbi` (salidas al baño): solo lectura, para copiar código.

## Normas que no se negocian

1. **Todo se prueba primero en PRUEBAS.** Esta copia trabaja siempre con `ENTORNO = 'PRUEBAS'`
   (`src/config/entorno.ts`). Se pasa al centro solo cuando Miguel Ángel lo diga.
2. **Nunca datos reales en pruebas ni en el repositorio.** Un archivo real que aporte se usa solo para lo pedido,
   no se publica y se borra al terminar.
3. **No recuperar ni restaurar datos sin preguntarle antes.**
4. **No tener ni pedir la contraseña de la cuenta del centro** (14007180.aplicaciones@g.educaand.es). Los pasos en
   Apps Script con esa cuenta los hace él, con instrucciones paso a paso.

## Repositorios y direcciones

- Desarrollo (aquí se trabaja): `mgonruz857-creator/intranet-iesbi`, rama `main` = PRUEBAS
  → https://mgonruz857-creator.github.io/intranet-iesbi/
- Destino final: se transferirá a la organización `intranetiesbi` y se renombrará `intranetiesbi.github.io`
  → https://intranetiesbi.github.io/ (cuando esté terminada y Miguel Ángel lo diga).
- Cada push a `main` publica con GitHub Actions (Pages).

## Cómo está hecha

- React 19 + TypeScript + Vite + Tailwind v4 + lucide-react. Navegación con `#/<módulo>`.
- `src/nucleo/`: portada, franja superior de la intranet, lista de módulos (`modulos.ts`) y navegación (`ruta.ts`).
- `src/config/entorno.ts`: único sitio donde se elige PRUEBAS / PRODUCCION para toda la intranet.
- `src/modulos/<módulo>/`: cada módulo, cargado solo al entrar. Cada uno conserva su propio servidor de
  Apps Script, sus datos y (de momento) su propio inicio de sesión. Sus direcciones de servidor están en
  `src/modulos/<módulo>/config/entorno.ts`.
- **Acceso único** (`src/nucleo/accesoUnico.ts`, `src/nucleo/sesion.ts`): el inicio de sesión de la intranet es el de
  convivencia (su servidor identifica al profesorado). Para entrar en otro módulo, el servidor de convivencia firma un
  vale de un solo uso (acción `valeIntranet`, 2 minutos) con la clave `SECRETO_INTRANET` de sus propiedades; el
  servidor del módulo lo comprueba con la misma clave (acción `entrarConVale`) y abre su propia sesión. La clave se
  crea con la función de editor `crearSecretoIntranet` (convivencia) y se copia a mano en las propiedades del script
  de los demás servidores. Si un servidor aún no lo tiene, el módulo pide su propia contraseña como antes.
  Al cerrar la sesión de convivencia se cierran también las de los demás módulos.
- **Servidor central**: el de convivencia guarda también los datos comunes de la intranet: `horarios`,
  `horarios_pendientes` (páginas de Séneca sin docente), `horarios_grupos` (PDF «Horarios de grupos» de Séneca, solo para el panel; acción `guardarHorariosGrupos`), `sustituciones` (titular de baja → sustituto) y `permisos_intranet` (permiso de cada docente en cada módulo
  y quién administra el panel). Solo cambian con sus acciones (`guardarPermisos`, `guardarHorarios`,
  `resolverHorarioPendiente`, `gestionarSustitucion`), nunca con `guardar`. También el curso escolar (`curso_actual`,
  `cursos_archivados`), que solo cambia con `cambiarCurso` desde el panel (ver `docs/convivencia.md`). Los demás servidores leen lo que necesitan con
  `datosCentro` (petición firmada con `SECRETO_INTRANET`, sin teléfonos ni datos de familias). Ver `docs/convivencia.md`.
  Salidas lo usa si su script tiene la propiedad `URL_SERVIDOR_CENTRAL` (ver `docs/salidas.md`).
- **Panel del centro** (`src/modulos/panel`): solo para administradores del panel (`perfilIntranet` → `permisos.panel`).
  Pestañas: Profesorado, Alumnado y Copias de seguridad (las pantallas de gestión de convivencia, `EtlImportView` con
  la prop `seccion`, mismo guardado; requieren además ser administrador de Convivencia), Permisos y Horarios
  (lector del PDF de Séneca en `src/nucleo/seneca`) y Curso escolar (cambio de curso para toda la intranet).
  En Convivencia solo queda un enlace al panel para el cambio de curso (`seccion="convivencia"`).
- **Servidor único** (20/11/2026, `docs/servidor-unico.md`): salidas y guardias van también como archivos
  `Salidas.gs`/`Guardias.gs` dentro del proyecto del servidor central (generados con `servidores/unico/generar.mts`
  desde `servidores/<módulo>/Code.gs`, que siguen siendo la única fuente). La app les habla allí con
  `{ modulo, accion, token }` y la sesión de la intranet; si el servidor central no los lleva, usa su servidor propio.
- Módulos: `convivencia` (notas en `docs/convivencia.md`), `salidas` (notas en `docs/salidas.md`, servidor en
  `servidores/salidas/Code.gs`) y `guardias` (notas en `docs/guardias.md`, servidor en `servidores/guardias/Code.gs`).

## Pruebas

- `npm run build`: tipos y compilación.
- `npm run test:convivencia`: servidor y app de convivencia con Drive simulado y datos ficticios.
- `npm run test:salidas`: servidor de salidas (simulador) y lector de horarios de Séneca.
- `npm run test:acceso`: vales entre servidores (`acceso_unico`), servidor central (`datos_centro`) y salidas leyendo
  del servidor central (`salidas_central`), guardias (`guardias`) y el servidor único (`servidor_unico`).
- `npm run test:preproduccion`: pruebas previas a producción del servidor único con el centro ficticio (seguridad,
  acceso, concurrencia, volumen, resistencia). La accesibilidad se prueba aparte con el servidor local:
  `AXE=<axe.min.js> node pruebas/preproduccion/accesibilidad.cjs`.
- `npm test`: todas las anteriores.
- Probar la intranet entera sin Google (servidores simulados): ver la cabecera de `pruebas/convivencia/servidor-local.mts`.
- `npm run test:seguridad`: auditoría de convivencia. En PRUEBAS fallan SEC-11 y SEC-13, igual que en
  ConvivenciaIesbiClaude (comprueban la cuenta del centro y el cierre de sesión en el navegador).
