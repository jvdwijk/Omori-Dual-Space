// Back to the title: the state push (17-state-push.js) drops the old map until a save is loaded.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./harness");

test("the title and its save list send no map, a loaded save does again", () => {
    let tick = null;
    const sent = [];
    const scene = (name) => ({ constructor: { name } });
    const SceneManager = { _scene: scene("Scene_Map"), currentWorldIndex: () => 2 };
    const ctx = load({
        SceneManager,
        ConfigManager: {},
        $gameMap: { mapId: () => 78 },
        $gameVariables: { value: () => 2 },
        $gameParty: { inBattle: () => false },
        $gameMessage: { isBusy: () => false },
        // Stands in for the map data: this test only asks whether the push gets that far.
        $gameSwitches: { value: (id) => id === 1129 },
        omoridsNative: { push: (json) => sent.push(JSON.parse(json)) },
    });
    ctx.omorids.option = () => 0;
    ctx.omorids.visionHold = { player: [1, 2, 2] };
    ctx.setInterval = (f) => { tick = f; return 0; };
    ctx.nwcompat.patches.find((p) => p.name === "omorids-state").patch();
    const at = (name) => { SceneManager._scene = scene(name); tick(); return sent[sent.length - 1]; };

    assert.deepEqual([at("Scene_Map").mapId, sent[0].player], [78, [1, 2, 2]]);
    assert.deepEqual([at("Scene_Menu").mapId, at("Scene_OmoriFile").mapId], [78, 78]); // saving in-game
    for (const name of ["Scene_OmoriTitleScreen", "Scene_OmoriFile", "Scene_OmoriTitleScreen"]) {
        const s = at(name);
        assert.deepEqual([s.scene, s.mapId, s.world, s.player], [name, 0, 0, undefined]);
    }
    assert.deepEqual([at("Scene_Map").mapId, sent[sent.length - 1].player], [78, [1, 2, 2]]);
});
