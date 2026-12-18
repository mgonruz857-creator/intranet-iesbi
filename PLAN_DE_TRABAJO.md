# Plan de trabajo – Intranet IESBI

convivenciaiesbi.github.io (la app del centro) no se toca en ninguna fase.

## ✅ Fase 1 – Portada + convivencia (PRUEBAS)

- [x] Portada con los tres módulos (salidas y guardias como "Próximamente") y franja para volver.
- [x] Convivencia copiada de ConvivenciaIesbiClaude (b5fb30f) en `src/modulos/convivencia`, contra SIGC_PRUEBAS.
- [x] Entorno único en `src/config/entorno.ts`.
- [x] Pruebas de convivencia adaptadas (`pruebas/convivencia`) y pasando.
- [x] Quitadas dependencias que no se usaban (express, @google/genai, dotenv, motion) y `dist/` fuera del repositorio.
- [ ] Probar en la web de pruebas con usuarios de pruebas.

Mientras convivencia siga cambiando en ConvivenciaIesbiClaude, hay que traer esos cambios aquí.
Propuesta: a partir de ahora, los cambios nuevos de convivencia se hacen en la intranet.

## ✅ Fase 2 – Salidas al baño (PRUEBAS)

- [x] Copiada de `salidas-bano-iesbi` (e9be6b7): `src/modulos/salidas`, `servidores/salidas/Code.gs`, `pruebas/salidas`.
- [x] Usa el mismo servidor de PRUEBAS que ya tenía (hoja con alumnado ficticio). PRODUCCION sigue sin URL.
- [x] Pruebas pasando (15) y probada en el navegador con el simulador.
- [ ] Probar en la web de pruebas.

Igual que con convivencia: los cambios nuevos de salidas, mejor hacerlos ya en la intranet.

## Fase 3 – Acceso único

- [x] Un solo inicio de sesión en la portada (el de convivencia); salidas entra sola con un vale firmado.
- [x] Servidores: `valeIntranet` + `crearSecretoIntranet` (convivencia) y `entrarConVale` (salidas, v1.1.0).
- [x] Pruebas: `pruebas/acceso_unico.test.mts` y prueba completa en el navegador con servidores simulados.
- [x] Servidores de PRUEBAS pegados y clave copiada (19/11/2026). Funciona: salidas entra sin contraseña.
- Pendiente para producción: lo mismo con los servidores del centro, cuando se decida pasar la intranet.

## Servidor único (20/11/2026)

- [x] Salidas y guardias dentro del proyecto del servidor central (`docs/servidor-unico.md`): una sola sesión, una
      llamada para entrar en cada módulo, datos del centro sin pasar por la red, cambios del panel al momento.
- [x] Instalado por Miguel Ángel en API_Intranet_PRUEBAS y comprobado (20/11). Los servidores propios quedan de respaldo.
- [ ] Al pasar a producción: un único servidor de producción; retirar vales, `SECRETO_INTRANET` y
      `URL_SERVIDOR_CENTRAL` cuando ya no se usen.

## Fase 4 – Guardias

- [x] Ausencias, cuadrante de guardias (horario de Séneca), reparto automático, registro y recuento (19/11/2026,
      ver `docs/guardias.md`). Motivo solo para JEFATURA; recuento desde el 1 de septiembre.
- [x] Servidor de guardias de pruebas creado (Guardias_PRUEBAS en proyectoIntranet/PRUEBAS) y conectado (19/11).
- [x] Parte diario imprimible (Jefatura/Dirección), "Mi horario" para el profesorado y el docente ausente no sabe si
      alguna hora queda sin cubrir (20/11, servidor de guardias 1.1.0: hay que pegarlo de nuevo y publicar versión).
- [ ] Volver a subir el PDF de horarios de Séneca en el panel (para guardar las horas de guardia y las aulas).
- [x] Avisos de horarios (20/11, pedido por Miguel Ángel): aviso permanente arriba del panel (docentes sin horario y
      horarios de Séneca sin docente). Las páginas del PDF sin docente se guardan como pendientes
      (`horarios_pendientes`); desde Horarios se asignan, se da de alta al docente con el nombre de Séneca (el horario
      se le asigna solo; requiere ser administrador de Convivencia) o se descartan (acción `resolverHorarioPendiente`).
- [x] Sustituciones (20/11, decisiones de Miguel Ángel): en Panel → Horarios. Mientras dura, el titular no puede entrar
      (login, sesión y vales), no aparece en `datosCentro`, y su horario (prestado, no copiado: `horariosEfectivos`) y su
      tutoría pasan al sustituto; el titular de baja no recibe nada. Si el sustituto se va, se asigna otro (con opción
      de darlo de baja). Al volver el titular, todo vuelve a él y se puede dar de baja al sustituto
      (acción `gestionarSustitucion`, datos en `sustituciones`).
