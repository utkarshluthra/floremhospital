"""Static, crawlable pages for search engines and AI answer engines.

The main site is a single page with #/ routes, which Google does not index as
separate pages. This script writes real HTML pages for every service, the
doctors, insurance, visiting information and FAQs, each with its own title,
description, canonical URL, breadcrumbs, schema.org data and FAQ answers.

Run from design-source/build/:  python3 seo_pages.py
Writes into public/ (services/, doctors/, insurance/, contact/, faq/, llms.txt)
and public/seo-pages.json (read by the sitemap).
"""
import json, os, html, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'public')
SITE = 'https://www.floremhospital.com'
TODAY = datetime.date.today().isoformat()
PHONE, PHONE_INTL = '77103 06161', '+91-7710306161'
PAIN_WA = 'https://wa.me/917658033352?text=Hello%2C%20I%20would%20like%20to%20ask%20about%20pain%20treatment%20at%20Florem%20Hospital.'
ADDR = {'streetAddress': 'Majitha Road, Bypass Chowk, Rishi Vihar', 'addressLocality': 'Amritsar', 'addressRegion': 'Punjab', 'postalCode': '143001', 'addressCountry': 'IN'}
ADDR_TXT = 'Majitha Road, Bypass Chowk, Rishi Vihar, Amritsar, Punjab 143001'
MAP = 'https://www.google.com/maps/search/?api=1&query=Florem+Hospital+Majitha+Road+Amritsar'
H_ID = SITE + '/#hospital'
e = lambda s: html.escape(str(s), quote=True)

DOCTORS = [
    ('Dr. Gurpreet Singh Josan', 'Critical care', 'MBBS, MD, FCCS', 'Co-founder and Managing Director. Critical care specialist, formerly at DMC Ludhiana.', '/assets/img/a94660_35f24534ba944995acb718074da76419.webp', 'CriticalCare'),
    ('Dr. Ritu Josan', 'Paediatrics', 'MBBS, DCH, MD (Paediatrics)', 'Co-founder. Formerly consultant at IVY Hospital, Amritsar, and registrar at CMC and DMC Ludhiana.', '/assets/img/a94660_cd0e6023bfa84059be57a17739e4e937.webp', 'Pediatric'),
    ('Dr. Swarnima Singh', 'Obstetrics and Gynaecology', 'MD (Obstetrics and Gynaecology)', 'Consultant gynaecologist.', None, 'Obstetric'),
    ('Dr. Roopsi Saluja', 'Obstetrics and Gynaecology', 'DNB (Obstetrics and Gynaecology)', 'Senior consultant gynaecologist.', None, 'Gynecologic'),
    ('Dr. Sourabh Sharma', 'Neonatology', 'MD, DM (Neonatology)', 'Consultant neonatologist.', None, 'Pediatric'),
    ('Dr. Nahim', 'Neonatology', 'MD, DM (Neonatology)', 'Consultant neonatologist.', None, 'Pediatric'),
    ('Dr. Amritpal Singh', 'Internal medicine', 'MD (Medicine)', 'Consultant in internal medicine.', None, 'PrimaryCare'),
    ('Dr. Vikalap Gupta', 'Urology', 'MS, MCh (Urology)', 'Consultant urologist.', None, 'Urologic'),
]
INSURERS_GOVT = ['CGHS', 'ECHS', 'ESIC', 'CAPF', 'Northern Railways', 'SGPC', 'Airport Authority of India']
INSURERS = ['Medi Assist TPA', 'Bajaj Allianz', 'Cholamandalam MS', 'HDFC ERGO', 'IFFCO Tokio', 'Liberty General', 'Niva Bupa (Max Bupa)', 'National Insurance', 'The New India Assurance', 'The Oriental Insurance', 'Reliance General', 'United India Insurance', 'Aditya Birla Health', 'United Health Care Parekh', 'MD India', 'Paramount Health Services', 'E-Meditek', 'Heritage Health', 'Focus Health', 'Family Health Plan (FHPL)', 'Raksha Health', 'Vidal Health', 'Anyuta', 'East West Assist', 'Genins India', 'Alankit', 'Health India', 'Good Health', 'Vipul Medcorp', 'Park Mediclaim', 'Safeway', 'Anmol Medicare', 'Rothshield', 'Grand', 'Ericson TPA', 'Vision E-Medi Solution', 'Edelweiss', 'Kotak Mahindra', 'Tata AIG', 'Apollo Munich']

