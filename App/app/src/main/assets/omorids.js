// OMORI-DS patches, registered through nwcompat's patch API.
// Loaded after bundle.js, so these run after nwcompat's own patches of the same stage.
// Native side: window.omoridsNative (OmoriDsBridge.kt).

// 1. Thor controller → nwcompat's VirtualGamepad.
//    Android WebView does not hand physical gamepads to the page, so the native side
//    catches the Thor's buttons and we copy that state into VirtualGamepad (which
//    nwcompat already returns first from navigator.getGamepads) every time the game polls.
nwcompat.patches.push({
    stage: "onload",
    target: "common",
    name: "omorids-thor-pad",
    patch: () => {
        // The on-screen pad (and its hidden editor <input>s, which caught D-pad focus and
        // opened a numpad) is not needed on the Thor.
        const root = document.querySelector(".nwcompat-gamepad");
        if (root) root.remove();

        if (!window.omoridsNative) {
            console.warn("omorids: no native bridge, controller disabled");
            return;
        }

        // nwcompat's own getGamepads override returns [VirtualGamepad.instance, ...physical]
        // (and [] before the first scene exists). "virtual-gamepad" is bundled, not exposed
        // through the runtime require, so element 0 is our handle on it.
        const previous = navigator.getGamepads;
        navigator.getGamepads = function () {
            const list = previous.call(navigator);
            const pad = list[0];
            if (!pad || !pad.buttons || !pad.axes) return list;
            const parts = omoridsNative.padState().split(",");
            const mask = parseInt(parts[0], 10) || 0;
            for (let i = 0; i < pad.buttons.length; i++) {
                pad.buttons[i].pressed = (mask & (1 << i)) !== 0;
            }
            pad.axes[0] = parseFloat(parts[1]) || 0;
            pad.axes[1] = parseFloat(parts[2]) || 0;
            omorids.applySpeed(parseInt(parts[3], 10) || 1);
            return list;
        };
        console.log("omorids: Thor controller bridge active");
    },
});

// 1a. Game loop: exactly 60 game updates per second of real time × speed.
//     OMORI 1.0.8 replaced RPG Maker's fixed-step loop (GTP_OmoriFixes: one updateMain per
//     tick, no _deltaTime accumulator), and nwcompat drives it from an uncapped PIXI ticker.
//     On the Thor's 120 Hz screen that ran the whole game at ~2× (measured: 113–120
//     updates/s). This restores a fixed step: 1/60 s of game time per update, `speed`
//     updates' worth per real second, and no re-render on ticks without an update.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-loop",
    patch: () => {
        const STEP = 1 / 60;
        let last = 0;
        let acc = 0;
        // Must be in place before SceneManager.initGraphics binds `this.update` to the
        // ticker (that happens in SceneManager.run, right after the onload patches).
        SceneManager.update = function () {
            const now = performance.now();
            let dt = last ? (now - last) / 1000 : STEP;
            last = now;
            if (dt > 0.25) dt = 0.25; // after a pause/hitch: don't fast-forward through it
            acc += dt * omorids.appliedSpeed;
            let n = 0;
            Graphics.tickStart();
            try {
                while (acc >= STEP && n < 8) {
                    this.updateManagers();
                    this.updateMain();
                    acc -= STEP;
                    n++;
                }
                if (n === 8) acc = 0;
            } catch (e) {
                this.catchException(e);
            }
            if (n > 0) this.renderScene();
            Graphics.tickEnd();
        };
    },
});

// 1b. 2× speed (R2, toggled natively) feeds the loop above. Music keeps its pitch.
//     Timing-based moments stay at 1×: the minigame scenes and OMORI's map QTEs.
const omorids = (window.omorids = window.omorids || {});
omorids.SPEED_LOCKED_SCENES = ["Scene_BlackJack", "Scene_PetRocks", "Scene_Snake", "Scene_SpaceInvader"];
// Fast-forward amount, chosen in the game's OPTIONS (see 1e). Default X2.
omorids.FAST_SPEEDS = [1.5, 2, 3, 4];
omorids.FAST_LABELS = ["X1.5", "X2", "X3", "X4"];
omorids.FAST_DEFAULT = 1;
omorids.fastIndex = () => omorids.option("omoridsFastForward");
omorids.appliedSpeed = 1;
omorids.reportedSpeed = 1;
/** `toggle` > 1 means R2 fast-forward is on (from the native side). */
omorids.applySpeed = (toggle) => {
    let speed = toggle > 1 ? omorids.FAST_SPEEDS[omorids.fastIndex()] : 1;
    const scene = SceneManager._scene;
    if (scene && omorids.SPEED_LOCKED_SCENES.includes(scene.constructor.name)) speed = 1;
    try {
        if (typeof $gameSwitches !== "undefined" && $gameSwitches && _TDS_.MapQTE &&
            $gameSwitches.value(_TDS_.MapQTE.params.activeQTESwitchID)) speed = 1;
    } catch (e) {}
    omorids.appliedSpeed = speed;
    if (speed !== omorids.reportedSpeed) {
        omorids.reportedSpeed = speed;
        if (window.omoridsNative) omoridsNative.speedApplied(speed);
    }
};