- [x] 17/12/2026: en «Día», Jefatura/Dirección tiene en cada fila «Cubre», «Hecha» y «No hace falta» (quita la hora y,
      si quiere, las siguientes de esa ausencia). Solo web (ver `docs/guardias.md`).

## Pendiente (cuando proceda) – Panel de control unificado

Petición de Miguel Ángel (28/10/2026): profesorado y alumnado se usan en varios módulos y hoy están duplicados.
Hay que reestructurarlo en un panel de control común antes de que crezcan los módulos.

Duplicidades actuales:
- **Profesorado**: en el JSON de convivencia (`profesores`, con rol y tutoría) y en la pestaña `Profesorado` de la
  hoja de salidas (con `rol` DOCENTE/DIRECTIVO y aula). Un alta o una baja hay que hacerla dos veces.
- **Alumnado**: en el JSON de convivencia (`alumnos`, importado de Séneca) y en la pestaña `Alumnado` de salidas.
  Mismos identificadores y códigos de grupo, pero copias distintas.
- **Horarios**: solo en salidas (pestaña `Horario`, leída del PDF de Séneca). Guardias también los necesitará.
- **Roles y permisos**: cada módulo tiene los suyos (ROLE_CONVIVENCIA_ADMIN… / DIRECTIVO).
- **Contraseñas**: con el acceso único sobran las propias de salidas (y no debería tenerlas guardias).

Propuesta (19/11/2026, pendiente de aprobar): https://claude.ai/artifact/Cchzun6RSMWfnudF3VLqXr

Decisiones de Miguel Ángel (19/11/2026):
- Los datos viven en el servidor de convivencia, que pasa a llamarse **servidor central de la intranet**
  (en pruebas, el proyecto `API_SIGC_PRUEBAS` se puede renombrar `API_Intranet_PRUEBAS`; producción no se toca).
- Gestionan el panel los administradores de convivencia y, después, Jefatura, Dirección y Miguel Ángel.
  Los administradores del panel se pueden añadir y quitar desde el propio panel (siempre queda al menos uno).
- El lector del PDF de horarios de Séneca pasa al panel.
- Bajas: se conserva el histórico y se ocultan de las listas.
- Salidas y guardias nunca reciben teléfonos ni datos de familias.
- Cambio de curso: **a la vez desde el panel**. Los datos del centro (alumnado, grupos, horarios) cambian una sola vez
  y cada módulo archiva su histórico en ese momento; convivencia mantiene visibles los expedientes abiertos.
  (Se construye al final.)

Pasos:
- [x] Paso 1: servidor central (pruebas): `horarios` y `permisos_intranet` (solo cambian con sus acciones),
      acciones `perfilIntranet`, `panelLeer`, `guardarPermisos`, `guardarHorarios` y `datosCentro` (firmada,
      para otros servidores). Pruebas en `pruebas/datos_centro.test.mts`.
- [x] Paso 2: Panel del centro en la intranet: profesorado y permisos (salidas, guardias, administradores del panel)
      y horarios desde el PDF de Séneca. Alumnado: de momento sigue en Convivencia (enlace desde el panel).
- [x] Pegar el servidor central de pruebas en Apps Script y probar el panel (Miguel Ángel, 19/11).
- [x] Altas/bajas de profesorado y alumnado desde el panel (19/11, aprobado por Miguel Ángel): pestañas Profesorado,
      Alumnado (con importación de Séneca y fusión de repetidos) y Copias de seguridad. Mismos datos y guardado que
      convivencia; en Convivencia queda un aviso con enlace y solo los cursos escolares. Requiere ser administrador de
      Convivencia (un administrador del panel que no lo sea ve un aviso). Restaurar desde archivo sigue en la ventana
      de mantenimiento de Drive de Convivencia.
- [x] Paso 3: salidas lee del servidor central (servidor de salidas 1.2.0). Con la propiedad `URL_SERVIDOR_CENTRAL`
      toma profesorado, alumnado, horarios y permiso DIRECTIVO de `datosCentro` (caché de 10 minutos); sus pestañas
      Profesorado, Alumnado y Horario dejan de usarse. Pruebas en `pruebas/salidas_central.test.mts`.
- [x] Pegar el servidor de salidas 1.2.0 en PRUEBAS, añadir `URL_SERVIDOR_CENTRAL` y ejecutar `probarServidorCentral`
      (Miguel Ángel, 19/11: funciona).