# --- services: slug, nav name, title, description, h1, lead, sections, treat list, faqs, related, specialty, img, doctors
SERVICES = [
 dict(slug='nicu', name='NICU (Level III)', spec='Neonatal', img='nicu-wide',
  title='Level III NICU in Amritsar | Newborn Intensive Care | Florem Hospital',
  desc='Level III NICU in Amritsar for premature, low birth weight and unwell newborns. Neonatologists on site 24×7, on the same floor as the labour room.',
  h1='Newborn intensive care (NICU), Level III',
  lead='Florem Hospital on Majitha Road, Amritsar, has a Level III newborn intensive care unit (NICU). It cares for babies born early, small or unwell, with neonatologists and paediatric cover on site 24 hours a day, on the same floor as the labour room.',
  sections=[('Who the NICU is for', 'Babies who are born before 37 weeks, weigh less than expected, have breathing difficulty, jaundice that needs treatment, low blood sugar, infections, or any condition that needs close watching after birth. Babies born elsewhere can also be admitted.'),
            ('What the unit offers', 'Every cot has continuous monitoring of heart rate, oxygen, breathing and temperature, and is in view of a nurse. The unit offers bedside echocardiography, cranial Doppler, chest ultrasound, therapeutic cooling for birth asphyxia, EEG, phototherapy, and BERA and OAE newborn hearing tests.'),
            ('Why "same floor" matters', 'Because the NICU is next to the labour room, a baby who needs help is with the neonatal team in moments, with no ambulance transfer and no separation from the mother across the city.'),
            ('Accreditation', 'The NICU is a Level III unit. The hospital is NABH accredited.')],
  treat=['Prematurity and low birth weight', 'Breathing difficulty and ventilation', 'Newborn jaundice (phototherapy)', 'Birth asphyxia (therapeutic cooling)', 'Neonatal infections', 'Newborn hearing screening (OAE, BERA)'],
  faqs=[('What is a Level III NICU?', 'A Level III NICU is a newborn intensive care unit for premature, very small and seriously unwell babies who need continuous monitoring, oxygen and breathing support, well beyond the basic care a regular nursery gives.'),
        ('Can babies born at another hospital be admitted?', 'Yes. Call the emergency number, 77103 06161, and the team will guide you on bringing the baby in safely.'),
        ('Can parents stay with their baby?', 'Parents can visit and are encouraged to touch, feed and hold their baby when it is safe. The nurses will explain the visiting routine for your baby.'),
        ('Is NICU treatment cashless?', 'Florem is empanelled with more than 40 insurers, TPAs and schemes including CGHS, ECHS and ESIC. The insurance desk handles cashless approval where your policy allows it.')],
  related=['maternity', 'paediatrics', 'icu-critical-care'], docs=['Dr. Sourabh Sharma', 'Dr. Nahim', 'Dr. Ritu Josan']),
 dict(slug='maternity', name='Pregnancy and delivery', spec='Obstetric', img='deluxe-suite',
  title='Maternity Hospital in Amritsar | Normal and Painless Delivery',
  desc='Pregnancy care and delivery in Amritsar: antenatal visits, high-risk pregnancy, normal, painless and caesarean delivery, with a Level III NICU on the same floor.',
  h1='Pregnancy care and delivery',
  lead='Florem Hospital looks after mothers from the first scan to the weeks after birth. Normal, painless (epidural) and caesarean deliveries are done with anaesthesia specialists in the hospital and a Level III NICU on the same floor as the labour room.',
  sections=[('Antenatal care', 'Regular visits with an obstetrician, scans in the same building, blood tests at the on-site lab and a plan for your visits through all three trimesters. High-risk pregnancies, such as those with high blood pressure, diabetes, twins or a previous caesarean, are followed more closely.'),
            ('Delivery', 'The labour room is open 24 hours. Painless delivery with an epidural is available, and caesarean sections are done in the hospital\'s own operating theatre with anaesthesia specialists. If your baby needs help after birth, the neonatal team is next door.'),
            ('After the birth', 'Postnatal checks, breastfeeding support and newborn care advice before you go home, and follow-up visits for mother and baby.'),
            ('Rooms', 'Private rooms and family suites are available for recovery after delivery.')],
  treat=['Antenatal visits and scans', 'High-risk pregnancy care', 'Normal delivery', 'Painless delivery (epidural)', 'Caesarean section', 'Postnatal and breastfeeding support'],
  faqs=[('Does Florem offer painless delivery?', 'Yes. Painless delivery with an epidural is available, given by the hospital\'s anaesthesia specialists. Your doctor will discuss whether it suits you.'),
        ('What happens if my baby needs intensive care?', 'The Level III NICU is on the same floor as the labour room, so the neonatal team can take over in moments, without transferring your baby to another hospital.'),
        ('When should I go to the hospital in pregnancy?', 'Come in or call 77103 06161 straight away for bleeding, leaking fluid, severe headache or blurred vision, reduced baby movements, fits, or regular painful contractions. The labour room is open 24 hours.'),
        ('Is delivery covered by insurance?', 'Many policies and schemes, including CGHS, ECHS and ESIC, cover delivery. The insurance desk checks your policy and arranges cashless approval where possible.')],
  related=['nicu', 'gynaecology', 'paediatrics'], docs=['Dr. Swarnima Singh', 'Dr. Roopsi Saluja']),
 dict(slug='gynaecology', name='Gynaecology', spec='Gynecologic', img='private-room',
  title='Gynaecologist in Amritsar | PCOS, Fibroids | Florem Hospital',
  desc='Gynaecology at Florem Hospital, Amritsar: periods, PCOS, fibroids, infections, menopause, infertility consultation and laparoscopic surgery, with women consultants.',
  h1='Gynaecology',
  lead='Florem\'s gynaecologists see women for period problems, PCOS, fibroids, infections, menopause and fertility concerns, in private consultations without rush. Where surgery is needed, keyhole (laparoscopic) operations are done in the hospital\'s own theatre.',
  sections=[('Common reasons to visit', 'Heavy, painful or irregular periods, PCOS or PCOD, fibroids and ovarian cysts, white discharge and infections, pain in the lower abdomen, menopause symptoms, and trouble conceiving.'),
            ('Tests on site', 'Ultrasound, blood tests and hormone tests are done in the same building, so most problems can be assessed in one or two visits.'),
            ('Surgery', 'Laparoscopic (keyhole) surgery for conditions such as cysts and fibroids where suitable, with anaesthesia specialists and post-operative care in the hospital.')],
  treat=['Menstrual disorders', 'PCOS and hormone care', 'Fibroids and ovarian cysts', 'Infections and discharge', 'Menopause care', 'Infertility consultation', 'Laparoscopic surgery'],
  faqs=[('Are there women gynaecologists at Florem?', 'Yes. Dr. Swarnima Singh (MD, Obstetrics and Gynaecology) and Dr. Roopsi Saluja (DNB, Obstetrics and Gynaecology) are consultant gynaecologists at Florem.'),
        ('When should I see a gynaecologist for irregular periods?', 'See a gynaecologist if your periods are often more than 35 days apart, very heavy, very painful, or if you have bleeding between periods or after menopause.'),
        ('Do you treat PCOS?', 'Yes. PCOS is assessed with a history, ultrasound and blood tests, and treated with lifestyle advice and medicines suited to your symptoms and plans for pregnancy.')],
  related=['maternity', 'laparoscopic-surgery'], docs=['Dr. Swarnima Singh', 'Dr. Roopsi Saluja']),
 dict(slug='paediatrics', name='Paediatrics', spec='Pediatric', img='paediatric-care',
  title='Child Specialist in Amritsar | Paediatrician | Florem Hospital',
  desc='Paediatrics at Florem Hospital, Amritsar: fever, cough, stomach problems, growth checks and vaccinations from newborns to teenagers, with paediatric cover 24×7.',
  h1='Paediatrics (child care)',
  lead='Florem\'s paediatricians care for children from the first week of life to the teenage years: fevers, coughs, stomach upsets, asthma and allergies, growth and development checks, and vaccinations. Paediatric cover is available in the hospital 24 hours a day.',
  sections=[('When to bring your child in', 'Fever that won\'t settle, a cough or fast breathing, vomiting or loose motions with signs of dehydration, rashes, poor feeding, or any worry about growth and development.'),
            ('Vaccinations and check-ups', 'Routine vaccinations on the national schedule and optional vaccines, along with growth and development checks at each visit.'),
            ('If your child needs admission', 'Children who need closer care are admitted under the paediatric team, with intensive care available in the hospital.')],
  treat=['Fever and infections', 'Cough, asthma and allergies', 'Stomach upsets and dehydration', 'Vaccinations', 'Growth and development checks', 'Paediatric intensive care'],
  faqs=[('When is a fever in a child an emergency?', 'Come to emergency or call 77103 06161 straight away if a baby under 3 months has any fever, or if a child of any age has a fever with fits, difficulty breathing, drowsiness, a rash that does not fade when pressed, or signs of dehydration.'),
        ('Do you give vaccinations?', 'Yes. Routine and optional childhood vaccinations are given at the hospital. Bring your child\'s vaccination card to each visit.'),
        ('Is there a children\'s doctor at night?', 'Yes. Paediatric and neonatal cover is available in the hospital 24 hours a day, and emergency is always open.')],
  related=['nicu', 'emergency'], docs=['Dr. Ritu Josan']),
 dict(slug='icu-critical-care', name='ICU and critical care', spec='CriticalCare', img='icu-bay',
  title='ICU in Amritsar | Critical Care with Ventilator Support | Florem Hospital',
  desc='Intensive care at Florem Hospital, Amritsar: continuously monitored ICU beds, ventilator support, trauma and post-surgical care, led by a critical care specialist, 24×7.',
  h1='ICU and critical care',
  lead='Florem\'s intensive care unit watches heart, breathing and oxygen continuously, with nurses at every bedside and ventilator support for adults and children. It is led by Dr. Gurpreet Singh Josan (MBBS, MD, FCCS), a critical care specialist, and sits in the same building as the emergency room and operating theatres.',
  sections=[('Who needs the ICU', 'Patients with serious infections, breathing or heart problems, after major surgery or an accident, or when a long-term illness suddenly gets worse.'),
            ('What the unit offers', 'Continuous monitoring at every bed, ventilator support, infusion pumps, and specialists in medicine, surgery, neurology, nephrology and gastroenterology working with the ICU team.'),
            ('For families', 'The team gives regular updates to one main family contact. Our Health Guides has a guide for families with someone in the ICU.')],
  treat=['Ventilator support', 'Sepsis and severe infections', 'Breathing and heart emergencies', 'Trauma care', 'Post-surgical intensive care'],
  faqs=[('Does Florem have a ventilator ICU?', 'Yes. The intensive care unit has ventilator support for adults and children, with continuous monitoring at every bed.'),
        ('Who looks after patients in the ICU?', 'The ICU is led by Dr. Gurpreet Singh Josan, a critical care specialist (MBBS, MD, FCCS), with nurses at the bedside around the clock and other specialists as needed.'),
        ('Is ICU treatment cashless?', 'Florem is empanelled with more than 40 insurers, TPAs and schemes, including CGHS, ECHS, ESIC and CAPF. The insurance desk arranges cashless approval where the policy allows.')],
  related=['emergency', 'laparoscopic-surgery', 'internal-medicine'], docs=['Dr. Gurpreet Singh Josan']),
 dict(slug='emergency', name='24×7 emergency', spec='Emergency', img='reception',
  title='24 Hour Emergency Hospital in Amritsar | Florem Hospital, Majitha Road',
  desc='24×7 emergency at Florem Hospital, Majitha Road, Amritsar, with the ICU, operating theatres, labour room and NICU in the same building. Call 77103 06161.',
  h1='24×7 emergency',
  lead='Florem Hospital\'s emergency is open 24 hours a day, every day, on Majitha Road at Bypass Chowk, Amritsar. The ICU, operating theatres, labour room and NICU are in the same building, so patients who need more care don\'t have to be moved across the city. Emergency number: 77103 06161.',
  sections=[('What we handle', 'Accidents and injuries, chest pain and breathlessness, high fever, seizures, stroke warning signs, severe abdominal pain, pregnancy emergencies, and sick newborns and children.'),
            ('Before you arrive', 'Call 77103 06161 so the team can prepare. Bring any previous reports and the list of medicines the patient takes. For life-threatening emergencies you can also call 108 for an ambulance.')],
  treat=['Accidents and trauma', 'Chest pain and breathlessness', 'Stroke warning signs', 'Pregnancy emergencies', 'Sick newborns and children', 'Severe pain and infections'],
  faqs=[('Is Florem Hospital emergency open at night?', 'Yes. Emergency, the labour room, the NICU and the ICU are open 24 hours a day, every day.'),
        ('What is the phone number for Florem Hospital?', 'Call 77103 06161 for emergencies, appointments and all enquiries, 24 hours a day.'),
        ('Where is Florem Hospital?', 'Majitha Road, Bypass Chowk, Rishi Vihar, Amritsar, Punjab 143001.')],
  related=['icu-critical-care', 'paediatrics', 'maternity'], docs=['Dr. Gurpreet Singh Josan']),
 dict(slug='laparoscopic-surgery', name='Keyhole surgery', spec='Surgical', img='recovery-room',
  title='Laparoscopic (Keyhole) Surgery in Amritsar | Florem Hospital',
  desc='Keyhole surgery at Florem Hospital, Amritsar: smaller cuts, less pain and faster recovery for gallbladder, hernia, appendix and gynaecological operations where suitable.',
  h1='Laparoscopic (keyhole) surgery',
  lead='Wherever it is safe, Florem\'s surgeons operate through small openings using a camera, instead of one large cut. This usually means less pain, a smaller scar and a quicker return home. Every operation has an anaesthesia specialist, and the ICU is in the same building.',
  sections=[('Common keyhole operations', 'Gallbladder removal, hernia repair, appendix removal, and gynaecological operations such as removal of ovarian cysts, where your surgeon finds keyhole surgery suitable.'),
            ('Recovery', 'Many patients walk the same or next day and go home sooner than after open surgery. Your surgeon will explain what to expect for your operation.')],
  treat=['Gallbladder (cholecystectomy)', 'Hernia repair', 'Appendix removal', 'Gynaecological laparoscopy'],
  faqs=[('Is keyhole surgery better than open surgery?', 'For many operations it means less pain, a smaller scar and a faster recovery. It is not suitable for everyone; your surgeon decides based on your condition and safety.'),
        ('How long is the hospital stay after keyhole surgery?', 'It depends on the operation. Many patients go home within one to two days. Your surgeon will give you an estimate before the operation.')],
  related=['gynaecology', 'icu-critical-care', 'pain-medicine'], docs=[]),
 dict(slug='urology-kidney-stones', name='Urology and kidney stones', spec='Urologic', img='observation-room',
  title='Urologist in Amritsar | Kidney Stone Treatment | Florem Hospital',
  desc='Urology and kidney care at Florem Hospital, Amritsar: kidney and bladder stones, urinary infections, prostate and urinary problems, with Dr. Vikalap Gupta (MS, MCh Urology).',
  h1='Urology and kidney stones',
  lead='Florem treats kidney and bladder stones, urinary infections and other urinary problems. Urology care is led by Dr. Vikalap Gupta (MS, MCh Urology), with scans and tests in the same building.',
  sections=[('Symptoms to get checked', 'Severe pain in the side or back that comes in waves, blood in the urine, burning or frequent urination, difficulty passing urine, or repeated urinary infections.'),
            ('Treatment', 'Small stones often pass with medicines and fluids. Larger stones or those causing blockage may need a procedure; the urologist will explain the options after scans.')],
  treat=['Kidney stones', 'Bladder stones', 'Urinary tract infections', 'Difficulty passing urine', 'Blood in urine'],
  faqs=[('What is the treatment for kidney stones?', 'Small stones often pass on their own with fluids and pain medicines. Larger stones, or stones causing blockage or infection, may need a procedure to break or remove them. A urologist decides after a scan.'),
        ('When is kidney stone pain an emergency?', 'Come to emergency or call 77103 06161 for severe pain that does not settle with painkillers, pain with fever or shivering, vomiting, or if you cannot pass urine.')],
  related=['emergency', 'internal-medicine'], docs=['Dr. Vikalap Gupta']),
 dict(slug='pain-medicine', name='Interventional pain medicine', spec='Anesthesia', img='private-room-2',
  title='Interventional Pain Medicine in Amritsar | Florem Hospital',
  desc='Department of Interventional Pain Medicine, Florem Hospital, Amritsar: X-ray guided nerve blocks, epidural and facet injections, RF ablation for spine and knee, slipped disc and sciatica.',
  h1='Department of Interventional Pain Medicine',
  lead='Florem\'s Department of Interventional Pain Medicine treats back, neck, joint and nerve pain that hasn\'t settled with usual treatment, using precise, image-guided procedures as well as medicines. For pain enquiries, message the department on WhatsApp at 76580 33352.',
  sections=[('What we treat', 'Slipped disc, sciatica, long-standing back and neck pain, knee arthritis pain, nerve pain, and pain after surgery.'),
            ('Procedures', 'X-ray guided nerve blocks, epidural injections, facet joint injections, medial branch blocks, and radiofrequency (RF) ablation for the spine and the knee. These target the exact source of pain, usually as day-care procedures.'),
            ('How it works', 'A full assessment first, then a plan that combines medicines, physiotherapy advice and, where suitable, a targeted procedure.')],
  treat=['X-ray guided nerve blocks', 'Epidural injections', 'Facet joint injections', 'Medial branch block', 'RF ablation for the spine', 'RF ablation for the knee', 'Slipped disc', 'Sciatica', 'Knee arthritis pain'],
  faqs=[('What is interventional pain medicine?', 'Interventional pain medicine treats long-lasting pain with precise procedures, such as X-ray guided nerve blocks, epidural and facet injections and radiofrequency ablation, aimed at the exact nerve or joint causing the pain.'),
        ('What is RF ablation?', 'Radiofrequency (RF) ablation uses gentle heat on the small nerves that carry pain from a spinal joint or the knee, so the pain signal is reduced for months. It is done under X-ray guidance, usually as a day-care procedure.'),
        ('Can a slipped disc or sciatica be treated without surgery?', 'Many people with a slipped disc or sciatica improve with medicines, physiotherapy and, where needed, an X-ray guided epidural injection, without surgery. The pain specialist will advise after examining you and your scans.'),
        ('How do I contact the pain department?', 'Send a WhatsApp message to 76580 33352 for pain enquiries, or call 77103 06161 to book a consultation.')],
  related=['laparoscopic-surgery', 'icu-critical-care'], docs=['Dr. Gurpreet Singh Josan']),
 dict(slug='internal-medicine', name='General medicine', spec='PrimaryCare', img='ward-beds',
  title='General Physician in Amritsar | Diabetes, BP, Fever | Florem Hospital',
  desc='General and internal medicine at Florem Hospital, Amritsar: fever, diabetes, blood pressure, thyroid and infections, with lab and pharmacy on site. Dr. Amritpal Singh, MD.',
  h1='General and internal medicine',
  lead='Florem\'s physicians treat fever and infections, diabetes, blood pressure, thyroid problems and everyday illness, with the lab and pharmacy in the same building. Internal medicine is led by Dr. Amritpal Singh (MD, Medicine).',
  sections=[('Common reasons to visit', 'Fever, cough and infections, high sugar, high blood pressure, thyroid problems, tiredness, stomach and liver complaints, and health check-ups.'),
            ('When admission is needed', 'Patients who need closer care are admitted to the ward or, if needed, the ICU, with specialists in neurology, nephrology and gastroenterology available.')],
  treat=['Fever and infections', 'Diabetes', 'High blood pressure', 'Thyroid disorders', 'Health check-ups'],
  faqs=[('Do you have a general physician at Florem?', 'Yes. Dr. Amritpal Singh (MD, Medicine) is the consultant in internal medicine. Clinics run 9 am to 5 pm, Monday to Friday.'),
        ('Is there a lab and pharmacy in the hospital?', 'Yes. The laboratory and pharmacy are on site, so tests and medicines are available in one visit.')],
  related=['icu-critical-care', 'emergency', 'urology-kidney-stones'], docs=['Dr. Amritpal Singh']),
]
SVC = {s['slug']: s for s in SERVICES}

