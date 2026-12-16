export function UiIcon({ name }: { name: "search" | "calendar-days" | "user-round" | "bell" | "user-round-plus" }) {
  return <img className="ui-icon" src={`/icons/lucide/${name}.svg`} width="20" height="20" alt="" aria-hidden="true" />;
}
