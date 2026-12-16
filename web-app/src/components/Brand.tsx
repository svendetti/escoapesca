export function Brand() {
  return (
    <picture className="brand-art">
      <source media="(prefers-color-scheme: light)" srcSet="/escoapesca-light.svg" />
      <img src="/escoapesca.svg" width="800" height="164" alt="EscoAPesca" />
    </picture>
  );
}
