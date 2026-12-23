// Which maps go wide, which FILL and when the zoom steps back (04-widescreen.js, 10-mood.js,
// 16-story.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set, gameMap, openRows } = require("./harness");

const WIDE = { omoridsWidescreen: 1 };
const FILL = { omoridsWidescreen: 1, omoridsRooms: 1 };
const BOX = { omoridsWidescreen: 1, omoridsRooms: 0 };

/** A loaded context with no story scene running. */
function quiet() {
    const ctx = load();
    ctx.omorids.storyKind = () => 0;
    return ctx;
}

test("a map at least the wide view's size goes wide", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(30, 17), config: WIDE });
    assert.equal(ctx.omorids.mapCanBeWide(), true);
    assert.equal(ctx.omorids.mapWantsWide(), true);
});

test("nothing goes wide with WIDESCREEN off", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(30, 17), config: { omoridsWidescreen: 0 } });
    assert.equal(ctx.omorids.mapWantsWide(), false);
});

test("a map a tile or two short goes wide only if its room spans 20+ tiles", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(28, 17), config: WIDE });
    assert.equal(ctx.omorids.mapCanBeWide(), true);
    const narrow = openRows(28, 17).map((r) => "#".repeat(9) + r.slice(9)); // 19 walkable columns
    gameMap(ctx, { rows: narrow, config: WIDE });
    assert.equal(ctx.omorids.mapCanBeWide(), false);
});

test("a smaller room over a moving background goes wide", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(20, 15), config: WIDE, parallax: { parallaxName: "sky", parallaxSx: 1 } });
    assert.equal(ctx.omorids.mapCanBeWide(), true);
    gameMap(ctx, { rows: openRows(20, 15), config: WIDE, parallax: { parallaxName: "sky" } });
    assert.equal(ctx.omorids.mapCanBeWide(), false);
});

test("a map of several rooms stays 4:3", () => {
    const ctx = quiet();
    const row = ".".repeat(20) + "#".repeat(5) + ".".repeat(20);
    gameMap(ctx, { rows: Array.from({ length: 20 }, () => row), config: FILL });
    assert.equal(ctx.omorids.mapCanBeWide(), false);
    assert.equal(ctx.omorids.mapCanFill(), false);
    assert.equal(ctx.omorids.mapWantsWide(), false);
});

test("FILL: a big single room fills the screen, BOX keeps it 4:3", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(24, 20), config: FILL });
    assert.equal(ctx.omorids.mapCanBeWide(), false);
    assert.equal(ctx.omorids.mapCanFill(), true);
    assert.equal(ctx.omorids.mapWantsWide(), true);
    gameMap(ctx, { rows: openRows(24, 20), config: BOX });
    assert.equal(ctx.omorids.mapCanFill(), false);
    assert.equal(ctx.omorids.mapWantsWide(), false);
});

test("FILL: small rooms and narrow walkable parts stay in the box", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(19, 15), config: FILL });
    assert.equal(ctx.omorids.mapCanFill(), false);
    gameMap(ctx, { rows: openRows(20, 14), config: FILL });
    assert.equal(ctx.omorids.mapCanFill(), false);
    const narrow = openRows(24, 20).map((r) => "#".repeat(7) + r.slice(7)); // 17 walkable columns
    gameMap(ctx, { rows: narrow, config: FILL });
    assert.equal(ctx.omorids.mapCanFill(), false);
});

test("FILL steps back while a picture is up, but not for fades, cards, the HUD or fear", () => {
    const ctx = quiet();
    const fills = (pictures) => {
        gameMap(ctx, { rows: openRows(24, 20), config: FILL, pictures });
        return ctx.omorids.mapCanFill();
    };
    assert.equal(fills([{ name: "lighting_overlay" }]), false);
    assert.equal(fills([{ name: "lighting_overlay", opacity: 0 }]), true);
    assert.equal(fills([{ name: "black_screen" }]), true);
    assert.equal(fills([{ name: "area_logos" }]), true);
    assert.equal(fills([{ name: "junk_key_3" }]), true);
});

test("the night moods are letterboxed wide, whatever their rooms", () => {
    const ctx = quiet();
    const row = ".".repeat(10) + "#".repeat(10) + ".".repeat(10);
    gameMap(ctx, { rows: Array.from({ length: 12 }, () => row), name: "PLAYER'S HOME (NIGHT)", config: WIDE });
    assert.equal(ctx.omorids.mapMood().kind, "night");
    assert.equal(ctx.omorids.mapLetterboxed(), true);
    assert.equal(ctx.omorids.mapWantsWide(), true);
    gameMap(ctx, { rows: Array.from({ length: 12 }, () => row), name: "PLAYER'S HOME", config: WIDE });
    assert.equal(ctx.omorids.mapMood(), null);
    assert.equal(ctx.omorids.mapWantsWide(), false);
});

test("atmosphere: cutscenes, night moods and fear pictures, and nothing else", () => {
    const ctx = quiet();
    gameMap(ctx, { rows: openRows(24, 20) });
    assert.equal(ctx.omorids.atmosphere(), false);
    ctx.omorids.storyKind = () => 2; // long dialogue: no
    assert.equal(ctx.omorids.atmosphere(), false);
    ctx.omorids.storyKind = () => 1; // cutscene: yes
    assert.equal(ctx.omorids.atmosphere(), true);
    ctx.omorids.storyKind = () => 0;
    gameMap(ctx, { rows: openRows(24, 20), pictures: [{ name: "fear_spiders_effect" }] });
    assert.equal(ctx.omorids.atmosphere(), true);
    gameMap(ctx, { rows: openRows(24, 20), name: "FEAR OF HEIGHTS" });
    assert.equal(ctx.omorids.atmosphere(), true);
});

test("atmosphere: OMORI alone at night", () => {
    const ctx = quiet();
    const alone = { members: () => [{ actorId: () => 1 }] };
    gameMap(ctx, { rows: openRows(24, 20) });
    set(ctx, { $gameSwitches: { value: (n) => n === 1488 }, $gameParty: alone });
    assert.equal(ctx.omorids.atmosphere(), true);
    // Not with friends,
    gameMap(ctx, { rows: openRows(24, 20) });
    set(ctx, { $gameSwitches: { value: (n) => n === 1488 }, $gameParty: { members: () => [{ actorId: () => 1 }, { actorId: () => 2 }] } });
    assert.equal(ctx.omorids.atmosphere(), false);
    // not before the night switch,
    gameMap(ctx, { rows: openRows(24, 20) });
    set(ctx, { $gameParty: alone });
    assert.equal(ctx.omorids.atmosphere(), false);
    // and not outside the first world (variable 22 above 1).
    gameMap(ctx, { rows: openRows(24, 20) });
    set(ctx, { $gameSwitches: { value: (n) => n === 1488 }, $gameParty: alone, $gameVariables: { value: (n) => (n === 22 ? 2 : 0) } });
    assert.equal(ctx.omorids.atmosphere(), false);
});

test("the zoom steps back for pictures that are part of the scene", () => {
    const ctx = quiet();
    const up = (pictures) => {
        gameMap(ctx, { rows: openRows(24, 20), pictures });
        return ctx.omorids.zoomPictureUp();
    };
    assert.equal(up([]), false);
    assert.equal(up([{ name: "lighting_overlay" }]), true);
    assert.equal(up([{ name: "white_screen" }]), false);
    assert.equal(up([{ name: "fear_hands_effect_2" }]), false);
});
