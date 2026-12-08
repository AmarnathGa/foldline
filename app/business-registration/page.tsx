"use client";
import { useEffect, useState } from "react";
import { Action } from "@/components/ui";
import PacketTab from "@/components/business/PacketTab";
import { EntitySelect, Field, Result, inputCls } from "@/components/business/shared";
import { CMP, ENTITIES, docsFor, type EntityKey } from "@/lib/business-data";

type Tab = "find" | "steps" | "gst" | "packet" | "cmp";
const TABS: [Tab, string][] = [["find", "Find my structure"], ["steps", "Registration steps"], ["gst", "GST"], ["packet", "Filing packet"], ["cmp", "Compare"]];

function FindTab({ onPick }: { onPick: (k: EntityKey) => void }) {
  const [owners, setOwners] = useState("1");
  const [inv, setInv] = useState("n");
  const [prot, setProt] = useState("y");
  const [rec, setRec] = useState<{ k: EntityKey; why: string } | null>(null);

  function go() {
    if (inv === "y") return setRec({ k: "pvt", why: "Investors usually expect shares in a private limited company, and it is the structure most funding rounds are built around." });
    if (owners === "1")
      return setRec(
        prot === "y"
          ? { k: "opc", why: "An OPC gives a solo founder a separate legal entity and limited liability. It needs a nominee and has more compliance than a sole proprietorship." }
          : { k: "sole", why: "It is the simplest and cheapest way to start alone, but you are personally liable for the business's debts." }
      );
    setRec({
      k: "llp",
      why: prot === "y"
        ? "An LLP gives partners limited liability with lighter compliance than a company. It suits partner-run service businesses that are not raising equity."
        : "Without a liability concern, a plain partnership firm is cheaper, but an LLP is usually the safer choice for two or more partners.",
    });
  }

  return (
    <div>
      <Field label="How many owners?">
        <select className={inputCls} value={owners} onChange={(e) => setOwners(e.target.value)}><option value="1">Just me</option><option value="2">Two or more</option></select>
      </Field>
      <Field label="Will you take money from investors in exchange for shares?">
        <select className={inputCls} value={inv} onChange={(e) => setInv(e.target.value)}><option value="n">No</option><option value="y">Yes, or I plan to</option></select>
      </Field>
      <Field label="Do you want your personal assets protected from business debts?">
        <select className={inputCls} value={prot} onChange={(e) => setProt(e.target.value)}><option value="y">Yes</option><option value="n">Not a priority</option></select>
      </Field>
      <Action onClick={go}>Recommend a structure</Action>
      {rec && (
        <Result title={ENTITIES[rec.k].name}>
          <p>{rec.why}</p>
          <button type="button" className="mt-4 bg-navy px-5 py-2 font-semibold text-white" onClick={() => onPick(rec.k)}>See the registration steps</button>
        </Result>
      )}
    </div>
  );
}