HEALTH_LIB = '/#/blog'
CSS = """
:root{--rose:#EE0D87;--rose-d:#C2096E;--plum:#1B0F45;--ink:#19123A;--muted:#5B5473;--mist:#F2EDF9;--line:#E2DBEF}
*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:#FBF9FE;line-height:1.6;font-size:17px}
a{color:var(--rose-d)}img{max-width:100%;display:block}.wrap{width:min(1080px,92vw);margin:0 auto}
header.top{background:var(--plum);color:#fff}header.top .wrap{display:flex;align-items:center;gap:16px;padding:12px 0;flex-wrap:wrap}
.logo{background:#fff;border-radius:12px;padding:6px 10px;display:flex}.logo img{height:38px;width:auto}
header nav{display:flex;gap:16px;flex-wrap:wrap;margin-left:auto;font-size:15px}header nav a{color:#fff;text-decoration:none;opacity:.88}
.btn{display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border-radius:999px;background:var(--rose-d);color:#fff;text-decoration:none;font-weight:600}
.btn.wa{background:#1A7F43}.btn.alt{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}
.crumbs{font-size:14px;color:var(--muted);padding:18px 0 0}.crumbs a{color:var(--muted)}
.hero{padding:22px 0 34px;display:grid;grid-template-columns:1.2fr .8fr;gap:34px;align-items:center}
h1{font-size:clamp(30px,4.4vw,48px);line-height:1.1;letter-spacing:-.02em;margin-bottom:14px}
.lead{font-size:19px;color:#2C2546}.ctas{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}
.hero img{border-radius:20px;aspect-ratio:4/3;object-fit:cover;width:100%}
main section{padding:26px 0;border-top:1px solid var(--line)}h2{font-size:clamp(22px,2.6vw,30px);letter-spacing:-.01em;margin-bottom:10px}
h3{font-size:19px;margin:14px 0 4px}p{max-width:72ch}ul.tags{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin-top:8px}
ul.tags li{background:var(--mist);border-radius:999px;padding:6px 13px;font-size:15px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;margin-top:12px}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px;text-decoration:none;color:var(--ink);display:block}
.card b{display:block;font-size:17px}.card small{color:var(--muted);font-size:14px}.card p{font-size:15px;color:var(--muted);margin-top:6px}
.doc{display:flex;gap:14px;align-items:flex-start}.doc img,.doc .mono{width:72px;height:72px;border-radius:14px;object-fit:cover;flex:none;background:var(--mist);display:grid;place-items:center;font-weight:700;color:var(--rose-d)}
details{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-top:10px}summary{font-weight:600;cursor:pointer}details p{margin-top:8px}
.facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-top:10px}.facts div{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px}
.facts b{display:block;font-size:20px}.facts small{color:var(--muted)}
.cta{background:var(--plum);color:#fff;border-radius:22px;padding:26px;margin:30px 0;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
.cta p{color:#E7E1F7}.note{font-size:14px;color:var(--muted);margin-top:14px}
footer{background:#120A33;color:#CFC8E8;padding:30px 0;margin-top:30px;font-size:15px}footer a{color:#fff}footer .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:20px}
footer .fh{color:#fff;margin-bottom:6px;font-weight:700}footer ul{list-style:none;display:grid;gap:4px}
@media(max-width:760px){.hero{grid-template-columns:1fr}header nav{display:none}}
"""


