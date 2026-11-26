// β-hCG calculator data
//
// Every threshold, interpretation, and clinical instruction below is taken
// verbatim or directly cited from:
//   - NICE NG126 (Ectopic pregnancy and miscarriage: diagnosis and initial
//     management, published 17 April 2019, last updated 17 June 2026)
//   - RCOG/AEPU Green-top Guideline No. 21 (Diagnosis and Management of
//     Ectopic Pregnancy, November 2016; BJOG 2016;123:e15–e55)
//
// Section numbers refer to the source recommendations. Where text is
// reproduced from the guideline it is marked with a leading citation.

export const CALCULATOR_SCENARIOS = [
  {
    id: "PUL",
    title: "Pregnancy of unknown location",
    subtitle: "2 serum hCG levels ≥48 h apart",
    source: "NICE NG126 1.8.5–1.8.9",
    color: { accent: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
    description: "Use serial hCG to determine subsequent management of a pregnancy of unknown location.",
    pdfs: [
      { label: "NICE NG126", url: "/guidelines/ectopic-pregnancy-and-miscarriage-diagnosis-and-initial-management-pdf-66141662244037.pdf" },
    ],
  },
  {
    id: "ECTOPIC_DECISION",
    title: "Tubal ectopic, initial management",
    subtitle: "Decide expectant / methotrexate / surgery",
    source: "NICE NG126 1.14.1–1.15.3 · RCOG GTG21 5.1",
    color: { accent: "bg-rose-500", text: "text-rose-700", bg: "bg-rose-50", border: "border-rose-200" },
    description: "Allocate a woman with an ultrasound-diagnosed tubal ectopic pregnancy to expectant, medical or surgical management.",
    pdfs: [
      { label: "NICE NG126", url: "/guidelines/ectopic-pregnancy-and-miscarriage-diagnosis-and-initial-management-pdf-66141662244037.pdf" },
      { label: "RCOG GTG21", url: "/guidelines/BJOG - 2016 -  - Diagnosis and Management of Ectopic Pregnancy.pdf" },
    ],
  },
  {
    id: "EXPECTANT_SURVEILLANCE",
    title: "Expectant management, surveillance",
    subtitle: "Serial hCG on days 2, 4 and 7",
    source: "NICE NG126 1.14.3",
    color: { accent: "bg-teal-500", text: "text-teal-700", bg: "bg-teal-50", border: "border-teal-200" },
    description: "Interpret serial hCG during expectant management of a tubal ectopic pregnancy.",
    pdfs: [
      { label: "NICE NG126", url: "/guidelines/ectopic-pregnancy-and-miscarriage-diagnosis-and-initial-management-pdf-66141662244037.pdf" },
      { label: "RCOG GTG21", url: "/guidelines/BJOG - 2016 -  - Diagnosis and Management of Ectopic Pregnancy.pdf" },
    ],
  },
  {
    id: "MTX_SURVEILLANCE",
    title: "Post-methotrexate surveillance",
    subtitle: "Day 4 and day 7 hCG after MTX",
    source: "NICE NG126 1.15.4 · RCOG GTG21 Appendix II",
    color: { accent: "bg-violet-500", text: "text-violet-700", bg: "bg-violet-50", border: "border-violet-200" },
    description: "Interpret day 4 → day 7 hCG following single-dose methotrexate for tubal ectopic pregnancy.",
    pdfs: [
      { label: "NICE NG126", url: "/guidelines/ectopic-pregnancy-and-miscarriage-diagnosis-and-initial-management-pdf-66141662244037.pdf" },
      { label: "RCOG GTG21", url: "/guidelines/BJOG - 2016 -  - Diagnosis and Management of Ectopic Pregnancy.pdf" },
    ],
  },
  {
    id: "VTE_RISK",
    title: "VTE risk score",
    subtitle: "Antenatal & postnatal thromboprophylaxis",
    source: "RCOG GTG37a Appendix III (April 2015)",
    color: { accent: "bg-indigo-500", text: "text-indigo-700", bg: "bg-indigo-50", border: "border-indigo-200" },
    description: "Formal VTE risk assessment with numerical scoring for pregnant and postpartum women.",
    pdfs: [
      { label: "RCOG GTG37a", url: "/guidelines/gtg-37a.pdf" },
    ],
  },
  {
    id: "PUQE",
    title: "PUQE Score",
    subtitle: "Severity of nausea & vomiting in pregnancy",
    source: "RCOG GTG69 · Pregnancy-Unique Quantification of Emesis",
    color: { accent: "bg-orange-500", text: "text-orange-700", bg: "bg-orange-50", border: "border-orange-200" },
    description: "3-question validated tool to classify NVP severity and guide management setting.",
    pdfs: [
      { label: "RCOG GTG69", url: "https://obgyn.onlinelibrary.wiley.com/doi/epdf/10.1111/1471-0528.17739" },
    ],
  },
  {
    id: "RMI",
    title: "Risk of Malignancy Index (RMI I)",
    subtitle: "Triage an ovarian mass: U × M × CA125",
    source: "RCOG GTG62 & GTG34 · RMI I",
    color: { accent: "bg-fuchsia-500", text: "text-fuchsia-700", bg: "bg-fuchsia-50", border: "border-fuchsia-200" },
    description: "Combine ultrasound features, menopausal status and CA125 into the RMI I score to triage referral of an ovarian mass to gynaecological oncology.",
    pdfs: [
      { label: "RCOG GTG62", url: "https://www.rcog.org.uk/guidance/browse-all-guidance/green-top-guidelines/management-of-suspected-ovarian-masses-in-premenopausal-women-green-top-guideline-no-62/" },
      { label: "RCOG GTG34", url: "https://www.rcog.org.uk/guidance/browse-all-guidance/green-top-guidelines/ovarian-cysts-in-postmenopausal-women-green-top-guideline-no-34/" },
    ],
  },
  {
    id: "CORD_GAS",
    title: "Umbilical cord gas interpretation",
    subtitle: "Arterial pH, pCO₂, base deficit ± venous & lactate",
    source: "Olofsson, AJOG 2023;228(5S):S1222–40 · Armstrong & Stenson 2007 · Riley & Johnson 1993",
    color: { accent: "bg-cyan-500", text: "text-cyan-700", bg: "bg-cyan-50", border: "border-cyan-200" },
    description: "Interpret paired umbilical cord blood gases: grade acidaemia, flag significant metabolic acidosis (pH <7.00 with base deficit ≥12), classify respiratory vs metabolic, and validate the arterial sample.",
    pdfs: [
      { label: "Olofsson, AJOG 2023", url: "https://doi.org/10.1016/j.ajog.2022.07.001" },
      { label: "Armstrong & Stenson 2007", url: "https://doi.org/10.1136/adc.2006.099846" },
    ],
  },
];

// ──────────────────────────────────────────────────────────────────────
// Scenario 1 — PUL serial hCG (NG126 1.8.5–1.8.9)
// ──────────────────────────────────────────────────────────────────────

// Clinical-symptom override — NG126 1.8.3, 1.8.6, 1.14.2
//   "Place more importance on clinical symptoms than on serum hCG results;
//    review the woman's condition if any symptoms change."
//   "Regardless of serum hCG levels, give written information about what
//    to do if new or worsening symptoms occur, including how to access
//    emergency care 24 hours a day."
export function symptomOverride({ worseningPain, heavyBleeding, haemodynamicInstability }) {
  if (!worseningPain && !heavyBleeding && !haemodynamicInstability) return null;
  const triggers = [];
  if (haemodynamicInstability) triggers.push("haemodynamic instability");
  if (worseningPain) triggers.push("worsening pain");
  if (heavyBleeding) triggers.push("heavy vaginal bleeding");
  return {
    category: "SYMPTOM_OVERRIDE",
    title: haemodynamicInstability
      ? "Emergency — resuscitate and arrange immediate surgical review"
      : "Refer for clinical review — symptoms override biochemistry",
    color: "text-red-700",
    bg: "bg-red-50",
    border: "border-red-200",
    summary: `Reported: ${triggers.join(", ")}.`,
    detail:
      "NICE NG126 1.8.3: place more importance on clinical symptoms than on serum hCG results; review the woman's condition if any symptoms change. 1.8.6: regardless of serum hCG levels, give written information about what to do if new or worsening symptoms occur, including how to access emergency care 24 hours a day.",
    actions: haemodynamicInstability
      ? [
          "Resuscitate (IV access, fluids, group & save / crossmatch).",
          "Arrange immediate senior gynaecology and theatre review for suspected ruptured ectopic.",
        ]
      : [
          "Bring the woman in for clinical review now — do not wait for the next scheduled hCG.",
          "Repeat TVS if not already done today.",
          "Manage symptoms and arrange senior gynaecology review.",
        ],
    citation: "NICE NG126 1.8.3 & 1.8.6",
  };
}

// TVS-based PUL triage — NG126 1.5.1, the guideline's definition of a
// pregnancy of unknown location, and 1.7.1 to 1.7.4
//   IUP seen on TVS → no longer a PUL.
//   Adnexal mass / free fluid on TVS → suspected ectopic, leaves the PUL pathway.
//   Only if TVS is non-diagnostic does the serial-hCG algorithm apply.
export function pulTvsTriage({ tvsDone, iupSeen, adnexalMassOrFreeFluid }) {
  if (!tvsDone) {
    return {
      category: "TVS_PENDING",
      title: "Arrange transvaginal ultrasound",
      color: "text-amber-700",
      bg: "bg-amber-50",
      border: "border-amber-200",
      summary: "TVS is the first-line diagnostic test before serial hCG.",
      detail:
        "NICE NG126 1.5.1: offer women who attend an early pregnancy assessment service a transvaginal ultrasound scan to identify the location of the pregnancy and whether there is a fetal pole and heartbeat. 1.8.4: use serum hCG measurements only for assessing trophoblastic proliferation, to help determine subsequent management.",
      actions: ["Arrange TVS in the early pregnancy assessment service."],
      citation: "NICE NG126 1.5.1",
    };
  }
  if (iupSeen) {
    return {
      category: "IUP_CONFIRMED",
      title: "Intrauterine pregnancy seen, not a PUL",
      color: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      summary: "Manage as confirmed IUP — serial hCG is not indicated.",
      detail:
        "NICE NG126 defines a pregnancy of unknown location as a positive pregnancy test with no intrauterine or extrauterine pregnancy seen on transvaginal ultrasound scan (terms used in this guideline). Once an intrauterine pregnancy is seen, that definition no longer applies.",
      actions: [
        "Manage according to viability findings (viable IUP → routine antenatal care; non-viable IUP → miscarriage pathway).",
      ],
      citation: "NICE NG126, terms used in this guideline",
    };
  }
  if (adnexalMassOrFreeFluid) {
    return {
      category: "SUSPECTED_ECTOPIC",
      title: "Adnexal mass or free fluid, suspected ectopic",
      color: "text-rose-700",
      bg: "bg-rose-50",
      border: "border-rose-200",
      summary: "Leave the PUL pathway and use the tubal ectopic decision calculator.",
      detail:
        "NICE NG126 1.7.1 to 1.7.4: an adnexal mass moving separately to the ovary containing a gestational sac with a yolk sac, or with a fetal pole, indicates a tubal ectopic pregnancy. An empty gestational sac (tubal ring) or a complex inhomogeneous adnexal mass indicates a high probability, and free fluid may represent haemoperitoneum. For these features, take into account the other scan findings, the clinical presentation and serum hCG before making a diagnosis.",
      actions: [
        "Use the Tubal ectopic — initial management calculator.",
        "Senior gynaecology review.",
      ],
      citation: "NICE NG126 1.7.1 to 1.7.4",
    };
  }
  return null; // TVS done, non-diagnostic → proceed to serial-hCG algorithm
}

export function interpretPUL({ hcg1, hcg2, hoursBetween }) {
  // NG126 1.8.5: "Take 2 serum hCG measurements as near as possible to
  // 48 hours apart (but no earlier) to determine subsequent management
  // of a pregnancy of unknown location."
  if (hoursBetween < 48) {
    return {
      category: "INVALID",
      title: "Repeat sample taken too early",
      color: "text-gray-700",
      bg: "bg-gray-50",
      border: "border-gray-200",
      summary: "Samples must be taken at least 48 hours apart.",
      detail:
        "NICE NG126 1.8.5: take 2 serum hCG measurements as near as possible to 48 hours apart (but no earlier) to determine subsequent management of a pregnancy of unknown location.",
      actions: [],
      citation: "NICE NG126 1.8.5",
    };
  }

  const percentChange = ((hcg2 - hcg1) / hcg1) * 100;

  if (percentChange > 63) {
    // NG126 1.8.7
    return {
      category: "LIKELY_IUP",
      title: "Likely developing intrauterine pregnancy",
      color: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      summary: `Rise of ${percentChange.toFixed(0)}% in ${hoursBetween.toFixed(0)} h (>63% threshold).`,
      detail:
        "NICE NG126 1.8.7: she is likely to have a developing intrauterine pregnancy (although the possibility of an ectopic pregnancy cannot be excluded).",
      actions: [
        "Offer a transvaginal ultrasound scan to determine the location of the pregnancy between 7 and 14 days later.",
        hcg2 >= 1500
          ? "hCG ≥1,500 IU/L — consider an earlier scan (NG126 1.8.7)."
          : "Consider an earlier scan if hCG reaches ≥1,500 IU/L.",
        "If a viable intrauterine pregnancy is confirmed, offer routine antenatal care.",
        "If a viable intrauterine pregnancy is not confirmed, refer for immediate clinical review by a senior gynaecologist.",
      ],
      citation: "NICE NG126 1.8.7",
    };
  }

  if (percentChange < -50) {
    // NG126 1.8.8
    return {
      category: "LIKELY_FAILING",
      title: "Pregnancy unlikely to continue",
      color: "text-blue-700",
      bg: "bg-blue-50",
      border: "border-blue-200",
      summary: `Fall of ${Math.abs(percentChange).toFixed(0)}% in ${hoursBetween.toFixed(0)} h (>50% threshold).`,
      detail:
        "NICE NG126 1.8.8: inform her that the pregnancy is unlikely to continue but that this is not confirmed.",
      actions: [
        "Provide oral and written information about where she can access support and counselling services.",
        "Ask her to take a urine pregnancy test 14 days after the second serum hCG test.",
        "If the test is negative, no further action is necessary.",
        "If the test is positive, she should return to the early pregnancy assessment service for clinical review within 24 hours.",
      ],
      citation: "NICE NG126 1.8.8",
    };
  }

  // NG126 1.8.9: fall <50% OR rise <63%
  return {
    category: "SUSPICIOUS",
    title: "Refer for clinical review within 24 hours",
    color: "text-red-700",
    bg: "bg-red-50",
    border: "border-red-200",
    summary:
      percentChange >= 0
        ? `Rise of ${percentChange.toFixed(0)}% in ${hoursBetween.toFixed(0)} h (<63% threshold).`
        : `Fall of ${Math.abs(percentChange).toFixed(0)}% in ${hoursBetween.toFixed(0)} h (<50% threshold).`,
    detail:
      "NICE NG126 1.8.9: for a woman with a decrease in serum hCG levels less than 50%, or an increase less than 63%, refer her for clinical review in the early pregnancy assessment service within 24 hours.",
    actions: [
      "Refer for clinical review in the early pregnancy assessment service within 24 hours.",
      "Regardless of serum hCG levels, give written information about what to do if new or worsening symptoms occur, including how to access emergency care 24 hours a day (1.8.6).",
    ],
    citation: "NICE NG126 1.8.9",
  };
}

export const PUL_CAVEATS = [
  "NICE NG126 1.8.2: do not use serum hCG measurements to determine the location of the pregnancy.",
  "NICE NG126 1.8.3: place more importance on clinical symptoms than on serum hCG results; review the woman's condition if any symptoms change.",
  "NICE NG126 1.8.10: do not use serum progesterone measurements as an adjunct.",
];

// ──────────────────────────────────────────────────────────────────────
// Scenario 2 — Tubal ectopic, initial management decision
// (NG126 1.14.1, 1.14.2, 1.15.1, 1.15.2, 1.15.3; GTG21 5.1, Appendix III)
// ──────────────────────────────────────────────────────────────────────

export function interpretEctopicDecision({
  hcg,
  massSize,            // mm
  clinicallyStable,    // bool — 1.14.1 and 1.14.2 gate for expectant management
  significantPain,     // bool
  painFree,            // bool — stricter than "no significant pain" (1.15.1)
  fetalHeartbeat,      // bool
  iupExcluded,         // bool — confirmed no IUP on ultrasound
  canReturnFollowUp,   // bool
}) {
  // Clinical instability is not an NG126 treatment-allocation criterion, but it
  // rules out both expectant management (1.14.1 and 1.14.2 require a
  // clinically stable woman) and methotrexate (GTG21 Appendix III lists
  // haemodynamic instability as a contraindication).
  if (clinicallyStable === false) {
    return {
      pathways: [
        {
          id: "UNSTABLE",
          title: "Not clinically stable, urgent surgical assessment",
          color: "text-rose-700",
          bg: "bg-rose-50",
          border: "border-rose-300",
          rationale: ["Not clinically stable"],
          detail:
            "NICE NG126 1.14.1 and 1.14.2 offer expectant management only to women who are clinically stable and pain free. RCOG GTG21 Appendix III lists haemodynamic instability as a contraindication to methotrexate.",
          actions: [
            "Escalate to senior gynaecology review: expectant and medical management do not apply while she is unstable.",
            "RCOG GTG21 5.1.1: when surgery is indicated, perform laparoscopically whenever possible, taking into account the condition of the woman and complexity of the procedure (NG126 1.16.1).",
          ],
          citation: "NICE NG126 1.14.1 · RCOG GTG21 Appendix III",
        },
      ],
      citation: "NICE NG126 1.14.1 · RCOG GTG21 Appendix III",
    };
  }
  // NG126 1.15.2 — surgery first-line if ANY of:
  //   significant pain
  //   adnexal mass ≥35 mm
  //   fetal heartbeat visible
  //   hCG ≥5,000 IU/L
  //   unable to return for follow-up
  const surgeryReasons = [];
  if (significantPain) surgeryReasons.push("Significant pain");
  if (massSize >= 35) surgeryReasons.push(`Adnexal mass ${massSize} mm (≥35 mm)`);
  if (fetalHeartbeat) surgeryReasons.push("Fetal heartbeat visible on ultrasound scan");
  if (hcg >= 5000) surgeryReasons.push(`Serum hCG ${hcg} IU/L (≥5,000)`);
  if (!canReturnFollowUp) surgeryReasons.push("Unable to return for follow-up after methotrexate");

  if (surgeryReasons.length > 0) {
    return {
      pathways: [
        {
          id: "SURGERY",
          title: "Surgery, first-line",
          color: "text-rose-700",
          bg: "bg-rose-50",
          border: "border-rose-300",
          rationale: surgeryReasons,
          detail:
            "NICE NG126 1.15.2: offer surgery as a first-line treatment to women who are unable to return for follow-up after methotrexate treatment or who have an ectopic pregnancy and significant pain, or an adnexal mass of 35 mm or larger, or a fetal heartbeat visible on ultrasound, or a serum hCG level of 5,000 IU/L or more.",
          actions: [
            "RCOG GTG21 5.1.1: when surgery is indicated, perform laparoscopically whenever possible, taking into account the condition of the woman and complexity of the procedure (NG126 1.16.1).",
            "RCOG GTG21: in the presence of a healthy contralateral tube, salpingectomy should be performed in preference to salpingotomy.",
            "Consider salpingotomy if the contralateral tube is damaged or there are other risk factors for infertility (NG126 1.17.2).",
          ],
          citation: "NICE NG126 1.15.2",
        },
      ],
      citation: "NICE NG126 1.15.2",
    };
  }

  // Beyond this point: stable, pain-free, mass <35 mm, no FH, can follow up.
  // Now stratify by hCG.

  if (!iupExcluded) {
    return {
      pathways: [
        {
          id: "EXCLUDE_IUP",
          title: "Exclude intrauterine pregnancy before treatment",
          color: "text-amber-700",
          bg: "bg-amber-50",
          border: "border-amber-300",
          rationale: ["No intrauterine pregnancy confirmed on ultrasound"],
          detail:
            "NICE NG126 1.15.1: methotrexate is offered only when there is no intrauterine pregnancy as confirmed on ultrasound scan. RCOG GTG21 5.1.2: methotrexate should never be given at the first visit unless the diagnosis of ectopic pregnancy is absolutely clear and a viable intrauterine pregnancy has been excluded.",
          actions: [
            "Confirm absence of intrauterine pregnancy on ultrasound scan before considering medical management.",
            "If diagnosis is uncertain, repeat hCG in 48 hours (GTG21 5.1.2) — if hCG falls, expectant management may be appropriate; if it rises at a rate consistent with a viable IUP, repeat scan before any methotrexate is given.",
          ],
          citation: "NICE NG126 1.15.1 / RCOG GTG21 5.1.2",
        },
      ],
      citation: "NICE NG126 1.15.1",
    };
  }

  // NG126 1.14.1 and 1.14.2 both require the woman to be clinically stable
  // AND pain free. "No significant pain" (1.15.1) is a lower bar, so a woman
  // with some pain that is not significant can still be offered methotrexate
  // while expectant management no longer applies to her.
  const expectantBlocked = painFree === false;
  const expectantIneligible = {
    id: "EXPECTANT_NOT_ELIGIBLE",
    title: "Expectant management, not eligible",
    color: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-300",
    rationale: ["Not pain free"],
    detail:
      "NICE NG126 1.14.1 and 1.14.2 offer or consider expectant management only for women who are clinically stable and pain free. She has pain, so expectant management does not apply. 1.15.1 sets the lower bar of no significant pain, so methotrexate may still be an option.",
    actions: [
      "Reassess her pain: if it becomes significant, offer surgery as a first-line treatment (NG126 1.15.2).",
    ],
    citation: "NICE NG126 1.14.1 and 1.14.2",
  };

  // hCG ≤1,000 — Expectant OFFER (NG126 1.14.1) + MTX OFFER (1.15.1)
  if (hcg <= 1000) {
    return {
      pathways: [
        expectantBlocked ? expectantIneligible : {
          id: "EXPECTANT_OFFER",
          title: "Expectant management, offer",
          color: "text-teal-700",
          bg: "bg-teal-50",
          border: "border-teal-300",
          rationale: [
            "Clinically stable and pain-free",
            `Tubal ectopic <35 mm with no visible heartbeat`,
            `Serum hCG ${hcg} IU/L (≤1,000)`,
            "Able to return for follow-up",
          ],
          detail:
            "NICE NG126 1.14.1: offer expectant management to women who are clinically stable and pain free, have a tubal ectopic pregnancy measuring less than 35 mm with no visible heartbeat on transvaginal ultrasound, have serum hCG levels of 1,000 IU/L or less, and are able to return for follow-up.",
          actions: [
            "Repeat hCG on days 2, 4 and 7 (NG126 1.14.3).",
            "If hCG drops by 15% or more from the previous value, repeat weekly until <20 IU/L.",
            "If hCG does not fall by 15%, stays the same, or rises — review clinical condition and seek senior advice.",
          ],
          citation: "NICE NG126 1.14.1",
        },
        {
          id: "MTX_ALSO_OPTION",
          title: "Methotrexate, also an option",
          color: "text-violet-700",
          bg: "bg-violet-50",
          border: "border-violet-300",
          rationale: [
            "Meets all NG126 1.15.1 criteria",
            `Serum hCG ${hcg} IU/L (<1,500)`,
          ],
          detail:
            "NICE NG126 1.15.1: offer systemic methotrexate to women who have no significant pain, an unruptured tubal ectopic <35 mm with no visible heartbeat, serum hCG <1,500 IU/L, no intrauterine pregnancy, and are able to return for follow-up.",
          actions: [
            "Methotrexate 50 mg/m² IM (single-dose protocol — RCOG GTG21 App II).",
            "Repeat hCG on days 4 and 7 after treatment (NG126 1.15.4).",
            "Advise: avoid alcohol and folate-containing vitamins during treatment (GTG21 5.1.2).",
            "Advise: wait at least 3 months before trying to conceive (GTG21 8).",
          ],
          citation: "NICE NG126 1.15.1",
        },
      ],
      citation: "NICE NG126 1.14.1 and 1.15.1",
    };
  }

  // hCG 1,001–1,499 — Expectant CONSIDER (1.14.2) + MTX OFFER (1.15.1)
  if (hcg < 1500) {
    return {
      pathways: [
        expectantBlocked ? expectantIneligible : {
          id: "EXPECTANT_CONSIDER",
          title: "Expectant management, consider",
          color: "text-teal-700",
          bg: "bg-teal-50",
          border: "border-teal-300",
          rationale: [
            "Clinically stable and pain-free",
            "Tubal ectopic <35 mm with no visible heartbeat",
            `Serum hCG ${hcg} IU/L (1,000–1,500)`,
            "Able to return for follow-up",
          ],
          detail:
            "NICE NG126 1.14.2: consider expectant management as an option for women who are clinically stable and pain free, have a tubal ectopic pregnancy <35 mm with no visible heartbeat, have serum hCG above 1,000 IU/L and below 1,500 IU/L, and are able to return for follow-up.",
          actions: [
            "Repeat hCG on days 2, 4 and 7 (NG126 1.14.3).",
            "If drop ≥15% from previous value, repeat weekly until <20 IU/L.",
            "If does not fall by 15%, plateau, or rises — senior review.",
          ],
          citation: "NICE NG126 1.14.2",
        },
        {
          id: "MTX_OFFER",
          title: "Methotrexate, offer",
          color: "text-violet-700",
          bg: "bg-violet-50",
          border: "border-violet-300",
          rationale: [
            "Meets all NG126 1.15.1 criteria",
            `Serum hCG ${hcg} IU/L (<1,500)`,
          ],
          detail:
            "NICE NG126 1.15.1: offer systemic methotrexate. Offer surgery where treatment with methotrexate is not acceptable to the woman.",
          actions: [
            "Methotrexate 50 mg/m² IM (single-dose protocol — RCOG GTG21 App II).",
            "Repeat hCG on days 4 and 7 after treatment.",
            "Avoid alcohol and folate-containing vitamins.",
            "Wait at least 3 months before trying to conceive.",
          ],
          citation: "NICE NG126 1.15.1",
        },
      ],
      citation: "NICE NG126 1.14.2 and 1.15.1",
    };
  }

  // hCG 1,500–<5,000 — choice MTX or surgery (1.15.3)
  return {
    pathways: [
      {
        id: "MTX_CHOICE",
        title: "Methotrexate or surgery, woman's choice",
        color: "text-violet-700",
        bg: "bg-violet-50",
        border: "border-violet-300",
        rationale: [
          "No significant pain",
          "Unruptured ectopic <35 mm with no visible heartbeat",
          "No intrauterine pregnancy on ultrasound",
          `Serum hCG ${hcg} IU/L (1,500–<5,000)`,
          "Able to return for follow-up",
        ],
        detail:
          "NICE NG126 1.15.3: offer the choice of either methotrexate or surgical management to women who have a serum hCG of at least 1,500 IU/L and less than 5,000 IU/L. Advise women who choose methotrexate that their chance of needing further intervention is increased and they may need to be urgently admitted if their condition deteriorates.",
        actions: [
          "Discuss methotrexate vs surgical management; document her informed choice.",
          "If methotrexate: 50 mg/m² IM; repeat hCG days 4 and 7 (NG126 1.15.4).",
          "If surgery: laparoscopic salpingectomy is preferred where contralateral tube is healthy (NG126 1.17.1).",
        ],
        citation: "NICE NG126 1.15.3",
      },
    ],
    citation: "NICE NG126 1.15.3",
  };
}

export const MTX_CONTRAINDICATIONS = [
  "Haemodynamic instability",
  "Presence of an intrauterine pregnancy",
  "Breastfeeding",
  "Unable to comply with follow-up",
  "Known sensitivity to methotrexate",
  "Chronic liver disease",
  "Pre-existing blood dyscrasia",
  "Active pulmonary disease",
  "Immunodeficiency",
  "Peptic ulcer disease",
];
// Source: RCOG GTG21 Appendix III.

// ──────────────────────────────────────────────────────────────────────
// Scenario 3 — Expectant management surveillance (NG126 1.14.3)
// ──────────────────────────────────────────────────────────────────────

export function interpretExpectantStep({ previous, current, dayLabel }) {
  if (!previous || !current) return null;
  const pctChange = ((current - previous) / previous) * 100;
  const drop = -pctChange; // positive number if fallen

  if (current < 20) {
    return {
      category: "RESOLVED",
      title: "Resolution",
      color: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-300",
      summary: `${dayLabel}: hCG ${current} IU/L (<20).`,
      detail:
        "NICE NG126 1.14.3: repeat weekly until a negative result (<20 IU/L) is obtained.",
      citation: "NICE NG126 1.14.3",
    };
  }

  if (drop >= 15) {
    return {
      category: "FALLING_OK",
      title: "Falling appropriately, continue",
      color: "text-teal-700",
      bg: "bg-teal-50",
      border: "border-teal-300",
      summary: `${dayLabel}: ${drop.toFixed(0)}% fall from previous value (≥15%).`,
      detail:
        "NICE NG126 1.14.3: if hCG levels drop by 15% or more from the previous value on days 2, 4 and 7, then repeat weekly until a negative result (less than 20 IU/L) is obtained.",
      citation: "NICE NG126 1.14.3",
    };
  }

  return {
    category: "SENIOR_REVIEW",
    title: "Senior review needed",
    color: "text-rose-700",
    bg: "bg-rose-50",
    border: "border-rose-300",
    summary:
      pctChange >= 0
        ? `${dayLabel}: ${pctChange.toFixed(0)}% rise from previous value.`
        : `${dayLabel}: only ${drop.toFixed(0)}% fall (<15%).`,
    detail:
      "NICE NG126 1.14.3: if hCG levels do not fall by 15%, stay the same or rise from the previous value, review the woman's clinical condition and seek senior advice to help decide further management.",
    citation: "NICE NG126 1.14.3",
  };
}

// ──────────────────────────────────────────────────────────────────────
// Scenario 4 — Post-MTX surveillance
// (NG126 1.15.4, RCOG GTG21 Appendix II)
// ──────────────────────────────────────────────────────────────────────

export function interpretMtxStep({ day1, day4, day7 }) {
  if (day1 == null || day4 == null || day7 == null) return null;
  const pctChange = ((day7 - day4) / day4) * 100;
  const drop = -pctChange;

  if (day7 < 15) {
    return {
      category: "RESOLVING",
      title: "Approaching resolution",
      color: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-300",
      summary: `Day 7 hCG ${day7} IU/L (<15).`,
      detail:
        "RCOG GTG21 Appendix II: continue weekly hCG until levels less than 15 IU/L.",
      citation: "RCOG GTG21 Appendix II",
    };
  }

  if (drop > 15) {
    return {
      category: "DROP_OK",
      title: "Falling appropriately, continue weekly",
      color: "text-teal-700",
      bg: "bg-teal-50",
      border: "border-teal-300",
      summary: `Day 4 → Day 7: ${drop.toFixed(0)}% fall (>15%).`,
      detail:
        "RCOG GTG21 Appendix II: if β-hCG decrease >15% days 4–7, repeat β-hCG weekly until levels <15 IU/L. NICE NG126 1.15.4: take 1 serum hCG measurement per week until a negative result is obtained.",
      citation: "NICE NG126 1.15.4 · RCOG GTG21 App II",
    };
  }

  if (pctChange >= 0) {
    return {
      category: "PLATEAU_RISE",
      title: "Plateau or rise, reassess",
      color: "text-rose-700",
      bg: "bg-rose-50",
      border: "border-rose-300",
      summary: `Day 4 → Day 7: ${pctChange.toFixed(0)}% ${pctChange === 0 ? "no change" : "rise"}.`,
      detail:
        "NICE NG126 1.15.4: if hCG levels plateau or rise, reassess the woman's condition for further treatment.",
      citation: "NICE NG126 1.15.4",
    };
  }

  // Drop ≤15%
  return {
    category: "INADEQUATE_DROP",
    title: "Inadequate fall, consider second dose",
    color: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-300",
    summary: `Day 4 → Day 7: only ${drop.toFixed(0)}% fall (≤15%).`,
    detail:
      "RCOG GTG21 Appendix II: if β-hCG decrease <15% days 4–7, repeat TVS and methotrexate 50 mg/m² if still fulfils criteria for medical management.",
    citation: "RCOG GTG21 Appendix II",
  };
}

export const MTX_GENERAL_ADVICE = [
  "RCOG GTG21 5.1.2: avoid alcohol and folate-containing vitamins during treatment.",
  "RCOG GTG21 8: wait at least 3 months before trying to conceive again.",
  "NICE NG126 1.15.4: take 2 serum hCG measurements in the first week (days 4 and 7) after treatment, then 1 per week until a negative result is obtained.",
];

// ──────────────────────────────────────────────────────────────────────
// Scenario 5 — VTE risk score (RCOG GTG37a, April 2015)
// Risk factors and scores taken verbatim from Appendix III, page 36.
// Thresholds for management from the box at the top of Appendix III.
// ──────────────────────────────────────────────────────────────────────

// Group labels and risk factors exactly as listed in GTG37a Appendix III.
// Items marked phase-specific match the parenthetical notes in the table
// or the antenatal vs postnatal columns of Appendix I (pages 33).

export const VTE_RISK_FACTORS = [
  // ─── Pre-existing risk factors ────────────────────────────────────
  {
    group: "Pre-existing",
    id: "previous_vte_not_major_surgery",
    label: "Previous VTE (except a single event related to major surgery)",
    score: 4,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "previous_vte_major_surgery",
    label: "Previous VTE provoked by major surgery",
    score: 3,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "high_risk_thrombophilia",
    label: "Known high-risk thrombophilia",
    note: "Antithrombin / protein C / protein S deficiency; compound or homozygous for low-risk thrombophilias.",
    score: 3,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "medical_comorbidities",
    label: "Medical comorbidities",
    note: "Cancer; heart failure; active SLE, inflammatory polyarthropathy or IBD; nephrotic syndrome; type I diabetes mellitus with nephropathy; sickle cell disease; current intravenous drug user.",
    score: 3,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "family_history_vte",
    label: "Family history of unprovoked or estrogen-related VTE in first-degree relative",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "low_risk_thrombophilia",
    label: "Known low-risk thrombophilia (no VTE)",
    note: "Heterozygous for factor V Leiden or prothrombin G20210A. If a first-degree relative has had VTE, postpartum prophylaxis should be continued for 6 weeks (Appendix III, footnote a).",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "age_over_35",
    label: "Age > 35 years",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "bmi_30_to_39",
    label: "Obesity: BMI ≥ 30 kg/m² (below 40)",
    note: "Based on booking weight. BMI ≥ 30 scores 1; BMI ≥ 40 scores 2 (only tick one).",
    score: 1,
    phases: ["antenatal", "postnatal"],
    exclusiveWith: ["bmi_40_plus"],
  },
  {
    group: "Pre-existing",
    id: "bmi_40_plus",
    label: "Obesity: BMI ≥ 40 kg/m²",
    note: "Based on booking weight.",
    score: 2,
    phases: ["antenatal", "postnatal"],
    exclusiveWith: ["bmi_30_to_39"],
  },
  {
    group: "Pre-existing",
    id: "parity_3_plus",
    label: "Parity ≥ 3",
    note: "A woman becomes para 3 after her third delivery.",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "smoker",
    label: "Smoker",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Pre-existing",
    id: "gross_varicose_veins",
    label: "Gross varicose veins",
    note: "Symptomatic, above knee or with associated phlebitis/oedema/skin changes.",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },

  // ─── Obstetric risk factors ───────────────────────────────────────
  {
    group: "Obstetric",
    id: "pre_eclampsia",
    label: "Pre-eclampsia in current pregnancy",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Obstetric",
    id: "art_ivf",
    label: "ART / IVF",
    note: "Antenatal only.",
    score: 1,
    phases: ["antenatal"],
  },
  {
    group: "Obstetric",
    id: "multiple_pregnancy",
    label: "Multiple pregnancy",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Obstetric",
    id: "cs_in_labour",
    label: "Caesarean section in labour",
    score: 2,
    phases: ["postnatal"],
  },
  {
    group: "Obstetric",
    id: "elective_cs",
    label: "Elective caesarean section",
    score: 1,
    phases: ["postnatal"],
  },
  {
    group: "Obstetric",
    id: "mid_cavity_rotational",
    label: "Mid-cavity or rotational operative delivery",
    score: 1,
    phases: ["postnatal"],
  },
  {
    group: "Obstetric",
    id: "prolonged_labour",
    label: "Prolonged labour (> 24 hours)",
    score: 1,
    phases: ["postnatal"],
  },
  {
    group: "Obstetric",
    id: "pph",
    label: "PPH (> 1 litre or transfusion)",
    score: 1,
    phases: ["postnatal"],
  },
  {
    group: "Obstetric",
    id: "preterm_birth",
    label: "Preterm birth < 37+0 weeks in current pregnancy",
    score: 1,
    phases: ["postnatal"],
  },
  {
    group: "Obstetric",
    id: "stillbirth",
    label: "Stillbirth in current pregnancy",
    score: 1,
    phases: ["postnatal"],
  },

  // ─── Transient risk factors ───────────────────────────────────────
  {
    group: "Transient",
    id: "surgical_procedure",
    label: "Any surgical procedure in pregnancy or puerperium except immediate repair of the perineum (e.g. appendicectomy, postpartum sterilisation)",
    score: 3,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Transient",
    id: "hyperemesis",
    label: "Hyperemesis",
    score: 3,
    phases: ["antenatal"],
  },
  {
    group: "Transient",
    id: "ohss",
    label: "OHSS (first trimester only)",
    score: 4,
    phases: ["antenatal"],
  },
  {
    group: "Transient",
    id: "current_systemic_infection",
    label: "Current systemic infection",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
  {
    group: "Transient",
    id: "immobility_dehydration",
    label: "Immobility, dehydration",
    score: 1,
    phases: ["antenatal", "postnatal"],
  },
];

// GTG37a Appendix III — additional admission-based recommendations
export const VTE_ADMISSION_NOTES = [
  "If admitted to hospital antenatally, consider thromboprophylaxis.",
  "If prolonged admission (≥ 3 days) or readmission to hospital within the puerperium, consider thromboprophylaxis.",
];

export function interpretVteAntenatal(total) {
  // GTG37a Appendix III thresholds, verbatim:
  // "If total score ≥ 4 antenatally, consider thromboprophylaxis from the first trimester."
  // "If total score 3 antenatally, consider thromboprophylaxis from 28 weeks."
  // (else mobilisation and avoidance of dehydration — Appendix I, "LOWER RISK")
  if (total >= 4) {
    return {
      category: "HIGH",
      title: "Consider thromboprophylaxis from the first trimester",
      color: "text-rose-700",
      bg: "bg-rose-50",
      border: "border-rose-300",
      summary: `Antenatal score ${total} (≥ 4).`,
      detail:
        "RCOG GTG37a Appendix III: if total score ≥ 4 antenatally, consider thromboprophylaxis from the first trimester. Recommendation 4.1 also states: any woman with four or more current risk factors (other than previous VTE or thrombophilia) should be considered for prophylactic LMWH throughout the antenatal period and will usually require prophylactic LMWH for 6 weeks postnatally, but a postnatal risk reassessment should be made.",
      actions: [
        "Start LMWH from the first trimester at weight-appropriate prophylactic dose.",
        "Continue antenatally throughout pregnancy.",
        "Reassess postnatally — usually requires 6 weeks of postnatal LMWH.",
      ],
      citation: "RCOG GTG37a Appendix III · 4.1",
    };
  }
  if (total === 3) {
    return {
      category: "INTERMEDIATE_28W",
      title: "Consider thromboprophylaxis from 28 weeks",
      color: "text-amber-700",
      bg: "bg-amber-50",
      border: "border-amber-300",
      summary: "Antenatal score 3.",
      detail:
        "RCOG GTG37a Appendix III: if total score 3 antenatally, consider thromboprophylaxis from 28 weeks. Recommendation 4.1: any woman with three current risk factors (other than previous VTE or thrombophilia) should be considered for prophylactic LMWH from 28 weeks and will usually require prophylactic LMWH for 6 weeks postnatally.",
      actions: [
        "Start LMWH at 28 weeks at weight-appropriate prophylactic dose.",
        "Reassess postnatally — usually requires 6 weeks of postnatal LMWH.",
      ],
      citation: "RCOG GTG37a Appendix III · 4.1",
    };
  }
  return {
    category: "LOW",
    title: "Lower risk, mobilisation and avoidance of dehydration",
    color: "text-teal-700",
    bg: "bg-teal-50",
    border: "border-teal-300",
    summary: `Antenatal score ${total} (< 3).`,
    detail:
      "RCOG GTG37a Appendix I: lower-risk women should be advised on mobilisation and avoidance of dehydration. Risk assessment should be repeated if she is admitted to hospital or develops other intercurrent problems, and again intrapartum or immediately postpartum.",
    actions: [
      "No routine pharmacological thromboprophylaxis.",
      "Repeat risk assessment on admission and postpartum.",
    ],
    citation: "RCOG GTG37a Appendix I · 4.1",
  };
}

export function interpretVtePostnatal(total) {
  // GTG37a Appendix III:
  // "If total score ≥ 2 postnatally, consider thromboprophylaxis for at least 10 days."
  // 6 weeks (high-risk) vs 10 days (intermediate) distinction comes from 7.5 / Appendix IV.
  if (total >= 4) {
    return {
      category: "HIGH",
      title: "Consider at least 6 weeks of postnatal prophylactic LMWH",
      color: "text-rose-700",
      bg: "bg-rose-50",
      border: "border-rose-300",
      summary: `Postnatal score ${total} (≥ 4).`,
      detail:
        "RCOG GTG37a Appendix I categorises women requiring antenatal LMWH or with previous VTE / high-risk thrombophilia as HIGH RISK requiring at least 6 weeks of postnatal prophylactic LMWH. 7.5: thromboprophylaxis should be continued for 6 weeks in high-risk women and for 10 days in intermediate-risk women.",
      actions: [
        "Postnatal LMWH at weight-appropriate prophylactic dose for at least 6 weeks.",
        "Extend up to 6 weeks (or until risk factors resolve) if additional persistent risk factors lasting >10 days postpartum (prolonged admission, wound infection, surgery).",
      ],
      citation: "RCOG GTG37a 7.5 · Appendix I",
    };
  }
  if (total >= 2) {
    return {
      category: "INTERMEDIATE",
      title: "Consider thromboprophylaxis for at least 10 days postpartum",
      color: "text-amber-700",
      bg: "bg-amber-50",
      border: "border-amber-300",
      summary: `Postnatal score ${total} (≥ 2).`,
      detail:
        "RCOG GTG37a Appendix III: if total score ≥ 2 postnatally, consider thromboprophylaxis for at least 10 days. Recommendation 4.1: any woman with two current risk factors (other than previous VTE or thrombophilia) should be considered for prophylactic LMWH for at least 10 days postpartum.",
      actions: [
        "Postnatal LMWH at weight-appropriate prophylactic dose for at least 10 days.",
        "If risk factors persist or there are > 3 risk factors, consider extending thromboprophylaxis (Appendix I).",
      ],
      citation: "RCOG GTG37a Appendix III · 4.1",
    };
  }
  return {
    category: "LOW",
    title: "Lower risk, early mobilisation and avoidance of dehydration",
    color: "text-teal-700",
    bg: "bg-teal-50",
    border: "border-teal-300",
    summary: `Postnatal score ${total} (< 2).`,
    detail:
      "RCOG GTG37a Appendix I: early mobilisation and avoidance of dehydration.",
    actions: ["No routine pharmacological thromboprophylaxis."],
    citation: "RCOG GTG37a Appendix I",
  };
}

// LMWH prophylactic dosing — Table 3, GTG37a 8.1, verbatim.
// Weight bands and doses copied exactly.
export const LMWH_DOSE_BANDS = [
  { max: 50,  enoxaparin: "20 mg daily",     dalteparin: "2,500 units daily",  tinzaparin: "3,500 units daily" },
  { max: 90,  enoxaparin: "40 mg daily",     dalteparin: "5,000 units daily",  tinzaparin: "4,500 units daily" },
  { max: 130, enoxaparin: "60 mg daily*",    dalteparin: "7,500 units daily",  tinzaparin: "7,000 units daily*" },
  { max: 170, enoxaparin: "80 mg daily*",    dalteparin: "10,000 units daily", tinzaparin: "9,000 units daily*" },
  { max: Infinity, enoxaparin: "0.6 mg/kg/day*", dalteparin: "75 u/kg/day",   tinzaparin: "75 u/kg/day*" },
];
// * may be given in 2 divided doses (GTG37a Table 3 footnote).

export const LMWH_HIGH_PROPHYLACTIC_50_TO_90 = {
  enoxaparin: "40 mg 12-hourly",
  dalteparin: "5,000 units 12-hourly",
  tinzaparin: "4,500 units 12-hourly",
};
// Source: GTG37a Table 3, "High prophylactic dose for women weighing 50–90 kg".

export function lmwhDoseForWeight(weightKg) {
  if (!weightKg || weightKg <= 0) return null;
  for (const band of LMWH_DOSE_BANDS) {
    if (weightKg < band.max || band.max === Infinity) return band;
  }
  return null;
}

// GTG37a Appendix III — contraindications / cautions to LMWH, verbatim.
export const LMWH_CONTRAINDICATIONS = [
  "Known bleeding disorder (e.g. haemophilia, von Willebrand's disease or acquired coagulopathy)",
  "Active antenatal or postpartum bleeding",
  "Women considered at increased risk of major haemorrhage (e.g. placenta praevia)",
  "Thrombocytopenia (platelet count < 75 × 10⁹/L)",
  "Acute stroke in previous 4 weeks (haemorrhagic or ischaemic)",
  "Severe renal disease (GFR < 30 ml/minute/1.73m²)",
  "Severe liver disease (prothrombin time above normal range or known varices)",
  "Uncontrolled hypertension (blood pressure > 200 mmHg systolic or > 120 mmHg diastolic)",
];

export function puqeResult(score) {
  if (score <= 6)  return { title: "Mild NVP", summary: `Score ${score} / 15`, detail: "Women with mild NVP should be cared for in the community with antiemetics.", actions: ["First-line antiemetics: cyclizine, doxylamine/pyridoxine (Xonvea®), prochlorperazine, promethazine or chlorpromazine (doses in Rx)", "Do not suggest ginger: GTG69 found little or no efficacy in HG, and suggesting it may delay effective treatment", "Review if symptoms worsen, or if oral antiemetics or fluids are not tolerated"], citation: "RCOG GTG69 (2024)", color: "text-green-700", bg: "bg-green-50", border: "border-green-200" };
  if (score <= 12) return { title: "Moderate NVP", summary: `Score ${score} / 15`, detail: "Use ambulatory day care when community measures have failed, or if she cannot tolerate oral antiemetics or oral fluids.", actions: ["First line: cyclizine 50 mg PO, IM or IV 8-hourly; prochlorperazine 5–10 mg PO 6–8-hourly; promethazine 12.5–25 mg 4–8-hourly; doxylamine/pyridoxine 20/20 mg at night", "If one drug is not enough, combine antiemetics; second line: metoclopramide, domperidone or ondansetron", "Ambulatory care provides IV fluids, vitamins (especially thiamine) and parenteral antiemetics", "Consider admission if: unable to keep down oral antiemetics; dehydration or weight loss over 5% despite oral antiemetics; or a comorbidity that makes poor oral intake risky"], citation: "RCOG GTG69 (2024)", color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" };
  return { title: "Severe NVP / Hyperemesis Gravidarum", summary: `Score ${score} / 15`, detail: "Consider inpatient care, and admit if NVP continues despite ambulatory treatment. Give thiamine before any dextrose.", actions: ["IV fluids: 0.9% sodium chloride with added potassium chloride in each bag, guided by daily electrolytes", "Thiamine: oral 100 mg three times daily, or IV as vitamin B complex (Pabrinex®), before dextrose or parenteral nutrition", "Combine antiemetics; second line: metoclopramide 5–10 mg 8-hourly (IV by slow bolus over at least 3 min) or ondansetron 4 mg 8-hourly or 8 mg 12-hourly", "Third line, once standard therapy has failed: hydrocortisone 100 mg IV twice daily, then prednisolone 40–50 mg daily, tapered", "Offer LMWH thromboprophylaxis while admitted", "Check urea and electrolytes daily while on IV fluids; arrange an ultrasound to confirm viability and gestational age"], citation: "RCOG GTG69 (2024)", color: "text-red-700", bg: "bg-red-50", border: "border-red-200" };
}

export function interpretRmi({ featureCount, postmenopausal, ca125 }) {
  const U = featureCount === 0 ? 0 : featureCount === 1 ? 1 : 3;
  const M = postmenopausal ? 3 : 1;
  const rmi = Math.round(U * M * ca125);
  const high = rmi > 200;

  const actions = [
    `Score: U ${U} (${featureCount} ultrasound feature${featureCount === 1 ? "" : "s"}) × M ${M} (${postmenopausal ? "postmenopausal" : "premenopausal"}) × CA125 ${ca125} IU/ml.`,
    "Do not check CA125 during menstruation; it is also raised by fibroids, endometriosis, pregnancy, pelvic infection and liver disease, so interpret alongside imaging.",
    "In women under 40 with a complex mass, also send hCG, AFP and LDH (germ cell tumours are not reliably flagged by CA125).",
    "The IOTA simple rules are a validated ultrasound alternative or adjunct to RMI.",
  ];

  if (high) {
    return {
      title: `RMI ${rmi}: high risk`,
      summary: "RMI >200",
      detail: "Predicts a substantially higher risk of malignancy and should prompt referral to the gynaecological oncology MDT. Some centres use a threshold of 250, verify against your local protocol. Where malignancy is suspected, CT chest/abdomen/pelvis and MRI pelvis are used for staging.",
      actions,
      color: "text-rose-700", bg: "bg-rose-50", border: "border-rose-200",
      citation: "RCOG GTG62 / GTG34 · RMI I threshold >200",
    };
  }
  return {
    title: `RMI ${rmi}: lower risk`,
    summary: "RMI ≤200",
    detail: "Below the usual referral threshold of 200 (some centres use 250, verify locally). A low RMI does not exclude malignancy: use clinical judgement, and note that an ovarian mass with no concerning ultrasound features scores U = 0 and therefore RMI = 0 regardless of CA125.",
    actions,
    color: "text-teal-700", bg: "bg-teal-50", border: "border-teal-200",
    citation: "RCOG GTG62 / GTG34 · RMI I threshold >200",
  };
}

export function interpretCordGas({ aPh, aPco2, aBd, vPh, vPco2, lactate }) {
  const hasBd = aBd != null && !Number.isNaN(aBd);
  const hasPco2 = aPco2 != null && !Number.isNaN(aPco2);
  const raisedBd = hasBd && aBd >= 12;               // Olofsson: BD >= 12.0 mmol/L
  const raisedPco2 = hasPco2 && aPco2 > 9.8;          // > upper normal ~9.8 kPa (Riley & Johnson)
  const metabolic = aPh < 7.0 && raisedBd;            // Olofsson: pH < 7.00 AND BD >= 12.0

  const actions = [];

  // Sample validation (needs venous pH; pCO2 optional)
  if (vPh != null && !Number.isNaN(vPh)) {
    const dPh = vPh - aPh;                            // venous should be higher
    const dPco2 = (hasPco2 && vPco2 != null && !Number.isNaN(vPco2)) ? (aPco2 - vPco2) : null;
    if (dPh < 0.02 || (dPco2 != null && dPco2 < 0.5)) {
      actions.push("Sample validation: the venoarterial pH difference is <0.02" +
        (dPco2 != null ? " and/or the arteriovenous pCO₂ difference is <0.5 kPa" : "") +
        " — the two samples may not be from separate vessels, so the arterial result may be unreliable.");
    } else {
      actions.push("Sample validation OK: arterial pH is lower than venous by ≥0.02" +
        (dPco2 != null ? " with an arteriovenous pCO₂ difference ≥0.5 kPa" : "") +
        ", consistent with genuine arterial and venous samples.");
    }
  }

  // Character of acidosis (only meaningful when pH is low), with typical causes.
  // Acute/short-lived (respiratory) vs ongoing (metabolic) framing from
  // Armstrong & Stenson 2007; the chronic-insufficiency list from Olofsson 2023.
  if (aPh < 7.20) {
    if (raisedBd && raisedPco2) actions.push("Mixed acidosis: raised base deficit and raised pCO₂. Often an acute event on a background of more prolonged hypoxia, or a prolonged, difficult birth.");
    else if (raisedBd) actions.push("Metabolic acidosis: raised base deficit from ongoing or prolonged impairment of the circulation, with anaerobic glycolysis (Armstrong & Stenson). Examples include chronic uteroplacental insufficiency (fetal growth restriction, pre-eclampsia, maternal diabetes, smoking or anaemia; Olofsson) or a sustained insult such as placental abruption.");
    else if (raisedPco2) actions.push("Respiratory acidosis: raised pCO₂ with base deficit <12, from a short-lived impairment of the uteroplacental or umbilical (fetoplacental) circulation, such as uterine tachysystole or transient cord compression; usually acute and seldom associated with adverse outcome (Armstrong & Stenson).");
    else if (hasBd || hasPco2) actions.push("Low pH but neither the base deficit nor the pCO₂ is raised — an unusual combination that can reflect a sampling or measurement artefact.");
  }

  if (lactate != null && !Number.isNaN(lactate)) {
    actions.push(lactate >= 10
      ? `Lactate ${lactate} mmol/L: at or above the term cord-artery cutoff (~10 mmol/L), supporting significant hypoxia.`
      : `Lactate ${lactate} mmol/L: below the term cord-artery cutoff (~10 mmol/L).`);
  }

  actions.push("Base deficit varies by analyser; base deficit in extracellular fluid (BDecf) is preferred for cord blood. Always interpret alongside the clinical picture and the baby's condition.");

  const normalRef = "Normal umbilical artery (Riley & Johnson): pH 7.12–7.35, pCO₂ 5.6–9.8 kPa, base excess −9.3 to +1.5 mmol/L.";

  if (metabolic) {
    return {
      title: "Significant metabolic acidaemia",
      summary: "pH <7.00 with base deficit ≥12.0 mmol/L",
      detail: "Meets the common definition of significant metabolic acidaemia (pH <7.00 with base deficit ≥12.0 mmol/L), associated with an increased risk of hypoxic-ischaemic encephalopathy. At a base deficit of 12–16 mmol/L about 10% of newborns develop moderate or severe complications, rising to about 40% above 16 mmol/L. " + normalRef,
      actions,
      color: "text-rose-700", bg: "bg-rose-50", border: "border-rose-200",
      citation: "Olofsson, AJOG 2023 · pH <7.00 + BD ≥12.0 mmol/L",
    };
  }
  if (aPh < 7.00) {
    return {
      title: "Severe acidaemia",
      summary: "pH <7.00 (base deficit <12.0 or not entered)",
      detail: "Below the severe-acidaemia threshold, but the strict metabolic-acidosis definition also needs a base deficit ≥12.0 mmol/L. " + normalRef,
      actions, color: "text-orange-700", bg: "bg-orange-50", border: "border-orange-200",
      citation: "Olofsson, AJOG 2023",
    };
  }
  if (aPh < 7.10) {
    return {
      title: "Acidaemia (below normal limit)",
      summary: "pH 7.00–7.09",
      detail: "Below the statistically-defined lower normal limit (mean −2 SD = 7.10). " + normalRef,
      actions, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200",
      citation: "Olofsson, AJOG 2023",
    };
  }
  if (aPh < 7.20) {
    return {
      title: "Mildly low pH",
      summary: "pH 7.10–7.19",
      detail: "Within the range where a minority of newborns are classed as acidaemic; correlate with the base deficit and the baby's condition. " + normalRef,
      actions, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200",
      citation: "Olofsson, AJOG 2023",
    };
  }
  return {
    title: "Within normal limits",
    summary: "Arterial pH ≥7.20",
    detail: (raisedBd
      ? "pH is within normal limits but the base deficit is ≥12 mmol/L — interpret alongside the clinical picture. "
      : "Within normal limits. ") + normalRef,
    actions, color: "text-teal-700", bg: "bg-teal-50", border: "border-teal-200",
    citation: "Riley & Johnson 1993 · Olofsson, AJOG 2023",
  };
}