function StepsTab({ ent, setEnt }: { ent: EntityKey; setEnt: (k: EntityKey) => void }) {
  const steps = ENTITIES[ent].steps;
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem("biz-" + ent) || "[]")); } catch { setDone([]); }
  }, [ent]);
  function toggle(i: number) {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    try { localStorage.setItem("biz-" + ent, JSON.stringify(next)); } catch {}
  }
  return (
    <div>
      <EntitySelect value={ent} onChange={setEnt} />
      <p className="mt-4 text-sm text-ink/70">{done.length} of {steps.length} steps done</p>
      <ul className="mt-2 border-t border-line">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-3 border-b border-line py-3">
            <input id={`s${i}`} type="checkbox" className="mt-1 h-5 w-5 flex-none" checked={done.includes(i)} onChange={() => toggle(i)} />
            <label htmlFor={`s${i}`}>
              <b className="block">{i + 1}. {t}</b>
              <span className="text-ink/70">{d}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GstTab({ ent, setEnt }: { ent: EntityKey; setEnt: (k: EntityKey) => void }) {
  const [supply, setSupply] = useState("g");
  const [turn, setTurn] = useState("");
  const [inter, setInter] = useState("n");
  const [ecom, setEcom] = useState("n");
  const [state, setState] = useState("r");
  const [res, setRes] = useState<{ h: string; b: string } | null>(null);

  function check() {
    const goods = supply === "g";
    const th = goods ? 40 : 20;
    const t = parseFloat(turn);
    const it = inter === "y" && goods;
    const ec = ecom === "y" && goods;
    if (state === "x") return setRes({ h: "Check your state's limit", b: "Special category states can have different limits. Confirm yours on gst.gov.in." });
    if (isNaN(t)) return setRes({ h: "Enter your expected turnover", b: "" });
    if (t > th || it || ec)
      return setRes({
        h: "Registration is likely required",
        b: (t > th ? `Your turnover is above the \u20b9${th} lakh limit for your type of supply. ` : "") +
          (it ? "Selling goods to other states generally requires registration whatever your turnover. " : "") +
          (ec ? "Selling goods through an e-commerce operator has generally required registration; reforms from 1 November 2026 may ease this, so verify. " : "") +
          "Registration is normally needed once you cross the limit.",
      });
    if (t >= th * 0.8) return setRes({ h: "Not required yet, but you are close", b: `You are within 20% of the \u20b9${th} lakh limit. Plan to register before you cross it.` });
    setRes({ h: "Not required at this turnover", b: `The limit for your type of supply is \u20b9${th} lakh. You can still register voluntarily, which lets you claim input tax credit and helps if business customers ask for a GSTIN.` });
  }

  return (
    <div>
      <EntitySelect value={ent} onChange={setEnt} />
      <Field label="What do you supply?">
        <select className={inputCls} value={supply} onChange={(e) => setSupply(e.target.value)}><option value="g">Goods only</option><option value="s">Services, or goods and services</option></select>
      </Field>
      <Field label="Expected yearly turnover (Rs lakh)">
        <input className={inputCls} type="number" min="0" step="any" placeholder="for example 25" value={turn} onChange={(e) => setTurn(e.target.value)} />
      </Field>
      <Field label="Will you sell goods to other states?">
        <select className={inputCls} value={inter} onChange={(e) => setInter(e.target.value)}><option value="n">No, only within my state</option><option value="y">Yes</option></select>
      </Field>
      <Field label="Will you sell goods through an e-commerce operator?">
        <select className={inputCls} value={ecom} onChange={(e) => setEcom(e.target.value)}><option value="n">No</option><option value="y">Yes</option></select>
      </Field>
      <Field label="Where is your business?">
        <select className={inputCls} value={state} onChange={(e) => setState(e.target.value)}><option value="r">Regular category state (for example Telangana)</option><option value="x">Special category state</option></select>
      </Field>
      <Action onClick={check}>Check if I need GST</Action>
      {res && (
        <Result title={res.h}>
          <p>{res.b}</p>
          <p className="mt-2 text-sm text-ink/70">Limits are aggregate turnover under one PAN across India. Confirm with the GST portal or a professional before deciding not to register.</p>
        </Result>
      )}
      <h3 className="mt-8 text-xl font-semibold">Documents to keep ready</h3>
      <ul className="mt-2 list-disc pl-5 text-ink/80">{docsFor(ent).map((d) => <li key={d}>{d}</li>)}</ul>
      <h3 className="mt-8 text-xl font-semibold">How the application works</h3>
      <ol className="mt-2 list-decimal pl-5 text-ink/80">
        <li><b>Part A.</b> On gst.gov.in, enter PAN, mobile number and email, verify with OTP and receive a temporary reference number.</li>
        <li><b>Part B.</b> Fill in business, promoter and address details and upload the documents above.</li>
        <li><b>Verify.</b> Authenticate with Aadhaar, or e-sign or use your DSC where required.</li>
        <li><b>Track.</b> You receive an application reference number, and the GSTIN is issued after approval. Government registration is free.</li>
      </ol>
      <p className="mt-3 text-sm text-ink/70">GST changes announced to take effect from 1 November 2026 aim to standardise the documents asked for in the registration form, so check the portal for the current list.</p>
    </div>
  );
}

function CompareTab() {
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <tbody>
            {CMP.map((row, i) => (
              <tr key={i}>
                {row.map((c, j) => (i === 0 ? <th key={j} className="border border-line bg-paper p-2 text-left">{c}</th> : <td key={j} className="border border-line p-2 align-top">{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-ink/70">Costs are indicative market ranges and change with state stamp duty and professional fees. A plain partnership firm is another option, but its partners have unlimited liability.</p>
    </div>
  );
}

export default function BusinessRegistrationPage() {
  const [tab, setTab] = useState<Tab>("find");
  const [ent, setEnt] = useState<EntityKey>("pvt");
  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="text-4xl font-bold tracking-tight">Business registration guide (India)</h1>
      <p className="mt-3 text-ink/70">Pick a structure, follow a registration roadmap and check whether you need GST. This guide does not file anything for you.</p>
      <p className="mt-4 border-l-4 border-gold bg-paper p-4 text-sm">
        General guidance only, not legal or tax advice. Rules and fees change, so confirm on the official portals (
        <a className="underline" href="https://www.mca.gov.in" target="_blank" rel="noopener noreferrer">MCA</a>,{" "}
        <a className="underline" href="https://www.gst.gov.in" target="_blank" rel="noopener noreferrer">GST</a>,{" "}
        <a className="underline" href="https://udyamregistration.gov.in" target="_blank" rel="noopener noreferrer">Udyam</a>
        ) or with a Chartered Accountant or Company Secretary before you file.
      </p>
      <div className="mt-6 flex flex-wrap gap-x-5 border-b border-line" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px border-b-2 py-2 font-semibold ${tab === k ? "border-accent" : "border-transparent text-ink/70"}`}>{label}</button>
        ))}
      </div>
      <div className="pt-4">
        {tab === "find" && <FindTab onPick={(k) => { setEnt(k); setTab("steps"); }} />}
        {tab === "steps" && <StepsTab ent={ent} setEnt={setEnt} />}
        {tab === "gst" && <GstTab ent={ent} setEnt={setEnt} />}
        {tab === "cmp" && <CompareTab />}
        <div hidden={tab !== "packet"}><div className="mt-4"><label className="sr-only">Structure</label><EntitySelect value={ent} onChange={setEnt} /></div><PacketTab ent={ent} /></div>
      </div>
    </div>
  );
}