Drive (19/11/2026): todo lo de la intranet va en la carpeta `proyectoIntranet` del Drive de Miguel Ángel
(`proyectoIntranet/PRUEBAS/`: API_Intranet_PRUEBAS, hoja de salidas, SIGC_PRUEBAS y lo nuevo, como guardias;
más adelante `proyectoIntranet/PRODUCCION/`). Siempre en Mi unidad, mismo propietario. La convivencia en uso no se mueve.
- [x] Paso 4: guardias (pendiente de configurar en Apps Script).
- [x] Cambio de curso desde el panel (20/11, aprobado por Miguel Ángel punto por punto): pestaña Curso escolar,
      solo administradores del panel, se confirma escribiendo el curso nuevo. Copia de seguridad completa antes;
      el curso cerrado va a `Curso_AAAA-AAAA.json` (Analítica lo carga sola); partes y compensaciones a cero, siguen
      los expedientes abiertos; alumnado a 10 puntos (opción de vaciarlo); se borran horarios y tutorías; terminan las
      sustituciones (los sustitutos no marcados se dan de baja). Guardias y salidas no cambian. Un dispositivo con el
      curso anterior no puede guardar (`CURSO_CAMBIADO`, se recarga). Pruebas en `pruebas/cambio_curso.test.mts`.
- [x] Importación de Séneca con resumen previo y bajas de quien ya no figura (20/11, aprobado por Miguel Ángel);
      el panel la recuerda al terminar el cambio de curso. Pruebas en `pruebas/convivencia/importar_seneca.test.mts`.
- [x] Prueba de uso con 7 perfiles ficticios (`pruebas/usuarios/`) y sus 10 mejoras (20/11, aprobadas por Miguel Ángel):
      aviso claro y visible a la titular de baja; barra inferior en Convivencia en el móvil; grupo de la hora actual
      elegido solo en el parte (`mi_horario` en los datos de convivencia); casillas grandes y «Todo el día/Ninguna» en
      Ausencias; Mi horario por días en el móvil; sin jerga; correo de almacenamiento solo para la administración;
      nombre del docente en Salidas (1.3.1); «Es el horario de…» para sustitutos (`sustituye_a`, guardias 1.2.1).
- [x] Guardias 1.3.0 (20/11/2026): modificar una ausencia ya comunicada (añadir o quitar horas) y aviso al entrar de las
      guardias asignadas hoy (prueba `pruebas/guardias_modificar.test.mts`).
- [ ] Pegar Intranet.gs, Salidas.gs y Guardias.gs nuevos en API_Intranet_PRUEBAS y probar el cambio de curso (Miguel Ángel).
- [x] Normas del centro (27/11/2026, Salidas 1.4.0 y Guardias 1.4.0): salidas con dos edificios (A = cursos pares y
      1º FP Básica, B = el resto; máximo 2 fuera por edificio), 1ª y 4ª hora sin salidas salvo excepción del profesor,
      3ª y 5ª recomendadas, una salida por tramo; guardias que rotan quién cubre los grupos conflictivos (FP, FP Básica,
      3º ESO A, 3º ESO C, 4º ESO A) sin descompensar el total (`pruebas/guardias_conflictivos.test.mts`).
- [x] Reloj de pruebas (28/11/2026, Salidas 1.5.0 y Guardias 1.5.0): simular día y hora desde la web, solo en PRUEBAS
      (ver `docs/servidor-unico.md`).
- [ ] Pegar Salidas.gs 1.5.0 y Guardias.gs 1.5.0 en API_Intranet_PRUEBAS y publicar nueva versión (Miguel Ángel).
- [x] Guardias 1.6.0 (29/11/2026): en "Día" cada docente ve solo sus guardias y sus franjas del cuadrante; Jefatura y
      Dirección lo ven todo e imprimen el parte. Filtrado en el servidor (`dia_`) y en la web.
- [x] Aviso a Dirección cuando hay más grupos que docentes de guardia (29/11/2026, solo web): lo asigna a mano.
- [ ] Pegar Guardias.gs 1.6.0 en API_Intranet_PRUEBAS y publicar nueva versión (Miguel Ángel). Producción solo con su sí.
- [x] Pruebas antes de producción (20/11/2026, `pruebas/preproduccion/`, `npm run test:preproduccion`): seguridad (44),
      acceso (34), concurrencia (40 docentes a la vez), volumen (un curso de 750 alumnos y 5.000 partes: 3,8 MB),
      resistencia (archivo estropeado, pestañas borradas, peticiones raras) y accesibilidad con axe-core en móvil y
      ordenador (`accesibilidad.cjs`, con el servidor local). Arreglado: texto que empieza por `=` en las hojas de
      salidas/guardias se guarda como texto (Salidas 1.3.2, Guardias 1.2.2); nadie coge dos guardias a la misma hora;
      contraste de los botones azules (sky-700) y etiqueta del selector de docente del parte. Quitado el filtro heredado
      que ocultaba en la app a los docentes `prof-02/03/04` y cuatro correos de prueba (`getProfesores`).

Resumen de la propuesta:
- Una única fuente de "datos del centro" (profesorado, alumnado, grupos, horarios, curso escolar) con un panel
  para Jefatura/Dirección: altas, bajas, importación de Séneca (alumnado ODS y PDF de horarios) y roles por módulo.
