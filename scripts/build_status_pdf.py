"""Builds Jua-Kali-Machine-Doctor-Status.pdf: where the project stands, what remains, all links and files.
Usage: python3 scripts/build_status_pdf.py [out.pdf]"""
import io
import os
import sys

from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image as RLImage, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Jua-Kali-Machine-Doctor-Status.pdf')
SHOTS = os.path.join(ROOT, 'docs', 'screenshots')

FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', FD + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-B', FD + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', FD + 'DejaVuSansMono.ttf'))
registerFontFamily('Sans', normal='Sans', bold='Sans-B', italic='Sans', boldItalic='Sans-B')

INK = colors.HexColor('#16130F')
GREEN = colors.HexColor('#0B6B3A')
THREAD = colors.HexColor('#F2B705')
GREY = colors.HexColor('#5A5A55')
WASH = colors.HexColor('#EEF2EE')
LINE = colors.HexColor('#C4C9C2')
RED = colors.HexColor('#B3201F')

S = {
    'title': ParagraphStyle('t', fontName='Sans-B', fontSize=25, leading=30, textColor=INK, spaceAfter=4),
    'sub': ParagraphStyle('s', fontName='Sans', fontSize=11.5, leading=16, textColor=GREY, spaceAfter=12),
    'h1': ParagraphStyle('h1', fontName='Sans-B', fontSize=16, leading=21, textColor=GREEN, spaceBefore=6, spaceAfter=7, keepWithNext=1),
    'h2': ParagraphStyle('h2', fontName='Sans-B', fontSize=11.5, leading=15, textColor=INK, spaceBefore=8, spaceAfter=3, keepWithNext=1),
    'p': ParagraphStyle('p', fontName='Sans', fontSize=9.4, leading=13.6, textColor=INK, spaceAfter=5),
    'small': ParagraphStyle('sm', fontName='Sans', fontSize=8, leading=11, textColor=GREY),
    'cell': ParagraphStyle('c', fontName='Sans', fontSize=8.5, leading=11.4, textColor=INK),
    'cellb': ParagraphStyle('cb', fontName='Sans-B', fontSize=8.5, leading=11.4, textColor=INK),
    'note': ParagraphStyle('n', fontName='Sans', fontSize=9.2, leading=13.2, textColor=colors.HexColor('#2b2b27'),
                           borderPadding=(2, 0, 2, 10), leftIndent=14, spaceBefore=3, spaceAfter=9),
    'bullet': ParagraphStyle('b', fontName='Sans', fontSize=9.4, leading=13.6, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
}


def P(t, s='p'):
    return Paragraph(t, S[s])


def bullets(items):
    return [Paragraph(i, S['bullet'], bulletText='•') for i in items]


def table(rows, widths, head=True):
    data = [[c if not isinstance(c, str) else Paragraph(c, S['cellb' if (head and r == 0) else 'cell']) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    st = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.4, LINE),
          ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
          ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5)]
    if head:
        st += [('LINEBELOW', (0, 0), (-1, 0), 1.4, INK)]
    for r in range(1 if head else 0, len(rows)):
        if r % 2 == 0:
            st.append(('BACKGROUND', (0, r), (-1, r), WASH))
    t.setStyle(TableStyle(st))
    return t


def shot(name, width):
    im = Image.open(os.path.join(SHOTS, name)).convert('RGB')
    im = im.resize((390, int(390 * im.height / im.width)))
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=72)
    b.seek(0)
    return RLImage(b, width=width, height=width * im.height / im.width)


def link(url, text=None):
    return f'<link href="{url}" color="#0B6B3A"><u>{text or url}</u></link>'


LIVE = 'https://fanfuraha-ui.github.io/jua-kali-machine-doctor/'
DEMO = 'https://claude.ai/artifact/YPkB6nFduv6h5JGWRT2a7P'
REPO = 'https://github.com/fanfuraha-ui/jua-kali-machine-doctor'

