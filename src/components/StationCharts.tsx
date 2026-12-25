"use client";

import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { backend } from "@backend";
import {
  PLOT,
  across,
  barsPath,
  bucketAt,
  chartValue,
  directionMarks,
  lastBucket,
  linePath,
  momentWritten,
  spanTitle,
  tableRows,
  valueAt,
} from "@/lib/station-charts";
import type { StationChart, StationCharts as Charts, StationChartsOffer } from "@/lib/types";
import { useViewer } from "@/store/viewer";
import "./station-charts.css";

/** The palette's eight hues in order; a ninth line is drawn grey, never a hue again. */
const hue = (index: number) => (index < 8 ? `var(--series-${index + 1})` : "var(--secondary)");

function Spans({
  spans,
  shown,
  season,
  onPick,
}: {
  spans: string[];
  shown: string;
  season: string;
  onPick: (span: string) => void;
}) {
  const words = useViewer((state) => state.words);
  return (
    <div className="station-spans" role="group" aria-label={words.stationCharts}>
      {spans.map((span) => (
        <button type="button" key={span} data-span={span} aria-pressed={span === shown} onClick={() => onPick(span)}>
          {spanTitle(span, season)}
        </button>
      ))}
    </div>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const words = useViewer((state) => state.words);
  return (
    <p className="station-failed" role="status">
      {words.stationChartsFailed}{" "}
      <button type="button" className="link" onClick={onRetry}>
        {words.stationChartsRetry}
      </button>
    </p>
  );
}

function Plot({
  charts,
  chart,
  bucket,
  scrubbed,
}: {
  charts: Charts;
  chart: StationChart;
  bucket: number;
  scrubbed: boolean;
}) {
  const words = useViewer((state) => state.words);
  const drawn = useMemo(
    () =>
      chart.kind === "precipitation"
        ? {
            bars: barsPath(charts, chart.lines[0]!),
            lines: chart.running
              ? [
                  {
                    index: 1,
                    dashed: false,
                    path: linePath(charts, chart.lines[0]!.at, chart.running, [
                      0,
                      Math.max(chart.running.at(-1) ?? 0, Number.EPSILON),
                    ]),
                  },
                ]
              : [],
            marks: [],
          }
        : {
            bars: "",
            lines: chart.lines.flatMap((line, index) =>
              line.quantity === "windDirection"
                ? []
                : [
                    {
                      index,
                      dashed: line.quantity === "windGust",
                      path: linePath(charts, line.at, line.values, chart.domain),
                    },
                  ],
            ),
            marks: chart.lines
              .filter((line) => line.quantity === "windDirection")
              .flatMap((line) => directionMarks(charts, line)),
          },
    [charts, chart],
  );
  const read = chart.lines.map((line) => {
    const value = valueAt(line, bucket);
    return { title: line.title, quantity: line.quantity, said: value === null ? null : chartValue(line, value) };
  });
  if (chart.running) {
    const heard = chart.lines[0]!.at.filter((at) => at <= bucket).length;
    const sum = heard ? chart.running[heard - 1]! : 0;
    read.push({ title: words.stationChartsSum, quantity: "", said: chartValue(chart.lines[0]!, sum) });
  }
  const bounds =
    chart.low != null && chart.high != null
      ? [chart.low, chart.high].map((value) => chartValue(chart.lines[0]!, value))
      : [];
  const alternative = [
    read.flatMap(({ title, said }) => (said ? [title === chart.title ? said : `${title} ${said}`] : [])).join(", "),
    bounds.join(" – "),
  ];
  return (
    <figure className="station-chart" data-chart={chart.kind}>
      <figcaption>
        <span>{chart.title}</span>
        {read.length === 1 && read[0]!.said ? <b>{read[0]!.said}</b> : null}
      </figcaption>
      <div className="station-plot" role="img" aria-label={`${chart.title}: ${alternative.filter(Boolean).join("; ")}`}>
        <svg viewBox={`0 0 ${PLOT.width} ${PLOT.height}`} preserveAspectRatio="none" aria-hidden="true">
          {drawn.bars ? <path className="bars" d={drawn.bars} style={{ fill: hue(0) }} /> : null}
          {drawn.lines.map((line) => (
            <path
              key={line.index}
              className={line.dashed ? "line dashed" : "line"}
              d={line.path}
              style={{ stroke: hue(line.index) }}
            />
          ))}
        </svg>
        {drawn.marks.map((mark, index) => (
          <i
            key={index}
            style={{ left: `${mark.left * 100}%`, transform: `translateX(-50%) rotate(${mark.turn}deg)` }}
          />
        ))}
        {scrubbed ? <span className="station-rule" style={{ left: `${across(charts, bucket, 0.5) * 100}%` }} /> : null}
      </div>
      <div className="station-bounds">
        {bounds.map((said, index) => (
          <span key={index}>{said}</span>
        ))}
      </div>
      {read.length > 1 ? (
        <ul className="station-legend">
          {read.map((line, index) => (
            <li key={index}>
              {line.quantity === "windDirection" ? (
                <i />
              ) : (
                <span
                  className={line.quantity === "windGust" ? "key dashed" : "key"}
                  style={{ borderColor: hue(index) }}
                />
              )}
              {line.title}
              {line.said ? <b>{line.said}</b> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}

function Tables({ charts }: { charts: Charts }) {
  const words = useViewer((state) => state.words);
  const [open, setOpen] = useState(false);
  const isSeason = charts.span === "season";
  return (
    <details className="station-tables" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{words.stationChartsTable}</summary>
      {open
        ? charts.charts.map((chart) => (
            <div key={chart.kind} className="station-table" role="region" aria-label={chart.title} tabIndex={0}>
              <table>
                <caption>{chart.title}</caption>
                <thead>
                  <tr>
                    <th scope="col">{words.stationChartsTime}</th>
                    {chart.lines.map((line, index) => (
                      <th scope="col" key={index}>
                        {line.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tableRows(charts, chart).map((row) => (
                    <tr key={row.bucket}>
                      <th scope="row">
                        {momentWritten((charts.start ?? 0) + row.bucket * (charts.width ?? 0), isSeason)}
                      </th>
                      {row.cells.map((cell, index) => (
                        <td key={index}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        : null}
    </details>
  );
}

/** One scrub reads every chart at the same instant; the slider is the same scrub by keyboard. */
function Plots({ charts }: { charts: Charts }) {
  const words = useViewer((state) => state.words);
  const [scrub, setScrub] = useState<number | null>(null);
  if (!charts.charts.length) return <p className="station-empty">{words.stationChartsEmpty}</p>;
  const last = lastBucket(charts);
  const bucket = scrub ?? last;
  const isSeason = charts.span === "season";
  const { start = 0, end = 0, width = 0 } = charts;
  const when = momentWritten(scrub === null ? (end ?? 0) : (start ?? 0) + bucket * (width ?? 0), isSeason);
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setScrub(bucketAt(charts, (event.clientX - box.left) / Math.max(box.width, 1)));
  };
  return (
    <>
      <small className="station-when">{when}</small>
      <div className="station-plots" onPointerMove={follow} onPointerDown={follow}>
        {charts.charts.map((chart) => (
          <Plot key={chart.kind} charts={charts} chart={chart} bucket={bucket} scrubbed={scrub !== null} />
        ))}
      </div>
      <input
        type="range"
        className="station-scrub"
        aria-label={words.stationChartsTime}
        aria-valuetext={when}
        min={0}
        max={last}
        value={bucket}
        onChange={(event) => setScrub(Number(event.target.value))}
      />
      <Tables charts={charts} />
    </>
  );
}

function Season({
  mapID,
  offer,
  label,
  onLoad,
}: {
  mapID: string;
  offer: StationChartsOffer;
  label: string;
  onLoad: () => void;
}) {
  const [size, setSize] = useState("…");
  const { layer, station } = offer;
  useEffect(() => {
    let current = true;
    backend.stationSeasonSize(mapID, { layer, station }).then(
      (said) => current && said && setSize(said),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [mapID, layer, station]);
  return (
    <button type="button" className="station-season" onClick={onLoad}>
      {label.replace("%@", size)}
    </button>
  );
}

function Pictures({ mapID, offer, charts }: { mapID: string; offer: StationChartsOffer; charts: Charts }) {
  const [span, setSpan] = useState("woche");
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  return (
    <div className="station-charts" data-kind="pictures">
      <small className="station-when">{charts.labels.pictures}</small>
      <Spans
        spans={charts.spans}
        shown={span}
        season={charts.labels.season}
        onPick={(picked) => {
          setSpan(picked);
          setFailed(false);
        }}
      />
      {failed ? (
        <Failed
          onRetry={() => {
            setTries(tries + 1);
            setFailed(false);
          }}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- the phone answers it; there is no image server
        <img
          key={`${span}-${tries}`}
          src={backend.stationPictureURL(mapID, offer, span)}
          alt={`${charts.labels.pictures}, ${spanTitle(span, charts.labels.season)}`}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

/** 345 A station's charts under its weather card, asked of the phone once the card is shown. */
export function StationCharts({ mapID, offer }: { mapID: string; offer: StationChartsOffer }) {
  const words = useViewer((state) => state.words);
  const { layer, station } = offer;
  const [span, setSpan] = useState("day");
  const [answers, setAnswers] = useState<Record<string, Charts>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [wantsSeason, setWantsSeason] = useState(false);
  const [tries, setTries] = useState(0);
  const answer = answers[span];
  const known = answer ?? Object.values(answers).at(-1);
  const waits = span === "season" && !wantsSeason;
  const asks = !answer && !waits;

  useEffect(() => {
    if (!asks) return;
    let current = true;
    backend.stationCharts(mapID, { layer, station }, span).then(
      (said) => current && setAnswers((held) => ({ ...held, [span]: said })),
      () => current && setFailed(span),
    );
    return () => {
      current = false;
    };
  }, [mapID, layer, station, span, asks, tries]);

  const retry = () => {
    setFailed(null);
    setTries(tries + 1);
  };
  if (!known) {
    return (
      <div className="station-charts">
        {failed ? (
          <Failed onRetry={retry} />
        ) : (
          <p className="station-loading" role="status">
            {words.loading}
          </p>
        )}
      </div>
    );
  }
  if (known.kind === "pictures") return <Pictures mapID={mapID} offer={offer} charts={known} />;
  if (known.kind !== "charts") return null;
  return (
    <div className="station-charts" data-kind="charts" aria-busy={asks && failed !== span}>
      <Spans
        spans={known.spans}
        shown={span}
        season={known.labels.season}
        onPick={(picked) => {
          setSpan(picked);
          setFailed(null);
        }}
      />
      {answer ? (
        <Plots key={span} charts={answer} />
      ) : waits ? (
        <Season mapID={mapID} offer={offer} label={known.labels.loadSeason} onLoad={() => setWantsSeason(true)} />
      ) : failed === span ? (
        <Failed onRetry={retry} />
      ) : (
        <p className="station-loading" role="status">
          {words.loading}
        </p>
      )}
    </div>
  );
}
