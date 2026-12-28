import { quoteLink } from "../lib/quoteLink";
import SelectionRule from "./SelectionRule";
import { preparePhoto } from "../lib/interactions";
import { useState, type KeyboardEvent } from "react";
import { ArrowRight, Check, CarFront, ClipboardPenLine, FileBadge2, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { AtlasImage, SectionFolio } from "./AtlasUI";
import { site } from "../lib/site";

const deskFiles = [
  {
    id: "quote",
    label: "A new quote",
    context: "Before the policy",
    title: "What would you like to insure?",
    summary: "Tell us about a new purchase, a move, a business, or a renewal. We’ll help you compare coverage for what changed.",
    checklist: ["Current policy or renewal notice", "The people, property, vehicles, or work involved", "A realistic effective date and any deadline"],
    image: "/images/editorial/desk-quote.webp",
    alt: "Two policy folders, a calculator, and vehicle keys ready for a quote comparison",
    action: "Get a quote",
    actionType: "quote" as const,
    icon: ClipboardPenLine,
  },
  {
    id: "change",
    label: "A policy change",
    context: "While covered",
    title: "Tell us when the policy facts change.",
    summary: "A new driver, address, employee, vehicle, renovation, or equipment purchase can change how the policy should be reviewed.",
    checklist: ["What changed and when", "Any lender, lease, or contract instructions", "Updated values, use, drivers, payroll, or locations"],
    image: "/images/editorial/desk-change.webp",
    alt: "A refreshed bungalow entrance with a moving box and new door hardware",
    action: "Contact the service desk",
    actionType: "link" as const,
    icon: RefreshCw,
  },
  {
    id: "claim",
    label: "Claim next steps",
    context: "After a loss",
    title: "A local person can help you find the next step.",
    summary: "The carrier decides coverage and handles the claim. Rafla can help locate reporting information, organize questions, and stay in the conversation.",
    checklist: ["Protect people and property from further harm", "Record the facts without guessing or admitting fault", "Use the carrier’s official claim-reporting path"],
    image: "/images/editorial/desk-claim.webp",
    alt: "A small scrape on a parked sedan’s bumper with a camera nearby for documentation",
    action: "Ask the office for help",
    actionType: "link" as const,
    icon: CarFront,
  },
  {
    id: "documents",
    label: "Certificate or bond",
    context: "For a deadline",
    title: "What does your contract require?",
    summary: "Certificates, additional-insured requests, bonds, and filings should be checked against the actual contract and policy.",
    checklist: ["The contract or sample certificate", "Exact holder, obligee, or filing instructions", "Deadline, project, vehicle, and operation details"],
    image: "/images/editorial/desk-certificate.webp",
    alt: "A contract binder, architectural plans, and hard hat on a workshop table",
    action: "Discuss the requirement",
    actionType: "link" as const,
    icon: FileBadge2,
  },
];

function DeskPhoto({ file }: { file: typeof deskFiles[number] }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <figure className="broker-cases__visual" data-photo={state}>
      {state === "failed" ? (
        <button type="button" className="desk-retry" onClick={() => {
          document.getElementById(`service-desk-tab-${file.id}`)?.focus();
          setState("loading");
        }}>
          <RefreshCw size={16} aria-hidden="true" /> Retry photo
        </button>
      ) : (
        <AtlasImage src={file.image} alt={file.alt} width="1536" height="1024" loading="lazy"
          sizes="(max-width: 900px) 100vw, 42vw"
          onLoad={() => setState("ready")} onError={() => setState("failed")} />
      )}
      <figcaption><span>Rafla / local service</span><strong>{file.context}</strong></figcaption>
    </figure>
  );
}

export default function BrokerServiceDesk() {
  const [activeId, setActiveId] = useState(deskFiles[0].id);
  const activeIndex = deskFiles.findIndex((file) => file.id === activeId);
  const active = deskFiles[activeIndex];

  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const lastIndex = deskFiles.length - 1;
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? lastIndex
        : ["ArrowDown", forward].includes(event.key)
          ? (currentIndex + 1) % deskFiles.length
          : (currentIndex - 1 + deskFiles.length) % deskFiles.length;
    const next = deskFiles[nextIndex];
    setActiveId(next.id);
    document.getElementById(`service-desk-tab-${next.id}`)?.focus();
  };

  return (
    <section className="broker-cases section-folio-host" aria-labelledby="broker-cases-title">
      <SectionFolio>Policy service</SectionFolio>
      <div className="atlas-container">
        <header className="broker-cases__heading">
          <div>
            <p className="ria-kicker">The broker service desk</p>
            <h2 id="broker-cases-title">How can we help?</h2>
          </div>
          <p>Choose a topic to see what to have ready when you contact us.</p>
        </header>

        <div className="broker-cases__shell">
          <div className="broker-cases__tabs" role="tablist" aria-label="Reasons to contact the broker desk">
            <SelectionRule selected={`service-desk-tab-${active.id}`} />
            {deskFiles.map((file, index) => {
              const Icon = file.icon;
              const selected = file.id === active.id;
              return (
                <button
                  id={`service-desk-tab-${file.id}`}
                  key={file.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="service-desk-panel"
                  tabIndex={selected ? 0 : -1}
                  onPointerEnter={event => {
                    if (!selected && event.pointerType === "mouse" && matchMedia("(hover: hover) and (pointer: fine)").matches) preparePhoto(file.image);
                  }}
                  onFocus={event => { if (!selected && event.currentTarget.matches(":focus-visible")) preparePhoto(file.image); }}
                  onClick={() => setActiveId(file.id)}
                  onKeyDown={(event) => moveTab(event, index)}
                >
                  {selected ? <Check className="desk-check" aria-hidden="true" /> : <Icon aria-hidden="true" />}
                  <span><small>{file.context}</small><strong>{file.label}</strong></span>
                  <ArrowRight aria-hidden="true" />
                </button>
              );
            })}
            <div className="broker-cases__office">
              <small>Mar Vista office</small>
              <strong>{site.hours.short}</strong>
              <span>English · Spanish · Arabic</span>
            </div>
          </div>

          <div
            id="service-desk-panel"
            className="broker-cases__panel"
            role="tabpanel"
            aria-labelledby={`service-desk-tab-${active.id}`}
            aria-live="polite"
          >
            <DeskPhoto key={active.id} file={active} />
            <article className="broker-cases__file" key={`file-${active.id}`}>
              <span className="broker-cases__file-label">{active.label}</span>
              <h3>{active.title}</h3>
              <p>{active.summary}</p>
              <ul>
                {active.checklist.map((item) => <li key={item}><span aria-hidden="true" />{item}</li>)}
              </ul>
              {active.actionType === "quote"
                ? <Link to={quoteLink()}>{active.action}<ArrowRight size={16} /></Link>
                : <Link to="/contact">{active.action}<ArrowRight size={16} /></Link>}
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
