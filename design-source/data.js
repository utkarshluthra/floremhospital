const WIX = (id, w, h) => (typeof IMG !== "undefined" && IMG[id.split("~")[0]]) || `https://static.wixstatic.com/media/${id}/v1/fill/w_${w},h_${h},al_c,q_80,enc_auto/${id}`;
const LOGO_URL = "data:image/png;base64,/*LOGO64*/"; // Florem logo supplied by Utkarsh
const LOGO_ALT = "https://static.wixstatic.com/shapes/a94660_f71a5a7370c84896b16f2ef524135289.svg"; // logo lockup on floremhospital.com

const SPECS = {
  mc: [
    {n:"Maternity", d:"Normal, painless and caesarean delivery, with anaesthesia and newborn intensive care a few steps away.", img:"a94660_4dbcfef9cccc4c89856703ca670064f4~mv2.jpg", t:["Antenatal visits","High-risk pregnancy","Painless delivery","Caesarean section","Postnatal care","Breastfeeding support"]},
    {n:"Gynaecology", d:"Periods, PCOS, fibroids, infections and menopause, handled with privacy and without rush.", img:"a94660_7692eadc3085476e8815876873e3353f~mv2.jpg", t:["Laparoscopic surgery","PCOS and hormone care","Infertility consultation","IVF OPD","Menstrual disorders","Counselling"]},
    {n:"Newborn intensive care", d:"Level II-B NICU for premature, low birth weight and unwell newborns, with round-the-clock neonatal cover.", img:"a94660_0facdc8740d548d6b02b774d3de3ed2d~mv2.jpg", t:["Bedside echocardiography","Cranial Doppler","Chest ultrasound","Therapeutic cooling","EEG","BERA and OAE hearing tests"]},
    {n:"Paediatrics", d:"Fevers, coughs, tummy troubles, growth checks and vaccinations, from the first week to the teenage years.", img:"a94660_a51bb0c78f144be38c35748dc8877068~mv2.jpg", t:["Vaccinations","Growth and development","Paediatric ICU","Asthma and allergies","Childhood infections"]}
  ],
  cp: [
    {n:"Critical care", d:"An intensive care unit with continuous monitoring for adults and children who need close watching.", img:"a94660_ad0c0aafd100404391c780d8f0ad0345~mv2.png", t:["ICU","Ventilator support","Trauma care","Post-surgical recovery"]},
    {n:"Interventional pain medicine", d:"For back, joint, nerve and post-surgical pain that hasn't settled. Run by the Department of Interventional Pain Medicine, with X-ray guided nerve blocks and RF ablation.", img:"a94660_fef0667fca9a4c66b1640c7b69a08ebd~mv2.jpg", t:["X-ray guided nerve blocks","Epidural and facet injections","Medial branch block","RF ablation (spine and knee)","Slipped disc and sciatica","Knee arthritis pain"]},
    {n:"Neurosurgery", d:"Surgical care for head and spine injuries and conditions, backed by our intensive care unit.", img:"a94660_82da9ce9e1bd49b09a004b6408d1924d~mv2.png", t:["Head injury","Spine surgery","Trauma"]},
    {n:"Burn unit", d:"Dedicated care for burns, from dressing and infection control to recovery.", img:"a94660_c25df3c46fbc44b5a9d665b78ea7269b~mv2.png", t:["Burn dressing","Infection control","Plastic and reconstructive surgery"]}
  ],
  ms: [
    {n:"General medicine", d:"Fever, diabetes, blood pressure, thyroid and everyday illness, with lab and pharmacy on site.", img:"a94660_1b792c6e9abb4c739895928c67151fcf~mv2.png", t:["Diabetes","Hypertension","Infections","Health check-ups"]},
    {n:"Gastroenterology", d:"Acidity, liver problems, stomach pain and bowel issues, diagnosed properly and treated early.", img:"a94660_933a015be9ed4a0bb8e9e1329039bc81~mv2.png", t:["Acidity and ulcers","Liver care","IBS","Jaundice"]},
    {n:"Neurology", d:"Headaches, seizures, stroke warning signs and nerve problems.", img:"a94660_d20b0662d4df4ffc881bdf040a7a30cc~mv2.png", t:["Seizures","Stroke care","Migraine","EEG"]},
    {n:"Kidney care and urology", d:"Kidney and bladder stones, urinary problems and kidney disease.", img:"a94660_fde75db835c2420c992c6c6337a47273~mv2.png", t:["Kidney stones","Bladder stones","Urinary infections","Nephrology"]}
  ]
};

