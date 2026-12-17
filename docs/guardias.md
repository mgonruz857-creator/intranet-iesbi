# Guardias

Módulo de la intranet para ausencias del profesorado y cobertura de guardias. Decisiones de Miguel Ángel (19/11/2026).

## Cómo funciona

- **Ausencia:** el docente elige el día; la app le muestra sus clases de ese día (del horario del panel) con grupo y
  aula. Marca las horas, escribe el motivo y la tarea de cada hora (texto y archivo opcional, máx. 8 MB).
  Jefatura (permiso JEFATURA) puede registrarla por otro docente.
- **Motivo:** dato personal. Solo lo ven el propio docente y quien tiene permiso JEFATURA (Jefatura y Dirección).
- **Reparto automático:** cada hora se asigna al docente de guardia de esa hora (casillas GUARDIA del horario de
  Séneca) que no esté ausente ese día ni tenga otra guardia a esa hora. Sin nadie libre: "sin cubrir" (en rojo para
  Jefatura). Si quien cubre registra después una ausencia ese día, sus guardias pendientes se reparten de nuevo.
- **Grupos conflictivos (1.4.0, 27/11/2026, normas de Miguel Ángel):** todo FP y FP Básica, 3º ESO A, 3º ESO C y
  4º ESO A (`GRUPOS_CONFLICTIVOS` y `esConflictivo_`). Cuentas del curso (hechas + pendientes):
  - Hora de un grupo conflictivo: va quien menos guardias en conflictivos lleva, entre los que no llevan más de 2
    guardias (`TOLERANCIA_TOTAL`) por encima del que menos lleva en total; si empatan, quien menos lleva en total.
  - Hora de otro grupo: quien menos guardias lleva en total; si empatan, quien más conflictivos ha cubierto.
  - Último desempate: orden alfabético del correo. Si solo hay uno libre, va él ("salvo que no quede otra").
  - El recuento de Jefatura muestra la columna "En grupos conflictivos".
- **Desdobles como grupos propios (1.9.0, 04/12/2026, decisión de Miguel Ángel):** los grupos de Séneca que no son un
  grupo de Convivencia (desdobles…) se guardan en el horario como «G:» + su nombre de Séneca (`grupoPropio` en
  `src/nucleo/seneca/horarioSeneca.ts`, elegible en Panel → Horarios: grupo de Convivencia, grupo propio o «no es un
  grupo», '-'). Guardias los trata como grupos independientes y nunca como conflictivos; el servidor central no se los
  pasa a Salidas ni a Convivencia (`esGrupoPropio`). Guardias es independiente de Convivencia.
- **Compensar con el grupo de guardia (1.8.0, 04/12/2026, decisión de Miguel Ángel):** las cuentas anteriores (total y
  conflictivos) solo incluyen las guardias de esa misma franja (mismo día de la semana y hora). Así cada docente se
  iguala con los compañeros que tienen guardia a esa hora, y las guardias que haga en otra franja no le restan aquí.
- **No repetir en el día (1.11.0, 09/12/2026, decisión de Miguel Ángel):** antes que las cuentas de la franja, se prefiere
  a quien menos ausencias ha cubierto ese mismo día, pero solo entre los que no llevan más de 2 guardias (`TOLERANCIA_DIA`)
  por encima del que menos lleva en esa franja. Así solo repite si no queda otra opción o si la franja se desequilibraría.
  El reparto se hace al registrar la ausencia: lo ya asignado no se mueve. Pruebas: `pruebas/guardias_dia.test.mts`.
