/**
 * Hover and focus cannot be pointed at in a static story, so the states the designer drew are forced with a class on the wrapper, with the same declarations as the component's own
 * `:hover` and `:focus-visible` rules (tokens only). The real states are in the components' stylesheets and are tested there.
 */
export function ForcedStates() {
  return (
    <style>{`
      .force-hover .pl-dcard { transform: translateY(-2px); }
      .force-hover .pl-dcard .pl-thumb { border-color: var(--color-border-strong); box-shadow: var(--effect-shadow-popover); }
      .force-focus .pl-dcard .pl-thumb { box-shadow: var(--effect-focus-ring-canvas); }
      .force-hover .pl-scard { border-color: var(--color-border-strong); }
      .force-hover .pl-dcard__menu .pl-menu__button, .force-focus .pl-dcard__menu .pl-menu__button, .force-hover .pl-scard__menu .pl-menu__button { color: var(--color-icon-muted); }
      .force-hover .pl-msgbox__send:not([aria-disabled="true"]) { background: var(--color-surface-inverse-hover); }
      .force-focus .pl-msgbox__send { box-shadow: var(--pl-ring); }
      .force-hover .pl-nav-item { color: var(--color-text-default); }
    `}</style>
  );
}
