#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Génère un PDF des fonctionnalités Réception Quantitative/Qualitative + workflow."""
from fpdf import FPDF

WIN_FONT_DIR = "C:\\Windows\\Fonts"

class PDF(FPDF):
    def header(self):
        if self.page_no() == 1:
            return
        self.set_font("Arial", "B", 9)
        self.set_text_color(120, 120, 120)
        self.cell(0, 8, "Logistique - Réception Quantitative & Qualitative", 0, 1, "R")
        self.set_text_color(0, 0, 0)
        self.ln(2)

    def footer(self):
        self.set_y(-15)
        self.set_font("Arial", "I", 8)
        self.set_text_color(120, 120, 120)
        self.cell(0, 10, f"Page {self.page_no()}/{{nb}}", 0, 0, "C")
        self.set_text_color(0, 0, 0)


def clean(s: str) -> str:
    """fpdf2 core fonts are latin-1; replace unsupported chars."""
    return (s.replace("\u2019", "'").replace("\u2018", "'")
             .replace("\u201c", '"').replace("\u201d", '"')
             .replace("\u2013", "-").replace("\u2014", "-")
             .replace("\u2026", "...").encode("latin-1", "replace").decode("latin-1"))


pdf = PDF(orientation="P", unit="mm", format="A4")
pdf.add_font("Arial", "", f"{WIN_FONT_DIR}/arial.ttf")
pdf.add_font("Arial", "B", f"{WIN_FONT_DIR}/arialbd.ttf")
pdf.add_font("Arial", "I", f"{WIN_FONT_DIR}/ariali.ttf")
pdf.alias_nb_pages()
pdf.set_auto_page_break(auto=True, margin=18)
pdf.set_margins(18, 18, 18)

# ----------------------------------------------------------------------------
# PAGE 1 - COUVERTURE
# ----------------------------------------------------------------------------
pdf.add_page()
pdf.ln(30)
pdf.set_font("Arial", "B", 24)
pdf.set_text_color(20, 40, 90)
pdf.multi_cell(0, 12, clean("Fonctionnalites de Reception\nQuantitative et Qualitative"), 0, "C")
pdf.ln(8)
pdf.set_font("Arial", "", 13)
pdf.set_text_color(80, 80, 80)
pdf.multi_cell(0, 7, clean("Application Logistique - Module de Reception (Entrepot)"), 0, "C")
pdf.ln(4)
pdf.set_font("Arial", "I", 11)
pdf.multi_cell(0, 6, clean("Document technique - Vue d'ensemble des fonctionnalites & workflow metier"), 0, "C")
pdf.set_text_color(0, 0, 0)
pdf.ln(20)
pdf.set_draw_color(20, 40, 90)
pdf.set_line_width(0.6)
pdf.line(60, pdf.get_y(), 150, pdf.get_y())
pdf.ln(8)
pdf.set_font("Arial", "", 10)
pdf.multi_cell(0, 6, clean("Projet : reception2026 (Logistique)\nStack : React 19 + FastAPI + PostgreSQL 16 + Docker\nGenere le 15/07/2026"), 0, "C")

# ----------------------------------------------------------------------------
# HELPERS
# ----------------------------------------------------------------------------
def h1(txt):
    pdf.ln(2)
    pdf.set_font("Arial", "B", 15)
    pdf.set_text_color(20, 40, 90)
    pdf.multi_cell(0, 8, clean(txt), 0, "L")
    pdf.set_text_color(0, 0, 0)
    pdf.ln(1)

def h2(txt):
    pdf.ln(1)
    pdf.set_font("Arial", "B", 12)
    pdf.set_text_color(40, 40, 40)
    pdf.multi_cell(0, 7, clean(txt), 0, "L")
    pdf.set_text_color(0, 0, 0)

def h3(txt):
    pdf.ln(0.5)
    pdf.set_font("Arial", "B", 10.5)
    pdf.multi_cell(0, 6, clean(txt), 0, "L")

def para(txt):
    pdf.set_font("Arial", "", 10)
    pdf.multi_cell(0, 5, clean(txt))
    pdf.ln(1)

def bullet(txt, indent=4):
    pdf.set_font("Arial", "", 10)
    x = pdf.l_margin + indent
    pdf.set_x(x)
    pdf.cell(4, 5, clean("-"))
    w = pdf.w - pdf.r_margin - (x + 4)
    pdf.multi_cell(w, 5, clean(txt))

