// Picture and battle-animation geometry for widescreen (04-widescreen.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

/** A context whose ImageManager knows these pictures: { name: [width, height] }. */
function withImages(images) {
    const ctx = load();
    set(ctx, {
        ImageManager: {
            loadPicture: (name) => (images[name] ? { isReady: () => true, width: images[name][0], height: images[name][1] } : null),
        },
    });
    return ctx;
}

/** A shown picture: `scale` in percent (negative = mirrored), `frame` = [w, h] of its first cell. */
const pic = (name, scale = 100, frame) => ({
    _name: name,
    scaleX: () => scale,
    scaleY: () => scale,
    _frameData: frame ? { frames: [{ width: frame[0], height: frame[1] }] } : undefined,
});

test("full-screen pictures: at least 600×440 as drawn in the 640×480 game", () => {
    const ctx = withImages({ big: [640, 480], small: [599, 480], huge: [1280, 960], strip: [1920, 480], late: [640, 480] });
    const full = (p) => ctx.omorids.isFullScreenPicture(p);
    assert.equal(full(pic("big")), true);
    assert.equal(full(pic("small")), false);
    assert.equal(full(pic("huge", 50)), true); // scaled down to 640×480
    assert.equal(full(pic("huge", 40)), false); // 512×384
    assert.equal(full(pic("big", -100)), true); // mirrored still counts
    assert.equal(full(pic("strip", 100, [640, 480])), true); // an animated sheet: one cell counts
    assert.equal(full(pic("strip", 100, [320, 480])), false);
    assert.equal(full(pic("missing")), false);
    assert.equal(full(null), false);
    set(ctx, { ImageManager: { loadPicture: () => ({ isReady: () => false, width: 640, height: 480 }) } });
    assert.equal(full(pic("late")), false); // not loaded yet: no size
});

test("face zones: the four battle face boxes around the 640×480 centre", () => {
    const { omorids } = load();
    assert.equal(omorids.inFaceZone(190, 100), true);
    assert.equal(omorids.inFaceZone(-300, -220), true);
    assert.equal(omorids.inFaceZone(189, 100), false);
    assert.equal(omorids.inFaceZone(240, 99), false);
    assert.equal(omorids.inFaceZone(301, 150), false);
    assert.equal(omorids.inFaceZone(0, 0), false);
});

// A battle animation: frames of cells [pattern, x, y]. Pattern < 100 is sheet 1, ≥ 100 sheet 2.
const anim = (frames, names = {}) => ({ frames, animation1Name: names.a1 || "", animation2Name: names.a2 || "" });
const kinds = (a) => {
    const { omorids } = load();
    return { ...omorids.animSheetKinds(a) };
};

test("animation sheets: cells on the face boxes are a portrait animation", () => {
    const corners = [[0, 240, 160], [1, -240, 160], [2, 240, -160], [3, -240, -160]];
    assert.deepEqual(kinds(anim([corners])), { 1: "portrait" });
});

test("animation sheets: a picture tiled over the 4×3 grid is a grid", () => {
    const xs = [-240, -100, 100, 240], ys = [-160, 0, 160];
    const cells = [];
    xs.forEach((x) => ys.forEach((y) => cells.push([cells.length, x, y])));
    assert.deepEqual(kinds(anim([cells])), { 1: "grid" });
});

test("animation sheets: big art in the middle stays as drawn", () => {
    assert.deepEqual(kinds(anim([[[0, 0, 0], [1, 20, -10]]])), { 1: null });
});

test("animation sheets: the other sheet of a portrait animation follows the boxes", () => {
    const frame = [[0, 240, 160], [1, -240, 160], [100, 0, 20]];
    assert.deepEqual(kinds(anim([frame])), { 1: "portrait", 2: "near" });
});

test("animation sheets: a friend animation in one row beside the boxes is a row", () => {
    // Off to the right, below the middle (but inside the boxes' x range): moves as a whole
    // towards that side.
    assert.deepEqual(kinds(anim([[[0, 120, 135], [1, 150, 140]]])), { 1: "row", dx: 1, dy: 1 });
    // Balanced left and right, above the middle: each cell towards its own side.
    assert.deepEqual(kinds(anim([[[0, -200, -96], [1, 200, -96]]])), { 1: "row", dx: 0, dy: -1 });
    // A row that spreads over more than 40 px up and down isn't one.
    assert.deepEqual(kinds(anim([[[0, 120, 70], [1, 150, 140]]])), { 1: null });
    // Enemy animations (e_…) never count as a friend row.
    assert.deepEqual(kinds(anim([[[0, 120, 135]]], { a1: "e_bite" })), { 1: null });
});

test("animation sheets: worked out once and cached on the animation", () => {
    const { omorids } = load();
    const a = anim([[[0, 0, 0]]]);
    assert.equal(omorids.animSheetKinds(a), omorids.animSheetKinds(a));
});

test("tiled sheets: two cells 150–260 px apart in a row or column", () => {
    const { omorids } = load();
    assert.equal(omorids.isTiledSheet(anim([[[0, -100, 0], [1, 100, 2]]]), 1), true);
    assert.equal(omorids.isTiledSheet(anim([[[0, 0, -100], [1, 3, 100]]]), 1), true);
    assert.equal(omorids.isTiledSheet(anim([[[0, -100, 0], [1, 200, 0]]]), 1), false); // 300 apart
    assert.equal(omorids.isTiledSheet(anim([[[0, -100, 0], [101, 100, 0]]]), 1), false); // other sheet
});
