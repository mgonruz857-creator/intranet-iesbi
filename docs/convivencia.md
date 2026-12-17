# Módulo de convivencia (SIGC-BI)

Copiado de `mgonruz857-creator/ConvivenciaIesbiClaude` (commit b5fb30f, 21/10/2026) a `src/modulos/convivencia/`.
El 28/11/2026, antes del paso al centro, se trajeron los cambios de la app del centro del 31/10 al 12/11
(hasta `convivenciaiesbi.github.io` 46066c6: móvil con dos conductas, «Guardia» como lugar, PDF con 5ª casilla
«guardado en Séneca», partes por docente, histórico de veces a 0 puntos, «Quitar puntos sin parte», aviso rojo de
expedientes sin completar, recuperación semanal solo en la ESO y sin botones de borrado masivo). Desde ese día la
convivencia solo se cambia aquí.
Las notas siguientes vienen de su CLAUDE.md, con las rutas adaptadas a la intranet.

Importante: el servidor de PRODUCCIÓN (`API_Convivencia_BlasInfante`, implementación `…HimLNQ`) es el que usa
la app del centro convivenciaiesbi.github.io. Desde la intranet no se genera ni se cambia hasta que Miguel Ángel
lo diga expresamente.

## Servidor (Google Apps Script)

- El código del servidor se genera desde `src/modulos/convivencia/services/appsScriptServidor.ts` (plantilla `String.raw`:
  **sin comillas invertidas ni `${` dentro**). Generarlo con:
  `npx tsx -e "import('./src/modulos/convivencia/services/appsScriptServidor.ts').then(m=>require('fs').writeFileSync('/home/claude/Servidor_PRUEBAS_v2.gs', m.generarServidorAppsScript()))"`
  (con `ENTORNO = 'PRODUCCION'` en `src/config/entorno.ts` sale el de producción; en esta intranet NO se genera el de producción hasta que Miguel Ángel lo diga). Enviárselo como archivo.
- PRUEBAS: proyecto `API_SIGC_PRUEBAS` en la cuenta de Miguel Ángel (mgonruz857), carpeta SIGC_PRUEBAS.
- PRODUCCIÓN: proyecto `API_Convivencia_BlasInfante` en la cuenta del centro; implementación de siempre
  (termina en `…HimLNQ`), se actualiza con "Gestionar implementaciones → lápiz → Nueva versión" (misma URL).
  Volver atrás = elegir la versión anterior.
- Si el cambio añade o cambia acciones del servidor que usa la app → hace falta **nueva versión de la
  implementación**. Si solo afecta a tareas programadas o funciones de editor → basta con pegar y guardar.
- Si se añaden permisos nuevos (correo, tareas…), Google los pide al ejecutar una función desde el editor:
  avisar de que **marque todas las casillas**.
- Funciones de editor existentes: `crearSecretoIntranet` (acceso único de la intranet; ver CLAUDE.md), `restablecerClaveAdministrador`, `diagnosticoDatos`,
  `activarResumenDiario`, `probarResumenTutores`, `enviarResumenTutores`, `desactivarResumenDiario`,
  `revisarVersionesDatos` (solo lee las versiones de Drive), `restaurarUltimaVersionValida` (si el archivo está vacío o dañado),
  `activarCopiasDiarias`, `copiaSeguridadDiaria`, `listarCopiasDiarias`, `restaurarCopiaDiaria` (con `FECHA_COPIA_A_RESTAURAR`), `desactivarCopiasDiarias`
  (y las de recuperación ya usadas: `prepararPartesParaRevisar`, `buscarTextosEnVersiones`, `aplicarTextosRecuperados`).

## Emergencias con los datos (qué hacer)

Antes de tocar nada, **no restaurar ni borrar sin que Miguel Ángel lo decida** (norma 3). Pedirle capturas.

- **La app dice "No se puede leer el archivo de datos de Drive"** (el servidor se detiene sin escribir; pasó el
  21/10/2026, Drive dejó el archivo con 0 bytes en un guardado que tardó 35 s):
  1. En Drive (cuenta del centro), vista de lista de la carpeta: ¿cuántos archivos con el nombre del archivo de
     datos?, tamaño, fecha. Un duplicado con el mismo nombre también provoca el error (se arregla renombrándolo).
  2. Si está vacío o dañado: ejecutar `revisarVersionesDatos` (solo lee) y revisar con él la versión buena más
     reciente (fecha, nº de partes/alumnos/profesores).
  3. Con su visto bueno: `restaurarUltimaVersionValida` (guarda `COPIA_RESTAURACION_…json`) y comprobar la app.
  4. Ejecuciones: buscar el `doPost` anormalmente largo a esa hora. Si tardó más de 30 s, la app no recibió la
     confirmación y el cambio quedó pendiente en ese dispositivo (se reenvía solo).
- **Hay que volver a un día anterior** (p. ej. borrados por error descubiertos tarde): copias diarias en
  `COPIAS_SEGURIDAD`; `listarCopiasDiarias`, poner la fecha en `FECHA_COPIA_A_RESTAURAR`, guardar,
  `restaurarCopiaDiaria` (guarda antes `COPIA_ANTES_DE_RESTAURAR_…`), y volver a dejar la línea vacía.
  Avisar de que se deshace lo registrado después de esa fecha.
- **Olvido de la contraseña del administrador**: `restablecerClaveAdministrador`.
- Protección activa: tras cada guardado el servidor comprueba que el archivo no ha quedado vacío
  (`comprobarEscritura`); si lo está, reescribe; si sigue, devuelve `ESCRITURA_FALLIDA` y la app conserva el cambio.