// 1e. Our own entries in the game's OPTIONS → GENERAL list. Each is stored in the game's own
//     config.rpgsave under `key` (the desktop game ignores unknown keys), reset by "restore
//     defaults". Wraps nwcompat's makeOptionsList/processOptionCommand (which hide the
//     resolution/fullscreen entries), so ours are appended after theirs and handled before
//     their index shifting runs.
omorids.OPTIONS = [
    {
        key: "omoridsFastForward",
        header: "FAST FORWARD (R2):",
        labels: omorids.FAST_LABELS,
        help: "Game speed while fast-forward is on. Press R2 to toggle it.",
        spacing: 80,
        def: omorids.FAST_DEFAULT,
    },
    {
        key: "omoridsUnloggedQuests",
        header: "UNLOGGED QUESTS (2ND SCREEN):",
        labels: ["HIDE", "SHOW"],
        help: "Show quests on the 2nd screen before MARI logs them.",
        spacing: 100,
        def: 0, // HIDE: same as the game
    },
];
/** Current index of one of our options (always valid). */
omorids.option = (key) => {
    const o = omorids.OPTIONS.find((x) => x.key === key);
    const i = typeof ConfigManager !== "undefined" ? ConfigManager[key] : undefined;
    return i >= 0 && i < o.labels.length ? i : o.def;
};

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-options",
    patch: () => {
        for (const o of omorids.OPTIONS) ConfigManager[o.key] = o.def;

        const makeData = ConfigManager.makeData;
        ConfigManager.makeData = function () {
            const config = makeData.apply(this, arguments);
            for (const o of omorids.OPTIONS) config[o.key] = this[o.key];
            return config;
        };
        const applyData = ConfigManager.applyData;
        ConfigManager.applyData = function (config) {
            applyData.apply(this, arguments);
            for (const o of omorids.OPTIONS) {
                const i = config ? config[o.key] : undefined;
                this[o.key] = i >= 0 && i < o.labels.length ? i : o.def;
            }
        };
        const restoreDefaults = ConfigManager.restoreDefaultConfig;
        ConfigManager.restoreDefaultConfig = function () {
            restoreDefaults.apply(this, arguments);
            for (const o of omorids.OPTIONS) this[o.key] = o.def;
        };

        const W = Window_OmoMenuOptionsGeneral.prototype;
        const makeOptionsList = W.makeOptionsList;
        W.makeOptionsList = function () {
            makeOptionsList.apply(this, arguments);
            for (const o of omorids.OPTIONS) {
                this._optionsList.push({
                    header: o.header,
                    options: o.labels.slice(),
                    helpText: o.help,
                    spacing: o.spacing,
                    index: omorids.option(o.key),
                    omorids: o.key,
                });
            }
        };
        const processOptionCommand = W.processOptionCommand;
        W.processOptionCommand = function () {
            const data = this._optionsList[this.index()];
            if (data && data.omorids) {
                ConfigManager[data.omorids] = data.index; // saved when the menu closes
                return;
            }
            return processOptionCommand.apply(this, arguments);
        };
    },
});