def ld(o):
    return '<script type="application/ld+json">' + json.dumps(o, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def hospital_ref():
    return {'@type': 'Hospital', '@id': H_ID, 'name': 'Florem Hospital', 'url': SITE + '/', 'telephone': PHONE_INTL, 'address': {'@type': 'PostalAddress', **ADDR}}


def crumbs_ld(items):
    return {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + u} for i, (n, u) in enumerate(items)]}


def faq_ld(faqs):
    return {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faqs]}


def faq_html(faqs, title='Questions people ask'):
    return f'<section id="faq"><h2>{e(title)}</h2>' + ''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in faqs) + '</section>'


def page(path, title, desc, body, crumbs, graph, img='/og-florem.jpg'):
    if len(title) > 65: title = title.replace(' | Florem Hospital', ' | Florem')
    url = SITE + path
    graph = graph + [crumbs_ld(crumbs)]
    nav = ''.join(f'<a href="{u}">{n}</a>' for n, u in [('Services', '/services/'), ('Doctors', '/doctors/'), ('Insurance', '/insurance/'), ('Visit', '/contact/'), ('Health Guides', HEALTH_LIB), ('Careers', '/careers')])
    cr = ' › '.join((f'<a href="{u}">{e(n)}</a>' if i < len(crumbs) - 1 else f'<span aria-current="page">{e(n)}</span>') for i, (n, u) in enumerate(crumbs))
    svc_links = ''.join(f'<li><a href="/services/{s["slug"]}/">{e(s["name"])}</a></li>' for s in SERVICES)
    og_img = img if img.startswith('http') else SITE + img
    return f'''<!DOCTYPE html>
<html lang="en-IN">
<head>
<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){{w[l]=w[l]||[];w[l].push({{'gtm.start':
new Date().getTime(),event:'gtm.js'}});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
}})(window,document,'script','dataLayer','GTM-N644Q7TR');</script>
<!-- End Google Tag Manager -->
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="Florem Hospital"><meta property="og:locale" content="en_IN">
<meta property="og:url" content="{url}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{og_img}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#1B0F45">
<style>{CSS}</style>
{ld({"@context": "https://schema.org", "@graph": graph})}
<script src="/site-config.js" defer></script>
<script src="/site-media.js" defer></script>
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-N644Q7TR"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->
<header class="top"><div class="wrap"><a class="logo" href="/" aria-label="Florem Hospital home"><img src="/assets/img/florem-logo.webp" alt="Florem Hospital" width="116" height="38"></a>
<nav aria-label="Main">{nav}</nav><a class="btn" href="tel:+917710306161">Emergency {PHONE}</a></div></header>
<div class="wrap"><nav class="crumbs" aria-label="Breadcrumb">{cr}</nav></div>
<main class="wrap">
{body}
<div class="cta"><div><h2 style="color:#fff">Talk to Florem</h2><p>Emergency open 24×7. Clinics Monday to Friday, 9 am to 5 pm.</p></div>
<div class="ctas" style="margin:0"><a class="btn" href="tel:+917710306161">Call {PHONE}</a><a class="btn alt" style="color:#fff;box-shadow:inset 0 0 0 1.5px #fff" href="/#/book">Request a call back</a><a class="btn alt" style="color:#fff;box-shadow:inset 0 0 0 1.5px #fff" href="https://wa.me/917710306161" rel="noopener">WhatsApp</a></div></div>
<p class="note">Information on this page is general and is not a substitute for medical advice. Page updated {TODAY}.</p>
</main>
<footer><div class="wrap cols">
<div><p class="fh">Florem Hospital</p><p>{ADDR_TXT}</p><p><a href="tel:+917710306161">+91 {PHONE}</a></p><p><a href="mailto:floremhospital@gmail.com">floremhospital@gmail.com</a></p><p><a href="{MAP}" rel="noopener">Directions on Google Maps</a></p></div>
<div><p class="fh">Services</p><ul>{svc_links}</ul></div>
<div><p class="fh">Visit</p><ul><li><a href="/doctors/">Doctors</a></li><li><a href="/insurance/">Insurance and schemes</a></li><li><a href="/contact/">Timings and directions</a></li><li><a href="/faq/">Questions</a></li><li><a href="/careers">Careers</a></li><li><a href="/">Home</a></li></ul></div>
</div></footer>
</body></html>'''


