export type EntityKey = "sole" | "llp" | "pvt" | "opc";
export type Step = [title: string, detail: string];

const PVT: Step[] = [
  ["Get a Class 3 DSC for each director and subscriber", "A digital signature is needed to sign the online forms. Plan DINs for new directors at the same time."],
  ["Check the name is available", "Search the MCA name search and the trade marks register first. A private company's name must end in Private Limited."],
  ["File SPICe+ Part A and Part B on the MCA portal", "Attach the e-MoA, e-AoA and AGILE-PRO-S. The form can also apply for PAN, TAN and other registrations in one go."],
  ["Pay state stamp duty on the challan", "Stamp duty depends on your state and authorised capital. The MCA filing fee is reported to be nil up to \u20b915 lakh authorised capital in FY 2026-27."],
  ["Receive the certificate of incorporation", "It carries the CIN. Keep it for the bank, GST and licences."],
  ["File INC-20A within 180 days", "This declares commencement of business after subscribers bring in their share capital."],
  ["Open a bank account and apply for GST if required", "Use the GST tab to check whether you need it."],
];

const OPC: Step[] = PVT.map((s) => [...s] as Step);
OPC[0] = ["Get a Class 3 DSC and appoint a nominee", "An OPC has one director and must name a nominee, whose consent is filed with the form."];
OPC[1] = ["Check the name is available", "Search the MCA name search and trade marks register first. The name must carry the OPC marker."];

export const ENTITIES: Record<EntityKey, { name: string; steps: Step[] }> = {
  sole: {
    name: "Sole proprietorship",
    steps: [
      ["Choose a business name and activity", "No incorporation filing is needed. You and the business are the same person in law, and your PAN is your tax identity."],
      ["Open a current account in the business name", "Banks usually ask for a licence or Udyam certificate as proof."],
      ["Get local licences", "Shops and Establishment registration and any trade licence from your state or municipality."],
      ["Register on Udyam (optional, free)", "Gives MSME benefits. Apply at udyamregistration.gov.in with Aadhaar and PAN."],
      ["Register for GST if required", "Use the GST tab to check whether you need it."],
    ],
  },
  llp: {
    name: "LLP",
    steps: [
      ["Get a Class 3 DSC for each designated partner", "You need at least two partners, with two designated partners, and at least one designated partner must be resident in India."],
      ["Reserve the name", "Use RUN-LLP, or put your name preference in FiLLiP directly."],
      ["File FiLLiP on the MCA portal", "One form incorporates the LLP and allots DPINs. Pay the filing fee and state stamp duty."],
      ["File the LLP agreement (Form 3) within 30 days", "Do this after incorporation. Late filing attracts additional fees."],
      ["Open a bank account and apply for GST if required", "Use the certificate of incorporation and the LLP's PAN."],
    ],
  },
  pvt: { name: "Private limited company", steps: PVT },
  opc: { name: "One person company", steps: OPC },
};

export const ROLES: Record<EntityKey, string[]> = {
  sole: ["Proprietor"],
  llp: ["Designated partner", "Partner"],
  pvt: ["Director", "Director and shareholder", "Shareholder"],
  opc: ["Director and shareholder", "Nominee"],
};

export const CMP: string[][] = [
  ["", "Sole proprietorship", "LLP", "Private limited"],
  ["Owners", "1", "2 or more partners", "2 or more (OPC allows 1)"],
  ["Personal liability", "Unlimited", "Limited to your contribution", "Limited to your shares"],
  ["Separate legal entity", "No", "Yes", "Yes"],
  ["Registration route", "No incorporation. Local licences, Udyam", "FiLLiP on MCA, then Form 3", "SPICe+ on MCA, then INC-20A"],
  ["Indicative setup cost", "Minimal. Licence fees vary by state", "About \u20b95,000-10,000 all in", "About \u20b96,000-35,000, depending on capital and state"],
  ["Annual compliance", "Income tax return, plus GST returns if registered", "Annual LLP filings plus tax return", "Annual company filings, audit, board meetings, tax return"],
  ["Raising investor money", "Hard", "Limited", "Easiest"],
];

export function docsFor(ent: EntityKey): string[] {
  const own = {
    sole: "Proof of business, if any (Udyam or shop licence)",
    llp: "Certificate of incorporation and LLP agreement",
    pvt: "Certificate of incorporation, MoA and AoA",
    opc: "Certificate of incorporation, MoA and AoA",
  }[ent];
  return [
    "PAN of the business or applicant",
    "Identity proof and photograph of the proprietor, partners or directors",
    "Address proof of the place of business (electricity bill, or a rent agreement plus the owner's proof, or a consent letter)",
    "Bank account proof, such as a cancelled cheque or first page of the statement",
    "Authorisation letter or board resolution for the person signing",
    own,
  ];
}
