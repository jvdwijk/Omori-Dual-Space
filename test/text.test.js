// Dialogue and quest text as the bottom screen gets it (08-quests.js cleanText / textHex).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

const ESC = "\x1b";

/** A context with the bit of RPG Maker that cleanText uses: escape conversion and text colours. */
function withWindow(colors = { 2: "#ff7f7f" }) {
    const ctx = load();
    function Window_Base() {}
    Window_Base.prototype.convertEscapeCharacters = (t) => t.replace(/\\/g, ESC);
    Window_Base.prototype.textColor = (n) => colors[n] || "rgba(0,0,0,0)";
    set(ctx, { Window_Base, ImageManager: { loadSystem: () => ({ isReady: () => true }) } });
    return ctx;
}

test("name boxes become 'NAME: ', or go when the speaker is stored apart", () => {
    const ctx = withWindow();
    assert.equal(ctx.omorids.cleanText(`${ESC}n<AUBREY>Hi!`), "AUBREY: Hi!");
    assert.equal(ctx.omorids.cleanText(`${ESC}n<AUBREY>Hi!`, false), "Hi!");
});

test("line breaks and runs of spaces become one space", () => {
    const ctx = withWindow();
    assert.equal(ctx.omorids.cleanText("One<br>two<BRL>three   four\n five"), "One two three four five");
});

test("coloured words keep the game's colour, other codes go", () => {
    const ctx = withWindow();
    assert.equal(ctx.omorids.cleanText("A \\c[2]red\\c[0] word"), "A \u0002#ff7f7fred\u0003 word");
    // A colour the window skin doesn't give as #rrggbb: marked, no colour.
    assert.equal(ctx.omorids.cleanText("\\c[9]x\\c[0]"), "\u0002x\u0003");
    // Speed, wait, size and the speaker macros at the end of a line are dropped.
    assert.equal(ctx.omorids.cleanText("Wait\\.\\| for it\\{\\fs[28]!\\aub"), "Wait for it!");
});

test("without the game's window code (title screen, early load) the text still comes out clean", () => {
    const { omorids } = load();
    assert.equal(omorids.cleanText("Hello\\aub  there"), "Hello there");
    assert.equal(omorids.cleanText(null), "");
    assert.equal(omorids.textHex(2), "");
});
