"use client";

import { useState } from "react";

// Where "Back to Meetly" goes: the landing page served by Live Server.
const HOME = process.env.NEXT_PUBLIC_LANDING_URL || "http://127.0.0.1:5500/index.html";

const ORG_TYPES = [
  "Company board",
  "Bank or financial institution",
  "Government or public body",
  "Non-profit or foundation",
  "Educational institution",
  "Other",
];

const BOARD_SIZES = ["1–10 members", "11–25 members", "26–50 members", "50+ members"];

const EMPTY = {
  orgName: "",
  orgType: "",
  country: "",
  boardSize: "",
  fullName: "",
  jobTitle: "",
  email: "",
  phone: "",
  terms: false,
};

function Logo() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" />
      <path d="M6.75 16V8l5.25 6 5.25-6v8" fill="none" stroke="#F7F9FC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Field({ label, name, error, optional, children }) {
  return (
    <label className="field" htmlFor={name}>
      <span className="field__label">
        {label}
        {optional && <span className="field__optional">Optional</span>}
      </span>
      {children}
      {error && <span className="field__error" role="alert">{error}</span>}
    </label>
  );
}

export default function RegisterPage() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | done
  const [result, setResult] = useState(null);

  const update = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setStatus("sending");
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors || { form: data.error || "Something went wrong." });
        setStatus("idle");
        return;
      }
      setResult(data);
      setStatus("done");
    } catch {
      setErrors({ form: "Could not reach the server. Please try again." });
      setStatus("idle");
    }
  };

  const input = (name, props = {}) => (
    <input
      id={name}
      name={name}
      value={form[name]}
      onChange={update}
      aria-invalid={!!errors[name]}
      className={errors[name] ? "is-invalid" : undefined}
      {...props}
    />
  );

  const select = (name, options, placeholder) => (
    <select
      id={name}
      name={name}
      value={form[name]}
      onChange={update}
      aria-invalid={!!errors[name]}
      className={errors[name] ? "is-invalid" : undefined}
    >
      <option value="" disabled>{placeholder}</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <div className="page">
      <header className="top">
        <a className="brand" href={HOME}>
          <Logo />
          <span>Meetly</span>
        </a>
        <a className="back" href={HOME}>← Back to Meetly</a>
      </header>

      <main className="layout">
        <section className="intro">
          <p className="eyebrow">Get started</p>
          <h1>Register your <span className="accent">organization.</span></h1>
          <p className="lede">
            Set up a secure workspace for your board. Agendas, minutes, approvals and signatures in one controlled place.
          </p>
          <ul className="perks">
            <li>Role-based access and two-factor sign-in</li>
            <li>Every action recorded in a full audit trail</li>
            <li>Signed minutes locked as permanent records</li>
            <li>Hosted by us, or on your own servers</li>
          </ul>
        </section>

        <section className="card">
          {status === "done" ? (
            <div className="success">
              <div className="success__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
              </div>
              <h2>Registration received</h2>
              <p>
                Thanks — <strong>{result.orgName}</strong> is registered. We’ve sent next steps to <strong>{result.email}</strong>.
              </p>
              <p className="ref">Reference <code>{result.reference}</code></p>
              <div className="success__actions">
                <a className="btn btn--primary" href={HOME}>Back to Meetly</a>
                <button className="btn" type="button" onClick={() => { setForm(EMPTY); setResult(null); setStatus("idle"); }}>
                  Register another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <h2 className="card__title">Organization details</h2>
              <div className="grid">
                <Field label="Organization name" name="orgName" error={errors.orgName}>
                  {input("orgName", { placeholder: "angeltears.np", autoComplete: "organization" })}
                </Field>
                <Field label="Organization type" name="orgType" error={errors.orgType}>
                  {select("orgType", ORG_TYPES, "Select a type")}
                </Field>
                <Field label="Country" name="country" error={errors.country}>
                  {input("country", { placeholder: "e.g. Nepal", autoComplete: "country-name" })}
                </Field>
                <Field label="Board size" name="boardSize" error={errors.boardSize}>
                  {select("boardSize", BOARD_SIZES, "Select a size")}
                </Field>
              </div>

              <h2 className="card__title card__title--gap">Administrator</h2>
              <div className="grid">
                <Field label="Full name" name="fullName" error={errors.fullName}>
                  {input("fullName", { placeholder: "Senkudai", autoComplete: "name" })}
                </Field>
                <Field label="Job title" name="jobTitle" error={errors.jobTitle}>
                  {input("jobTitle", { placeholder: "Company Secretary", autoComplete: "organization-title" })}
                </Field>
                <Field label="Work email" name="email" error={errors.email}>
                  {input("email", { type: "email", placeholder: "senkudai@angeltears.np", autoComplete: "email" })}
                </Field>
                <Field label="Phone" name="phone" optional error={errors.phone}>
                  {input("phone", { type: "tel", placeholder: "+977 98XXXXXXXX", autoComplete: "tel", onFocus: (e) => { if (!e.target.value) setForm((f) => ({ ...f, phone: "+977 " })); } })}
                </Field>
              </div>

              <label className="check">
                <input type="checkbox" name="terms" checked={form.terms} onChange={update} />
                <span>I agree to Meetly’s terms of service and privacy policy.</span>
              </label>
              {errors.terms && <p className="field__error" role="alert">{errors.terms}</p>}
              {errors.form && <p className="form-error" role="alert">{errors.form}</p>}

              <button className="btn btn--primary btn--full" type="submit" disabled={status === "sending"}>
                {status === "sending" ? "Registering…" : "Register organization"}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
