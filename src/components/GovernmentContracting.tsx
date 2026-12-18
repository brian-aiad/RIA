import { ArrowUpRight } from "lucide-react";
import { site } from "../lib/site";
import "./GovernmentContracting.css";

export function GovernmentLink({ children, onClick }: {
  children: string;
  onClick?: () => void;
}) {
  return (
    <a className="government-link" href={site.governmentContractingUrl} target="_blank" rel="noopener noreferrer" onClick={onClick}>
      {children}
      <ArrowUpRight size={16} aria-hidden="true" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function GovernmentContracting() {
  return (
    <div className="government-brief">
      <svg aria-hidden="true" width="48" height="56" viewBox="0 0 48 56" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M11 2h22l10 10v35H11zM33 2v10h10M5 8v45h32M17 19h20M17 25h20M17 31h13M17 40h9" />
      </svg>
      <div>
        <h3>Government contracting</h3>
        <p>Insurance services, experience and industry codes for public agencies and contractors.</p>
      </div>
      <GovernmentLink>View capabilities statement</GovernmentLink>
    </div>
  );
}
