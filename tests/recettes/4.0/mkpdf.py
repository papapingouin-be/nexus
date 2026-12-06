from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.utils import simpleSplit
import sys
out = sys.argv[1]
pages = [
 ("Cours d'électrotechnique — chapitre 1 : le relais",
  ["Un relais est un interrupteur commandé électriquement. Une petite tension appliquée à la bobine crée un champ magnétique qui attire l'armature et ferme le contact de puissance.",
   "Le relais R-40 de l'atelier Volta possède une bobine de 24 volts et une résistance de bobine de 410 ohms. Son contact supporte 10 ampères sous 230 volts.",
   "Une diode de roue libre est placée en parallèle de la bobine pour absorber la surtension produite à la coupure du courant."]),
 ("Chapitre 2 : la loi d'Ohm et la puissance",
  ["La loi d'Ohm relie la tension, le courant et la résistance : U = R × I. Avec 24 volts sur 410 ohms, la bobine consomme environ 58,5 milliampères.",
   "La puissance électrique vaut P = U × I. La bobine du relais R-40 dissipe donc environ 1,4 watt en fonctionnement continu.",
   "Avant toute intervention, il faut consigner l'armoire : couper le sectionneur général Q1, poser le cadenas et vérifier l'absence de tension."]),
 ("Chapitre 3 : le transformateur",
  ["Un transformateur abaisse ou élève une tension alternative grâce à deux bobinages couplés par un circuit magnétique.",
   "Le transformateur T3 de l'atelier Volta convertit 230 volts en 24 volts pour alimenter les bobines des relais. Son rapport de transformation est d'environ 9,6.",
   "Le secondaire du transformateur T3 est protégé par un fusible de 2 ampères."]),
]
c = canvas.Canvas(out, pagesize=A4); W, H = A4
for title, paras in pages:
    y = H - 72; c.setFont('Helvetica-Bold', 15); c.drawString(60, y, title); y -= 30; c.setFont('Helvetica', 11)
    for p in paras:
        for line in simpleSplit(p, 'Helvetica', 11, W - 120): c.drawString(60, y, line); y -= 15
        y -= 10
    c.showPage()
c.save()