const DOCS = {
  obs:{dept:"Obstetrics and Gynaecology", doc:"Dr. Swarnima Singh or Dr. Roopsi Saluja"},
  neo:{dept:"Neonatology", doc:"Dr. Ritu Singh Josan"},
  paed:{dept:"Paediatrics", doc:"Dr. Ritu Singh Josan"},
  pain:{dept:"Pain Medicine", doc:"Dr. Gurpreet Singh Josan"},
  crit:{dept:"Emergency and Critical Care", doc:"Duty intensivist, 24×7"},
  med:{dept:"General Medicine", doc:"Duty physician"},
  gas:{dept:"Gastroenterology", doc:"Gastroenterology team"},
  uro:{dept:"Kidney Care and Urology", doc:"Urology team"},
  burn:{dept:"Burn Unit", doc:"Emergency team, 24×7"}
};
// level: now | today | book
const NAV = {
  "I'm pregnant":[
    {c:"Just found out, or planning", l:"book", k:"obs", h:"Book your first pregnancy visit.", p:"We'll confirm the pregnancy, date it with a scan between 6 and 9 weeks, and plan your visits.", b:"Any earlier reports, a list of medicines you take"},
    {c:"Routine check-up or scan", l:"book", k:"obs", h:"Book your antenatal visit.", p:"Pick a morning slot. Your scans, blood tests and doctor visit can be done in one trip.", b:"Previous scans and your pregnancy file"},
    {c:"Bleeding or leaking fluid", l:"now", f:1, k:"obs", h:"Come in now. Don't wait for it to stop.", p:"Bleeding or a gush of fluid in pregnancy needs a same-hour check. Call ahead so the labour room is ready for you.", b:"Pregnancy reports, someone to accompany you"},
    {c:"Bad headache, blurred vision or swelling", l:"now", f:1, k:"obs", h:"Come in now for a blood pressure check.", p:"These can be signs of preeclampsia, which can turn serious quickly. We'll check your blood pressure, urine and baby straight away.", b:"Pregnancy reports"},
    {c:"Baby moving less", l:"now", f:1, k:"obs", h:"Come in today, within the next few hours.", p:"A drop in your baby's usual pattern of movement should always be checked with a heartbeat trace. Don't wait until tomorrow.", b:"Pregnancy reports"},
    {c:"Labour pains", l:"now", f:1, k:"obs", h:"Head to Florem. We're ready for you.", p:"Call us on the way so the labour room team is ready. Regular, strong contractions or your waters breaking mean it's time.", b:"Hospital bag, ID, insurance card, pregnancy file"}
  ],
  "My baby (under 1)":[
    {c:"Breathing fast or with effort", l:"now", f:1, k:"neo", h:"Come in now.", p:"Fast breathing, grunting, or the skin pulling in between the ribs needs an urgent check by our neonatal team.", b:"Birth and discharge papers"},
    {c:"Not feeding, very sleepy", l:"now", f:1, k:"neo", h:"Come in today, as soon as you can.", p:"A newborn who won't feed or is hard to wake needs to be seen the same day.", b:"Birth papers, feeding notes if you have them"},
    {c:"Fever under 3 months", l:"now", f:1, k:"paed", h:"Come in now.", p:"Any fever of 38°C or more in a baby under three months must be checked the same day, even if they seem well.", b:"Thermometer reading, birth papers"},
    {c:"Yellow skin or eyes", l:"today", k:"neo", h:"Get it checked today.", p:"Mild jaundice is common in the first week, but it needs a quick bilirubin check to decide if treatment is needed.", b:"Birth and discharge papers"},
    {c:"Born early or small, follow-up", l:"book", k:"neo", h:"Book a NICU follow-up.", p:"We track growth, hearing, eyes and development for babies who started life early.", b:"NICU discharge summary"},
    {c:"Vaccination or growth check", l:"book", k:"paed", h:"Book a well-baby visit.", p:"We'll weigh, measure and vaccinate, and answer every question on your list.", b:"Vaccination card"}
  ],
  "My child":[
    {c:"Difficulty breathing", l:"now", f:1, k:"paed", h:"Come in now.", p:"Wheezing, breathing hard, or lips turning blue needs emergency care. Our paediatric ICU is open round the clock.", b:"Any inhalers or medicines"},
    {c:"Fit or seizure", l:"now", f:1, k:"crit", h:"Come in now.", p:"Lay your child on their side and come straight to emergency. Note the time it started if you can.", b:"Medicines your child takes"},
    {c:"Fever", l:"today", k:"paed", h:"See a paediatrician today.", p:"Most fevers are viral, but a check helps rule out infections that need treatment. Come at once if your child is drowsy, has a rash that doesn't fade, or won't drink.", b:"Temperature readings, medicines given"},
    {c:"Tummy pain, vomiting or loose motions", l:"today", k:"paed", h:"See a paediatrician today.", p:"We'll check for dehydration first. Come in sooner if there's blood, no urine for 8 hours, or constant pain.", b:"Medicines given"},
    {c:"Check-up or vaccines", l:"book", k:"paed", h:"Book a check-up.", p:"Growth, development, vision and vaccines, all in one visit.", b:"Vaccination card"}
  ],
  "Me or an adult":[
    {c:"Chest pain or breathlessness", l:"now", f:1, k:"crit", h:"Call us and come now.", p:"Don't drive yourself. Our emergency and critical care team is ready 24×7.", b:"Medicines, previous reports"},
    {c:"Face drooping, weakness, slurred speech", l:"now", f:1, k:"crit", h:"Come now. Every minute counts.", p:"These are stroke warning signs. Note the time they started and call us on the way.", b:"Medicines list"},
    {c:"A burn", l:"now", f:1, k:"burn", h:"Cool it and come in.", p:"Run cool, not icy, water over the burn for 20 minutes, cover it loosely with cling film or a clean cloth, and come to emergency.", b:"Nothing. Just come."},
    {c:"Kidney stone pain", l:"today", k:"uro", h:"Come in today.", p:"Severe flank pain needs relief and a scan. Come at once if you also have fever or can't pass urine.", b:"Previous scans"},
    {c:"Periods, PCOS or fertility", l:"book", k:"obs", h:"Book a gynaecology visit.", p:"A private, unhurried consultation. Bring a note of your last few cycles if you can.", b:"Cycle dates, previous reports"},
    {c:"Pain that won't go away", l:"book", k:"pain", h:"Book with our pain specialist.", p:"Back, joint or nerve pain lasting weeks deserves a proper plan, not just more tablets.", b:"X-rays or MRI if done"},
    {c:"Acidity, liver or stomach trouble", l:"book", k:"gas", h:"Book a gastroenterology visit.", p:"Come sooner if you notice black stools, vomiting blood, or yellow eyes.", b:"Previous reports"},
    {c:"Fever, sugar or BP", l:"book", k:"med", h:"Book a general medicine visit.", p:"Our lab is on site, so tests and results can happen on the same day.", b:"Medicines list, glucometer readings"}
  ]
};

