// TOWN map (22-town.js): where you are, what you've visited, and what stays hidden.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./harness");

// Stand-in map list: made-up names, only the shapes the cleanup handles.
const infos = [];
infos[13] = { name: "-- MAIN ROAD" };
infos[14] = { name: "-- PLAYER'S HOUSE (DAY)" };
infos[15] = { name: "-- ANN AND BOB'S HOUSE (DAY)" };
infos[16] = { name: "-- CAT'S HOUSE (DAY)" };
infos[17] = { name: "-- DOG'S HOUSE (DAY)" };
infos[75] = { name: "-- MIDDLE (DAY)" };
infos[22] = { name: "-- SIDE ROAD" };

function town(mapId, seen) {
    const ctx = load({
        $gameMap: { mapId: () => mapId },
        $gameSystem: {},
        $dataMapInfos: infos,
    });
    ctx.$gameSystem[ctx.omorids.SEEN_KEY] = seen;
    return JSON.parse(JSON.stringify(ctx.omorids.town()));
}

test("outside Faraway Town there is no TOWN map", () => {
    assert.equal(town(63 + 1000, {}), null);
});

test("on a street: that street shows, its houses unnamed until entered", () => {
    const t = town(13, {});
    assert.equal(t.here, 13);
    assert.equal(t.house, 0);
    assert.deepEqual(t.places.map((p) => p.id), [13]);
    assert.equal(t.places[0].name, "MAIN ROAD");
    assert.deepEqual(t.places[0].houses.map((h) => h.name), ["", "", "", ""]);
});

test("places you have been show; places you haven't stay hidden", () => {
    const t = town(13, { 13: "1", 75: "1", 15: "1" });
    assert.deepEqual(t.places.map((p) => p.id).sort((a, b) => a - b), [13, 75]);
    assert.equal(t.places.find((p) => p.id === 75).name, "MIDDLE");
    assert.equal(t.places.some((p) => p.id === 22), false);
});

test("houses you have entered are named, the player's own as HOME", () => {
    const t = town(16, { 13: "1", 14: "1", 15: "1" });
    assert.equal(t.here, 13);
    assert.equal(t.house, 3);
    assert.deepEqual(t.places[0].houses.map((h) => h.name), ["HOME", "ANN & BOB", "CAT", ""]);
    assert.deepEqual(t.places[0].houses.map((h) => h.seen), [true, true, true, false]);
});

test("night and sunset versions count as the same place", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(load({}).omorids.townWhere(320))), { place: 75, house: 0 });
    assert.deepEqual(JSON.parse(JSON.stringify(load({}).omorids.townWhere(18))), { place: 13, house: 1 });
});

test("the pharmacy opens off a shop, so it has no house of its own by the park", () => {
    const where = (id) => JSON.parse(JSON.stringify(load({}).omorids.townWhere(id)));
    assert.deepEqual(where(62), where(56));
    assert.deepEqual(where(72), where(56));
    assert.equal(load({}).omorids.TOWN.houses[63], undefined);
});

test("exit signs read where a road or door leads: the script's variable 9, or a plain transfer", () => {
    const { omorids } = load({});
    const script = { list: [{ code: 355, parameters: ["// MapID"] }, { code: 655, parameters: ["$gameVariables.setValue(9, 75);"] }] };
    const transfer = { list: [{ code: 201, parameters: [0, 63, 10, 4, 2, 0] }] };
    const byVariable = { list: [{ code: 201, parameters: [1, 9, 10, 11, 2, 0] }] };
    assert.equal(omorids.exitTarget(script), 75);
    assert.equal(omorids.exitTarget(transfer), 63);
    assert.equal(omorids.exitTarget(byVariable), 0);
    assert.equal(omorids.exitTarget(null), 0);
});
