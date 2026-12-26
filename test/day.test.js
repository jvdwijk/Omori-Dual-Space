// Faraway day card (16-story.js): which of the last days it is, for the calendar boxes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./harness");

/** Faraway (var 22 = 2) with these switches on, on a day map. */
function faraway(on, vars = {}) {
    return {
        $gameVariables: { value: (id) => (id === 22 ? 2 : vars[id] || 0) },
        $gameSwitches: { value: (id) => on.includes(id) },
        $gameMap: { mapId: () => 63 },
        $dataMapInfos: { 63: { name: "-- PARK (DAY)", parentId: 0 } },
        LanguageManager: { getMessageData: () => ({}) },
    };
}

test("the countdown chapters map to days 1 to 3, MOVING DAY to 4", () => {
    assert.equal(load(faraway([995])).omorids.farawayDay().day, 1);
    assert.equal(load(faraway([995, 1112])).omorids.farawayDay().day, 2);
    assert.equal(load(faraway([995, 1112, 1222])).omorids.farawayDay().day, 3);
    assert.equal(load(faraway([995], { 1101: 1 })).omorids.farawayDay().day, 4);
});

test("no calendar in the prologue or on \"???\"", () => {
    assert.equal(load(faraway([])).omorids.farawayDay().day, 0);
    assert.equal(load(faraway([222])).omorids.farawayDay().day, 0);
});