story = []
story += [Spacer(1, 4 * mm), P('Jua Kali Machine Doctor', 'title'),
          P('Project status as of Friday 18 December 2026 · what is done, what remains, and where every file lives', 'sub')]

story.append(table([
    ['Where we are', 'In one line'],
    ['<b>Stage</b>', 'Working MVP is <b>live</b> and installable. It runs fully on the phone. The shared backend (Supabase) and the WhatsApp help line are written but <b>not switched on</b>.'],
    ['<b>Live app</b>', link(LIVE)],
    ['<b>Code</b>', link(REPO) + ' (public, 3 commits, tests and deploy pass)'],
    ['<b>Next step</b>', 'Create the Supabase project (about 10 minutes, needs your login), then test with a few fundis.'],
], [32 * mm, 138 * mm]))
story.append(Spacer(1, 6))

# Section 1: done
story += [P('1. What is built and working', 'h1'),
          table([
              ['Piece', 'State', 'Notes'],
              ['Phone app (PWA), Swahili and English', 'Live', 'Installable from Chrome, opens offline, ~30 KB of code plus ~70 KB images. White and green design with a stitched-seam motif.'],
              ['Voice, typed or picture fault logging', 'Live', 'Chrome speech recognition for sw-KE and en-KE (needs internet); offline it records a voice note and falls back to pictures.'],
              ['Fault matcher', 'Live, tested', '15 faults, understands Swahili, English and mixed sentences. 49 automated tests pass (39 real-style phrases).'],
              ['Repair guides', 'Live', '61 steps with drawn illustrations and read-aloud (uses the phone\'s own voice).'],
              ['Parts and suppliers', 'Live, sample data', '17 parts with KES price ranges. The 8 suppliers are invented placeholders; the app refuses to dial them.'],
              ['Machine history and repeat alerts', 'Live', 'Downtime per fault, yellow warning if the same fault repeats within 30 days.'],
              ['Home-screen icon and in-app photo', 'Live', 'Your machine photo, with the SINGER lettering painted out.'],
              ['Database design (Supabase)', 'Written, tested', 'Schema, security rules and seed tested on Postgres. One-paste file: supabase/setup.sql. Not installed on a real project yet.'],
              ['WhatsApp help-line server code', 'Written, not run', 'Voice note to transcript to guide reply. Needs Meta and speech-to-text keys; never tested against real WhatsApp.'],
              ['Auto-test and auto-deploy', 'Live', 'Every push to the main branch runs the tests and updates the live site.'],
              ['Report PDF', 'Done', 'Architecture, database, screens, code walk-through, 30-day validation plan (10 pages).'],
          ], [48 * mm, 26 * mm, 96 * mm]),
          Spacer(1, 6)]

shots = ['02-home-sw.png', '05-match-result.png', '07-guide-step1.png', '09-parts-suppliers.png', '13-history-repeat.png']
row = [[shot(f, 31 * mm) for f in shots]]
t = Table(row, colWidths=[34 * mm] * 5)
t.setStyle(TableStyle([('LEFTPADDING', (0, 0), (-1, -1), 1), ('RIGHTPADDING', (0, 0), (-1, -1), 1)]))
story += [KeepTogether([P('Screens from the current build: home, fault match, repair step, parts and suppliers, history with repeat warning.', 'small'), t])]