## Pruebas

- Servidor y app con Drive simulado: `pruebas/convivencia/*.test.mts` → `npx tsx pruebas/convivencia/<nombre>.test.mts` (todas: `npm run test:convivencia`).
  Ejecutar todas antes de entregar un cambio del servidor. 
- Tipos y compilación: `npx tsc --noEmit -p .` y `npm run build`.

## Curso escolar (servidor central)

- El curso lo decide el servidor: `curso_actual` (si nunca se ha cambiado, por la fecha: desde septiembre, el nuevo).
  `curso_actual`, `cursos_archivados` y `fecha_cambio_curso` solo los escribe el servidor (no cambian con `guardar`).
- `cambiarCurso` (solo administradores del panel, Panel → Curso escolar): copia en `COPIAS_SEGURIDAD`, archivo
  `Curso_AAAA-AAAA.json` con alumnado, partes, compensaciones y expedientes del curso cerrado, y vuelta a cero.
- `leerCursoArchivado`: Analítica lee los cursos archivados (solo administración).
- La app manda `curso_actual` al guardar; si no coincide tras un cambio de curso, el servidor responde
  `CURSO_CAMBIADO` y la app vacía su caché y se recarga (así un dispositivo atrasado no resucita partes archivados).
- Los partes de los expedientes abiertos se archivan con el curso; el expediente sigue abierto en el curso nuevo.
- Después del cambio se importa el archivo de alumnado de Séneca del curso nuevo (Panel → Alumnado). Antes de guardar
  se ve un resumen (`previsualizarImportacionAlumnos`): nuevos, cambios de grupo y quien ya no figura, marcado para darse
  de baja (motivo «No figura en Séneca (curso …)»). Quien tiene un expediente abierto sale aparte sin marcar; si falta
  más de la mitad del alumnado activo (archivo parcial) no se marca a nadie.
- Grupos al importar (17/12/2026): un curso del archivo que no es ningún grupo del centro (`reconocerGrupoEducativo`
  devuelve null) detiene la importación con un aviso; los grupos del centro sin alumnado en el archivo salen como aviso
  (`revisarGruposImportacion`). Los grupos del centro se gestionan en Panel → Grupos (clave `grupos_centro`, acción
  `guardarGrupos`, `src/nucleo/grupos.ts`); sin lista guardada, los de siempre (`GRUPOS_POR_DEFECTO`).
- Convivencia ya no tiene su propio botón de nuevo curso (los cursos guardados antes en el navegador se siguen viendo).

## Reglas de la app que hay que respetar

- Carnet de puntos: empieza en 10; los partes restan; las medidas restaurativas suman (máx. 10);
  +1 punto cada 7 días naturales desde el ÚLTIMO parte que restó puntos (los de 0 puntos y las medidas no reinician).
- El profesorado sin privilegios solo recibe lo imprescindible (el servidor filtra; `vistaDocente`).
  Los tutores ven completo lo de su grupo. Un docente puede asignarse una tutoría libre en su perfil.
- El PDF de un expediente de sanción solo se genera con los 4 trámites marcados.
- Primer acceso de un docente (desde el 29/11/2026): escribe el **código de primer acceso** de 6 cifras que le da Jefatura
  (Panel → Profesorado → Contraseña; acción `restablecerClave`, que devuelve `codigo`, vale 30 días y una sola vez) y su
  contraseña dos veces (mínimo 8 caracteres con letras y números). Sin código nadie puede estrenar una cuenta ajena.
  El administrador que olvide la suya: `restablecerClaveAdministrador` escribe el código en el registro del editor.
- Partes del profesorado (desde el 29/11/2026): el servidor rechaza partes con puntos fuera de 0–10, con un alumno que
  no existe o de más de unas 15.000 letras, y el docente nunca fija la tramitación. Su autor los corrige o borra solo
  mientras Jefatura no los haya tramitado (estado distinto de pendiente, observaciones o fecha de comunicación); el
  borrado queda en el registro. Después solo los cambia Jefatura.
- Cambiar la contraseña cierra las sesiones de los demás equipos. Entrar no espera turno (solo para pasar una contraseña
  de la versión 1); si hay demasiada cola, el servidor responde `OCUPADO` con un mensaje claro.
- Resumen por correo a tutores: lunes a viernes 8:30, solo con partes nuevos, sin datos del alumnado.
- Expedientes de sanción (05/12/2026): uno o varios tramos (`tramos`: desde, hasta, aula o casa). Al abrir uno nuevo el
  alumno vuelve a 10 puntos (`recupera_puntos`; los anteriores al 05/12 no). Ciclos de FP: leves 4, graves 10, móvil
  entregado 0 (`esGrupoCicloFP`); la FP Básica conserva su régimen (leves +4, graves 10).
- Aula PAC por sanción: los días de un tramo en el aula, el profesorado de guardia confirma por horas (1ª a 6ª) si el
  alumno está (acción `asistenciaAulaPAC`; hoy cualquier docente, otro día solo Jefatura; deshace quien lo marcó o
  Jefatura). Se guarda en `asistencia_aula_pac` (clave del servidor, no cambia con `guardar`).

## Documentos

- Manuales (Claude Docs): "Manual del profesorado – SIGC-BI" y "Manual del Equipo de Convivencia – SIGC-BI".
  Actualizarlos cuando un cambio afecte a lo que explican (preguntar antes si no está claro).
