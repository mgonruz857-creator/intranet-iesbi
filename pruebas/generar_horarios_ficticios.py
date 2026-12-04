# Genera un PDF de "Horarios de profesores" con el formato de Séneca y datos FICTICIOS.
# Uso: python3 pruebas/generar_horarios_ficticios.py salida.pdf [cuadrante.pdf]  (necesita reportlab). 8 docentes inventados.
# Con el segundo archivo genera también el cuadrante de guardias («Horarios de grupos», grupo GUARDIA, letra de ancho fijo)
# con las mismas guardias, salvo dos diferencias a propósito (para probar la comprobación del panel).
# Con el tercero (python3 pruebas/generar_horarios_ficticios.py horarios.pdf cuadrante.pdf grupos.pdf) genera además los
# «Horarios de grupos» de esos mismos docentes con tres diferencias a propósito: una clase de ANA que falta en su grupo,
# un aula distinta en una clase de LUIS y una clase de CARMEN puesta a la misma hora que una de sus guardias.
import sys, random
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import landscape, A4

random.seed(2026)
ANCHO, ALTO = landscape(A4)
COL = [68, 217, 366, 514, 663]
DIAS = ['Lunes', 'Martes', 'Miérc.', 'Jueves', 'Viernes']
HORAS = [('8:30', '9:30'), ('9:30', '10:30'), ('10:30', '11:30'), ('11:30', '12:00'), ('12:00', '13:00'), ('13:00', '14:00'), ('14:00', '15:00')]
DOCENTES = [
    ('PRUEBA FICTICIA,ANA', 'MAT', ['1º ESO A', '2º ESO B', '1º BACH A']),
    ('EJEMPLO INVENTADO,LUIS', 'LEN', ['1º ESO B', '3º ESO C', '2º BACH B']),
    ('DEMO SIMULADA,CARMEN', 'ING', ['2º ESO A', '4º ESO D', '1º BACH B']),
    ('MUESTRA FICTICIO,PABLO', 'GEH', ['3º ESO A', '3º ESO B', '4º ESO A']),
    ('MODELO INVENTADA,LUCÍA', 'BYG', ['1º ESO A', '1º ESO C', '3º ESO D']),
    ('ENSAYO SIMULADO,JAVIER', 'FYQ', ['2º ESO C', '4º ESO B', '1º BACH A']),
    ('PILOTO FICTICIA,ELENA', 'EF', ['1º ESO D', '2º ESO D', '4º ESO C']),
    ('BORRADOR INVENTADO,HUGO', 'TEC', ['2º ESO A', '3º ESO C', '2º BACH A']),
]
c = canvas.Canvas(sys.argv[1], pagesize=(ANCHO, ALTO))
def txt(s, x, y, tam=7, negrita=False):
    c.setFont('Helvetica-Bold' if negrita else 'Helvetica', tam)
    c.drawString(x, ALTO - y, s)
todas = []  # (k, d, h) de cada guardia (no de recreo)
todas_clases = []  # (k, d, h, grupo, aula) de cada clase
for k, (nombre, materia, grupos) in enumerate(DOCENTES):
    txt('IES Blas Infante (FICTICIO, solo para pruebas)', 39, 15, 9, True)
    txt('Horarios de profesores', 39, 30, 9)
    txt('Profesor:', 30, 64, 8, True); txt(nombre, 78, 64, 8)
    for d, x in zip(DIAS, COL):
        txt(d, x + 58, 120, 7, True)
    for i, (a, b) in enumerate(HORAS):
        txt(a, 34, 136 + i * 32); txt(b, 34, 144 + i * 32)
    # Reparto: 3 horas de guardia, 1 de recreo (la mitad), el resto clases
    huecos = [(d, h) for d in range(5) for h in range(7) if h != 3]
    random.shuffle(huecos)
    guardias, clases = huecos[:3], huecos[3:21]
    for d, h in clases:
        g = random.choice(grupos)
        aula = 'A' + str(10 + (d * 7 + h + k) % 20)
        todas_clases.append((k, d, h, g, aula))
        for j, s in enumerate([materia + ' ' + g.replace('º', '').replace(' ', ''), aula, g]):
            txt(s, COL[d], 136 + h * 32 + j * 8)
    for d, h in guardias:
        txt('GUARDIA', COL[d], 136 + h * 32)
        todas.append((k, d, h))
    if k % 2 == 0:
        txt('GUARDIA RECREO', COL[k % 5], 136 + 3 * 32)
    c.showPage()
c.save()

