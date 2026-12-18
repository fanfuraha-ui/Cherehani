"""Builds Cherehani-MVP-Report.pdf (architecture, schema, UI flow, code, validation plan).
Usage: python3 scripts/build_pdf.py   (needs reportlab and Pillow; screenshots in docs/screenshots)
"""
import io
import os
import sys

from PIL import Image
from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (Image as RLImage, KeepTogether, PageBreak, Paragraph, Preformatted,
                                SimpleDocTemplate, Spacer, Table, TableStyle)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Cherehani-MVP-Report.pdf')
SHOTS = os.path.join(ROOT, 'docs', 'screenshots')

FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', FD + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-B', FD + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', FD + 'DejaVuSansMono.ttf'))
from reportlab.pdfbase.pdfmetrics import registerFontFamily
registerFontFamily('Sans', normal='Sans', bold='Sans-B', italic='Sans', boldItalic='Sans-B')

INK = colors.HexColor('#111111')
YEL = colors.HexColor('#0B6B3A')  # brand green (kept name for the diagram code)
THREAD = colors.HexColor('#F2B705')
GRN = colors.HexColor('#DCEFE2')
GREY = colors.HexColor('#6B6B6B')
LIGHT = colors.HexColor('#EEF2EE')
LINE = colors.HexColor('#D9D9D4')

S = {
    'title': ParagraphStyle('title', fontName='Sans-B', fontSize=26, leading=31, textColor=INK, spaceAfter=6),
    'sub': ParagraphStyle('sub', fontName='Sans', fontSize=13, leading=18, textColor=GREY, spaceAfter=14),
    'h1': ParagraphStyle('h1', fontName='Sans-B', fontSize=18, leading=23, textColor=INK, spaceBefore=4, spaceAfter=8),
    'h2': ParagraphStyle('h2', fontName='Sans-B', fontSize=12.5, leading=17, textColor=INK, spaceBefore=10, spaceAfter=4),
    'p': ParagraphStyle('p', fontName='Sans', fontSize=9.6, leading=14, textColor=INK, spaceAfter=6, alignment=TA_LEFT),
    'small': ParagraphStyle('small', fontName='Sans', fontSize=8.2, leading=11, textColor=GREY),
    'cell': ParagraphStyle('cell', fontName='Sans', fontSize=8.4, leading=11.2, textColor=INK),
    'cellb': ParagraphStyle('cellb', fontName='Sans-B', fontSize=8.4, leading=11.2, textColor=INK),
    'analogy': ParagraphStyle('analogy', fontName='Sans', fontSize=9.4, leading=13.5, borderColor=colors.HexColor('#0B6B3A'), borderWidth=0, borderPadding=(2, 0, 2, 10),
                              spaceBefore=4, spaceAfter=10, leftIndent=14, rightIndent=8, textColor=colors.HexColor('#2b2b27')),
    'code': ParagraphStyle('code', fontName='Mono', fontSize=7.3, leading=9.6, textColor=INK, backColor=LIGHT,
                           borderPadding=(6, 6, 6, 6), leftIndent=6, rightIndent=6, spaceBefore=4, spaceAfter=10),
    'bullet': ParagraphStyle('bullet', fontName='Sans', fontSize=9.6, leading=14, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
}


def P(text, style='p'):
    return Paragraph(text, S[style])


def bullets(items):
    return [Paragraph(i, S['bullet'], bulletText='•') for i in items]


def analogy(text):
    return Paragraph(f'<i>In other words:</i> {text}', S['analogy'])


def table(rows, widths, header=True, zebra=True):
    data = [[c if not isinstance(c, str) else Paragraph(c, S['cellb' if (header and r == 0) else 'cell']) for c in row]
            for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LINEBELOW', (0, 0), (-1, -1), 0.4, LINE),
        ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5),
    ]
    if header:
        style += [('LINEBELOW', (0, 0), (-1, 0), 1.4, INK)]
    if zebra:
        for r in range(1 if header else 0, len(rows)):
            if r % 2 == 0:
                style.append(('BACKGROUND', (0, r), (-1, r), LIGHT))
    t.setStyle(TableStyle(style))
    return t


def shot(name, width):
    im = Image.open(os.path.join(SHOTS, name)).convert('RGB')
    im = im.resize((390, int(390 * im.height / im.width)))
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=72)
    buf.seek(0)
    return RLImage(buf, width=width, height=width * im.height / im.width)


# ---------- diagrams ----------
def box(d, x, y, w, h, title, lines=(), fill=colors.white, stroke=INK, tcolor=INK):
    d.add(Rect(x, y, w, h, rx=5, ry=5, fillColor=fill, strokeColor=stroke, strokeWidth=1))
    d.add(String(x + 6, y + h - 13, title, fontName='Sans-B', fontSize=8.6, fillColor=tcolor))
    for i, ln in enumerate(lines):
        d.add(String(x + 6, y + h - 26 - i * 10.5, ln, fontName='Sans', fontSize=7.3, fillColor=tcolor))