def write(path, content):
    out = os.path.join(PUB, path.strip('/'), 'index.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w').write(content)


def doc_by_name(n):
    return next(d for d in DOCTORS if d[0] == n)


def doc_card(d):
    n, role, q, bio, photo, _ = d
    ini = ''.join(w[0] for w in n.replace('Dr. ', '').split()[:2]).upper()
    pic = f'<img src="{photo}" alt="{e(n)}" width="72" height="72" loading="lazy">' if photo else f'<span class="mono" aria-hidden="true">{ini}</span>'
    return f'<div class="card doc">{pic}<div><b>{e(n)}</b><small>{e(role)} · {e(q)}</small><p>{e(bio)}</p></div></div>'


def physician_ld(d):
    n, role, q, bio, photo, spec = d
    o = {'@type': 'Physician', 'name': n, 'description': f'{q}. {bio}', 'medicalSpecialty': spec, 'worksFor': {'@id': H_ID}, 'address': {'@type': 'PostalAddress', **ADDR}, 'telephone': PHONE_INTL}
    if photo: o['image'] = SITE + photo
    return o


pages = []

# --- service pages
for s in SERVICES:
    path = f'/services/{s["slug"]}/'
    img = f'/assets/media/img/{s["img"]}.webp'
    secs = ''.join(f'<h3>{e(h)}</h3><p>{e(t)}</p>' for h, t in s['sections'])
    docs = ''.join(doc_card(doc_by_name(n)) for n in s['docs'])
    rel = ''.join(f'<a class="card" href="/services/{r}/"><b>{e(SVC[r]["name"])}</b><p>{e(SVC[r]["desc"][:120])}…</p></a>' for r in s['related'])
    body = f'''<article>
<div class="hero"><div><h1>{e(s["h1"])} in Amritsar</h1><p class="lead">{e(s["lead"])}</p>
<div class="ctas"><a class="btn" href="tel:+917710306161">Call {PHONE}</a>{f'<a class="btn wa" href="{PAIN_WA}" rel="noopener">WhatsApp 76580 33352</a>' if s["slug"] == "pain-medicine" else ''}<a class="btn alt" href="/#/book">Book a visit</a></div></div>
<img data-slot="svc-{s["slug"]}" src="{img}" alt="{e(s["name"])} at Florem Hospital, Amritsar" width="720" height="540" fetchpriority="high"></div>
<section><h2>About {e(s["name"].lower() if s["slug"] not in ("nicu", "icu-critical-care") else s["name"])} at Florem</h2>{secs}</section>
<section><h2>Conditions and treatments</h2><ul class="tags">{"".join(f"<li>{e(t)}</li>" for t in s["treat"])}</ul></section>
{f'<section><h2>Doctors</h2><div class="grid">{docs}</div><p><a href="/doctors/">See all Florem doctors</a></p></section>' if docs else ''}
{faq_html(s["faqs"])}
<section><h2>Related care</h2><div class="grid">{rel}</div></section>
</article>'''
    graph = [hospital_ref(),
             {'@type': 'MedicalWebPage', '@id': SITE + path, 'url': SITE + path, 'name': s['title'], 'description': s['desc'], 'inLanguage': 'en-IN', 'lastReviewed': TODAY,
              'about': {'@type': 'MedicalSpecialty', 'name': s['name']}, 'audience': {'@type': 'Patient'}, 'publisher': {'@id': H_ID}, 'primaryImageOfPage': SITE + img,
              'specialty': s['spec']},
             {'@type': 'MedicalClinic', 'name': f'{s["name"]}, Florem Hospital', 'parentOrganization': {'@id': H_ID}, 'medicalSpecialty': s['spec'], 'address': {'@type': 'PostalAddress', **ADDR}, 'telephone': PHONE_INTL,
              'availableService': [{'@type': 'MedicalProcedure' if any(k in t.lower() for k in ('surgery', 'section', 'delivery', 'removal', 'repair', 'laparoscopy', 'cooling')) else 'MedicalTherapy', 'name': t} for t in s['treat']]},
             faq_ld(s['faqs'])] + [physician_ld(doc_by_name(n)) for n in s['docs']]
    write(path, page(path, s['title'], s['desc'], body, [('Home', '/'), ('Services', '/services/'), (s['name'], path)], graph, img))
    pages.append(path)