const WEEKS = [
  {from:4,to:7,size:"Poppy seed to blueberry",h:"A heartbeat begins.",grow:"Around week 6 a tiny heartbeat can be seen on scan. The brain, spine and heart are forming.",tests:"First visit and a dating scan between 6 and 9 weeks. Folic acid every day.",watch:"Bleeding, severe one-sided pain or fainting. Come in at once."},
  {from:8,to:10,size:"Raspberry to strawberry",h:"All the major organs are forming.",grow:"Fingers and toes appear. Your baby starts small movements you can't feel yet.",tests:"Blood group, haemoglobin, thyroid, sugar and infection screening.",watch:"Vomiting so much you can't keep fluids down."},
  {from:11,to:13,size:"Lime to lemon",h:"The first trimester ends.",grow:"Your baby is fully formed and now mainly grows. Nausea often eases soon.",tests:"NT scan and double marker blood test between 11 and 13 weeks.",watch:"Any bleeding or cramping."},
  {from:14,to:17,size:"Peach to pear",h:"Energy usually comes back.",grow:"Your baby can make faces and their skeleton is hardening.",tests:"Routine visit, blood pressure and weight. Tetanus vaccine as advised.",watch:"Burning urine or fever."},
  {from:18,to:22,size:"Bell pepper to banana",h:"You may feel the first flutters.",grow:"Hearing develops. Most mothers feel movement between 18 and 22 weeks.",tests:"Anomaly scan between 18 and 22 weeks to check every organ in detail.",watch:"Leaking fluid or regular tightenings."},
  {from:23,to:28,size:"Corn to aubergine",h:"Your baby's lungs are getting ready.",grow:"Your baby's eyes open and they respond to your voice.",tests:"Glucose tolerance test for gestational diabetes between 24 and 28 weeks.",watch:"Headache, blurred vision or sudden swelling of face and hands."},
  {from:29,to:33,size:"Squash to pineapple",h:"Get to know your baby's pattern.",grow:"Your baby is putting on weight fast and turns head-down for many.",tests:"Growth scan and more frequent visits. Start noticing daily movement.",watch:"Fewer movements than usual. Come the same day."},
  {from:34,to:37,size:"Cantaloupe to honeydew",h:"Time to pack the bag.",grow:"Lungs are nearly mature. Your baby settles lower.",tests:"Weekly or fortnightly visits. Talk to us about painless delivery options.",watch:"Waters breaking, bleeding or regular contractions."},
  {from:38,to:40,size:"Watermelon",h:"Full term. Any day now.",grow:"Your baby is ready to meet you.",tests:"Weekly checks, heartbeat trace and a plan if you go past your date.",watch:"Contractions 5 minutes apart, waters breaking or reduced movement."}
];

const FAQ = [
  ["When is Florem open?","Emergency, the labour room, NICU and ICU are open 24 hours, every day. Outpatient clinics, the lab and radiology run 9 am to 5 pm, Monday to Friday. Call ahead to confirm a doctor's timing."],
  ["Is Florem only for women and children?","No. We're best known for pregnancy, newborn and child care, but we also treat adults in critical care, general medicine, neurology, kidney care, gastroenterology, neurosurgery, pain medicine and our burn unit."],
  ["Which insurance and schemes do you accept?","We're empanelled with more than 40 insurers, TPAs and schemes, including CGHS, ECHS, ESIC, CAPF, SGPC, Northern Railways and Airport Authority of India, plus major private insurers. Our desk handles cashless approvals."],
  ["How does booking online work?","Leave your name and number in the form, and say what you need. Our desk calls you back to fix a time with the right doctor. For anything urgent, call 77103 06161 instead."],
  ["Is there parking?","Yes, mainly for two-wheelers. For cars, drop off at the entrance and our staff will guide you."],
  ["Do you have wheelchairs?","Yes, for anyone who can't walk comfortably, including after an accident. Ask at the entrance and someone will bring one to you."],
  ["Is food available for families?","Our canteen serves fresh, nutritious meals at prices below the local market."],
  ["Are you hiring?","We often look for nurses, lab technicians, pharmacy assistants, accountants, supervisors and ambulance drivers. Call our main number to ask about current openings."]
];

const INSURERS = [
  ["ECHS","a94660_296c11cbb16a4d67b8d9e8d7402bbf96~mv2.png"],["ESIC","a94660_738c86914caf486d98f2924c9a36ad42~mv2.png"],["CAPF","a94660_01147d20fdab435a86525cab56670548~mv2.png"],["Northern Railways","a94660_789082fbf9254a1ab0b30afbf2ca4c29~mv2.png"],["CGHS","a94660_975013a0e8174362beaee4a5def8b6fa~mv2.webp"],["Airport Authority","a94660_3239cc7936a74f269c3218de74abebee~mv2.webp"],["Tata AIG","a94660_9b71d069a36a4bf7bf7cc8ab4ed9eb8c~mv2.webp"],["Religare","a94660_222b4a0146164c138083556f0a3ac89f~mv2.webp"],["FHPL","a94660_0f0288f3d69b42468421aa10e71678f9~mv2.webp"],["Ericson TPA","a94660_92181c6338724a0ea6c2581c4cde9894~mv2.webp"],["United India","a94660_49a4b6a12c9e4aecbf179129a55bebe0~mv2.png"],["New India","a94660_d992208e4f4a4553b784a0e0131e0834~mv2.png"],["Oriental","a94660_84dfa5418e6549289adcecdd1e7db00a~mv2.png"],["Niva Bupa","a94660_5436dce6bf174150a1d919f7f5bceae3~mv2.png"],
  ["National Insurance","a94660_821cbd986eb54584b9264b17eb0fe9ff~mv2.png"],["Liberty General","a94660_bea73a7ef7a24cd9b6a784953194b777~mv2.png"],["IFFCO Tokio","a94660_ebfea93bedc54e9fb86d75f4471a52ee~mv2.png"],["Bajaj Allianz","a94660_1b79dafceea6402e8fbd48c92a5f298d~mv2.png"],["Medi Assist","a94660_47a78fb195af4dd4be1f0333b6320350~mv2.png"],["Raksha","a94660_34b0d79d168c4e1482082894841a215a~mv2.png"],["Vidal Health","a94660_e98e7255e81941a8aeb04a597502a5f1~mv2.png"],["Heritage Health","a94660_ad784c6d6acc4278b75b373673ce7884~mv2.png"],["Focus Health","a94660_6fab3494662c4c3ca83d20447f24507f~mv2.png"],["Paramount","a94660_45dd9ba6908a402fb9928c735ea65499~mv2.png"],["Reliance General","a94660_8d22e910ea584e68b0b72249cb0326d3~mv2.png"],["Aditya Birla","a94660_de2627e9a02d4d179f5dee27ab0d4c05~mv2.png"],["MD India","a94660_cfa2e4b8889a41e1b591ef2ab0a83eaf~mv2.png"]
];

