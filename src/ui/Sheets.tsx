import type { ReactNode } from "react";
import { reference } from "../data/content";

export function Sheets() {
  const v8 = reference.v8;
  return (
    <section>
      <h1>Quick reference</h1>
      <p className="muted">These sheets stay open no matter which unit is locked.</p>
      <Fold title="Security+ V8 (SY0-801)">
        <p>{v8.intro}</p>
        <div className="v8">
          {v8.labels.map((label, index) => (
            <div key={label}>
              <span>{label}</span>
              <div className="v8-row">
                <i className="v7" style={{ width: `${(v8.v7[index] / 30) * 100}%` }} />
                <b>{v8.v7[index]}%</b>
              </div>
              <div className="v8-row">
                <i className="v8bar" style={{ width: `${(v8.v8[index] / 30) * 100}%` }} />
                <b>{v8.v8[index]}%</b>
              </div>
            </div>
          ))}
          <p className="muted">Top bar SY0-701. Bottom bar SY0-801.</p>
        </div>
        <Table headers={["What changed", "SY0-701", "SY0-801"]} rows={v8.rows.map((row) => [row.change, row.v7, row.v8])} />
        <p>{v8.note}</p>
      </Fold>
      <Fold title="Common ports (TCP / UDP)">
        <Table headers={["Port", "TCP / UDP", "Protocol", "Use"]} rows={reference.ports.map((row) => [row.port, row.transport, row.protocol, row.use])} />
        <p>{reference.portsNote}</p>
      </Fold>
      <Fold title="A+ troubleshooting method">
        <Steps steps={reference.troubleshooting} />
      </Fold>
      <Fold title="Malware removal (A+ Core 2)">
        <Steps steps={reference.malware} />
      </Fold>
      <Fold title="OSI and TCP/IP models">
        <Table headers={["Layer", "Name", "Data unit", "Examples"]} rows={reference.osi.map((row) => [row.layer, row.name, row.unit, row.examples])} />
        <p>{reference.osiNote}</p>
      </Fold>
      <Fold title="Incident response (Security+)">
        <Steps steps={reference.incident} />
      </Fold>
      <Fold title="Common attacks">
        <Table headers={["Attack", "What it is", "Defense"]} rows={reference.attacks.map((row) => [row.attack, row.what, row.defense])} />
      </Fold>
      <Fold title="Crypto basics">
        <Table headers={["Concept", "Remember"]} rows={reference.crypto.map((row) => [row.concept, row.remember])} />
      </Fold>
      <Fold title="Resources">
        <div className="links">
          {reference.links.map((link) => (
            <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
              <strong>{link.title}</strong>
              <span>{link.site}</span>
            </a>
          ))}
        </div>
      </Fold>
    </section>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="fold">
      <summary>{title}</summary>
      {children}
    </details>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Steps({ steps }: { steps: { title: string; detail: string }[] }) {
  return (
    <ol className="steps">
      {steps.map((step, index) => (
        <li key={step.title}>
          <span>{index + 1}</span>
          <div>
            <strong>{step.title}</strong>
            <p>{step.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
