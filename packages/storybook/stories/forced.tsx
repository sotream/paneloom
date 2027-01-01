/**
 * Hover and focus cannot be pointed at in a static story, so the states the designer drew are forced with a class on the wrapper, with the same declarations as the component's own
 * `:hover` and `:focus-visible` rules (tokens only). The real states are in the components' stylesheets and are tested there.
 */
export function ForcedStates() {
  return (
    <style>{`
      .force-hover .pl-dcard { border-color: var(--color-border-strong); box-shadow: var(--effect-shadow-popover); }
      .force-focus .pl-dcard { box-shadow: var(--effect-focus-ring-canvas); }
      .force-hover .pl-scard { border-color: var(--color-border-strong); box-shadow: var(--effect-shadow-popover); }
      .force-focus .pl-scard { box-shadow: var(--effect-focus-ring-canvas); }
      .force-tilt .pl-dcard__thumb { transform: rotateX(var(--pl-tilt-x)) rotateY(var(--pl-tilt-y)) scale(var(--pl-tilt-scale)); }
      .force-tilt .pl-dcard { perspective: var(--pl-tilt-perspective); }
      .force-tilt .pl-dcard__thumb::before { --pl-rim: 1; }
      .force-hover .pl-scard::after { content: ""; position: absolute; inset: 0; z-index: 2; box-sizing: border-box; padding: var(--pl-rim-width); border-radius: inherit; pointer-events: none; background: conic-gradient(from var(--pl-rim-angle), var(--pl-steel), var(--pl-shine) var(--pl-rim-p1), var(--pl-steel) var(--pl-rim-p3), var(--pl-shine) var(--pl-rim-p5), var(--pl-steel)); -webkit-mask: linear-gradient(var(--color-text-default) 0 0) content-box, linear-gradient(var(--color-text-default) 0 0); -webkit-mask-composite: xor; mask: linear-gradient(var(--color-text-default) 0 0) content-box exclude, linear-gradient(var(--color-text-default) 0 0); }
      .force-hover .pl-dcard__menu .pl-menu__button, .force-focus .pl-dcard__menu .pl-menu__button { background: var(--color-surface-default); border-color: var(--color-border-default); }
      .force-hover .pl-dcard__menu .pl-menu__button, .force-focus .pl-dcard__menu .pl-menu__button, .force-hover .pl-scard__menu .pl-menu__button, .force-focus .pl-scard__menu .pl-menu__button { color: var(--color-icon-muted); }
      .force-hover .pl-chat-option { background: var(--color-surface-hover); }
      .force-focus .pl-chat-option { box-shadow: var(--pl-ring); }
      .force-hover .pl-msgbox__send:not([aria-disabled="true"]) { background: var(--color-surface-inverse-hover); }
      .force-focus .pl-msgbox__send { box-shadow: var(--pl-ring); }
      .force-focus .pl-searchable__trigger { box-shadow: var(--pl-ring); }
      .force-hover .pl-nav-item { color: var(--color-text-default); background-color: var(--color-surface-hover); }
      .force-hover .pl-nav-item::after { background-color: var(--color-border-strong); }
      .force-tab-second .pl-tabs__tab:nth-of-type(2) { color: var(--color-text-default); background-color: var(--color-surface-hover); }
      .force-tab-first .pl-tabs__tab:first-of-type { color: var(--color-text-default); }
      .force-tab-first .pl-tabs__tab:first-of-type::before { background-color: var(--color-surface-hover); }
      .force-tab-first .pl-tabs__tab:first-of-type::after { background-color: var(--color-border-strong); }
      .force-tab-first .pl-tabs__tab:first-of-type { background-color: transparent; }
    `}</style>
  );
}