def arrow(d, x1, y1, x2, y2, label='', both=False, lx=None, ly=None):
    import math
    d.add(Line(x1, y1, x2, y2, strokeColor=INK, strokeWidth=1))
    def head(xa, ya, xb, yb):
        a = math.atan2(yb - ya, xb - xa)
        s = 5
        d.add(Polygon([xb, yb, xb - s * math.cos(a - 0.45), yb - s * math.sin(a - 0.45),
                       xb - s * math.cos(a + 0.45), yb - s * math.sin(a + 0.45)], fillColor=INK, strokeColor=INK))
    head(x1, y1, x2, y2)
    if both:
        head(x2, y2, x1, y1)
    if label:
        d.add(String(lx if lx is not None else (x1 + x2) / 2 + 3, ly if ly is not None else (y1 + y2) / 2 + 3, label,
                     fontName='Sans', fontSize=6.8, fillColor=GREY))


def architecture_diagram():
    d = Drawing(500, 300)
    # Phone
    d.add(Rect(0, 60, 200, 235, rx=8, ry=8, fillColor=LIGHT, strokeColor=INK))
    d.add(String(8, 280, 'Phone: PWA (offline-first)', fontName='Sans-B', fontSize=9.5, fillColor=INK))
    box(d, 10, 222, 180, 48, 'Screens (app.js)', ['Big icons, SW/EN toggle,', 'voice / type / picture input'], fill=GRN)
    box(d, 10, 168, 86, 48, 'Speech', ['sw-KE / en-KE STT', 'voice-note fallback'])
    box(d, 104, 168, 86, 48, 'Matcher', ['matcher.js', '15 faults, offline'])
    box(d, 10, 114, 86, 48, 'IndexedDB', ['machines, logs,', 'catalogue cache'])
    box(d, 104, 114, 86, 48, 'Outbox + sync', ['sync.js: upsert', 'by phone UUID'])
    box(d, 10, 68, 180, 40, 'Service worker (sw.js)', ['Caches app shell: opens with no network'])
    # Supabase
    d.add(Rect(290, 60, 210, 235, rx=8, ry=8, fillColor=LIGHT, strokeColor=INK))
    d.add(String(298, 280, 'Backend: Supabase', fontName='Sans-B', fontSize=9.5, fillColor=INK))
    box(d, 300, 222, 190, 48, 'Auth', ['Anonymous sign-in per phone,', 'phone OTP later'])
    box(d, 300, 168, 190, 48, 'Postgres + REST', ['Catalogue (read-only) + field data', 'Row-level security per shop'])
    box(d, 300, 114, 92, 48, 'Storage', ['voice-notes,', 'help-media'])
    box(d, 398, 114, 92, 48, 'Edge function', ['whatsapp-webhook', '(same matcher)'], fill=GRN)
    box(d, 300, 62, 92, 46, 'Pilot views', ['fault_stats,', 'repeat_faults'])
    arrow(d, 200, 140, 300, 192, both=True)
    d.add(String(222, 140, 'push logs,', fontName='Sans', fontSize=6.8, fillColor=GREY))
    d.add(String(222, 131, 'pull catalogue', fontName='Sans', fontSize=6.8, fillColor=GREY))
    # WhatsApp side
    box(d, 290, 2, 120, 44, 'WhatsApp Cloud API', ['voice note / photo / text'], fill=GRN)
    box(d, 420, 2, 80, 44, 'Speech-to-text', ['Whisper-type', 'API'])
    box(d, 120, 2, 140, 44, 'Technician on WhatsApp', ['no app install needed'])
    arrow(d, 260, 24, 290, 24, both=True)
    arrow(d, 400, 46, 420, 114, 'webhook', lx=412, ly=80)
    arrow(d, 465, 114, 465, 46, both=True)
    return d