// 1c. Ambient fill for the 4:3 game's black sidebars: a tiny copy of each frame, stretched
//     over the whole screen behind the game and blurred. The copy must be taken right after
//     rendering (WebGL canvas without preserveDrawingBuffer), so we hook renderScene.
nwcompat.patches.push({
    stage: "onload",
    target: "common",
    name: "omorids-ambient",
    patch: () => {
        const bg = document.createElement("canvas");
        bg.width = 48; // tiny on purpose: upscaling does most of the blurring for free
        bg.height = 27;
        Object.assign(bg.style, {
            position: "fixed",
            left: "0",
            top: "0",
            width: "100vw",
            height: "100vh",
            zIndex: "0",
            pointerEvents: "none",
            filter: "blur(14px) brightness(0.5) saturate(1.3)",
            transform: "scale(1.15)", // hide the blur's dark edges
        });
        document.body.insertBefore(bg, document.body.firstChild);
        const ctx = bg.getContext("2d");
        let frame = 0;
        const renderScene = SceneManager.renderScene;
        SceneManager.renderScene = function () {
            renderScene.apply(this, arguments);
            if (++frame % 4 !== 0) return; // ~15–30 updates/s is plenty for a blur
            const src = Graphics._canvas;
            if (!src || !src.width) return;
            try {
                ctx.drawImage(src, 0, 0, bg.width, bg.height);
            } catch (e) {}
        };
    },
});

// 1f. Keep the last frame on screen while a scene loads. The WebGL canvas had no
//     preserveDrawingBuffer, and while a scene isn't started yet RPG Maker doesn't render
//     it, so e.g. closing the pause menu showed ~5 black frames (~130 ms, measured) until
//     the map was ready. Same renderer setup as nwcompat's patches/common/pixi.js, plus
//     preserveDrawingBuffer. (Also keeps the ambient sidebars from flashing black.)
nwcompat.patches.push({
    stage: "onload",
    target: "common",
    name: "omorids-keep-frame",
    patch: () => {
        Graphics._createRenderer = function () {
            try {
                this._renderer = new PIXI.Renderer({
                    view: this._canvas,
                    width: this._width,
                    height: this._height,
                    resolution: 1,
                    useContextAlpha: false,
                    preserveDrawingBuffer: true,
                });
            } catch (e) {
                console.warn("omorids: renderer with preserveDrawingBuffer failed", e);
                this._renderer = null;
            }
        };
    },
});

// 1g. 20 save slots instead of 6. OMORI's save screen (Omori Save & Load.js) hardcodes 6 in
//     createfileWindows and onCommandWindowOk; the engine already allows 20
//     (DataManager.maxSavefiles) and the screen already scrolls (updatePlacement) and
//     navigates by _fileWindows.length. Note: the desktop/DroidDeck game only lists 1–6.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-save-slots",
    patch: () => {
        const SLOTS = Math.min(20, DataManager.maxSavefiles());
        Scene_OmoriFile.prototype.createfileWindows = function () {
            this._fileWindows = [];
            const sx = this._commandWindow.x + this._commandWindow.width + 1;
            for (let i = 0; i < SLOTS; i++) {
                const win = new Window_OmoriFileInformation(i);
                win.x = sx;
                win.y = 28 + i * (win.height + 1);
                this._fileWindows[i] = win;
                this.addChild(win);
            }
        };
        Scene_OmoriFile.prototype.onCommandWindowOk = function () {
            this._canSelect = true;
            const latest = this._canSave ? DataManager.lastAccessedSavefileId() : DataManager.latestSavefileId();
            this._saveIndex = (Math.max(1, latest) - 1) % this._fileWindows.length;
            this.updateSaveIndexCursor();
        };
    },
});

// 1d. Quitting from the game's own menu. RPG Maker ends in SceneManager.terminate() →
//     window.close(), which does nothing in an Android WebView (black screen). Hand it
//     to the app instead, which closes the activity.
nwcompat.patches.push({
    stage: "onload",
    target: "common",
    name: "omorids-quit",
    patch: () => {
        if (!window.omoridsNative) return;
        SceneManager.terminate = () => omoridsNative.quit();
        window.close = () => omoridsNative.quit();
    },
});

// 2. State push for the companion screen. Raw values only; the app decides what to show.
//    Battle numbers come from the game's own functions (elementRate, attackElements,
//    paramRate), so they match the damage code exactly, including non-emotion states.

// OMORI's emotion states (data/States): [family, tier]. 9/13/17 are separator entries.
// 119–126 and 197 are boss-specific copies (e.g. "SPACE EX ANGRY") that
// YIN_OmoriFixes.calcElementRate treats as emotions too; we report them by their
// plain emotion so the companion never names the boss variant.
omorids.EMOTIONS = {
    6: ["happy", 1], 7: ["happy", 2], 8: ["happy", 3],
    10: ["sad", 1], 11: ["sad", 2], 12: ["sad", 3],
    14: ["angry", 1], 15: ["angry", 2], 16: ["angry", 3],
    18: ["afraid", 1], 19: ["afraid", 2], 20: ["afraid", 3],
    197: ["happy", 1], 122: ["happy", 2], 123: ["happy", 3],
    124: ["sad", 1], 125: ["sad", 2], 126: ["sad", 3],
    119: ["angry", 1], 120: ["angry", 2], 121: ["angry", 3],
};

