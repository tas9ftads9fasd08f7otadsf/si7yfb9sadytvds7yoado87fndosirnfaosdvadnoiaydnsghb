"use client";

import { useEffect, useState } from "react";
import type { EsriService, EsriServiceInfo } from "@/lib/types";
import { changeEsri, loadEsri, loadEsriInfo, openEsri, pickStyle, useViewer } from "@/store/viewer";
import { Switch } from "../ui/Switch";
import { Sym } from "../ui/Sym";

/** 67 Edit map's Esri services: each opens its page, where its layers are ticked as on the phone. */
export function EsriServices() {
  const words = useViewer((state) => state.words);
  const esri = useViewer((state) => state.esri);
  const open = useViewer((state) => state.esriOpen);
  const mapID = useViewer((state) => state.mapID);
  const layerCount = useViewer((state) => state.portable?.stack?.length);
  useEffect(() => {
    void loadEsri();
  }, [mapID, layerCount]);
  if (!esri?.services.length) return null;
  return (
    <>
      <h2 className="title">{words.esriServices}</h2>
      <div className="list" id="esriServices">
        {esri.services.map((service) => (
          <button
            type="button"
            className="row"
            key={service.id}
            data-service={service.id}
            aria-expanded={open === service.id}
            onClick={() => openEsri(open === service.id ? null : service.id)}
          >
            <Sym name="globe" />
            <div className="words">
              {service.name}
              <small>{service.detail}</small>
            </div>
            <Sym name={open === service.id ? "chevron.down" : "chevron.right"} />
          </button>
        ))}
      </div>
      {esri.services
        .filter((service) => service.id === open)
        .map((service) => (
          <ServicePage service={service} key={service.id} />
        ))}
    </>
  );
}

function ServicePage({ service }: { service: EsriService }) {
  const words = useViewer((state) => state.words);
  const styleID = useViewer((state) => state.styleID);
  const readsInfo = useViewer((state) => state.esri?.readsInfo);
  // the label's time stays the same for a second read in one minute
  const [reads, setReads] = useState(0);
  return (
    <div className="card" id="esriServicePage">
      <h3 className="title">
        {service.name}
        <small className="foot-note">{service.subtitle}</small>
      </h3>
      <div className="list">
        <div className="row">
          <div className="words">
            {words.esriAddress}
            <small>{service.url}</small>
          </div>
        </div>
        <div className="row">
          <div className="words">
            {words.takenAs}
            <small>{service.take}</small>
          </div>
        </div>
        <button
          type="button"
          className="row add"
          id="readEsriAgain"
          onClick={() => void changeEsri(service.id, { kind: "read" }).then(() => setReads((count) => count + 1))}
        >
          <Sym name="arrow.clockwise" />
          {service.readAgain}
        </button>
        {service.style && service.style !== styleID ? (
          <button
            type="button"
            className="row add"
            id="esriServiceStyle"
            onClick={() => pickStyle(service.style ?? null)}
          >
            <Sym name="square.3.layers.3d" />
            {service.name}
          </button>
        ) : null}
      </div>
      {readsInfo ? <ServiceInfo service={service.id} key={`${service.readAgain} ${reads}`} /> : null}
      <h3 className="title">{words.layers}</h3>
      <div className="list" id="esriServiceLayers">
        {service.layers.length === 0 ? <div className="row dimmed">{words.noLayerList}</div> : null}
        {service.layers.map((layer) => (
          <div className="row" key={layer.id} data-esri-layer={layer.id} data-locked={layer.refusal ? "" : undefined}>
            <Sym name={layer.symbol} />
            <div className="words">
              {layer.name}
              <small>{layer.subtitle}</small>
            </div>
            <Switch
              isOn={layer.layer != null}
              isLocked={layer.refusal != null}
              label={words.drawOnMap.replace("{name}", layer.name)}
              onChange={(drawn) => void changeEsri(service.id, { kind: drawn ? "add" : "remove", layer: layer.id })}
            />
          </div>
        ))}
      </div>
      <div className="foot-note">{service.footnote}</div>
      <button
        type="button"
        className="action"
        id="forgetEsriService"
        onClick={() => void changeEsri(service.id, { kind: "forget" })}
      >
        <Sym name="trash" />
        {words.forgetService}
      </button>
    </div>
  );
}

/** 376 The service's own facts, read from it only once asked for. */
function ServiceInfo({ service }: { service: string }) {
  const words = useViewer((state) => state.words);
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [info, setInfo] = useState<EsriServiceInfo | null>(null);
  const toggle = async () => {
    if (open || info) {
      setOpen(!open);
      return;
    }
    setReading(true);
    const read = await loadEsriInfo(service);
    setReading(false);
    setInfo(read);
    setOpen(read != null);
  };
  return (
    <div className="list" id="esriServiceInfo">
      <button type="button" className="row" aria-expanded={open} disabled={reading} onClick={() => void toggle()}>
        <Sym name="info.circle" />
        <div className="words">
          {words.serviceDetails}
          {info ? <small>{info.headline}</small> : null}
        </div>
        <Sym name={open ? "chevron.down" : "chevron.right"} />
      </button>
      {open && info && !info.facts.length ? <div className="row dimmed">{words.noServiceDetails}</div> : null}
      {open
        ? info?.facts.map((fact) => (
            <div className="row" key={fact.title}>
              <div className="words">
                {fact.title}
                <small>{fact.text}</small>
              </div>
            </div>
          ))
        : null}
    </div>
  );
}
