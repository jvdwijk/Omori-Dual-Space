// Devices with one screen (04-widescreen.js, 11-journal.js, 12-battle-commands.js): what the game
// keeps on its own picture when the companion has no screen of its own.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

const SECOND = { omoridsClams: 1, omoridsBattleCommands: 1 };

/** A context as the app starts it in `mode`, in a battle or on a map. */
function start(mode, battle = true) {
    class Scene_Battle {}
    const ctx = load(mode === undefined ? {} : { omoridsNative: { oneScreen: () => mode } });
    set(ctx, {
        Scene_Battle,
        SceneManager: { _scene: battle ? new Scene_Battle() : {} },
        Graphics: { frameCount: 0 },
        ConfigManager: { ...SECOND },
    });
    ctx.omorids.setCompanionBattleVisible(true);
    return ctx.omorids;
}

test("an app without the setting counts as two screens", () => {
    assert.equal(start(undefined).oneScreen, 0);
});

test("two screens: clams and battle buttons go to the 2nd screen", () => {
    const o = start(0);
    assert.equal(o.clamsOnSecondScreen(), true);
    assert.equal(o.commandsOnSecondScreen(), true);
    assert.equal(o.battleBeside(), false);
});

test("beside the battle: the companion has the buttons, the game its clams", () => {
    const o = start(1);
    assert.equal(o.battleBeside(), true);
    assert.equal(o.commandsOnSecondScreen(), true);
    assert.equal(o.clamsOnSecondScreen(), false);
    assert.equal(start(1, false).battleBeside(), false);
});

test("too narrow: the game keeps its own battle buttons", () => {
    const o = start(2);
    assert.equal(o.battleBeside(), false);
    assert.equal(o.commandsOnSecondScreen(), false);
    assert.equal(o.clamsOnSecondScreen(), false);
});

test("connecting a 2nd screen later puts everything back", () => {
    const o = start(1);
    o.setOneScreen(0);
    assert.equal(o.battleBeside(), false);
    assert.equal(o.clamsOnSecondScreen(), true);
});
