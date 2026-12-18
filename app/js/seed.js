// Seed data for Jua Kali Machine Doctor.
// Single source of truth: the PWA bundles this file for offline use, and
// scripts/build-seed-sql.mjs turns it into supabase/seed.sql for the backend.
//
// Prices are rough KES ranges for Nairobi (Dec 2026) and must be checked locally.
// Swahili copy should be reviewed by a native-speaking technician during the pilot.

export const MACHINE_TYPES = [
  { id: 'domestic_manual', icon: 'wheel', en: 'Home machine (hand / treadle)', sw: 'Mashine ya nyumbani (mkono / pedali)' },
  { id: 'domestic_electric', icon: 'power', en: 'Home machine (electric)', sw: 'Mashine ya nyumbani (umeme)' },
  { id: 'industrial_lockstitch', icon: 'needle', en: 'Industrial straight stitch', sw: 'Mashine ya kiwanda (mshono mnyoofu)' },
  { id: 'overlock', icon: 'thread', en: 'Overlock', sw: 'Overlock' },
];

const ALL = MACHINE_TYPES.map((m) => m.id);
const POWERED = ['domestic_electric', 'industrial_lockstitch', 'overlock'];

export const PARTS = [
  { id: 'P01', icon: 'needle', en: 'Needles HAx1 / 15x1 (home), size 80-100', sw: 'Sindano za mashine ya nyumbani (HAx1), saizi 80-100', price_kes: [100, 300] },
  { id: 'P02', icon: 'needle', en: 'Needles DBx1 (industrial), size 14-18', sw: 'Sindano za kiwanda (DBx1), saizi 14-18', price_kes: [300, 600] },
  { id: 'P03', icon: 'bobbin', en: 'Bobbin case', sw: 'Kasha la bobini', price_kes: [300, 1500] },
  { id: 'P04', icon: 'bobbin', en: 'Metal bobbins (pack of 10)', sw: 'Bobini za chuma (10)', price_kes: [100, 300] },
  { id: 'P05', icon: 'tension', en: 'Upper tension assembly / spring', sw: 'Seti ya mkazo wa juu / springi', price_kes: [300, 1200] },
  { id: 'P06', icon: 'hook', en: 'Rotary hook (industrial)', sw: 'Hook ya kuzunguka (kiwanda)', price_kes: [1500, 4000] },
  { id: 'P07', icon: 'feed', en: 'Feed dog', sw: 'Meno ya kusogeza (feed dog)', price_kes: [500, 1500] },
  { id: 'P08', icon: 'screw', en: 'Presser foot', sw: 'Kibonyezo (presser foot)', price_kes: [100, 500] },
  { id: 'P09', icon: 'belt', en: 'Motor / treadle belt', sw: 'Mkanda wa mota / pedali', price_kes: [150, 600] },
  { id: 'P10', icon: 'power', en: 'Motor carbon brushes', sw: 'Kaboni za mota', price_kes: [200, 600] },
  { id: 'P11', icon: 'oil', en: 'Sewing machine oil (light, white)', sw: 'Mafuta ya cherehani (meupe, mepesi)', price_kes: [200, 500] },
  { id: 'P12', icon: 'screw', en: 'Needle plate (throat plate)', sw: 'Sahani ya sindano', price_kes: [300, 1200] },
  { id: 'P13', icon: 'bobbin', en: 'Bobbin winder rubber ring', sw: 'Mpira wa kujazia bobini', price_kes: [50, 200] },
  { id: 'P14', icon: 'power', en: 'Foot pedal / speed controller', sw: 'Pedali ya umeme / kidhibiti kasi', price_kes: [800, 2500] },
  { id: 'P15', icon: 'belt', en: 'Clutch motor lining (cork)', sw: 'Lining ya clutch ya mota', price_kes: [300, 1000] },
  { id: 'P16', icon: 'tension', en: 'Check spring', sw: 'Springi ya kuvuta uzi (check spring)', price_kes: [100, 400] },
  { id: 'P17', icon: 'power', en: 'Servo motor (upgrade, saves power)', sw: 'Mota ya servo (huokoa umeme)', price_kes: [6000, 12000] },
];

