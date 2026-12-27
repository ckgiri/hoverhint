// Tests hints in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const PAGE = `<!doctype html><html lang="en"><link rel="stylesheet" href="/page.css"><title>Test</title>
<button id="save">Save</button><button id="icon" aria-label="Delete">x</button><input id="name" aria-describedby="help"><p id="help">Help</p>
<button id="titled" title="Old title">Titled</button><button id="off" disabled>Off</button>
<div id="clip"><button id="clipped">Clipped</button></div>
<section id="live"><button id="one" data-hint="One">1</button><button id="two" data-hint="Two" data-hint-side="right">2</button>
<button id="bin" data-hint aria-label="Bin">b</button><div id="outer" data-hint="Outer">Outer <button id="inner" data-hint="Inner">Inner</button></div></section>
<dialog id="dialog"><button id="inside">Inside</button></dialog><div id="host"></div><p id="long"></p>`;
const CSS = `body { margin: 150px; } button, input { width: 80px; height: 30px; margin: 0 40px 0 0; }
div { color: red !important; position: static !important; font-size: 40px; padding: 30px; }
#clip { transform: scale(1); overflow: hidden; width: 90px; height: 32px; padding: 0; } #long { height: 3000px; }
#dialog { transform: scale(1); overflow: hidden; }`;

