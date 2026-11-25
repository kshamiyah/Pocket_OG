import { puqeResult as extractedPuqeResult, interpretRmi as extractedInterpretRmi, interpretCordGas as extractedInterpretCordGas } from "./calculator.js";
import { describe, expect, it } from "vitest";

function puqeResult(score) {
  if (score <= 6)  return { title: "Mild NVP", summary: `Score ${score} / 15`, detail: "Women with mild NVP should be cared for in the community with antiemetics.", actions: ["First-line antiemetics: cyclizine, doxylamine/pyridoxine (Xonvea®), prochlorperazine, promethazine or chlorpromazine (doses in Rx)", "Do not suggest ginger: GTG69 found little or no efficacy in HG, and suggesting it may delay effective treatment", "Review if symptoms worsen, or if oral antiemetics or fluids are not tolerated"], citation: "RCOG GTG69 (2024)", color: "text-green-700", bg: "bg-green-50", border: "border-green-200" };
  if (score <= 12) return { title: "Moderate NVP", summary: `Score ${score} / 15`, detail: "Use ambulatory day care when community measures have failed, or if she cannot tolerate oral antiemetics or oral fluids.", actions: ["First line: cyclizine 50 mg PO, IM or IV 8-hourly; prochlorperazine 5–10 mg PO 6–8-hourly; promethazine 12.5–25 mg 4–8-hourly; doxylamine/pyridoxine 20/20 mg at night", "If one drug is not enough, combine antiemetics; second line: metoclopramide, domperidone or ondansetron", "Ambulatory care provides IV fluids, vitamins (especially thiamine) and parenteral antiemetics", "Consider admission if: unable to keep down oral antiemetics; dehydration or weight loss over 5% despite oral antiemetics; or a comorbidity that makes poor oral intake risky"], citation: "RCOG GTG69 (2024)", color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" };
  return { title: "Severe NVP / Hyperemesis Gravidarum", summary: `Score ${score} / 15`, detail: "Consider inpatient care, and admit if NVP continues despite ambulatory treatment. Give thiamine before any dextrose.", actions: ["IV fluids: 0.9% sodium chloride with added potassium chloride in each bag, guided by daily electrolytes", "Thiamine: oral 100 mg three times daily, or IV as vitamin B complex (Pabrinex®), before dextrose or parenteral nutrition", "Combine antiemetics; second line: metoclopramide 5–10 mg 8-hourly (IV by slow bolus over at least 3 min) or ondansetron 4 mg 8-hourly or 8 mg 12-hourly", "Third line, once standard therapy has failed: hydrocortisone 100 mg IV twice daily, then prednisolone 40–50 mg daily, tapered", "Offer LMWH thromboprophylaxis while admitted", "Check urea and electrolytes daily while on IV fluids; arrange an ultrasound to confirm viability and gestational age"], citation: "RCOG GTG69 (2024)", color: "text-red-700", bg: "bg-red-50", border: "border-red-200" };
}

function interpretRmi({ featureCount, postmenopausal, ca125 }) {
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

function interpretCordGas({ aPh, aPco2, aBd, vPh, vPco2, lactate }) {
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

const puqeInputs = Array.from({ length: 15 }, (_, i) => i + 1);
const rmiInputs = Array.from({ length: 6 }, (_, featureCount) => [false, true].flatMap(postmenopausal => [0, 199, 200, 201].map(score => ({ featureCount, postmenopausal, ca125: score / ((featureCount === 0 ? 0 : featureCount === 1 ? 1 : 3) * (postmenopausal ? 3 : 1)) })))).flat();
const cordInputs = [
  ...[6.99, 7, 7.001, 7.099, 7.1, 7.199, 7.2].flatMap(aPh => [11.99, 12, 12.01].map(aBd => ({ aPh, aPco2: 9.8, aBd }))),
  ...[9.79, 9.8, 9.81].map(aPco2 => ({ aPh: 7.15, aPco2, aBd: 11.99 })),
  ...[0.019, 0.02, 0.021].map(dPh => ({ aPh: 7.1, aBd: 0, vPh: 7.1 + dPh })),
  ...[0.49, 0.5, 0.51].map(dPco2 => ({ aPh: 7.1, aPco2: 8, aBd: 0, vPh: 7.12, vPco2: 8 - dPco2 })),
  { aPh: 7.1, aPco2: 8, aBd: 0, vPh: 7.12, vPco2: 7.5, lactate: 9.99 },
  { aPh: 7.1, aPco2: 8, aBd: 0, vPh: 7.12, vPco2: 7.5, lactate: 10 },
  { aPh: 7.1, aPco2: 8, aBd: 0, lactate: 10.01 },
];

describe("calculator scoring extraction characterisation", () => {
  it("captures PUQE outputs across its score grid and threshold boundaries", () => {
    expect(puqeInputs.map(score => puqeResult(score))).toMatchSnapshot();
  });
  it("captures RMI outputs across feature counts, menopause and score threshold", () => {
    expect(rmiInputs.map(input => [input, interpretRmi(input)])).toMatchSnapshot();
  });
  it("captures cord gas outputs across pH, base deficit, pCO2 and lactate boundaries", () => {
    expect(cordInputs.map(input => [input, interpretCordGas(input)])).toMatchSnapshot();
  });
  it("preserves the original function outputs after extraction", () => {
    expect(puqeInputs.map(score => extractedPuqeResult(score))).toEqual(puqeInputs.map(score => puqeResult(score)));
    expect(rmiInputs.map(input => extractedInterpretRmi(input))).toEqual(rmiInputs.map(input => interpretRmi(input)));
    expect(cordInputs.map(input => extractedInterpretCordGas(input))).toEqual(cordInputs.map(input => interpretCordGas(input)));
  });
});