omorids.emotionOf = (battler) => {
    const id = battler._states.find((s) => omorids.EMOTIONS[s]);
    if (!id) return null;
    const [family, tier] = omorids.EMOTIONS[id];
    const name = id <= 20 ? $dataStates[id].name : $dataStates[id].name.split(" ").pop();
    return { id: id, name: name, family: family, tier: tier };
};

// Damage multiplier of `attacker`'s basic attack on `target`, computed by the game itself:
// Game_Action.calcElementRate as overridden in YIN_OmoriFixes (an emotional attacker hits
// with its emotion element only, so disadvantages like ×0.8 do apply).
omorids.attackRate = (attacker, target) => {
    const action = new Game_Action(attacker);
    action.setAttack();
    return action.calcElementRate(target);
};

omorids.rates = (b) => ({
    atk: b.paramRate(2),
    def: b.paramRate(3),
    agi: b.paramRate(6),
    luk: b.paramRate(7),
});

omorids.battleState = () => {
    if (!$gameParty.inBattle()) return null;
    const party = $gameParty.battleMembers();
    // Only enemies the player can see; no HP (the game doesn't show it either).
    const enemies = $gameTroop.members().filter((e) => e.isAppeared() && e.isAlive());
    const acting = BattleManager.actor ? BattleManager.actor() : null;
    return {
        energy: $gameParty.stressEnergyCount || 0,
        actingActorId: acting ? acting.actorId() : 0,
        party: party.map((a) => ({
            actorId: a.actorId(),
            name: a.name(),
            dead: a.isDead(),
            emotion: omorids.emotionOf(a),
            rates: omorids.rates(a),
            skillsSealed: a.isSkillTypeSealed(1),
            // Per visible enemy: what this member's attack does to it, and what its attack does back.
            vs: enemies.map((e) => ({
                enemyIndex: e.index(),
                out: omorids.attackRate(a, e),
                in: omorids.attackRate(e, a),
            })),
        })),
        enemies: enemies.map((e) => ({
            index: e.index(),
            name: e.name(),
            emotion: omorids.emotionOf(e),
        })),
    };
};

// 3. Traveling screen data.
//
// 3a. Area map with fog of war. Walkability comes from the game's own $gameMap.isPassable
//     (works with OMORI's Tiled collision maps). Only tiles that have been on screen are
//     revealed, so secret paths aren't spoiled. "Seen" is stored per map inside
//     $gameSystem, i.e. in the player's own save file (the desktop game ignores it).
omorids.SEEN_KEY = "_omoridsSeen";
omorids.mapCache = { id: 0, w: 0, h: 0, passable: null, seen: null, dirty: false, lastPush: 0 };

omorids.loadMap = () => {
    const c = omorids.mapCache;
    const id = $gameMap.mapId();
    const w = $gameMap.width();
    const h = $gameMap.height();
    if (c.id === id && c.w === w && c.h === h) return c;
    c.id = id; c.w = w; c.h = h;
    c.passable = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if ([2, 4, 6, 8].some((d) => $gameMap.isPassable(x, y, d))) c.passable[y * w + x] = 1;
        }
    }
    const all = $gameSystem[omorids.SEEN_KEY] || ($gameSystem[omorids.SEEN_KEY] = {});
    const stored = all[id];
    c.seen = new Uint8Array(w * h);
    if (typeof stored === "string" && stored.length === w * h) {
        for (let i = 0; i < stored.length; i++) c.seen[i] = stored.charCodeAt(i) === 49 ? 1 : 0;
    }
    c.dirty = true;
    return c;
};

