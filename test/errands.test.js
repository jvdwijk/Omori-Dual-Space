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

// Main-story goal (21-errands.js, omorids.STORY): never ahead of the story.
const goal = (omorids, day, mapId, on, selfOn = [], done = {}) => {
    const step = omorids.storyStep(day, mapId, reader(on), (k) => selfOn.includes(k.join(",")), done);
    return step ? JSON.parse(JSON.stringify(step)) : null;
};
const first = (omorids, day) => omorids.STORY.findIndex((g) => g.day === day);

test("no goal until the game has given one", () => {
    const { omorids } = load();
    assert.equal(goal(omorids, 1, 13, []), null);
    const g = omorids.STORY[first(omorids, 1)];
    const self = Array.isArray(g.start[0]) ? [g.start[0].join(",")] : [];
    const on = Array.isArray(g.start[0]) ? [] : g.start;
    assert.equal(goal(omorids, 1, 13, on, self).i, first(omorids, 1));
});

test("the next goal replaces the last one, and its end switch clears it", () => {
    const { omorids } = load();
    const i = first(omorids, 2);
    const a = omorids.STORY[i];
    const b = omorids.STORY[i + 1];
    assert.equal(goal(omorids, 2, 13, a.start).i, i);
    assert.equal(goal(omorids, 2, 13, a.start.concat(b.start)).i, i + 1);
    const withEnd = omorids.STORY.findIndex((g) => g.end && typeof g.start[0] === "number");
    const g = omorids.STORY[withEnd];
    assert.equal(goal(omorids, g.day, 13, g.start.concat(g.end)), null);
});

test("day 3 follows its own switches, step by step, until its end switch", () => {
    const { omorids } = load();
    const day3 = omorids.STORY.map((g, i) => [g, i]).filter(([g]) => g.day === 3);
    assert.ok(day3.length >= 4);
    const on = [];
    for (const [g, i] of day3) {
        on.push(...g.start);
        assert.equal(goal(omorids, 3, 13, on).i, i);
    }
    // The afternoon's last step ends with its end switch, before the sunset's first.
    const k = day3.map(([g]) => !!g.end).lastIndexOf(true);
    const upTo = day3.slice(0, k + 1).flatMap(([g]) => g.start);
    assert.equal(goal(omorids, 3, 13, upTo.concat(day3[k][0].end)), null);
});

test("goals only show on their own day", () => {
    const { omorids } = load();
    const g = omorids.STORY[first(omorids, 2)];
    assert.equal(goal(omorids, 1, 13, g.start), null);
    assert.equal(goal(omorids, 3, 13, g.start), null);
});

test("a goal whose line comes as you leave a place waits until you've left", () => {
    const { omorids } = load();
    const i = omorids.STORY.findIndex((g) => g.notOn);
    const g = omorids.STORY[i];
    assert.equal(goal(omorids, g.day, g.notOn[0], g.start), null);
    assert.equal(goal(omorids, g.day, 13, g.start).i, i);
});

test("a later line takes over once its switch is on", () => {
    const { omorids } = load();
    const i = omorids.STORY.findIndex((g) => g.alts);
    const g = omorids.STORY[i];
    assert.equal(goal(omorids, g.day, 13, g.start).line, g.line);
    assert.equal(goal(omorids, g.day, 13, g.start.concat([g.alts[0].when])).line, g.alts[0].line);
});

test("a goal finished by going somewhere stays finished", () => {
    const { omorids } = load();
    const i = omorids.STORY.findIndex((g) => g.endMaps);
    const g = omorids.STORY[i];
    assert.equal(goal(omorids, g.day, 13, g.start, [], { [g.line]: 1 }), null);
});

test("inside HOBBEEZ the goal follows the scene, then the shelf, until the gift is bought", () => {
    const { omorids } = load();
    const i = first(omorids, 1);
    const enter = [omorids.STORY[i].start[0].join(",")];
    assert.equal(goal(omorids, 1, 58, [], enter).i, i);
    assert.equal(goal(omorids, 1, 58, [], enter.concat(["58,36,A"])).line, "09_cutscenes_hobbeez.message_56");
    assert.equal(goal(omorids, 1, 58, [], enter.concat(["58,36,A", "58,4,A"])).line, "09_cutscenes_hobbeez.message_77");
    assert.equal(goal(omorids, 1, 58, [996], enter.concat(["58,36,A", "58,4,A"])), null);
});

test("sunset goals: day 3 points at BASIL STREET, then his house once POLLY has asked", () => {
    const { omorids } = load();
    const g = omorids.STORY.find((r) => r.day === 3 && r.start[0] === 693);
    const day3 = [683, 684, 685, 687, 688];
    assert.equal(goal(omorids, 3, 45, day3.concat([693])).map, 45);
    assert.equal(goal(omorids, 3, 45, day3.concat([693, 705, 694])).line, g.alts[0].line);
    assert.equal(goal(omorids, 3, 50, day3.concat([693, 705, 694]), [], { [g.line]: 1 }), null);
});

test("the way home on day 2 ends at home", () => {
    const { omorids } = load();
    const g = omorids.STORY.find((r) => r.day === 2 && r.start[0] === 1032);
    assert.equal(goal(omorids, 2, 13, [1023, 1026, 1027, 1028, 1029, 1031, 1032]).line, g.line);
    assert.deepEqual([...g.endMaps], [78]);
});

test("the player's own home is called HOME", () => {
    const ctx = load({ $dataMapInfos: { 78: { name: "-- PLAYER'S HOME (NIGHT)" }, 14: { name: "-- PLAYER'S HOUSE (DAY)" }, 13: { name: "-- PLAYER STREET" } } });
    assert.equal(ctx.omorids.errandPlace(78), "HOME");
    assert.equal(ctx.omorids.errandPlace(14), "HOME");
    assert.equal(ctx.omorids.errandPlace(13), "PLAYER STREET");
});

test("a save that finished the church goal under the old row numbers keeps it finished", () => {
    const ctx = load();
    const { omorids } = ctx;
    const row = omorids.STORY.find((g) => g.endMaps);
    ctx.$gameSystem = { _omoridsStoryDone: { 7: 1 } };
    assert.deepEqual(JSON.parse(JSON.stringify(omorids.storyDone())), { [row.line]: 1 });
    ctx.$gameSystem = {};
    assert.deepEqual(JSON.parse(JSON.stringify(omorids.storyDone())), {});
});

test("every goal's line is a game text key and every starred goal has a TOWN spot", () => {
    const { omorids } = load();
    for (const g of omorids.STORY) {
        for (const line of [g.line].concat((g.alts || []).map((a) => a.line))) assert.match(line, /\.message_\d+$/);
        for (const map of [g.map].concat((g.alts || []).map((a) => a.map))) {
            if (map) assert.ok(omorids.townWhere(map), "no TOWN spot for map " + map);
        }
    }
});