const POSTS = [
{slug:"what-to-expect-in-the-icu", isNew:true, cat:"Critical care", date:"2026-12-01", read:5, img:"a94660_99e1f053cbfc4397af0f7a8903de0948~mv2.jpg",
 title:"When someone you love is in the ICU: a guide for families",
 ex:"The beeping, the wires, the visiting rules. What everything in an intensive care unit means, and how you can help.",
 body:`<p class="lead">Walking into an intensive care unit for the first time is frightening. The machines are loud, your family member may look very different, and everyone seems busy. Knowing what you're looking at makes it easier to be there for them.</p>
<h2>Why patients come to the ICU</h2><p>The ICU is for people who need closer watching than a ward can give: after a major operation, a serious infection, a heart or breathing problem, an accident, or when a long-term illness suddenly gets worse. Being in the ICU doesn't always mean someone is dying. Many patients come for a day or two of extra care and then move back to the ward.</p>
<h2>What the machines do</h2><ul><li><b>The monitor</b> shows heart rate, blood pressure, oxygen and breathing, all the time. Alarms often mean a sensor has slipped, not that something is wrong.</li><li><b>Drips and pumps</b> give fluids, nutrition and medicines in exact amounts.</li><li><b>A ventilator</b> breathes for someone, or helps them breathe, while their body recovers. Patients on a ventilator are usually given medicine to keep them comfortable and calm.</li></ul>
<div class="callout">Ask the nurse to explain anything you don't understand. There is no such thing as a silly question in the ICU.</div>
<h2>How you can help</h2><ul><li>Keep one family member as the main contact, so updates don't get mixed up</li><li>Share medicines, allergies and past illnesses with the team</li><li>Talk to your loved one and hold their hand. Many patients remember familiar voices</li><li>Wash your hands every time you enter and leave, and stay away if you're unwell</li><li>Look after yourself too: eat, sleep and take turns with others</li></ul>
<h2>Talking to the doctors</h2><p>The intensive care team will explain the plan, what they're watching for and what to expect next. Write your questions down before the daily update so nothing is forgotten. At Florem, the ICU, operating theatres and emergency room are in the same building, so the team that knows your family member stays with them through every stage.</p>`},

{slug:"keyhole-surgery-what-to-expect", isNew:true, cat:"Surgery", date:"2026-11-30", read:4, img:"a94660_8b6fe4c2d3574d548da1b7dffeeb1710~mv2.jpg",
 title:"Keyhole surgery: what it is, and what recovery looks like",
 ex:"Smaller cuts, a camera and fine instruments. How laparoscopic surgery works and how to prepare for it.",
 body:`<p class="lead">Keyhole surgery, also called laparoscopic surgery, lets a surgeon operate through a few small openings instead of one long cut. For many operations, it means less pain and a quicker return to normal life.</p>
<h2>How it works</h2><p>The surgeon makes two to four small cuts, usually around a centimetre each. A thin camera goes through one of them and shows a magnified view on a screen. Fine instruments go through the others. The tummy is gently filled with gas so there's room to see and work safely.</p>
<h2>Why it's often better</h2><ul><li>Smaller wounds and smaller scars</li><li>Usually less pain after the operation</li><li>Often a shorter stay in hospital</li><li>Usually a quicker return to daily activities</li></ul>
<div class="callout">Keyhole surgery isn't right for everyone or every operation. Your surgeon will explain what's safest for you, and sometimes an operation that starts as keyhole needs to switch to open surgery for safety.</div>
<h2>Before your operation</h2><ul><li>Tell us about all your medicines, especially blood thinners and diabetes medicines</li><li>Follow the fasting instructions exactly</li><li>Arrange someone to take you home</li></ul>
<h2>After your operation</h2><p>Shoulder-tip pain for a day or two is common, caused by the gas used during surgery, and settles on its own. Walk a little as soon as you can. Keep the small wounds clean and dry.</p>
<div class="callout red"><b>Call us or come in if you have:</b> a fever, increasing pain or swelling, redness or discharge from a wound, vomiting that won't stop, or trouble passing urine.</div>
<p>At Florem, our own anaesthesia team looks after you before, during and after surgery, and plans your pain relief so you can get moving sooner.</p>`},

{slug:"kidney-stones-when-to-come-in", isNew:true, cat:"Kidney care", date:"2026-11-26", read:4, img:"a94660_fde75db835c2420c992c6c6337a47273~mv2.png",
 title:"Kidney stones: why they hurt so much, and when to come in",
 ex:"Stone pain comes in waves and can be severe. What causes stones, how they're treated, and the signs that can't wait.",
 body:`<p class="lead">Kidney stones are hard deposits that form inside the kidney when urine is too concentrated. Small stones can pass on their own. Others get stuck on the way down, and that's when the pain starts.</p>
<h2>Why stones hurt</h2><p>The tube from the kidney to the bladder, the ureter, is narrow. When a stone blocks it, urine backs up and the ureter squeezes hard to push the stone along. That causes severe pain in the side or back that comes in waves and may spread towards the groin.</p>
<h2>Other common signs</h2><ul><li>Pain when passing urine, or needing to go often</li><li>Pink, red or brown urine</li><li>Nausea or vomiting with the pain</li></ul>
<div class="callout red"><b>Come in the same day if:</b> the pain is severe or won't settle, you have a fever or shivering with the pain, you can't pass urine, or you keep vomiting. A blocked kidney with infection is an emergency.</div>
<h2>How we find and treat stones</h2><p>An ultrasound scan and urine and blood tests show where the stone is, how big it is and how the kidney is coping. Many small stones pass with pain relief, fluids and medicine that relaxes the ureter. Larger or stuck stones may need a procedure to break them up or remove them. Our kidney care and urology team will explain the options for your stone.</p>
<h2>Keeping new stones away</h2><ul><li>Drink enough water that your urine stays pale through the day, more in summer</li><li>Cut down on salt and very salty snacks</li><li>Don't overdo meat and other high-protein foods</li><li>Ask us about your stone type, because advice differs for different stones</li></ul>
<p>If you've had one stone, you're more likely to have another. A check-up with our team can lower the chance of a repeat.</p>`},

{slug:"back-pain-when-to-see-a-specialist", isNew:true, cat:"Pain medicine", date:"2026-11-22", read:4, img:"a94660_fef0667fca9a4c66b1640c7b69a08ebd~mv2.jpg",
 title:"Back pain that won't go away: when to see a pain specialist",
 ex:"Most back pain settles in weeks. When it doesn't, a proper diagnosis and a plan beyond painkillers make a real difference.",
 body:`<p class="lead">Almost everyone has back pain at some point. Most of it gets better within a few weeks with rest, gentle movement and simple pain relief. Pain that lasts longer deserves a closer look.</p>
<h2>Common causes</h2><ul><li>Strained muscles or ligaments from lifting, posture or long hours sitting</li><li>Disc problems, where the cushion between the bones presses on a nerve</li><li>Sciatica, pain that shoots down the leg from a pinched nerve</li><li>Wear and tear of the spine with age</li></ul>
<h2>What helps in the first few weeks</h2><ul><li>Keep moving gently. Long bed rest usually makes back pain worse</li><li>Use heat on the sore area</li><li>Take pain relief your doctor has advised, regularly rather than only when it's bad</li><li>Avoid heavy lifting until it settles</li></ul>
<div class="callout red"><b>Come to emergency at once if you have:</b> numbness around the groin or buttocks, new weakness in your legs, or you lose control of your bladder or bowels. These can mean a nerve is badly squeezed.</div>
<h2>When to see a pain specialist</h2><ul><li>The pain has lasted more than six weeks</li><li>It wakes you at night or stops you working</li><li>Painkillers aren't helping, or you need more and more of them</li><li>The pain spreads down your leg with tingling or numbness</li></ul>
<h2>What a pain consultation involves</h2><p>Our pain specialist will examine your back and nerves, review any scans, and find out what's really causing the pain. Then we make a plan that may combine the right medicines, guided exercise and specialist pain treatment where it's suitable. The aim is to get you moving and sleeping well again, not just to cover the pain.</p>`},
{slug:"danger-signs-in-pregnancy", isNew:true, cat:"Obstetrics", date:"2026-11-28", read:5, img:"a94660_4dbcfef9cccc4c89856703ca670064f4~mv2.jpg",
 title:"Eight pregnancy warning signs you should never wait on",
 ex:"Most aches in pregnancy are normal. These eight are not. Here's what each one can mean and why it needs a same-day check.",
 body:`<p class="lead">Pregnancy brings plenty of new aches, and most of them are harmless. A few symptoms, though, are your body's way of asking for help quickly. Knowing them means you can act in minutes rather than hours.</p>
<div class="callout red"><b>If you notice any of these, call Florem on 77103 06161 and come in.</b> Don't wait for your next appointment, and don't wait to see if it settles.</div>
<h2>1. Bleeding from the vagina</h2><p>Spotting can happen early on, but any bleeding should be checked. Later in pregnancy, bleeding can point to a problem with the placenta, which needs urgent care.</p>
<h2>2. A gush or steady trickle of fluid</h2><p>This may be your waters breaking. Before 37 weeks, it raises the risk of infection and early labour. At any stage, we need to see you.</p>
<h2>3. Severe headache, blurred vision or flashing lights</h2><p>Together with swelling of the face or hands, these are classic signs of preeclampsia, a condition where blood pressure rises and can affect the liver, kidneys and baby.</p>
<h2>4. Your baby moving less than usual</h2><p>From around 28 weeks, every baby settles into a pattern. If that pattern slows or stops, come in the same day for a heartbeat trace. Don't rely on home dopplers or apps to reassure you.</p>
<h2>5. Pain high in the tummy, under the ribs</h2><p>Sharp upper abdominal pain, especially with nausea, can be another sign of preeclampsia rather than simple indigestion.</p>
<h2>6. Fever above 38°C</h2><p>Infections need prompt treatment in pregnancy, both for your comfort and for your baby's safety.</p>
<h2>7. Regular tightenings before 37 weeks</h2><p>Contractions that come regularly, get stronger, or come with back pain may mean early labour. Early care can make a real difference.</p>
<h2>8. Vomiting so much you can't keep fluids down</h2><p>Severe vomiting can quickly lead to dehydration. A drip and medicine usually help within a day.</p>
<h2>What happens when you come in</h2><p>We check your blood pressure, urine and your baby's heartbeat first. Depending on what we find, we may do a scan or blood tests. Our labour room, anaesthesia team and newborn intensive care unit are on the same floor, so if you or your baby need more help, it's right there.</p>
<p>Trust your instincts. If something feels wrong, that is reason enough to call.</p>`},

{slug:"newborn-jaundice", isNew:true, cat:"Neonatology", date:"2026-11-20", read:4, img:"a94660_0facdc8740d548d6b02b774d3de3ed2d~mv2.jpg",
 title:"Newborn jaundice: when a little yellow needs a closer look",
 ex:"More than half of newborns turn slightly yellow in the first week. Here's how to tell normal from not, and how it's treated.",
 body:`<p class="lead">If your baby's skin or the whites of their eyes look yellow in the first few days, you're seeing jaundice. It's very common, usually mild, and easy to treat. It still needs a quick check.</p>
<h2>Why it happens</h2><p>Babies are born with extra red blood cells. As these break down, they release a yellow pigment called bilirubin. A newborn's liver is still learning to clear it, so it can build up for a few days.</p>
<h2>What's usually normal</h2><ul><li>Yellowing that starts on day two or three</li><li>A baby who is feeding well, waking for feeds and passing urine</li><li>Yellow that fades by around two weeks, or three weeks in premature babies</li></ul>
<h2>When to come in the same day</h2><ul><li>Yellow skin in the first 24 hours of life</li><li>Yellow spreading to the tummy, arms or legs</li><li>A baby who is very sleepy or won't feed</li><li>Pale, chalky stools or dark urine</li><li>Jaundice lasting beyond two weeks</li></ul>
<div class="callout">Don't put your baby in direct sunlight to treat jaundice. It's not reliable and risks sunburn and overheating. A simple blood or skin test tells us exactly what's needed.</div>
<h2>How we check and treat it</h2><p>We measure bilirubin with a quick skin reading or a small heel-prick blood test, then compare it to safe levels for your baby's age in hours. Most babies need nothing more than good feeding. Some need phototherapy, a special blue light that helps break down bilirubin. It's painless, and your baby can stay close to you.</p>
<p>For premature or unwell babies, our Level II-B NICU monitors bilirubin closely alongside breathing, oxygen and temperature.</p>`},

{slug:"fever-in-children", isNew:true, cat:"Pediatrics", date:"2026-11-12", read:5, img:"a94660_dd42cf0cc19b4bd4a90337b2a0d64006~mv2.jpg",
 title:"Fever in children: what to do at home, and when to come in",
 ex:"A fever is a sign the body is fighting back. Here's how to keep your child comfortable and the signs that mean it's time to see us.",
 body:`<p class="lead">Few things worry parents more than a hot, unhappy child at night. The good news is that most fevers are caused by viral infections and settle in two to three days. The key is knowing which signs need a doctor.</p>
<h2>What counts as a fever</h2><p>A temperature of 38°C (100.4°F) or higher, measured with a thermometer. Feeling the forehead is not accurate enough to decide.</p>
<h2>Keeping your child comfortable</h2><ul><li>Offer fluids often: breast milk, water, or ORS for older children</li><li>Dress them in light clothing and keep the room comfortable</li><li>Give paracetamol in the dose your doctor has advised for their weight</li><li>Let them rest. Appetite usually returns when the fever goes</li></ul>
<div class="callout">The aim is a comfortable child, not a normal thermometer reading. A child who is playing and drinking well with a fever is usually doing fine.</div>
<h2>Come in the same day if</h2><ul><li>Your baby is under 3 months old with any fever</li><li>The fever lasts more than 3 days</li><li>Your child is unusually sleepy, floppy or hard to wake</li><li>They are breathing fast or with effort</li><li>They have a rash that doesn't fade when you press a glass against it</li><li>They have had very little to drink or no wet nappy for 8 hours</li><li>They have a fit</li></ul>
<h2>Fits with fever</h2><p>Some young children have a short fit when their temperature rises quickly. Lay your child on their side, don't put anything in their mouth, note the time, and come to emergency. Most children recover fully, but they should be checked every time.</p>
<p>Our paediatricians and paediatric ICU are available day and night.</p>`},

{slug:"impacts-of-obesity-on-women-s-reproductive-health", cat:"Obstetrics", date:"2024-03-19", read:4, img:"b9d91b_530342c52edb40e8aa8640fb7e322ce5~mv2.png",
 title:"How weight affects periods, fertility and pregnancy",
 ex:"Extra body weight changes hormones in ways that can affect your cycle, your chances of conceiving and your pregnancy. Small changes help.",
 body:`<p class="lead">Weight is about much more than how clothes fit. Extra body fat, especially around the waist, changes the hormones that run your menstrual cycle, and that can ripple into fertility and pregnancy.</p>
<h2>What happens inside</h2><p>Excess fat makes the body less responsive to insulin. Higher insulin levels upset the balance of other hormones, including oestrogen and male hormones, which can stop the ovaries from releasing an egg every month.</p>
<h2>Effects on your cycle</h2><ul><li><b>Irregular or missed periods</b>, which make fertile days hard to predict</li><li><b>PCOS</b>, which is closely linked with weight and causes irregular cycles, acne, extra hair growth and difficulty conceiving</li></ul>
<h2>Effects on fertility</h2><p>Irregular ovulation means fewer chances to conceive each year. Weight can also affect egg quality and implantation, and is linked with a higher risk of miscarriage.</p>
<h2>Effects on pregnancy</h2><ul><li>Higher risk of gestational diabetes</li><li>Higher risk of high blood pressure and preeclampsia</li><li>More chance of needing help in labour, including caesarean birth</li></ul>
<div class="callout">Losing even 5 to 10 percent of body weight can bring periods back to a regular rhythm and improve the chances of conceiving.</div>
<h2>What helps</h2><ul><li>A balanced diet built around vegetables, dal, whole grains and protein, with fewer sweets and fried food</li><li>Thirty minutes of walking or activity most days</li><li>Sleep, stress management and no smoking</li><li>A plan made with your doctor, especially if you have PCOS or are trying to conceive</li></ul>
<p>Our gynaecologists can check your hormones, treat PCOS and help you plan a healthy pregnancy.</p>`},

{slug:"navigating-placental-abnormalities-during-pregnancy", cat:"Gynecology", date:"2023-10-02", read:4, img:"b9d91b_d2f6e0fae11643de9e2bae086281830b~mv2.png",
 title:"Placenta problems in pregnancy, explained simply",
 ex:"The placenta is your baby's lifeline. Here are the three most common problems, the warning signs, and how they're managed.",
 body:`<p class="lead">The placenta grows alongside your baby and does three big jobs: it delivers oxygen and food, removes waste, and makes the hormones that keep pregnancy going. When it doesn't sit or work quite right, careful monitoring keeps both of you safe.</p>
<h2>Placenta previa</h2><p>The placenta lies low and partly or fully covers the opening of the womb. It is often found on the anomaly scan and many move up on their own by the third trimester. If it stays low, it can cause painless bleeding and usually means a planned caesarean birth.</p>
<h2>Placental abruption</h2><p>The placenta starts to peel away from the wall of the womb before birth. It can cause bleeding, tummy pain and a hard, tender womb, and it can reduce your baby's oxygen. This is an emergency.</p>
<h2>Placental insufficiency</h2><p>The placenta doesn't pass enough oxygen and nutrients to the baby, so the baby grows more slowly than expected. It's often linked with high blood pressure or preeclampsia and picked up on growth scans.</p>
<div class="callout red"><b>Come in straight away if you have:</b> bleeding in the second or third trimester, tummy pain or a womb that stays hard, painful contractions, or your baby moving less.</div>
<h2>How we diagnose and manage it</h2><p>Ultrasound shows where the placenta lies and how well blood is flowing to your baby. Blood tests and blood pressure checks fill in the rest of the picture. Care depends on the problem and how far along you are, and may include rest, medicines, closer scans or, if needed, an early delivery.</p>
<p>With regular antenatal visits and quick action on warning signs, most mothers with placenta problems go on to have healthy babies.</p>`},

{slug:"pregnancy-during-preeclampsia", cat:"Gynecology", date:"2023-09-11", read:4, img:"a94660_964d96c9f0ad44e08ce710d0f45bcf1d~mv2.png",
 title:"Preeclampsia: the pregnancy blood pressure condition to know about",
 ex:"Preeclampsia can develop quietly after 20 weeks. Learn the symptoms, who is at higher risk, and why every BP check matters.",
 body:`<p class="lead">Preeclampsia is a condition where blood pressure rises in pregnancy and starts to affect organs such as the kidneys and liver. It can be mild or serious, and it can appear quickly, which is why we check your blood pressure and urine at every visit.</p>
<h2>When it happens</h2><p>Usually after 20 weeks of pregnancy, but it can occasionally appear earlier, or even in the days after birth.</p>
<h2>Symptoms to know</h2><ul><li>A sudden rise in blood pressure</li><li>Protein in the urine</li><li>Swelling of the face, hands or feet that comes on quickly</li><li>A headache that won't go away with usual remedies</li><li>Blurred vision, flashing lights or sensitivity to light</li><li>Pain high in the tummy, under the ribs</li><li>Nausea or vomiting along with a headache</li></ul>
<div class="callout red">Some women have no symptoms at all. That's why routine blood pressure checks matter, even when you feel fine.</div>
<h2>Who is at higher risk</h2><ul><li>First pregnancy</li><li>Mothers under 20 or over 40</li><li>High blood pressure, diabetes, kidney disease or autoimmune conditions before pregnancy</li><li>Twins or more</li><li>A mother or sister who had preeclampsia</li></ul>
<h2>How it's managed</h2><p>Treatment depends on how severe it is and how many weeks pregnant you are. It may include blood pressure medicine, more frequent checks of you and your baby, and in some cases planning an earlier delivery. Our obstetricians, critical care team and NICU work together so both mother and baby are watched closely.</p>`},

{slug:"empowering-menstrual-care-a-guide-to-your-monthly-well-being", cat:"Gynecology", date:"2023-09-08", read:3, img:"b9d91b_3ee90c31e960436c9416dac78fd835d4~mv2.jpg",
 title:"A practical guide to comfortable, healthy periods",
 ex:"Choosing products, staying clean, easing cramps, and the signs that mean your period deserves a doctor's look.",
 body:`<p class="lead">Your period is a monthly signal about your health. Looking after yourself during those days makes them more comfortable, and paying attention to changes helps catch problems early.</p>
<h2>Choose what suits you</h2><ul><li><b>Pads</b>, disposable or washable cloth, are simple and easy to use</li><li><b>Tampons</b> are discreet and useful for active days</li><li><b>Menstrual cups</b> are made of medical-grade silicone, reusable for years, and cost less over time</li></ul>
<h2>Keep it clean</h2><ul><li>Change pads every 4 to 6 hours and tampons at least every 8 hours, even on light days</li><li>Wash your hands before and after changing</li><li>Choose unscented products to avoid irritation</li></ul>
<h2>Easing cramps</h2><ul><li>A hot water bottle on the lower tummy</li><li>Gentle movement, like walking or stretching</li><li>Drinking plenty of water to reduce bloating</li><li>A pain reliever such as ibuprofen, if it suits you</li></ul>
<div class="callout">Tracking your cycle on a calendar or app helps you spot changes and gives your doctor useful information.</div>
<h2>When to see a gynaecologist</h2><ul><li>Pain that stops you from going to work or school</li><li>Soaking through a pad every hour, or passing large clots</li><li>Periods that come more often than every 21 days or less often than every 35</li><li>Bleeding between periods or after sex</li><li>No periods for three months when you're not pregnant</li></ul>
<p>These can point to treatable conditions such as fibroids, PCOS, thyroid problems or endometriosis. Our gynaecologists offer private, unhurried consultations.</p>`},

{slug:"childproofing-your-home-safety-tips-for-a-toddler-friendly-environment", cat:"Pediatrics", date:"2023-08-31", read:4, img:"b9d91b_ab4c08ddd9f448b4991f4de9e060deb0~mv2.jpg",
 title:"Childproofing your home: a room-by-room checklist",
 ex:"Toddlers explore with their hands and mouths. Twelve simple changes that prevent most home accidents.",
 body:`<p class="lead">The moment your baby starts crawling, your home looks very different. Most childhood injuries happen at home and most can be prevented with a few simple changes. Get down to your toddler's eye level and look around.</p>
<h2>Everywhere</h2><ul><li>Fix bookshelves, cupboards and TVs to the wall so they can't tip</li><li>Cover unused plug points and tidy away loose wires</li><li>Add soft guards to sharp table corners</li><li>Fit gates at the top and bottom of stairs</li><li>Use window locks or grills, and move furniture away from windows</li><li>Sweep the floor for coins, buttons, batteries and small toy parts</li><li>Use door stoppers to protect small fingers</li></ul>
<div class="callout red">Button batteries and magnets are especially dangerous if swallowed. If you think your child has swallowed one, come to emergency at once.</div>
<h2>Kitchen</h2><ul><li>Keep knives, scissors and matches in a locked drawer or high shelf</li><li>Turn pan handles inward and use the back burners</li><li>Store cleaning liquids, kerosene and acids in their original bottles, locked away</li></ul>
<h2>Bathroom</h2><ul><li>Keep medicines and cosmetics locked and out of reach</li><li>Empty buckets and tubs straight after use. A child can drown in a few centimetres of water</li><li>Never leave a child alone at bath time, even for a moment</li></ul>
<h2>Keep updating</h2><p>Every new skill, from climbing to opening doors, brings new risks. Walk through your home again every few months. And save Florem's number, 77103 06161, in your phone. Our paediatric emergency team is available around the clock.</p>`},

{slug:"understanding-vaginal-discharge-in-newborn-female-babies", cat:"Pediatrics", date:"2023-08-29", read:3, img:"b9d91b_8591076852b14019a2340f646e0eaab3~mv2.jpg",
 title:"Discharge in newborn girls: normal, and nothing to fear",
 ex:"Many baby girls have a little white or even pink discharge in the first weeks. Here's why, how to care for it, and when to call.",
 body:`<p class="lead">Many parents are surprised to see a little discharge in their newborn daughter's nappy. It's normal, it's temporary, and it's a sign of the hormones she shared with you before birth.</p>
<h2>Why it happens</h2><p>During pregnancy, your hormones cross the placenta to your baby. After birth, those hormone levels drop, and her body responds with a small amount of clear or white, mucus-like discharge. Some babies even have a few drops of pink or blood-tinged discharge, a bit like a tiny period. It usually clears within a few weeks.</p>
<h2>How to care for it</h2><ul><li><b>Clean gently</b> at each nappy change with cotton and warm water, wiping front to back</li><li><b>Skip soaps and scented wipes</b>, which can irritate delicate skin</li><li><b>Don't over-clean.</b> A little discharge left behind is fine. Pat dry</li><li><b>Keep nappies loose</b> to let air circulate</li></ul>
<div class="callout">There's no need to try to remove all the discharge. It's protective and will stop on its own.</div>
<h2>When to see a paediatrician</h2><ul><li>Green or yellow discharge, or a bad smell</li><li>Redness, swelling or a rash in the area</li><li>Bleeding that's more than a few spots or lasts beyond the first couple of weeks</li><li>Your baby seems uncomfortable, unusually fussy or has a fever</li></ul>
<p>If you're unsure, our paediatric team is happy to take a look. No question is too small when it comes to your newborn.</p>`}
];