def code_block(lines):
    pdf.ln(1)
    pdf.set_font("Arial", "", 8.5)
    pdf.set_fill_color(238, 240, 245)
    pdf.set_text_color(20, 20, 20)
    for ln in lines:
        pdf.cell(0, 4.5, clean("  " + ln), 0, 1, "L", fill=True)
    pdf.set_text_color(0, 0, 0)
    pdf.ln(1)

# ----------------------------------------------------------------------------
# PAGE 2 - INTRO + RECEPTION QUANTITATIVE
# ----------------------------------------------------------------------------
pdf.add_page()
h1("1. Vue d'ensemble")
para("Cette application remplace les feuilles papier et tableaux Excel par un outil temps reel, "
     "multi-utilisateur, deploye sur Docker. Elle couvre deux dimensions complementaires de la "
     "reception entrepot : la RECEPTION QUANTITATIVE (combien d'unites recues vs attendues) et la "
     "RECEPTION QUALITATIVE (conformite des articles controles).")
para("Tout est trace : chaque scan et chaque controle qualite est horodate, signe par operateur, "
     "et diffuse en temps reel a tous les ecrans connectes via Server-Sent Events (SSE).")

h1("2. Fonctionnalites - Reception Quantitative")
h2("2.1 Scan de codes-barres")
bullet("Saisie rapide via lecteur code-barres ou saisie manuelle (clavier).")
bullet("Enregistrement : code article, quantite, palette, operateur, timestamp automatique.")
bullet("Mise a jour optimiste de l'interface (UI) avec file de mutation et rollback en cas d'echec API.")
bullet("Interception 401 globale : deconnexion auto si le token JWT expire.")

h2("2.2 Reconciliation automatique")
bullet("Rapprochement temps reel entre quantite attendue (bon de livraison) et quantite scannee.")
bullet("Detection automatique des ecarts : MANQUANT, SURPLUS, PARTIEL.")
bullet("Calcul du taux de reception (% recu vs attendu) mis a jour en direct.")
bullet("Alertes visuelles et compteur d'anomalies dans le tableau de bord.")

h2("2.3 Gestion des quantites")
bullet("Saisie des quantites attendues a la creation de session (lignes de packing list).")
bullet("Ajustement manuel autorise avec tragabilite : source = 'CORRECTION'.")
bullet("Historique complet de chaque modification de quantite (qui, quand, ancienne/nouvelle valeur).")

h2("2.4 Suivi des palettes")
bullet("Association des articles a des palettes (mode Livraison / expedition client).")
bullet("Filtrage et affichage par numero de palette.")
bullet("Compteur de palettes / colis recus par session.")

# ----------------------------------------------------------------------------
# PAGE 3 - RECEPTION QUALITATIVE
# ----------------------------------------------------------------------------
pdf.add_page()
h1("3. Fonctionnalites - Reception Qualitative (Controle Qualite)")
h2("3.1 Declenchement du controle qualite (QC)")
bullet("Bouton dedie dans l'interface de scan pour declencher un QC manuel.")
bullet("Fonction handleAddQcScan() : source='QC_MANUAL', palette_id='QC_MANUAL' (distinction claire).")
bullet("Le champ qc_required passe a True sur l'article scanne (statut qc_status='pending').")

h2("3.2 Saisie du resultat de controle")
bullet("Decision : APPROVED (accepte) ou REJECTED (refuse).")
bullet("Type de non-conformite : defaut emballage, produit endommage, mauvaise reference, etc.")
bullet("Decision de disposition : Retour fournisseur, Tri, Rebut, Derogation.")
bullet("Operateur QC + timestamp de controle enregistres (tracabilite).")

h2("3.3 Quantites detaillees du QC")
bullet("conforming_quantity : quantite VALIDEE conforme par le controleur qualite.")
bullet("non_conforming_quantity : quantite detaillee REJETEE lors du controle.")
bullet("rejected_quantity : quantite non-conforme (champ heritage, garde pour compatibilite).")
bullet("Separation claire entre quantite totale scannee et resultat du controle qualite.")