def flow_diagram():
    d = Drawing(500, 250)
    def node(x, y, t, fill=colors.white, w=88):
        d.add(Rect(x, y, w, 30, rx=6, ry=6, fillColor=fill, strokeColor=INK))
        for i, part in enumerate(t.split('\n')):
            d.add(String(x + w / 2, y + 19 - i * 10 + (5 if '\n' not in t else 0) - 5, part, fontName='Sans-B', fontSize=7.4, fillColor=INK, textAnchor='middle'))
    node(0, 210, '1 Language', GRN)
    node(104, 210, '2 Home')
    node(208, 210, '3 Pick machine\n(or add)')
    node(312, 210, '4 Speak', GRN)
    node(312, 150, '4b Type it')
    node(412, 150, '4c Pick a\npicture')
    node(312, 90, '5 Is it this?', GRN)
    node(208, 90, '6 When did it\nstop?')
    node(104, 90, '7 Guide steps\n(read aloud)', GRN)
    node(0, 90, '8 Fixed!\nlog closed', GRN)
    node(104, 30, '9 Parts +\nsuppliers')
    node(208, 30, '10 WhatsApp\nhelp line', GRN)
    node(0, 30, '11 History\nrepeat alerts')
    node(412, 90, 'No match')
    arrow(d, 88, 225, 104, 225)
    arrow(d, 192, 225, 208, 225)
    arrow(d, 296, 225, 312, 225)
    arrow(d, 356, 210, 356, 180, 'or')
    arrow(d, 400, 225, 456, 180, 'or', lx=430, ly=208)
    arrow(d, 356, 150, 356, 120)
    arrow(d, 456, 150, 456, 120)
    arrow(d, 412, 105, 400, 105)
    arrow(d, 456, 90, 300, 52, 'none fit', lx=390, ly=62)
    arrow(d, 312, 105, 296, 105)
    arrow(d, 208, 105, 192, 105)
    arrow(d, 104, 105, 88, 105)
    arrow(d, 148, 90, 148, 60, 'still broken', lx=152, ly=72)
    arrow(d, 192, 45, 208, 45)
    arrow(d, 104, 45, 88, 105)
    arrow(d, 44, 90, 44, 60)
    return d


# ---------- content ----------
story = []
story += [Spacer(1, 12 * mm),
          P('Cherehani', 'title'),
          P('The sewing-machine doctor (Daktari wa Mashine). MVP design and build report: architecture, database, screens, '
            'the voice-log-to-diagnosis code, and a 30-day WhatsApp validation plan.', 'sub'),
          Spacer(1, 6)]
story.append(table([
    ['What', 'Status'],
    ['Installable offline-first PWA (Swahili/English), ~30 KB gzipped, no build step', 'Built and tested in a phone-sized Chrome'],
    ['Voice/text/picture fault logging matched to 15 seeded faults (61 guide steps)', '49 unit tests pass, incl. 39 phrases in Swahili, English and mixed'],
    ['Supabase schema with row-level security, repeat-fault and pilot views', 'Loaded and tested on Postgres (PGlite)'],
    ['WhatsApp help-line webhook (voice note to transcript to guide)', 'Written; needs Meta and speech-to-text keys to run'],
    ['Suppliers', '8 SAMPLE placeholders only; the app will not dial them'],
], [110 * mm, 60 * mm]))
story += [Spacer(1, 10),
          P('The code is delivered alongside this report as <b>cherehani-code.zip</b>. '
            'Section 4 explains the core flow file by file. Swahili text was written for the MVP and should be '
            'reviewed by a native-speaking fundi in week 1 of the pilot.', 'p'),
          analogy('Think of the app as a <i>mechanic\'s manual that listens</i>: the technician describes symptoms the way they '
                  'would to a senior fundi, and the app turns to the right page, reads it out, and writes the visit in the machine\'s logbook.'),
          Spacer(1, 6),
          shot('05-match-result.png', 40 * mm)]
story[-1].hAlign = 'CENTER'
story.append(PageBreak())

# 1. Architecture
story += [P('1. Architecture overview', 'h1'),
          P('Three parts: the phone app does all the work it can offline; Supabase stores the shared catalogue and each shop\'s logs; '
            'a WhatsApp webhook serves people who will not install anything. The same matcher file runs in the phone and in the webhook, '
            'so a voice note on WhatsApp and a voice log in the app give the same diagnosis.'),
          architecture_diagram(), Spacer(1, 8)]
story += [P('Key decisions', 'h2'), table([
    ['Decision', 'Why', 'Trade-off'],
    ['PWA, not React Native', 'Installs from a link (WhatsApp-shareable), ~180 KB on disk vs 20 MB+ for an RN APK, one codebase, updates without the Play Store.', 'No background sync on iOS; fine for the Android-first audience.'],
    ['Vanilla JS, no framework or build', 'Smallest possible download on 3G; any web developer can edit it.', 'More hand-written DOM code as the app grows. Move to Preact if screens pass ~20.'],
    ['Matcher runs on the phone', 'Diagnosis works with zero network once the text exists (typed or picked).', 'Keyword-and-root rules need updating with new words from the pilot.'],
    ['Web Speech API for speech-to-text', 'Free, supports sw-KE and en-KE in Chrome on Android, no model download.', 'Needs network on most phones. Offline: record a 16 kbps voice note, transcribe later.'],
    ['Plain REST to Supabase (no SDK)', 'Saves ~50 KB; upserts by phone-made UUID make retries safe.', 'Hand-written auth refresh (40 lines).'],
    ['Anonymous auth per phone', 'No sign-up form for low-literacy users; data is still private per shop.', 'Changing phones loses history until phone OTP login is added.'],
], [38 * mm, 70 * mm, 62 * mm])]
story += [KeepTogether(analogy('Offline-first sync works like an M-Pesa agent\'s paper float book: every transaction is written in the book on the spot, '
                  'and the book is reconciled with head office when there is signal. Each entry has its own receipt number (the UUID), '
                  'so sending the same page twice never double-counts.'))]
