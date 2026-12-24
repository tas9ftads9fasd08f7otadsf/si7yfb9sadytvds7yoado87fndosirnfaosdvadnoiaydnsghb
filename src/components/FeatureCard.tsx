import { featureRows, featureTitle } from "@/lib/feature";
import type { DetailsBlock, DetailsSheet, DetailsWeather } from "@/lib/types";
import { valueWritten } from "@/lib/weather";
import { useViewer } from "@/store/viewer";
import { ConnectionCard, LivePill } from "./Connection";
import { StationCharts } from "./StationCharts";
import "./feature-part.css";
import "./weather-card.css";

interface Props {
  properties: Record<string, unknown>;
  layer: string;
  details?: DetailsSheet | null;
  /** 130 When the phone answered `details`, from which a LIVE pill counts the age on. */
  asked?: number;
  /** 129 What a search listed it as, for a feature whose tags hold no name. */
  title?: string;
}

function Rows({ rows }: { rows: [string, string][] }) {
  // 151 A feature with no tags drew an empty grey block in the place panel.
  if (!rows.length) return null;
  return (
    <dl>{rows.flatMap(([key, value], index) => [<dt key={`${index}-k`}>{key}</dt>, <dd key={index}>{value}</dd>])}</dl>
  );
}

/** 28: a link or picture opens only on the web, whatever the data wrote. */
export function webAddress(text?: string | null): string | null {
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** 234 When the values were measured, in the reader's own time, in the core's sentence. */
export function weatherWhen(weather: DetailsWeather): string | null {
  if (!weather.measured) return null;
  const at = new Date(weather.measured);
  if (Number.isNaN(at.getTime())) return null;
  const written = at.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (weather.isOld ? weather.labels.old : weather.labels.measured).replace("%@", written);
}

/** 234 The weather card as the app draws it, temperature and snow large; its charts go under it. */
export function WeatherCard({ weather }: { weather: DetailsWeather }) {
  const when = weatherWhen(weather);
  return (
    <div className={weather.isOld ? "weather-card old" : "weather-card"}>
      {when ? <small className="weather-when">{when}</small> : null}
      <div className="weather-tiles">
        {weather.tiles.map((tile) => (
          <div key={tile.kind} className={tile.lead ? "weather-tile lead" : "weather-tile"} data-tile={tile.kind}>
            <small>{tile.title}</small>
            {tile.lines.map((line, at) => (
              <span key={`${line.quantity}-${at}`} className={line.doubtful ? "weather-line doubtful" : "weather-line"}>
                {line.label ? <small>{line.label}</small> : null}
                {at === 0 && tile.lead && !line.label ? <b>{valueWritten(line)}</b> : valueWritten(line)}
                {line.doubtful ? " ?" : null}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 345 The card, and under it the charts the phone offers for that station. */
function Weather({ block, weather, mapID }: { block: DetailsBlock; weather: DetailsWeather; mapID: string | null }) {
  const { charts } = block;
  return (
    <>
      <WeatherCard weather={weather} />
      {charts && mapID ? (
        <StationCharts key={`${mapID}/${charts.layer}/${charts.station}`} mapID={mapID} offer={charts} />
      ) : null}
    </>
  );
}

interface BlockProps {
  block: DetailsBlock;
  tags: [string, string][];
  answeredAt?: Date;
  mapID: string | null;
}

function Block({ block, tags, answeredAt, mapID }: BlockProps) {
  switch (block.kind) {
    case "rows":
      if (block.weather) return <Weather block={block} weather={block.weather} mapID={mapID} />;
      return block.connection ? (
        <ConnectionCard connection={block.connection} answeredAt={answeredAt} />
      ) : (
        <Rows rows={(block.rows ?? []).map((row) => [row.title, row.value])} />
      );
    case "text":
      return (
        <p className={block.warning ? "feature-note warning" : "feature-note"}>
          {block.title ? <small>{block.title}</small> : null}
          {block.text}
        </p>
      );
    case "link": {
      const href = webAddress(block.text);
      return href ? (
        <a className="feature-link" href={href} target="_blank" rel="noopener noreferrer">
          {block.title || href}
        </a>
      ) : null;
    }
    case "image": {
      const src = webAddress(block.text);
      return src ? (
        <div
          className="feature-image"
          role="img"
          aria-label={block.title ?? ""}
          style={{ backgroundImage: `url(${JSON.stringify(src)})` }}
        />
      ) : null;
    }
    case "allTags":
      return <Rows rows={tags} />;
    case "app":
      return (
        <div className="feature-part" data-part={block.part ?? ""}>
          {block.title ? <small>{block.title}</small> : null}
          {block.rows?.length ? (
            <dl>
              {block.rows.flatMap((row, index) => [
                <dt key={`${index}-k`}>{row.title}</dt>,
                <dd key={index} className={row.standIn ? "stand-in" : undefined}>
                  {row.value}
                </dd>,
              ])}
            </dl>
          ) : null}
        </div>
      );
    case "weather":
      return block.weather ? <Weather block={block} weather={block.weather} mapID={mapID} /> : null;
    default:
      return null;
  }
}

/** Values are a server's words: they go in as text, never as markup. 21: a layout's sections first. */
export function FeatureCard({ properties, layer, details, asked, title: listed }: Props) {
  const mapID = useViewer((state) => state.mapID);
  const title = details?.title || listed || featureTitle(properties);
  if (!details) {
    return (
      <div className="feature">
        {title ? <b>{title}</b> : null}
        {layer ? <small>{layer}</small> : null}
        <Rows rows={featureRows(properties)} />
      </div>
    );
  }
  const read = new Set(details.keys);
  const tags = featureRows(properties).filter(([key]) => !read.has(key));
  const { live } = details;
  const answeredAt = asked != null && live?.ageSeconds != null ? new Date(asked - live.ageSeconds * 1000) : undefined;
  return (
    <div className="feature">
      {title ? <b>{title}</b> : null}
      {layer ? <small>{layer}</small> : null}
      {live ? (
        <div className="feature-live">
          <LivePill live={live} asked={asked} />
        </div>
      ) : null}
      {details.sections.map((section, index) => (
        <section key={index}>
          {section.title ? <h4>{section.title}</h4> : null}
          {section.blocks.map((block, at) => (
            <Block key={at} block={block} tags={tags} answeredAt={answeredAt} mapID={mapID} />
          ))}
        </section>
      ))}
    </div>
  );
}