- **Cuadrante de Dirección (1.10.0, 09/12/2026, decisión de Miguel Ángel):** el Excel de Dirección «EQUIPOS DE GUARDIA
  TODO EL CURSO» (una hoja por trimestre) se sube en Panel → Horarios y **manda** sobre las guardias del PDF de Séneca, que
  queda solo como comprobación. Lector en `src/nucleo/seneca/cuadranteDireccion.ts` (lee el .xlsx a mano porque hace falta
  el color de la letra): «(PAC)» = guardia en el aula PAC (no cubre ausencias; si un trimestre no trae marcas, hereda las
  del anterior: son las mismas personas, confirmado por él); en rojo = guardia que ese docente pierde ese trimestre por la
  de recreo (no la hace). Los nombres se emparejan con el profesorado (diminutivos, erratas de una letra; lo dudoso se
  elige a mano y se recuerda en `correspondencia_docentes`). El servidor central lo guarda en `cuadrante_guardias`
  (acción `guardarCuadranteGuardias`, solo panel; se borra al cambiar de curso) y se lo pasa a Guardias en `datosCentro`
  sin las perdidas y con las de un titular de baja pasadas al sustituto. Guardias (`horario_(fecha)`) toma el trimestre de
  la fecha (el último que ha empezado): sus guardias sustituyen a las de clase del horario (las de recreo siguen saliendo
  del horario); las del aula PAC salen en el cuadrante del día como «(aula PAC)» y no entran en el reparto.
  Panel → Horarios → «Ver el horario de un docente» también lo aplica (trimestre de hoy): «Guardia PAC» y sin las rojas.
  Excel ficticio: `npx tsx pruebas/cuadrante_ficticio.mts salida.xlsx`. Pruebas: `pruebas/guardias_cuadrante.test.mts`.
- **Cambios:** solo Jefatura/Dirección cambia quién cubre y asigna los grupos sin cubrir; un docente no puede cogerlos (29/11/2026, Guardias 1.7.0).
- **Registro:** quien cubre (o Jefatura) la marca como hecha y anota incidencias.
- **Recuento:** guardias por docente desde el 1 de septiembre (empieza de cero cada curso).
- **Guardias de recreo:** solo se ven en el cuadrante del día; no se asignan.
- **Cada docente ve solo lo suyo (1.6.0, 29/11/2026, petición de Miguel Ángel):** en "Día" un docente ve solo las
  guardias que le tocan y las horas de su propia ausencia ("Su ausencia"); no ve los grupos sin cubrir. Del cuadrante solo ve sus franjas de guardia (también la de
  recreo) con los compañeros que comparten esa franja. Jefatura/Dirección sigue viéndolo todo e imprime el parte diario
  para la sala de profesores. Lo filtra el servidor (`dia_`); la web filtra también por si el servidor es anterior.
  La vista se recarga sola cada minuto, así que si a media mañana alguien comunica o amplía una ausencia, la guardia
  nueva aparece sin hacer nada.
- **Más grupos que docentes de guardia (29/11/2026):** el reparto nunca pone a nadie en dos grupos a la vez; lo que no
  cabe queda "sin cubrir" y lo resuelve Dirección a mano. Para que no se le pase: aviso rojo al entrar en el módulo
  ("Hoy hay N grupos sin cubrir"), recuadro en "Día" por hora (cuántos grupos sin profesor, cuántos de guardia y qué
  grupos quedan), aviso al registrar una ausencia que deja horas sin cubrir, y en "Cambiar quién la cubre" se indica
  quién está libre y quién "ya cubre" otro grupo a esa hora. Asignar a mano sí permite dar dos grupos a un docente.
  El parte del día no se puede imprimir mientras quede un grupo sin cubrir (botón desactivado y, si se imprime con el
  navegador, sale solo un aviso). Si no hay nadie de guardia, se puede asignar a "Otro docente" del claustro.
- **Privacidad de la cobertura (20/11/2026):** el docente que registra su ausencia no sabe quién cubre sus horas ni si
  alguna ha quedado sin cubrir (ni al registrarla, ni en "Mis ausencias", ni en el día: ve "Su ausencia"). Solo
  Jefatura/Dirección lo ve. Lo controla el servidor (`registrarAusencia_` y `vistaGuardia_`, marca `propia`).