story += [P('Low-data budget', 'h2'), table([
    ['Item', 'Size'],
    ['First load, whole app (HTML, CSS, JS, icon sprite, 15-fault catalogue), gzipped', '~30 KB'],
    ['Repeat opens', '0 KB (service worker cache)'],
    ['Logging one fault (sync)', '~1 KB'],
    ['Offline voice note, 15 s, Opus 16 kbps', '~30 KB, uploaded only when online'],
    ['Catalogue refresh', 'Only when catalog_version changes (one tiny request per sync)'],
], [120 * mm, 50 * mm])]
story.append(PageBreak())

# 2. Schema
story += [P('2. Database schema', 'h1'),
          P('Postgres on Supabase. The catalogue is edited by the team and readable by every phone. Field data belongs to one shop and is protected by '
            'row-level security, so one shop can never read another\'s machines or logs. Full SQL: <b>supabase/migrations/001_schema.sql</b>; seed: <b>supabase/seed.sql</b> '
            '(generated from the app\'s own seed file so the two never drift apart).'),
          P('Catalogue (read-only for phones)', 'h2'),
          table([
              ['Table', 'Key columns', 'Notes'],
              ['machine_types', 'id, name_en, name_sw, icon', 'domestic_manual, domestic_electric, industrial_lockstitch, overlock'],
              ['fault_types', 'id, code, name_en/sw, short_en/sw, icon, severity 1-3, est_minutes, machine_types[], signals jsonb', '15 seeded. signals = weighted matcher concepts, e.g. [{"c":"needle","w":2},{"c":"break","w":3}]'],
              ['guide_steps', 'fault_id, step_no, icon, text_en, text_sw, audio_en_url, audio_sw_url, image_url', '61 seeded steps. Optional recorded audio and photos per step.'],
              ['parts', 'id, name_en/sw, icon, price_min_kes, price_max_kes', '17 seeded (needles DBx1/HAx1, bobbin case, rotary hook, belts, carbon brushes...)'],
              ['fault_parts', 'fault_id, part_id, rank', 'Which parts each fault may need, most likely first.'],
              ['suppliers', 'id, name, area, lat, lng, phone, whatsapp, verified, is_sample, active', 'Sample rows are marked; app refuses to dial them.'],
              ['supplier_parts', 'supplier_id, part_id, price_kes, in_stock', 'What each supplier stocks.'],
              ['catalog_meta / catalog_version', 'version', 'Bumped by trigger on any catalogue change; phones poll it.'],
          ], [32 * mm, 72 * mm, 66 * mm]),
          P('Field data (one shop = one signed-in phone)', 'h2'),
          table([
              ['Table', 'Key columns', 'Notes'],
              ['shops', 'id = auth.uid(), name, area, phone, lang', 'Created automatically on first sync.'],
              ['machines', 'id uuid (made on phone), shop_id, type_id, label, brand, model, deleted_at', 'Soft delete so history survives.'],
              ['fault_logs', 'id uuid, shop_id, machine_id, fault_id, transcript, input_mode, lang, match_score, match_candidates, status, steps_done, stopped_at, fixed_at, downtime_minutes (generated), parts_suggested[], parts_used[], audio_path', 'input_mode: voice, voice_offline, text, picker, whatsapp. status: open, fixed, escalated. Downtime is computed by the database.'],
              ['help_requests', 'wa_contact_hash, msg_type, transcript, media_path, lang, suggested_fault_id, candidates, confirmed_fault_id, outcome, technician_notes, first_reply_at, resolved_at', 'The WhatsApp pilot dataset. Phone numbers stored only as salted hashes. Service role only.'],
          ], [28 * mm, 82 * mm, 60 * mm]),
          P('Views', 'h2'),
          *bullets(['<b>machine_repeat_faults</b>: same fault on the same machine 2+ times in 30 days, with total downtime. Drives the yellow "Repeat problem" alert.',
                    '<b>fault_stats</b>: per fault, number of logs, number fixed, average downtime and average match score. The pilot dashboard.']),
          P('Tested on Postgres: seed loads (15 faults, 61 steps, 17 parts, 8 suppliers); a second shop sees 0 rows of the first and is blocked from writing to its machine; '
            're-sending an offline log updates instead of duplicating; downtime computes to 90 minutes for a 95-to-5-minute stop; the repeat view flags 2 needle breaks.', 'small')]
