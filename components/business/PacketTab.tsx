"use client";
import { useState } from "react";
import JSZip from "jszip";
import { Action } from "@/components/ui";
import { ENTITIES, ROLES, docsFor, type EntityKey } from "@/lib/business-data";
import { saveFile, fmtSize } from "@/lib/saveFile";
import { Field, inputCls } from "./shared";

type Person = { name: string; role: string; pan: string; dob: string; email: string; phone: string; addr: string };
const blank = (): Person => ({ name: "", role: "", pan: "", dob: "", email: "", phone: "", addr: "" });
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[6-9]\d{9}$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

// Everything here lives in memory only. Nothing is stored or sent anywhere.
export default function PacketTab({ ent }: { ent: EntityKey }) {
  const [f, setF] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<Person[]>([blank()]);
  const [docs, setDocs] = useState<Record<number, File[]>>({});
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const sole = ent === "sole";
  const roles = ROLES[ent];
  const roleOf = (p: Person) => (roles.includes(p.role) ? p.role : roles[0]);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  const setP = (i: number, k: keyof Person, v: string) => setPeople((ps) => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const T = (k: string, label: string, type = "text", ph?: string) => (
    <Field label={label}>
      <input className={inputCls} type={type} placeholder={ph} value={f[k] ?? ""} onChange={(e) => set(k, e.target.value)} />
    </Field>
  );
  const P = (i: number, k: keyof Person, label: string, type = "text", ph?: string) => (
    <Field label={label}>
      <input className={inputCls} type={type} placeholder={ph} value={people[i][k]} onChange={(e) => setP(i, k, e.target.value)} />
    </Field>
  );

  function validate(): string[] {
    const er: string[] = [];
    if (!(f.name1 ?? "").trim()) er.push("Enter the business name.");
    if (!(f.activity ?? "").trim()) er.push("Describe the main business activity.");
    if (!(f.addr ?? "").trim() || !(f.city ?? "").trim() || !(f.state ?? "").trim()) er.push("Complete the office address.");
    if (!/^\d{6}$/.test((f.pin ?? "").trim())) er.push("PIN code must be 6 digits.");
    if (!EMAIL.test((f.email ?? "").trim())) er.push("Enter a valid business email.");
    if (!PHONE.test((f.phone ?? "").trim())) er.push("Business mobile must be a 10-digit Indian number.");
    if (!sole && !(f.capital ?? "").trim()) er.push("Enter the capital amount.");
    people.forEach((p, i) => {
      const n = `Person ${i + 1}: `;
      if (!p.name.trim()) er.push(n + "enter the full name.");
      if (!PAN.test(p.pan.trim().toUpperCase())) er.push(n + "PAN looks invalid.");
      if (!p.dob) er.push(n + "enter the date of birth.");
      if (!EMAIL.test(p.email.trim())) er.push(n + "enter a valid email.");
      if (!PHONE.test(p.phone.trim())) er.push(n + "enter a 10-digit mobile number.");
      if (!p.addr.trim()) er.push(n + "enter the residential address.");
    });
    const rs = people.map(roleOf);
    const cnt = (s: string) => rs.filter((r) => r.includes(s)).length;
    if (ent === "llp" && people.length < 2) er.push("An LLP needs at least two partners.");
    if (ent === "llp" && cnt("Designated partner") < 2) er.push("An LLP needs at least two designated partners.");
    if (ent === "pvt" && cnt("Director") < 2) er.push("A private limited company needs at least two directors.");
    if (ent === "opc" && (cnt("Director") < 1 || cnt("Nominee") < 1)) er.push("An OPC needs one director and one nominee.");
    if (!consent) er.push("Tick the consent box.");
    return er;
  }

  async function make() {
    const er = validate();
    setErrors(er);
    setMsg("");
    if (er.length) return;
    setBusy(true);
    try {
      const slots = docsFor(ent);
      const z = new JSZip();
      const L: string[] = ["FILING PACKET", `Structure: ${ENTITIES[ent].name}`, `Prepared: ${new Date().toISOString().slice(0, 10)}`, "", "BUSINESS"];
      L.push(`Name choices: ${[f.name1, f.name2, f.name3].filter(Boolean).join(" / ")}`, `Activity: ${f.activity}`, `Address: ${f.addr}, ${f.city}, ${f.state} ${f.pin}`, `Email: ${f.email}  Mobile: ${f.phone}`, `Premises: ${f.prem || "Owned"}`);
      if (!sole) L.push(`${ent === "llp" ? "Capital contribution" : "Authorised capital"}: Rs ${f.capital}`);
      L.push("", "PEOPLE");
      people.forEach((p, i) => L.push(`${i + 1}. ${p.name} (${roleOf(p)})`, `   PAN ${p.pan.toUpperCase()}  DOB ${p.dob}`, `   ${p.email}  ${p.phone}`, `   ${p.addr}`));
      L.push("", "DOCUMENTS");
      let missing = 0;
      for (let i = 0; i < slots.length; i++) {
        const fs = docs[i] ?? [];
        if (!fs.length) { missing++; L.push(`[missing] ${slots[i]}`); continue; }
        L.push(`[attached] ${slots[i]}`);
        for (let j = 0; j < fs.length; j++) z.file(`documents/${i + 1}-${j + 1}-${fs[j].name.replace(/[^\w.-]+/g, "_")}`, await fs[j].arrayBuffer());
      }
      z.file("summary.txt", L.join("\n"));
      z.file("details.json", JSON.stringify({ structure: ent, business: f, people: people.map((p) => ({ ...p, role: roleOf(p) })) }, null, 2));
      const blob = await z.generateAsync({ type: "blob" });
      saveFile(blob, `filing-packet-${ent}.zip`);
      setMsg(`Packet ready (${fmtSize(blob.size)}).${missing ? ` ${missing} document slot(s) are empty and marked missing in the summary.` : ""}`);
    } catch {
      setErrors(["The packet could not be created. Try again with smaller files."]);
    }
    setBusy(false);
  }

  return (
    <div>
      <p className="mt-4 border-l-4 border-gold bg-paper p-4 text-sm">
        Nothing is uploaded or saved. Your details stay in this browser tab until you download the packet, and closing the tab clears them. Send the packet to your CA or CS over a secure channel. Do not type Aadhaar numbers into these fields; attach the documents instead.
      </p>
      <h3 className="mt-6 text-xl font-semibold">Business</h3>
      {T("name1", sole ? "Business name" : "Proposed name, first choice")}
      {!sole && T("name2", "Second choice")}
      {!sole && T("name3", "Third choice")}
      {T("activity", "Main business activity", "text", "for example, software services")}
      {T("addr", "Office address")}
      {T("city", "City")}
      {T("state", "State")}
      {T("pin", "PIN code", "text", "6 digits")}
      {T("email", "Business email", "email")}
      {T("phone", "Business mobile", "tel", "10 digits")}
      <Field label="Office premises">
        <select className={inputCls} value={f.prem ?? "Owned"} onChange={(e) => set("prem", e.target.value)}>
          {["Owned", "Rented", "Provided free by a family member"].map((x) => <option key={x}>{x}</option>)}
        </select>
      </Field>
      {!sole && T("capital", ent === "llp" ? "Total capital contribution (Rs)" : "Authorised share capital (Rs)", "number")}

      <h3 className="mt-8 text-xl font-semibold">People</h3>
      {people.map((p, i) => (
        <div key={i} className="mt-4 border border-line bg-paper p-5">
          <b>Person {i + 1}</b>
          {P(i, "name", "Full name (as on PAN)")}
          <Field label="Role">
            <select className={inputCls} value={roleOf(p)} onChange={(e) => setP(i, "role", e.target.value)}>
              {roles.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          {P(i, "pan", "PAN", "text", "ABCDE1234F")}
          {P(i, "dob", "Date of birth", "date")}
          {P(i, "email", "Email", "email")}
          {P(i, "phone", "Mobile", "tel", "10 digits")}
          {P(i, "addr", "Residential address")}
          {people.length > 1 && (
            <button type="button" className="mt-4 border border-line bg-white px-4 py-2" onClick={() => setPeople((ps) => ps.filter((_, j) => j !== i))}>Remove</button>
          )}
        </div>
      ))}
      <button type="button" className="mt-4 border border-ink bg-white px-4 py-2 font-semibold" onClick={() => setPeople((ps) => [...ps, blank()])}>Add another person</button>

      <h3 className="mt-8 text-xl font-semibold">Documents</h3>
      <p className="text-sm text-ink/70">Attach clear PDF, JPG or PNG files. Missing items are listed in the summary.</p>
      {docsFor(ent).map((t, i) => (
        <Field key={t} label={t}>
          <input
            className="mt-1 block text-sm font-normal"
            type="file"
            multiple
            accept=".pdf,image/*"
            onChange={(e) => setDocs((d) => ({ ...d, [i]: Array.from(e.target.files ?? []) }))}
          />
          <span className="block text-sm font-normal text-ink/70">{(docs[i] ?? []).map((x) => x.name).join(", ")}</span>
        </Field>
      ))}

      <label className="mt-6 flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        I consent to sharing these details and documents with the professional I choose.
      </label>
      {errors.length > 0 && (
        <div className="mt-4 text-sm text-accent" role="alert">
          <b>Please fix:</b>
          <ul className="list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      {msg && <p className="mt-4" role="status">{msg}</p>}
      <Action disabled={busy} onClick={make}>{busy ? "Building packet..." : "Create filing packet"}</Action>
    </div>
  );
}