// SAMPLE suppliers only. They are invented placeholders so the flow can be demoed.
// The app will not dial a supplier with is_sample = true. Replace them with real,
// consenting suppliers collected during the 30-day pilot.
export const SUPPLIERS = [
  { id: 'S01', name: 'Sample Spares A (Gikomba)', area: 'Nairobi - Gikomba', lat: -1.2836, lng: 36.837, phone: '+254700000001', whatsapp: true, parts: ['P01', 'P02', 'P03', 'P04', 'P11', 'P09'], is_sample: true },
  { id: 'S02', name: 'Sample Spares B (River Road)', area: 'Nairobi - CBD River Road', lat: -1.2833, lng: 36.8282, phone: '+254700000002', whatsapp: true, parts: ['P02', 'P05', 'P06', 'P07', 'P10', 'P14', 'P15', 'P17'], is_sample: true },
  { id: 'S03', name: 'Sample Spares C (Eastleigh)', area: 'Nairobi - Eastleigh', lat: -1.2741, lng: 36.8516, phone: '+254700000003', whatsapp: true, parts: ['P01', 'P03', 'P04', 'P08', 'P12', 'P13', 'P16'], is_sample: true },
  { id: 'S04', name: 'Sample Spares D (Nakuru)', area: 'Nakuru town', lat: -0.2833, lng: 36.0667, phone: '+254700000004', whatsapp: true, parts: ['P01', 'P02', 'P09', 'P11', 'P13'], is_sample: true },
  { id: 'S05', name: 'Sample Spares E (Mombasa)', area: 'Mombasa - Old Town', lat: -4.0435, lng: 39.6682, phone: '+254700000005', whatsapp: true, parts: ['P01', 'P02', 'P03', 'P06', 'P10', 'P11', 'P14'], is_sample: true },
  { id: 'S06', name: 'Sample Spares F (Kisumu)', area: 'Kisumu - Kibuye', lat: -0.0917, lng: 34.768, phone: '+254700000006', whatsapp: false, parts: ['P01', 'P04', 'P08', 'P09', 'P11'], is_sample: true },
  { id: 'S07', name: 'Sample Spares G (Kariakoo)', area: 'Dar es Salaam - Kariakoo', lat: -6.8184, lng: 39.273, phone: '+255700000007', whatsapp: true, parts: ['P01', 'P02', 'P03', 'P05', 'P06', 'P07', 'P12', 'P17'], is_sample: true },
  { id: 'S08', name: 'Sample Spares H (Kampala)', area: 'Kampala - Owino', lat: 0.3136, lng: 32.575, phone: '+256700000008', whatsapp: true, parts: ['P01', 'P02', 'P04', 'P09', 'P10', 'P15'], is_sample: true },
];

