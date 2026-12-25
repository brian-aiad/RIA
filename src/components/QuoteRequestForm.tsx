import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { ArrowRight, CheckCircle2, LoaderCircle, MessageSquareText, Phone } from "lucide-react";
import InteriorSignature from "./InteriorSignature";
import { site } from "../lib/site";
import { clearDraft, DraftContext } from "../lib/quoteDraft";

const coverageOptions = [
  ["not-sure", "Not sure yet"], ["auto", "Auto insurance"], ["home", "Home or renters insurance"],
  ["business", "Business insurance"], ["specialty", "Specialty insurance or a filing"],
] as const;
type Field = "name" | "email" | "phone" | "coverage" | "message";
type Errors = Partial<Record<Field, string>>;

export default function QuoteRequestForm() {
  const { search } = useLocation();
  const requested = new URLSearchParams(search).get("coverage");
  const selected = coverageOptions.find(([value]) => value === requested);
  if (!import.meta.env.QUOTE_OFFLINE) return <OnlineQuote coverage={selected?.[0]} />;

  return (
    <section id="quote-request" className="quote-request" tabIndex={-1} aria-labelledby="quote-request-title">
      <div className="atlas-container quote-request__layout">
        <header>
          <InteriorSignature kind="correspondence" />
          <p className="ria-kicker">{selected?.[1] ?? "Mar Vista office"}</p>
          <h2 id="quote-request-title">Request a quote.</h2>
          <p>Online requests are unavailable. Call our office to discuss your coverage, or text Ash with a brief question.</p>
        </header>
        <div className="quote-direct">
          <strong>Monday–Friday · 10 am–5 pm</strong>
          <p>English · Spanish · Arabic</p>
          <a className="atlas-button atlas-button--navy" href={site.contact.phoneHref}><Phone aria-hidden="true" size={17} />Call {site.contact.phone}</a>
          <a href={site.contact.textHref}><MessageSquareText aria-hidden="true" size={17} />Text Ash {site.contact.text}</a>
          <small>Please keep personal records and payment details out of text messages.</small>
        </div>
      </div>
    </section>
  );
}