- **Parte diario (20/11/2026):** Jefatura/Dirección imprime desde "Día" el parte de guardias de la fecha elegida:
  Desde el 09/12/2026 el parte impreso no lleva las guardias de recreo (petición de Miguel Ángel); en pantalla siguen.
  hora, grupo, aula, docente ausente, quién cubre (o SIN CUBRIR), tarea, más el profesorado de
  guardia. Sin motivos. (Se puede guardar en PDF desde el diálogo de imprimir.)
- **Mi horario (20/11/2026):** cada docente ve e imprime su horario semanal (acción `miHorario`; incluye las horas
  prestadas si es sustituto). Jefatura puede ver el de cualquier docente.
- **Modificar una ausencia (1.3.0, 20/11/2026):** al elegir un día con ausencia ya comunicada, la pantalla pasa a
  "Modificar": las horas comunicadas salen marcadas con "Quitar esta hora" (`quitarHora`) y las demás se pueden marcar
  y añadir a la misma ausencia (`registrarAusencia` con `ausencia`). `misClases` devuelve `comunicadas`. Si se quita la
  última hora, la ausencia se anula. No se quita una hora con la guardia ya hecha; un día pasado solo lo cambia
  Jefatura/Dirección. En "Mis ausencias", botón "Modificar".
- **Aviso al entrar (1.3.0):** cada docente ve arriba "Hoy tiene N guardias asignadas" con hora, grupo, aula y a quién
  sustituye (acción `misGuardias`, sin el motivo).

## Piezas

- `servidores/guardias/Code.gs`: servidor (Apps Script dentro de una hoja con las pestañas Ausencias y Guardias;
  archivos de tarea en la carpeta Tareas_Guardias junto a la hoja). Solo entra con el acceso único (`entrarConVale`).
  Profesorado, permiso (DOCENTE / JEFATURA) y horarios: `datosCentro` del servidor central (caché de 10 minutos).
  Propiedades: `SECRETO_INTRANET` y `URL_SERVIDOR_CENTRAL`. Funciones de editor: `configurarHoja`,
  `probarServidorCentral`, `limpiarCache`.
- Horarios: el servidor central guarda filas `[email, día, desde, hasta, grupo, aula]`; las horas de guardia llevan
  grupo `GUARDIA` o `GUARDIA_RECREO` (`tipoGuardia` en `src/nucleo/seneca/horarioSeneca.ts`, al subir el PDF en el
  panel). `datosCentro` no las envía a salidas.
- `src/modulos/guardias/`: pantallas Día, Ausencias y Recuento (solo JEFATURA). URL del servidor en
  `config/entorno.ts` (o `VITE_URL_API_GUARDIAS`).
- Pruebas: `pruebas/guardias.test.mts`. Local: `pruebas/guardias/servidor-local.mjs` (puerto 8789).

- Grupos conflictivos (1.12.0, 17/12/2026): los marca el Panel → Grupos (llegan en `grupos` de `datosCentro`); sin lista del Panel, la regla de siempre (FP, FPB, 3º ESO A, 3º ESO C, 4º ESO A). Los `G:` nunca son conflictivos.

## Botones de Jefatura en «Día» (17/12/2026)

Petición de Miguel Ángel: Jefatura/Dirección gestiona cada guardia desde su fila, sin abrir «Tarea»:
- **Cubre:** desplegable para elegir quién la cubre (en rojo si está sin cubrir).
- **Hecha** / **Deshacer**: marca la guardia como hecha (las incidencias siguen dentro de «Tarea»).
- **No hace falta**: quita esa hora de la ausencia (acción `quitarHora`) porque el docente ha vuelto; si le quedan
  horas después ese día, pregunta si quitarlas también. Si no le quedan horas, la ausencia se anula sola.
Solo web; el servidor no cambia. El profesorado ve la fila como antes.
