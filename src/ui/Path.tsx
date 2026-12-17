import { useState } from "react";
import { domainsOf, getUnit, tracks, type TrackId } from "../data/content";
import { bossLockReason, describeUnit, mockLockReason } from "../engine/mastery";
import type { Progress } from "../engine/types";
import { stageLabel } from "./bits";

export function Path({
  progress,
  now,
  onOpen,
}: {
  progress: Progress;
  now: Date;
  onOpen: (screen: { name: "unit"; unitId: string } | { name: "boss"; domainId: string } | { name: "mock"; trackId: TrackId }) => void;
}) {
  const [trackId, setTrackId] = useState<TrackId>("c1");
  const track = tracks.find((item) => item.key === trackId) ?? tracks[0];
  return (
    <section>
      <h1>Path</h1>
      <p className="muted">{track.info}</p>
      <div className="segmented" role="tablist">
        {tracks.map((item) => (
          <button key={item.key} type="button" className={item.key === trackId ? "on" : ""} onClick={() => setTrackId(item.key)}>
            {item.short}
          </button>
        ))}
      </div>
      {domainsOf(trackId).map((domain) => (
        <section key={domain.id} className="domain">
          <h2>
            {domain.name}
            {domain.optional ? " · optional" : ""}
            {domain.examPercent !== null ? <span> {domain.examPercent}%</span> : null}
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
      ))}
      <button className="secondary" type="button" onClick={() => onOpen({ name: "mock", trackId })}>
        {track.short} timed mock
        <small>{progress.mocks[trackId]?.passed ? "Passed" : mockLockReason(progress, trackId) ?? "Ready · 30 min · 90%"}</small>
      </button>
    </section>
  );
}
