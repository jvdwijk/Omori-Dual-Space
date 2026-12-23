// Our OPTIONS entries (02-options.js) and how a stored value is read back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

test("every option has a unique key and a default inside its labels", () => {
    const { omorids } = load();
    const keys = omorids.OPTIONS.map((o) => o.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const o of omorids.OPTIONS) {
        assert.match(o.key, /^omorids[A-Z]/, o.key);
        assert.ok(Number.isInteger(o.def) && o.def >= 0 && o.def < o.labels.length, o.key);
        if (o.order) assert.deepEqual([...o.order].sort(), Array.from(o.labels, (_, i) => i), o.key);
    }
});

test("option() falls back to the default without a config or with a bad stored value", () => {
    const ctx = load();
    const { omorids } = ctx;
    const rooms = omorids.OPTIONS.find((o) => o.key === "omoridsRooms");
    assert.equal(omorids.option("omoridsRooms"), rooms.def);
    set(ctx, { ConfigManager: { omoridsRooms: 7 } });
    assert.equal(omorids.option("omoridsRooms"), rooms.def);
    set(ctx, { ConfigManager: { omoridsRooms: -1 } });
    assert.equal(omorids.option("omoridsRooms"), rooms.def);
    set(ctx, { ConfigManager: { omoridsRooms: 0 } });
    assert.equal(omorids.option("omoridsRooms"), 0);
});

test("hidden options always give their default", () => {
    const ctx = load();
    const { omorids } = ctx;
    for (const o of omorids.OPTIONS.filter((x) => x.hidden)) {
        set(ctx, { ConfigManager: { [o.key]: (o.def + 1) % o.labels.length } });
        assert.equal(omorids.option(o.key), o.def, o.key);
    }
});

test("derived options come from an existing option", () => {
    const { omorids } = load();
    for (const [key, [from]] of Object.entries(omorids.OPTION_FROM)) {
        assert.ok(omorids.OPTIONS.find((o) => o.key === from), `${key} comes from a missing option ${from}`);
    }
});

test("derived options give these values today (their source options are hidden at defaults)", () => {
    const ctx = load();
    // A stored value must not change them: the source options are hidden, so their default counts.
    set(ctx, { ConfigManager: { omoridsTopExtras: 2, omoridsStory: 2 } });
    const got = Object.fromEntries(Object.keys(ctx.omorids.OPTION_FROM).map((k) => [k, ctx.omorids.option(k)]));
    assert.deepEqual(got, {
        omoridsClams: 1, // 2ND SCREEN
        omoridsBattleCommands: 1, // 2ND SCREEN
        omoridsEnergyBarTop: 0, // SHOW
        omoridsStoryScenes: 0, // LOGO
        omoridsLongDialogue: 0, // NORMAL
    });
});

test("tapping the speed badge cycles X1.5 → X2 → X3 → X4 → X1.5", () => {
    const ctx = load();
    const { omorids } = ctx;
    const config = { omoridsFastForward: 0, save() {} };
    set(ctx, { ConfigManager: config });
    const seen = [];
    for (let i = 0; i < omorids.FAST_SPEEDS.length + 1; i++) {
        seen.push(omorids.FAST_SPEEDS[omorids.fastIndex()]);
        omorids.nextFastSpeed();
    }
    assert.deepEqual(seen, [1.5, 2, 3, 4, 1.5]);
});
