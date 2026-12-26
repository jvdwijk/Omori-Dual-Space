// Map markers (07-map.js): which events show as a person, a thing or nothing.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./harness");

/** An event stand-in with a name, a sprite sheet and a tile. */
function ev(name, sheet, x = 5, y = 5) {
    return {
        x, y,
        event: () => ({ name }),
        page: () => ({ list: [] }),
        characterName: () => sheet,
        opacity: () => 255,
    };
}

test("Headspace people and things keep their kinds", () => {
    const { omorids } = load();
    assert.equal(omorids.markerKind(ev("HAPPY (16)", "DW_NPC_1")), "npc");
    assert.equal(omorids.markerKind(ev("EV012", "DW_AUBREY")), "npc");
    assert.equal(omorids.markerKind(ev("EV013", "!DW_OBJECTS")), "obj");
});

test("Faraway residents are people", () => {
    const { omorids } = load();
    for (const sheet of ["FA_Residents1", "FA_mincy", "FA_CHURCH_MARKET", "FA_fruitseller_mango",
        "$fa_old_lady", "$fa_hobo_smelly", "$fa_en_recycultist"]) {
        assert.equal(omorids.markerKind(ev("Jock1D", sheet)), "npc", sheet);
    }
});

test("Faraway things stay things", () => {
    const { omorids } = load();
    for (const sheet of ["!FA_OBJECTS_2", "$FA_swings", "DEV_TEST"]) {
        assert.equal(omorids.markerKind(ev("EV020", sheet)), "obj", sheet);
    }
});

test("Faraway things the scan found stay things", () => {
    const { omorids } = load();
    for (const sheet of ["FA_TV", "FA_FLOWERS", "FA_SCOOTERS", "FA_passing_cars", "$FA_jukebox",
        "$FA_curtains", "$FA_SunsetTree", "$!FA_OMORI_BATHTUB", "FA_EN_1", "FA_PLAYERHOUSE_OBJ"]) {
        assert.equal(omorids.markerKind(ev("EV020", sheet)), "obj", sheet);
    }
    assert.equal(omorids.markerKind(ev("TREEHOUSE", "FA_MEMORY_TREEHOUSE")), "npc");
});

test("name tags drop the day codes", () => {
    const { omorids } = load();
    const label = (name) => omorids.markerLabel(ev(name, "FA_Residents1"), "npc");
    assert.equal(label("Jock1D"), "JOCK");
    assert.equal(label("KimsMom1D_2"), "KIMS MOM");
    assert.equal(label("SALLY2S"), "SALLY");
    assert.equal(label("ADRIANALLDAYS"), "ADRIAN");
    assert.equal(label("SarahsDad2S_2Test"), "SARAHS DAD");
    assert.equal(label("FA_MINCY"), "MINCY");
    assert.equal(label("CLAUS1DABOVE"), "CLAUS");
    assert.equal(label("STRANGER 1"), "STRANGER 1");
    assert.equal(label("HAPPY (16)"), "HAPPY");
    assert.equal(label("EV028"), "");
});

test("name tags use the name the game shows when they talk", () => {
    const lines = { "hobo.1": "\\n<KEL>Hey.", "hobo.2": "\\n<SMELLY HOBO>Got any<br>change?" };
    const { omorids } = load({
        $gameMap: { mapId: () => 7 },
        LanguageManager: { getMessageData: (k) => lines[k] && { text: lines[k] } },
        Window_Base: { prototype: { convertEscapeCharacters: (x) => x.replace(/\\/g, "\x1b") } },
    });
    const say = (key) => ({ code: 356, parameters: ["ShowMessage " + key] });
    const hobo = Object.assign(ev("SMELLYHOBO1D", "$fa_hobo_smelly"), {
        eventId: () => 3, _pageIndex: 0,
        page: () => ({ list: [{ code: 101, parameters: [] }, say("hobo.1"), say("hobo.2")] }),
    });
    assert.equal(omorids.markerLabel(hobo, "npc"), "SMELLY HOBO");
    const quiet = Object.assign(ev("SMELLYHOBO1D", "$fa_hobo_smelly"), {
        eventId: () => 4, _pageIndex: 0, page: () => ({ list: [say("hobo.1")] }),
    });
    assert.equal(omorids.markerLabel(quiet, "npc"), "SMELLYHOBO");
});

test("Faraway pets and cats get a paw, with their names", () => {
    const { omorids } = load();
    for (const sheet of ["fa_pets", "fa_cats", "fa_cats_night"]) {
        assert.equal(omorids.markerKind(ev("EV099", sheet)), "pet", sheet);
    }
    assert.equal(omorids.markerLabel(ev("CLAUS1DABOVE", "fa_pets"), "pet"), "CLAUS");
});

test("events parked on the map edge are off stage", () => {
    const { omorids } = load();
    const c = { w: 40, h: 30 };
    assert.equal(omorids.isParked(ev("KEL", "DW_KEL", 3, 0), c), true);
    assert.equal(omorids.isParked(ev("KEL", "DW_KEL", 39, 12), c), true);
    assert.equal(omorids.isParked(ev("KEL", "DW_KEL", 3, 1), c), false);
});
