# hoverhint

Shows a small hint next to a button, link or any other element of a web page.

[![npm version](https://img.shields.io/npm/v/hoverhint?color=cb3837&logo=npm)](https://www.npmjs.com/package/hoverhint)
[![CI](https://github.com/ckgiri/hoverhint/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/hoverhint/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**[Try the demo](https://ckgiri.github.io/hoverhint/)**

![A dark hint above a button that says "Copy"](https://raw.githubusercontent.com/ckgiri/hoverhint/main/docs/hint.png)

- It appears for the mouse, for the keyboard, and for a long press on phones.
- Screen readers read the hint, and the Escape key closes it.
- It is never cut off by the elements around it, also in dialogs.
- It needs no CSS file, and styles of your page do not change it.
- It runs under a strict Content Security Policy.
- It has TypeScript types and zero dependencies.

```sh
npm install hoverhint
```

## Use

Write the hints in your HTML, and start them once:

```html
<button data-hint="Copies the link">Copy</button>
<button data-hint="Opens the settings" data-hint-side="right">Settings</button>
```

```js
import { addHints } from 'hoverhint';

addHints();
```

Elements that you add to the page later work too.

You can also add a hint to one element:

```js
import { addHint } from 'hoverhint';

const hint = addHint(document.querySelector('#copy'), 'Copies the link');
```

### Buttons with only an icon

Such a button needs a name for screen readers. An empty `data-hint` shows this name:

```html
<button aria-label="Delete" data-hint><svg>…</svg></button>
```

### Show "Copied" after a click

```js
button.addEventListener('click', async () => {
  await navigator.clipboard.writeText(link);
  hint.setText('Copied');
  hint.show();
});
```

## Functions

`addHints(root, options)` starts the hints of all `data-hint` elements in `root`, which is the whole page by default. It gives a function that stops them.

`addHint(element, text, options)` gives an object with these functions:

| Function        | Meaning                                          |
| --------------- | ------------------------------------------------ |
| `show()`        | Shows the hint now                               |
| `hide()`        | Hides it                                         |
| `setText(text)` | Changes the text, also while the hint is visible |
| `remove()`      | Stops the hint for good                          |

The text can also be an element, or a function that gives the text. Without a text, the `title` of the element is used.

| Option  | Meaning                                                                                                   |
| ------- | --------------------------------------------------------------------------------------------------------- |
| `side`  | `'top'`, `'right'`, `'bottom'` or `'left'`. Another side is used when there is no space. Default: `'top'` |
| `delay` | Milliseconds before the hint appears under the mouse. Default: 400                                        |

## Colors and size

Set these variables in your CSS:

```css
:root {
  --hoverhint-background: #1f252b;
  --hoverhint-color: #fff;
  --hoverhint-font: 14px/1.4 system-ui, sans-serif;
  --hoverhint-padding: 6px 10px;
  --hoverhint-radius: 6px;
  --hoverhint-width: 280px;
}
```

## Good to know

- Put hints on elements that people can reach with the keyboard, such as buttons, links and inputs.
- Do not put links or buttons in a hint, because the keyboard cannot reach them.
- Do not hide important information in a hint. Many people never see it.
- Strings are shown as plain text, so HTML in them does not run.
- Browsers from 2023 show hints above everything else. Older ones need Safari 16.4 or newer, and there an element with `transform` can hide a part.

## Compared with tippy.js

`tippy.js` had its last release in November 2021. It has more features, such as menus, themes, animations and following the mouse. hoverhint does only hints, needs no CSS file, and adds the keyboard and screen reader behavior without settings.

## Tested

The tests run in Chromium, Firefox and WebKit. Long presses are imitated. The package has not been tested on a real phone or with a real screen reader.

## License

[MIT](LICENSE)