# --- services hub
cards = ''.join(f'<a class="card" href="/services/{s["slug"]}/"><b>{e(s["name"])}</b><p>{e(s["desc"])}</p></a>' for s in SERVICES)
body = f'''<h1>Services at Florem Hospital, Amritsar</h1><p class="lead">A multi-speciality hospital on Majitha Road for mothers, newborns, children and adults: a Level III NICU, 24×7 emergency and ICU, maternity, gynaecology, paediatrics, surgery, urology, pain medicine and general medicine. NABH accredited, cashless with 40+ insurers and schemes.</p>
<section><div class="grid">{cards}</div></section>
<section><h2>Also at Florem</h2><ul class="tags"><li>Neurology</li><li>Neurosurgery</li><li>Gastroenterology</li><li>Nephrology</li><li>Burn unit</li><li>Laboratory</li><li>Ultrasound and radiology</li><li>Pharmacy</li></ul></section>'''
graph = [hospital_ref(), {'@type': 'CollectionPage', 'url': SITE + '/services/', 'name': 'Services at Florem Hospital', 'hasPart': [{'@type': 'MedicalWebPage', 'url': f'{SITE}/services/{s["slug"]}/', 'name': s['name']} for s in SERVICES]}]
write('/services/', page('/services/', 'Hospital Services in Amritsar | NICU, Maternity, ICU | Florem', 'All services at Florem Hospital, Majitha Road, Amritsar: Level III NICU, maternity, gynaecology, paediatrics, 24×7 emergency and ICU, surgery, urology and pain medicine.', body, [('Home', '/'), ('Services', '/services/')], graph))
pages.insert(0, '/services/')