h2("3.4 Liste rouge qualite (Quality Red List)")
bullet("Reference des articles a risque (frequentment non-conformes).")
bullet("Compteur de succes consecutifs : sortie auto de la liste apres N succes.")
bullet("Motif associe a chaque entree (ex : 'colis ouvert', 'rayure').")
bullet("Mise a jour automatique selon l'historique des controles.")

h2("3.5 Tableau de bord qualite")
bullet("Taux de conformite global et par fournisseur.")
bullet("Repartition des types de non-conformite (camembert / barres).")
bullet("Evolution du nombre de controles (courbe temporelle).")
bullet("Indicateurs : taux de rebut, taux de retour fournisseur.")

# ----------------------------------------------------------------------------
# PAGE 4 - WORKFLOW SCHEMA
# ----------------------------------------------------------------------------
pdf.add_page()
h1("4. Schema de Workflow - Reception Complete")
para("Le processus combine les aspects quantitatifs et qualitatifs. Les blocs en BLEU concernent "
     "la reception quantitative, les blocs en VERT le controle qualite, les blocs en GRIS la cloture.")

# --- drawing helpers ---
def box(x, y, w, h, txt, fill, txtcol=(255, 255, 255), fs=8.5):
    pdf.set_fill_color(*fill)
    pdf.set_draw_color(80, 80, 80)
    pdf.set_line_width(0.3)
    pdf.rect(x, y, w, h, "DF")
    pdf.set_xy(x, y)
    pdf.set_font("Arial", "B", fs)
    pdf.set_text_color(*txtcol)
    # vertical centering
    lines = txt.split("\n")
    lh = 4.2
    start_y = y + (h - len(lines) * lh) / 2
    for i, ln in enumerate(lines):
        pdf.set_xy(x, start_y + i * lh)
        pdf.cell(w, lh, clean(ln), 0, 0, "C")
    pdf.set_text_color(0, 0, 0)

def arrow(x1, y1, x2, y2):
    pdf.set_draw_color(60, 60, 60)
    pdf.set_line_width(0.4)
    pdf.line(x1, y1, x2, y2)
    # arrow head
    import math
    ang = math.atan2(y2 - y1, x2 - x1)
    a = 2.2
    pdf.line(x2, y2, x2 - a * math.cos(ang - 0.5), y2 - a * math.sin(ang - 0.5))
    pdf.line(x2, y2, x2 - a * math.cos(ang + 0.5), y2 - a * math.sin(ang + 0.5))

# Layout coordinates (mm), page width ~ 174 usable
BLUE = (30, 80, 160)
GREEN = (30, 130, 70)
GREY = (110, 110, 110)
YEL = (200, 160, 30)

x0 = 37
w = 100
cx = x0 + w / 2

y = 30
box(x0, y, w, 11, "DEBUT - Creation Session Reception", GREY)
pdf.set_xy(18, y + 2); pdf.set_font("Arial", "", 7.5); pdf.set_text_color(80,80,80)
pdf.multi_cell(15, 3.5, clean("Ref BL\nTiers\nArticles"))
pdf.set_text_color(0,0,0)
arrow(cx, y + 11, cx, y + 17)

y = y + 17
box(x0, y, w, 11, "PHASE QUANTITATIVE - Scan & Reconciliation", BLUE)
arrow(cx, y + 11, cx, y + 17)

y = y + 17
box(x0, y, w, 9, "Detection ecarts (manquant/surplus)", YEL)
arrow(cx, y + 9, cx, y + 15)

y = y + 15
box(x0, y, w, 9, "QC requis ?", GREY, fs=9)
# branch right to QC
pdf.set_xy(x0 + w + 8, y + 1); pdf.set_font("Arial", "B", 7.5); pdf.set_text_color(GREEN)
pdf.cell(0, 4, clean("OUI ->"), 0, 0, "L"); pdf.set_text_color(0,0,0)
arrow(x0 + w, y + 4.5, x0 + w + 6, y + 4.5)
arrow(cx, y + 9, cx, y + 15)

y = y + 15
box(x0, y, w, 11, "PHASE QUALITATIVE - Controle QC", GREEN)
arrow(cx, y + 11, cx, y + 15)

y = y + 15
box(x0, y, w, 9, "Quantite conforme / non-conforme", GREEN)
arrow(cx, y + 9, cx, y + 15)