# Section 2: live vs demo
story += [P('2. Live app versus demo: which is which', 'h1'),
          table([
              ['', 'Live app', 'Demo (claude.ai preview)'],
              ['Address', link(LIVE), link(DEMO)],
              ['Who can open it', 'Anyone with the link (public site)', 'Only you, signed in to claude.ai'],
              ['Updates', 'Automatic within about a minute of every push to GitHub', 'A snapshot I republish by hand; it matches the live app today'],
              ['Use it for', 'Real testing on phones, installing to the home screen, showing fundis', 'Quick look from this project; not for field testing'],
              ['Limits', 'None known. Works offline once opened once.', 'The preview frame blocks microphone, location and offline install, so voice and install cannot be tried there'],
          ], [28 * mm, 70 * mm, 72 * mm]),
          P('Both run the same code and keep their data on the device only. Data entered in one does not appear in the other.', 'note'),
          P('3. What works without Supabase, and what needs it', 'h1'),
          table([
              ['Works today with no backend', 'Needs Supabase (not on yet)'],
              ['Add machines, log faults, follow guides, read aloud', 'Backup: history is lost if the browser data is cleared or the phone changes'],
              ['Parts, supplier list, downtime, repeat warnings', 'Seeing logs from all phones, for the pilot statistics'],
              ['Offline use after the first visit', 'Editing guides and suppliers in a table with no redeploy'],
              ['Install to home screen, language toggle', 'The WhatsApp help line'],
              ['', 'Offline voice notes ever being read (they are saved on the phone, nobody collects them)'],
          ], [85 * mm, 85 * mm]),
          P('Analogy: today each phone keeps its own notebook. Supabase adds the shared ledger at head office that collects every notebook, and the WhatsApp line is a phone number into that ledger.', 'note')]

# Section 4: remaining
story += [P('4. What remains, in order', 'h1'),
          table([
              ['#', 'Task', 'Who', 'Effort', 'Blocked by'],
              ['1', '<b>Create the Supabase project.</b> Paste supabase/setup.sql, turn on anonymous sign-ins, send me the Project URL and anon key. I then connect the app. (Or approve the Supabase connector card and I do it.)', 'You, then me', '10 min', 'Your Supabase login'],
              ['2', '<b>Field test on 3 to 5 real Android phones</b> with fundis: voice in Swahili and English, install, offline, sync.', 'You and fundis', '1 to 2 days', 'Step 1 for sync'],
              ['3', '<b>Fundi reviews all Swahili text</b> (UI and 61 repair steps) and the matcher words. I update the code from their corrections.', 'Fundi, then me', '2 to 3 hours', 'None'],
              ['4', '<b>Replace the 8 sample suppliers</b> with 15 to 20 real ones who agreed to be listed.', 'You', '1 day of calls', 'None'],
              ['5', '<b>Photo shoot</b> (about 75 photos) and <b>audio recording</b> (about 122 clips). I build the screens that show photos and play the audio, plus an upload script. Not built yet.', 'You and fundi; me', '1 day each, plus build', 'Fundi time'],
              ['6', '<b>WhatsApp help line:</b> Meta developer app and business number (verification can take days), speech-to-text key, deploy the server function, register the webhook, test with real voice notes.', 'You and me', '1 to 3 days', 'Step 1; Meta approval'],
              ['7', '<b>Run the 30-day validation</b> with 40 to 60 shops: consent message, daily labelling, weekly review, day-30 go or no-go (plan in the report PDF).', 'You and fundi', '30 days', 'Steps 1 to 6'],
              ['8', 'Later, if the pilot says go: phone-number login, a technician dashboard, custom domain (optional), recorded Swahili audio for every step.', 'Me', 'Weeks', 'Pilot result'],
          ], [7 * mm, 83 * mm, 26 * mm, 22 * mm, 32 * mm])]

