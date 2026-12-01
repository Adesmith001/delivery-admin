import { date, type Row } from "./api";
export function RiderMap({ location, name }: { location: Row; name: string }) {
  const lat = Number(location.lat),
    lng = Number(location.lng),
    stale =
      Date.now() - new Date(String(location.recorded_at)).getTime() > 120000;
  const bounds = [lng - 0.012, lat - 0.008, lng + 0.012, lat + 0.008].join(",");
  return (
    <section className="rider-map">
      <div>
        <h2>{name}</h2>
        <p className={stale ? "danger" : "muted"}>
          {stale ? "Position is stale. Last received" : "Last received"}{" "}
          {date(location.recorded_at)} · ±
          {Math.round(Number(location.accuracy))} m
        </p>
      </div>
      <iframe
        title={`${name} latest rider location`}
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bounds)}&layer=mapnik&marker=${lat},${lng}`}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <a
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}
        target="_blank"
        rel="noreferrer"
      >
        Open larger map ↗
      </a>
    </section>
  );
}