y = y + 15
box(x0, y, w, 9, "Decision : Accepte / Refuse", GREEN)
# loop-back note
pdf.set_xy(18, y + 1); pdf.set_font("Arial", "I", 7); pdf.set_text_color(30,130,70)
pdf.multi_cell(16, 3.2, clean("Répétable\npour chaque\narticle"))
pdf.set_text_color(0,0,0)
arrow(cx, y + 9, cx, y + 15)

y = y + 15
box(x0, y, w, 9, "Gestion des ecarts & corrections", YEL)
arrow(cx, y + 9, cx, y + 15)

y = y + 15
box(x0, y, w, 11, "CLOTURE - Validation & Rapport", GREY)
arrow(cx, y + 11, cx, y + 17)

y = y + 17
box(x0, y, w, 10, "FIN - Mise a jour stocks + Notification", GREY)

# legend
pdf.ln(6)
pdf.set_font("Arial", "B", 9)
pdf.cell(0, 6, clean("Legende :"), 0, 1)
pdf.set_font("Arial", "", 9)
pdf.set_fill_color(*BLUE); pdf.rect(20, pdf.get_y()+1, 5, 5, "F"); pdf.cell(8); pdf.cell(0, 6, clean("Reception quantitative"), 0, 1)
pdf.set_fill_color(*GREEN); pdf.rect(20, pdf.get_y()+1, 5, 5, "F"); pdf.cell(8); pdf.cell(0, 6, clean("Controle qualitatif (QC)"), 0, 1)
pdf.set_fill_color(*YEL); pdf.rect(20, pdf.get_y()+1, 5, 5, "F"); pdf.cell(8); pdf.cell(0, 6, clean("Decision / ecart"), 0, 1)
pdf.set_fill_color(*GREY); pdf.rect(20, pdf.get_y()+1, 5, 5, "F"); pdf.cell(8); pdf.cell(0, 6, clean("Cycle de vie session"), 0, 1)

# ----------------------------------------------------------------------------
# PAGE 5 - MODELE DONNEES + SECURITE
# ----------------------------------------------------------------------------
pdf.add_page()
h1("5. Modele de donnees (Backend SQLAlchemy)")
h2("Table ScannedItem - champs qualite/quantite")
code_block([
    "source            = ScanSourceEnum (SCAN, MANUAL,",
    "                    CORRECTION, QC_MANUAL)",
    "quantity          = Float   # quantite totale scannee",
    "qc_required       = Boolean # controle qualite necessaire",
    "qc_status         = String  # pending / approved / rejected",
    "non_conformity_type = String # type de defaut constate",
    "decision_type     = String  # retour / tri / rebut / derogation",
    "conforming_quantity    = Float # Qté validée conforme",
    "non_conforming_quantity = Float # Qté detaillee rejetée",
    "rejected_quantity = Float   # heritage (compat)",
])

h2("Enumerations clés")
bullet("ScanSourceEnum : SCAN, MANUAL, CORRECTION, QC_MANUAL")
bullet("SessionStatusEnum : DRAFT, VERIFIED, COMPLETED, BLOCKED")
bullet("AppModeEnum : RECEPTION, DELIVERY")
bullet("RoleEnum : Administrateur, Superviseur, Magasinier, Portail")

h1("6. Securite & Tracabilite")
bullet("Authentification JWT (python-jose) + bcrypt (passlib).")
bullet("RBAC : 4 roles, 18 fonctionnalites configurables par role.")
bullet("Verifications cote backend (require_right) ET frontend (hasRight).")
bullet("Tous les controles QC horodates et signes : qui / quand / quoi / pourquoi.")
bullet("Interception 401 globale -> deconnexion auto si token expire.")
bullet("SSE : sessions_changed, session_scanned, config_changed, rights_changed.")

h1("7. Avantages metier")
h3("Operationnel")
bullet("Reduction ~70% du temps de saisie manuelle.")
bullet("Detection immediate des ecarts quantitatifs.")
bullet("Tracabilite complete des operations QC.")
h3("Qualite")
bullet("Standardisation des procedures de controle.")
bullet("Historique complet pour analyse des causes racines.")
bullet("Alertes precoces sur fournisseurs a risque.")
h3("Direction")
bullet("Tableaux de bord KPI temps reel.")
bullet("Rapports d'ecarts automatises (Excel / PDF).")
bullet("Visibilite sur la performance fournisseur.")

pdf.output("reception_functionalities.pdf")
print("PDF genere : reception_functionalities.pdf")