/** Reveal what's on screen right now. */
omorids.revealScreen = (c) => {
    const x0 = Math.max(0, Math.floor($gameMap.displayX()));
    const y0 = Math.max(0, Math.floor($gameMap.displayY()));
    const x1 = Math.min(c.w, x0 + Math.ceil($gameMap.screenTileX()) + 1);
    const y1 = Math.min(c.h, y0 + Math.ceil($gameMap.screenTileY()) + 1);
    let changed = false;
    for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
            const i = y * c.w + x;
            if (!c.seen[i]) { c.seen[i] = 1; changed = true; }
        }
    }
    if (changed) {
        let s = "";
        for (let i = 0; i < c.seen.length; i++) s += c.seen[i] ? "1" : "0";
        $gameSystem[omorids.SEEN_KEY][c.id] = s;
        c.dirty = true;
    }
};

/** Rows: ' ' = not seen yet, '#' = blocked, '.' = walkable. Pushed only when it changes. */
omorids.pushMapIfChanged = () => {
    const c = omorids.loadMap();
    if (SceneManager._scene instanceof Scene_Map) omorids.revealScreen(c);
    const now = performance.now();
    if (!c.dirty || now - c.lastPush < 500) return;
    c.dirty = false;
    c.lastPush = now;
    const rows = [];
    for (let y = 0; y < c.h; y++) {
        let r = "";
        for (let x = 0; x < c.w; x++) {
            const i = y * c.w + x;
            r += !c.seen[i] ? " " : c.passable[i] ? "." : "#";
        }
        rows.push(r);
    }
    omoridsNative.pushMap(JSON.stringify({ id: c.id, name: $gameMap.displayName() || "", w: c.w, h: c.h, rows: rows }));
};

/** Visible event sprites (NPCs, objects) on tiles the player has seen. */
omorids.markers = () => {
    const c = omorids.mapCache;
    if (!c.seen || c.id !== $gameMap.mapId()) return [];
    return $gameMap.events()
        .filter((e) => e.characterName() && !e.isTransparent() && e.opacity() > 0 && c.seen[e.y * c.w + e.x])
        .map((e) => [e.x, e.y]);
};

// 3b. Quests: what the game's own quest menu shows (Omori Quest Menu.js), current world only.
//     Text goes through the game's own converter first (expands macros such as \mar →
//     name box "MARI", variables, actor names), then the remaining codes are stripped.
//     \c[n]…\c[0] highlights become \u0002…\u0003 for bold; a name box becomes "NAME: ".
omorids.textWindow = null;
omorids.cleanText = (t) => {
    let s = String(t || "");
    try {
        omorids.textWindow = omorids.textWindow || Object.create(Window_Base.prototype);
        s = Window_Base.prototype.convertEscapeCharacters.call(omorids.textWindow, s);
    } catch (e) {}
    return s
        .replace(/\x1bn<([^>]*)>/gi, "$1: ")
        .replace(/\x1bc\[0\]/gi, "\u0003")
        .replace(/\x1bc\[\d+\]/gi, "\u0002")
        .replace(/\x1b[a-z]+(\[[^\]]*\]|<[^>]*>)?/gi, "")
        .replace(/\x1b./g, "")
        .replace(/\\[a-z]+(\[[^\]]*\])?/gi, "")
        .replace(/\s+/g, " ")
        .trim();
};

// OMORI only writes quests into $gameParty._questList in common event 63
// "★★ MARI QUEST TRACKER", which runs when you talk to MARI and ends by opening the quest
// screen (the game's only way to see quests; there is no journal item). Each quest there is
// an addQuest('ID') inside "if switch N is ON" — N is the quest's start switch.
omorids.questStartSwitches = null;
omorids.loadQuestStartSwitches = () => {
    if (omorids.questStartSwitches) return omorids.questStartSwitches;
    const map = {};
    const tracker = $dataCommonEvents.find((e) => e && /QUEST TRACKER/i.test(e.name));
    const list = tracker ? tracker.list : [];
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const m = c.code === 355 && String(c.parameters[0]).match(/addQuest\('([^']+)'/);
        if (!m || map[m[1]] !== undefined) continue;
        for (let j = i - 1; j >= 0; j--) {
            const p = list[j];
            // 111 = Conditional Branch; [0, switchId, 0] = "switch is ON"
            if (p.code === 111 && p.indent < c.indent && p.parameters[0] === 0 && p.parameters[2] === 0) {
                map[m[1]] = p.parameters[1];
                break;
            }
        }
    }
    omorids.questStartSwitches = map;
    return map;
};

