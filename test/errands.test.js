// Faraway errands (21-errands.js): state per errand from the game's "Q-" switches.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./harness");

const reader = (on) => (id) => on.includes(id);

test("an errand appears only once its first switch is on", () => {
    const { omorids } = load();
    const lucas = omorids.ERRANDS.find((e) => e.id === "lostlucas");
    assert.equal(omorids.errandState(lucas, reader([])), null);
    assert.deepEqual({ ...omorids.errandState(lucas, reader([106])) }, { step: 0, done: false, missed: false });
});

test("the furthest step reached wins, and the end switch makes it done", () => {
    const { omorids } = load();
    const lucas = omorids.ERRANDS.find((e) => e.id === "lostlucas");
    assert.equal(omorids.errandState(lucas, reader([106, 107])).step, 1);
    assert.equal(omorids.errandState(lucas, reader([106, 107, 108])).done, true);
});

test("one-switch errands are done as soon as they start", () => {
    const { omorids } = load();
    const hobo = omorids.ERRANDS.find((e) => e.id === "hobo");
    assert.equal(omorids.errandState(hobo, reader([])), null);
    assert.equal(omorids.errandState(hobo, reader([142])).done, true);
});

test("a closing switch turns an open errand into MISSED, never a finished one", () => {
    const { omorids } = load();
    const e = { id: "x", steps: [1, 2], end: 3, lines: ["a", "b"], done: "c", closes: [9] };
    assert.equal(omorids.errandState(e, reader([1, 9])).missed, true);
    assert.equal(omorids.errandState(e, reader([1, 2, 3, 9])).missed, false);
});

test("a part that has to be reached by a day: only that part's switch counts", () => {
    const { omorids } = load();
    const remote = omorids.ERRANDS.find((e) => e.id === "remote");
    // Night 1 before part 1 was handed in: missed. Handed in: still open on day 2.
    assert.equal(omorids.errandState(remote, reader([131, 1010])).missed, true);
    assert.equal(omorids.errandState(remote, reader([131, 132, 133, 1010])).missed, false);
    // Day 3 before part 2 was handed in: missed.
    assert.equal(omorids.errandState(remote, reader([131, 132, 133, 134, 1010, 1059])).missed, true);
});

test("every errand has a line for each step, and no switch belongs to two errands", () => {
    const { omorids } = load();
    const seen = new Set();
    for (const e of omorids.ERRANDS) {
        if (e.end) assert.equal(e.lines.length, e.steps.length, e.id);
        assert.ok(e.done, e.id);
        for (const id of [...e.steps, e.end].filter(Boolean)) {
            assert.ok(!seen.has(id), "switch " + id + " twice");
            seen.add(id);
        }
    }
});

test("hints show as they are; game keys go through the game's text", () => {
    const { omorids } = load({
        LanguageManager: { getMessageData: (k) => (k === "f.message_1" ? { text: "ARTIST: Hello\\c[0]" } : null) },
    });
    assert.equal(omorids.errandLine("Back to the couch."), "Back to the couch.");
    assert.equal(omorids.errandLine("f.message_1"), "ARTIST: Hello");
    assert.equal(omorids.errandLine("f.message_2"), "");
});

test("a line break in the game's text becomes a space", () => {
    const { omorids } = load({
        LanguageManager: { getMessageData: () => ({ text: "Find them?<br>They are here." }) },
    });
    assert.match(omorids.errandLine("f.message_5"), /them\? They/);
});

test("every errand's giver has a spot on the TOWN map, for its pin", () => {
    const { omorids } = load();
    for (const e of omorids.ERRANDS) assert.ok(omorids.errandTown(e.map), e.id);
    assert.deepEqual([...omorids.errandTown(22)], [22, 0]);
    assert.deepEqual([...omorids.errandTown(25)], [22, 3]);
    assert.deepEqual([...omorids.errandTown(59)], [55, 4]);
});

test("place names lose the editor's dashes and time of day", () => {
    const { omorids } = load({ $dataMapInfos: { 45: { name: "-- BASIL STREET" }, 49: { name: "ARTIST'S HOUSE (DAY)" } } });
    assert.equal(omorids.errandPlace(45), "BASIL STREET");
    assert.equal(omorids.errandPlace(49), "ARTIST'S HOUSE");
});