story.append(PageBreak())

# 3. UI flow
story += [P('3. Screen-by-screen UI flow', 'h1'),
          P('Every screen has one main action in green, targets of at least 56 px, an icon on every button, and the SW | EN toggle in the top corner. '
            'Typing is optional everywhere: voice or a picture always works.'),
          flow_diagram(), Spacer(1, 6)]
screens = [
    ('01-language.png', '1 Language', 'First launch only. A one-line promise ("Fundi wako mfukoni") and Kiswahili / English.'),
    ('02-home-sw.png', '2 Home', 'One big "Report a fault" button, then a plain list: machines, history (red count = open faults), WhatsApp help, and the latest faults.'),
    ('03-add-machine.png', '3 Add machine', 'Pick a type by icon. Name is optional and pre-filled ("Machine 2").'),
    ('04-speak.png', '4 Speak', 'Tap the mic and talk. Live transcript. Type or picture fallbacks below.'),
    ('05-match-result.png', '5 Is it this?', 'Best match with a confidence bar (green border when sure), two alternatives, "None of these".'),
    ('06-when-stopped.png', '6 When did it stop?', 'One tap sets downtime start: just now, 1 hour ago, this morning, yesterday.'),
    ('07-guide-step1.png', '7 Guide', 'One step per card: big illustration, one or two short sentences, "Read aloud", progress bar.'),
    ('08-guide-last.png', '7 Last step', 'Fixed! (green) or Still broken (red).'),
    ('09-parts-suppliers.png', '9 Parts + suppliers', 'Likely parts with KES price range; suppliers that stock them, sortable by GPS distance, Call and WhatsApp buttons.'),
    ('11-picker.png', '4c Pick a picture', 'All 15 faults as icon tiles, filtered by machine type. Used offline or when voice fails.'),
    ('13-history-repeat.png', '11 History', 'Per machine: each fault, status and downtime. Yellow alert when a fault repeats within 30 days.'),
    ('14-help.png', '10 WhatsApp help', 'Opens WhatsApp to the help line with machine, fault and transcript pre-filled.'),
]
cells = []
w = 35 * mm
for f, title, cap in screens:
    cells.append([shot(f, w), Spacer(1, 3), Paragraph(f'<b>{title}</b>', S['cell']), Paragraph(cap, S['small'])])
