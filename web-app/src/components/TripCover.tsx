import { tripCoverKey, type CoverEnvironment } from "../lib/tripCover";

export function TripCover({ technique, water = "", environment, priority = false, wide = false }: {
  technique: string; water?: string; environment?: CoverEnvironment; priority?: boolean; wide?: boolean;
}) {
  const key = tripCoverKey(technique, water, environment);
  return <div className="trip-cover" data-cover={key}>
    <img alt="" src={`/images/notturna/${key}-960.webp`}
      srcSet={`/images/notturna/${key}-480.webp 480w, /images/notturna/${key}-960.webp 960w`}
      sizes={priority || wide ? "(min-width: 960px) 920px, 100vw" : "(min-width: 1000px) 360px, (min-width: 700px) 50vw, 100vw"}
      width="960" height="640" loading={priority ? "eager" : "lazy"} decoding="async" />
    <span className="cover-caption">Immagine illustrativa</span>
  </div>;
}