# --- doctors
body = f'''<h1>Doctors at Florem Hospital, Amritsar</h1><p class="lead">Florem was founded by Dr. Gurpreet Singh Josan, a critical care specialist, and Dr. Ritu Josan, a paediatrician. Today its panel includes gynaecologists, neonatologists, a physician and a urologist. Clinics run Monday to Friday, 9 am to 5 pm; call {PHONE} to confirm a doctor's timing.</p>
<section><div class="grid">{"".join(doc_card(d) for d in DOCTORS)}</div></section>
{faq_html([("How do I book an appointment with a Florem doctor?", f"Call {PHONE} or request a call back on the website. The desk will fix a time with the right doctor."), ("Which doctors are at Florem Hospital?", "; ".join(f"{d[0]} ({d[1]}, {d[2]})" for d in DOCTORS) + ".")])}'''
graph = [hospital_ref()] + [physician_ld(d) for d in DOCTORS] + [faq_ld([("Which doctors are at Florem Hospital?", "; ".join(f"{d[0]} ({d[1]}, {d[2]})" for d in DOCTORS) + ".")])]
write('/doctors/', page('/doctors/', 'Doctors at Florem Hospital, Amritsar | Specialists and Consultants', 'Meet the doctors at Florem Hospital, Amritsar: critical care, paediatrics, obstetrics and gynaecology, neonatology, internal medicine and urology.', body, [('Home', '/'), ('Doctors', '/doctors/')], graph))
pages.append('/doctors/')

# --- insurance
ins_faq = [('Is Florem Hospital cashless?', 'Yes. Florem Hospital is empanelled with more than 40 insurers, TPAs and government schemes, and its insurance desk arranges cashless approval where your policy allows.'),
           ('Does Florem accept CGHS, ECHS and ESIC?', 'Yes. Florem is empanelled with CGHS, ECHS, ESIC, CAPF, Northern Railways, SGPC and the Airport Authority of India.'),
           ('What should I bring for cashless treatment?', 'Bring your insurance card or scheme card, a photo ID such as Aadhaar, your policy number, and any referral letter your scheme needs. The desk will tell you if anything else is required.')]
body = f'''<h1>Cashless insurance and government schemes</h1><p class="lead">Florem Hospital, Amritsar, is empanelled with more than 40 insurers, TPAs and government schemes, including CGHS, ECHS, ESIC, CAPF, Northern Railways, SGPC and the Airport Authority of India. The insurance desk handles approvals so families can focus on getting better.</p>
<section><h2>Government and PSU schemes</h2><ul class="tags">{"".join(f"<li>{e(i)}</li>" for i in INSURERS_GOVT)}</ul></section>
<section><h2>Insurers and TPAs</h2><ul class="tags">{"".join(f"<li>{e(i)}</li>" for i in INSURERS)}</ul><p class="note">List from Florem's empanelment list. Check with the desk on {PHONE} for your specific policy.</p></section>
{faq_html(ins_faq)}'''
graph = [hospital_ref(), {'@type': 'WebPage', 'url': SITE + '/insurance/', 'name': 'Insurance and schemes at Florem Hospital'}, faq_ld(ins_faq)]
write('/insurance/', page('/insurance/', 'Cashless Hospital in Amritsar | CGHS, ECHS, ESIC | Florem', 'Florem Hospital, Amritsar, is cashless with CGHS, ECHS, ESIC, CAPF, SGPC, Northern Railways and 40+ insurers and TPAs. See the full list and what to bring.', body, [('Home', '/'), ('Insurance', '/insurance/')], graph))
pages.append('/insurance/')