// "Has the player seen the quest log?" — recorded the first time OMORI's quest screen opens.
// Stored in $gameSystem, i.e. in the save file. (Earlier visits can't be detected.)
omorids.QUEST_LOG_KEY = "_omoridsQuestLogSeen";
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-quest-log-seen",
    patch: () => {
        const start = Scene_OmoriQuest.prototype.start;
        Scene_OmoriQuest.prototype.start = function () {
            $gameSystem[omorids.QUEST_LOG_KEY] = true;
            return start.apply(this, arguments);
        };
    },
});
omorids.questLogAvailable = () =>
    !!$gameSystem[omorids.QUEST_LOG_KEY] || omorids.option("omoridsUnloggedQuests") === 1;

omorids.questCache = { sig: null, value: [] };
omorids.quests = () => {
    const list = $gameParty._questList || [];
    const world = SceneManager.currentWorldIndex ? SceneManager.currentWorldIndex() : 1;
    const showUnlogged = omorids.option("omoridsUnloggedQuests") === 1;
    // Pending = start switch ON but not logged by MARI yet (only when the option says SHOW).
    const pending = [];
    if (showUnlogged) {
        const starts = omorids.loadQuestStartSwitches();
        for (const id in starts) {
            const data = $dataQuests.quests[id];
            if (data && data.world === world && $gameSwitches.value(starts[id]) && !list.some((q) => q.id === id)) {
                pending.push(id);
            }
        }
    }
    const sig = JSON.stringify(list) + "|" + world + "|" + pending.join(",");
    if (sig === omorids.questCache.sig) return omorids.questCache.value;
    const names = LanguageManager.getMessageData("XX_BLUE.Quest_Names") || {};
    const lang = LanguageManager._language;
    const nameOf = (id) => names[id] || $dataQuests.quests[id].name[lang] || id;
    const logged = list
        .filter((q) => q.world === world && $dataQuests.quests[q.id])
        .map((q) => {
            const data = $dataQuests.quests[q.id];
            const keys = (data.text && data.text[q.messageIndex]) || [];
            const text = keys.map((k) => omorids.cleanText((LanguageManager.getMessageData(k) || {}).text)).join(" ");
            return { id: q.id, name: nameOf(q.id), complete: !!q.complete, pending: false, text: text };
        });
    // Pending quests show only their name: the step text depends on the tracker's nested
    // switch logic, which only MARI's event evaluates.
    const unlogged = pending.map((id) => ({ id: id, name: nameOf(id), complete: false, pending: true, text: "" }));
    omorids.questCache.value = unlogged.concat(logged);
    omorids.questCache.sig = sig;
    return omorids.questCache.value;
};

// 3c. Party: level, HP/JUICE, gear, equipped skills with JUICE cost.
omorids.party = () =>
    $gameParty.members().map((a) => ({
        actorId: a.actorId(),
        name: a.name(),
        level: a.level,
        hp: a.hp, mhp: a.mhp, mp: a.mp, mmp: a.mmp,
        weapon: a.equips()[0] ? a.equips()[0].name : null,
        charm: a.equips()[1] ? a.equips()[1].name : null,
        skills: (a._equippedSkills || [])
            .filter((id) => id > 0 && $dataSkills[id])
            .map((id) => ({ name: $dataSkills[id].name, cost: a.skillMpCost($dataSkills[id]) })),
    }));

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-state",
    patch: () => {
        if (!window.omoridsNative) return;
        let last = "";
        setInterval(() => {
            try {
                const scene = SceneManager._scene ? SceneManager._scene.constructor.name : null;
                const inBattle = typeof $gameParty !== "undefined" && $gameParty ? $gameParty.inBattle() : false;
                const state = {
                    scene: scene,
                    mapId: typeof $gameMap !== "undefined" && $gameMap ? $gameMap.mapId() : 0,
                    world: typeof $gameVariables !== "undefined" && $gameVariables ? $gameVariables.value(22) : 0,
                    inBattle: inBattle,
                    message: typeof $gameMessage !== "undefined" && $gameMessage ? $gameMessage.isBusy() : false,
                    battle: inBattle ? omorids.battleState() : null,
                };
                // Traveling data, whenever a map is loaded (also behind the pause menu).
                if (!inBattle && typeof $gameMap !== "undefined" && $gameMap && $gameMap.mapId() > 0) {
                    omorids.pushMapIfChanged();
                    state.player = [$gamePlayer.x, $gamePlayer.y];
                    state.markers = omorids.markers();
                    state.questLog = omorids.questLogAvailable();
                    state.quests = omorids.quests();
                    state.party = omorids.party();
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
