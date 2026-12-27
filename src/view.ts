import { findPlace, type Side } from './place.js';

export type Content = string | Element;

// "!important" keeps styles of the page away from the hint.
const CSS = `
:host {
  all: initial !important;
  position: fixed !important;
  left: var(--_x, 0) !important;
  top: var(--_y, 0) !important;
  z-index: 2147483647 !important;
  display: block !important;
  box-sizing: border-box !important;
  width: max-content !important;
  max-width: min(var(--hoverhint-width, 280px), 100vw - 16px) !important;
  padding: var(--hoverhint-padding, 6px 10px) !important;
  border-radius: var(--hoverhint-radius, 6px) !important;
  background: var(--hoverhint-background, #1f252b) !important;
  color: var(--hoverhint-color, #fff) !important;
  font: var(--hoverhint-font, 14px/1.4 system-ui, sans-serif) !important;
  overflow: visible !important;
  overflow-wrap: anywhere !important;
  white-space: pre-line !important;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.25), 0 3px 12px rgb(0 0 0 / 0.25) !important;
}
i {
  position: absolute;
  width: 8px;
  height: 8px;
  margin: -4px;
  background: inherit;
  transform: rotate(45deg);
}
:host([data-side='top']) i { top: 100%; left: var(--_arrow); }
:host([data-side='bottom']) i { top: 0; left: var(--_arrow); }
:host([data-side='left']) i { left: 100%; top: var(--_arrow); }
:host([data-side='right']) i { left: 0; top: var(--_arrow); }
@media (prefers-reduced-motion: no-preference) {
  :host { animation: show 0.12s ease-out !important; }
  @keyframes show { from { opacity: 0; } }
}
@media (forced-colors: active) {
  :host { border: 1px solid !important; }
  i { display: none; }
}
@media print {
  :host { display: none !important; }
}`;

const sheets = new WeakMap<Document, CSSStyleSheet>();
let count = 0;

/** A style sheet made by a script is allowed under a strict Content Security Policy. */
function sheetFor(page: Document): CSSStyleSheet {
  let sheet = sheets.get(page);
  if (!sheet) {
    // A frame needs a style sheet of its own window.
    sheet = new (page.defaultView ?? window).CSSStyleSheet();
    sheet.replaceSync(CSS);
    sheets.set(page, sheet);
  }
  return sheet;
}

/** Finds the place in the page for the hint. In a modal dialog, only elements inside of it can be used. */
function parentFor(target: Element): ParentNode {
  const root = target.getRootNode();
  return (
    target.closest('dialog, [popover]') ??
    (root instanceof target.ownerDocument.defaultView!.ShadowRoot ? root : target.ownerDocument.body)
  );
}

/** The visible hint. */
export class View {
  readonly host: HTMLElement;
  private content: Content = '';
  private frame = 0;
  private last = '';
  private readonly window: Window;

  constructor(
    readonly target: Element,
    private readonly side: Side,
    private readonly onLost: () => void,
  ) {
    const page = target.ownerDocument;
    this.window = page.defaultView!;
    this.host = page.createElement('div');
    this.host.id = `hoverhint-${++count}`;
    this.host.setAttribute('role', 'tooltip');
    this.host.dir = this.window.getComputedStyle(target).direction;
    const shadow = this.host.attachShadow({ mode: 'open' });
    shadow.adoptedStyleSheets = [sheetFor(page)];
    shadow.append(page.createElement('slot'), page.createElement('i'));
  }

  setContent(content: Content): void {
    if (content === this.content) return;
    this.content = content;
    this.host.replaceChildren(content);
    this.describe();
    this.last = '';
  }

  open(): void {
    parentFor(this.target).append(this.host);
    // The top layer of the browser is above everything else, and nothing cuts it off.
    if (typeof this.host.showPopover === 'function') {
      this.host.popover = 'manual';
      this.host.showPopover();
    }
    this.follow();
  }

  close(): void {
    this.window.cancelAnimationFrame(this.frame);
    this.describe(false);
    this.host.remove();
  }

  /** Lets screen readers read the hint after the name of the element. */
  private describe(on = true): void {
    const { target, host } = this;
    const ids = (target.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== host.id);
    const text = host.textContent.trim();
    // A hint that repeats the name would be read twice.
    const isName = text === target.getAttribute('aria-label')?.trim() || text === target.textContent.trim();
    if (on && !isName) ids.push(host.id);
    if (ids.length > 0) target.setAttribute('aria-describedby', ids.join(' '));
    else target.removeAttribute('aria-describedby');
  }

  /** Keeps the hint next to its element while the page scrolls or changes. */
  private follow = (): void => {
    const { target, host } = this;
    const { left, top, width, height } = target.getBoundingClientRect();
    const { clientWidth, clientHeight } = target.ownerDocument.documentElement;
    const isVisible =
      width + height > 0 && left < clientWidth && top < clientHeight && left + width > 0 && top + height > 0;
    if (!target.isConnected || !host.isConnected || !isVisible) {
      this.onLost();
      return;
    }
    const { offsetWidth, offsetHeight } = host;
    const now = [left, top, width, height, clientWidth, clientHeight, offsetWidth, offsetHeight].join();
    if (now !== this.last) {
      this.last = now;
      const place = findPlace(
        { left, top, width, height },
        { width: offsetWidth, height: offsetHeight },
        { width: clientWidth, height: clientHeight },
        this.side,
      );
      host.dataset.side = place.side;
      host.style.setProperty('--_x', `${place.left}px`);
      host.style.setProperty('--_y', `${place.top}px`);
      host.style.setProperty('--_arrow', `${place.arrow}px`);
    }
    this.frame = this.window.requestAnimationFrame(this.follow);
  };
}