// Fault catalogue. `signals` drive the matcher (see matcher.js): each entry is a
// concept with a weight. `steps` are the diagnosis guide, shown one card at a time.
export const FAULTS = [
  {
    id: 'F01', code: 'thread_break', icon: 'thread', machines: ALL, severity: 2, minutes: 15,
    en: { name: 'Top thread keeps breaking', short: 'Thread snaps while sewing' },
    sw: { name: 'Uzi wa juu unakatika', short: 'Uzi unakatika ukishona' },
    signals: [{ c: 'thread', w: 2 }, { c: 'break', w: 3 }],
    parts: ['P01', 'P02', 'P12', 'P05'],
    steps: [
      { icon: 'thread', en: 'Lift the presser foot. Re-thread the top thread from the spool through every guide and the take-up lever.', sw: 'Inua kibonyezo. Pitisha uzi wa juu upya kuanzia kwenye spuli, kupitia kila kishikio na lever ya kuvuta uzi.' },
      { icon: 'needle', en: 'Change the needle. Home machine: flat side to the back. Industrial: long groove faces the last thread guide.', sw: 'Badilisha sindano. Nyumbani: upande bapa uelekee nyuma. Kiwanda: mfereji mrefu uelekee kishikio cha mwisho cha uzi.' },
      { icon: 'tension', en: 'Loosen the top tension a little (lower number, or turn anticlockwise).', sw: 'Legeza mkazo wa juu kidogo (namba ndogo, au geuza kinyume cha saa).' },
      { icon: 'clean', en: 'Feel the needle plate hole and the hook for sharp edges. Smooth with fine sandpaper or replace.', sw: 'Papasa tundu la sahani ya sindano na hook kutafuta makali. Lainisha kwa msasa laini au badilisha.' },
      { icon: 'check', en: 'Test with good polyester thread. Cheap or old thread breaks easily.', sw: 'Jaribu kwa uzi bora wa polyester. Uzi duni au wa zamani hukatika haraka.' },
    ],
  },
  {
    id: 'F02', code: 'skipped_stitches', icon: 'needle', machines: ALL, severity: 2, minutes: 15,
    en: { name: 'Skipped stitches', short: 'Gaps in the seam' },
    sw: { name: 'Mishono inaruka', short: 'Mshono una mapengo' },
    signals: [{ c: 'stitch', w: 2 }, { c: 'skip', w: 3 }],
    parts: ['P01', 'P02', 'P06'],
    steps: [
      { icon: 'needle', en: 'Fit a new, straight needle. Use a bigger size for thick fabric (100/16 for denim).', sw: 'Weka sindano mpya iliyonyooka. Tumia saizi kubwa kwa kitambaa kizito (100/16 kwa jinzi).' },
      { icon: 'screw', en: 'Push the needle fully up into the clamp and tighten the screw.', sw: 'Sukuma sindano juu kabisa ndani ya kishikio na kaza skrubu.' },
      { icon: 'thread', en: 'Re-thread both the top thread and the bobbin.', sw: 'Pitisha upya uzi wa juu na wa bobini.' },
      { icon: 'hook', en: 'Still skipping? The hook timing is probably off. Ask a technician to reset hook-to-needle timing.', sw: 'Bado inaruka? Timing ya hook huenda imeharibika. Mwombe fundi aweke upya timing ya hook na sindano.' },
    ],
  },
  {
    id: 'F03', code: 'needle_break', icon: 'needle', machines: ALL, severity: 3, minutes: 10,
    en: { name: 'Needle keeps breaking', short: 'Needles snap or bend' },
    sw: { name: 'Sindano inavunjika', short: 'Sindano zinavunjika au kupinda' },
    signals: [{ c: 'needle', w: 2 }, { c: 'break', w: 3 }],
    parts: ['P01', 'P02', 'P08', 'P12'],
    steps: [
      { icon: 'needle', en: 'Fit a new needle, the right way round, pushed fully up.', sw: 'Weka sindano mpya, upande sahihi, imesukumwa juu kabisa.' },
      { icon: 'fabric', en: 'Do not pull or push the fabric. Let the feed dogs move it.', sw: 'Usivute wala kusukuma kitambaa. Acha meno ya kusogeza yakisogeze.' },
      { icon: 'wheel', en: 'Use a thicker needle for heavy seams. Turn the handwheel by hand over bulky seams.', sw: 'Tumia sindano nene kwa mishono mizito. Zungusha gurudumu kwa mkono juu ya mishono minene.' },
      { icon: 'screw', en: 'Check the presser foot and needle plate are tight and the needle goes down the centre of the hole.', sw: 'Hakikisha kibonyezo na sahani ya sindano vimekazwa na sindano inashuka katikati ya tundu.' },
    ],
  },
  {
    id: 'F04', code: 'loops_underneath', icon: 'tension', machines: ALL, severity: 1, minutes: 10,
    en: { name: 'Loops under the fabric', short: 'Top tension too loose' },
    sw: { name: 'Vitanzi chini ya kitambaa', short: 'Mkazo wa juu umelegea' },
    signals: [{ c: 'loop', w: 3 }, { c: 'stitch', w: 1 }, { c: 'under', w: 1 }, { c: 'loose', w: 2 }, { c: 'tension', w: 1 }],
    parts: ['P05', 'P16'],
    steps: [
      { icon: 'thread', en: 'Re-thread the top thread with the presser foot UP so it sits between the tension discs.', sw: 'Pitisha upya uzi wa juu kibonyezo kikiwa JUU ili uzi ukae katikati ya diski za mkazo.' },
      { icon: 'tension', en: 'Tighten the top tension a little (higher number, clockwise). Test on scrap fabric.', sw: 'Kaza mkazo wa juu kidogo (namba kubwa, mwelekeo wa saa). Jaribu kwenye kipande cha kitambaa.' },
      { icon: 'clean', en: 'Clean lint from between the tension discs with folded fabric.', sw: 'Safisha vumbi katikati ya diski za mkazo kwa kitambaa kilichokunjwa.' },
      { icon: 'tension', en: 'Dial changes nothing? The tension spring may be broken. Replace the tension assembly.', sw: 'Kidhibiti hakibadilishi kitu? Springi ya mkazo huenda imevunjika. Badilisha seti ya mkazo.' },
    ],
  },
  {
    id: 'F05', code: 'puckering', icon: 'fabric', machines: ALL, severity: 1, minutes: 10,
    en: { name: 'Seam puckers or gathers', short: 'Tension too tight' },
    sw: { name: 'Kitambaa kinakunjamana', short: 'Mkazo umezidi' },
    signals: [{ c: 'pucker', w: 3 }, { c: 'fabric', w: 1 }, { c: 'tight', w: 2 }, { c: 'tension', w: 1 }],
    parts: ['P01', 'P03'],
    steps: [
      { icon: 'tension', en: 'Loosen the top tension a little and test on the same fabric.', sw: 'Legeza mkazo wa juu kidogo na ujaribu kwenye kitambaa hicho hicho.' },
      { icon: 'bobbin', en: 'Bobbin test: hang the bobbin case by its thread. It should slide down slowly when you jerk it gently.', sw: 'Jaribio la bobini: ning\'iniza kasha la bobini kwa uzi wake. Linapaswa kushuka polepole ukilitikisa kidogo.' },
      { icon: 'needle', en: 'On thin fabric use a finer needle and a slightly longer stitch.', sw: 'Kwa kitambaa chembamba tumia sindano nyembamba na mshono mrefu kidogo.' },
      { icon: 'screw', en: 'Reduce presser foot pressure (screw on top of the machine).', sw: 'Punguza shinikizo la kibonyezo (skrubu juu ya mashine).' },
    ],
  },
  {
    id: 'F06', code: 'bird_nest', icon: 'bobbin', machines: ALL, severity: 2, minutes: 10,
    en: { name: 'Thread bunching underneath', short: '"Bird\'s nest" of thread' },
    sw: { name: 'Uzi unavurugika chini', short: 'Uzi unafanya fundo chini' },
    signals: [{ c: 'tangle', w: 3 }, { c: 'bobbin', w: 2 }, { c: 'under', w: 1 }, { c: 'thread', w: 1 }],
    parts: ['P04', 'P03'],
    steps: [
      { icon: 'thread', en: 'This is usually the TOP thread. Re-thread with the presser foot up.', sw: 'Mara nyingi ni uzi wa JUU. Pitisha upya kibonyezo kikiwa juu.' },
      { icon: 'bobbin', en: 'Take out the bobbin. Check it is wound evenly and fitted the right way.', sw: 'Toa bobini. Hakikisha imejazwa sawasawa na imewekwa upande sahihi.' },
      { icon: 'clean', en: 'Cut away the tangle and brush lint out of the bobbin area.', sw: 'Kata uzi uliovurugika na safisha vumbi eneo la bobini kwa brashi.' },
      { icon: 'check', en: 'Hold both thread ends for the first 2-3 stitches when you start.', sw: 'Shika ncha za nyuzi zote mbili kwa mishono 2-3 ya kwanza unapoanza.' },
    ],
  },
  {
    id: 'F07', code: 'fabric_not_feeding', icon: 'feed', machines: ALL, severity: 2, minutes: 15,
    en: { name: 'Fabric does not move', short: 'Feed dogs not pulling' },
    sw: { name: 'Kitambaa hakisogei', short: 'Meno hayavuti kitambaa' },
    signals: [{ c: 'fabric', w: 2 }, { c: 'nomove', w: 3 }, { c: 'feed', w: 3 }],
    parts: ['P07', 'P08'],
    steps: [
      { icon: 'feed', en: 'Check the feed dogs are UP (drop-feed lever off, darning plate removed).', sw: 'Hakikisha meno ya kusogeza yako JUU (lever ya kushusha meno imezimwa, sahani ya kudarizi imetolewa).' },
      { icon: 'screw', en: 'Check the stitch length is not set to 0.', sw: 'Hakikisha urefu wa mshono haujawekwa 0.' },
      { icon: 'clean', en: 'Remove the needle plate and brush packed lint from between the feed dog teeth.', sw: 'Toa sahani ya sindano na safisha vumbi lililoganda katikati ya meno.' },
      { icon: 'feed', en: 'Fabric slips? Increase presser foot pressure. Flat, worn feed dogs must be replaced.', sw: 'Kitambaa kinateleza? Ongeza shinikizo la kibonyezo. Meno yaliyochakaa lazima yabadilishwe.' },
    ],
  },
  {
    id: 'F08', code: 'motor_noise', icon: 'belt', machines: POWERED, severity: 2, minutes: 20,
    en: { name: 'Motor or machine is noisy', short: 'Grinding, knocking, rattling' },
    sw: { name: 'Mota au mashine ina kelele', short: 'Inasaga, inagonga, inatikisika' },
    signals: [{ c: 'noise', w: 3 }, { c: 'motor', w: 2 }],
    parts: ['P09', 'P11', 'P15', 'P17'],
    steps: [
      { icon: 'power', en: 'Switch off and unplug before you check anything.', sw: 'Zima na chomoa umeme kabla ya kukagua chochote.' },
      { icon: 'belt', en: 'Check the belt: not cracked, not too tight. It should press in about 1-2 cm.', sw: 'Kagua mkanda: usiwe na nyufa wala kukazwa sana. Ukibonyeza uingie sm 1-2 hivi.' },
      { icon: 'oil', en: 'Oil every oil point (1-2 drops). Industrial: check the oil tank level.', sw: 'Weka mafuta kila sehemu ya mafuta (tone 1-2). Kiwanda: kagua kiwango cha mafuta kwenye tangi.' },
      { icon: 'screw', en: 'Grinding from a clutch motor usually means worn lining or bearings. Call a technician, or fit a quieter servo motor.', sw: 'Kusaga kutoka mota ya clutch mara nyingi ni lining au bearing zilizochakaa. Mwite fundi, au weka mota ya servo isiyo na kelele.' },
    ],
  },
  {
    id: 'F09', code: 'machine_jammed', icon: 'wheel', machines: ALL, severity: 3, minutes: 20,
    en: { name: 'Machine jammed', short: 'Handwheel will not turn' },
    sw: { name: 'Mashine imekwama', short: 'Gurudumu halizunguki' },
    signals: [{ c: 'jam', w: 3 }, { c: 'wheel', w: 2 }],
    parts: ['P11', 'P03'],
    steps: [
      { icon: 'power', en: 'Unplug. Never force the handwheel.', sw: 'Chomoa umeme. Usilazimishe gurudumu.' },
      { icon: 'hook', en: 'Remove the bobbin and case. Pull trapped thread out of the hook area with tweezers.', sw: 'Toa bobini na kasha lake. Ondoa uzi uliokwama eneo la hook kwa koleo ndogo.' },
      { icon: 'wheel', en: 'Gently rock the handwheel towards you (never backwards) until it turns freely.', sw: 'Tikisa gurudumu taratibu kuelekea kwako (kamwe si nyuma) hadi lizunguke huru.' },
      { icon: 'oil', en: 'Oil the hook and moving parts, then run slowly on scrap fabric.', sw: 'Weka mafuta kwenye hook na sehemu zinazosogea, kisha endesha polepole kwenye kipande cha kitambaa.' },
    ],
  },
  {
    id: 'F10', code: 'oil_stains', icon: 'oil', machines: ALL, severity: 1, minutes: 10,
    en: { name: 'Oil leaks or stains fabric', short: 'Dirty marks on the work' },
    sw: { name: 'Mafuta yanavuja / madoa', short: 'Madoa ya mafuta kwenye kazi' },
    signals: [{ c: 'oil', w: 3 }, { c: 'leak', w: 2 }],
    parts: ['P11'],
    steps: [
      { icon: 'oil', en: 'Wipe off extra oil. Use only 1-2 drops per oil point.', sw: 'Futa mafuta ya ziada. Tumia tone 1-2 tu kwa kila sehemu.' },
      { icon: 'oil', en: 'Industrial: make sure the oil tank is not above the HIGH mark.', sw: 'Kiwanda: hakikisha mafuta kwenye tangi hayapiti alama ya HIGH.' },
      { icon: 'fabric', en: 'After oiling, sew 20-30 cm on scrap fabric before real work.', sw: 'Baada ya kuweka mafuta, shona sm 20-30 kwenye kipande cha kitambaa kabla ya kazi halisi.' },
      { icon: 'screw', en: 'Oil dripping from the needle bar means a worn seal or wick. Call a technician.', sw: 'Mafuta yakidondoka kutoka fimbo ya sindano ni sili au utambi uliochakaa. Mwite fundi.' },
    ],
  },
  {
    id: 'F11', code: 'thread_fraying', icon: 'thread', machines: ALL, severity: 1, minutes: 10,
    en: { name: 'Thread frays or shreds', short: 'Fuzzy, shredded thread' },
    sw: { name: 'Uzi unatifuka', short: 'Uzi unachanika nyuzinyuzi' },
    signals: [{ c: 'thread', w: 2 }, { c: 'fray', w: 3 }],
    parts: ['P01', 'P02', 'P12'],
    steps: [
      { icon: 'needle', en: 'Fit a new needle. Thick thread needs a bigger needle eye.', sw: 'Weka sindano mpya. Uzi mnene unahitaji tundu kubwa la sindano.' },
      { icon: 'thread', en: 'Check the thread path for rough guides that catch the thread.', sw: 'Kagua njia ya uzi kama kuna vishikio vikali vinavyokwaruza uzi.' },
      { icon: 'check', en: 'Use better thread. Old or dry thread shreds.', sw: 'Tumia uzi bora. Uzi wa zamani au mkavu hutifuka.' },
      { icon: 'tension', en: 'Loosen the top tension slightly.', sw: 'Legeza mkazo wa juu kidogo.' },
    ],
  },
  {
    id: 'F12', code: 'uneven_stitch_length', icon: 'feed', machines: ALL, severity: 1, minutes: 15,
    en: { name: 'Stitches uneven in length', short: 'Some long, some short' },
    sw: { name: 'Urefu wa mishono haulingani', short: 'Mingine mirefu, mingine mifupi' },
    signals: [{ c: 'stitch', w: 2 }, { c: 'uneven', w: 3 }],
    parts: ['P07', 'P08'],
    steps: [
      { icon: 'fabric', en: 'Let the machine move the fabric. Do not pull or hold it back.', sw: 'Acha mashine isogeze kitambaa. Usivute wala kukizuia.' },
      { icon: 'screw', en: 'Set presser foot pressure to suit the fabric.', sw: 'Weka shinikizo la kibonyezo kulingana na kitambaa.' },
      { icon: 'clean', en: 'Clean lint from the feed dogs.', sw: 'Safisha vumbi kwenye meno ya kusogeza.' },
      { icon: 'feed', en: 'Still uneven? Worn feed dogs or a loose stitch regulator. Call a technician.', sw: 'Bado hailingani? Meno yamechakaa au kidhibiti cha mshono kimelegea. Mwite fundi.' },
    ],
  },
  {
    id: 'F13', code: 'motor_runs_needle_still', icon: 'belt', machines: ALL, severity: 3, minutes: 20,
    en: { name: 'Motor runs, needle does not move', short: 'Belt or clutch slipping' },
    sw: { name: 'Mota inazunguka, sindano haisogei', short: 'Mkanda au clutch inateleza' },
    signals: [{ c: 'motor', w: 2 }, { c: 'runs', w: 2 }, { c: 'belt', w: 3 }, { c: 'nomove', w: 2 }, { c: 'slip', w: 2 }, { c: 'needle', w: 1 }],
    parts: ['P09', 'P15'],
    steps: [
      { icon: 'power', en: 'Unplug first.', sw: 'Chomoa umeme kwanza.' },
      { icon: 'belt', en: 'Check the belt. Off, loose or broken? Refit or replace it.', sw: 'Kagua mkanda. Umetoka, umelegea au umekatika? Urudishe au ubadilishe.' },
      { icon: 'wheel', en: 'Home machine: the small knob in the handwheel may be loose (bobbin-winding mode). Tighten it.', sw: 'Nyumbani: kifundo kidogo ndani ya gurudumu kinaweza kuwa kimelegea (hali ya kujaza bobini). Kikaze.' },
      { icon: 'screw', en: 'Clutch motor: a worn clutch lining slips. Replace the lining or upgrade to a servo motor.', sw: 'Mota ya clutch: lining iliyochakaa huteleza. Badilisha lining au weka mota ya servo.' },
    ],
  },
  {
    id: 'F14', code: 'bobbin_winder', icon: 'bobbin', machines: ALL, severity: 1, minutes: 10,
    en: { name: 'Bobbin will not wind', short: 'Winder not filling bobbin' },
    sw: { name: 'Bobini haijazi', short: 'Kijazio hakijazi bobini' },
    signals: [{ c: 'bobbin', w: 2 }, { c: 'wind', w: 3 }],
    parts: ['P13', 'P04'],
    steps: [
      { icon: 'bobbin', en: 'Push the winder spindle fully across until it touches the stopper.', sw: 'Sukuma spindo ya kujazia hadi iguse kizuizi.' },
      { icon: 'wheel', en: 'Home machine: loosen the handwheel knob so the needle stays still while winding.', sw: 'Nyumbani: legeza kifundo cha gurudumu ili sindano isisogee unapojaza.' },
      { icon: 'belt', en: 'Check the rubber ring on the winder. Replace it if worn smooth.', sw: 'Kagua mpira wa kujazia. Ubadilishe kama umelainika.' },
      { icon: 'thread', en: 'Pass the thread through the winding tension disc so it winds tight and even.', sw: 'Pitisha uzi kwenye diski ya mkazo ya kujazia ili ujae kwa nguvu na sawasawa.' },
    ],
  },
  {
    id: 'F15', code: 'wont_start', icon: 'power', machines: POWERED, severity: 3, minutes: 20,
    en: { name: 'Machine will not start', short: 'No power, motor dead' },
    sw: { name: 'Mashine haiwaki', short: 'Hakuna umeme, mota imekufa' },
    signals: [{ c: 'nostart', w: 3 }, { c: 'power', w: 2 }, { c: 'motor', w: 1 }],
    parts: ['P10', 'P14'],
    steps: [
      { icon: 'power', en: 'Check the socket has power (try a phone charger) and the switch is ON.', sw: 'Hakikisha soketi ina umeme (jaribu chaja ya simu) na swichi iko ON.' },
      { icon: 'power', en: 'Look at the plug, cable and fuse for damage or a burning smell.', sw: 'Kagua plagi, waya na fyuzi kama zimeharibika au zina harufu ya kuungua.' },
      { icon: 'screw', en: 'Push the foot pedal cable firmly into the machine.', sw: 'Chomeka waya wa pedali kwa nguvu ndani ya mashine.' },
      { icon: 'belt', en: 'Motor hums but will not turn, or sparks? Worn carbon brushes or a burnt motor. Call a technician.', sw: 'Mota inavuma bila kuzunguka, au inatoa cheche? Kaboni zimeisha au mota imeungua. Mwite fundi.' },
    ],
  },
];
