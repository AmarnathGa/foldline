import type { ReactNode } from "react";
import { ENTITIES, type EntityKey } from "@/lib/business-data";

export const inputCls = "mt-1 block w-full max-w-md border border-line bg-white px-3 py-2";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mt-4 block font-semibold">
      {label}
      {children}
    </label>
  );
}

export function EntitySelect({ value, onChange }: { value: EntityKey; onChange: (k: EntityKey) => void }) {
  return (
    <Field label="Structure">
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value as EntityKey)}>
        {(Object.keys(ENTITIES) as EntityKey[]).map((k) => (
          <option key={k} value={k}>{ENTITIES[k].name}</option>
        ))}
      </select>
    </Field>
  );
}

export function Result({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-5 border border-line bg-paper p-5" role="status">
      <h3 className="text-xl font-semibold">{title}</h3>
      <div className="mt-2 text-ink/80">{children}</div>
    </div>
  );
}
