// The patch files load, in index.html's order, and register the same patches in the same order.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { ASSETS, partFiles, load } = require("./harness");

// The order matters: patches of the same stage run in this order, and a later patch wraps the
// methods an earlier one already wrapped. A change here should be on purpose.
const PATCHES = [
    "omorids-thor-pad", "omorids-data-cache", "omorids-loop", "omorids-options", "omorids-activity",
    "omorids-ambient", "omorids-widescreen", "omorids-keep-frame", "omorids-save-slots", "omorids-quit",
    "omorids-victory", "omorids-quest-log-seen", "omorids-quest-lines", "omorids-auto-text",
    "omorids-heartbeat", "omorids-rumble", "omorids-backlog", "omorids-clams", "omorids-battle-commands",
    "omorids-touch-targets", "omorids-touch", "omorids-chain-taps", "omorids-battle-picture",
    "omorids-encounter", "omorids-battle-animations", "omorids-battle-hits", "omorids-scene-pictures",
    "omorids-story-scenes", "omorids-state", "omorids-achievements", "omorids-touch-title",
    "omorids-touch-files", "omorids-pixels", "omorids-zoom",
];

test("index.html loads every part file, numbered in order, and nothing else", () => {
    const listed = partFiles().map((f) => path.basename(f));
    const onDisk = fs.readdirSync(path.join(ASSETS, "omorids")).filter((f) => f.endsWith(".js")).sort();
    assert.deepEqual(listed, onDisk);
    listed.forEach((f, i) => assert.match(f, new RegExp(`^${String(i + 1).padStart(2, "0")}-[a-z0-9-]+\\.js$`)));
    assert.ok(!fs.existsSync(path.join(ASSETS, "omorids.js")), "the old single file is back");
});

test("all parts run and register the expected patches in order", () => {
    const ctx = load();
    const patches = ctx.nwcompat.patches;
    assert.deepEqual(patches.map((p) => p.name), PATCHES);
    for (const p of patches) {
        assert.equal(p.stage, "onload", p.name);
        assert.ok(["common", "omori"].includes(p.target), p.name);
        assert.equal(typeof p.patch, "function", p.name);
    }
});

test("the shared omorids object is the page's window.omorids", () => {
    const ctx = load();
    assert.equal(ctx.window.omorids, ctx.omorids);
    assert.equal(typeof ctx.omorids.option, "function");
});