rows = [cells[i:i + 4] for i in range(0, len(cells), 4)]
grid = Table(rows, colWidths=[43 * mm] * 4)
grid.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 2), ('RIGHTPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 10)]))
story += [P('Screens (captured from the working app)', 'h2'), grid,
          P('Design rules', 'h2'),
          *bullets(['White ground with machine-paint green (#0B6B3A) for main actions, 6.9:1 contrast on white, so it stays readable in direct sun at a roadside stall.',
                    'Text 20-24 px; no screen needs more than one decision.',
                    'Status strip on top: green Online / red Offline and how many records are waiting to sync.',
                    'Errors never block: no network, no mic, no Swahili voice, each falls back to pictures or text.',
                    'A yellow stitched seam runs under every header and between list rows: the brand motif comes from the work itself, not from stock app templates.'])]
story.append(PageBreak())

# 4. Code
story += [P('4. Working code: voice log to diagnosis', 'h1'),
          P('All files are in the zip. The flow below is what happens between tapping the mic and seeing step 1 of the guide.'),
          table([
              ['Step', 'File', 'What it does'],
              ['1 Listen', 'app/js/speech.js', 'Web Speech API with lang sw-KE or en-KE, interim results shown live. If offline or unsupported: records a 16 kbps Opus voice note (MediaRecorder) into the outbox and sends the user to the picture picker.'],
              ['2 Match', 'app/js/matcher.js', 'Normalises the sentence, detects concepts (needle, break, noise, no-move...) from words with 1-letter typo tolerance, Swahili verb roots (katik, vunj, ruka), and negation (doesn\'t move, haisogei). Scores each fault and returns the top 3 plus a "confident" flag.'],
              ['3 Confirm', 'app/js/app.js', 'Shows the best match and alternatives; filtered by the machine\'s type (no motor faults for a treadle).'],
              ['4 Log', 'app/js/store.js', 'Writes the fault log to IndexedDB and the outbox immediately, with a phone-made UUID and stopped_at.'],
              ['5 Guide', 'app/js/app.js + seed.js', 'Step cards with sprite illustrations, read aloud through speechSynthesis (Swahili voice when the phone has one, or a recorded clip URL).'],
              ['6 Sync', 'app/js/sync.js', 'When online: anonymous auth, upsert outbox rows (machines, then logs, then audio), pull catalogue if its version changed.'],
          ], [18 * mm, 34 * mm, 118 * mm]),
          P('How the matcher reads Swahili', 'h2'),
          P('Swahili verbs carry subject and tense as prefixes, so one fault arrives in many forms: <i>inakatika, imekatika, zinakatikakatika</i>. '
            'Matching on the root <b>katik</b> catches all of them without a stemmer. Mixed sentences work because concepts are language-neutral: '
            '"needle <i>inavunjika</i> sana" lights up <b>needle</b> and <b>break</b>, the same as "sindano inavunjika".'),
          analogy('The matcher is a triage nurse with a symptom checklist. She does not need perfect grammar; she listens for key complaints '
                  '("needle", "breaking"), ticks the boxes, and points to the most likely ward, with two runner-up options if unsure.'),
          Preformatted('''// app/js/matcher.js (excerpt)
needle: { words: ['needle', 'nidle', 'sindano', ...] },
break:  { words: ['snap', 'cut', 'bent', ...], roots: ['break', 'broke', 'katik', 'vunj', 'pind'] },
nomove: { neg: ['mov', 'feed', 'pull'], swNeg: ['soge', 'vut', 'tembe'] },   // "doesn't move", "haisogei"

// app/js/seed.js: each fault lists weighted concepts
{ id: 'F03', code: 'needle_break', signals: [{ c: 'needle', w: 2 }, { c: 'break', w: 3 }], ... }

// score = matched weight / min(total weight, 5), capped at 1
matchFault('sindano inavunjika kila mara', FAULTS)
  -> F03 Needle keeps breaking 1.00 | F01 Top thread keeps breaking 0.60 | ...  confident: true''', S['code']),
          P('Seeded faults', 'h2'),
          table([['ID', 'Fault (English / Swahili)', 'Machines', 'Sev.']] + [
              [f, en, m, s] for f, en, m, s in [
                  ('F01', 'Top thread keeps breaking / Uzi wa juu unakatika', 'All', '2'),
                  ('F02', 'Skipped stitches / Mishono inaruka', 'All', '2'),
                  ('F03', 'Needle keeps breaking / Sindano inavunjika', 'All', '3'),
                  ('F04', 'Loops under the fabric / Vitanzi chini ya kitambaa', 'All', '1'),
                  ('F05', 'Seam puckers or gathers / Kitambaa kinakunjamana', 'All', '1'),
                  ('F06', 'Thread bunching underneath / Uzi unavurugika chini', 'All', '2'),
                  ('F07', 'Fabric does not move / Kitambaa hakisogei', 'All', '2'),
                  ('F08', 'Motor or machine is noisy / Mota au mashine ina kelele', 'Powered', '2'),
                  ('F09', 'Machine jammed / Mashine imekwama', 'All', '3'),
                  ('F10', 'Oil leaks or stains fabric / Mafuta yanavuja / madoa', 'All', '1'),
                  ('F11', 'Thread frays or shreds / Uzi unatifuka', 'All', '1'),
                  ('F12', 'Stitches uneven in length / Urefu wa mishono haulingani', 'All', '1'),
                  ('F13', 'Motor runs, needle does not move / Mota inazunguka, sindano haisogei', 'All', '3'),
                  ('F14', 'Bobbin will not wind / Bobini haijazi', 'All', '1'),
                  ('F15', 'Machine will not start / Mashine haiwaki', 'Powered', '3'),
              ]], [12 * mm, 120 * mm, 22 * mm, 12 * mm]),
          P('Tests', 'h2'),
          *bullets(['<b>npm test</b>: 49 unit tests pass. 39 real-style phrases (Swahili, English, Swanglish) each land on the right fault first; '
                    'gibberish returns no match; "stitch" is never read as "switch"; history maths (downtime, repeats, distance).',
                    '<b>tests/e2e.browser.mjs</b>: drives the app in a 390 x 844 Chrome with a fake recogniser saying "sindano inavunjika kila mara". '
                    'Verified: Swahili voice to correct fault, English typing to the same fault, picture picker while offline, repeat-problem alert, '
                    'data survives reload, and the app reopens with the network switched off. No console errors.'])]
story.append(PageBreak())

# 5. Validation plan
story += [P('5. 30-day validation plan: WhatsApp help line', 'h1'),
          P('<b>Question to answer:</b> will technicians and shop owners send their machine problems to a help line, do our 15 fault types and guides '
            'cover what actually breaks, and do the guides get machines running without a site visit? The help line needs no app install, so it tests '
            'demand and collects real fault data before we spend more on the app.'),
          analogy('This is a <i>concierge test</i>: before building a self-service kiosk, you staff a counter with one expert and watch what customers actually ask for. '
                  'Every conversation becomes training data for the kiosk.'),
          P('Setup (week 0, before day 1)', 'h2'),
          *bullets(['One experienced fundi on the line, Monday to Saturday, 8 am to 6 pm EAT, with the 15 guide cards printed.',
                    'A dedicated WhatsApp Business number. Start in the WhatsApp Business app (manual), with the Cloud API webhook ready for week 2.',
                    'Recruit 40-60 shops in two clusters, e.g. one Nairobi market cluster (Gikomba / Eastleigh) and one small garment factory maintenance team. '
                    'Channels: tailor associations, chamas, spare-part counters, a Swahili flyer with a QR code to the number.',
                    'Consent message on first contact: what we store (voice note, fault, outcome), phone number kept only as a hash, how to opt out.',
                    'Call 15-20 real spare-part suppliers in the clusters; list only those who agree. Replace the sample suppliers.']),
          P('Week by week', 'h2'),
          table([
              ['Week', 'Mode', 'Activities', 'Output'],
              ['1 (days 1-7)', 'Fully manual', 'Fundi answers every voice note by hand using the guide cards. Labels each case in help_requests: machine type, confirmed fault, outcome. Reviews all Swahili guide text.', 'Real vocabulary list; Swahili corrections; first fault counts.'],
              ['2 (days 8-14)', 'Assisted', 'Webhook live. Matcher suggests a fault; fundi checks before the reply goes out. 50 voice notes hand-transcribed to measure speech-to-text quality.', 'Matcher accuracy vs fundi label; transcription error rate; new words added to matcher.'],
              ['3 (days 15-21)', 'Automatic when confident', 'Confident matches reply automatically; unclear cases and photos go to the fundi. Supplier referrals switched on.', 'Auto-resolution rate; reply time; supplier usage.'],
              ['4 (days 22-30)', 'Follow-up + app trial', 'Call every sender: did it work, hours of downtime saved, would they pay? Give the PWA link to the 10 most active technicians.', 'Go / no-go decision; pricing signal; first app users.'],
          ], [22 * mm, 26 * mm, 80 * mm, 42 * mm]),
          P('Metrics and targets', 'h2'),
          table([
              ['Metric', 'How measured', 'Target by day 30'],
              ['Reach', 'Shops onboarded / active senders / fault reports', '40 / 25 / 150'],
              ['Coverage', 'Share of reports that fit one of the 15 faults', '70% or more; list of new fault types'],
              ['Matcher accuracy', 'Top-1 and top-3 vs fundi label (help_requests.confirmed_fault_id)', 'Top-1 70%, top-3 85% by week 3'],
              ['Remote fix rate', 'outcome = fixed without a visit', '50% or more'],
              ['Speed', 'Median time to first reply in working hours', 'Under 10 minutes'],
              ['Downtime', 'Self-reported stop to fixed, from follow-up calls', 'Baseline captured for 80% of cases'],
              ['Parts', 'Share needing a part; share who bought from a suggested supplier', 'Recorded for all part cases'],
              ['Retention', 'Senders who return with a second fault', '40% or more'],
              ['Willingness to pay', 'Follow-up call: KES 50 per consult or KES 300 per month', '30% say yes to one option'],
              ['Voice', 'Share of voice notes vs text; transcription errors on 50 samples', 'Voice is the main channel; errors low enough to match'],
          ], [30 * mm, 88 * mm, 52 * mm]),
          P('Go / no-go on day 30', 'h2'),
          *bullets(['<b>Go (build out the app):</b> 25+ active senders, remote fix rate 50%+, coverage 70%+, and 30%+ willing to pay.',
                    '<b>Pivot:</b> strong demand but low remote fix rate. Turn the line into a booking service for visiting fundis and parts delivery.',
                    '<b>Stop or rethink:</b> under 10 active senders after outreach in both clusters.']),
          P('Budget (rough, 30 days)', 'h2'),
          table([
              ['Item', 'KES'],
              ['Fundi stipend, 26 working days', '45,000 - 60,000'],
              ['Airtime and data (follow-up calls, hotspot)', '5,000'],
              ['Flyers and QR stickers', '5,000'],
              ['Speech-to-text (about 300 notes x 30 s)', 'under 500'],
              ['WhatsApp: first 1,000 service messages per number per month are free; beyond that, Meta\'s Rest of Africa per-message rate (in effect since 1 Oct 2026)', 'about 0 - 2,000'],
              ['Supabase free tier', '0'],
              ['Total', 'about 55,000 - 73,000'],
          ], [130 * mm, 40 * mm]),
          P('Prices are estimates. Check Meta\'s current Rest of Africa rate card before launch.', 'small')]

story += [P('Risks and next steps', 'h2'),
          *bullets(['<b>Swahili quality.</b> Guide text and matcher words were written for the MVP. Week 1 review by the fundi is part of the plan.',
                    '<b>Offline speech.</b> Chrome speech-to-text needs a network on most phones. The voice-note fallback keeps the record; picture tiles keep the flow moving.',
                    '<b>Read-aloud voices.</b> Not every phone has a Swahili text-to-speech voice. Record the 61 steps once (guide_steps.audio_sw_url) if pilot users rely on audio.',
                    '<b>Supplier data.</b> Only real suppliers who consent should be listed. The sample rows are flagged and cannot be dialled.',
                    '<b>Next build steps after a "go":</b> phone-number login, a technician dashboard on fault_stats, transcription of app voice notes, recorded Swahili audio, and pictures for each step.'])]

story += [PageBreak(),
          P('Appendix. Software used', 'h1'),
          P('Everything below is free or open source, except the optional WhatsApp and speech-to-text usage charges noted in section 5. '
            'The app itself has <b>no third-party code libraries</b>: it is plain HTML, CSS and JavaScript, which keeps it small and easy to maintain.'),
          P('In the app (runs on the phone)', 'h2'),
          table([
              ['Software', 'Used for'],
              ['HTML, CSS, JavaScript (ES modules)', 'All screens and logic, no framework and no build step'],
              ['Progressive Web App features: service worker, web manifest', 'Install to home screen and open with no internet'],
              ['IndexedDB (built into the browser)', 'Stores machines, fault logs and the sync queue on the phone'],
              ['Web Speech API (Chrome)', 'Speech-to-text in Swahili (sw-KE) and English (en-KE), and read-aloud'],
              ['MediaRecorder (Chrome)', 'Records a short voice note when the phone is offline'],
              ['Inline SVG icon sprite', 'All icons and step illustrations, with no image downloads'],
          ], [74 * mm, 96 * mm]),
          P('Backend and services', 'h2'),
          table([
              ['Software', 'Used for'],
              ['Supabase (open-source Firebase alternative)', 'Hosted backend: Postgres database, anonymous sign-in, file storage, row-level security'],
              ['PostgreSQL 15', 'The database and its schema (supabase/migrations/001_schema.sql)'],
              ['Supabase Edge Functions (Deno, TypeScript)', 'Runs the WhatsApp help-line webhook'],
              ['WhatsApp Business Cloud API (Meta)', 'Receives voice notes, photos and text, and sends the replies'],
              ['An OpenAI-compatible speech-to-text service (for example Whisper)', 'Turns WhatsApp voice notes into text. The provider is chosen by a setting'],
          ], [74 * mm, 96 * mm]),
          P('Hosting and delivery', 'h2'),
          table([
              ['Software', 'Used for'],
              ['GitHub (repository) and Git', 'Source code, history, issue tracking'],
              ['GitHub Actions', 'Runs the tests and publishes the site on every push'],
              ['GitHub Pages', 'Hosts the live app over HTTPS'],
              ['Claude Artifacts (claude.ai)', 'The private demo preview'],
          ], [74 * mm, 96 * mm]),
          P('Development and testing tools', 'h2'),
          table([
              ['Software', 'Used for'],
              ['Node.js 22, its built-in test runner and http-server', '49 automated tests; generates the seed SQL; local web server for testing'],
              ['Playwright and Google Chrome (headless)', 'Browser walk-through on a 390 x 844 phone screen, with a fake speech recogniser, offline mode and screenshots'],
              ['PGlite (Postgres compiled to WebAssembly)', 'Tested the database schema, security rules and seed data without a server'],
              ['Python 3 with ReportLab and Pillow, DejaVu Sans font', 'Builds this report, the status report and the app icons'],
          ], [74 * mm, 96 * mm]),
          P('Built with', 'h2'),
          P('Designed and written with Claude (Anthropic) using Claude Code, with a human reviewing and directing the work. '
            'Your machine photo was retouched and turned into the icons with Python and Pillow.')]


def on_page(c, doc):
    c.saveState()
    c.setStrokeColor(THREAD)
    c.setLineWidth(1.6)
    c.setDash(5, 4)
    c.line(18 * mm, A4[1] - 10 * mm, A4[0] - 18 * mm, A4[1] - 10 * mm)
    c.setDash()
    c.setFont('Sans', 7.5)
    c.setFillColor(GREY)
    c.drawString(18 * mm, 10 * mm, 'Cherehani · MVP report · December 2026')
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, str(doc.page))
    c.restoreState()


doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                        title='Cherehani: MVP report', author='Claude')
doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
print('wrote', OUT)
