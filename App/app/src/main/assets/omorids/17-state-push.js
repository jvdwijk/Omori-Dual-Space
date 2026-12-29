// Omori Dual Space patches, part 17 of 22: The state push to the app.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

/**
 * On the title screen, and in what it opens (the save list), until a map or battle runs. After
 * "back to title" the game keeps the old map, party and variables until a save is loaded, so
 * those say nothing there: the 2nd screen kept showing the map (player, 2026-12-29).
 */
omorids.fromTitle = false;
omorids.atTitle = (scene) => {
    if (scene === "Scene_OmoriTitleScreen") omorids.fromTitle = true;
    else if (scene === "Scene_Map" || scene === "Scene_Battle") omorids.fromTitle = false;
    return omorids.fromTitle;
};

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-state",
    patch: () => {
        if (!window.omoridsNative) return;
        let last = "";
        let keySent = false;
        let atlasSent = false;
        setInterval(() => {
            try {
                // RPG Maker image key, once the database is loaded: lets the app read the
                // game's own images (portraits) from the player's folder.
                if (!keySent && typeof $dataSystem !== "undefined" && $dataSystem && $dataSystem.encryptionKey) {
                    omoridsNative.setImageKey($dataSystem.encryptionKey);
                    keySent = true;
                }
                // The game's image atlases (Atlas Loader.js, data/Atlas.yaml): many system images
                // load from an atlas instead of their own file, and the atlas version can differ
                // (StressBar_DreamWorld). Sent once: path → atlas image + source rect.
                if (!atlasSent && window.$atlasData && $atlasData.source && omoridsNative.setAtlas) {
                    const out = {};
                    for (const [key, d] of Object.entries($atlasData.source)) {
                        if (!d || d.makeFunction || !d.sourceRect || !d.rect) continue;
                        const r = d.rect, sr = d.sourceRect;
                        out[key.replace(/\.png$/i, "")] = {
                            atlas: "img/atlases/" + d.atlasName,
                            sx: sr.x, sy: sr.y, sw: sr.width, sh: sr.height,
                            dx: r.x, dy: r.y, w: r.width, h: r.height,
                        };
                    }
                    omoridsNative.setAtlas(JSON.stringify(out));
                    atlasSent = true;
                }
                if (document.hidden) return; // suspended: nothing to show
                const scene = SceneManager._scene ? SceneManager._scene.constructor.name : null;
                const title = omorids.atTitle(scene);
                const inBattle = !title && typeof $gameParty !== "undefined" && $gameParty ? $gameParty.inBattle() : false;
                const state = {
                    scene: scene,
                    mapId: !title && typeof $gameMap !== "undefined" && $gameMap ? $gameMap.mapId() : 0,
                    world: !title && typeof $gameVariables !== "undefined" && $gameVariables ? $gameVariables.value(22) : 0,
                    inBattle: inBattle,
                    message: !title && typeof $gameMessage !== "undefined" && $gameMessage ? $gameMessage.isBusy() : false,
                    battle: inBattle ? omorids.battleState() : null,
                    backlog: omorids.backlog.slice(-30),
                };
                // Deeds (3n): the panel's selection while DEEDS is open; a fresh unlock for 8 s.
                // OPTIONS → SYSTEM → DIM WHEN IDLE, in minutes (0 = off), and when the player last
                // pressed anything in the game (10 s steps, so holding a button doesn't resend the
                // state every tick). Playing counts as activity, not only touching the 2nd screen.
                state.dimIdle = [0, 1, 5][omorids.option("omoridsDimIdle")] || 0;
                state.activeAt = Math.floor(omorids.lastActivity / 10000) * 10000;
                if (omorids.deedView) state.deed = omorids.deedView();
                if (omorids.deedUnlock && Date.now() - omorids.deedUnlock.at < 8000) state.deedUnlock = omorids.deedUnlock;
                // Traveling data, whenever a map is loaded (also behind the pause menu).
                // Black letter vision: picking up a letter cuts to black, shows DESCENT (map 148)
                // for ~3 s and puts OMORI back. Switch 1129 "[Blackletter Null]" (set only by
                // common event 37) is on from the cut to black until OMORI is back. The 2nd
                // screen holds the room he was in and swells its static instead of jumping to
                // the vision room (player, 2026-12-20).
                const vision = !title && !inBattle && typeof $gameSwitches !== "undefined" && $gameSwitches && $gameSwitches.value(1129);
                if (vision && omorids.visionHold) {
                    Object.assign(state, omorids.visionHold);
                    state.vision = true;
                } else if (!title && !inBattle && typeof $gameMap !== "undefined" && $gameMap && $gameMap.mapId() > 0) {
                    omorids.pushMapIfChanged();
                    // Map coordinates relative to what was pushed (the player's room, 3a).
                    const vb = omorids.mapCache.id === $gameMap.mapId() && omorids.mapCache.passable ? omorids.viewBox(omorids.mapCache) : [0, 0];
                    state.player = [$gamePlayer.x - vb[0], $gamePlayer.y - vb[1], $gamePlayer.direction()];
                    state.mapRoom = omorids.mapCache.id === $gameMap.mapId() ? omorids.mapCache.room : -1;
                    state.markers = omorids.markers();
                    state.questLog = omorids.questLogAvailable();
                    state.quests = omorids.quests();
                    state.questMenu = omorids.questMenuText();
                    state.canTalk = omorids.canTalkToMari();
                    state.foes = omorids.foes();
                    state.snacks = omorids.snacks();
                    state.canUseItems = omorids.canUseItems();
                    state.lastUse = omorids.lastUse;
                    state.gear = omorids.gear();
                    state.inventory = omorids.inventory();
                    state.shop = omorids.shop();
                    state.equipPreview = omorids.equipPreview;
                    state.party = omorids.party();
                    state.day = omorids.farawayDay();
                    state.errands = omorids.errands();
                    const town = omorids.town();
                    state.exits = omorids.exits();
                    if (town) state.town = town;
                    // White Space (maps named WHITESPACE / WHITE SPACE: 87, 308, 388 in 1.0.8): no
                    // map on the 2nd screen there — the place should feel empty (player, 2026-12-02).
                    state.whiteSpace = /white ?space/i.test((($dataMapInfos[$gameMap.mapId()] || {}).name) || "");
                    const spook = omorids.spook();
                    if (spook) state.spook = spook;
                    const mood = omorids.mapMood();
                    if (mood) state.mood = mood;
                    // Story scenes (3l): kind 0 none / 1 cutscene / 2 long dialogue; view after
                    // the options: 0 normal / 1 logo / 2 dialogue.
                    state.storyKind = omorids.storyKind();
                    state.storyView = omorids.storyView(state.storyKind);
                    state.gold = $gameParty.gold();
                    state.clamsUp = omorids.clamsOnSecondScreen() && omorids.clamsUp();
                    // What the vision holds: everything above, from the last tick before it.
                    if (!vision) {
                        const { scene: _s, battle: _b, backlog: _l, message: _m, dimIdle: _d, activeAt: _a, deed: _e, deedUnlock: _u, ...held } = state;
                        omorids.visionHold = held;
                    }
                }
                const json = JSON.stringify(state);
                if (json !== last) {
                    last = json;
                    omoridsNative.push(json);
                }
            } catch (e) {
                // Game objects are not ready during boot; try again next tick.
            }
        }, 250);
    },
});