- Los módulos leen de ella en lugar de tener su copia. Opciones: que la sirva el servidor de convivencia
  (ya tiene profesorado y alumnado) o un servidor "núcleo" nuevo; decidir pensando en el tamaño del JSON de convivencia.
- Permisos por módulo en un solo sitio (p. ej. profesor → {convivencia: ADMIN, salidas: DIRECTIVO, guardias: …}).

Cuestiones a plantear antes de empezar:
- ¿Quién mantiene los datos del centro (Jefatura, Dirección, secretaría)?
- ¿Qué pasa con un alumno dado de baja que tiene partes o salidas registradas? (conservar histórico).
- Cambio de curso escolar: ¿se archivan los datos de cada módulo a la vez?
- Migración: cómo pasar los datos actuales de convivencia y salidas sin parar la app del centro.
- RGPD: cada módulo debería recibir solo los datos que necesita (salidas no necesita teléfonos, por ejemplo).

## Paso al centro

Decidido el 24/11/2026: **de una sola vez**, el día que diga Miguel Ángel. Esa tarde se copian los datos de convivencia
(solo lectura) a la intranet, la intranet pasa a PRODUCCIÓN y convivenciaiesbi.github.io se sustituye por una página
que avisa de la nueva dirección y lleva a la intranet en 5 segundos (único cambio en la app del centro, solo con su
confirmación ese día; su código queda en el repositorio y su servidor y Drive, intactos como respaldo).
Preparado (24/11): carpeta, hojas y proyecto API_Intranet_PRODUCCION creados vacíos en la cuenta del centro
(identificadores en /mnt/project-files/intranet/produccion/identificadores.md); organización GitHub `intranetiesbi`
creada; guía del día https://claude.ai/artifact/DJKHDFNPNnmwUYndTv5v1C; página de aviso sin publicar en
/mnt/project-files/intranet/produccion/aviso-app-convivencia/. Falta: fecha y elegir repositorio de producción.

- [x] **Hecho el 28/11/2026 (tarde).** Producción en el repositorio nuevo `intranetiesbi/intranetiesbi.github.io`
      (mismo código; `deploy.yml` compila en PRODUCCION por el nombre del repositorio). Este repositorio sigue siendo
      PRUEBAS. Servidor `API_Intranet_PRODUCCION`; datos copiados con `servidores/migracion/ExportarParaIntranet.gs`
      + `importarDesdeConvivencia` (copia idéntica, recuentos iguales, 74 contraseñas). convivenciaiesbi.github.io
      publica solo la página de aviso (`aviso-intranet/`, volver atrás = revertir ese commit).
      Cambios futuros: primero aquí (PRUEBAS), después `git push centro main` al repositorio del centro.
- [x] Al pasar a producción (acordado el 19/11/2026, NO antes): quitar el botón "Vaciar alumnos y partes" y el
      recuadro "Infraestructura Google Drive & ETL de Ingesta" (`EtlImportView`); en Copias de seguridad dejar solo
      el botón "Descargar copia completa".

### Después del paso al centro
- [x] 28/11: lector del PDF de Séneca con el formato real del centro (casillas de dos líneas, «GUARD»/«GR_», ciclos FRI/CAL); en el centro.
- [x] 29/11: Salidas al baño se activó un momento en el centro y se volvió a apagar (sigue con Guardias en «Próximamente»).
- [x] 29/11: Panel → Horarios: «Ver el horario de un docente» (tabla semanal, imprimible solo ella; sustitutos ven el
      del titular y el titular de baja dice quién lo cubre). Tabla compartida con «Mi horario» en `src/nucleo/horario/TablaHorario.tsx`.
      En PRUEBAS; pendiente su visto bueno para el centro. Puede que pida ponerlo también en otro sitio.