const WORLD_OF = {"Obstetrics":"mc","Gynecology":"mc","Neonatology":"mc","Pediatrics":"mc","Critical care":"care","Surgery":"care","Kidney care":"care","Pain medicine":"care"};
POSTS.forEach(p => p.world = WORLD_OF[p.cat] || "mc");
const PAIN = {
  neck: {h: "Neck pain", often: "Often comes from posture, muscle strain or worn discs in the neck.", help: "We find the cause, then build a plan of medicines, posture and exercise guidance, and specialist pain treatment where it's needed.", flag: "Come in sooner if you have weakness or numbness in your arms."},
  shoulder: {h: "Shoulder pain", often: "Often a frozen shoulder, a strained tendon or arthritis.", help: "A proper examination tells these apart. Then we treat the pain so you can move again and get the most from physiotherapy."},
  back: {h: "Lower back pain", often: "Often muscle strain, a disc problem or sciatica that runs down the leg.", help: "We assess your spine and nerves, explain what's going on, and plan treatment that goes beyond painkillers.", flag: "Come to emergency at once if you have numbness around the groin, new leg weakness, or lose control of your bladder or bowels."},
  hip: {h: "Hip pain", often: "Often arthritis, an inflamed bursa, or pain travelling from the lower back.", help: "We work out where the pain truly starts, then treat that source."},
  knee: {h: "Knee pain", often: "Often arthritis, or an injury to a ligament or cartilage.", help: "We ease the pain and help you stay active, whether or not surgery is ever needed."},
  nerve: {h: "Tingling, burning or shooting pain", often: "Nerve pain can come from diabetes, a trapped nerve, or after shingles.", help: "Nerve pain needs different treatment from ordinary pain. Our specialist chooses medicines and treatments made for it."},
  surgery: {h: "Pain after surgery", often: "Some pain after an operation is expected. Too much slows recovery.", help: "Our anaesthesia team plans your pain relief before surgery and keeps adjusting it afterwards, so you can move, eat and sleep sooner."},
  labour: {h: "Labour pain", often: "Every labour is different, and so is every mother's wish for pain relief.", help: "Our anaesthesia team offers painless delivery options. Talk to us in your third trimester so the plan is ready.", need: "Pregnancy care"}
};