# Section 5: risks
story += [P('5. Known gaps and risks', 'h1'),
          *bullets([
              '<b>The WhatsApp server has never talked to real WhatsApp.</b> It is written and its matcher is tested, but expect small fixes on first contact.',
              '<b>Voice needs internet.</b> Chrome\'s speech recognition is online-only on most phones. Offline, users pick a picture instead.',
              '<b>Read-aloud depends on the phone having a Swahili voice.</b> Some phones will not. Recorded audio (task 5) fixes this.',
              '<b>The matcher is keyword-based.</b> It is good on the 39 test sentences, but real fundi speech will teach us new words; that is the point of the pilot.',
              '<b>Swahili text is mine, not a fundi\'s.</b> Treat it as a draft until task 3 is done.',
              '<b>Photo ownership is unknown.</b> You decided to keep the machine photo. Revisit it if the app gets wide public use.',
              '<b>Privacy:</b> phones sign in anonymously, so a new phone starts with empty history. WhatsApp numbers are stored only as salted hashes. A consent message is needed before the pilot.',
              '<b>The live site is public.</b> It holds no secrets: the Supabase anon key is meant to be public, and row-level rules protect each shop\'s data. Never put the service_role key in the repo.',
              '<b>My GitHub connection cannot create repositories or switch on Pages</b>, so those two steps were done by you. Day-to-day pushing works.',
          ]),
          P('6. What it costs', 'h1'),
          table([
              ['Item', 'Cost'],
              ['GitHub (public repo) and GitHub Pages hosting', 'Free'],
              ['Supabase free tier (database, auth, storage, functions)', 'Free until you outgrow it'],
              ['WhatsApp replies', 'First 1,000 service messages a month per number free; after that Meta\'s Rest of Africa per-message rate (since 1 Oct 2026, rate card not checked)'],
              ['Speech-to-text for voice notes', 'Cents (about 300 notes of 30 seconds is under KES 500)'],
              ['Custom domain (optional)', 'A few hundred to a couple of thousand KES a year'],
              ['30-day pilot (fundi stipend, airtime, flyers)', 'About KES 55,000 to 73,000 (estimate from the report)'],
          ], [95 * mm, 75 * mm])]

# Section 7: files
story += [P('7. Every file and where it lives', 'h1'),
          P('<b>Project files folder</b> (shared in this project): <font name="Mono" size="8">jua-kali-machine-doctor/</font>', 'p'),
          table([
              ['File', 'What it is'],
              ['Jua-Kali-Machine-Doctor-MVP.pdf', 'Report: architecture, database, screen flow, code walk-through, 30-day validation plan'],
              ['Jua-Kali-Machine-Doctor-Status.pdf', 'This document'],
              ['jua-kali-machine-doctor.zip', 'Full code (also in the GitHub repo)'],
              ['new-look.png, photo-in-app.png', 'Screen captures of the redesign and the in-app photo'],
              ['icons/', 'App icon at 512 px, the phone-cropped version, and a preview'],
              ['code/', 'Unpacked copy of the code, made by the project sync'],
          ], [62 * mm, 108 * mm]),
          Spacer(1, 5),
          P('<b>GitHub repo</b> ' + link(REPO), 'p'),
          table([
              ['Path', 'What it is'],
              ['app/', 'The installable app: index.html, css/app.css, js/ (app, matcher, seed, speech, sync, store, history, i18n, config), sw.js, manifest, icons/, img/'],
              ['app/js/config.js', 'Where the Supabase URL, anon key and WhatsApp number go. Currently empty, so the app runs locally.'],
              ['supabase/setup.sql', 'One-paste database setup (schema plus seed). Also split as migrations/001_schema.sql and seed.sql'],
              ['supabase/functions/whatsapp-webhook/', 'The WhatsApp help-line server code (Deno)'],
              ['tests/', '49 unit tests and a browser walk-through script'],
              ['scripts/', 'Seed and icon generators, PDF builders'],
              ['.github/workflows/', 'test.yml (runs tests) and deploy.yml (publishes app/ to GitHub Pages)'],
              ['README.md', 'Run, connect and deploy instructions'],
          ], [62 * mm, 108 * mm])]


def on_page(c, doc):
    c.saveState()
    c.setStrokeColor(THREAD)
    c.setLineWidth(1.6)
    c.setDash(5, 4)
    c.line(18 * mm, A4[1] - 10 * mm, A4[0] - 18 * mm, A4[1] - 10 * mm)
    c.setDash()
    c.setFont('Sans', 7.5)
    c.setFillColor(GREY)
    c.drawString(18 * mm, 10 * mm, 'Jua Kali Machine Doctor · Project status · 18 December 2026')
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, str(doc.page))
    c.restoreState()


doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                        title='Jua Kali Machine Doctor: project status', author='Claude')
doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
print('wrote', OUT)
