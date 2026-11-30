import type { ButtonHTMLAttributes } from "react";

export function Action(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="mt-6 rounded-sm bg-accent px-6 py-3 font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return children ? <p role="alert" className="mt-4 text-red-700">{children}</p> : null;
}