- [x] 29/11: revisión completa de lo que está en producción (informe https://claude.ai/artifact/YMZ13ayaNiaVe6j2XpvzaC).
      Arreglos en PRUEBAS (`pruebas/revision_29nov.test.mts`): código de primer acceso; partes tramitados solo los cambia
      Jefatura (decisión de Miguel Ángel) y el servidor revisa los partes nuevos; Salidas y Guardias apagados también en el
      servidor del centro (`src/config/modulosCentro.ts`, `MODULO_APAGADO`); entrar sin esperar turno y aviso `OCUPADO`;
      cambiar la contraseña cierra otras sesiones; 8 caracteres para las nuevas. Pendiente: pegar Intranet.gs en PRUEBAS,
      probarlo y, con su sí, pasarlo al centro (web + Intranet.gs de producción, nueva versión).
- [x] 29/11: el expediente de sanción solo se abre a quien está a 0 puntos: se quita el botón «Nuevo expediente» y se abre solo desde la lista roja (alumnado a 0 puntos sin expediente) o el aviso de la portada. Una conducta muy grave lleva antes un parte con los puntos necesarios (decisión de Miguel Ángel).
- [x] 29/11: «Mi perfil» (nombre, apellidos, departamento, tutoría y contraseña) y «Cerrar sesión» pasan a la franja de la intranet, en la portada y en cualquier apartado; Convivencia ya no tiene los suyos. Se guarda con la acción nueva `guardarMiPerfil` del servidor central (solo los datos del propio docente; la tutoría solo si está libre). Cada docente puede asignarse una tutoría libre y Jefatura también desde Panel → Profesorado (decisión de Miguel Ángel). Requiere nueva versión del servidor.
- [x] 29/11: Guardias (prueba en pantalla con el centro ficticio): el aviso rojo de Jefatura contaba como «de guardia» a un docente que ese día está ausente («1 grupo sin profesor y 1 de guardia. Queda sin cubrir…»). Ahora no lo cuenta y en «Profesorado de guardia» (y en el parte impreso) sale «(ausente)». El reparto del servidor ya lo hacía bien.
- [x] 29/11: Guardias 1.7.0: un docente de guardia ya no ve ni puede coger los grupos sin cubrir; los asigna siempre Dirección/Jefatura (decisión de Miguel Ángel). Hay que pegar el Guardias.gs nuevo.
- [x] 29/11: tarjeta «Incidencias TDE» en la portada (`ENLACES_EXTERNOS` en `src/nucleo/modulos.ts`): abre en pestaña nueva la app del Departamento de TDE de un compañero (https://informaticablasinfante.github.io/incidencias-TDE/, su propio servidor y datos). Decisión de Miguel Ángel: de momento solo enlace; cuando hable con el compañero se valorará integrarla como módulo (hace falta su código del servidor, que no está en su repositorio). En PRUEBAS; pendiente su sí para el centro.
- [x] 01/12: grupos nuevos **Avanza21, Aula de autismo y PTVAL** (`GRUPOS_SOLO_HORARIO` en `src/nucleo/seneca/horarioSeneca.ts`): cuentan para los horarios (lector del PDF de Séneca, Mi horario, horario semanal, guardias), pero no para convivencia (no están en `LISTA_GRUPOS_OFICIALES`, así que no salen en partes, alumnado, puntos, expedientes ni analítica) ni para salidas al baño (no tienen alumnado). El lector los reconoce aunque Séneca no ponga «1º» (en Séneca: «AVANZ», «AEE» o «AEEA» = aula de autismo, y en el horario de su docente la casilla «MEDIO AEE / AEA-A EE» y «PTVAL», confirmado por Miguel Ángel). Solo web, sin cambios en servidores. Decisión de Miguel Ángel: alumnado con necesidades especiales, sin problemas de convivencia. En PRUEBAS; pendiente su sí para el centro.
- [x] 01/12: Panel → Horarios: **comprobación con el cuadrante de guardias de Séneca** (PDF «Horarios de grupos», grupo GUARDIA; idea de Miguel Ángel). Se sube con el mismo botón, junto al PDF de horarios o solo (entonces se compara con los horarios ya guardados). Lee la rejilla (parejas «GUARD» / «ABREV DEP») y la leyenda «Profesores:» (abreviatura → nombre cortado a 23 letras, puede seguir en la página 2), reconoce a cada docente por el nombre y enseña, por docente, las guardias que están en un PDF y no en el otro; las abreviaturas que no reconoce se eligen a mano. Solo avisa, no cambia nada; las de recreo no entran. `interpretarCuadranteGuardias` y `buscarPorNombreCortado` en `src/nucleo/seneca/horarioSeneca.ts`, pantalla en `src/modulos/panel/components/CompararGuardias.tsx`. Generador ficticio: `python3 pruebas/generar_horarios_ficticios.py horarios.pdf cuadrante.pdf` (con dos diferencias a propósito). Solo web. En PRUEBAS.
- [x] 09/12: **Cuadrante de guardias de Dirección** (Excel por trimestre): se sube en Panel → Horarios y manda en
      Guardias (1.10.0) sobre las guardias del PDF de Séneca (que queda para comprobar): trimestre según la fecha (fechas de
      inicio editables), guardias en rojo fuera, aula PAC aparte y fuera del reparto. Ver `docs/guardias.md`. En PRUEBAS
      (hay que pegar Intranet.gs y Guardias.gs, nueva versión); al centro solo con su sí.
- [x] 09/12: Guardias 1.11.0: no repetir guardia en el mismo día salvo que no quede otra o que la franja se desequilibre
      más de 2 guardias (decisión de Miguel Ángel). En PRUEBAS (pegar Guardias.gs); al centro solo con su sí.
- [ ] 04/12: Panel → Horarios: horarios de grupos de Séneca (lector del PDF «Horarios de grupos», comprobación cruzada con
      los horarios del profesorado y consulta del horario de cada grupo). Se hizo y se pasó al centro, y el mismo día
      Miguel Ángel decidió **deshacerlo** («no ha mejorado nada la gestión de los horarios») hasta que piense una forma
      eficiente de que cuadren todos los horarios. El código queda en el historial (commit b7b50b2) por si se retoma.
- [x] 04/12: Guardias 1.8.0: el reparto compensa a cada docente con **su grupo de guardia** (decisión de Miguel Ángel): al
      elegir quién cubre una hora solo cuentan las guardias del curso hechas en esa misma franja (día de la semana y hora),
      también para los conflictivos. Prueba nueva en `pruebas/guardias_conflictivos.test.mts`. Hay que pegar el Guardias.gs
      nuevo en PRUEBAS. Decisiones del mismo día: si falta un docente siempre se asigna alguien de guardia; ni el parte
      impreso ni Guardias muestran la asignatura.
- [x] 04/12: **Desdobles como grupos propios** (petición de Miguel Ángel: «la gestión de las guardias es totalmente
      independiente de la convivencia»). Antes, un grupo de Séneca sin grupo de Convivencia («1ºA_D ESO», «3CDIV/4ADIV ESO»…)
      quedaba como «no es un grupo» y esas horas no se guardaban, así que Guardias no veía que el grupo quedaba sin profesor.
      Ahora en Panel → Horarios cada grupo de Séneca es un grupo de Convivencia, un grupo propio («G:» + nombre de Séneca, por
      defecto para lo que no casa) o «no es un grupo» ('-'; un '' guardado antes cuenta como sin elegir). Guardias 1.9.0 los
      trata como grupos independientes y nunca como conflictivos (decisión suya). El servidor central no los manda a Salidas
      ni a Convivencia. Hay que pegar Intranet.gs y Guardias.gs (nueva versión) y volver a subir el PDF de horarios.
- [x] 05/12: **Convivencia, sanciones y expedientes** (10 peticiones de Miguel Ángel, decisiones suyas del mismo día):
      expedientes con **varios tramos** (fechas discontinuas y sanciones mixtas aula/casa; `tramos` en el expediente,
      `fecha_desde/fecha_hasta/modalidad` siguen siendo el primero/último para lo antiguo; el PDF los enumera); **al abrir un
      expediente el alumno vuelve a 10 puntos**, solo los abiertos desde ahora (marca `recupera_puntos`; si se borra el
      expediente, vuelve a lo que tenía); **ciclos de FP** (Frío/Calor): leves 4, graves 10, móvil entregado 0 (la FP Básica
      sigue igual); **aula PAC = «Aula de Convivencia»**: Jefatura pone las tareas en el expediente y el profesorado de guardia
      (cualquier docente, queda su nombre) confirma en Convivencia → Aula PAC, hora a hora, si está o no (acción nueva
      `asistenciaAulaPAC`, datos aparte en `asistencia_aula_pac` para que guardar el expediente no los pise; Jefatura lo ve en
      la tarjeta del expediente); ficha del alumno a 0 sin expediente: «Abrir expediente de sanción» en lugar de «Imponer
      nuevo parte» y sin «Dar de baja»/«Eliminar»; la ficha del alumno ya no ofrece «Dar de baja» ni «Eliminar» desde ningún sitio (se hace en Panel → Alumnado); aviso de la portada: los expedientes a los que solo falta Séneca salen como
      número (letra azul clara, sin fondo; al pulsarlo se va a Sanciones con solo esos expedientes); Sanciones: «Ver historial» del alumno; historial con los expedientes intercalados entre los partes;
      Estadísticas: los 20 alumnos más disruptivos (más partes de conducta, desempate por puntos). El profesorado sin
      privilegios recibe solo la apertura de los expedientes nuevos (para calcular bien los puntos) y, de los que están hoy en
      el aula PAC, fechas y tareas. Prueba nueva `pruebas/convivencia/sanciones_tramos_pac.test.mts`. Hay que pegar Intranet.gs
      en PRUEBAS (nueva versión). Pendiente su sí para el centro.
- [x] 05/12: Cabecera de Convivencia sin el desplegable con nombre, perfil y «Cerrar sesión» (repetido: está en la franja
      de la intranet). «Configurar Drive» sigue en el botón de Google Drive.
- [x] 05/12: «Tests RGPD» ya no saca de la intranet: la prueba SEC-13 simula un cierre por inactividad y avisaba a la
      intranet, que veía la sesión cerrada. Ahora el cierre simulado (`AuthService.cierreSimulado`) no avisa ni al servidor.
- [x] 05/12: En Estadísticas, pulsar un alumno (ranking y demás listas) abre su ficha encima, sin pasar al Carnet
      (`CarnetListView` con `soloFicha`); al cerrarla se sigue en Estadísticas.
- [x] 05/12: Si se publica una versión nueva con la intranet abierta, al entrar en un módulo ya no se queda en blanco:
      la descarga del módulo falla (archivo antiguo borrado) y la página se recarga sola una vez (`cargarModulo` en `src/App.tsx`).
- [x] 05/12: Tests RGPD: SEC-07 ya no falla cuando el registro de auditoría está lleno (guarda las 300 últimas entradas) y
      SEC-11 compara con la carpeta oficial actual de la intranet, no con la de la antigua app de convivencia.
- [x] 05/12: **Salidas al baño comprobado con los horarios nuevos** (lector de Séneca, desdobles como grupos propios,
      Avanza21/autismo/PTVAL, guardias, sustituciones) en el servidor único con un centro ficticio
      (`pruebas/salidas_horarios.test.mts`, en `npm run test:acceso`): grupo según la hora, edificios A/B, máximo 2 por
      edificio, 1ª y 4ª solo con excepción, recreo, una salida por tramo y el sustituto con el horario del titular, todo
      correcto. Único arreglo (Salidas 1.5.1, solo `servidores/salidas/Code.gs`): a una hora de desdoble, guardia,
      Avanza21 o sin clase se abría la tutoría del docente; ahora, si tiene horario cargado, se le pide elegir grupo.
      En PRUEBAS; Salidas sigue apagado en el centro hasta que Miguel Ángel lo diga (antes, vídeos de uso).
- [x] 06/12: **Vídeos de uso de Salidas** (profesorado y Equipo Directivo) en `/mnt/project-files/intranet/videos/`.
      Salidas 1.5.2: el aviso de segunda salida y las tarjetas de «Fuera del aula» dicen quién autorizó con nombre y
      primer apellido, no con el correo (petición de Miguel Ángel); en Profesorado, «los cambios llegan al momento» con
      el servidor único. En PRUEBAS; Salidas sigue apagado en el centro.
- [x] 07/12: Guardias y Salidas ya no tienen su propio botón «Cerrar sesión» (sobraba: está en la franja de la intranet,
      petición de Miguel Ángel). En Salidas solo vuelve a salir si el módulo entra con su propia contraseña (sin acceso
      único). Tampoco repiten el nombre del docente (07/12, misma regla). Solo web.
- [x] 07/12: Salidas ya no muestra la pestaña «Profesorado» con el servidor único (solo era un aviso y una lista de
      consulta; todo se gestiona en el Panel). Sigue con el servidor propio de Salidas. Solo web. Decisión de Miguel Ángel.
- [x] 09/12: Convivencia → Carnet de puntos: el desplegable de grupos (y el de la ficha para cambiar de grupo a un
      alumno) no ofrecía 1º ni 2º de FP Básica: solo pintaba Ciclos, ESO y Bachillerato, y la FPB tiene su propia
      etapa. Añadido el apartado «FP Básica». Solo web.
- [x] 16/12: Convivencia → Estadísticas → Descargar PDF (Memoria): diciembre contaba en el 2º trimestre (reparto
      por meses heredado de la app de convivencia: Sep-Nov / Dic-Mar / Abr-Jun). Ahora usa las fechas de inicio de
      trimestre del cuadrante de guardias (Panel → Horarios) si son del curso de la memoria; si no, Sep-Dic / Ene-Mar /
      Abr-Jun. Los recuadros muestran las fechas reales. `utils/trimestres.ts`, prueba `memoria_trimestres`. Solo web.
- [x] 17/12: Panel → Alumnado → importar de Séneca: si un curso del archivo no es ningún grupo del centro (grupo nuevo
      como «1º ESO E», errata…) ya no se mete al alumno en otro grupo sin avisar (antes caía en 1º ESO A u otro): aviso
      rojo con el texto, cuántos alumnos y ejemplos, y no deja importar hasta corregirlo. Aviso ámbar con los grupos del
      centro que no traen alumnado (quizá ya no existen). Petición de Miguel Ángel. `reconocerGrupoEducativo` y
      `revisarGruposImportacion` (odsImportService), prueba `grupos_importacion`. Solo web.
- [x] 17/12: **Panel → Grupos** (objetivo de Miguel Ángel: «que todo se pueda controlar desde el panel de control, sin
      necesidad de que intervenga Claude»; fase 1). Los grupos del centro ya no son una lista fija del programa: se
      añaden (etapa, curso, letra), se renombran, se retiran (solo sin alumnado; nunca se borran) y se marca su edificio
      de Salidas y si es conflictivo en Guardias, además de otros nombres con que llegan en Séneca. Sin lista guardada
      se usan los de siempre (`GRUPOS_POR_DEFECTO` en `src/nucleo/grupos.ts`). Servidor central: clave
      `grupos_centro` (en `CLAVES_SERVIDOR`), acción `guardarGrupos` (solo panel, auditoría, error GRUPO_CON_ALUMNOS),
      `panelLeer` devuelve grupos y alumnado por grupo, `datosParaModulo` manda `grupos` a Salidas 1.6.0 (edificio) y
      Guardias 1.12.0 (conflictivos). Importar alumnado, lector de Séneca, carnet (ESO), ROF (FPB/ciclos) y etiquetas
      leen la lista del Panel. Prueba `grupos_centro` (en `test:acceso`). Hace falta pegar Intranet.gs, Salidas.gs y
      Guardias.gs + nueva versión. Pendiente (propuesto): fase 2 horario del centro y normas de Salidas en el Panel;
      fase 3 encender/apagar módulos desde el Panel.
      Arreglo (aviso de Miguel Ángel): un grupo nuevo salía al final de las listas; ahora va junto a los de su etapa y
      curso (1º ESO E detrás de 1º ESO D) en Convivencia, Panel y Horarios (`ordenarGrupos`). Solo web.
- [x] 17/12: **Panel → Horario y normas** (fase 2 de «todo desde el panel»). Horas de clase (6) y recreo, y normas de
      Salidas: qué se permite en cada hora (recomendada / con motivo / no se sale salvo excepción), máximo fuera por
      edificio y por grupo, minutos para volver. Sin guardar nunca, las de siempre (`NORMAS_POR_DEFECTO` en
      `src/nucleo/jornada.ts`). Servidor central: clave `normas_centro` (en `CLAVES_SERVIDOR`), acción
      `guardarNormasCentro` (solo panel, comprueba las horas, auditoría), `panelLeer` y `datosParaModulo` las mandan.
      Salidas 1.7.0 (`normasSalidas_`) arma las franjas, bloques, cupos y mensajes con ellas. El Excel de guardias de
      Dirección usa estas horas si una fila no trae la hora. No cambian: horarios del PDF de Séneca (traen sus horas) ni
      los tramos de los partes de Convivencia (texto guardado). Prueba `normas_centro` (en `test:acceso`). Hace falta
      pegar Intranet.gs y Salidas.gs (+ Guardias.gs igual) y nueva versión.
- [x] 17/12: **Panel → Módulos** (fase 3): casillas para encender y apagar Salidas y Guardias sin tocar el programa.
      Apagado = «Próximamente» en la portada y el servidor responde MODULO_APAGADO; los datos se conservan. Se guarda en la
      propiedad del script `MODULOS_CENTRO` (se lee sin abrir la base de datos en cada petición de los módulos;
      `estadoModulos`, acción `guardarModulos`, auditoría); sin guardar nunca, `MODULOS_ACTIVOS` (src/config/modulosCentro.ts).
      La web lo recibe en `perfilIntranet` (`modulos`) y con los datos (`modulos_centro`). Prueba `modulos_centro`.
      Hace falta pegar Intranet.gs y nueva versión.
- [x] 17/12: **Revisión completa del Panel** (petición de Miguel Ángel antes de pasarlo al centro). Arreglos: Permisos
      muestra las sustituciones en la columna Horario (el sustituto ya no sale «Sin horario»); Alumnado enseña el
      nombre del grupo (1º ESO A), no el código; títulos en lenguaje claro (Importar alumnado/profesorado, Registro de
      cambios, Revisar duplicados, Alta de docente…); el registro de permisos ya no guarda texto técnico; Curso escolar
      avisa de que se borra también el Excel de guardias y de que grupos, horario y normas y módulos se mantienen;
      descripción del Panel en la portada al día. Intranet.gs cambia (texto del registro de permisos).
- [ ] 18/12: **Adorno de Navidad en la portada** (petición de Miguel Ángel; la guirnalda de luces la quitó él): nieve que
      cae, Papá Noel en trineo (arriba, de izquierda a derecha) y los Reyes Magos en camello con la estrella (abajo, de
      derecha a izquierda) cruzando a la vez nada más entrar y luego cada 40 s, y
      «¡Felices fiestas!» (`src/nucleo/AdornoNavidad.tsx`; dibujos propios, no emojis, que miran a lados distintos según el
      dispositivo). En la pantalla de inicio de sesión, parecido pero distinto (petición suya): algo de nieve,
      estrella fugaz y, solo en pantallas anchas, árbol con luces y muñeco de nieve que saluda (`AdornoLogin`). Sale solo del 1 de diciembre al 6 de enero según la
      fecha del dispositivo (se quita y vuelve sin tocar el código); no recibe clics, no se imprime y se queda quieto con
      «reducir movimiento». Solo web, sin cambios de servidor. Propuesta en PR, pendiente de su visto bueno.
