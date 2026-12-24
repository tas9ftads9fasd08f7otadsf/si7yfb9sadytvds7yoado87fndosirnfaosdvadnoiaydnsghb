import type { StationChart, StationChartLine, StationCharts } from "./types";

/** The plot's own units; its SVG stretches to the card. */
export const PLOT = { width: 300, height: 64 };

/** Values as the app writes a chart's: whole degrees and speeds, a tenth of the rest. */
export function chartValue(line: Pick<StationChartLine, "unit" | "digits" | "quantity">, value: number): string {
  const rounded = Number(value.toFixed(line.digits)) + 0;
  const shown = (line.quantity === "windDirection" ? rounded % 360 : rounded).toLocaleString(undefined, {
    maximumFractionDigits: line.digits,
  });
  return line.unit.startsWith("°") ? `${shown}${line.unit}` : `${shown} ${line.unit}`;
}

/** The number of the span's last bucket. */
export function lastBucket(charts: StationCharts): number {
  const { start, end, width } = charts;
  if (start == null || end == null || !width) return 0;
  return Math.max(0, Math.floor((end - start) / width));
}

/** The bucket under a fraction of the way across the plots. */
export function bucketAt(charts: StationCharts, fraction: number): number {
  const last = lastBucket(charts);
  const span = ((charts.end ?? 0) - (charts.start ?? 0)) / (charts.width || 1);
  return Math.min(last, Math.max(0, Math.floor(Math.min(1, Math.max(0, fraction)) * span)));
}

/** How far across the plot a bucket's start is, 0 to 1; `into` moves on inside the bucket. */
export function across(charts: StationCharts, bucket: number, into = 0): number {
  const span = Math.max((charts.end ?? 0) - (charts.start ?? 0), 1);
  return Math.min(1, ((bucket + into) * (charts.width ?? 0)) / span);
}

const place = (value: number) => Number(value.toFixed(2));

/** A line through the middle of each bucket that holds a reading, joined over the ones that do not. */
export function linePath(charts: StationCharts, at: number[], values: number[], domain: number[]): string {
  const [low = 0, high = 1] = domain;
  const height = Math.max(high - low, Number.EPSILON);
  const points = at.map((bucket, index) => {
    const x = place(across(charts, bucket, 0.5) * PLOT.width);
    const y = place((1 - ((values[index] ?? low) - low) / height) * PLOT.height);
    return `${x} ${y}`;
  });
  if (points.length === 1) return `M${points[0]}h0.01`;
  return points.map((point, index) => `${index ? "L" : "M"}${point}`).join("");
}

/** Precipitation's bars from the plot's foot, the wettest its whole height; a dry bucket draws none. */
export function barsPath(charts: StationCharts, line: StationChartLine): string {
  const top = Math.max(...line.values, Number.EPSILON);
  const width = place(Math.max(across(charts, 1) * PLOT.width - 1, 1));
  return line.at
    .map((bucket, index) => {
      const value = line.values[index] ?? 0;
      if (value <= 0) return "";
      const height = place((value / top) * PLOT.height);
      return `M${place(across(charts, bucket) * PLOT.width)} ${PLOT.height}v${-height}h${width}v${height}z`;
    })
    .join("");
}

/** About a dozen wind arrows along the top, each toward where the wind blows. */
export function directionMarks(charts: StationCharts, line: StationChartLine): { left: number; turn: number }[] {
  const step = Math.max(1, Math.floor(line.at.length / 12));
  return line.at.flatMap((bucket, index) =>
    index % step ? [] : [{ left: across(charts, bucket, 0.5), turn: ((line.values[index] ?? 0) + 180) % 360 }],
  );
}

export function valueAt(line: StationChartLine, bucket: number): number | null {
  const index = line.at.indexOf(bucket);
  return index < 0 ? null : (line.values[index] ?? null);
}

/** Buckets a table's row gathers: hourly over a day, up to weekly over the season. */
const ROW: Record<string, number> = { day: 6, threeDays: 18, week: 36, season: 7 };

/** The chart as rows for a reader who cannot see it: each line's last value in the row, rain summed. */
export function tableRows(charts: StationCharts, chart: StationChart): { bucket: number; cells: string[] }[] {
  const step = ROW[charts.span ?? ""] ?? 6;
  const rows = new Map<number, (number | null)[]>();
  chart.lines.forEach((line, column) => {
    line.at.forEach((bucket, index) => {
      const row = Math.floor(bucket / step);
      const cells = rows.get(row) ?? chart.lines.map(() => null);
      const value = line.values[index] ?? 0;
      cells[column] = chart.kind === "precipitation" ? (cells[column] ?? 0) + value : value;
      rows.set(row, cells);
    });
  });
  return [...rows.entries()]
    .sort(([one], [two]) => one - two)
    .map(([row, cells]) => ({
      bucket: row * step,
      cells: cells.map((value, column) => (value === null ? "" : chartValue(chart.lines[column]!, value))),
    }));
}

/** "24 h", "3 days", "1 month" in the reader's language; `season` is the phone's word. */
export function spanTitle(span: string, season: string): string {
  const unit = (count: number, of: "day" | "month") =>
    new Intl.NumberFormat(undefined, { style: "unit", unit: of, unitDisplay: "long" }).format(count);
  switch (span) {
    case "day":
    case "tag":
      return "24 h";
    case "threeDays":
    case "dreitage":
      return unit(3, "day");
    case "week":
    case "woche":
      return unit(7, "day");
    case "monat":
      return unit(1, "month");
    default:
      return season;
  }
}

/** A day alone over the season, whose buckets are days in UTC; else with its time. */
export function momentWritten(seconds: number, isSeason: boolean): string {
  const at = new Date(seconds * 1000);
  return isSeason
    ? at.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : at.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