# --- contact / visit
c_faq = [('What are Florem Hospital\'s timings?', 'Emergency, the labour room, NICU and ICU are open 24 hours, every day. Outpatient clinics, the lab and radiology run 9 am to 5 pm, Monday to Friday.'),
         ('Where is Florem Hospital in Amritsar?', f'{ADDR_TXT}.'),
         ('Is there parking?', 'Yes, mainly for two-wheelers. For cars, drop off at the entrance and staff will guide you.'),
         ('Are wheelchairs available?', 'Yes. Ask at the entrance and someone will bring one to you.')]
body = f'''<h1>Timings, address and directions</h1><p class="lead">Florem Hospital is on Majitha Road at Bypass Chowk, Rishi Vihar, Amritsar. Emergency is open 24×7.</p>
<section><div class="facts"><div><small>Address</small><b style="font-size:16px">{ADDR_TXT}</b></div><div><small>Emergency, 24×7</small><b><a href="tel:+917710306161">{PHONE}</a></b></div><div><small>Clinics, lab, radiology</small><b style="font-size:16px">Mon to Fri, 9 am to 5 pm</b></div></div>
<p style="margin-top:14px"><a class="btn" href="{MAP}" rel="noopener">Get directions on Google Maps</a></p></section>
{faq_html(c_faq)}'''
graph = [{'@type': 'Hospital', '@id': H_ID, 'name': 'Florem Hospital', 'url': SITE + '/', 'telephone': PHONE_INTL, 'email': 'floremhospital@gmail.com', 'address': {'@type': 'PostalAddress', **ADDR}, 'hasMap': MAP,
          'openingHoursSpecification': [{'@type': 'OpeningHoursSpecification', 'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], 'opens': '00:00', 'closes': '23:59'}],
          'department': [{'@type': 'MedicalClinic', 'name': 'Outpatient clinics', 'openingHoursSpecification': [{'@type': 'OpeningHoursSpecification', 'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], 'opens': '09:00', 'closes': '17:00'}]}]},
         {'@type': 'ContactPage', 'url': SITE + '/contact/', 'name': 'Contact Florem Hospital'}, faq_ld(c_faq)]
write('/contact/', page('/contact/', 'Florem Hospital Amritsar | Address, Timings and Phone', f'Florem Hospital, {ADDR_TXT}. Emergency 24×7 on {PHONE}. Clinics Monday to Friday, 9 am to 5 pm. Directions, parking and contact details.', body, [('Home', '/'), ('Visit', '/contact/')], graph))
pages.append('/contact/')

# --- FAQ hub (collects every FAQ)
all_faq = []
for s in SERVICES: all_faq += s['faqs']
all_faq += ins_faq + c_faq
seen, uniq = set(), []
for q, a in all_faq:
    if q not in seen: seen.add(q); uniq.append((q, a))
body = '<h1>Questions about Florem Hospital</h1><p class="lead">Short, direct answers about services, timings, insurance and what to expect. For anything urgent, call ' + PHONE + '.</p>' + faq_html(uniq, 'All questions')
write('/faq/', page('/faq/', 'Florem Hospital FAQs | Timings, Insurance, NICU, Delivery, Emergency', 'Answers to common questions about Florem Hospital, Amritsar: timings, emergency, insurance and cashless, NICU, delivery, doctors and directions.', body, [('Home', '/'), ('Questions', '/faq/')], [hospital_ref(), faq_ld(uniq)]))
pages.append('/faq/')

# --- llms.txt for AI answer engines
llms = f"""# Florem Hospital, Amritsar

> Multi-speciality hospital on Majitha Road, Amritsar, Punjab, India. Known for mother and child care with a Level III NICU, plus 24×7 emergency and ICU. NABH accredited (SHCO). Cashless with 40+ insurers and schemes including CGHS, ECHS, ESIC and CAPF.

Key facts:
- Address: {ADDR_TXT}
- Phone (emergency, appointments and all enquiries, 24×7): +91 {PHONE}; pain enquiries on WhatsApp: +91 76580 33352; email floremhospital@gmail.com
- Hours: emergency, labour room, NICU and ICU open 24 hours every day; outpatient clinics, lab and radiology Monday to Friday, 9 am to 5 pm
- Accreditation: NABH (Small Health Care Organisations), certificate SHCO-2021-0395, valid to 10 March 2028; NICU: Level III
- Founders: Dr. Gurpreet Singh Josan (critical care) and Dr. Ritu Josan (paediatrics)
- Doctors: {"; ".join(f"{d[0]}, {d[1]} ({d[2]})" for d in DOCTORS)}

## Services
{chr(10).join(f"- [{s['name']}]({SITE}/services/{s['slug']}/): {s['desc']}" for s in SERVICES)}

## Visit and insurance
- [Doctors]({SITE}/doctors/)
- [Insurance and schemes]({SITE}/insurance/)
- [Timings, address and directions]({SITE}/contact/)
- [Questions and answers]({SITE}/faq/)
- [Careers]({SITE}/careers)
- [Health Guides]({SITE}/#/blog): articles by Florem's care team; individual articles at {SITE}/blog/<slug>
"""
open(os.path.join(PUB, 'llms.txt'), 'w').write(llms)
json.dump({'updated': TODAY, 'pages': pages}, open(os.path.join(PUB, 'seo-pages.json'), 'w'), indent=1)
# add the service-page photos to the admin's Website media list
mp = os.path.join(PUB, 'site-media.json')
try:
    man = json.load(open(mp))
    man['slots'] = [x for x in man['slots'] if not x['key'].startswith('svc-')] + [
        {'key': f"svc-{s['slug']}", 'section': 'Service pages', 'area': 'services', 'kind': 'image', 'label': f"{s['name']} page photo", 'caption': '', 'src': f"/assets/media/img/{s['img']}.webp", 'poster': '', 'alt': f"{s['name']} at Florem Hospital, Amritsar", 'gallery': False} for s in SERVICES]
    json.dump(man, open(mp, 'w'), indent=1, ensure_ascii=False)
except FileNotFoundError:
    print('run build_site.py first to create site-media.json')
print(len(pages), 'pages written')
