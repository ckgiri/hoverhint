import type { Side } from './place.js';
import { View, type Content } from './view.js';

export type { Side };

/** Text or an element. A function runs each time before the hint appears, and can give null for no hint. */
export type HintContent = Content | ((target: Element) => Content | null | undefined);

export interface HintOptions {
  /** Wanted side of the element. Another side is used when there is no space. Default: 'top'. */
  side?: Side;
  /** Milliseconds before the hint appears under the mouse. Default: 400. */
  delay?: number;
}

export interface Hint {
  /** Shows the hint now. */
  show(): void;
  /** Hides the hint. */
  hide(): void;
  /** Changes the text, also while the hint is visible. */
  setText(content: HintContent): void;
  /** Hides the hint and stops it for good. */
  remove(): void;
}

/** What to show for one element. */
interface Source {
  readonly read: () => Content | null | undefined;
  readonly options: HintOptions;
}

type Find = (event: Event) => Element | undefined;

const DELAY = 400;
/** Gives people the time to move the mouse onto the hint. */
const HIDE_DELAY = 150;
const LONG_PRESS = 500;
/** The next hint appears at once when the last one was visible until just now. */
const WARM = 300;
const SIDES = ['top', 'right', 'bottom', 'left'];

// Only one hint is visible at a time.
let view: View | undefined;
let waiting: Element | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let hiddenAt = -Infinity;
const handled = new WeakSet<Event>();

const stopWaiting = () => {
  clearTimeout(timer);
  waiting = undefined;
};

function hide(): void {
  stopWaiting();
  if (!view) return;
  const old = view;
  view = undefined;
  old.target.ownerDocument.removeEventListener('keydown', onKey, true);
  old.close();
  hiddenAt = performance.now();
}

function hideSoon(): void {
  stopWaiting();
  timer = setTimeout(hide, HIDE_DELAY);
}

const hideFor = (target: Element) => {
  if (view?.target === target || waiting === target) hide();
};

function onKey(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.isComposing) return;
  // The first press closes the hint, and the next one the dialog around it.
  event.preventDefault();
  event.stopPropagation();
  hide();
}

function show(target: Element, source: Source): void {
  stopWaiting();
  const content = source.read();
  if (!content || !target.isConnected) {
    hideFor(target);
    return;
  }
  if (view?.target === target) {
    view.setContent(content);
    return;
  }
  hide();
  view = new View(target, source.options.side ?? 'top', hide);
  view.host.addEventListener('pointerenter', stopWaiting);
  view.host.addEventListener('pointerleave', hideSoon);
  target.ownerDocument.addEventListener('keydown', onKey, true);
  view.setContent(content);
  view.open();
}

function showAfter(target: Element, source: Source, delay: number): void {
  stopWaiting();
  waiting = target;
  timer = setTimeout(() => show(target, source), delay);
}

/** Listens to the mouse, the keyboard and fingers. Gives a function that stops it. */
function watch(root: Element | Document, find: Find, sourceOf: (target: Element) => Source): () => void {
  const stop = new AbortController();
  let longPressed = false;

  const on = <Name extends keyof DocumentEventMap>(
    name: Name,
    run: (event: DocumentEventMap[Name], target: Element) => void,
    capture = false,
  ) => {
    const listener = (event: Event) => {
      const target = find(event);
      // With an element inside of another one, only the inner hint is shown.
      if (!target || handled.has(event)) return;
      if (!capture) handled.add(event);
      run(event as DocumentEventMap[Name], target);
    };
    root.addEventListener(name, listener, { signal: stop.signal, capture });
  };

  const isInside = (event: PointerEvent, target: Element) =>
    event.relatedTarget !== null && target.contains(event.relatedTarget as Node);

  on('pointerover', (event, target) => {
    if (event.pointerType === 'touch' || waiting === target) return;
    if (view?.target === target) {
      stopWaiting();
      return;
    }
    const source = sourceOf(target);
    const isWarm = view !== undefined || performance.now() - hiddenAt < WARM;
    showAfter(target, source, isWarm ? 0 : (source.options.delay ?? DELAY));
  });
  on('pointerout', (event, target) => {
    if (event.pointerType === 'touch' || isInside(event, target)) return;
    if (view?.target === target) hideSoon();
    else if (waiting === target) stopWaiting();
  });
  on('focusin', (_event, target) => {
    // A click also gives the focus. Then the person knows the element already.
    if (target.matches(':focus-visible') || target.querySelector(':focus-visible')) show(target, sourceOf(target));
  });
  on('focusout', (_event, target) => hideFor(target));
  on('pointerdown', (event, target) => {
    longPressed = false;
    hide();
    if (event.pointerType !== 'touch') return;
    waiting = target;
    timer = setTimeout(() => {
      show(target, sourceOf(target));
      longPressed = view?.target === target;
      if (longPressed) target.ownerDocument.addEventListener('pointerdown', hide, { once: true, capture: true });
    }, LONG_PRESS);
  });
  for (const name of ['pointerup', 'pointercancel'] as const) {
    on(name, (_event, target) => {
      if (waiting === target) stopWaiting();
    });
  }
  // A long press only shows the hint. It does not press the button.
  on(
    'click',
    (event) => {
      // A click made by the keyboard has the detail 0.
      if (!longPressed || event.detail === 0) return;
      longPressed = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  return () => stop.abort();
}

/** Adds a hint to an element. Without a text, the `title` of the element is used. */
export function addHint(target: Element | null, content?: HintContent, options: HintOptions = {}): Hint {
  if (!target) throw new TypeError('hoverhint: the element does not exist.');
  // The browser would show the title too.
  const title = target.getAttribute('title');
  let current = content ?? title ?? '';
  if (title !== null) target.removeAttribute('title');
  const source: Source = { read: () => (typeof current === 'function' ? current(target) : current), options };
  let stop: (() => void) | undefined = watch(
    target,
    () => target,
    () => source,
  );
  return {
    show: () => {
      if (stop) show(target, source);
    },
    hide: () => hideFor(target),
    setText: (next) => {
      current = next;
      if (view?.target === target) show(target, source);
    },
    remove: () => {
      if (!stop) return;
      stop();
      stop = undefined;
      hideFor(target);
      if (title !== null) target.setAttribute('title', title);
    },
  };
}

const ATTRIBUTE = 'data-hint';

/**
 * Shows hints for all elements with a `data-hint` attribute, also for later ones. An empty attribute shows the
 * `aria-label`. Gives a function that stops it.
 */
export function addHints(root: Element | Document = document, options: HintOptions = {}): () => void {
  const isHint = (item: EventTarget): item is Element =>
    'getAttribute' in item && (item as Element).hasAttribute(ATTRIBUTE);
  const stop = watch(
    root,
    (event) => event.composedPath().find(isHint),
    (target) => {
      const side = target.getAttribute('data-hint-side');
      return {
        read: () => target.getAttribute(ATTRIBUTE) || target.getAttribute('aria-label'),
        options: side && SIDES.includes(side) ? { ...options, side: side as Side } : options,
      };
    },
  );
  return () => {
    stop();
    if (view && root.contains(view.target)) hide();
  };
}
