import { useState } from "react";
import { domainsOf, getUnit, tracks, type TrackId } from "../data/content";
import { officialWeights } from "../engine/exam";
import { bossLockReason, describeUnit, examLockReason, mockLockReason, readinessFor, setSecurityVersion } from "../engine/mastery";
import type { Progress } from "../engine/types";
import { stageLabel } from "./bits";

export function Path({
  progress,
  now,
  onOpen,
  onChange,
}: {
  progress: Progress;
  now: Date;
  onOpen: (screen: { name: "unit"; unitId: string } | { name: "boss"; domainId: string } | { name: "mock"; trackId: TrackId } | { name: "exam"; trackId: TrackId }) => void;
  onChange?: (progress: Progress) => void;
}) {
  const [trackId, setTrackId] = useState<TrackId>("c1");
  const track = tracks.find((item) => item.key === trackId) ?? tracks[0];
  const version = progress.securityVersion ?? "801";
  const ready = trackId === "thm" ? null : readinessFor(progress, trackId);
  return (
    <section>
      <h1>Path</h1>
      <p className="muted">{trackId === "sec" ? (version === "801" ? "Up to 90 questions · 90 minutes · pass 750 of 900. SY0-801 domains: General 16%, Threats 24%, Architecture 19%, Operations 27%, Program Management 14%." : "Up to 90 questions · 90 minutes · pass 750 of 900. SY0-701 domains: General 12%, Threats 22%, Architecture 18%, Operations 28%, Program Management 20%.") : track.info}</p>
      {trackId === "sec" ? (
        <div className="segmented" role="tablist" aria-label="Security+ version">
          <button type="button" className={version === "701" ? "on" : ""} onClick={() => onChange?.(setSecurityVersion(progress, "701"))}>
            SY0-701
          </button>
          <button type="button" className={version === "801" ? "on" : ""} onClick={() => onChange?.(setSecurityVersion(progress, "801"))}>
            SY0-801
          </button>
        </div>
      ) : null}
      {ready ? (
        <p className="callout">
          Readiness: estimated scaled score {ready.predicted} / 900. Pass mark {ready.passMark}. Domain mastery {Math.round(ready.masteryRatio * 100)}%.
        </p>
      ) : null}
      <div className="segmented" role="tablist">
        {tracks.map((item) => (
          <button key={item.key} type="button" className={item.key === trackId ? "on" : ""} onClick={() => setTrackId(item.key)}>
            {item.short}
          </button>
        ))}
      </div>
      {domainsOf(trackId).map((domain, index) => {
        const weights = trackId === "sec" ? officialWeights("sec", version) : [];
        const percent = trackId === "sec" && !domain.optional ? weights[index] ?? domain.examPercent : domain.examPercent;
        return (
        <section key={domain.id} className="domain">
          <h2>
            {domain.name}
            {domain.optional ? " · optional" : ""}
            {percent !== null && percent !== undefined ? <span> {percent}%</span> : null}
          </h2>
          <ul className="unit-list">
            {domain.unitIds.map((unitId) => {
              const unit = getUnit(unitId);
              const view = describeUnit(progress, unitId, now);
              return (
                <li key={unitId}>
                  <button type="button" onClick={() => onOpen({ name: "unit", unitId })}>
                    <span>
                      <strong>
                        {unit.code} {unit.name}
                      </strong>
                      <small>{view.stage === "locked" ? view.reason : stageLabel(view.stage)}</small>
                    </span>
                    <em>{stageLabel(view.stage)}</em>
                  </button>
                </li>
              );
            })}
          </ul>
          {domain.optional ? null : (
            <button className="secondary" type="button" onClick={() => onOpen({ name: "boss", domainId: domain.id })}>
              {domain.name} boss
              <small>{progress.bosses[domain.id]?.passed ? "Passed" : bossLockReason(progress, domain.id) ?? "Ready · 90%"}</small>
            </button>
          )}
        </section>
        );
      })}
      <button className="secondary" type="button" onClick={() => onOpen({ name: "mock", trackId })}>
        {track.short} quick mock
        <small>{progress.mocks[trackId]?.passed ? "Passed" : mockLockReason(progress, trackId) ?? "Ready · 30 min · 90%"}</small>
      </button>
      {trackId !== "thm" ? (
        <button className="secondary" type="button" onClick={() => onOpen({ name: "exam", trackId })}>
          {track.short} Exam Mode
          <small>{progress.exams?.[trackId]?.passed ? `Best ${progress.exams[trackId]?.bestScaled}` : examLockReason(progress, trackId) ?? "Ready · 90 questions · 90 min"}</small>
        </button>
      ) : null}
    </section>
  );
}