if len(sys.argv) > 2:
    from reportlab.lib.pagesizes import A4 as VERTICAL
    W, H = VERTICAL
    c = canvas.Canvas(sys.argv[2], pagesize=(W, H))
    def m(s, x, y):
        c.setFont('Courier', 8); c.drawString(x, H - y, s)
    ABREV = [n.split(',')[1][:5].upper() + ' ' + DOCENTES[i][1] for i, n in enumerate(n for n, _, _ in DOCENTES)]
    # Dos diferencias a propósito: a la 1.ª guardia de ANA le falta en el cuadrante y LUIS tiene una de más
    cuadro = [g for g in todas if g != next(x for x in todas if x[0] == 0)]
    libre = next((d, h) for d in range(5) for h in range(7) if h != 3 and (1, d, h) not in todas)
    cuadro.append((1,) + libre)
    m('IES Blas Infante (FICTICIO, solo para pruebas)', 36, 15)
    m('HORARIOS DE GRUPOS', 190, 48); m('Grupo: GUARDIA', 26.4, 64)
    XS = [64.9, 165.5, 266.5, 367.1, 468]
    for d, x in enumerate(['Lunes', 'Martes', 'Miérc.', 'Jueves', 'Viernes']):
        m(x, XS[d] + 33, 104)
    y = 120
    for h, (a, b) in enumerate(HORAS):
        if h == 3:
            continue
        m(a, 31.2, y); m(b, 31.2, y + 8)
        alto = 1
        for d in range(5):
            aqui = [k for (k, dd, hh) in cuadro if dd == d and hh == h]
            for j, k in enumerate(aqui):
                m('GUARD', XS[d], y + j * 16); m(ABREV[k], XS[d], y + j * 16 + 8)
            alto = max(alto, len(aqui))
        y += alto * 16 + 8
    m('Profesores:', 26.4, y + 8)
    for i, a in enumerate(ABREV):
        col, fila = i % 2, i // 2
        m(a, 36 + col * 220.8, y + 16 + fila * 8)
        m(DOCENTES[i][0].replace(',', ', ')[:23], 132.1 + col * 220.8, y + 16 + fila * 8)
    m('Asignaturas:', 26.4, y + 16 + (len(ABREV) // 2) * 8 + 8)
    m('GUARD', 36, y + 24 + (len(ABREV) // 2) * 8 + 8); m('GUARDIA', 93.5, y + 24 + (len(ABREV) // 2) * 8 + 8)
    c.showPage()
    c.save()


if len(sys.argv) > 3:
    from reportlab.lib.pagesizes import A4 as VERTICAL
    W, H = VERTICAL
    c = canvas.Canvas(sys.argv[3], pagesize=(W, H))
    def m(s, x, y):
        c.setFont('Courier', 8); c.drawString(x, H - y, s)
    # Como en Séneca: la primera parte de la abreviatura ocupa 5 letras («LUIS  LEN»)
    ABREV = [n.split(',')[1][:5].upper().ljust(5) + ' ' + DOCENTES[i][1] for i, n in enumerate(n for n, _, _ in DOCENTES)]
    def clave_asig(k, g):
        return DOCENTES[k][1] + ' ' + g[0] + ('B' if 'BACH' in g else 'E')
    NOMBRE_ASIG = {'MAT': 'Matemáticas ficticias', 'LEN': 'Lengua ficticia', 'ING': 'Inglés ficticio', 'GEH': 'Geografía ficticia',
                   'BYG': 'Biología ficticia', 'FYQ': 'Física ficticia', 'EF': 'Educación Física ficticia', 'TEC': 'Tecnología ficticia'}
    # Diferencias a propósito
    clases = [list(x) for x in todas_clases]
    quitada = next(x for x in clases if x[0] == 0)            # ANA: falta en el horario del grupo
    clases.remove(quitada)
    otra_aula = next(x for x in clases if x[0] == 1)          # LUIS: aula distinta
    otra_aula[4] = 'Z99'
    gk, gd, gh = next(x for x in todas if x[0] == 2)          # CARMEN: clase a la hora de una guardia
    clases.append([2, gd, gh, DOCENTES[2][2][0], 'A50'])
    XS = [64.9, 165.5, 266.5, 367.1, 468]
    for grupo in sorted(set(x[3] for x in clases)):
        m('IES Blas Infante (FICTICIO, solo para pruebas)', 36, 15)
        m('HORARIOS DE GRUPOS - Actualización ficticia', 190, 48)
        m('Grupo: ' + grupo, 26.4, 64)
        m('Asignatura - Profesor - Aula', 26.4, 88)
        m('Tutor:   PRUEBA FICTICIA, ANA', 26.4, 104)
        for d, x in enumerate(['Lunes', 'Martes', 'Miérc.', 'Jueves', 'Viernes']):
            m(x, XS[d] + 33, 120)
        y = 136
        for h, (a, b) in enumerate(HORAS):
            if h == 3:
                continue
            m(a.rjust(5), 26.4, y); m(b.rjust(5), 26.4, y + 8)
            alto = 2
            for d in range(5):
                lineas = []
                for (k, dd, hh, g, aula) in clases:
                    if g == grupo and dd == d and hh == h:
                        lineas += [clave_asig(k, g), ABREV[k], aula]
                for j, s in enumerate(lineas):
                    m(s, XS[d], y + j * 8)
                alto = max(alto, len(lineas))
            y += alto * 8 + 8
        usados = sorted(set(x[0] for x in clases if x[3] == grupo))
        m('Profesores:', 26.4, y)
        y += 8
        for i, k in enumerate(usados):
            col = i % 2
            m(ABREV[k], 36 + col * 220.8, y); m(DOCENTES[k][0].replace(',', ', ')[:23], 132.1 + col * 220.8, y)
            if col == 1 or i == len(usados) - 1:
                y += 8
        m('Asignaturas:', 26.4, y)
        y += 8
        claves = sorted(set(clave_asig(k, grupo) for k in usados))
        for i, cl in enumerate(claves):
            col = i % 3
            m(cl, 36 + col * 182.3, y); m(NOMBRE_ASIG[cl.split(' ')[0]][:23], 93.5 + col * 182.3, y)
            if col == 2 or i == len(claves) - 1:
                y += 8
        c.showPage()
    c.save()