const server = createServer(async ({ url }, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'self'");
  if (url === '/page.css') response.setHeader('Content-Type', 'text/css').end(CSS);
  else if (/^\/\w+\.js$/.test(url))
    response
      .setHeader('Content-Type', 'text/javascript')
      .end(await readFile(new URL(`../dist${url}`, import.meta.url)));
  else response.setHeader('Content-Type', 'text/html').end(url === '/' ? PAGE : '');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

const same = (a, b) => assert.deepEqual(a, b);
const text = (page) => page.evaluate(() => document.querySelector('[role=tooltip]')?.textContent ?? null);
const until = async (page, wanted) => {
  await page
    .waitForFunction((one) => (document.querySelector('[role=tooltip]')?.textContent ?? null) === one, wanted)
    .catch(() => undefined);
  same(await text(page), wanted);
};
const add = (page, id, content, options) =>
  page.evaluate(
    ([key, value, more]) => void (window.hint = window.lib.addHint(document.querySelector(key), value, more)),
    [id, content, options],
  );
const away = (page) => page.mouse.move(5, 5);
const touch = (page, id, type) =>
  page.evaluate(
    ([key, name]) =>
      document
        .querySelector(key)
        .dispatchEvent(new PointerEvent(name, { pointerType: 'touch', bubbles: true, composed: true })),
    [id, type],
  );

const tests = {
  async 'the mouse shows and hides it'(page) {
    await add(page, '#save', 'Saves the page');
    await page.hover('#save');
    same(await text(page), null);
    await until(page, 'Saves the page');
    const look = await page.evaluate(() => {
      const hint = document.querySelector('[role=tooltip]');
      const { color, position, fontSize, paddingTop, backgroundColor } = getComputedStyle(hint);
      const a = hint.getBoundingClientRect();
      const b = document.querySelector('#save').getBoundingClientRect();
      const middle = Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 1;
      return [
        color,
        position,
        fontSize,
        paddingTop,
        backgroundColor,
        Math.round(b.top - a.bottom),
        middle,
        hint.dataset.side,
      ];
    });
    same(look, ['rgb(255, 255, 255)', 'fixed', '14px', '6px', 'rgb(31, 37, 43)', 8, true, 'top']);
    await away(page);
    await until(page, null);
    assert.equal(
      await page.evaluate(() => document.querySelector('#save').outerHTML),
      '<button id="save">Save</button>',
    );
  },
  async 'a short visit shows nothing'(page) {
    await add(page, '#save', 'Text');
    await page.hover('#save');
    await page.waitForTimeout(100);
    await away(page);
    await page.waitForTimeout(500);
    same(await text(page), null);
  },
  async 'the mouse can move onto it'(page) {
    await add(page, '#save', 'Saves the page', { delay: 0 });
    await page.hover('#save');
    await until(page, 'Saves the page');
    const box = await page.locator('[role=tooltip]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(400);
    same(await text(page), 'Saves the page');
    await away(page);
    await until(page, null);
  },
  async 'the keyboard shows it at once, and Escape hides it'(page) {
    await add(page, '#save', 'Saves the page');
    await page.focus('body');
    await page.evaluate(() => document.querySelector('#save').focus({ focusVisible: true }));
    await until(page, 'Saves the page');
    const link = () =>
      page.evaluate(() => {
        const id = document.querySelector('#save').getAttribute('aria-describedby');
        return id && document.getElementById(id)?.textContent;
      });
    same(await link(), 'Saves the page');
    await page.keyboard.press('Escape');
    same([await text(page), await link()], [null, null]);
  },
  async 'a click hides it, and a new text can follow'(page) {
    await add(page, '#save', 'Copy', { delay: 0 });
    await page.hover('#save');
    await until(page, 'Copy');
    await page.evaluate(() => {
      document.querySelector('#save').onclick = () => {
        window.hint.setText('Copied');
        window.hint.show();
      };
    });
    await page.mouse.down();
    same(await text(page), null);
    await page.mouse.up();
    await until(page, 'Copied');
    await page.evaluate(() => window.hint.setText('Again'));
    same(await text(page), 'Again');
    await page.evaluate(() => window.hint.remove());
    same(await text(page), null);
    await page.evaluate(() => window.hint.show());
    same(await text(page), null);
  },
  async 'a long press shows it, and does not press the button'(page) {
    await add(page, '#save', 'Text');
    await page.evaluate(() => {
      window.clicks = 0;
      document.querySelector('#save').onclick = () => window.clicks++;
    });
    const click = (detail) =>
      page.evaluate(
        (count) =>
          document
            .querySelector('#save')
            .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: count })),
        detail,
      );
    // A short tap works as always.
    await touch(page, '#save', 'pointerdown');
    await touch(page, '#save', 'pointerup');
    await click(1);
    await page.waitForTimeout(600);
    same([await text(page), await page.evaluate(() => window.clicks)], [null, 1]);
    await touch(page, '#save', 'pointerdown');
    await until(page, 'Text');
    await touch(page, '#save', 'pointerup');
    await touch(page, '#save', 'pointerout');
    await click(1);
    await page.waitForTimeout(300);
    same([await text(page), await page.evaluate(() => window.clicks)], ['Text', 1]);
    await touch(page, '#help', 'pointerdown');
    same(await text(page), null);
    await click(1);
    same(await page.evaluate(() => window.clicks), 2);
  },
  async 'texts for screen readers'(page) {
    await add(page, '#name', 'Your full name');
    await page.evaluate(() => window.hint.show());
    const value = await page.evaluate(() => document.querySelector('#name').getAttribute('aria-describedby'));
    assert.match(value, /^help hoverhint-\d+$/);
    await page.evaluate(() => window.hint.hide());
    same(await page.evaluate(() => document.querySelector('#name').getAttribute('aria-describedby')), 'help');
    // The name of the button is not read twice.
    await add(page, '#icon', 'Delete');
    await page.evaluate(() => window.hint.show());
    same(await page.evaluate(() => document.querySelector('#icon').getAttribute('aria-describedby')), null);
  },
  async 'titles, functions, elements and HTML in texts'(page) {
    await add(page, '#titled');
    await page.evaluate(() => window.hint.show());
    same([await text(page), await page.evaluate(() => document.querySelector('#titled').title)], ['Old title', '']);
    await page.evaluate(() => window.hint.remove());
    same(await page.evaluate(() => document.querySelector('#titled').title), 'Old title');
    const list = await page.evaluate(() => {
      const target = document.querySelector('#save');
      const hint = window.lib.addHint(target, (element) => `<b>${element.id}</b>`);
      const read = () => document.querySelector('[role=tooltip]')?.innerHTML ?? null;
      hint.show();
      const result = [read()];
      hint.setText(() => null);
      result.push(read());
      const bold = document.createElement('b');
      bold.textContent = 'Bold';
      hint.setText(bold);
      hint.show();
      result.push(read());
      try {
        window.lib.addHint(null, 'x');
      } catch (error) {
        result.push(error.message);
      }
      return result;
    });
    same(list, ['&lt;b&gt;save&lt;/b&gt;', null, '<b>Bold</b>', 'hoverhint: the element does not exist.']);
  },
  async 'follows its element, and ends with it'(page) {
    await add(page, '#save', 'Text');
    await page.evaluate(() => window.hint.show());
    const isNext = () =>
      page.waitForFunction(() => {
        const hint = document.querySelector('[role=tooltip]').getBoundingClientRect();
        return Math.round(document.querySelector('#save').getBoundingClientRect().top - hint.bottom) === 8;
      });
    await isNext();
    await page.evaluate(() => scrollTo(0, 60));
    await page.waitForFunction(() => scrollY === 60);
    await isNext();
    await page.evaluate(() => scrollTo(0, 2000));
    await until(page, null);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.evaluate(() => window.hint.show());
    same(await text(page), 'Text');
    await page.evaluate(() => document.querySelector('#save').remove());
    await until(page, null);
  },
  async 'is not cut off, also in dialogs and shadow roots'(page) {
    const onTop = () =>
      page.evaluate(() => {
        const find = (root) => root.querySelector('[role=tooltip]');
        const hint = find(document) ?? find(document.querySelector('#host').shadowRoot);
        const { left, top, width, height } = hint.getBoundingClientRect();
        const root = hint.getRootNode();
        return (
          root.elementFromPoint(left + 3, top + height / 2) === hint &&
          root.elementFromPoint(left + width - 3, top + height / 2) === hint
        );
      });
    await add(page, '#clipped', 'A text that is wider than the box around it');
    await page.evaluate(() => window.hint.show());
    await page.waitForTimeout(80);
    same(await onTop(), true);
    await page.evaluate(() => document.querySelector('#dialog').showModal());
    await add(page, '#inside', 'A text that is much wider than the dialog around it');
    await page.evaluate(() => window.hint.show());
    await page.waitForTimeout(80);
    same(
      [await onTop(), await page.evaluate(() => document.querySelector('[role=tooltip]').parentElement.id)],
      [true, 'dialog'],
    );
    // The first press closes the hint only.
    await page.keyboard.press('Escape');
    same([await text(page), await page.evaluate(() => document.querySelector('#dialog').open)], [null, true]);
    await page.keyboard.press('Escape');
    same(await page.evaluate(() => document.querySelector('#dialog').open), false);
    same(
      await page.evaluate(() => {
        const button = document.createElement('button');
        const root = document.querySelector('#host').attachShadow({ mode: 'open' });
        root.append(button);
        window.lib.addHint(button, 'Shadow').show();
        return root.getElementById(button.getAttribute('aria-describedby'))?.textContent;
      }),
      'Shadow',
    );
    await page.waitForTimeout(80);
    same(await onTop(), true);
  },
  async 'hints from attributes'(page) {
    await page.evaluate(() => void (window.stop = window.lib.addHints(document, { delay: 50 })));
    await page.hover('#one');
    await until(page, 'One');
    await page.hover('#two');
    await until(page, 'Two');
    await page.waitForTimeout(50);
    same(await page.evaluate(() => document.querySelector('[role=tooltip]').dataset.side), 'right');
    await page.hover('#bin');
    await until(page, 'Bin');
    await page.hover('#outer', { position: { x: 5, y: 5 } });
    await until(page, 'Outer');
    await page.hover('#inner');
    await until(page, 'Inner');
    same(await page.evaluate(() => document.querySelectorAll('[role=tooltip]').length), 1);
    await page.evaluate(() => {
      const late = document.querySelector('#one').cloneNode();
      late.id = 'late';
      late.dataset.hint = 'Late';
      document.querySelector('#live').prepend(late);
    });
    await page.hover('#late');
    await until(page, 'Late');
    await page.evaluate(() => window.stop());
    same(await text(page), null);
    await page.hover('#one');
    await page.waitForTimeout(300);
    same(await text(page), null);
  },
  async 'disabled buttons'(page) {
    await add(page, '#off', 'Not now', { delay: 0 });
    await page.hover('#off', { force: true });
    await until(page, 'Not now');
  },
  async 'works without popovers'(page) {
    await page.evaluate(() => delete HTMLElement.prototype.showPopover);
    await add(page, '#save', 'Text');
    await page.evaluate(() => window.hint.show());
    same(await page.locator('[role=tooltip]').isVisible(), true);
  },
};

// Names can limit the run, for example: node scripts/browsers.mjs webkit
const names = process.argv.slice(2);
const browsers = [chromium, firefox, webkit].filter((type) => names.length === 0 || names.includes(type.name()));
let failed = 0;
await Promise.all(
  browsers.map(async (type) => {
    const browser = await type.launch();
    for (const [name, run] of Object.entries(tests)) {
      const page = await browser.newPage();
      page.setDefaultTimeout(5000);
      const problems = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on(
        'console',
        (message) => message.type() === 'error' && !message.text().includes('404') && problems.push(message.text()),
      );
      try {
        await page.goto(address);
        await page.evaluate(async () => void (window.lib = await import('/index.js')));
        await run(page);
        same(problems, []);
        console.log(`✔ ${type.name()}: ${name}`);
      } catch (error) {
        failed++;
        console.log(`✖ ${type.name()}: ${name}\n${error.message}`);
      }
      await page.close();
    }
    await browser.close();
  }),
);
server.close();
server.closeAllConnections();
if (failed > 0) process.exitCode = 1;