function OnlineQuote({ coverage }: { coverage?: string }) {
  const draft = useContext(DraftContext)!;
  const navigation = useNavigationType();
  const [restored] = useState(draft.fields);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "pending" | "error" | "success">("idle");
  const [notice, setNotice] = useState(draft.interrupted
    ? "Delivery was interrupted. Check with the office before retrying."
    : restored ? "Your unsent details are still here." : "");
  const [length, setLength] = useState(restored?.message.length ?? 0);
  const [offline, setOffline] = useState(false);
  const focusResult = useRef(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      if (abortRef.current) {
        draft.interrupted = true;
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [draft]);

  useEffect(() => {
    const field = formRef.current?.elements.namedItem("coverage");
    if (field instanceof HTMLSelectElement && coverage && navigation !== "POP") field.value = coverage;
  }, [coverage, navigation]);
  useEffect(() => {
    if (status === "success" && focusResult.current) resultRef.current?.focus();
  }, [status]);

  function remember(form: HTMLFormElement) {
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    delete values.website;
    setLength(values.message.length);
    if (values.name || values.email || values.phone || values.message || values.coverage !== (coverage ?? "not-sure")) {
      draft.fields = values;
      draft.setDirty(true);
    } else clearDraft(draft);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (abortRef.current || !navigator.onLine) return;
    const form = event.currentTarget;
    remember(form);
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const payload = { name: value("name"), email: value("email"), phone: value("phone"), coverage: value("coverage"), message: value("message"), website: value("website") };
    const nextErrors: Errors = {};
    if (!payload.name) nextErrors.name = "Enter your name.";
    if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) nextErrors.email = "Enter a valid email address.";
    if (payload.phone && !/^[+\d\s().-]{7,30}$/.test(payload.phone)) nextErrors.phone = "Enter a phone number, or leave this field blank.";
    if (!coverageOptions.some(([option]) => option === payload.coverage)) nextErrors.coverage = "Choose a coverage type.";
    if (!payload.message) nextErrors.message = "Tell us a little about what you need.";
    if (payload.message.length > 2000) nextErrors.message = "Keep your message to 2,000 characters or fewer.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setStatus("error"); setNotice("Please check the highlighted fields.");
      form.querySelector<HTMLElement>(`[name="${Object.keys(nextErrors)[0]}"]`)?.focus();
      return;
    }
    const fingerprint = JSON.stringify(payload);
    if (draft.operation?.fingerprint !== fingerprint) draft.operation = { fingerprint, key: crypto.randomUUID() };
    draft.interrupted = false; setStatus("pending"); setNotice("");
    const controller = new AbortController(); abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, idempotencyKey: draft.operation.key }), signal: controller.signal });
      const result = await response.json().catch(() => null);
      if (controller !== abortRef.current) return;
      if (!response.ok || result?.ok !== true) {
        if (result?.errors && typeof result.errors === "object") {
          const serverErrors: Errors = {};
          for (const field of ["name", "email", "phone", "coverage", "message"] as const) if (typeof result.errors[field] === "string") serverErrors[field] = result.errors[field];
          setErrors(serverErrors);
        }
        setStatus("error");
        setNotice(response.status === 429 ? "Please wait a few minutes before trying again, or call the office." : response.status === 400 || response.status === 422 ? "Please check your details and try again." : "Online requests are temporarily unavailable. Your details are still here. Please try again or call the office.");
        return;
      }
      // WebKit can move focus to the section when disabling the submit button.
      focusResult.current = form.contains(document.activeElement) || document.activeElement === form.closest("section") || document.activeElement === document.body;
      clearDraft(draft);
      setStatus("success"); setNotice("Your quote request has been sent. The Rafla team will follow up using the contact information you provided.");
    } catch {
      if (controller !== abortRef.current) return;
      setStatus("error"); setNotice("We could not confirm that your request was sent. Your details are still here. Please try again or call the office.");
    } finally { window.clearTimeout(timeout); if (controller === abortRef.current) abortRef.current = null; }
  }

  const description = (field: Field) => errors[field] ? `quote-${field}-error${field === "message" ? " quote-message-help" : ""}` : field === "message" ? "quote-message-help" : undefined;
  const error = (field: Field) => <p className="quote-request__field-error" id={`quote-${field}-error`}>{errors[field]}</p>;
  return (
    <section id="quote-request" className="quote-request" tabIndex={-1} aria-labelledby="quote-request-title">
      <div className="atlas-container quote-request__layout">
        <header><InteriorSignature kind="correspondence" /><p className="ria-kicker">Let’s start with your needs</p><h2 id="quote-request-title">Request a quote.</h2><p>Tell us what you’d like to insure. We’ll get in touch to discuss the details and available options.</p><p className="quote-request__call">Prefer to talk? <a href={site.contact.phoneHref}>{site.contact.phone}</a></p></header>
        {status === "success" ? <div ref={resultRef} className="quote-request__success" role="status" tabIndex={-1}><CheckCircle2 aria-hidden="true" size={30} /><h3>Thank you for reaching out.</h3><p>{notice}</p><p>Submitting a request does not start or change coverage.</p></div> : <form ref={formRef} method="post" action="/api/quote" onSubmit={submit} onChange={event => {
          if (abortRef.current) return;
          remember(event.currentTarget);
          const field = (event.target as HTMLInputElement).name as Field;
          if (errors[field]) setErrors(previous => ({ ...previous, [field]: undefined }));
          setNotice("");
          setStatus("idle");
        }} noValidate>
          <p className="quote-request__required">Fields marked * are required.</p>
          <fieldset className="quote-request__fields" aria-busy={status === "pending"} disabled={status === "pending"}>
            <div><label htmlFor="quote-name">Your name *</label><input id="quote-name" name="name" defaultValue={restored?.name} autoComplete="name" maxLength={100} required aria-invalid={!!errors.name} aria-describedby={description("name")} />{error("name")}</div>
            <div><label htmlFor="quote-email">Email address *</label><input id="quote-email" name="email" defaultValue={restored?.email} type="email" autoComplete="email" maxLength={254} required aria-invalid={!!errors.email} aria-describedby={description("email")} />{error("email")}</div>
            <div><label htmlFor="quote-phone">Phone number <span>(optional)</span></label><input id="quote-phone" name="phone" defaultValue={restored?.phone} type="tel" autoComplete="tel" maxLength={30} aria-invalid={!!errors.phone} aria-describedby={description("phone")} />{error("phone")}</div>
            <div><label htmlFor="quote-coverage">What do you need?</label><select id="quote-coverage" name="coverage" defaultValue={restored?.coverage ?? coverage ?? "not-sure"} aria-invalid={!!errors.coverage} aria-describedby={description("coverage")}>{coverageOptions.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>{error("coverage")}</div>
            <div className="quote-request__message"><label htmlFor="quote-message">How can we help? *</label><textarea id="quote-message" name="message" defaultValue={restored?.message} rows={5} maxLength={2000} required aria-invalid={!!errors.message} aria-describedby={description("message")} /><p id="quote-message-help"><span>{length.toLocaleString("en-US")} / 2,000</span> Please leave out Social Security numbers, payment details, and sensitive records.</p>{error("message")}</div>
          </fieldset>
          <div className="quote-request__trap" aria-hidden="true"><label htmlFor="quote-website">Website</label><input id="quote-website" name="website" tabIndex={-1} autoComplete="off" /></div>
          <p className="quote-request__consent">By sending this request, you ask Rafla to contact you about your insurance needs. <Link to="/privacy">Privacy notice</Link>. This request does not bind or change coverage.</p>
          <div className="quote-request__submit"><button type="submit" disabled={status === "pending" || offline}>{status === "pending" ? <>Sending request <LoaderCircle aria-hidden="true" className="quote-request__spinner" size={18} /></> : <>{offline ? "Offline" : "Send quote request"} <ArrowRight aria-hidden="true" size={18} /></>}</button><p role="status" aria-live="polite">{status === "pending" ? "Sending your request…" : offline ? "You’re offline. Reconnect to send your request. Your details are still here." : notice}</p>
            {status === "error" && !Object.values(errors).some(Boolean) && <a href={site.contact.phoneHref}>Call {site.contact.phone}</a>}
          </div>
        </form>}
      </div>
    </section>
  );
}
