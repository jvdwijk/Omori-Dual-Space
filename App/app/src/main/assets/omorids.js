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

// 0. Data cache fix. nwcompat's patches/omori/performance.js caches DataManager.loadDataFile
//    by the variable *name*, not the file. YEP_CallEvent loads every map it calls from into
//    the same name ($callEventMap), so after the first CallEvent every later one got that first
//    map's events. Found 2026-12-07: JUNKYARD (X)'s conveyor (map 151 ev5, "CallEvent 2, Page 2"
//    = teleport to JUNKYARD (I)) ran JUNKYARD (VIII)'s event 2 instead (teleport to map 150),
//    and the conveyor's move to (5,3) then looped forever on the wrong map: stuck player.
//    Now a name asked for with a different file than it last held is read again.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-data-cache",
    patch: () => {
        const load = DataManager.loadDataFile;
        const srcOf = {};
        DataManager.loadDataFile = function (name, src) {
            if (this._cacheData && srcOf[name] !== undefined && srcOf[name] !== src) {
                delete this._cacheData[name];
            }
            srcOf[name] = src;
            return load.apply(this, arguments);
        };
    },
});

// 1a. Game loop: exactly 60 game updates per second of real time × speed.
//     OMORI 1.0.8 replaced RPG Maker's fixed-step loop (GTP_OmoriFixes: one updateMain per
//     tick, no _deltaTime accumulator), and nwcompat drives it from an uncapped PIXI ticker.
//     On the Thor's 120 Hz screen that ran the whole game at ~2× (measured: 113–120
//     updates/s). This restores a fixed step: 1/60 s of game time per update, `speed`
//     updates' worth per real second, and no re-render on ticks without an update.
//     Fast-forward (0.5.56): at most 60 draws a second (X2 and up drew all 120). 0.5.56 also
//     stopped a tick after ~12 ms of updates and dropped the rest: that made X4 slower (player,
//     2026-12-18; measured 211-225 updates/s instead of 240 on FOREST PLAYGROUND). Removed in 0.6.1.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-loop",
    patch: () => {
        const STEP = 1 / 60;
        let last = 0;
        let acc = 0;
        let lastWall = 0;
        let lastDraw = 0;
        let undrawn = false;
        // Must be in place before SceneManager.initGraphics binds `this.update` to the
        // ticker (that happens in SceneManager.run, right after the onload patches).
        SceneManager.update = function () {
            // OMORI counts playtime with Date.now() (GTP_OmoriFixes Playtime_Manager), so time
            // spent suspended (Home, sleep) would count as played. No update for over 2 s =
            // away: move its start point along. Wall clock, as performance.now() can stop in sleep.
            const wall = Date.now();
            const away = lastWall ? wall - lastWall : 0;
            lastWall = wall;
            if (away > 2000 && typeof Playtime_Manager !== "undefined" && Playtime_Manager.accumulator > 0) {
                Playtime_Manager.accumulator = Math.min(wall, Playtime_Manager.accumulator + away);
            }
            const now = performance.now();
            let dt = last ? (now - last) / 1000 : STEP;
            last = now;
            if (dt > 0.25) dt = 0.25; // after a pause/hitch: don't fast-forward through it
            acc += dt * omorids.appliedSpeed;
            const fast = omorids.appliedSpeed > 1;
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
            if (n > 0) undrawn = true;
            // 14 ms, not 16.7: ticks jitter a little, and every 2nd one at 120 Hz must pass.
            if (undrawn && (!fast || now - lastDraw >= 14)) {
                undrawn = false;
                lastDraw = now;
                this.renderScene();
            }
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
/**
 * Tap on the speed badge (player, 2026-12-04): next tier, X4 wraps to X1.5. Stored like the
 * OPTIONS entry (config.rpgsave), so the menu shows the same choice. The speed loop picks it
 * up next frame, and the badge follows through speedApplied.
 */
omorids.nextFastSpeed = () => {
    ConfigManager.omoridsFastForward = (omorids.fastIndex() + 1) % omorids.FAST_SPEEDS.length;
    try { ConfigManager.save(); } catch (e) {}
};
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

// 1e. Our own entries in the game's OPTIONS: an EXTRAS tab, plus a few under SYSTEM (until 0.5.16
//     all 13 were appended to GENERAL). Each is stored in the game's own
//     config.rpgsave under `key` (the desktop game ignores unknown keys), reset by "restore
//     defaults". GENERAL is the game's own list again (nwcompat still hides its
//     resolution/fullscreen entries there).
omorids.OPTIONS = [
    // EXTRAS tab (our own, second after GENERAL; player, 2026-12-05).
    {
        key: "omoridsWidescreen",
        tab: "extras",
        header: "WIDESCREEN:",
        labels: ["OFF", "ON"],
        help: "Battles, open areas and their menus go wide.",
        spacing: 100,
        def: 0,
    },
    // FILL (player, 2026-12-23: "is there not a way to make these rooms widescreen again while
    // keeping them sharp?"): a 4:3 room big enough is drawn at exactly 3 screen pixels per game
    // pixel (the 1.5× zoom on the wide canvas), 640×360 of it around the player, edge to edge.
    {
        key: "omoridsRooms",
        tab: "extras",
        header: "4:3 ROOMS:",
        labels: ["BOX", "FILL"],
        help: "Fill: big rooms fill the screen, cut a bit top and bottom.",
        spacing: 100,
        def: 1,
    },
    {
        key: "omoridsSidebars",
        tab: "extras",
        header: "SIDEBARS:",
        labels: ["BLUR", "WORLD", "BLACK"],
        help: "Beside the game: a blur of it, a pattern per world, or black.",
        spacing: 130,
        def: 0, // BLUR: what it was before this option existed
    },
    {
        key: "omoridsPixels",
        tab: "extras",
        header: "PIXELS:",
        labels: ["SMOOTH", "SHARP"],
        help: "Sharp: crisp pixels at exactly 2x. 4:3 rooms get thin bars.",
        spacing: 130,
        def: 1, // SHARP (player, 2026-12-23: "make SHARP the default")
    },
    {
        key: "omoridsFastForward",
        tab: "extras",
        header: "FAST FORWARD (R2):",
        labels: omorids.FAST_LABELS,
        help: "Game speed while fast-forward is on. Press R2 to toggle it.",
        spacing: 100,
        def: omorids.FAST_DEFAULT,
    },
    {
        key: "omoridsAutoText",
        tab: "extras",
        header: "AUTO TEXT:",
        labels: ["OFF", "SLOW", "NORMAL", "FAST"],
        order: [3, 2, 1, 0], // shown FAST → OFF, like the game's BATTLE TEXT (player, 2026-12-05)
        help: "Dialogue moves on by itself. Missed a line? Press SELECT.",
        spacing: 130, // "NORMAL" is ~80 px at the options font; hand cursor sits 35 px left
        def: 0, // OFF: same as the game
    },
    {
        key: "omoridsRumble",
        tab: "extras",
        header: "RUMBLE:",
        labels: ["OFF", "LIGHT", "STRONG"],
        help: "Rumble when the party is hit and when the screen shakes.",
        spacing: 130,
        def: 1, // LIGHT (player asked for rumble)
    },
    {
        key: "omoridsTouch",
        tab: "extras",
        header: "TOUCH:",
        labels: ["OFF", "ON"],
        help: "Tap menus and dialogue. Tap outside a menu to go back.",
        spacing: 100,
        def: 1, // ON (player, 2026-12-22)
    },
    // Was CLAMS + BATTLE BUTTONS + ENERGY BAR (TOP SCREEN), merged 2026-12-05: all three ask
    // "on the top screen, or only on the 2nd screen?". MOVE = the old defaults. Hidden (player,
    // 2026-12-05: "other players won't have to mess about with that setting"): always MOVE.
    {
        key: "omoridsTopExtras",
        tab: "extras",
        hidden: true,
        header: "TOP SCREEN EXTRAS:",
        labels: ["SHOW", "MOVE", "MINIMAL"],
        help: "Clams, battle buttons: top or bottom. MINIMAL: no energy bar.",
        spacing: 130,
        def: 1,
    },
    // Was CUTSCENES (2ND SCREEN) + LONG DIALOGUE (2ND SCREEN), merged 2026-12-05. Hidden too
    // (player, 2026-12-05): always LOGO.
    {
        key: "omoridsStory",
        tab: "extras",
        hidden: true,
        header: "STORY ON 2ND SCREEN:",
        labels: ["LOGO", "DIALOGUE", "OFF"],
        help: "Cutscenes: a quiet logo or the dialogue. Long talks: dialogue.",
        spacing: 170, // "DIALOGUE" is ~110 px at the options font; hand cursor sits 35 px left
        def: 0, // LOGO (player's idea 2026-12-01)
    },
    {
        key: "omoridsUnloggedQuests",
        tab: "extras",
        header: "UNLOGGED QUESTS (2ND SCREEN):",
        labels: ["HIDE", "SHOW"],
        help: "Show quests on the 2nd screen before MARI logs them.",
        spacing: 100,
        def: 0, // HIDE: same as the game
    },
    // SYSTEM tab, under the game's own commands (player, 2026-12-05).
    {
        key: "omoridsClock",
        tab: "system",
        header: "CLOCK & BATTERY",
        labels: ["OFF", "ON"],
        help: "Time and battery in the left sidebar.",
        def: 0, // OFF (player's choice 2026-12-01)
    },
    {
        key: "omoridsDimIdle",
        tab: "system",
        header: "DIM WHEN IDLE",
        labels: ["OFF", "1 MIN", "5 MIN"],
        help: "Darken the 2nd screen when you stop playing for a while.",
        def: 0,
    },
    {
        key: "omoridsAchReshow",
        tab: "system",
        header: "ACHIEVEMENT POPUPS",
        labels: ["NEW ONLY", "ALWAYS"],
        help: "Show popups for achievements your Steam account already has?",
        def: 0, // NEW ONLY (player's choice 2026-12-02: a setting, quiet by default)
    },
];
/**
 * The options merged on 2026-12-05, still asked for by their old keys in the code: each one's
 * value follows from the merged option (same meaning as before).
 */
omorids.OPTION_FROM = {
    omoridsClams: ["omoridsTopExtras", (v) => (v >= 1 ? 1 : 0)], // TOP SCREEN / 2ND SCREEN
    omoridsBattleCommands: ["omoridsTopExtras", (v) => (v >= 1 ? 1 : 0)], // TOP SCREEN / 2ND SCREEN
    omoridsEnergyBarTop: ["omoridsTopExtras", (v) => (v === 2 ? 1 : 0)], // SHOW / HIDE
    omoridsStoryScenes: ["omoridsStory", (v) => v], // LOGO / DIALOGUE / NORMAL
    omoridsLongDialogue: ["omoridsStory", (v) => (v === 2 ? 1 : 0)], // DIALOGUE / NORMAL
};
/** Current index of one of our options (always valid). */
omorids.option = (key) => {
    const from = omorids.OPTION_FROM[key];
    if (from) return from[1](omorids.option(from[0]));
    const o = omorids.OPTIONS.find((x) => x.key === key);
    if (o.hidden) return o.def; // not in the menu: its default, whatever an older version saved
    const i = typeof ConfigManager !== "undefined" ? ConfigManager[key] : undefined;
    return i >= 0 && i < o.labels.length ? i : o.def;
};
/** An entry for the EXTRAS window. `order`: the labels in menu order, as stored values. */
omorids.optionEntry = (o) => {
    const order = o.order || o.labels.map((_, i) => i);
    return {
        header: o.header,
        options: order.map((i) => o.labels[i]),
        helpText: o.help,
        spacing: o.spacing,
        index: Math.max(0, order.indexOf(omorids.option(o.key))),
        omorids: o.key,
        order: order,
    };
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
            if (config) {
                // 0.4.41 had WIDESCREEN as SIDEBARS' third choice (now BLACK): moved to its own option.
                if (config.omoridsWidescreen === undefined && config.omoridsSidebars === 2) {
                    config.omoridsWidescreen = 1;
                    config.omoridsSidebars = 0;
                }
                // 0.5.17 merged five options into two: keep what the player had chosen.
                if (config.omoridsTopExtras === undefined && (config.omoridsClams !== undefined ||
                    config.omoridsBattleCommands !== undefined || config.omoridsEnergyBarTop !== undefined)) {
                    config.omoridsTopExtras = config.omoridsEnergyBarTop === 1 ? 2
                        : config.omoridsClams === 0 && config.omoridsBattleCommands === 0 ? 0 : 1;
                }
                if (config.omoridsStory === undefined && config.omoridsStoryScenes !== undefined) {
                    config.omoridsStory = config.omoridsStoryScenes;
                }
            }
            for (const o of omorids.OPTIONS) {
                const i = config ? config[o.key] : undefined;
                this[o.key] = i >= 0 && i < o.labels.length ? i : o.def;
            }
            // OMORI's own gamepadTips (controller button prompts) is off in a new config: a fresh
            // install showed Z CONFIRM / X CANCEL on the Thor (fresh-install test, 2026-12-23).
            // On here unless the player's config says otherwise.
            if (!config || config.gamepadTips === undefined) this.gamepadTips = true;
        };
        const restoreDefaults = ConfigManager.restoreDefaultConfig;
        ConfigManager.restoreDefaultConfig = function () {
            restoreDefaults.apply(this, arguments);
            for (const o of omorids.OPTIONS) this[o.key] = o.def;
            this.gamepadTips = true;
        };

        // EXTRAS: a copy of the GENERAL window with only our entries (GENERAL is the game's own
        // again). Rebuilt from ConfigManager on every refresh, so RESTORE CONFIG shows up in it.
        const G = Window_OmoMenuOptionsGeneral.prototype;
        function Window_OmoridsOptionsExtras() {
            this.initialize.apply(this, arguments);
        }
        Window_OmoridsOptionsExtras.prototype = Object.create(G);
        Window_OmoridsOptionsExtras.prototype.constructor = Window_OmoridsOptionsExtras;
        Window_OmoridsOptionsExtras.prototype.makeOptionsList = function () {
            this._optionsList = omorids.OPTIONS.filter((o) => o.tab === "extras" && !o.hidden).map(omorids.optionEntry);
        };
        Window_OmoridsOptionsExtras.prototype.refresh = function () {
            if (this._optionsList) this.makeOptionsList();
            G.refresh.call(this);
        };
        Window_OmoridsOptionsExtras.prototype.processOptionCommand = function () {
            const data = this._optionsList[this.index()];
            if (data && data.omorids) ConfigManager[data.omorids] = data.order[data.index]; // saved when the menu closes
        };
        window.Window_OmoridsOptionsExtras = Window_OmoridsOptionsExtras;

        // The tab: "EXTRAS" second, after GENERAL (player, 2026-12-05); five columns.
        const C = Window_OmoMenuOptionsCategory.prototype;
        const catList = C.makeCommandList;
        C.makeCommandList = function () {
            catList.apply(this, arguments);
            this._list.splice(1, 0, { name: "EXTRAS", symbol: "ok", enabled: true, ext: null });
        };
        C.maxCols = function () {
            return 5;
        };

        // Both option screens (title and pause menu) get the window, listed second like its tab.
        for (const S of [Scene_OmoMenuOptions, Scene_OmoriTitleScreen]) {
            const P = S.prototype;
            const createSystem = P.createSystemOptionsWindow;
            P.createSystemOptionsWindow = function () {
                createSystem.apply(this, arguments);
                const g = this._generalOptionsWindow;
                const w = new Window_OmoridsOptionsExtras();
                w.setHandler("cancel", this.onOptionWindowCancel.bind(this));
                w.deactivate();
                w.visible = false;
                w.x = g.x;
                w.y = g.y;
                if (g.height === 0) w.height = 0;
                (g.parent || this).addChild(w);
                this._omoridsExtrasWindow = w;
            };
            const optionWindows = P.optionWindows;
            P.optionWindows = function () {
                const list = optionWindows.apply(this, arguments);
                if (this._omoridsExtrasWindow) list.splice(1, 0, this._omoridsExtrasWindow);
                return list;
            };
            // The pause menu slides GENERAL's window open and closed (x, y, height): EXTRAS follows.
            const update = P.update;
            P.update = function () {
                update.apply(this, arguments);
                const g = this._generalOptionsWindow, w = this._omoridsExtrasWindow;
                if (!g || !w) return;
                if (w.x !== g.x) w.x = g.x;
                if (w.y !== g.y) w.y = g.y;
                if (w.height !== g.height) w.height = g.height;
                if (w.openness !== g.openness) w.openness = g.openness;
            };
        }

        // SYSTEM: our on/off entries under the game's commands. LEFT / RIGHT / OK change them.
        const Sy = Window_OmoMenuOptionsSystem.prototype;
        const SYS = () => omorids.OPTIONS.filter((o) => o.tab === "system" && !o.hidden);
        const sysList = Sy.makeCommandList;
        Sy.makeCommandList = function () {
            sysList.apply(this, arguments);
            for (const o of SYS()) this.addCommand(o.header, "omorids:" + o.key, true, o);
        };
        const sysHelp = Sy.getCommandHelpText;
        Sy.getCommandHelpText = function (symbol = this.currentSymbol()) {
            const o = SYS().find((x) => "omorids:" + x.key === symbol);
            return o ? o.help : sysHelp.apply(this, arguments);
        };
        const sysDraw = Sy.drawItem;
        Sy.drawItem = function (index) {
            const o = this._list[index] && this._list[index].ext;
            if (!o || !o.key) return sysDraw.apply(this, arguments);
            const rect = this.itemRectForText(index);
            this.resetTextColor();
            this.drawText(o.header, rect.x, rect.y, rect.width);
            // Right-aligned in rect cut the value off (the text rect runs past the contents).
            const value = o.labels[omorids.option(o.key)];
            const w = this.textWidth(value);
            this.drawText(value, this.contentsWidth() - w - 24, rect.y, w + 4);
        };
        const ourEntry = (win) => {
            const item = win._list[win.index()];
            return item && item.ext && item.ext.key ? item.ext : null;
        };
        const step = (win, o, d) => {
            const n = o.labels.length;
            ConfigManager[o.key] = (omorids.option(o.key) + d + n) % n; // saved when the menu closes
            SoundManager.playCursor();
            win.redrawItem(win.index());
            win.callUpdateHelp();
        };
        const sysRight = Sy.cursorRight, sysLeft = Sy.cursorLeft, sysOk = Sy.processOk;
        Sy.cursorRight = function () {
            const o = ourEntry(this);
            return o ? step(this, o, 1) : sysRight.apply(this, arguments);
        };
        Sy.cursorLeft = function () {
            const o = ourEntry(this);
            return o ? step(this, o, -1) : sysLeft.apply(this, arguments);
        };
        Sy.processOk = function () {
            const o = ourEntry(this);
            return o ? step(this, o, 1) : sysOk.apply(this, arguments);
        };
    },
});

// Activity for DIM WHEN IDLE: any button held (controller, keys) or a touch on the top screen.
omorids.lastActivity = Date.now();
nwcompat.patches.push({
    stage: "onload",
    target: "common",
    name: "omorids-activity",
    patch: () => {
        const inputUpdate = Input.update;
        Input.update = function () {
            inputUpdate.apply(this, arguments);
            for (const k in this._currentState) {
                if (this._currentState[k]) { omorids.lastActivity = Date.now(); return; }
            }
        };
        const touchUpdate = TouchInput.update;
        TouchInput.update = function () {
            touchUpdate.apply(this, arguments);
            if (this.isPressed()) omorids.lastActivity = Date.now();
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
        bg.width = 96; // tiny on purpose: upscaling does most of the blurring for free
        bg.height = 54;
        // Blurred here, at 96x54, not with a CSS filter: that blurred a full-screen layer on
        // every copy (0.5.56). 1.6 px here = the old 14 px on screen.
        const small = document.createElement("canvas");
        small.width = 48;
        small.height = 27;
        const smallCtx = small.getContext("2d");
        Object.assign(bg.style, {
            position: "fixed",
            left: "0",
            top: "0",
            width: "100vw",
            height: "100vh",
            zIndex: "0",
            pointerEvents: "none",
            transform: "scale(1.15)", // hide the blur's dark edges
        });
        document.body.insertBefore(bg, document.body.firstChild);
        const ctx = bg.getContext("2d");
        ctx.filter = "blur(1.6px) brightness(0.5) saturate(1.3)";

        // SIDEBARS option: BLUR (the canvas above) / WORLD (our own CSS patterns, no game art,
        // chosen by var 22 like the 2nd screen's skins: ≤ 1 Headspace, 2 Faraway, ≥ 3 Black
        // Space) / BLACK. Hidden while the game is wide (section 1h): it fills the page.
        const world = document.createElement("div");
        Object.assign(world.style, { position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", zIndex: "0", pointerEvents: "none", display: "none" });
        bg.after(world);
        const PATTERNS = {
            // Pastel sky with chalk dots, dimmed so the game stays the brightest thing on screen.
            dream: {
                background: "radial-gradient(circle, rgba(255,255,255,0.55) 1px, transparent 1.6px) 0 0 / 16px 16px," +
                    "radial-gradient(circle, rgba(255,255,255,0.35) 1px, transparent 1.6px) 8px 8px / 16px 16px," +
                    "linear-gradient(180deg, #b8a6e3 0%, #efb3cf 48%, #a6dccb 100%)",
                filter: "brightness(0.62) saturate(0.9)",
            },
            // Faraway: olive newsprint hatching, like its olive-and-cream windows.
            faraway: {
                background: "repeating-linear-gradient(45deg, rgba(240,232,200,0.10) 0 1px, transparent 1px 7px)," +
                    "repeating-linear-gradient(-45deg, rgba(20,18,8,0.18) 0 1px, transparent 1px 11px)," +
                    "linear-gradient(180deg, #4a4626 0%, #34311a 100%)",
                filter: "none",
            },
            // Black Space: black with a faint hand-ruled grid and a vignette.
            black: {
                background: "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.85) 100%)," +
                    "repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 23px)," +
                    "repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 23px), #050505",
                filter: "none",
            },
        };
        // 4:3 ↔ wide transition (player, 2026-12-05: the switch "popped"). Two black curtains over
        // the side bands, put up the moment the size flips: going wide they slide outwards, the
        // view opening from 4:3; going 4:3 they fade, the sidebars fading in instead of popping.
        const band = "var(--omorids-band, calc((100vw - 133.333vh) / 2))"; // set by omorids-pixels
        const curtains = ["left", "right"].map((side) => {
            const c = document.createElement("div");
            Object.assign(c.style, { position: "fixed", top: "0", height: "100vh", [side]: "0", width: band,
                background: "#000", zIndex: "5", pointerEvents: "none", opacity: "0" });
            document.body.appendChild(c);
            return c;
        });
        omorids.CURTAIN_MS = 380;
        omorids.sideCurtain = (toWide) => {
            const ms = omorids.CURTAIN_MS;
            for (const c of curtains) {
                c.style.transition = "none";
                c.style.width = band;
                c.style.opacity = "1";
            }
            void curtains[0].offsetWidth; // apply the start state before the transition
            for (const c of curtains) {
                if (toWide) {
                    c.style.transition = `width ${ms}ms cubic-bezier(0.2, 0.7, 0.3, 1), opacity 0s ${ms}ms`;
                    c.style.width = "0px";
                } else {
                    c.style.transition = `opacity ${ms}ms ease-out`;
                }
                c.style.opacity = "0";
            }
        };

        // The sidebars (and clock) fade with the game: the screen fade of transfers, the scene's
        // own fade (title → map) and OMORI's black_screen transition picture. A 4:3 → wide transfer
        // then goes dark all over and opens up in the dark, instead of bright sidebars cutting to
        // black at the switch (player, 2026-12-05: "still feels a bit abrupt").
        omorids.gameBrightness = () => {
            let k = 1;
            try {
                const s = SceneManager._scene;
                if (s && typeof $gameScreen !== "undefined" && $gameScreen && (s instanceof Scene_Map || s instanceof Scene_Battle)) {
                    k = Math.min(k, $gameScreen.brightness() / 255);
                    for (const p of $gameScreen._pictures) {
                        if (p && p._name && /^black_screen$/i.test(p._name)) k = Math.min(k, 1 - p.opacity() / 255);
                    }
                }
                const f = s && s._fadeSprite;
                if (f && f.visible !== false && f.opacity > 0) k = Math.min(k, 1 - f.opacity / 255);
            } catch (e) {}
            return Math.max(0, Math.min(1, k));
        };
        const fadeTick = () => {
            const o = String(Math.round(omorids.gameBrightness() * 50) / 50);
            if (bg.style.opacity !== o) {
                bg.style.opacity = o;
                world.style.opacity = o;
                const clockEl = omorids.clockElement;
                if (clockEl) clockEl.style.opacity = o;
            }
            requestAnimationFrame(fadeTick);
        };
        requestAnimationFrame(fadeTick);

        let shownWorld = null;
        omorids.updateSidebars = () => {
            const mode = omorids.isWide() ? 2 : omorids.option("omoridsSidebars");
            bg.style.display = mode === 0 ? "" : "none";
            world.style.display = mode === 1 ? "" : "none";
            if (mode !== 1) return;
            const v = typeof $gameVariables !== "undefined" && $gameVariables ? $gameVariables.value(22) : 0;
            // OMORI alone at night: the faint Black Space grid, not the pastel dots.
            const key = omorids.spook() ? "black" : v === 2 ? "faraway" : v >= 3 && v <= 5 ? "black" : "dream";
            if (key === shownWorld) return;
            shownWorld = key;
            world.style.background = PATTERNS[key].background;
            world.style.filter = PATTERNS[key].filter;
        };

        // CLOCK & BATTERY option: time + a drawn battery, centred in the left sidebar, in the
        // game's own font. Battery and the 12/24 h choice come from Android (sidebarInfo).
        const clock = document.createElement("div");
        Object.assign(clock.style, {
            position: "fixed", left: "0", top: "3vh", width: "var(--omorids-band, calc((100vw - 133.333vh) / 2))", zIndex: "4",
            pointerEvents: "none", textAlign: "center", color: "rgba(255,255,255,0.85)",
            fontFamily: "OMORI_GAME2, GameFont, sans-serif", textShadow: "0 1px 3px rgba(0,0,0,0.9)",
            lineHeight: "1", display: "none",
        });
        clock.innerHTML =
            '<div data-t style="font-size:5.2vh"></div>' +
            '<div style="margin-top:1.2vh;display:inline-flex;align-items:center;gap:1vh;font-size:3.4vh">' +
            '<span style="position:relative;display:inline-block;width:4.6vh;height:2.3vh;border:0.32vh solid rgba(255,255,255,0.85);border-radius:0.4vh;box-shadow:0 1px 3px rgba(0,0,0,0.8)">' +
            '<span data-f style="position:absolute;left:0.3vh;top:0.3vh;bottom:0.3vh;width:0;border-radius:0.15vh"></span>' +
            '<span style="position:absolute;right:-0.95vh;top:0.45vh;width:0.5vh;height:0.8vh;background:rgba(255,255,255,0.85);border-radius:0 0.2vh 0.2vh 0"></span>' +
            '</span><span data-p></span></div>';
        document.body.appendChild(clock);
        omorids.clockElement = clock;
        const tEl = clock.querySelector("[data-t]"), fEl = clock.querySelector("[data-f]"), pEl = clock.querySelector("[data-p]");
        omorids.updateClock = () => {
            const on = omorids.option("omoridsClock") === 1 && !omorids.isWide() && innerWidth / innerHeight > 1.5; // only when there are sidebars
            clock.style.display = on ? "" : "none";
            if (!on) return;
            let info = {};
            try { info = JSON.parse(omoridsNative.sidebarInfo()); } catch (e) {}
            const d = new Date();
            const m = String(d.getMinutes()).padStart(2, "0");
            tEl.textContent = info.h24 ? d.getHours() + ":" + m : ((d.getHours() + 11) % 12 + 1) + ":" + m;
            const pct = info.pct >= 0 ? Math.min(100, info.pct) : null;
            pEl.textContent = pct === null ? "" : pct + "%";
            fEl.style.width = pct === null ? "0" : "calc((100% - 0.6vh) * " + pct / 100 + ")";
            fEl.style.background = info.charging ? "#7fd67f" : pct !== null && pct <= 15 ? "#ff5a4f" : "rgba(255,255,255,0.85)";
        };
        setInterval(() => { try { omorids.updateSidebars(); omorids.updateClock(); } catch (e) {} }, 1000);

        // Edge fill (player, 2026-12-20, PLAYER'S HOUSE room in black): with WIDESCREEN on, a 4:3
        // room whose left and right edges are one solid colour (most rooms float in black) gets
        // that colour in the sidebars instead of the SIDEBARS style, so it looks wide without
        // showing more of the map. The edges are sampled ~4×/s right after a render; two samples
        // in a row switch it on or off, so a sprite crossing the edge doesn't make it flicker.
        const edge = document.createElement("div");
        Object.assign(edge.style, { position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", zIndex: "1",
            pointerEvents: "none", opacity: "0", background: "#000",
            transition: "opacity 300ms ease-out, background-color 250ms linear" });
        world.after(edge);
        const probe = document.createElement("canvas");
        probe.width = 2;
        probe.height = 32;
        const probeCtx = probe.getContext("2d", { willReadFrequently: true });
        let edgeFrame = 0, edgeHit = 0, edgeMiss = 0, edgeOn = false, edgeRgb = "";
        const edgeColour = () => {
            const src = Graphics._canvas;
            if (!src || !src.width) return null;
            const W = src.width, H = src.height;
            probeCtx.drawImage(src, 0, 0, 2, H, 0, 0, 1, 32);
            probeCtx.drawImage(src, W - 2, 0, 2, H, 1, 0, 1, 32);
            const d = probeCtx.getImageData(0, 0, 2, 32).data;
            for (let i = 4; i < d.length; i += 4) {
                if (Math.abs(d[i] - d[0]) > 6 || Math.abs(d[i + 1] - d[1]) > 6 || Math.abs(d[i + 2] - d[2]) > 6) return null;
            }
            return "rgb(" + d[0] + "," + d[1] + "," + d[2] + ")";
        };
        const setEdge = (on) => {
            if (on === edgeOn) return;
            edgeOn = on;
            edge.style.opacity = on ? "1" : "0";
        };
        omorids.edgeFill = () => edgeOn;
        const updateEdge = () => {
            if (!omorids.wideWanted() || omorids.isWide()) {
                edgeHit = edgeMiss = 0;
                if (edgeOn) { edge.style.transition = "none"; setEdge(false); void edge.offsetWidth; edge.style.transition = "opacity 300ms ease-out, background-color 250ms linear"; }
                return;
            }
            if (++edgeFrame % 15 !== 0) return;
            let c = null;
            try { c = edgeColour(); } catch (e) {}
            if (c) {
                edgeMiss = 0;
                if (++edgeHit >= 2) {
                    if (c !== edgeRgb) { edgeRgb = c; edge.style.backgroundColor = c; }
                    setEdge(true);
                }
            } else {
                edgeHit = 0;
                if (++edgeMiss >= 2) setEdge(false);
            }
        };

        let frame = 0;
        const renderScene = SceneManager.renderScene;
        SceneManager.renderScene = function () {
            renderScene.apply(this, arguments);
            try { updateEdge(); } catch (e) {}
            if (bg.style.display === "none") return; // BLUR off: no copying
            if (++frame % 4 !== 0) return; // ~15–30 updates/s is plenty for a blur
            const src = Graphics._canvas;
            if (!src || !src.width) return;
            try {
                smallCtx.drawImage(src, 0, 0, small.width, small.height);
                ctx.drawImage(small, 0, 0, bg.width, bg.height);
            } catch (e) {}
        };
    },
});

// 1h. Widescreen (OPTIONS → WIDESCREEN: OFF / ON). The game renders 960×540 (exactly 2× on the
//     Thor's 1080p screen) instead of 640×480, but only where it adds something (player,
//     2026-12-05, after a first version that made every map and scene wide):
//     - Wide: battles, the night scene (letterboxed: see mapLetterboxed), booting and the splash logos, the title screen (all seven of its looks have a flat or
//       tiling background; player, 2026-12-05), the save / load screen (its scrolling
//       background tiles too), and open maps (one room, at least 30×17 tiles: the
//       wide view shows only more of the same place).
//     - Keep the size they're opened from: the pause menu and its pages (EQUIP, POCKET, SKILLS,
//       OPTIONS; player, 2026-12-05), the R1 world map and the hangman (L1). Their 640×480
//       content sits in the middle over the blurred game (player, 2026-12-05: switching size
//       stretched the picture on open/close; "nice to see the game behind the hangman").
//     - 4:3 with the SIDEBARS style: every other scene (menus, saves, shops,
//       minigames, game over), maps with several rooms or smaller than the wide view (houses:
//       the next room showed beside BASIL's).
//     - Full-screen scene pictures (cutscenes, drawings, item views like the floating mirror; art
//       made for 640×480) on a wide map: the map stays wide, the picture gets a frame (night
//       maps: black bars; open maps: the map dimmed around a window frame, 0.5.8). Switching to
//       4:3 for them was a visible jump and impossible while a message is open (player, 2026-12-05).
//     OMORI's maps and scenes are built to show exactly 640×480; anything outside it (other
//     rooms, sprites waiting just off screen) is only safe to show on open maps.
//     A map changes size by being rebuilt (the same as closing the pause menu), without the
//     transfer fade, and never while a message is open.
//     Checked live: maps, the message box and battles lay themselves out by Graphics' size; a few
//     battle windows the game centres for 640 (x 140) are moved to the middle.
omorids.WIDE_W = 960;
omorids.WIDE_H = 540;
omorids.wideWanted = () => omorids.option("omoridsWidescreen") === 1;
omorids.isWide = () => typeof Graphics !== "undefined" && Graphics._width > 640;
/** Offset of the 640×480 game area inside the current resolution. */
omorids.wideOffset = () => ({ x: (Graphics._width - 640) / 2, y: (Graphics._height - 480) / 2 });
/** A picture's size as drawn in 640×480 game space (custom frame or bitmap × scale). */
omorids.pictureDrawnSize = (pic) => {
    const b = ImageManager.loadPicture(pic._name);
    if (!b || !b.isReady()) return [0, 0];
    const f = pic._frameData && pic._frameData.frames && pic._frameData.frames[0];
    return [(f ? f.width : b.width) * Math.abs(pic.scaleX()) / 100, (f ? f.height : b.height) * Math.abs(pic.scaleY()) / 100];
};
omorids.isFullScreenPicture = (pic) => {
    if (!pic || !pic._name) return false;
    const [w, h] = omorids.pictureDrawnSize(pic);
    return w >= 600 && h >= 440;
};
/** Full-screen pictures that only float over the map: the area cards ("VAST FOREST", one sprite
 *  sheet shown when entering an area). Not scene pictures: no frame, no size switch (player,
 *  2026-12-05: the card's fade-out looked odd: 4:3 → wide before 0.5.8, the frame popping off since). */
// Also the tag photos (DW_T_JY behind DW_T_HEROKEL etc., JUNKYARD tag game; player 2026-12-06:
// "remove the frame for the tag pictures").
omorids.CARD_PICTURE = /^(area_logos|DW_T_[A-Z]+)$/i;
/** Corner counters (JUNKYARD's key count, junk_key_0..): kept in their corner on a wide screen. */
omorids.HUD_PICTURE = /^junk_key_\d+$/i;
/** Fear effects over the map (spider legs, hands reaching in from the edges): not scenes, so no
 *  frame; scaled up evenly to reach the wide screen's edges (player, 2026-12-05: PYREFLY FOREST's
 *  "afraid of spiders" stayed in a dimmed 4:3 box, the dark overlay clipped with it). */
omorids.FEAR_PICTURE = /^fear_[a-z]+_effect(_?\d)?$/i;
/** Look-through masks (black with a hole): on a wide map their black fills the sides, no frame. */
omorids.MASK_PICTURE = /^view_(telescope|binoculars)$/i;
/** How a full-screen (position 3) battle animation draws each of its two sheets, for widescreen:
 *  "grid"     one 640×480 picture tiled from cells (OMORI's CALM DOWN faces, VAPORS, SPIDER WEBS):
 *             a frame holds 10+ points of the 4×3 tile grid;
 *  "portrait" drawn on the four face boxes (HEADBUTT's face wipe, HERO's CHARM, FIRE MAGIC):
 *             60%+ of its cells sit in a corner zone;
 *  "near"     the other sheet of a "portrait" animation: follows the boxes off the middle row;
 *  "row"      a friend animation drawn in one row beside a box row (KEL's FLEX, speech bubbles);
 *  null       anything else (big art in the middle, things flying across): stays as drawn.
 *  Worked out once per animation from its cells, cached on it. */
omorids.animSheetKinds = (a) => {
    if (a._omoridsKinds) return a._omoridsKinds;
    const st = {};
    for (const f of a.frames) {
        const fg = {};
        for (const c of f) {
            if (!c || c[0] < 0) continue;
            const k = c[0] < 100 ? 1 : 2;
            const s = st[k] = st[k] || { n: 0, zone: 0, grid: 0 };
            s.n++;
            const ax = Math.abs(c[1]), ay = Math.abs(c[2]);
            if (omorids.inFaceZone(c[1], c[2])) s.zone++;
            const gx = c[1] <= -230 ? 0 : c[1] < -20 ? 1 : c[1] <= 180 ? 2 : 3;
            const gy = c[2] <= -150 ? 0 : c[2] < 120 ? 1 : 2;
            const onX = gx === 0 || gx === 3 ? ax >= 230 : ax >= 40 && ax <= 180;
            const onY = gy === 1 ? ay <= 40 : ay >= 150;
            if (onX && onY) (fg[k] = fg[k] || new Set()).add(gx * 3 + gy);
        }
        for (const k in fg) st[k].grid = Math.max(st[k].grid, fg[k].size);
    }
    const kinds = {};
    for (const k in st) kinds[k] = st[k].grid >= 10 ? "grid" : st[k].zone >= 0.6 * st[k].n ? "portrait" : null;
    // One sheet on the face boxes makes the other sheet follow the boxes too, off the middle row
    // (KEL's RALLY: the blower is on his box, the party hat drops onto it from just above; SPROUT
    // TRAIN's sprouts run along the middle and stay joined).
    // Not a picture tiled from cells ~200 px apart (AUBREY's HEADBUTT art: 6 tiles; moving only
    // the lower ones split her in two, player 2026-12-06): that stays as drawn.
    if (kinds[1] === "portrait" || kinds[2] === "portrait") {
        for (const k in kinds) if (!kinds[k] && !omorids.isTiledSheet(a, +k)) kinds[k] = "near";
    }
    // "row": a friend animation drawn in one row beside a box row (KEL's FLEX: the arm reaches out
    // of his box with "OH YEAH" next to it, y 135; HERO's CALL/LOOK AT HERO speech bubbles,
    // y -96). Off centre as a whole (FLEX) it moves rigidly towards that box, so arm and text stay
    // together; balanced (bubbles on both sides) each cell moves towards its own side.
    else if (!kinds[1] && !kinds[2] && !/^e_/i.test(a.animation1Name + "") && !/^e_/i.test(a.animation2Name + "")) {
        let n = 0, sx = 0, minY = 1e9, maxY = -1e9;
        for (const f of a.frames) for (const c of f) {
            if (!c || c[0] < 0) continue;
            n++; sx += c[1];
            minY = Math.min(minY, c[2]); maxY = Math.max(maxY, c[2]);
        }
        if (n && maxY - minY <= 40 && (minY >= 60 || maxY <= -60)) {
            for (const k in kinds) kinds[k] = "row";
            kinds.dx = Math.abs(sx / n) >= 60 ? Math.sign(sx) : 0;
            kinds.dy = Math.sign(minY);
        }
    }
    return (a._omoridsKinds = kinds);
};
/** A sheet (1 or 2) that builds one picture from tiles: in some frame two of its cells sit in a
 *  row or column 150-260 px apart. */
omorids.isTiledSheet = (a, sheet) => {
    for (const f of a.frames) {
        const cs = f.filter((c) => c && c[0] >= 0 && (sheet === 1 ? c[0] < 100 : c[0] >= 100));
        for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
            const dx = Math.abs(cs[i][1] - cs[j][1]), dy = Math.abs(cs[i][2] - cs[j][2]);
            if ((dy < 4 && dx >= 150 && dx <= 260) || (dx < 4 && dy >= 150 && dy <= 260)) return true;
        }
    }
    return false;
};
/** A cell position (from the 640×480 centre) on one of the four face boxes. */
omorids.inFaceZone = (x, y) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    return ax >= 190 && ax <= 300 && ay >= 100 && ay <= 220;
};
/** A full-screen picture that isn't a layer (lighting, overlays, transitions) or a card is up. */
omorids.scenePictureUp = () => {
    if (typeof $gameScreen === "undefined" || !$gameScreen) return false;
    return $gameScreen._pictures.some((p) => p && p._name && p.opacity() > 0 &&
        !omorids.LAYER_PICTURE.test(p._name) && !omorids.CARD_PICTURE.test(p._name) &&
        !omorids.FEAR_PICTURE.test(p._name) && omorids.isFullScreenPicture(p));
};
/** The current map can be wide: one room, at least the wide view in size. */
omorids.mapCanBeWide = () => {
    const c = omorids.loadMap();
    if (!c || c.rooms) return false;
    if (c.w >= 30 && c.h >= 17) return true;
    // One or two tiles short of the 30-wide view (player, 2026-12-06: JUNKYARD (I), map 142,
    // 29×30): the game centres a map narrower than the screen, a 16-32 px black edge each side.
    // Only when the room itself spans 20+ tiles: tiny rooms and corridors in a big dark map
    // (SHRINKING ROOM, VERY SMALL ROOM, GATES TO THE TREE, BAKING ROOM...) stay 4:3. Checked all
    // 517 maps: newly wide are JUNKYARD (I)/(VIII), MARINA HALL TO BOSS, HUMPHREY BOSS ROOM,
    // SPROUTMOLE TOWN 4, MARI COFFIN; RECITAL STAGE, LIGHTHOUSE, Mari's Tree have 2+ rooms.
    if (c.w >= 28 && c.h >= 17 && c.mainRoomW >= 20) return true;
    // A smaller room over a moving / looping background (parallax): that background fills the
    // screen past the map's edges, so it can be wide once the map is the 4:3 view's size
    // (player, 2026-12-05: NEIGHBOUR'S ROOM, map 88, 29×28 over the scrolling Space_parallax).
    // Not a still parallax: that's usually the room's own art, which would repeat at the edges.
    const d = $dataMap;
    const moving = !!d && !!d.parallaxName && !!(d.parallaxLoopX || d.parallaxLoopY || d.parallaxSx || d.parallaxSy);
    return moving && c.w >= 20 && c.h >= 15;
};
/** The night scene (player, 2026-12-05: "mostly worked" wide in 0.4.41): the night homes and
 *  FEAR OF HEIGHTS (omorids.mapMood, 3o) are wide despite their many rooms, which stay dark. At
 *  960×540 the camera shows 30 px more above and below the game's 640×480 view, where the
 *  night door scene keeps a sprite out of sight; black bars there keep the original height. */
omorids.mapLetterboxed = () => {
    try { return !!omorids.mapMood(); } catch (e) { return false; }
};
// Night maps stay wide through their picture scenes (player, 2026-12-05: switching to 4:3 on the
// stairs and back after the door scene "feels weird"); the picture gets black bars beside it.
omorids.mapWantsWide = () => omorids.wideWanted() && (omorids.mapLetterboxed() || omorids.mapCanBeWide() || omorids.mapCanFill());
/** Pictures the L2 zoom (and FILL) steps back for: cutscene art and room lighting, drawn for the
 *  1× view. Not the full-screen black / white fades, cards, the HUD or the fear overlay. */
omorids.QUIET_PICTURE = /^(black_screen|white_screen)$/i;
omorids.zoomPictureUp = () => {
    if (typeof $gameScreen === "undefined" || !$gameScreen) return false;
    return $gameScreen._pictures.some((p) => p && p._name && p.opacity() > 0 &&
        !omorids.QUIET_PICTURE.test(p._name) && !omorids.CARD_PICTURE.test(p._name) &&
        !omorids.HUD_PICTURE.test(p._name) && !omorids.FEAR_PICTURE.test(p._name));
};
/** 4:3 ROOMS: FILL. One room at least the 4:3 view's size (20×15 tiles) whose walkable part spans
 *  18+ tiles: shown wide at a 1.5× zoom (omorids-zoom), 640×360 of the room. CATTAIL FIELD
 *  ENTRANCE (map 118, 24×20) was the player's example. Small rooms, maps of several rooms and
 *  rooms with a picture up (lighting, cutscene art) stay in the 4:3 box. */
omorids.mapCanFill = () => {
    if (omorids.option("omoridsRooms") !== 1) return false;
    const c = omorids.loadMap();
    if (!c || c.rooms || c.w < 20 || c.h < 15 || c.mainRoomW < 18) return false;
    return !omorids.zoomPictureUp() && !omorids.atmosphere();
};
/** Overlay scenes that keep the size they're opened from (see 1h): the world map (R1), and the
 *  hangman (L1) unless it is about to run its all-letters "crash" (it then closes the game and
 *  moves a sprite around by Graphics' size: left at 4:3 as before). */
omorids.keepsSize = (scene) => {
    if (typeof Scene_OmoriBlackLetterMap !== "undefined" && scene instanceof Scene_OmoriBlackLetterMap) return true;
    if (scene instanceof Scene_Menu) return true;
    if (typeof Scene_OmoriQuest !== "undefined" && scene instanceof Scene_OmoriQuest) return true;
    if (typeof Scene_OmoriBestiary !== "undefined" && scene instanceof Scene_OmoriBestiary) return true;
    if (typeof Scene_OmoMenuBase !== "undefined" && scene instanceof Scene_OmoMenuBase) return true;
    // Shops: wide over a wide map (player, 2026-12-05); its windows go by Graphics' size.
    if (typeof Scene_OmoriItemShop !== "undefined" && scene instanceof Scene_OmoriItemShop) return true;
    if (typeof Scene_OmoBlackLetterMenu !== "undefined" && scene instanceof Scene_OmoBlackLetterMenu) {
        return !(scene._collectionState === 1 && !scene._inert);
    }
    return false;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-widescreen",
    patch: () => {
        // Snapshot for the next scene's backdrop, taken now (the old scene, centre-cropped when
        // the size shrinks); nwcompat's own snapForBackground is skipped once after this.
        let skipSnap = false;
        // fromSnap: build the new backdrop from the old one (centred / centre-cropped), not from
        // the scene on screen. Used going back to the pause menu from a scene of another size.
        const setResolution = (w, h, fromSnap) => {
            const dx = (Graphics._width - w) / 2, dy = (Graphics._height - h) / 2;
            if ((Graphics._width > 640) !== (w > 640) && omorids.sideCurtain) {
                try { omorids.sideCurtain(w > 640); } catch (e) {}
            }
            SceneManager._screenWidth = w;
            SceneManager._screenHeight = h;
            SceneManager._boxWidth = w;
            SceneManager._boxHeight = h;
            if (window.Yanfly && Yanfly.Param) {
                Yanfly.Param.ScreenWidth = w;
                Yanfly.Param.ScreenHeight = h;
            }
            Graphics.width = w;
            Graphics.height = h;
            Graphics.boxWidth = w;
            Graphics.boxHeight = h;
            try { omorids.updateSidebars(); omorids.updateClock(); } catch (e) {}
            // nwcompat's menu backdrop (performance.js) is a render texture made once at boot
            // size: made anew at the new size (resizing it in place left it cut off).
            if (SceneManager._renderTexture) {
                const old = SceneManager._renderTexture;
                SceneManager._renderTexture = PIXI.RenderTexture.create({ width: w, height: h });
                SceneManager._backgroundSprite = new PIXI.Sprite(SceneManager._renderTexture);
                const scene = SceneManager._scene;
                if (scene && Graphics._renderer && dx > 0 && !fromSnap) {
                    try {
                        const m = new PIXI.Matrix();
                        m.translate(-dx, -dy);
                        Graphics._renderer.render(scene, { renderTexture: SceneManager._renderTexture, transform: m });
                        skipSnap = true;
                    } catch (e) {}
                } else if (Graphics._renderer) {
                    // Growing (the pause menu over a 4:3 room → the wide SAVE / LOAD screen), or
                    // fromSnap: the backdrop moves along, centred. Made empty, it showed black
                    // behind the menu after going back (player, 2026-12-23).
                    try {
                        const copy = new PIXI.Sprite(old);
                        copy.position.set(-dx, -dy);
                        Graphics._renderer.render(copy, { renderTexture: SceneManager._renderTexture });
                        if (fromSnap) skipSnap = true;
                    } catch (e) {}
                }
            }
        };
        omorids.setResolution = setResolution;

        // Loading lamp (img/system/Loading.png: 640×480 black, the lamp in its bottom-right corner,
        // drawn with "screen" blending so the black drops out). The game centres it, so wide it sat
        // at the 4:3 corner: drawn here at the real bottom-right instead (player, 2026-12-05). Same
        // fade-in as rpg_core's: after 20 frames, over 30.
        const paintUpper = Graphics._paintUpperCanvas;
        Graphics._paintUpperCanvas = function () {
            const img = this._loadingImage;
            if (!img || !img.width || (this._width <= img.width && this._height <= img.height)) return paintUpper.apply(this, arguments);
            this._clearUpperCanvas();
            if (this._loadingCount < 20) return;
            this._upperCanvas.style.mixBlendMode = "screen";
            const ctx = this._upperCanvas.getContext("2d");
            ctx.save();
            ctx.globalAlpha = ((this._loadingCount - 20) / 30).clamp(0, 1);
            ctx.drawImage(img, this._width - img.width, this._height - img.height);
            ctx.restore();
        };

        let snapWrapped = false;
        let menuSize = null;
        const changeScene = SceneManager.changeScene;
        SceneManager.changeScene = function () {
            if (!snapWrapped) {
                // Wrapped late: nwcompat replaces snapForBackground in its own onload patch.
                snapWrapped = true;
                const snap = SceneManager.snapForBackground;
                SceneManager.snapForBackground = function () {
                    if (skipSnap) { skipSnap = false; return; }
                    return snap.apply(this, arguments);
                };
            }
            const next = this.isSceneChanging() && !this.isCurrentSceneBusy() ? this._nextScene : null;
            if (next) {
                skipSnap = false;
                // The size the pause menu opened at over the map. Going back to the menu from a
                // scene of another size (OPTIONS → LOAD, wide over a 4:3 room) returns to it.
                const from = this._scene;
                if (from instanceof Scene_Map && omorids.keepsSize(next)) {
                    menuSize = [Graphics._width, Graphics._height];
                } else if (next instanceof Scene_Map) {
                    menuSize = null;
                } else if (menuSize && omorids.keepsSize(next) && from && !omorids.keepsSize(from) &&
                    (Graphics._width !== menuSize[0] || Graphics._height !== menuSize[1])) {
                    setResolution(menuSize[0], menuSize[1], true);
                }
                // Maps decide once their data is loaded (createDisplayObjects below).
                if (!(next instanceof Scene_Map) && !omorids.keepsSize(next)) {
                    const wide = omorids.wideWanted() && (next instanceof Scene_Battle || next instanceof Scene_Boot ||
                        // GALV_AnimatedSplashScreens (OMOCAT logo etc.): white fill at Graphics' size,
                        // images centred. Its class isn't global, so matched by name.
                        (next.constructor && next.constructor.name === "Scene_SplashScreens") ||
                        next instanceof Scene_OmoriTitleScreen || next instanceof Scene_OmoriFile ||
                        next instanceof Scene_Gameover);
                    const w = wide ? omorids.WIDE_W : 640, h = wide ? omorids.WIDE_H : 480;
                    if (Graphics._width !== w || Graphics._height !== h) setResolution(w, h);
                }
            }
            changeScene.apply(this, arguments);
            // The splash background is an 816×624 white picture (img/system/splashBg): white fill
            // behind it for the full width.
            const scene = next && this._scene === next ? next : null;
            if (scene && omorids.isWide() && scene.constructor && scene.constructor.name === "Scene_SplashScreens") {
                const fill = new Sprite(new Bitmap(Graphics._width, Graphics._height));
                fill.bitmap.fillAll("#ffffff");
                scene.addChildAt(fill, 0);
            }
        };

        // Boot: Scene_Boot is already running when this patch is applied, so changeScene above never
        // sized it and the dark loading screen (lamp bottom-right) stayed 4:3 (player, 2026-12-05).
        // While it's on screen the size follows the option each frame: the config loads during boot.
        const updateScene = SceneManager.updateScene;
        SceneManager.updateScene = function () {
            if (this._scene instanceof Scene_Boot) {
                const wide = omorids.wideWanted();
                const w = wide ? omorids.WIDE_W : 640, h = wide ? omorids.WIDE_H : 480;
                if (Graphics._width !== w || Graphics._height !== h) setResolution(w, h);
            }
            return updateScene.apply(this, arguments);
        };

        // GAME OVER wide (player, 2026-12-06). Background, GAME OVER text and OMORI place themselves
        // by Graphics' size; the RETRY? question (y 332) and its YES / NO (x boxWidth / 2.6 + i·100,
        // y 380) are 4:3 numbers: moved into the middle of the wide screen.
        const gameoverRetry = Scene_Gameover.prototype.createRetryWindows;
        Scene_Gameover.prototype.createRetryWindows = function () {
            gameoverRetry.apply(this, arguments);
            if (!omorids.isWide()) return;
            const o = omorids.wideOffset();
            if (this._retryQuestion) this._retryQuestion.y += o.y;
            (this._retryWindows || []).forEach((win, i) => {
                win.x = Math.floor(640 / 2.6) + i * 100 + o.x;
                win.y = 380 + o.y;
            });
        };

        // Full-screen (position 3) battle animations are drawn for 640×480 around the centre. Wide
        // (audit of all 45 such skills, 2026-12-06; player first saw AUBREY's HEADBUTT flash a
        // square beside her portrait), per sheet (omorids.animSheetKinds):
        //  - "portrait" cells (HEADBUTT's face wipe, HERO's CHARM/CAPTIVATE/MESMERIZE/SMILE/SNACK
        //    TIME, KEL's RALLY, foes' FIRE MAGIC, SWING MACE...) move out by the wide offset towards
        //    their corner, where the face boxes now are; the whole sheet, so a speech bubble next
        //    to HERO's box ("THINK FAST!") stays next to it;
        //  - "grid" pictures (OMORI's CALM DOWN/FOCUS/PERSIST/OVERCOME faces, FINAL ATTACK, VAPORS,
        //    SPIDER WEBS, BLAST MUSIC) scale up evenly to cover the wide screen, tiles stay joined
        //    (shifting them split the face down the middle);
        //  - the rest stays as drawn.
        // Real skills play these on the target (HEADBUTT: "animation 30: target", the foe's
        // layer), so this goes by the animation's cells, not by the layer.
        const updateCell = Sprite_Animation.prototype.updateCellSprite;
        Sprite_Animation.prototype.updateCellSprite = function (sprite, cell) {
            updateCell.apply(this, arguments);
            if (sprite._omoridsTwin) sprite._omoridsTwin.visible = false;
            const a = this._animation;
            if (!omorids.isWide() || !a || a.position !== 3 || !sprite.visible || !cell || cell[0] < 0) return;
            if (!(SceneManager._scene instanceof Scene_Battle)) return;
            const kinds = omorids.animSheetKinds(a);
            const kind = kinds[cell[0] < 100 ? 1 : 2];
            if (kind === "row") {
                const o = omorids.wideOffset();
                const dx = kinds.dx ? (this._mirror ? -kinds.dx : kinds.dx) : Math.sign(sprite.x) * Math.min(1, Math.abs(sprite.x) / 60);
                sprite.x += dx * o.x;
                sprite.y += kinds.dy * o.y;
            } else if (kind === "grid") {
                const k = Math.max(Graphics.width / 640, Graphics.height / 480);
                sprite.x *= k;
                sprite.y *= k;
                sprite.scale.x *= k;
                sprite.scale.y *= k;
            } else if (kind === "portrait" || kind === "near") {
                // Ease in over the middle 60 px, so nothing jumps where a cell crosses the centre;
                // "near" cells only move once 20-60 px off the middle row.
                const o = omorids.wideOffset();
                const ease = (v, from) => Math.min(1, Math.max(0, (Math.abs(v) - from) / 40));
                const gate = kind === "near" ? ease(sprite.y, 20) : 1;
                sprite.x += Math.sign(sprite.x) * Math.min(1, Math.abs(sprite.x) / 60) * gate * o.x;
                sprite.y += Math.sign(sprite.y) * Math.min(1, Math.abs(sprite.y) / 60) * gate * o.y;
                // A friend's skill plays on the foe, whose layer is under the face boxes: cells
                // meant for a box (HEADBUTT's cover: AUBREY's box goes dark while she's out, then
                // opens again) were hidden by the box. Drawn by a twin above the boxes instead
                // (player, 2026-12-06: "the box cover seems to be missing").
                // (Full-screen animations target a plain Sprite_Base: go by the layer, the battle
                // field in Spriteset_Battle, not by the target.)
                if (kind === "portrait" && omorids.inBattleField(this)) omorids.cellOnTop(sprite);
            }
        };

        omorids.inBattleField = (node) => {
            for (let p = node.parent; p; p = p.parent) if (p instanceof Spriteset_Battle) return true;
            return false;
        };
        // Twins of animation cells drawn above the face boxes (see updateCellSprite above).
        omorids.cellOnTop = (sprite) => {
            const scene = SceneManager._scene;
            if (!sprite.parent || !sprite._frame) return;
            if (!scene._omoridsAnimTop || scene._omoridsAnimTop.parent !== scene) {
                scene._omoridsAnimTop = new Sprite();
                scene.addChild(scene._omoridsAnimTop);
            }
            let t = sprite._omoridsTwin;
            if (!t) {
                t = sprite._omoridsTwin = new Sprite();
                t.anchor.set(0.5, 0.5);
            }
            if (t.parent !== scene._omoridsAnimTop) scene._omoridsAnimTop.addChild(t);
            t.bitmap = sprite.bitmap;
            const f = sprite._frame;
            t.setFrame(f.x, f.y, f.width, f.height);
            const g = sprite.parent.toGlobal(new PIXI.Point(sprite.x, sprite.y));
            t.position.set(g.x, g.y);
            t.scale.set(sprite.scale.x, sprite.scale.y);
            t.rotation = sprite.rotation;
            t.opacity = sprite.opacity;
            t.blendMode = sprite.blendMode;
            if (sprite._blendColor) t.setBlendColor(sprite._blendColor);
            if (sprite._colorTone) t.setColorTone(sprite._colorTone);
            t.visible = true;
            sprite.visible = false;
        };
        const animRemove = Sprite_Animation.prototype.remove;
        Sprite_Animation.prototype.remove = function () {
            (this._cellSprites || []).forEach((s) => {
                if (s._omoridsTwin && s._omoridsTwin.parent) s._omoridsTwin.parent.removeChild(s._omoridsTwin);
            });
            return animRemove.apply(this, arguments);
        };

        // Maps: the size is chosen once the map is set up, before its sprites and windows exist.
        const createDisplayObjects = Scene_Map.prototype.createDisplayObjects;
        Scene_Map.prototype.createDisplayObjects = function () {
            let wide = false;
            try { wide = omorids.mapWantsWide(); } catch (e) {}
            // Wide only for FILL: the zoom shows it at 1.5× (omorids-zoom).
            omorids.fillMap = false;
            try { omorids.fillMap = wide && !omorids.mapLetterboxed() && !omorids.mapCanBeWide(); } catch (e) {}
            const w = wide ? omorids.WIDE_W : 640, h = wide ? omorids.WIDE_H : 480;
            const oldW = Graphics._width, oldH = Graphics._height;
            if (oldW !== w || oldH !== h) {
                setResolution(w, h);
                // Nothing is drawn until this map starts, and the WebView keeps showing the last
                // frame (the wide save menu) squeezed into the new size: ~5 frames of a stretched
                // save screen when closing it into a 4:3 room (recorded on the Thor, 2026-12-20).
                // One black frame at the new size instead; the map fades in from black anyway.
                try { Graphics._renderer.render(omorids.blankStage || (omorids.blankStage = new PIXI.Container())); } catch (e) {}
            }
            // The camera was placed for omorids.cameraSize: by a transfer (performTransfer runs before
            // this, at the old scene's size) or by the map last built. Move it by half the difference
            // so the same spot stays in the middle. Only that size counts, not the scene before:
            // coming back from a 4:3 overlay to a wide map the camera hasn't moved, and shifting
            // it anyway walked the party off centre each time (player, 2026-12-05, R1 map).
            // With the camera on the player (Galv's camNorm, no scroll running) it is simply centred
            // on the player again: a camera held at the map's edge at the old size isn't centred, and
            // shifting it put the party 5 tiles off to the side (FOREST ALCOVES after a wide map,
            // player 2026-12-05). Event cameras (camera target, map scroll) still get the shift.
            const cam = omorids.cameraSize || [oldW, oldH];
            if (cam[0] !== w || cam[1] !== h) {
                try {
                    if ($gameMap.camNorm !== false && !$gameMap.isScrolling() && !$gameMap._scrollTarget) {
                        $gamePlayer.center($gamePlayer._realX, $gamePlayer._realY);
                    } else {
                        $gameMap.setDisplayPos($gameMap.displayX() - (w - cam[0]) / 2 / $gameMap.tileWidth(),
                            $gameMap.displayY() - (h - cam[1]) / 2 / $gameMap.tileHeight());
                    }
                } catch (e) {}
            }
            omorids.cameraSize = [w, h];
            this._omoridsWideSince = 0;
            return createDisplayObjects.apply(this, arguments);
        };
        const performTransfer = Game_Player.prototype.performTransfer;
        Game_Player.prototype.performTransfer = function () {
            const moving = this.isTransferring();
            performTransfer.apply(this, arguments);
            if (moving) omorids.cameraSize = [Graphics._width, Graphics._height];
        };

        // Overlay scenes kept wide (keepsSize): built as at 640×480 (their windows place themselves
        // by Graphics' size; only the backing fields change, so nothing is resized), then moved to
        // the middle, the blurred game behind them.
        const as640 = (fn) => {
            const w = Graphics._width, h = Graphics._height, bw = Graphics._boxWidth, bh = Graphics._boxHeight;
            Graphics._width = 640; Graphics._height = 480;
            Graphics._boxWidth = 640; Graphics._boxHeight = 480;
            try { return fn(); } finally {
                Graphics._width = w; Graphics._height = h;
                Graphics._boxWidth = bw; Graphics._boxHeight = bh;
            }
        };
        // Pause menu and its pages, kept wide: everything but the blurred backdrop goes into a box
        // at the 640×480 area's offset, and the scene sees a 640×480 screen whenever it runs
        // (create, start, update, stop, terminate): its windows slide in and out by Graphics' size,
        // and the pages take the command / party windows over from the menu.
        const boxScene = (C) => {
            if (!C) return;
            const P = C.prototype;
            const create = P.create;
            P.create = function () {
                if (!omorids.isWide()) return create.apply(this, arguments);
                this._omoridsBoxed = true;
                as640(() => create.apply(this, arguments));
                const o = omorids.wideOffset();
                const box = new Sprite();
                box.x = o.x; box.y = o.y;
                const addRoot = Stage.prototype.addChild, removeRoot = Stage.prototype.removeChild;
                // The window layer clips its windows to its own rect in screen space, so it isn't
                // boxed but moved (OPTIONS was cut off at x 640 inside the box).
                let at = -1;
                for (const c of this.children.slice()) {
                    if (c === this._backgroundSprite || c instanceof ScreenSprite) continue;
                    if (c instanceof WindowLayer) { c.move(c.x + o.x, c.y + o.y, c._width || 640, c._height || 480); continue; }
                    if (at < 0) at = this.children.indexOf(c);
                    box.addChild(c);
                }
                Stage.prototype.addChildAt.call(this, box, at < 0 ? this.children.length : Math.min(at, this.children.length));
                // Clipped to 640×480: the game keeps a few bits just off screen (a cursor mark at
                // the bottom left showed). A mask stays hidden while it is set (never unset here).
                const clip = new PIXI.Graphics();
                clip.beginFill(0xffffff);
                clip.drawRect(o.x, o.y, 640, 480);
                clip.endFill();
                addRoot.call(this, clip);
                box.mask = clip;
                this._omoridsBox = box;
                // A few game windows ask their parent (= the scene, before boxing) for things:
                // POCKET's USE / TOSS box calls this.parent.canUse (crash on any item in a wide
                // menu, player, 2026-12-05: FOE FACTS!), the photo album this.parent.hasComment /
                // _legendWindow. Scan of every this.parent.X in Window_/Sprite_ code: only these.
                for (const n of ["canUse", "hasComment", "_legendWindow"]) {
                    if (n in box) continue;
                    Object.defineProperty(box, n, {
                        configurable: true,
                        get: () => (typeof this[n] === "function" ? this[n].bind(this) : this[n]),
                    });
                }
                // Later additions (a page's windows, the transferred party window) go in the box too.
                this.addChild = (c) => (c === this._backgroundSprite || c instanceof ScreenSprite ? addRoot.call(this, c) : box.addChild(c));
                this.addChildAt = (c, i) => (c === this._backgroundSprite || c instanceof ScreenSprite
                    ? Stage.prototype.addChildAt.call(this, c, i) : box.addChildAt(c, Math.max(0, Math.min(i, box.children.length))));
                this.removeChild = (c) => (c && c.parent === box ? box.removeChild(c) : removeRoot.call(this, c));
            };
            for (const k of ["start", "update", "stop", "terminate"]) {
                const fn = P[k];
                if (!fn) continue;
                P[k] = function () {
                    return this._omoridsBoxed ? as640(() => fn.apply(this, arguments)) : fn.apply(this, arguments);
                };
            }
        };
        boxScene(Scene_Menu);
        // MARI's advice (quest log): boxed like the pause menu (player, 2026-12-05).
        if (typeof Scene_OmoriQuest === "function") boxScene(Scene_OmoriQuest);
        for (const n of ["Scene_OmoMenuItem", "Scene_OmoMenuSkill", "Scene_OmoMenuEquip", "Scene_OmoMenuOptions"]) {
            if (typeof window[n] === "function") boxScene(window[n]);
        }
        // FOE FACTS! (from POCKET or the 2nd screen) boxed too: at 4:3 it left POCKET 4:3 after it
        // and the map stretched back on closing (2026-12-05). It has no background of its own (its
        // windows cover 640×480), so the screen it came from shows around it, blurred like the R1 map.
        if (typeof Scene_OmoriBestiary === "function") {
            boxScene(Scene_OmoriBestiary);
            const beCreate = Scene_OmoriBestiary.prototype.create;
            Scene_OmoriBestiary.prototype.create = function () {
                beCreate.apply(this, arguments);
                if (!this._omoridsBoxed) return;
                // No clip: the foe page clips its picture with its own rectangle mask, and nested in
                // the box's mask that clip stayed on, so the name and list windows drawn after it
                // were cut away (only the left page showed). The windows fill 640×480 exactly.
                const clip = this._omoridsBox.mask;
                this._omoridsBox.mask = null;
                if (clip) { clip.renderable = false; clip.visible = false; }
                if (!SceneManager._backgroundSprite) return;
                const blur = new PIXI.filters.BlurFilter();
                blur.blur = 1;
                blur.padding = 0;
                this._omoridsBackdrop = SceneManager._backgroundSprite;
                this._omoridsBackdrop.filters = [blur];
                Stage.prototype.addChildAt.call(this, this._omoridsBackdrop, 0);
            };
        }
        if (typeof Scene_OmoBlackLetterMenu !== "undefined") {
            const hmCreate = Scene_OmoBlackLetterMenu.prototype.create;
            Scene_OmoBlackLetterMenu.prototype.create = function () {
                if (!omorids.isWide()) return hmCreate.apply(this, arguments);
                as640(() => hmCreate.apply(this, arguments));
                const o = omorids.wideOffset();
                if (this._windowContainer) { this._windowContainer.x = o.x; this._windowContainer.y = o.y; }
            };
        }
        if (typeof Scene_OmoriBlackLetterMap !== "undefined") {
            const wmCreate = Scene_OmoriBlackLetterMap.prototype.create;
            Scene_OmoriBlackLetterMap.prototype.create = function () {
                if (!omorids.isWide()) return wmCreate.apply(this, arguments);
                as640(() => wmCreate.apply(this, arguments));
                const o = omorids.wideOffset();
                if (SceneManager._backgroundSprite) {
                    const blur = new PIXI.filters.BlurFilter();
                    blur.blur = 1;
                    blur.padding = 0;
                    this._omoridsBackdrop = SceneManager._backgroundSprite;
                    this._omoridsBackdrop.filters = [blur];
                    this.addChildAt(this._omoridsBackdrop, 0);
                }
                if (this._mapSprite) { this._mapSprite.x = o.x; this._mapSprite.y = o.y; }
                // A frame like the hangman's windows (the game's window skin, background off) around
                // the painting, so it doesn't float on the blurred game (player, 2026-12-05).
                const frame = new Window_Base(o.x, o.y, 640, 480);
                frame.backOpacity = 0;
                this.addChild(frame);
            };
        }
        // The key that opens them closes them too (player, 2026-12-05): R1 ('pagedown') the world
        // map, L1 ('pageup') the hangman. Same conditions as their own cancel; on the hangman L1
        // used to page its letter list up (R1 still pages down).
        if (typeof Scene_OmoriBlackLetterMap !== "undefined") {
            const wmUpdate = Scene_OmoriBlackLetterMap.prototype.update;
            Scene_OmoriBlackLetterMap.prototype.update = function () {
                if (Input.isTriggered("pagedown") && !this.isBusy()) {
                    this.popScene();
                    Input.clear();
                    return Scene_Base.prototype.update.call(this);
                }
                return wmUpdate.apply(this, arguments);
            };
        }
        if (typeof Scene_OmoBlackLetterMenu !== "undefined") {
            const hmUpdate = Scene_OmoBlackLetterMenu.prototype.update;
            Scene_OmoBlackLetterMenu.prototype.update = function () {
                const failing = !this._inert && this._collectionState === 1;
                if (!this._crashing && !failing && Input.isTriggered("pageup") && !this.isBusy()) {
                    SceneManager.pop();
                    Input.clear();
                    TouchInput.clear();
                }
                return hmUpdate.apply(this, arguments);
            };
        }
        if (typeof Sprite_OmoBlackLetterMap !== "undefined") {
            // The overlays and the counter are made later (image load listeners), by Graphics' size.
            const overlays = Sprite_OmoBlackLetterMap.prototype.createOverlaySprites;
            Sprite_OmoBlackLetterMap.prototype.createOverlaySprites = function () {
                return omorids.isWide() ? as640(() => overlays.apply(this, arguments)) : overlays.apply(this, arguments);
            };
            const counter = Sprite_OmoBlackLetterMap.prototype.createTextCounterSprite;
            Sprite_OmoBlackLetterMap.prototype.createTextCounterSprite = function () {
                return omorids.isWide() ? as640(() => counter.apply(this, arguments)) : counter.apply(this, arguments);
            };
        }

        // On a map, follow changes (a scene picture comes up or goes, the option changed): rebuild
        // the map at the other size. To 4:3 at once; back to wide after 1 s of wanting it.
        const mapUpdate = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            mapUpdate.apply(this, arguments);
            if (Graphics.frameCount % 10 !== 0 || !this.isActive() || this.isBusy()) return;
            if (SceneManager.isSceneChanging() || $gamePlayer.isTransferring() || $gameMessage.isBusy()) return;
            let want = false;
            try { want = omorids.mapWantsWide(); } catch (e) { return; }
            if (want === omorids.isWide()) { this._omoridsWideSince = 0; return; }
            if (want) {
                if (!this._omoridsWideSince) { this._omoridsWideSince = Graphics.frameCount; return; }
                if (Graphics.frameCount - this._omoridsWideSince < 60) return;
            }
            omorids.rebuildingMap = true;
            SceneManager.goto(Scene_Map);
        };
        // That rebuild skips the map's transfer fade (Scene_Map.stop fades out when the next
        // scene is a map).
        const mapStop = Scene_Map.prototype.stop;
        Scene_Map.prototype.stop = function () {
            if (omorids.rebuildingMap) {
                omorids.rebuildingMap = false;
                return Scene_Base.prototype.stop.call(this);
            }
            return mapStop.apply(this, arguments);
        };

        // Letterbox for the night scene (see mapLetterboxed): black bars over the 30 px above and
        // below the 640×480 view, over the map and its characters, under windows.
        const spritesetUpdate = Spriteset_Map.prototype.update;
        Spriteset_Map.prototype.update = function () {
            spritesetUpdate.apply(this, arguments);
            omorids.updatePictureFrame(this);
            const on = omorids.isWide() && omorids.mapLetterboxed();
            if (!on && !this._omoridsLetterbox) return;
            if (!this._omoridsLetterbox) {
                const at = this._baseSprite ? this.children.indexOf(this._baseSprite) + 1 : 0;
                this._omoridsLetterbox = new PIXI.Graphics();
                this._omoridsLetterbox._sides = null;
                this.addChildAt(this._omoridsLetterbox, Math.max(0, at));
            }
            const g = this._omoridsLetterbox;
            g.visible = on;
            if (!on) return;
            // While a full-screen scene picture is up, bars at the sides too, and the whole frame goes
            // over the pictures: outside 640×480 is black, as in 4:3 (the night door scene's picture
            // reaches below the bottom edge; player, 2026-12-05). Otherwise only top and bottom, under
            // the pictures (lighting layers stretch over the full width).
            let sides = g._sides;
            if (sides === null || Graphics.frameCount % 5 === 0) sides = omorids.scenePictureUp() || omorids.sceneVideoUp(this);
            if (sides === g._sides) return;
            g._sides = sides;
            this.removeChild(g);
            const anchor = sides ? this._pictureContainer : this._baseSprite;
            const at = anchor ? this.children.indexOf(anchor) + 1 : (sides ? this.children.length : 0);
            this.addChildAt(g, Math.max(0, Math.min(at, this.children.length)));
            const W = Graphics._width, H = Graphics._height, padY = (H - 480) / 2, padX = (W - 640) / 2;
            g.clear();
            g.beginFill(0x000000);
            g.drawRect(0, 0, W, padY);
            g.drawRect(0, H - padY, W, padY);
            if (sides) {
                g.drawRect(0, padY, padX, 480);
                g.drawRect(W - padX, padY, padX, 480);
            }
            g.endFill();
        };

        // Scene picture on a wide open map (night maps have their black frame above): the map
        // around the 640×480 picture dimmed to 40% brightness, and a frame in the game's window skin
        // (background off) round the picture, like the R1 map (player's pick, 2026-12-05, the
        // floating mirror in FOREST PLAYGROUND). Over the pictures, under the screen fades.
        // Cutscene videos (ysp.VideoPlayer: a sprite at 0,0 in the spriteset's _videosContainer, at
        // the video's own 640×480 size) sat in the left 640 px of a wide map: moved to the middle
        // and framed like a scene picture.
        omorids.sceneVideoUp = (ss) => {
            const vc = ss && ss._videosContainer;
            return !!vc && vc.children.some((v) => v.visible && v.width >= 600 && v.height >= 400);
        };
        omorids.updatePictureFrame = (ss) => {
            if (ss._videosContainer) {
                const o = omorids.isWide() ? omorids.wideOffset() : { x: 0, y: 0 };
                ss._videosContainer.x = o.x;
                ss._videosContainer.y = o.y;
            }
            if (ss._omoridsPicUp === undefined || Graphics.frameCount % 5 === 0) ss._omoridsPicUp = omorids.scenePictureUp() || omorids.sceneVideoUp(ss);
            const on = omorids.isWide() && !omorids.mapLetterboxed() && ss._omoridsPicUp;
            let c = ss._omoridsPicFrame;
            // Pictures clipped to the frame meanwhile: a sprite sheet picture (more frames to its
            // right) or any other art past 640×480 doesn't show beside it.
            const pics = ss._pictureContainer;
            if (!on) {
                if (c) c.visible = false;
                if (pics && pics.mask && pics.mask === ss._omoridsPicMask) pics.mask = null;
                // PIXI makes a mask renderable again when it's unset: a white 640×480 box over the
                // map after the floating mirror (player, 2026-12-05, 0.5.8). Kept hidden.
                if (ss._omoridsPicMask) ss._omoridsPicMask.renderable = false;
                return;
            }
            if (pics && !ss._omoridsPicMask) {
                const o = omorids.wideOffset();
                const m = new PIXI.Graphics();
                m.beginFill(0xffffff);
                m.drawRect(o.x, o.y, 640, 480);
                m.endFill();
                m.renderable = false;
                ss._omoridsPicMask = m;
                ss.addChild(m);
            }
            if (pics && !pics.mask) pics.mask = ss._omoridsPicMask;
            if (!c) {
                const W = Graphics._width, H = Graphics._height, o = omorids.wideOffset();
                c = new PIXI.Container();
                const dim = new PIXI.Graphics();
                dim.beginFill(0x000000, 1);
                dim.drawRect(0, 0, W, o.y);
                dim.drawRect(0, o.y + 480, W, H - o.y - 480);
                dim.drawRect(0, o.y, o.x, 480);
                dim.drawRect(o.x + 640, o.y, W - o.x - 640, 480);
                dim.endFill();
                c.addChild(dim);
                const frame = new Window_Base(o.x, o.y, 640, 480);
                frame.backOpacity = 0;
                c.addChild(frame);
                c._omoridsDim = dim;
                c._omoridsFrame = frame;
                ss._omoridsPicFrame = c;
            }
            // Telescope / binoculars: a black mask with a round hole. Its black is extended over the
            // whole screen instead of a frame round a dimmed map (player, 2026-12-06).
            let maskOp = 0;
            for (const p of $gameScreen._pictures) {
                if (p && p._name && omorids.MASK_PICTURE.test(p._name)) maskOp = Math.max(maskOp, p.opacity() / 255);
            }
            c._omoridsDim.alpha = Math.max(0.6, maskOp);
            c._omoridsFrame.visible = maskOp === 0;
            const at = ss._pictureContainer ? ss.children.indexOf(ss._pictureContainer) + 1 : ss.children.length;
            if (ss.children.indexOf(c) !== at) {
                if (c.parent) c.parent.removeChild(c);
                const i = ss._pictureContainer ? ss.children.indexOf(ss._pictureContainer) + 1 : ss.children.length;
                ss.addChildAt(c, Math.max(0, Math.min(i, ss.children.length)));
            }
            c.visible = true;
        };

        // Pictures on a wide map / battle: the game's 640×480 coordinates, shifted to the centre;
        // full-screen layers (lighting, overlays, transitions) stretched over the whole screen.
        const updatePosition = Sprite_Picture.prototype.updatePosition;
        Sprite_Picture.prototype.updatePosition = function () {
            updatePosition.apply(this, arguments);
            const pic = this.picture();
            // Pictures pinned to the map (pinPictureToMap, e.g. the night house's
            // dark_road_path_gradient) are drawn at map coordinates (Omori BASE: x − displayX · 48):
            // already right at any size.
            if (!pic || !omorids.isWide() || pic._pinnedToMap) { this._omoridsStretch = false; return; }
            this._omoridsStretch = omorids.LAYER_PICTURE.test(pic._name) && omorids.isFullScreenPicture(pic);
            if (this._omoridsStretch) {
                this.x = pic.x() * Graphics._width / 640;
                this.y = pic.y() * Graphics._height / 480;
            } else if (omorids.HUD_PICTURE.test(pic._name)) {
                // Counters in a corner of the screen keep that corner (player, 2026-12-06: the
                // JUNKYARD key counter sat 160 px in from the right edge).
                const off = omorids.wideOffset();
                this.x += pic.x() >= 320 ? off.x * 2 : 0;
                this.y += pic.y() >= 240 ? off.y * 2 : 0;
            } else {
                const off = omorids.wideOffset();
                this.x += off.x;
                this.y += off.y;
            }
        };
        const updateScale = Sprite_Picture.prototype.updateScale;
        Sprite_Picture.prototype.updateScale = function () {
            updateScale.apply(this, arguments);
            const pic = this.picture();
            if (pic && omorids.isWide() && !this._omoridsStretch && omorids.FEAR_PICTURE.test(pic._name || "")) {
                // Even scale round the picture's own centre (origin 1; the spider legs: 666×666 at
                // 320,210), so it keeps its shape and still reaches past the sides.
                const k = Math.max(Graphics._width / 640, Graphics._height / 480);
                this.scale.x *= k;
                this.scale.y *= k;
                if (pic.origin() === 0) {
                    const [w, h] = omorids.pictureDrawnSize(pic);
                    this.x -= w * (k - 1) / 2;
                    this.y -= h * (k - 1) / 2;
                }
                return;
            }
            if (!this._omoridsStretch || !omorids.isWide()) return;
            this.scale.x *= Graphics._width / 640;
            this.scale.y *= Graphics._height / 480;
        };

        // Title: the logo (x 167) moves to the middle, the A/B hints to the right corner (their
        // bitmap is boxWidth / 2.8 wide, text drawn from its left). OPTIONS, DEEDS and the quit
        // prompt stay 640 wide in the middle: the option windows are Graphics.width - 20 wide,
        // so on a wide title they report 620 instead, and their container moves along.
        const titleWide = () => SceneManager._scene instanceof Scene_OmoriTitleScreen && omorids.isWide();
        for (const name of ["Window_OmoMenuOptionsCategory", "Window_OmoMenuOptionsGeneral", "Window_OmoMenuOptionsAudio",
            "Window_OmoMenuOptionsControls", "Window_OmoMenuOptionsSystem", "Window_OmoMenuOptionsHelp"]) {
            const P = window[name] && window[name].prototype;
            if (!P || !P.hasOwnProperty("windowWidth")) continue;
            const windowWidth = P.windowWidth;
            P.windowWidth = function () {
                return titleWide() ? 620 : windowWidth.apply(this, arguments);
            };
        }
        const titleCreate = Scene_OmoriTitleScreen.prototype.create;
        Scene_OmoriTitleScreen.prototype.create = function () {
            titleCreate.apply(this, arguments);
            const dx = (Graphics._width - 640) / 2;
            if (dx <= 0) return;
            if (this._titleTextContainerSprite) this._titleTextContainerSprite.x += dx;
            if (this._commandHints) this._commandHints.x = Graphics._width - Math.ceil(640 / 2.8);
            if (this._optionsWindowsContainer) this._optionsWindowsContainer.x += dx;
            if (this._achPanel) this._achPanel.x = dx;
        };

        // Save / load: the command box (x 42) and the file list move to the middle; the list
        // shows more files on the taller screen (it scrolls by Graphics' height). The prompt and
        // "saving..." boxes centre themselves.
        const fileCreate = Scene_OmoriFile.prototype.create;
        Scene_OmoriFile.prototype.create = function () {
            fileCreate.apply(this, arguments);
            const dx = (Graphics._width - 640) / 2;
            if (dx <= 0) return;
            if (this._commandWindow) this._commandWindow.x += dx;
            for (const w of this._fileWindows || []) w.x += dx;
        };

        // Battle: the game centres these for 640 (x 140, 360 wide); move them to the middle.
        const battleCreate = Scene_Battle.prototype.create;
        Scene_Battle.prototype.create = function () {
            battleCreate.apply(this, arguments);
            const dx = (Graphics._width - 640) / 2;
            if (dx <= 0) return;
            for (const k of ["_logWindow", "_partyCommandWindow", "_actorCommandWindow", "_helpWindow", "_skillWindow", "_itemWindow", "_snatchWindow", "_stressBar"]) {
                const o = this[k];
                if (o && o.x === 140) o.x += dx;
            }
            if (this._lowHpOverlay) {
                this._lowHpOverlay.scale.x = Graphics._width / 640;
                this._lowHpOverlay.scale.y = Graphics._height / 480;
            }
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
        // Wrapping 20 → 1 (or 1 → 20) scrolled the whole list 28 px a frame (updatePlacement):
        // jump straight to where that scrolling ends.
        const updateCursor = Scene_OmoriFile.prototype.updateSaveIndexCursor;
        Scene_OmoriFile.prototype.updateSaveIndexCursor = function () {
            // Also the jump to the latest slot when the list opens (a slow scroll down to slot 15).
            // Backing out of the list sets _saveIndex to -1 (no slot): no jump then, and the next
            // time the list opens counts as a jump again (0.5.13–0.5.25 crashed here: isOutOfBounds
            // reads the window of slot -1; player, 2026-12-05, after saving and going back).
            if (!(this._saveIndex >= 0) || !this._fileWindows || !this._fileWindows[this._saveIndex]) {
                this._omoridsIndex = undefined;
                return updateCursor.apply(this, arguments);
            }
            const prev = this._omoridsIndex;
            const wrapped = prev === undefined || Math.abs(this._saveIndex - prev) > 1;
            this._omoridsIndex = this._saveIndex;
            updateCursor.apply(this, arguments);
            if (!wrapped) return;
            for (let n = 0; n < 400; n++) {
                const step = this.isOutOfBounds();
                if (!step) break;
                for (const win of this._fileWindows) win.y += step;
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

// Row in img/system/statelist (the hand-drawn emotion label, 24 px rows): same rule as the
// game's Game_Actor.statusListIndex (Omori BASE.js), applied to enemies too.
omorids.labelIndex = (b) => {
    if (b.statusListIndex) return b.statusListIndex();
    const state = b.states()[0];
    if (!state) return 0;
    const v = state.meta["World_" + SceneManager.currentWorldIndex() + "_StateListIndex"] || state.meta.StateListIndex;
    return v ? Number(v) : 0;
};

// The enemy's battle sprite as the game draws it (YED_SideviewBattler): sheet path, frame
// size, the current motion row (OMORI sheets have a row per emotion) and frame count.
omorids.enemyArt = (e) => {
    const set = SceneManager._scene && SceneManager._scene._spriteset;
    const sprite = set && set._enemySprites && set._enemySprites.find((s) => s._battler === e);
    const main = sprite && sprite._mainSprite;
    const bmp = main && main.bitmap;
    if (!bmp || !bmp._url || !main._frame || main._frame.width <= 0) return null;
    const f = main._frame;
    const sizes = sprite.frameSizes ? sprite.frameSizes() : [f.width, f.height];
    const w = sizes[0], h = sizes[1];
    let frames = 1;
    const note = e.enemy().note.match(/<Sideview Battler Frames:\s*(\d+)>/i);
    if (note) frames = Number(note[1]);
    return {
        sheet: decodeURIComponent(bmp._url).replace(/\.(png|rpgmvp)$/i, ""),
        w: w, h: h,
        row: Math.round(f.y / h),
        frames: Math.max(1, Math.min(frames, Math.floor(bmp.width / w) || 1)),
    };
};

// The game's energy bar (Omori Battle System Sprite_StressBar), only while the game shows it:
// Scene_Battle.createStressBar hides it with switch 41 or in worlds 2/5/6, so we follow the
// sprite's own `visible`. Background = StressBar_<world> at the sprite's current frame (the
// game picks the row by energy); EKG line = energy_dw_line (world 1) or
// energy_stress_ekg_line, 28 px rows, row = the sprite's current _ekgRow.
omorids.energyBar = () => {
    const s = SceneManager._scene;
    const bar = s && s._stressBar;
    if (!bar || !bar.visible || !bar._background || !bar._background._frame) return null;
    const f = bar._background._frame;
    if (!(f.width > 0 && f.height > 0)) return null;
    const v = $gameVariables.value(22);
    return {
        bg: "img/system/" + (v === 3 || v === 4 ? "StressBar_BlackSpace" : "StressBar_DreamWorld"),
        frame: [f.x, f.y, f.width, f.height],
        line: "img/system/" + (v === 1 ? "energy_dw_line" : "energy_stress_ekg_line"),
        row: bar._ekgRow || 0,
    };
};

// The acting member's ATTACK skill: the first "skill" entry of the actor's
// <BattleCommandsList> (OMORI 21, AUBREY 64, KEL 103, HERO 143). attackSkillId() is
// always 1 ("PLAY") in OMORI, so it can't be used.
omorids.attackSkillOf = (a) => {
    const list = a.battleCommandsList ? a.battleCommandsList() : [];
    const entry = list.find((o) => o && o.type === "skill");
    return entry ? $dataSkills[entry.id] : null;
};

// What the acting member can do this turn: equipped skills with their JUICE cost, and the
// follow-ups of their ATTACK skill: the same list and the same "can use" rule as the game's
// follow-up bubbles (Window_OmoriBattleActorStatus.setupACSBubbles: learned + canUse, which
// checks the energy cost in battle; checked live: 3 for the follow-ups, 10 for RELEASE
// ENERGY). Names lose the "CHECK" / "(2)" suffix of the data.
// Skills stay hidden until HERO has explained them (player, 2026-12-03): that happens right
// after the YE OLD SPROUT MOLE fight, in map 96 "PATH TO BASIL (II)" event 3 "BOSS FIGHT",
// which turns its self switch B on after the second battle (troop 545) and then plays
// basils_path.message_152–154 ("...we'll also learn SKILLS"). Found by scanning all 517 maps.
omorids.skillsExplained = () => !!$gameSelfSwitches.value([96, 3, "B"]);

omorids.turnInfo = (a) => {
    if (!a) return null;
    const skills = !omorids.skillsExplained() ? [] : (a._equippedSkills || [])
        .filter((id) => id > 0 && $dataSkills[id])
        .map((id) => {
            const s = $dataSkills[id];
            return { name: s.name.trim(), cost: a.skillMpCost(s), ok: a.canUse(s) };
        });
    // Follow-ups stay hidden while the game hides its ENERGY bar (switch 41, e.g. the YE OLD
    // SPROUT MOLE fight, troop 544): HERO introduces the bar and the follow-ups together in the
    // next battle (troop 545, xx_battle_text message_306–317). Player report, 2026-12-03.
    const attack = omorids.energyBar() ? omorids.attackSkillOf(a) : null;
    const chain = (attack && attack.meta.chainSkillList) || {};
    const followUps = Object.keys(chain)
        .filter((dir) => a.isLearnedSkill(chain[dir]))
        .map((dir) => {
            const s = $dataSkills[chain[dir]];
            return {
                dir: dir,
                name: s.name.replace(/\s+CHECK\s*$/i, "").replace(/\s*\(\d\)\s*$/, "").trim(),
                cost: Number(s.meta.EnergyCost) || 0,
                ready: a.canUse(s),
            };
        });
    return { skills: skills, followUps: followUps };
};

// Predicted turn order, fastest first. The game sorts once every command is in
// (BattleManager.makeActionOrders: speed = the slowest of the battler's actions; action
// speed = agi + skill speed [+ attack speed]). A battler with an action already picked
// (enemies pick at the start of the turn, friends as you choose) uses that action's speed,
// others their agi.
omorids.turnOrder = (party, enemies) => {
    const speedOf = (b) => {
        const acts = (b._actions || []).filter((x) => x && x.item());
        return acts.length ? Math.min.apply(null, acts.map((x) => x.speed())) : b.agi;
    };
    const list = party.filter((a) => a.isAlive()).map((a) => ({ kind: "actor", id: a.actorId(), speed: speedOf(a) }))
        .concat(enemies.map((e) => ({ kind: "enemy", id: e.index(), speed: speedOf(e) })));
    return list.sort((x, y) => y.speed - x.speed);
};

// The victory text (party was victorious, EXP, CLAMS, items found), which the game writes into
// its battle log window at the top of the screen, one line per A press. While the victory
// runs, the log window is hidden up top (patch "omorids-victory") and the 2nd screen shows the
// lines in its centre instead (player's ask, 2026-12-03). Escape codes (\. \| \C[n]) removed.
omorids.victoryLines = () => {
    if (!BattleManager._victoryPhase) return null;
    const w = BattleManager._logWindow;
    const lines = (w && w._lines) || [];
    // Through the game's own converter first (\G → the currency word, \V[n], \N[n]…; the
    // player saw "you got 50\G", 2026-12-05), then the leftovers stripped, colours dropped.
    return lines.map((l) => {
        const s = String(l).replace(/\\[.|!><^{}$]/g, "");
        return omorids.cleanText(s, false).replace(/\u0002(#[0-9a-f]{6})?|\u0003/gi, "").trim();
    }).filter((l) => l);
};

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-victory",
    patch: () => {
        const update = Window_BattleLog.prototype.update;
        Window_BattleLog.prototype.update = function () {
            update.apply(this, arguments);
            // Input (waitForInput) doesn't depend on the window being visible. Only undo what
            // this patch hid, so the game's own hiding is left alone.
            if (BattleManager._victoryPhase) {
                if (this.visible) { this._omoridsHid = true; this.visible = false; }
            } else if (this._omoridsHid) {
                this._omoridsHid = false;
                this.visible = true;
            }
        };
    },
});

omorids.battleState = () => {
    if (!$gameParty.inBattle()) return null;
    const party = $gameParty.battleMembers();
    // Only enemies the player can see; no HP (the game doesn't show it either).
    const enemies = $gameTroop.members().filter((e) => e.isAppeared() && e.isAlive());
    const acting = BattleManager.actor ? BattleManager.actor() : null;
    return {
        turn: omorids.turnInfo(acting),
        order: omorids.turnOrder(party, enemies),
        victory: omorids.victoryLines(),
        // Item 136 "EMOTION CHART" (HERO's drawing): the CHART tab exists only once owned.
        emotionChart: !!$dataItems[136] && $gameParty.hasItem($dataItems[136]),
        commands: omorids.commandState(),
        back: omorids.backState(),
        target: omorids.targetState(),
        list: omorids.listState(),
        chain: omorids.chainState(),
        energy: $gameParty.stressEnergyCount || 0,
        energyBar: omorids.energyBar(),
        actingActorId: acting ? acting.actorId() : 0,
        party: party.map((a) => ({
            actorId: a.actorId(),
            name: a.name(),
            dead: a.isDead(),
            emotion: omorids.emotionOf(a),
            face: omorids.face(a),
            label: omorids.labelIndex(a),
            back: a.statusBackIndex ? a.statusBackIndex() : 0,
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
            label: omorids.labelIndex(e),
            art: omorids.enemyArt(e),
            rates: omorids.rates(e),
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
omorids.mapCache = { id: 0, w: 0, h: 0, passable: null, seen: null, dirty: false, lastPush: 0, rooms: null, roomBoxes: [], room: -1 };

/**
 * True while the map data can be trusted to belong to $gameMap.mapId(). During a transfer
 * Scene_Map has already loaded the NEW $dataMap while mapId() still names the old map, so
 * width/height/passability are the new map's: reading then wrote a blank fog grid of the new
 * size over the old map's entry (player, 2026-12-04: "maps reset between days").
 */
omorids.mapReady = () =>
    SceneManager._scene instanceof Scene_Map && !$gamePlayer.isTransferring() &&
    DataManager.isMapLoaded() && !!$dataMap;

omorids.loadMap = () => {
    const c = omorids.mapCache;
    const id = $gameMap.mapId();
    if (!omorids.mapReady()) return c.id === id ? c : null;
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
    omorids.updateFull(c);
    omorids.findRooms(c);
    c.room = -1;
    c.passY = undefined; // walkable y range, for the stairs depth (3o)
    c.dirty = true;
    return c;
};

// Rooms: some maps put every room of a building side by side in empty space (PLAYER'S HOME
// (NIGHT), map 78: 8 rooms on 90x80). Walkable tiles within ROOM_GAP of each other form one
// room; a map with 2+ rooms shows only the room the player is in (player, 2026-12-04). Open
// maps checked live come out as one room (FOREST PLAYGROUND, PATH TO BASIL I/II, ORANGE OASIS,
// PYREFLY FOREST/II, SWEETHEART DUNGEON 1, LOST LIBRARY 1, ABANDONED HOUSE INTERIOR).
omorids.ROOM_GAP = 3;
omorids.ROOM_MARGIN = 2;
omorids.ROOM_MIN = 20;
omorids.ROOM_SIDE = 4;
omorids.findRooms = (c) => {
    const w = c.w, h = c.h, R = omorids.ROOM_GAP;
    const lab = new Int16Array(w * h).fill(-1);
    const boxes = [];
    const raw = []; // walkable extent per room, without the margin
    for (let i = 0; i < w * h; i++) {
        if (!c.passable[i] || lab[i] >= 0) continue;
        const n = boxes.length;
        const b = [w, h, 0, 0];
        const q = [i];
        lab[i] = n;
        while (q.length) {
            const j = q.pop();
            const x = j % w, y = (j / w) | 0;
            if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
            for (let yy = Math.max(0, y - R); yy <= Math.min(h - 1, y + R); yy++) {
                for (let xx = Math.max(0, x - R); xx <= Math.min(w - 1, x + R); xx++) {
                    const k = yy * w + xx;
                    if (c.passable[k] && lab[k] < 0) { lab[k] = n; q.push(k); }
                }
            }
        }
        const m = omorids.ROOM_MARGIN;
        raw.push(b);
        boxes.push([Math.max(0, b[0] - m), Math.max(0, b[1] - m), Math.min(w - 1, b[2] + m), Math.min(h - 1, b[3] + m)]);
    }
    // Only real rooms count: PINWHEEL FOREST EAST (map 99, 87x50) has an 11-tile strip cut off
    // at its left edge next to the open forest (1035 tiles), which made it "2 rooms" and kept it
    // 4:3 (player, 2026-12-05). A map with at most one room of ROOM_MIN+ tiles is one open map.
    // Thin strips don't count either, however long: CATTAIL FIELD (map 119, 99x55) has its whole
    // bottom row walkable, cut off by tall grass, 99 tiles in one line (player, 2026-12-06). A room
    // needs ROOM_SIDE+ tiles both ways.
    const size = new Array(boxes.length).fill(0);
    for (let i = 0; i < w * h; i++) if (lab[i] >= 0) size[lab[i]]++;
    const S = omorids.ROOM_SIDE;
    const real = size.filter((n, r) => n >= omorids.ROOM_MIN &&
        raw[r][2] - raw[r][0] + 1 >= S && raw[r][3] - raw[r][1] + 1 >= S).length;
    c.rooms = real > 1 ? lab : null;
    c.roomBoxes = boxes;
    // Walkable width of the biggest piece (mapCanBeWide: maps a tile or two short of the wide view).
    let big = -1;
    size.forEach((n, r) => { if (big < 0 || n > size[big]) big = r; });
    c.mainRoomW = big < 0 ? 0 : raw[big][2] - raw[big][0] + 1;
};

/** The room the player is in (nearest walkable tile's room if standing elsewhere), -1 = whole map. */
omorids.playerRoom = (c) => {
    if (!c.rooms) return -1;
    const px = $gamePlayer.x, py = $gamePlayer.y;
    for (let r = 0; r <= 4; r++) {
        for (let y = py - r; y <= py + r; y++) {
            for (let x = px - r; x <= px + r; x++) {
                if (x < 0 || y < 0 || x >= c.w || y >= c.h) continue;
                const l = c.rooms[y * c.w + x];
                if (l >= 0) return l;
            }
        }
    }
    return c.room; // between rooms (a transfer animation): keep the last one
};

/** [x0, y0, x1, y1] of what the 2nd screen shows: the player's room, or the whole map. */
omorids.viewBox = (c) => (c.room >= 0 && c.roomBoxes[c.room]) || [0, 0, c.w - 1, c.h - 1];

// Once almost every walkable tile has been seen, reveal the rest (wall/void corners the
// camera never reaches; FOREST PLAYGROUND: 782/782 walkable seen but only 86% of all tiles).
// Display only: the stored "seen" string stays the truth.
omorids.AUTO_REVEAL = 0.95;
omorids.updateFull = (c) => {
    let walk = 0, seen = 0;
    for (let i = 0; i < c.seen.length; i++) {
        if (c.passable[i]) { walk++; seen += c.seen[i]; }
    }
    c.full = walk > 0 && seen >= walk * omorids.AUTO_REVEAL;
};
omorids.isSeen = (c, i) => c.full || c.seen[i] === 1;

/** Reveal what's on screen right now. */
omorids.revealScreen = (c) => {
    if (!omorids.mapReady()) return;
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
        omorids.updateFull(c);
        c.dirty = true;
    }
};

/** Rows: ' ' = not seen yet, '#' = blocked, '.' = walkable. Pushed only when it changes. */
omorids.pushMapIfChanged = () => {
    const c = omorids.loadMap();
    if (!c) return;
    omorids.revealScreen(c);
    if (omorids.mapReady()) {
        const room = omorids.playerRoom(c);
        if (room !== c.room) { c.room = room; c.dirty = true; c.lastPush = 0; }
    }
    const now = performance.now();
    if (!c.dirty || now - c.lastPush < 500) return;
    c.dirty = false;
    c.lastPush = now;
    const [x0, y0, x1, y1] = omorids.viewBox(c);
    const rows = [];
    for (let y = y0; y <= y1; y++) {
        let r = "";
        for (let x = x0; x <= x1; x++) {
            const i = y * c.w + x;
            r += !omorids.isSeen(c, i) ? " " : c.passable[i] ? "." : "#";
        }
        rows.push(r);
    }
    omoridsNative.pushMap(JSON.stringify({
        id: c.id, room: c.room, name: omorids.mapTitle(), w: x1 - x0 + 1, h: y1 - y0 + 1, rows: rows,
    }));
};

/**
 * What kind of map marker an event is, or null for none. OMORI's own naming conventions
 * (checked on FOREST PLAYGROUND): exits are invisible "MAP TELEPORT" events (they move the
 * player via plugin commands, not code 201), the save spot is "Picnic Save", shops are
 * "… SHOP", NPC sprite sheets mostly carry "NPC" (plus the party's own sheets).
 */
omorids.markerKind = (e) => {
    const name = (e.event() && e.event().name) || "";
    const page = e.page();
    if (/TELEPORT|TRANSFER/i.test(name) || (page && page.list.some((c) => c.code === 201))) return "exit";
    if (/\bSAVE\b/i.test(name)) return "save";
    if (/\bSHOP\b/i.test(name)) return "shop";
    const sheet = e.characterName();
    if (!sheet || e.opacity() === 0) return null;
    if (/NPC|_(MARI|AUBREY|KEL|HERO|BASIL|OMORI|SUNNY)\b/i.test(sheet)) return "npc";
    return "obj";
};

/**
 * Tap label for a marker, or "" for none. Event names are the developers' labels:
 * "HAPPY (16)" → "HAPPY"; generic ones ("EV028") get no label.
 */
omorids.markerLabel = (e, kind) => {
    if (kind === "save") return "SAVE";
    if (kind !== "npc" && kind !== "shop") return "";
    const name = String((e.event() && e.event().name) || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
    return /^(EV\d+|)$/i.test(name) ? "" : name;
};

/** Markers [x, y, kind, label, eventId] on tiles the player has seen. Exits aren't drawn. */
omorids.markers = () => {
    const c = omorids.mapCache;
    if (!c.seen || c.id !== $gameMap.mapId()) return [];
    const [x0, y0, x1, y1] = omorids.viewBox(c);
    const out = [];
    for (const e of $gameMap.events()) {
        if (e.isTransparent() || !omorids.isSeen(c, e.y * c.w + e.x)) continue;
        if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;
        const k = omorids.markerKind(e);
        if (k && k !== "exit") out.push([e.x - x0, e.y - y0, k, omorids.markerLabel(e, k), e.eventId()]);
    }
    return out;
};

// 3b. Quests: what the game's own quest menu shows (Omori Quest Menu.js), current world only.
//     Text goes through the game's own converter first (expands macros such as \mar →
//     name box "MARI", variables, actor names), then the remaining codes are stripped.
//     \c[n]…\c[0] highlights become \u0002…\u0003 for bold; a name box becomes "NAME: ".
omorids.textWindow = null;
// The game's text colour n ("#6095ff" for \c[1], the blue of "SKILLS"), read from the message
// window's own skin (img/system/Window.png, Window_Base.textColor), so the 2nd screen uses the
// same colours (player, 2026-12-03). "" while the skin isn't loaded: the app's highlight then.
omorids.textHex = (n) => {
    try {
        const skin = ImageManager.loadSystem("Window");
        if (!skin.isReady()) return "";
        const c = Window_Base.prototype.textColor.call({ windowskin: skin }, n);
        return /^#[0-9a-f]{6}$/i.test(c) ? c : "";
    } catch (e) {
        return "";
    }
};
// keepNames false: name boxes are dropped instead (the backlog stores the speaker apart; OMORI
// often puts the speaker macro at the END of a line, e.g. "...silly!\aub").
omorids.cleanText = (t, keepNames = true) => {
    let s = String(t || "");
    try {
        omorids.textWindow = omorids.textWindow || Object.create(Window_Base.prototype);
        s = Window_Base.prototype.convertEscapeCharacters.call(omorids.textWindow, s);
    } catch (e) {}
    return s
        .replace(/<brl?>/gi, " ")
        .replace(/\x1bn<([^>]*)>/gi, keepNames ? "$1: " : " ")
        .replace(/\x1bc\[0\]/gi, "\u0003")
        .replace(/\x1bc\[(\d+)\]/gi, (m, n) => "\u0002" + omorids.textHex(Number(n)))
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
// Quests that replace another: the tracker's removeQuest('A') under "switch S is ON", where S is
// also quest B's start switch → B replaces A (BASIL: switch 981 removes BasilHouse and adds
// Missing). Until MARI logs B, the 2nd screen shows A once, marked UPDATED, instead of both
// (player, 2026-12-05: two BASIL quests on the QUESTS tab, one in MARI's menu).
omorids.questReplaces = null;
omorids.loadQuestReplaces = () => {
    if (omorids.questReplaces) return omorids.questReplaces;
    const starts = omorids.loadQuestStartSwitches();
    const out = {};
    const tracker = $dataCommonEvents.find((e) => e && /QUEST TRACKER/i.test(e.name));
    const list = tracker ? tracker.list : [];
    for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const m = c.code === 355 && String(c.parameters[0]).match(/removeQuest\('([^']+)'/);
        if (!m) continue;
        for (let j = i - 1; j >= 0; j--) {
            const p = list[j];
            if (p.code === 111 && p.indent < c.indent && p.parameters[0] === 0 && p.parameters[2] === 0) {
                for (const id in starts) if (starts[id] === p.parameters[1] && id !== m[1]) out[id] = m[1];
                break;
            }
        }
    }
    omorids.questReplaces = out;
    return out;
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
/**
 * Quests MARI's tracker would log right now: an addQuest('ID') whose every enclosing branch holds
 * — an "if" that is true, or the "else" of one that is false — evaluated by the game's own
 * Game_Interpreter.command111 (switches, items/armor, scripts, …). The start switch alone was not
 * enough: HECTOR is only logged while you don't have the HECTOR rock (armor 50), and its nearest
 * *switch* check was an unrelated outer one (player, 2026-12-05: HECTOR on the 2nd screen, not
 * in MARI's menu). Returns {id: complete} for the first reachable addQuest per quest.
 */
omorids.questsMariWouldLog = () => {
    const { list, reachable } = omorids.trackerWalk();
    const out = {};
    for (let i = 0; i < list.length; i++) {
        const m = list[i].code === 355 && String(list[i].parameters[0]).match(/addQuest\('([^']+)'/);
        if (!m || out[m[1]] !== undefined || !reachable(i)) continue;
        let complete = false;
        for (let k = i + 1; k < list.length && list[k].indent === list[i].indent && list[k].code === 355; k++) {
            const c = String(list[k].parameters[0]).match(/setQuestCompleteState\('([^']+)',\s*(true|false)/);
            if (c && c[1] === m[1]) complete = c[2] === "true";
        }
        out[m[1]] = complete;
    }
    return out;
};
// MARI's tracker (CE 63) and reachable(i): would its command i run right now? Every enclosing
// branch must hold: an "if" that is true, or the "else" of one that is false, tested with the
// game's own Game_Interpreter.command111. Shared by questsMariWouldLog / questsMariWouldComplete.
omorids.trackerWalk = () => {
    const tracker = $dataCommonEvents.find((e) => e && /QUEST TRACKER/i.test(e.name));
    const list = tracker ? tracker.list : [];
    const it = new Game_Interpreter();
    it._list = list;
    const holds = (j) => {
        it._index = j; it._indent = list[j].indent; it._params = list[j].parameters; it._branch = {};
        try { it.command111(); } catch (e) { return false; }
        return !!it._branch[list[j].indent];
    };
    const reachable = (i) => {
        let ind = list[i].indent;
        for (let j = i - 1; j >= 0 && ind > 0; j--) {
            const p = list[j];
            if (p.indent >= ind) continue;
            ind = p.indent;
            if (p.code === 111) { if (!holds(j)) return false; }
            else if (p.code === 411) {
                let k = j - 1;
                while (k >= 0 && !(list[k].indent === p.indent && list[k].code === 111)) k--;
                if (k < 0 || holds(k)) return false;
            } else if (p.code !== 0) return false; // inside a choice / loop: can't tell
        }
        return true;
    };
    return { list, reachable };
};
/**
 * Logged quests MARI's tracker would mark complete right now: the last reachable
 * setQuestCompleteState('ID', true|false) per quest (same branch test as questsMariWouldLog),
 * in list order as the tracker runs. Only done / not done: the tracker's step numbers
 * (setQuestMessageIndex) hang off else-chains this order rule gets wrong (BASIL came out 3,
 * MARI logged 7), so steps are left to MARI. Checked 2026-12-07 on the player's save:
 * StickInTheMud and FlowerPuzzle done before talking to MARI, every MARI-completed quest agrees.
 * Player's choice: such quests move to COMPLETE with a TELL MARI badge; the save is untouched.
 */
omorids.questsMariWouldComplete = () => {
    const { list, reachable } = omorids.trackerWalk();
    const out = {};
    for (let i = 0; i < list.length; i++) {
        if (list[i].code !== 355) continue;
        const c = String(list[i].parameters[0]).match(/setQuestCompleteState\('([^']+)',\s*(true|false)/);
        if (c && reachable(i)) out[c[1]] = c[2] === "true";
    }
    return out;
};
omorids.questDoneCache = { at: 0, value: {} };
omorids.questsDoneNow = () => {
    const now = Date.now();
    if (now - omorids.questDoneCache.at > 1000) {
        // Own try/catch: a throw here would drop the whole state push, not just QUESTS.
        let value = {};
        try { value = omorids.questsMariWouldComplete(); } catch (e) { console.warn("omorids quests done", e); }
        omorids.questDoneCache = { at: now, value: value };
    }
    return omorids.questDoneCache.value;
};
omorids.questLogAvailable = () =>
    !!$gameSystem[omorids.QUEST_LOG_KEY] || omorids.option("omoridsUnloggedQuests") === 1;

// Main-story quests. OMORI has no "main" flag (its quest menu lists everything alike); these two
// are the story quests, both named "BASIL" (BasilHouse: 4 steps, then Missing: 18 steps).
omorids.MAIN_QUESTS = ["BasilHouse", "Missing"];

omorids.questCache = { sig: null, value: [] };
omorids.quests = () => {
    const list = $gameParty._questList || [];
    const world = SceneManager.currentWorldIndex ? SceneManager.currentWorldIndex() : 1;
    const showUnlogged = omorids.option("omoridsUnloggedQuests") === 1;
    // Pending = start switch ON but not logged by MARI yet (only when the option says SHOW).
    // Not pending either: a quest that a logged one replaced (MARI logged Missing; BasilHouse's
    // start switch stays ON after its removeQuest, so it showed as a second BASIL quest).
    const pending = [];
    let would = {};
    if (showUnlogged) {
        would = omorids.questsMariWouldLog();
        const replacesAll = omorids.loadQuestReplaces();
        const replaced = new Set();
        for (const q of list) {
            for (let id = replacesAll[q.id], n = 0; id && n < 10; id = replacesAll[id], n++) replaced.add(id);
        }
        for (const id in would) {
            const data = $dataQuests.quests[id];
            if (data && data.world === world && !list.some((q) => q.id === id) && !replaced.has(id)) {
                pending.push(id);
            }
        }
    }
    const doneNow = omorids.questsDoneNow();
    const awaiting = list.filter((q) => !q.complete && doneNow[q.id] === true).map((q) => q.id);
    const sig = JSON.stringify(list) + "|" + world + "|" + pending.join(",") + "|" + awaiting.join(",");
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
            // Done but not told to MARI yet: shown as complete, marked awaitingMari.
            const wait = awaiting.includes(q.id);
            return { id: q.id, name: nameOf(q.id), complete: !!q.complete || wait, awaitingMari: wait, pending: false, updated: false, main: omorids.MAIN_QUESTS.includes(q.id), text: text };
        });
    // A pending quest that replaces a logged, open one: that one gets UPDATED instead.
    const replaces = showUnlogged ? omorids.loadQuestReplaces() : {};
    for (let i = pending.length - 1; i >= 0; i--) {
        // Done-but-not-told counts as open here: a newer quest replacing it wins (UPDATED).
        const old = logged.find((q) => q.id === replaces[pending[i]] && (!q.complete || q.awaitingMari));
        if (old) { old.updated = true; old.complete = false; old.awaitingMari = false; pending.splice(i, 1); }
    }
    // Pending quests show only their name: the step text depends on the tracker's nested
    // switch logic, which only MARI's event evaluates.
    const unlogged = pending.map((id) => ({ id: id, name: nameOf(id), complete: !!would[id], pending: true, updated: false, main: omorids.MAIN_QUESTS.includes(id), text: "" }));
    omorids.questCache.value = unlogged.concat(logged);
    omorids.questCache.sig = sig;
    return omorids.questCache.value;
};

// 3b1. Tap a logged quest on the companion → MARI's line for it on the top screen, exactly what
//      choosing it in her quest menu does (Scene_OmoriQuest.onQuestListOk): the message keys
//      $dataQuests.quests[id].text[messageIndex], first via $gameMessage.showLanguageMessage
//      (brings MARI's face), the rest one after another. Only on the map while the player is
//      free (no message, no event running), so it never cuts into a scene.
omorids.questLineQueue = [];
omorids.canTalkToMari = () =>
    SceneManager._scene instanceof Scene_Map && !SceneManager.isSceneChanging() &&
    !$gameMessage.isBusy() && !$gameMap.isEventRunning() && omorids.questLineQueue.length === 0;
omorids.playQuestLine = (id) => {
    if (!omorids.canTalkToMari()) return false;
    const q = ($gameParty._questList || []).find((x) => x.id === id);
    const data = q && $dataQuests.quests[id];
    const keys = data && data.text && data.text[q.messageIndex];
    if (!keys || !keys.length) return false;
    omorids.showQuestLine(keys[0]);
    omorids.questLineQueue = keys.slice(1);
    return true;
};
// One tap on the 2nd screen opens the game's own screen on top (player, 2026-12-05): "quest" =
// MARI's advice (what her events push), "foes" = FOE FACTS! (what using the book, item 128, does
// from POCKET). Same rule as her lines: only on the map while the player is free.
omorids.openGameScreen = (kind) => {
    if (!omorids.canTalkToMari()) return false;
    let scene = null;
    if (kind === "quest" && typeof Scene_OmoriQuest === "function") scene = Scene_OmoriQuest;
    if (kind === "foes" && typeof Scene_OmoriBestiary === "function" && $gameParty.hasItem($dataItems[128])) scene = Scene_OmoriBestiary;
    if (!scene) return false;
    SoundManager.playOk();
    SceneManager.push(scene);
    return true;
};
// One quest line as a normal message. The lines end in \^ ("close without waiting"): in MARI's
// menu her follow-up question comes right after, on the map nothing does, so the line would
// vanish by itself. Without \^ the player closes it with a button press, like any dialogue.
omorids.showQuestLine = (key) => {
    $gameMessage.showLanguageMessage(key);
    $gameMessage._texts = $gameMessage._texts.map((t) => String(t).replace(/\\\^/g, ""));
};
// MARI's quest menu texts: header ("MARI'S ADVICE") and the INCOMPLETE / COMPLETE labels.
omorids.questMenuText = () => {
    try {
        const states = LanguageManager.getPluginText("questMenu", "questStates") || [];
        return { header: LanguageManager.getPluginText("questMenu", "header") || "", open: states[0] || "", done: states[1] || "" };
    } catch (e) {
        return null;
    }
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-quest-lines",
    patch: () => {
        // Next queued line as soon as the previous message closes, before the player can move.
        const update = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            if (omorids.questLineQueue.length && !$gameMessage.isBusy()) {
                omorids.showQuestLine(omorids.questLineQueue.shift());
            }
            update.apply(this, arguments);
        };
    },
});

// 3d. Auto text (OPTIONS → AUTO TEXT). While a message waits for input (Window_Message.pause:
//     end of a page, or a \! wait inside it), Window_Message.isTriggered reports a press after
//     a delay that grows with the text length, so lines are readable. Same hook as the game's
//     own Olivia_SkipCutscene. Choices and other sub-windows are never auto-answered (they
//     don't go through isTriggered while active).
omorids.AUTO_TEXT_RATE = [0, 1.5, 1, 0.6]; // OFF, SLOW, NORMAL, FAST (wait multiplier)
omorids.autoTextRate = () => omorids.AUTO_TEXT_RATE[omorids.option("omoridsAutoText")] || 0;
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-auto-text",
    patch: () => {
        const W = Window_Message.prototype;
        // A new message (or page) starts counting its stops from its first character.
        const startMessage = W.startMessage;
        W.startMessage = function () {
            this._omoridsLastStop = 0;
            this._omoridsPauseAt = 0;
            return startMessage.apply(this, arguments);
        };
        const newPage = W.newPage;
        W.newPage = function (textState) {
            this._omoridsLastStop = textState ? textState.index : 0;
            this._omoridsEndState = null;
            return newPage.apply(this, arguments);
        };
        const onEndOfText = W.onEndOfText;
        W.onEndOfText = function () {
            const ts = this._textState;
            this._omoridsEndState = ts ? { text: ts.text, index: ts.index } : null;
            return onEndOfText.apply(this, arguments);
        };
        const isTriggered = W.isTriggered;
        W.isTriggered = function () {
            if (isTriggered.apply(this, arguments)) {
                this._omoridsPauseAt = 0;
                return true;
            }
            const rate = omorids.autoTextRate();
            if (!rate || !this.pause || this.isAnySubWindowActive()) {
                this._omoridsPauseAt = 0;
                return false;
            }
            // The wait follows the text shown since the previous stop, not the whole message: OMORI
            // puts \! stops inside lines, and each stop used to wait as long as the full message.
            if (!this._omoridsPauseAt) {
                this._omoridsPauseAt = Graphics.frameCount;
                // At the end of a message the game has already dropped _textState
                // (onEndOfText), so use the copy taken just before.
                const ts = this._textState || this._omoridsEndState;
                const idx = ts ? ts.index : 0;
                const from = Math.min(this._omoridsLastStop || 0, idx);
                const seg = ts && ts.text ? ts.text.slice(from, idx) : String($gameMessage.allText() || "");
                // Count only what's drawn: drop escape codes (\x1bC[2], \x1b!, \x1bn<NAME>…).
                this._omoridsSegLen = seg.replace(/\x1b[a-z!.|^<>{}$]*(\[[^\]]*\]|<[^>]*>)?/gi, "").length;
                this._omoridsLastStop = idx;
            }
            const len = this._omoridsSegLen || 0;
            const wait = Math.min(480, Math.max(60, 45 + len * 1.6)) * rate; // frames
            if (Graphics.frameCount - this._omoridsPauseAt >= wait) {
                this._omoridsPauseAt = 0;
                return true;
            }
            return false;
        };
    },
});

// 3i. Rumble (OPTIONS → RUMBLE). The Thor's motor (Android's default vibrator) via
//     omoridsNative.rumble(ms, amplitude 1–255). Triggers:
//     - a party member hit in battle (Game_Actor.performDamage): stronger the more HEART lost;
//     - any screen shake ($gameScreen.startShake: events, battle animations): by power and
//       length. OMORI's actor performDamage also shakes (5,5,10) — skipped right after a hit so
//       one hit is one pulse;
//     - a party member knocked out in battle (Game_Actor.performCollapse): one strong pulse.
omorids.RUMBLE_SCALE = [0, 0.6, 1]; // OFF, LIGHT, STRONG
omorids.rumbleQuietUntil = 0;
omorids.rumble = (ms, amp) => {
    const scale = omorids.RUMBLE_SCALE[omorids.option("omoridsRumble")] || 0;
    if (!scale || !window.omoridsNative || !omoridsNative.rumble) return;
    const a = Math.round(Math.max(1, Math.min(255, amp * scale)));
    omoridsNative.rumble(Math.round(Math.max(20, Math.min(1000, ms))), a);
};
// 3o. Night mood (player's picks, 2026-12-05: the night house and the stairs should feel eerie).
//     "night": the night homes (PLAYER'S HOME (NIGHT) 78, KEL AND HERO'S 79, BASIL'S 80) → the
//     app draws a dark map lit only around Sunny. "stairs": FEAR OF HEIGHTS (322) → the map
//     darkens and the light shrinks with depth = how far down the walkable part Sunny is (the
//     game moves its hands closer the same way: var 111 = 3·y − 120), plus a heartbeat on the
//     motor that speeds up with depth and stops while Sunny faces back up.
/** The map's name for the 2nd screen. The game's own display name is left over on a few maps
 *  (it never shows it): all of the player's house (day 14, sunset 18, night 78) says "MOM'S ROOM"
 *  (player, 2026-12-05). */
omorids.MAP_TITLES = { 14: "HOME", 18: "HOME", 78: "HOME" };
omorids.mapTitle = () => omorids.MAP_TITLES[$gameMap.mapId()] || $gameMap.displayName() || "";
/** OMORI alone at night in Headspace (player, 2026-12-20: CATTAIL FIELD and on, after the friends
 *  are gone; it ends in White Space and the real world, which have their own looks). Switch 1488
 *  "Otherworld_Night" (set in FOREST PLAYGROUND, never turned off again) + party = OMORI only +
 *  world <= 1. "field": a room with a moving background or sky (CATTAIL FIELD); "dark": none
 *  (PHOTO FRAME, black with white lines). "" otherwise. */
omorids.spookLast = "";
omorids.spook = () => {
    try {
        // While a room loads ($dataMap is null, or the transfer isn't done) keep the last look:
        // otherwise the old room flashed "dark" for ~0.6 s on the way into CATTAIL FIELD
        // (recorded on the Thor, 2026-12-20).
        if (!$dataMap || $gamePlayer.isTransferring()) return omorids.spookLast;
        let v = "";
        if ($gameSwitches.value(1488) && $gameVariables.value(22) <= 1) {
            const m = $gameParty.members();
            if (m.length === 1 && m[0].actorId() === 1) v = $dataMap.parallaxName ? "field" : "dark";
        }
        return (omorids.spookLast = v);
    } catch (e) {
        return omorids.spookLast;
    }
};
omorids.mapMood = () => {
    const name = (($dataMapInfos[$gameMap.mapId()] || {}).name) || "";
    if (/FEAR OF HEIGHTS/i.test(name)) return { kind: "stairs", depth: omorids.stairsDepth() };
    if (/HOME \(NIGHT\)/i.test(name)) return { kind: "night", depth: 0 };
    return null;
};
omorids.stairsDepth = () => {
    const c = omorids.mapCache;
    if (!c.passable || c.id !== $gameMap.mapId()) return 0;
    if (c.passY === undefined) {
        let lo = c.h, hi = 0;
        for (let i = 0; i < c.passable.length; i++) {
            if (!c.passable[i]) continue;
            const y = (i / c.w) | 0;
            if (y < lo) lo = y;
            if (y > hi) hi = y;
        }
        // FEAR OF HEIGHTS: the stairs end at the "BLOCK PLAYER" event (y 87); the column
        // below it only leads to the exit after the hands grab you.
        for (const e of $gameMap.events()) {
            const n = (e.event() && e.event().name) || "";
            if (/^BLOCK PLAYER/i.test(n) && e.y > lo && e.y < hi) hi = e.y;
        }
        c.passY = hi > lo ? [lo, hi] : null;
    }
    if (!c.passY) return 0;
    const d = ($gamePlayer.y - c.passY[0]) / (c.passY[1] - c.passY[0]);
    return Math.round(Math.max(0, Math.min(1, d)) * 100) / 100;
};
omorids.heartAt = 0;
omorids.updateHeartbeat = () => {
    const mood = omorids.mapMood();
    if (!mood || mood.kind !== "stairs" || mood.depth < 0.08) { omorids.heartAt = 0; return; }
    if ($gamePlayer.direction() === 8 || $gamePlayer.isTransferring()) { omorids.heartAt = 0; return; }
    const now = Date.now();
    if (!omorids.heartAt) omorids.heartAt = now + 400;
    if (now < omorids.heartAt) return;
    const d = mood.depth;
    // lub-dub: a firmer beat, a softer one 170 ms later; 1.5 s apart at the top → 0.5 s deep down.
    omorids.rumble(55, 80 + 120 * d);
    setTimeout(() => omorids.rumble(40, 50 + 90 * d), 170);
    omorids.heartAt = now + 1500 - 1000 * d;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-heartbeat",
    patch: () => {
        const update = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            update.apply(this, arguments);
            try { omorids.updateHeartbeat(); } catch (e) {}
        };
    },
});
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-rumble",
    patch: () => {
        const performDamage = Game_Actor.prototype.performDamage;
        Game_Actor.prototype.performDamage = function () {
            try {
                const hp = this.result() ? this.result().hpDamage : 0;
                const ratio = this.mhp > 0 ? Math.max(0, Math.min(1, hp / this.mhp)) : 0;
                omorids.rumble(70 + ratio * 250, 110 + ratio * 145);
                omorids.rumbleQuietUntil = Date.now() + 150;
            } catch (e) {}
            return performDamage.apply(this, arguments);
        };
        const performCollapse = Game_Actor.prototype.performCollapse;
        Game_Actor.prototype.performCollapse = function () {
            if ($gameParty.inBattle() && !this._playedCollapseSound) {
                omorids.rumble(320, 255);
                omorids.rumbleQuietUntil = Date.now() + 150;
            }
            return performCollapse.apply(this, arguments);
        };
        const startShake = Game_Screen.prototype.startShake;
        Game_Screen.prototype.startShake = function (power, speed, duration) {
            if (Date.now() > omorids.rumbleQuietUntil) {
                omorids.rumble(Number(duration) * 16.7, 50 + Number(power) * 20);
            }
            return startShake.apply(this, arguments);
        };
    },
});

// 3f. FOE FACTS! (Omori Bestiary.js), only once the player owns item 128. Entries come from the
//     game's language file (Bestiary.yaml → LanguageManager.getTextData('Bestiary',
//     'Information')), listed in its listIndex order; only foes in $gameParty._defeatedEnemies
//     (added when a foe appears in battle), exactly what the in-game journal reveals. Names use
//     the game's own Window_OmoBestiaryEnemyList.enemyName (switch-based names); extra lines
//     unlock by switches like Scene_OmoriBestiary.onEnemyListOk inserts them.
omorids.foeCache = { sig: null, value: null };
omorids.foes = () => {
    if (!$dataItems[128] || !$gameParty.hasItem($dataItems[128])) return null;
    const info = LanguageManager.getTextData("Bestiary", "Information") || {};
    const seen = $gameParty._defeatedEnemies || [];
    const switchIds = [];
    for (const o of Object.values(info)) {
        (o.conditionalNames || []).forEach((n) => (n.switches || []).forEach((a) => switchIds.push(a[0])));
        (o.conditionalText || []).forEach((c) => (c.switchIds || []).forEach((id) => switchIds.push(id)));
    }
    const sig = seen.join(",") + "|" + switchIds.map((id) => ($gameSwitches.value(id) ? 1 : 0)).join("");
    if (sig === omorids.foeCache.sig) return omorids.foeCache.value;
    const entries = Object.entries(info).sort((a, b) => {
        const ia = a[1].listIndex === undefined ? Number(a[0]) : a[1].listIndex;
        const ib = b[1].listIndex === undefined ? Number(b[0]) : b[1].listIndex;
        return ia - ib;
    });
    const nameOf = (o) => {
        try { return Window_OmoBestiaryEnemyList.prototype.enemyName.call(null, o); } catch (e) { return o.name; }
    };
    const textOf = (o) => {
        const lines = String(o.text || "").split(/[\r\n]/g);
        for (const c of o.conditionalText || []) {
            if ((c.switchIds || []).every((id) => $gameSwitches.value(id))) {
                const at = c.line === null || c.line === undefined ? lines.length : c.line;
                lines.splice(at, 0, ...String(c.text || "").split(/[\r\n]/g));
            }
        }
        // The journal breaks lines for its narrow window; join lines within a note, keep the
        // blank lines between notes (each ends with a "- NAME" signature line).
        const paras = lines.join("\n").split(/\n\s*\n+/).map((p) => p.split("\n").map((l) => l.trim()).join(" ").trim());
        return paras.filter((p) => p).join("\n\n");
    };
    const artOf = (id) => {
        const sv = $dataEnemies[id] && $dataEnemies[id]._sideviewBattler;
        if (!sv || !sv.filename) return null;
        const motion = (sv.motions && (sv.motions.other || sv.motions.walk)) || null;
        return {
            sheet: "img/sv_actors/" + sv.filename,
            w: sv.sizes[0], h: sv.sizes[1],
            row: motion ? motion.index || 0 : 0,
            frames: (motion && motion.frames) || sv.frames || 1,
        };
    };
    const foes = [];
    for (const [key, o] of entries) {
        const id = Number(key);
        if (!seen.includes(id)) continue;
        foes.push({
            id: id,
            name: nameOf(o),
            text: textOf(o),
            art: artOf(id),
            bg: o.background && o.background.name ? "img/battlebacks1/" + o.background.name : null,
        });
    }
    omorids.foeCache.value = { total: entries.length, foes: foes };
    omorids.foeCache.sig = sig;
    return omorids.foeCache.value;
};

// 3e. Dialogue backlog (Select on the controller opens it on the 2nd screen; RPG Maker has none).
//     Each message is read when Window_Message starts showing it, but only added once that
//     message closes (terminateMessage), so the 2nd screen never repeats the line that is on
//     the top screen right now (player, 2026-12-03). Same text the game shows: speaker = the name box (\n<NAME>, which macros like \mar expand to), face =
//     the message's face set + index, text = cleaned like the quest text. Cleared when a save
//     is loaded or a new game starts, so lines never mix between saves. Memory only.
omorids.backlog = [];
omorids.backlogSeq = 0;
omorids.BACKLOG_MAX = 40;
omorids.recordMessage = () => {
    const raw = $gameMessage.allText();
    if (!raw || !raw.trim()) return;
    let converted = raw;
    try {
        omorids.textWindow = omorids.textWindow || Object.create(Window_Base.prototype);
        converted = Window_Base.prototype.convertEscapeCharacters.call(omorids.textWindow, raw);
    } catch (e) {}
    const name = converted.match(/\x1bn<([^>]*)>/i);
    const speaker = name ? omorids.cleanText(name[1]) : "";
    // Every name box removed, wherever it sits (2,333 of 13,263 lines have it at the end).
    const text = omorids.cleanText(raw, false);
    if (!text) return;
    const face = $gameMessage.faceName();
    omorids.commitMessage(); // a message that never got its terminateMessage
    omorids.pendingLine = {
        conv: omorids.run ? omorids.run.id : 0, // the event run it came from (divider between conversations)
        speaker: speaker,
        text: text,
        face: face ? { sheet: face, index: $gameMessage.faceIndex() } : null,
    };
};
omorids.pendingLine = null;
omorids.commitMessage = () => {
    const line = omorids.pendingLine;
    omorids.pendingLine = null;
    if (!line) return;
    const last = omorids.backlog[omorids.backlog.length - 1];
    if (last && last.text === line.text && last.speaker === line.speaker) return;
    line.id = ++omorids.backlogSeq;
    omorids.backlog.push(line);
    if (omorids.backlog.length > omorids.BACKLOG_MAX) omorids.backlog.shift();
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-backlog",
    patch: () => {
        const start = Window_Message.prototype.startMessage;
        Window_Message.prototype.startMessage = function () {
            try { omorids.recordMessage(); } catch (e) { console.warn("omorids backlog", e); }
            return start.apply(this, arguments);
        };
        const terminate = Window_Message.prototype.terminateMessage;
        Window_Message.prototype.terminateMessage = function () {
            try { omorids.commitMessage(); } catch (e) { console.warn("omorids backlog", e); }
            return terminate.apply(this, arguments);
        };
        const load = DataManager.loadGame;
        DataManager.loadGame = function () {
            const ok = load.apply(this, arguments);
            if (ok) { omorids.backlog = []; omorids.pendingLine = null; }
            return ok;
        };
        const newGame = DataManager.setupNewGame;
        DataManager.setupNewGame = function () {
            omorids.backlog = [];
            omorids.pendingLine = null;
            return newGame.apply(this, arguments);
        };
    },
});

// 3b2. Clams off the top screen. Every clam counter in OMORI is a Window_Gold (pause menu,
//      OPTIONS, Scene_OmoriItemShop, the message box's \$ code). With the CLAMS option on
//      2ND SCREEN they stay invisible up top, and while one would be open the companion
//      shows the clams instead (state.clamsUp).
omorids.goldWindows = [];
omorids.clamsOnSecondScreen = () => omorids.option("omoridsClams") === 1;
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-clams",
    patch: () => {
        const init = Window_Gold.prototype.initialize;
        Window_Gold.prototype.initialize = function () {
            init.apply(this, arguments);
            this._omoridsScene = SceneManager._scene;
            omorids.goldWindows = omorids.goldWindows.filter((w) => w._omoridsScene === SceneManager._scene);
            omorids.goldWindows.push(this);
        };
        const update = Window_Gold.prototype.update;
        Window_Gold.prototype.update = function () {
            update.apply(this, arguments);
            this.visible = !omorids.clamsOnSecondScreen();
        };
    },
});
// 3b3. Battle buttons off the top screen. Window_ActorCommand (ATTACK / SKILL / SNACK / TOY,
//      art BattleCommands_<world>) and Window_PartyCommand (FIGHT / RUN, art
//      PartyCommands_<world>) stay open and active as usual, so the controller drives them,
//      but invisible; the companion draws the buttons. The game shows/hides the windows
//      itself (startActorCommandSelection / startPartyCommandSelection), so we remember those
//      calls and apply them only when the option is TOP SCREEN.
// The buttons are on the 2nd screen only while its BATTLE page is actually showing; on MATCHUPS,
// CHART or the backlog the game's own windows come back up top, so A never presses a button
// the player can't see (player's choice 2026-12-01). The app reports the page.
omorids.companionBattleVisible = true;
omorids.companionSwitchFrame = -999;
omorids.setCompanionBattleVisible = (v) => {
    v = !!v;
    if (v === omorids.companionBattleVisible) return;
    omorids.companionBattleVisible = v;
    omorids.companionSwitchFrame = Graphics.frameCount;
};
omorids.commandsOnSecondScreen = () => omorids.option("omoridsBattleCommands") === 1 && omorids.companionBattleVisible;
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-commands",
    patch: () => {
        // Same for Window_PartyCommand (FIGHT / RUN): Scene_Battle.startPartyCommandSelection
        // shows it, startActorCommandSelection hides it.
        for (const p of [Window_ActorCommand.prototype, Window_PartyCommand.prototype]) {
            const show = p.show;
            p.show = function () { this._omoridsShown = true; show.apply(this, arguments); };
            const hide = p.hide;
            p.hide = function () { this._omoridsShown = false; hide.apply(this, arguments); };
            const update = p.update;
            p.update = function () {
                update.apply(this, arguments);
                let want;
                if (omorids.commandsOnSecondScreen()) want = 0;
                else if (this._omoridsShown !== undefined) want = this._omoridsShown ? 1 : 0;
                else return; // never touched by the game's show/hide yet: leave it alone
                // Just after the 2nd screen's page changed: fade (~6 frames) instead of popping.
                // Otherwise snap, like the game's own instant show/hide.
                const fading = Graphics.frameCount - omorids.companionSwitchFrame < 20;
                const a = this._omoridsAlpha === undefined ? want : this._omoridsAlpha;
                this._omoridsAlpha = fading ? (want > a ? Math.min(want, a + 0.17) : Math.max(want, a - 0.17)) : want;
                this.alpha = this._omoridsAlpha;
                this.visible = this._omoridsAlpha > 0;
            };
        }
        // Energy bar: Scene_Battle.showPartyCommand slides it up to H − 140 to sit above
        // FIGHT/RUN. With those buttons on the 2nd screen it floated there, so send it straight
        // back to where the game introduces it (H − 56, hidePartyCommand's spot). startMove is
        // unique per object, so this replaces the game's slide.
        // When the buttons come back up top (2nd screen left its BATTLE page), the bar goes back
        // above them (H − 140), and down again when they leave.
        const moveBar = (scene, y) => {
            const bar = scene._stressBar;
            // Always start a move, even to where it already is: startMove is unique per object,
            // so this is also what cancels the game's own slide started just before.
            if (!bar || !scene.move) return;
            scene.move.startMove({
                obj: bar, properties: ["y"], from: { y: bar.y }, to: { y: y },
                durations: { y: 15 }, easing: Object_Movement.easeOutCirc,
            });
        };
        const showParty = Scene_Battle.prototype.showPartyCommand;
        Scene_Battle.prototype.showPartyCommand = function () {
            showParty.apply(this, arguments);
            this._omoridsPartyUp = true;
            this._omoridsSecond = omorids.commandsOnSecondScreen();
            if (this._omoridsSecond) moveBar(this, Graphics.height - 56);
        };
        const hideParty = Scene_Battle.prototype.hidePartyCommand;
        Scene_Battle.prototype.hidePartyCommand = function () {
            this._omoridsPartyUp = false;
            return hideParty.apply(this, arguments);
        };
        // SKILL / SNACK / TOY list up (it slides in from below the screen into the bar's bottom
        // spot): bar up to H − 140 like the game's own spot above the buttons, and back down
        // when the list leaves (player, 2026-12-05). Only with the buttons on the 2nd screen:
        // otherwise the game places the bar itself.
        const listUp = (scene) => [scene._skillWindow, scene._itemWindow].some(
            (w) => w && w.visible && w.isOpen() && w.y < Graphics.height - 20);
        const battleUpdate = Scene_Battle.prototype.update;
        Scene_Battle.prototype.update = function () {
            battleUpdate.apply(this, arguments);
            const list = omorids.commandsOnSecondScreen() && listUp(this);
            if (list !== !!this._omoridsListUp) {
                this._omoridsListUp = list;
                const second = omorids.commandsOnSecondScreen();
                moveBar(this, Graphics.height - (list || (this._omoridsPartyUp && !second) ? 140 : 56));
                return;
            }
            if (list || !this._omoridsPartyUp) return;
            const second = omorids.commandsOnSecondScreen();
            if (second === this._omoridsSecond) return;
            this._omoridsSecond = second;
            moveBar(this, Graphics.height - (second ? 56 : 140));
        };
        // ENERGY BAR (TOP SCREEN): HIDE. `renderable` only, so the game's own visible / opacity
        // stay as it sets them (the 2nd screen's bar follows `visible`).
        const barUpdate = Sprite_StressBar.prototype.update;
        Sprite_StressBar.prototype.update = function () {
            barUpdate.apply(this, arguments);
            this.renderable = omorids.option("omoridsEnergyBarTop") === 0;
        };
    },
});
/** The command window waiting for input: ATTACK/SKILL/… or FIGHT/RUN, else null. */
omorids.commandWindow = () => {
    const s = SceneManager._scene;
    if (!s) return null;
    for (const w of [s._actorCommandWindow, s._partyCommandWindow]) {
        if (w && w.active && w.isOpen() && w._omoridsShown !== false) return w;
    }
    return null;
};
/** The buttons for the companion while the game waits for a command, else null. */
omorids.commandState = () => {
    if (!omorids.commandsOnSecondScreen()) return null;
    const w = omorids.commandWindow();
    if (!w || !w._list) return null;
    // The sprites' bitmaps carry no URL (decrypted images), so pick the sheet the way the
    // game's createCommandSprites does: by world (var 22).
    const v = $gameVariables.value(22);
    let name, cols, rows;
    if (w instanceof Window_PartyCommand) {
        // Window_PartyCommand.createCommandSprites: 360 px wide frames stacked vertically.
        name = { 1: "PartyCommands_DreamWorld", 2: "PartyCommands_Faraway", 3: "PartyCommands_BlackSpace",
            4: "PartyCommands_BlackSpace", 5: "PartyCommands_FinalBattle" }[v] || "party_command";
        rows = 2;
        if (v === 5 || ($gameVariables.value(1220) >= 5 && $gameTroop._troopId == 891)) {
            name = "PartyCommands_FinalBattle";
            rows = 1;
        }
        cols = 1;
    } else {
        name = v === 2 ? "BattleCommands_Faraway" : v >= 3 && v <= 5 ? "BattleCommands_BlackSpace" : "BattleCommands_DreamWorld";
        cols = w.maxCols();
        rows = 2;
    }
    return {
        sheet: "img/system/" + name,
        cols: cols,
        rows: rows,
        index: w.index(),
        items: w._list.map((c, i) => ({
            name: c.name,
            enabled: !!c.enabled && !(w._actor && w._actor.isBattleCommandDisabled && w._actor.isBattleCommandDisabled(i)),
        })),
    };
};
/**
 * The battle window B would cancel right now (same handlers as Scene_Battle sets up: skill /
 * snack-toy list, target pick, this member's command → previous member or FIGHT/RUN), else
 * null. FIGHT/RUN itself has no cancel handler, so it never counts.
 */
omorids.cancelWindow = () => {
    const s = SceneManager._scene;
    if (!s || !(s instanceof Scene_Battle)) return null;
    const list = [
        ["skill", s._skillWindow], ["item", s._itemWindow],
        ["target", s._enemyWindow], ["target", s._actorWindow],
        ["command", s._actorCommandWindow],
    ];
    for (const [what, w] of list) {
        if (w && w.active && w.isCancelEnabled && w.isCancelEnabled()) return { what: what, window: w };
    }
    return null;
};
/** What a BACK button on the companion would cancel ("skill", "item", "target", "command"). */
omorids.backState = () => {
    if (!omorids.commandsOnSecondScreen()) return null;
    const c = omorids.cancelWindow();
    return c ? c.what : null;
};
/** BACK on the companion: the game's own cancel (= pressing B). */
omorids.tapBack = () => {
    const c = omorids.cancelWindow();
    if (c) c.window.processCancel();
};
/** Tap on the victory text (EXP, CLAMS, items): next line, the same as pressing A. */
omorids.tapOk = () => {
    if (!BattleManager._victoryPhase) return;
    Input._currentState.ok = true;
    setTimeout(() => { Input._currentState.ok = false; }, 100);
};
/** Tap on the companion: same as moving the cursor there and pressing OK. */
omorids.tapCommand = (i) => {
    const w = omorids.commandWindow();
    if (!w || i < 0 || i >= w.maxItems()) return;
    if (w.index() !== i) w.select(i);
    w.processOk();
};

/**
 * Target picking on the 2nd screen (player's pick 2026-12-02: one tap = pick + OK). Enemies:
 * Scene_Battle._enemyWindow (YEP BEC) lists $gameTroop.aliveMembers() sorted by sprite X — the
 * controller's left/right order; friends: _actorWindow, index = battle status index. Verified:
 * select(i) + processOk() targets that enemy and moves on like A. null while not picking.
 */
omorids.targetState = () => {
    if (!omorids.commandsOnSecondScreen()) return null;
    const s = SceneManager._scene;
    if (!s || !(s instanceof Scene_Battle)) return null;
    const action = BattleManager.inputtingAction ? BattleManager.inputtingAction() : null;
    const canSwap = !!(action && action.canChangeTargetGroups && action.canChangeTargetGroups());
    const ew = s._enemyWindow, aw = s._actorWindow;
    if (ew && ew.active) {
        return {
            kind: "enemy", index: ew.index(), canSwap: canSwap,
            items: (ew._enemies || []).map((e, i) => ({
                i: i, enemy: e.index(), x: Math.round(e.spritePosX()), visible: e.isSpriteVisible(),
            })),
        };
    }
    if (aw && aw.active) {
        const items = [];
        const n = $gameParty.battleMembers().length;
        for (let i = 0; i < n; i++) {
            const a = $gameParty.memberAtStatusIndex(i);
            if (!a) continue;
            // Which corner its status box is in on the top screen (createFaceWindows: window
            // 0 TL, 1 TR, 2 BL, 3 BR), so the 2nd screen puts the faces in the same places.
            const fw = (s._faceWindows || []).find((w) => w && w.actor && w.actor() === a);
            const home = fw && fw._homePosition;
            items.push({
                i: i, actorId: a.actorId(), dead: a.isDead(),
                col: home && home.x > Graphics.width / 2 ? 1 : 0,
                row: home && home.y > Graphics.height / 2 ? 1 : 0,
            });
        }
        return { kind: "actor", index: aw.index(), canSwap: canSwap, items: items };
    }
    return null;
};
/** Tap on a target: same as moving the cursor there and pressing OK (the game checks it). */
omorids.tapTarget = (kind, i) => {
    const s = SceneManager._scene;
    if (!s) return;
    const w = kind === "actor" ? s._actorWindow : s._enemyWindow;
    if (!w || !w.active || i < 0 || i >= w.maxItems()) return;
    if (w.index() !== i) w.select(i);
    w.processOk();
};
// Tapping a foe (its sprite) or a friend (their status box) on the TOP screen while the game
// asks for a target = the same as tapping it on the 2nd screen (player's ask, 2026-12-03; the
// game itself ignores touch there). TouchInput is in game coordinates (640×480).
omorids.touchTarget = (s, x, y) => {
    const inside = (b) => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height;
    // A follow-up bubble while the game waits for one.
    if (omorids.chainWaiting()) {
        for (const fw of s._faceWindows || []) {
            for (const bub of (fw && fw._acsBubbleSprites) || []) {
                if (bub && bub._arrowDirection && bub.worldVisible && inside(bub.getBounds())) {
                    omorids.chainTap(bub._arrowDirection);
                    return true;
                }
            }
        }
        return false;
    }
    // The other side than the one being picked, for an action that may target both (a skill on
    // friends or foes): switch sides first, then pick, in one tap (player, 2026-12-03).
    const action = BattleManager.inputtingAction ? BattleManager.inputtingAction() : null;
    const canSwap = !!(action && action.canChangeTargetGroups && action.canChangeTargetGroups());
    const ew = s._enemyWindow, aw = s._actorWindow;
    if (canSwap && ((aw && aw.active && omorids.enemyAt(s, x, y)) || (ew && ew.active && omorids.faceAt(s, x, y)))) {
        omorids.swapTargets();
    }
    if (ew && ew.active) {
        const e = omorids.enemyAt(s, x, y);
        const i = e ? (ew._enemies || []).indexOf(e) : -1;
        if (i >= 0) { omorids.tapTarget("enemy", i); return true; }
    }
    if (aw && aw.active) {
        const a = omorids.faceAt(s, x, y);
        const n = $gameParty.battleMembers().length;
        for (let i = 0; a && i < n; i++) {
            if ($gameParty.memberAtStatusIndex(i) === a) { omorids.tapTarget("actor", i); return true; }
        }
    }
    return false;
};
/** The enemy whose sprite is at game (x, y), front-most first (later sprites draw on top). */
omorids.enemyAt = (s, x, y) => {
    const sprites = (s._spriteset && s._spriteset._enemySprites) || [];
    for (let k = sprites.length - 1; k >= 0; k--) {
        const sp = sprites[k];
        if (!sp || !sp._battler || !sp.visible || !sp.bitmap || !sp._battler.isAlive()) continue;
        const b = sp.getBounds();
        if (x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height) return sp._battler;
    }
    return null;
};
/** The friend whose battle status box is at game (x, y). */
omorids.faceAt = (s, x, y) => {
    for (const fw of s._faceWindows || []) {
        if (!fw || !fw.actor || !fw.visible) continue;
        if (x >= fw.x && x < fw.x + fw.width && y >= fw.y && y < fw.y + fw.height) return fw.actor();
    }
    return null;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-touch-targets",
    patch: () => {
        // OMORI leaves the game's TouchInput dead (checked: pointer events reach the page,
        // TouchInput.x stays 0), so listen ourselves and convert with the game's own
        // Graphics.pageToCanvasX/Y. The tap is handled on the next battle frame.
        let pending = null;
        document.addEventListener("pointerdown", (e) => {
            try {
                if (!(SceneManager._scene instanceof Scene_Battle)) return;
                pending = { x: Graphics.pageToCanvasX(e.pageX), y: Graphics.pageToCanvasY(e.pageY) };
            } catch (err) {}
        }, true);
        const update = Scene_Battle.prototype.update;
        Scene_Battle.prototype.update = function () {
            if (pending) {
                const p = pending;
                pending = null;
                try { omorids.touchTarget(this, p.x, p.y); } catch (e) {}
            }
            return update.apply(this, arguments);
        };
    },
});

// TOUCH (OPTIONS → EXTRAS, player 2026-12-22): menu and dialogue tapping on the top screen.
// OMORI ships with RPG Maker's touch input switched off at the root: every TouchInput handler is
// wrapped in `this._touchInputEnabled && !Draggable.inEditMode`, a developer tool's switch, and
// `Draggable` itself isn't in the shipped game. Turning it on brings back RPG Maker's own menu
// tapping (tap = move the cursor there, tap the selected entry = OK) and tap-to-advance text.
// What we change on top of that:
//  - Tap-to-walk on the map stays off (scrapped by the player earlier).
//  - Hidden windows ignore taps: our battle buttons live on the 2nd screen, but the game's own
//    command windows are still active up top, just invisible.
//  - Battle targets keep our own tap handling (omorids-touch-targets below), which knows the
//    friend boxes, follow-up bubbles and side swaps; the game's target windows don't take taps.
//  - Tap outside the active menu = back (B), since RPG Maker's cancel is a two-finger tap. Not
//    in battle (taps there pick targets) and not on choice / number windows, where "cancel"
//    is an answer.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-touch",
    patch: () => {
        if (typeof window.Draggable === "undefined") window.Draggable = { inEditMode: false };
        const on = () => { try { return omorids.option("omoridsTouch") === 1; } catch (e) { return false; } };
        Object.defineProperty(TouchInput, "_touchInputEnabled", { configurable: true, get: on, set() {} });

        Scene_Map.prototype.processMapTouch = function () {};
        // No two-finger cancel (player, 0.6.52): on the map it opened the pause menu, and the
        // gesture zoomed the page. Tapping outside a menu is back instead (below).
        TouchInput.isCancelled = function () { return false; };

        const noBack = ["Window_ChoiceList", "Window_NumberInput", "Window_EventItem"];
        // Which menu opened which: a window activated after another's OK remembers that one, so
        // a tap on a menu you came from (the tabs while in AUDIO) stays "back".
        // Only an activation within a second of the OK counts (review 0.6.62: an OK that opened
        // nothing left lastOk set, and a much later activation got tagged with it).
        let lastOk = null, lastOkFrame = 0;
        const processOk = Window_Selectable.prototype.processOk;
        Window_Selectable.prototype.processOk = function () {
            lastOk = this;
            lastOkFrame = Graphics.frameCount;
            return processOk.apply(this, arguments);
        };
        const activate = Window_Selectable.prototype.activate;
        Window_Selectable.prototype.activate = function () {
            if (lastOk && lastOk !== this && !lastOk.active && Graphics.frameCount - lastOkFrame <= 60) this._omoridsFrom = lastOk;
            lastOk = null;
            return activate.apply(this, arguments);
        };
        const cameFrom = (w, p) => {
            for (let f = w._omoridsFrom, n = 0; f && n < 10; f = f._omoridsFrom, n++) if (f === p) return true;
            return false;
        };
        const shownPanelTouched = (active) => {
            let hit = null;
            const walk = (o) => {
                for (const c of o.children || []) {
                    if (hit) return;
                    if (c !== active && c instanceof Window_Selectable && !c.active && c.worldVisible &&
                        c.isOpen() && c.isTouchedInsideFrame()) { hit = c; return; }
                    walk(c);
                }
            };
            walk(SceneManager._scene);
            return !!hit && !cameFrom(active, hit);
        };
        const processTouch = Window_Selectable.prototype.processTouch;
        Window_Selectable.prototype.processTouch = function () {
            if (!this.worldVisible) { this._touching = false; return; }
            if (this.isOpenAndActive() && TouchInput.isTriggered() && !this.isTouchedInsideFrame() &&
                !(SceneManager._scene instanceof Scene_Battle) && !noBack.some((n) => window[n] && this instanceof window[n]) &&
                this.isCancelEnabled()) {
                // A tap on another menu panel that's showing (the AUDIO settings under the
                // highlighted AUDIO tab, the party under EQUIP) opens what's highlighted, like A;
                // only empty space is back (player, 0.6.60).
                // The tap is used up either way, so a window updating later this frame (the one
                // just re-activated) can't take it as a second back / open (review 0.6.62).
                const open = shownPanelTouched(this);
                TouchInput._triggered = false;
                if (open) {
                    if (this.isCurrentItemEnabled()) this.processOk();
                    else this.playBuzzerSound();
                    return;
                }
                this.processCancel();
                return;
            }
            return processTouch.apply(this, arguments);
        };
        // Text advance checks TouchInput.isRepeated(), which needs the finger still down on the next
        // frame: a quick tap missed it (tested with 0.6.50). The tap itself is enough.
        const msgTriggered = Window_Message.prototype.isTriggered;
        Window_Message.prototype.isTriggered = function () {
            return msgTriggered.apply(this, arguments) || (on() && TouchInput.isTriggered());
        };
        for (const n of ["Window_BattleEnemy", "Window_BattleActor"]) {
            if (window[n]) window[n].prototype.processTouch = function () {};
        }
        // OMORI draws some windows' rows lower than RPG Maker's row boxes
        // (customCursorRectTextYOffset, 28 px on the "Load this file? YES / NO" prompt under a
        // line of text), so a tap on NO hit nothing and a tap on YES hit NO's box (0.6.55).
        // Taps follow the drawn rows when the shift is half a row or more; smaller shifts (the
        // menus that already worked) are left alone.
        const hitTest = Window_Selectable.prototype.hitTest;
        Window_Selectable.prototype.hitTest = function (x, y) {
            const dy = this.customCursorRectTextYOffset ? this.customCursorRectTextYOffset() : 0;
            return hitTest.call(this, x, Math.abs(dy) * 2 >= this.itemHeight() ? y - dy : y);
        };

        // "SELECT WHO?" in the pause menu (EQUIP / SKILLS / POCKET / TAG): the selecting window is
        // 1×1 and the four members are child windows with the portrait drawn above each, so
        // every tap counted as outside = back (player, 0.6.58). A tap on a member's box or
        // portrait is that member (once = point, again = pick, like the other menus).
        const FACE = 110; // game px of portrait above each member box
        if (window.Window_OmoMainMenuPartyStatus) {
            const PS = Window_OmoMainMenuPartyStatus.prototype;
            const memberAt = function () {
                return (this._statusWindows || []).findIndex((w) => {
                    if (!w.worldVisible) return false;
                    const p = w.worldTransform.applyInverse(new PIXI.Point(TouchInput.x, TouchInput.y));
                    return p.x >= 0 && p.x < w.width && p.y >= -FACE && p.y < w.height;
                });
            };
            PS.isTouchedInsideFrame = function () { return memberAt.call(this) >= 0; };
            PS.hitTest = function () { return memberAt.call(this); };
        }

        // AUDIO volume bars slide with the finger (player, 0.6.59: "it might be nice to be able to
        // slide music volumes"). Each bar is two 400 px sprites at row x + 60, y + 50, 4 px per
        // percent (createVolumeBars); touching one picks that row and sets the volume where the
        // finger is, dragging keeps setting it, through the game's own updateVolumeBar (which
        // writes ConfigManager, so it's heard straight away and saved like the buttons).
        if (window.Window_OmoMenuOptionsAudio) {
            const AP = Window_OmoMenuOptionsAudio.prototype;
            const barAt = function (p) {
                const s = this._volumeSprites || [];
                for (let i = 0; i * 2 < s.length; i++) {
                    const b = s[i * 2];
                    if (p.x >= b.x - 16 && p.x <= b.x + 416 && p.y >= b.y - 24 && p.y <= b.y + 44) return i;
                }
                return -1;
            };
            const setFrom = function (i, p) {
                const data = this._optionsList && this._optionsList[i];
                const b = this._volumeSprites[i * 2];
                if (!data || !b) return;
                const v = Math.max(0, Math.min(100, Math.round((p.x - b.x) / 4)));
                if (v === data.volume) return;
                data.volume = v;
                this.updateVolumeBar(i, v);
            };
            const audioTouch = AP.processTouch;
            AP.processTouch = function () {
                if (!on() || !this.isOpenAndActive()) { this._omoridsBar = -1; return audioTouch.apply(this, arguments); }
                const p = this.worldTransform.applyInverse(new PIXI.Point(TouchInput.x, TouchInput.y));
                if (TouchInput.isTriggered()) {
                    const i = barAt.call(this, p);
                    if (i >= 0) {
                        if (i !== this.index()) { this.select(i); SoundManager.playCursor(); }
                        this._omoridsBar = i;
                        setFrom.call(this, i, p);
                        return;
                    }
                }
                if (this._omoridsBar >= 0) {
                    if (TouchInput.isPressed()) { setFrom.call(this, this._omoridsBar, p); return; }
                    this._omoridsBar = -1;
                    return;
                }
                return audioTouch.apply(this, arguments);
            };
        }

        // Option values take taps (player, 0.6.61: "make tapping option values change them too").
        // GENERAL and our EXTRAS (same class) draw value n of a row at x + 100 + n × spacing,
        // y + 35 (drawOptionSegment), the hand 35 px left of it. A tap on a value picks that row
        // and value through the game's own processOptionCommand, as left / right would.
        if (window.Window_OmoMenuOptionsGeneral) {
            const GP = Window_OmoMenuOptionsGeneral.prototype;
            const valueAt = function (x, y) {
                for (let row = this.topRow(); row < this.maxItems(); row++) {
                    const data = this._optionsList[row];
                    const r = this.itemRect(row);
                    if (!data || !data.options || y < r.y + 28 || y > r.y + 66) continue;
                    const n = data.options.length;
                    if (!n || !(data.spacing > 0)) return null; // never write NaN (review 0.6.62)
                    const left = r.x + 100 - 40;
                    const right = r.x + 100 + (n - 1) * data.spacing + Math.max(60, this.textWidth(String(data.options[n - 1])) + 10);
                    if (x < left || x > right) return null;
                    let v = Math.floor((x - left) / data.spacing);
                    v = Math.max(0, Math.min(n - 1, v));
                    return { row, v };
                }
                return null;
            };
            const onTouch = GP.onTouch;
            GP.onTouch = function (triggered) {
                if (triggered && on()) {
                    const hit = valueAt.call(this, this.canvasToLocalX(TouchInput.x) - this.padding, this.canvasToLocalY(TouchInput.y) - this.padding);
                    if (hit) {
                        if (hit.row !== this.index()) this.select(hit.row);
                        const data = this._optionsList[hit.row];
                        if (data.index !== hit.v) {
                            data.index = hit.v;
                            this.processOptionCommand();
                            SoundManager.playCursor();
                        }
                        this.updateCursor();
                        return;
                    }
                }
                return onTouch.apply(this, arguments);
            };
        }

        omorids.touchOn = on;
    },
});

// SKILL / SNACK / TOY list on the 2nd screen (player's pick, 2026-12-03): the rows of the game's
// own list window while it's open (Scene_Battle._skillWindow: Window_BattleSkill, _data = the
// skills, isEnabled = enough JUICE; _itemWindow: Window_BattleItem, _category "snacks"/"toys").
// One tap = select + OK, like the cursor + A (the game buzzes for a disabled row itself).
omorids.listWindow = () => {
    const s = SceneManager._scene;
    if (!(s instanceof Scene_Battle)) return null;
    if (s._skillWindow && s._skillWindow.active) return s._skillWindow;
    if (s._itemWindow && s._itemWindow.active) return s._itemWindow;
    return null;
};
omorids.listState = () => {
    if (!omorids.commandsOnSecondScreen()) return null;
    const w = omorids.listWindow();
    if (!w) return null;
    const skill = w === SceneManager._scene._skillWindow;
    // Snack descriptions are "<heal line><br><flavour>": the first line only (player, 2026-12-04).
    const clean = (t) => String(t || "").split(/<br\s*\/?>/i)[0].replace(/\\[a-z]+\[\d+\]/gi, "").replace(/\nCost: ?\d+\s*$/i, "").replace(/\s+/g, " ").trim();
    return {
        kind: skill ? "skill" : (w._category === "toys" ? "toys" : "snacks"),
        index: w.index(),
        items: (w._data || []).map((it, i) => it ? {
            i: i,
            name: String(it.name || "").trim(),
            cost: skill && w._actor ? w._actor.skillMpCost(it) : -1,
            count: skill ? -1 : $gameParty.numItems(it),
            ok: !!w.isEnabled(it),
            desc: clean(it.description),
        } : null).filter((x) => x),
    };
};
omorids.tapListItem = (i) => {
    const w = omorids.listWindow();
    if (!w || i < 0 || i >= w.maxItems()) return;
    if (w.index() !== i) w.select(i);
    w.processOk();
};

// Follow-ups (ACTIVE CHAIN SKILLS): after a friend's ATTACK the battle log waits 120 frames
// (params.minimunInputTime) in _waitMode "chainSkillInput"; updateChainkSkillInput checks
// Input.isTriggered(dir) for each of the chain window's _chainSkills ([dir, skill]) the friend can
// use, then sets chainInput and selects the bubble. A tap (top-screen bubble or the 2nd screen)
// feeds that one direction into the game's own check for one frame, so every rule stays the game's.
omorids.CHAIN_DIRS = ["up", "right", "down", "left"];
omorids.chainPending = null;
// Open from the battle log's showChainSkillList (bubbles shown: an actor's skill with follow-ups,
// switch 41 off) to its hideChainSkillList; the game checks the input during the whole attack
// animation, not only in its short "chainSkillInput" wait (checked: 9 of 511 input frames).
omorids.chainOpen = false;
omorids.chainWaiting = () => {
    const cw = BattleManager._activeChainSkillWindow;
    return !!(omorids.chainOpen && SceneManager._scene instanceof Scene_Battle && cw && cw._chainSkills && cw._chainSkills.length);
};
omorids.chainState = () => {
    if (!omorids.chainWaiting()) return null;
    const cw = BattleManager._activeChainSkillWindow;
    const a = cw._battler;
    return {
        actorId: a && a.actorId ? a.actorId() : 0,
        picked: cw.chainInput || "",
        options: cw._chainSkills.map((c) => ({
            dir: c[0],
            name: String(c[1].name).replace(/\s+CHECK\s*$/i, "").replace(/\s*\(\d\)\s*$/, "").trim(),
            cost: Number(c[1].meta.EnergyCost) || 0,
            ready: !!(a && a.canUse(c[1])),
            // The game's bubble art (img/system/ACS_Bubble, 7x2), as setupACSBubbles picks it.
            icon: (c[1].meta.ChainSkillEnergyRelease && $gameParty.stressEnergyCount >= 10)
                ? ($gameParty.size() === 1 ? 3 : 2)
                : (c[1].meta.ChainSkillIcon === undefined ? 0 : Number(c[1].meta.ChainSkillIcon) || 0),
        })),
    };
};
omorids.chainTap = (d) => {
    const dir = typeof d === "number" ? omorids.CHAIN_DIRS[d] : d;
    if (dir && omorids.chainWaiting() && !BattleManager._activeChainSkillWindow.chainInput) omorids.chainPending = dir;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-chain-taps",
    patch: () => {
        const owner = (name) => {
            let p = Window_BattleLog.prototype;
            while (p && !Object.prototype.hasOwnProperty.call(p, name)) p = Object.getPrototypeOf(p);
            return p;
        };
        const showP = owner("showChainSkillList"), hideP = owner("hideChainSkillList");
        if (showP) {
            const show = showP.showChainSkillList;
            showP.showChainSkillList = function (subject, skill) {
                const r = show.apply(this, arguments);
                try {
                    const cw = BattleManager._activeChainSkillWindow;
                    omorids.chainOpen = !$gameSwitches.value(41) && !!subject && subject.isActor() &&
                        DataManager.isSkill(skill) && !!cw && cw._chainSkills.length > 0;
                } catch (e) {}
                return r;
            };
        }
        if (hideP) {
            const hide = hideP.hideChainSkillList;
            hideP.hideChainSkillList = function () {
                omorids.chainOpen = false;
                return hide.apply(this, arguments);
            };
        }
        const term = Scene_Battle.prototype.terminate;
        Scene_Battle.prototype.terminate = function () {
            omorids.chainOpen = false;
            return term.apply(this, arguments);
        };
        const proto = owner("updateChainkSkillInput");
        if (!proto) return;
        const upd = proto.updateChainkSkillInput;
        proto.updateChainkSkillInput = function () {
            const dir = omorids.chainPending;
            if (!dir) return upd.apply(this, arguments);
            omorids.chainPending = null;
            const trig = Input.isTriggered;
            Input.isTriggered = function (k) { return k === dir || trig.apply(Input, arguments); };
            try { return upd.apply(this, arguments); } finally { Input.isTriggered = trig; }
        };
    },
});

/** SWITCH SIDE: the game's own enemies ↔ friends swap (SHIFT), for actions that allow it. */
omorids.swapTargets = () => {
    const s = SceneManager._scene;
    if (!s) return;
    const w = s._enemyWindow && s._enemyWindow.active ? s._enemyWindow : (s._actorWindow && s._actorWindow.active ? s._actorWindow : null);
    if (w && w._groupTargetSwap) w._groupTargetSwap();
};

/** Would the game be showing a clam counter right now? */
omorids.clamsUp = () =>
    omorids.goldWindows.some((w) => w._omoridsScene === SceneManager._scene && w.openness > 0 && !w._closing);

// 3c. Party: level, HP/JUICE, gear, equipped skills with JUICE cost.
/**
 * The actor's portrait as the game draws it in the pause menu and battle status boxes
 * (Sprite_OmoMenuStatusFace): sheet img/faces/<battleStatusFaceName>, 106 px frames,
 * 3 animation frames per row, row = actor.statusFaceIndex() (follows the emotion).
 */
omorids.face = (a) => {
    try {
        const name = a.battleStatusFaceName && a.battleStatusFaceName();
        if (!name) return null;
        return { sheet: String(name).trim(), row: a.statusFaceIndex ? a.statusFaceIndex() : 0 };
    } catch (e) {
        return null;
    }
};

//     Like OMORI's pause menu (Window_OmoMainMenuActorStatus.refresh): EXP rate within the
//     current level; the menu hides LVL/EXP in Faraway (world 2), so exp = -1 there.
// The item's icon as the game draws it (Window_Base.drawItemIcon): system sheet
// (itemWeapons 9×5, itemCharms 7×13, …) cut into columns × rows, cell = IconIndex.
omorids.itemIcon = (item) => {
    if (!item || !DataManager.getItemIconGraphicsData) return null;
    const d = DataManager.getItemIconGraphicsData(item);
    if (!d || !d.name) return null;
    return { sheet: "img/system/" + d.name, index: d.index || 0, rows: d.rows || 1, cols: d.columns || 1 };
};

// 3g. SNACKs from the 2nd screen, the way OMORI's item menu uses them (Scene_OmoMenuItem →
//     Scene_ItemBase): user = the movable member with the best pharmacology (pha), a
//     Game_Action with the item, applied to the chosen member (or everyone for "all" items),
//     the item used up via user.useItem, the menu's heal sound per animation. Only the SNACK
//     list (DataManager.isConsumableItem, not HideInMenu) and only items that work in the menu
//     (user.canUse checks the occasion). Items the menu treats specially (Bestiary, AlbumGroup,
//     NoTarget, BeforeApplyEval) stay in the game's own menu. Only on the map while the player
//     is free, so it never interrupts a scene.
omorids.canUseItems = () =>
    SceneManager._scene instanceof Scene_Map && !SceneManager.isSceneChanging() &&
    !$gameMessage.isBusy() && !$gameMap.isEventRunning();
omorids.itemUser = () => {
    const members = $gameParty.movableMembers();
    let best = members[0], pha = 0;
    for (const m of members) if (m.pha > pha) { pha = m.pha; best = m; }
    return best;
};
omorids.isMenuSnack = (item) =>
    !!item && DataManager.isItem(item) && DataManager.isConsumableItem(item) && !item.meta.HideInMenu &&
    !item.meta.Bestiary && !item.meta.AlbumGroup && !item.meta.NoTarget && !item.meta.BeforeApplyEval;
omorids.snacks = () => {
    const user = omorids.itemUser();
    if (!user) return [];
    return $gameParty.items()
        .filter((it) => omorids.isMenuSnack(it) && user.canUse(it))
        .sort((a, b) => (a.meta.ListIndex === undefined ? a.id : Number(a.meta.ListIndex)) -
            (b.meta.ListIndex === undefined ? b.id : Number(b.meta.ListIndex)))
        .map((it) => {
            const action = new Game_Action(user);
            action.setItemObject(it);
            return {
                id: it.id,
                name: it.name,
                count: $gameParty.numItems(it),
                text: omorids.cleanText(it.description),
                icon: omorids.itemIcon(it),
                all: action.isForAll(),
            };
        });
};
omorids.lastUse = null;
omorids.useSnack = (itemId, actorId) => {
    const item = $dataItems[itemId];
    const report = (ok, results) => {
        omorids.lastUse = { seq: (omorids.lastUse ? omorids.lastUse.seq : 0) + 1, item: item ? item.name : "", ok: ok, results: results || [] };
        return ok;
    };
    if (!omorids.canUseItems() || !omorids.isMenuSnack(item) || !$gameParty.hasItem(item)) return report(false);
    const user = omorids.itemUser();
    if (!user || !user.canUse(item)) { SoundManager.playBuzzer(); return report(false); }
    const action = new Game_Action(user);
    action.setItemObject(item);
    const targets = action.isForAll() ? $gameParty.members() : [$gameActors.actor(actorId)].filter((a) => a && $gameParty.members().includes(a));
    // Scene_ItemBase.isItemEffectsValid: some target would actually be affected.
    if (!targets.length || !targets.some((t) => action.testApply(t))) { SoundManager.playBuzzer(); return report(false); }
    const before = targets.map((t) => [t.hp, t.mp]);
    user.useItem(item);
    for (const t of targets) for (let i = 0; i < action.numRepeats(); i++) action.apply(t);
    action.applyGlobal();
    if (item.animationId === 212 || item.animationId === 114) AudioManager.playSe({ name: "BA_Heart_Heal", volume: 90, pitch: 100, pan: 0 });
    else if (item.animationId === 213) AudioManager.playSe({ name: "BA_heal_juice", volume: 90, pitch: 100, pan: 0 });
    else SoundManager.playUseItem();
    $gamePlayer.refresh();
    return report(true, targets.map((t, i) => ({ name: t.name(), hp: t.hp - before[i][0], mp: t.mp - before[i][1] })));
};

// 3g2. ITEMS tab and shop mode (player's pick, 2026-12-22, options B + C).
//      Inventory = OMORI's item menu (Omori Main Menu - Scene Item.js): three categories from
//      LanguageManager.getPluginText('itemMenu', 'categories'), Window_OmoMenuItemList.includes
//      (isItem, not HideInMenu; consumables / toys / important by DataManager.isConsumableItem /
//      isToyItem / isKeyItem), sorted by meta.ListIndex else id, IMPORTANT then by
//      meta.ItemPriority (high first). Rebuilt only when $gameParty._items changes.
omorids.invCache = { sig: null, value: null };
omorids.inventory = () => {
    const sig = JSON.stringify($gameParty._items);
    if (sig === omorids.invCache.sig) return omorids.invCache.value;
    let names = null;
    try { names = LanguageManager.getPluginText("itemMenu", "categories"); } catch (e) { names = null; }
    const order = (a, b) => (a.meta.ListIndex === undefined ? a.id : Number(a.meta.ListIndex)) -
        (b.meta.ListIndex === undefined ? b.id : Number(b.meta.ListIndex));
    const prio = (it) => (it.meta.ItemPriority ? parseInt(it.meta.ItemPriority) : 0);
    const items = $gameParty.allItems().filter((it) => it && DataManager.isItem(it) && !it.meta.HideInMenu);
    const cat = (i, test, key) => {
        const list = items.filter(test).sort(order);
        if (key) list.sort((a, b) => prio(b) - prio(a));
        return {
            label: String((names && names[i]) || ["SNACKS", "TOYS", "IMPORTANT"][i]).toUpperCase(),
            items: list.map((it) => ({
                id: it.id,
                name: it.name,
                count: $gameParty.numItems(it),
                text: omorids.cleanText(it.description),
                icon: omorids.itemIcon(it),
            })),
        };
    };
    const value = [
        cat(0, (it) => DataManager.isConsumableItem(it)),
        cat(1, (it) => !!DataManager.isToyItem && DataManager.isToyItem(it)),
        cat(2, (it) => DataManager.isKeyItem(it), true),
    ];
    omorids.invCache = { sig: sig, value: value };
    return value;
};
//      Shop (Omori Item Shop.js, also the mailbox shop): what its list window holds (_data:
//      buying = $gameTemp._shopData.goods, price goods[3] or item.price; selling = your own
//      items with a price), the price as it draws it (price(i): halved when selling), the
//      currency it draws (worldCurrencyUnit), and the row the cursor is on while the list is
//      active. "have" = in the bag (numItems; the shop caps buying at 99 - numItems).
omorids.shop = () => {
    const sc = SceneManager._scene;
    if (typeof Scene_OmoriItemShop === "undefined" || !(sc instanceof Scene_OmoriItemShop)) return null;
    const w = sc._itemListWindow, d = $gameTemp._shopData;
    if (!w || !d) return null;
    const data = w._data || [];
    return {
        buy: d.shopType === 0,
        unit: w.worldCurrencyUnit ? String(w.worldCurrencyUnit()) : "",
        sel: w.active ? w.index() : -1,
        // Map before filtering: price(i) and sel are indexes into the window's own _data.
        goods: data.map((g, i) => g && g.item ? {
            kind: DataManager.isWeapon(g.item) ? "w" : DataManager.isArmor(g.item) ? "a" : "i",
            id: g.item.id,
            name: g.item.name,
            icon: omorids.itemIcon(g.item),
            text: omorids.cleanText(g.item.description),
            price: w.price(i),
            have: $gameParty.numItems(g.item),
        } : null),
    };
};

// 3h. Gear from the 2nd screen, the way OMORI's equip menu works (Omori Main Menu - Scene
//     Equip.js): two slots (weapon, charm), named by $dataSystem.equipTypes; a slot can't change
//     when !isEquipChangeOk(slot) or isEquipTypeLocked(etype) (the menu buzzes); choices = party
//     items of that equip type the member canEquip, plus "remove" (the menu lists null too);
//     preview = deep copy with forceChangeEquip, the menu's stats (HEART, JUICE, ATK, DEF, SPD,
//     LUCK, HIT); equipping = changeEquip (swaps with the inventory) + the equip sound.
omorids.EQUIP_PARAMS = [0, 1, 2, 3, 6, 7, [100, 8]]; // Window_OmoMenuEquipStatus._params
omorids.gearItem = (it) => ({
    kind: DataManager.isWeapon(it) ? "w" : "a",
    id: it.id,
    name: it.name,
    icon: omorids.itemIcon(it),
    text: omorids.cleanText(it.description),
    count: $gameParty.numItems(it),
});
omorids.gear = () => $gameParty.members().map((a) => ({
    actorId: a.actorId(),
    slots: a.equipSlots().slice(0, 2).map((etype, slot) => {
        const cur = a.equips()[slot];
        const locked = !a.isEquipChangeOk(slot) || a.isEquipTypeLocked(etype);
        return {
            slot: slot,
            label: String(($dataSystem.equipTypes && $dataSystem.equipTypes[etype]) || (slot === 0 ? "WEAPON" : "CHARM")).toUpperCase(),
            current: cur ? omorids.gearItem(cur) : null,
            locked: locked,
            options: locked ? [] : $gameParty.equipItems()
                .filter((it) => it.etypeId === etype && a.canEquip(it))
                .map(omorids.gearItem),
        };
    }),
}));
omorids.equipItemOf = (kind, id) => (kind === "w" ? $dataWeapons[id] : kind === "a" ? $dataArmors[id] : null) || null;
omorids.equipStats = (actor) => omorids.EQUIP_PARAMS.map((p) => {
    const sub = Array.isArray(p) ? p[1] : null;
    const id = Array.isArray(p) ? p[0] : p;
    let name = String(TextManager.param(sub !== null ? sub : id));
    if (name.toLowerCase() === "max hp") name = "HEART";
    if (name.toLowerCase() === "max mp") name = "JUICE";
    const value = id >= 200 ? actor.sparam(id - 200) : id >= 100 ? Math.round(actor.xparam(id - 100) * 100) : actor.param(id);
    return { name: name.toUpperCase(), value: value };
});
omorids.equipPreview = null;
omorids.previewEquip = (actorId, slot, kind, id) => {
    const a = $gameActors.actor(actorId);
    if (!a) return;
    const temp = JsonEx.makeDeepCopy(a);
    temp.forceChangeEquip(slot, omorids.equipItemOf(kind, id));
    const now = omorids.equipStats(a), next = omorids.equipStats(temp);
    omorids.equipPreview = {
        actorId: actorId, slot: slot, key: kind + ":" + (id || 0),
        stats: now.map((s, i) => ({ name: s.name, now: s.value, next: next[i].value })),
    };
};
omorids.equip = (actorId, slot, kind, id) => {
    const a = $gameActors.actor(actorId);
    if (!a || !omorids.canUseItems() || !$gameParty.members().includes(a)) return false;
    const etype = a.equipSlots()[slot];
    const item = omorids.equipItemOf(kind, id);
    if (!a.isEquipChangeOk(slot) || a.isEquipTypeLocked(etype) ||
        (item && (!$gameParty.hasItem(item) || item.etypeId !== etype || !a.canEquip(item)))) {
        SoundManager.playBuzzer();
        return false;
    }
    SoundManager.playEquip();
    a.changeEquip(slot, item);
    $gamePlayer.refresh();
    omorids.previewEquip(actorId, slot, kind, id);
    return true;
};

omorids.party = () =>
    $gameParty.members().map((a) => ({
        actorId: a.actorId(),
        name: a.name(),
        level: a.level,
        exp: SceneManager.currentWorldIndex() === 2 ? -1 : (() => {
            const base = a.currentLevelExp();
            const next = a.nextLevelExp() - base;
            return next > 0 ? Math.min(1, (a.currentExp() - base) / next) : 1;
        })(),
        atk: a.atk, def: a.def, agi: a.agi, luk: a.luk,
        face: omorids.face(a),
        hp: a.hp, mhp: a.mhp, mp: a.mp, mmp: a.mmp,
        weapon: a.equips()[0] ? a.equips()[0].name : null,
        charm: a.equips()[1] ? a.equips()[1].name : null,
        weaponIcon: omorids.itemIcon(a.equips()[0]),
        charmIcon: omorids.itemIcon(a.equips()[1]),
        skills: (a._equippedSkills || [])
            .filter((id) => id > 0 && $dataSkills[id])
            .map((id) => ({ name: $dataSkills[id].name, cost: a.skillMpCost($dataSkills[id]) })),
    }));

// ── 3k. Big battle animations on the 2nd screen ──────────────────────────────
// RELEASE ENERGY (common event 912) and similar moments are a full-screen picture with custom
// frames (Custom Picture Controls.js: setupPictureCustomFrames + setPictureAnimation, stepped
// in Game_Picture.update; opacity faded by Move Picture). We mirror what the game shows: while
// a battle has a picture whose current frame is screen-sized (≥ 600×440 of the 640×480 game),
// its name, frame rect and opacity go to the app each game frame they change (so it stays in
// step at any speed); the app draws the same crop from the player's own img/pictures.
omorids.MIRROR_PICTURES = false;
omorids.battlePicture = () => {
    if (!$gameParty.inBattle()) return null;
    const max = $gameScreen.maxPictures();
    for (let id = max; id >= 1; id--) { // topmost first
        const p = $gameScreen.picture(id);
        if (!p || !p._frameData || !p.name()) continue;
        const f = p.customFrame();
        if (!f || f.width < 600 || f.height < 440) continue;
        return { id: id, name: p.name(), x: f.x, y: f.y, w: f.width, h: f.height, opacity: Math.round(p.opacity()) };
    }
    return null;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-picture",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.battlePicture) return;
        // Off since 0.3.17: the player wants RELEASE ENERGY's opening picture on the top screen
        // only, and its hits (a battle animation, 3m below) on the 2nd screen instead.
        if (!omorids.MIRROR_PICTURES) return;
        let last = "";
        const send = (json) => {
            if (json === last) return;
            last = json;
            omoridsNative.battlePicture(json);
        };
        const update = Scene_Battle.prototype.update;
        Scene_Battle.prototype.update = function () {
            update.apply(this, arguments);
            try {
                const p = omorids.battlePicture();
                send(p ? JSON.stringify(p) : "");
            } catch (e) {}
        };
        // Leaving the battle (won, fled, game over): clear it.
        const terminate = Scene_Battle.prototype.terminate;
        Scene_Battle.prototype.terminate = function () {
            send("");
            return terminate.apply(this, arguments);
        };
    },
});

// ── 3n. Battle encounter transition on the 2nd screen ────────────────────────
// Every "★ Encounter (…)" common event (85–97) plays the same way on the map: a transition
// picture (68 / 69 / 80; bt_general = a dithered black curtain, bt_faraway, bt_blackspace,
// battle_transition_curtain, humphrey_border, …) is shown and moved over the screen in 10–30
// frames, the screen tone goes to black (Tint Screen -255), then Battle Processing. We mirror
// it (player's ask, 2026-12-03): while such a picture is on screen during Scene_Map, its name,
// position, scale and opacity, plus how dark the screen tone is, go to the app every frame they
// change; "" once it's gone. The app keeps its screen black until the battle screen arrives.
omorids.ENCOUNTER_PICTURE = /^(bt_|battle_transition|humphrey_border)/i;
// Fear effects ride along (player, 2026-12-04: "show the hands creeping up on the 2nd screen
// too"): FEAR OF HEIGHTS (map 322 ev16) fades in fear_hands_effect_2 over ~16 s while it
// shrinks 150% → 65% as you walk down the stairs; the VERTIGO / CRIPPLE / SUFFOCATE animations
// (CE955–957) and Drag Down use fear_hands_effect, fear_spiders_effect, fear_hair,
// fear_drowning_*. Their dark_overlay goes along while a fear picture is up. No black hold
// afterwards (fear: true); the map stays underneath. The hands the player meant (2026-12-05)
// are FEAR_HANDS_2 (ev13, frame-animated, moves closer as you near the bottom); FEAR_HANDS
// (ev21) is the small variant. Both match FEAR_PICTURE too.
omorids.FEAR_PICTURE = /^fear_/i;
omorids.encounterState = () => {
    const pics = [];
    const fearUp = $gameScreen._pictures.some((p) => p && p.name() && omorids.FEAR_PICTURE.test(p.name()));
    let encounter = false;
    for (let id = 1; id <= $gameScreen.maxPictures(); id++) {
        const p = $gameScreen.picture(id);
        if (!p || !p.name()) continue;
        const enc = omorids.ENCOUNTER_PICTURE.test(p.name());
        if (!enc && !(fearUp && (omorids.FEAR_PICTURE.test(p.name()) || /^dark_overlay/i.test(p.name())))) continue;
        if (enc) encounter = true;
        const pic = {
            name: p.name(), x: Math.round(p.x()), y: Math.round(p.y()), origin: p.origin(),
            sx: p.scaleX(), sy: p.scaleY(), opacity: Math.round(p.opacity()),
        };
        // Frame-animated pictures (FEAR_HANDS_2 on the FEAR OF HEIGHTS stairs, map 322 ev13:
        // 3 frames of 150x550 cycling every 4 frames = the hands wrinkling): the current frame.
        if (p._frameData && p._frameData.frames && p._frameData.frames.length) {
            const f = p.customFrame();
            if (f) pic.frame = [f.x, f.y, f.width, f.height];
        }
        // The game runs its fear pictures through a displacement filter (createFilter
        // hand/hair displacement 50xx, target = that picture); the app wobbles them instead.
        if (omorids.FEAR_PICTURE.test(p.name())) pic.wobble = true;
        pics.push(pic);
    }
    if (!pics.length) return null;
    const t = $gameScreen.tone() || [0, 0, 0, 0];
    const dark = Math.max(0, Math.min(1, -Math.max(t[0], t[1], t[2]) / 255));
    return { pics: pics, dark: Math.round(dark * 100) / 100, fear: !encounter };
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-encounter",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.encounter) return;
        let last = "";
        const send = (json) => {
            if (json === last) return;
            last = json;
            omoridsNative.encounter(json);
        };
        const update = Scene_Map.prototype.update;
        Scene_Map.prototype.update = function () {
            update.apply(this, arguments);
            try {
                const s = omorids.encounterState();
                send(s ? JSON.stringify(s) : "");
            } catch (e) {}
        };
        const terminate = Scene_Map.prototype.terminate;
        Scene_Map.prototype.terminate = function () {
            send("");
            return terminate.apply(this, arguments);
        };
    },
});

// ── 3m. RELEASE ENERGY's hits on the 2nd screen ──────────────────────────────
// After the opening picture, RELEASE ENERGY (CE937 → Force Action skill 53/54/55) plays battle
// animation 15 "ACS RELEASE ENERGY": a full-screen (position 3) RPG Maker animation, 102 frames,
// sheets a_last_resort_alt / o_release_energy_alt, a pink screen flash + sound per friend's hit.
// When a battle animation whose name matches MIRROR_ANIMATIONS starts (Sprite_Animation.setup;
// a full-screen one only once, like the game), its data goes to the app once and the 2nd screen
// plays it with its own clock at the same rate and game speed (player's ask, 2026-12-02).
omorids.MIRROR_ANIMATIONS = /RELEASE ENERGY/i;
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-animations",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.battleAnimation) return;
        const setup = Sprite_Animation.prototype.setup;
        Sprite_Animation.prototype.setup = function (target, animation, mirror, delay) {
            setup.apply(this, arguments);
            try {
                if (this._duplicated || !animation || !$gameParty.inBattle()) return;
                if (!omorids.MIRROR_ANIMATIONS.test(animation.name || "")) return;
                omoridsNative.battleAnimation(JSON.stringify({
                    id: animation.id,
                    sheet1: animation.animation1Name ? "img/animations/" + animation.animation1Name : "",
                    sheet2: animation.animation2Name ? "img/animations/" + animation.animation2Name : "",
                    position: animation.position,
                    rate: this._rate || 4,
                    delay: delay || 0,
                    mirror: !!mirror,
                    speed: omorids.appliedSpeed || 1,
                    frames: animation.frames,
                    flashes: (animation.timings || []).filter((t) => t.flashScope === 2)
                        .map((t) => ({ frame: t.frame, color: t.flashColor, duration: t.flashDuration })),
                }));
            } catch (e) {}
        };
    },
});

// ── 3p. Attack / skill effects on the 2nd screen ─────────────────────────────
// Roadmap (player, 2026-12-04): the battle animations the top screen plays on a foe or friend
// (OMORI BASIC ATTACK, KEL BASIC ATTACK, enemy hits "ATTACK SOLID" on a friend's face box, skill
// effects…) also play on the 2nd screen, over a card of who got hit. Hooked at
// Game_Battler.startAnimation, called once per target with the battler itself (checked live:
// foe hits target a Sprite_Enemy child, friend hits a Sprite_BattleFaceAnimation, which has no
// link back to its actor). Full-screen ones (position 3: RELEASE ENERGY…) keep 3m's route.
// Rate = Yanfly.Param.AnimationRate (4), like Sprite_Animation.setupRate.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-battle-hits",
    patch: () => {
        if (!window.omoridsNative || !omoridsNative.battleHit) return;
        const start = Game_Battler.prototype.startAnimation;
        Game_Battler.prototype.startAnimation = function (animationId, mirror, delay) {
            start.apply(this, arguments);
            try {
                const a = $dataAnimations[animationId];
                if (!a || a.position === 3 || !a.frames || !a.frames.length || !$gameParty.inBattle()) return;
                // Only a foe's attack on a friend (player, 2026-12-05): hits on foes are left to
                // the top screen, the 2nd screen already has the follow-up bubbles then.
                const subject = BattleManager._subject;
                if (this.isEnemy() || !subject || !subject.isEnemy()) return;
                const enemy = false;
                omoridsNative.battleHit(JSON.stringify({
                    id: a.id,
                    sheet1: a.animation1Name ? "img/animations/" + a.animation1Name : "",
                    sheet2: a.animation2Name ? "img/animations/" + a.animation2Name : "",
                    position: a.position,
                    rate: (window.Yanfly && Yanfly.Param && Yanfly.Param.AnimationRate) || 4,
                    delay: delay || 0,
                    mirror: !!mirror,
                    speed: omorids.appliedSpeed || 1,
                    frames: a.frames,
                    flashes: [],
                    target: enemy ? "enemy" : "actor",
                    index: enemy ? this.index() : -1,
                    actorId: enemy ? 0 : this.actorId(),
                }));
            } catch (e) {}
        };
    },
});

// ── 3l. Story scenes: a quiet 2nd screen ─────────────────────────────────────
// OMORI's dialogue files are named by kind: story scenes come from "NN_cutscenes_*" files
// ("01_cutscenes_neighbors", "02_cutscenes_lostball"…), NPC chatter from "*_npc_dialogue_*",
// flavour from "*_flavor_text" etc. Every line goes through the ShowMessage plugin command
// (Text_Language_Processor.js → Game_Interpreter.commandShowLanguageMessage). Only lines from
// the main map event (or a common event it calls) count; parallel events don't. Per run of the
// main event (reset when it starts a new event) we count the lines it actually showed:
//   - CUTSCENE: a line from a cutscenes file (31 files, 01_cutscenes_neighbors …
//     29_cutscenes_basilsplea). Straight away when the event started by itself / by touch
//     (autorun, player/event touch, common events); from the 3rd line when the player started
//     it with A (some cutscene files have one-liners, e.g. inspecting a door).
//   - LONG DIALOGUE: any other dialogue, from its 3rd line (party banter, MARI, side quests,
//     the photo memories `basils_finalmemories`…). 7,871 of 9,535 non-cutscene event pages
//     have 1–2 lines: those stay on the normal screen.
// It lasts while that event runs, plus a short grace so a map change mid-scene doesn't flash.
omorids.STORY_FILE = /cutscene/i;
omorids.STORY_GRACE_MS = 1500;
omorids.LONG_LINES = 3;
omorids.runSeq = 0;
omorids.run = { id: 0, lines: 0, expected: 0, cut: 0, selfStarted: true };
// Look-ahead, so a long conversation is known at its first line (not only at its 3rd): when a
// line shows, the game has already taken its branches, so count the lines still certain to
// come in the block it's in and after it (same or lower indent; a branch only taken sometimes
// sits at a deeper indent and doesn't count), plus those of common events called on that path.
omorids.isMessageCommand = (c) => c && c.code === 356 && /^ShowMessage /.test(c.parameters[0]);
omorids.countAhead = (list, from, depth) => {
    if (!list || depth > 5) return 0;
    let min = list[from - 1] ? list[from - 1].indent : (list[from] ? list[from].indent : 0);
    let n = 0;
    for (let j = from; j < list.length; j++) {
        const c = list[j];
        if (c.indent < min) min = c.indent;
        if (c.indent !== min) continue;
        if (c.code === 115) break; // Exit Event Processing
        if (omorids.isMessageCommand(c)) n++;
        else if (c.code === 117 && $dataCommonEvents[c.parameters[0]]) n += omorids.countAhead($dataCommonEvents[c.parameters[0]].list, 0, depth + 1);
    }
    return n;
};
/** Lines certain to follow the one showing now, along the main event and its called events. */
omorids.linesAhead = () => {
    let n = 0;
    let i = $gameMap._interpreter;
    for (let d = 0; i && d < 20; d++) {
        n += omorids.countAhead(i._list, i._index + 1, 0);
        i = i._childInterpreter;
    }
    return n;
};
omorids.storyKindNow = 0; // 0 none, 1 cutscene, 2 long dialogue (of the running event)
omorids.storyLastKind = 0;
omorids.storyEndedAt = 0;
omorids.inMainEvent = (interp) => {
    let i = typeof $gameMap !== "undefined" && $gameMap ? $gameMap._interpreter : null;
    for (let depth = 0; i && depth < 20; depth++) {
        if (i === interp) return true;
        i = i._childInterpreter;
    }
    return false;
};
omorids.classifyRun = () => {
    const r = omorids.run;
    const n = Math.max(r.lines, r.expected);
    if (r.cut > 0 && (r.selfStarted || n >= omorids.LONG_LINES)) return 1;
    if (n >= omorids.LONG_LINES) return 2;
    return 0;
};
/**
 * A video playing (ysp.VideoPlayer: the cutscene videos, e.g. "whitespace_something.webm" after
 * OMORI's STAB in White Space; 129 uses over the maps, almost all as id 1). Videos have no
 * dialogue lines, so the line count never saw them (player, 2026-12-03).
 */
omorids.videoPlaying = () => {
    try {
        const vp = window.ysp && ysp.VideoPlayer;
        if (!vp || !vp.getVideoById) return false;
        for (const id of [1, 2, 3, "video"]) {
            const v = vp.getVideoById(id);
            const src = v && v.texture && v.texture.baseTexture && v.texture.baseTexture.resource && v.texture.baseTexture.resource.source;
            if (src && !src.paused && !src.ended) return true;
        }
    } catch (e) {}
    return false;
};
/**
 * A scene told in pictures: a full-screen picture the running event put up itself. Many scenes
 * have no dialogue (or 1–3 lines), so the line count never saw them: the wake-ups after a STAB
 * (omori_wakeup_night/day, cut into 640x480 frames), before-bed scenes, Kel at the door, the
 * night living room with MARI at the window, horror pictures, BREAK interludes… (scan of all
 * 609 events that show pictures, 2026-12-04).
 * Not counted:
 * - map-wide layers: overlays/gradients/lighting ("lighting_overlay" is framed 640x480 too and up
 *   the whole time on PLAYER'S HOME (NIGHT)), parallax / ambience backgrounds, other blend modes;
 * - plain black/white fade screens and borders (transitions, not scenes);
 * - battle transitions (the encounter effect has its own handling);
 * - look-at views, where the map stays (player's call, 2026-12-04): mirrors, telescope /
 *   binocular / panorama views, area logos, drawings, signs, notes, photos, the laptop, the
 *   White Space door and lightbulb.
 * Only a picture shown during the current run counts (omorids.run.id), so a picture left up
 * from earlier never turns a later conversation into a scene.
 */
// breaktime_frame: the thin white border round the screen while playing cards with friends
// (NEIGHBOUR'S ROOM): a layer, stretched to the screen edges (player, 2026-12-05: a framed,
// dimmed 4:3 box in 0.5.32).
omorids.LAYER_PICTURE = /overlay|gradient|lighting|parallax|^!|^SW_(Ambience|Wide|BG|Thorns)|^pluto_(platform|party)|raintown_sky|(black|white)_screen|border|^breaktime_frame$|^bt_|^battle_|^release_(energy|stress)/i;
omorids.LOOK_PICTURE = /mirror|^view_|^area_logos$|^pictures_(fa|dw)_extra$|^DW_(bad_drawing|butt_certificate|cool_doodle|pluto_wanted|sw_quest_for_hearts|tvgirl_list)$|^dw_free_jobs$|^SW_Tier_List$|^(ancient_code|emotions_guide|recipe_for_disaster|pessis_thing|pessis_thing_no_bg|black_key)$|^family_photo_|^ws_(door|laptop)|^hangman_laptop$|^lightbulbs$/i;
omorids.scenePicture = (p) => {
    if (!p || !p._name || p.opacity() <= 0 || p.blendMode() !== 0) return false;
    if (p._omoridsRun !== omorids.run.id) return false;
    if (omorids.LAYER_PICTURE.test(p._name) || omorids.LOOK_PICTURE.test(p._name)) return false;
    const b = ImageManager.loadPicture(p._name);
    if (!b || !b.isReady()) return false;
    const f = p._frameData && p._frameData.frames && p._frameData.frames[0];
    const w = (f ? f.width : b.width) * Math.abs(p.scaleX()) / 100;
    const h = (f ? f.height : b.height) * Math.abs(p.scaleY()) / 100;
    return w >= 600 && h >= 440;
};
omorids.scenePicturePlaying = () => {
    try {
        if (typeof $gameScreen === "undefined" || !$gameScreen || !$gameMap.isEventRunning()) return false;
        return $gameScreen._pictures.some(omorids.scenePicture);
    } catch (e) {}
    return false;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-scene-pictures",
    patch: () => {
        // Which run put each picture up (-1 = none: shown while no blocking event ran).
        const show = Game_Screen.prototype.showPicture;
        Game_Screen.prototype.showPicture = function (pictureId) {
            const r = show.apply(this, arguments);
            try {
                const p = this.picture(pictureId);
                if (p) p._omoridsRun = $gameMap && $gameMap.isEventRunning() ? omorids.run.id : -1;
            } catch (e) {}
            return r;
        };
    },
});
/**
 * The STAB sequence is common events with no dialogue: CE34 "★ Stab Function" runs the stab
 * sprite animation (CE174), full-screen picture slides ("-- Slide: Looking at Photos" /
 * "Floating Sheets"), "★ Stab: Days Left", then "★ Wake: Night/Day" (player, 2026-12-04: the
 * part before the name input). Any of these anywhere in the main event chain = a cutscene.
 */
omorids.sceneLists = null;
omorids.sceneEventRunning = () => {
    try {
        if (!omorids.sceneLists) {
            if (typeof $dataCommonEvents === "undefined" || !$dataCommonEvents) return false;
            omorids.sceneLists = new Set($dataCommonEvents
                .filter((c) => c && /^★ (Stab Function|Stab:|Wake:)|^-- Slide:/.test(c.name))
                .map((c) => c.list));
        }
        let i = $gameMap._interpreter;
        for (let d = 0; i && d < 20; d++) {
            if (i.isRunning() && omorids.sceneLists.has(i._list)) return true;
            i = i._childInterpreter;
        }
    } catch (e) {}
    return false;
};
// BREAK TIME at a picnic (cooler → CE399): the friends' chat comes from "breaktime_chatter",
// shown by the map's parallel "BreakCam" event (JUNKYARD (IV), map 145, EV15 page 1), not the
// main event, so the line count never saw it (player, 2026-12-06: "most picnic conversations are
// 5+ lines" but kept the map). Any line from that file is a long dialogue from its first line,
// while its message is open and for the grace period after.
omorids.BREAK_FILE = /^breaktime_chatter$/i;
omorids.breakChatAt = 0;
omorids.breakChatKind = () => {
    if (!omorids.breakChatAt) return 0;
    if (typeof $gameMessage !== "undefined" && $gameMessage && $gameMessage.isBusy()) omorids.breakChatAt = performance.now();
    if (performance.now() - omorids.breakChatAt < omorids.STORY_GRACE_MS) return 2;
    omorids.breakChatAt = 0;
    return 0;
};
/** 0 none, 1 cutscene, 2 long dialogue — while the event runs, then for the grace period. */
omorids.storyKind = () => {
    if (typeof $gameMap === "undefined" || !$gameMap) return 0;
    if (omorids.breakChatKind()) return 2;
    if (omorids.videoPlaying() || omorids.sceneEventRunning()) {
        omorids.storyLastKind = 1;
        omorids.storyEndedAt = 0;
        return 1;
    }
    if ($gameMap.isEventRunning()) {
        // The line count first, so a long conversation over a picture keeps its running dialogue.
        const k = omorids.classifyRun() || (omorids.scenePicturePlaying() ? 1 : 0);
        if (k) { omorids.storyLastKind = k; omorids.storyEndedAt = 0; return k; }
        // A scene is often a chain of events: the next one starts with 0 lines and only counts
        // once its lines show, so the map flashed in between (outside BASIL's house, player
        // 2026-12-03). While events keep running without a break, the scene keeps its kind.
        if (omorids.storyLastKind && omorids.run.lines === 0) return omorids.storyLastKind;
        if (omorids.storyLastKind === 1) return 1;
        return 0;
    }
    if (omorids.storyLastKind && !omorids.storyEndedAt) omorids.storyEndedAt = performance.now();
    if (omorids.storyEndedAt && performance.now() - omorids.storyEndedAt < omorids.STORY_GRACE_MS) return omorids.storyLastKind;
    omorids.storyLastKind = 0;
    omorids.storyEndedAt = 0;
    return 0;
};
/** The game is building atmosphere (player, 2026-12-23: "when the game is trying to build
 *  atmosphere (cutscenes, spooky parts, etc) we might want to put the zoom level back to
 *  default"): a cutscene (storyKind 1: story lines, scenes told in pictures, videos, STAB /
 *  wake scenes; the 2nd screen's quiet logo goes by the same), the night scene and FEAR OF
 *  HEIGHTS (mapMood), OMORI alone at night (spook), or a fear effect over the map. The L2 zoom
 *  steps back to 1× and a FILL room goes back to its 4:3 box meanwhile. */
omorids.atmosphere = () => {
    try {
        if (omorids.storyKind() === 1) return true;
        if (omorids.mapMood() || omorids.spook()) return true;
        return $gameScreen._pictures.some((p) => p && p._name && p.opacity() > 0 && omorids.FEAR_PICTURE.test(p._name));
    } catch (e) {
        return false;
    }
};
/** What the 2nd screen shows for it, after the options: 0 normal, 1 logo, 2 dialogue. */
omorids.storyView = (kind) => {
    if (kind === 1) return [1, 2, 0][omorids.option("omoridsStoryScenes")];
    if (kind === 2) return omorids.option("omoridsLongDialogue") === 0 ? 2 : 0;
    return 0;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-story-scenes",
    patch: () => {
        // A new event on the main interpreter = a new run. Started by itself = not action button:
        // map event trigger 1–3 (touch / autorun) or no map event (autorun/reserved common event).
        const setup = Game_Interpreter.prototype.setup;
        Game_Interpreter.prototype.setup = function (list, eventId) {
            if (typeof $gameMap !== "undefined" && $gameMap && this === $gameMap._interpreter) {
                let self = true;
                try {
                    const ev = eventId > 0 ? $gameMap.event(eventId) : null;
                    const page = ev && ev.page && ev.page();
                    if (page) self = page.trigger !== 0;
                } catch (e) {}
                omorids.run = { id: ++omorids.runSeq, lines: 0, expected: 0, cut: 0, selfStarted: self };
            }
            return setup.apply(this, arguments);
        };
        const show = Game_Interpreter.prototype.commandShowLanguageMessage;
        if (!show) return;
        Game_Interpreter.prototype.commandShowLanguageMessage = function (code) {
            try {
                if (omorids.BREAK_FILE.test(String(code || "").split(".")[0])) omorids.breakChatAt = performance.now();
                if (omorids.inMainEvent(this)) {
                    const r = omorids.run;
                    r.lines++;
                    if (omorids.STORY_FILE.test(String(code || "").split(".")[0])) r.cut++;
                    r.expected = Math.max(r.expected, r.lines + omorids.linesAhead());
                }
            } catch (e) {}
            return show.apply(this, arguments);
        };
        // A loaded save or a new game never starts inside a scene.
        const load = DataManager.loadGame;
        DataManager.loadGame = function () {
            omorids.run = { id: ++omorids.runSeq, lines: 0, expected: 0, cut: 0, selfStarted: true };
            omorids.storyLastKind = 0;
            omorids.storyEndedAt = 0;
            return load.apply(this, arguments);
        };
    },
});

// ── 3j. Faraway day card ─────────────────────────────────────────────────────
// The save menu's chapter (var 23, "THREE DAYS LEFT...") is only written by the save common
// event (CE3 "★ Picnic Save") right before saving, so it lags behind the story between saves.
// Same decision tree as CE3, evaluated live (checked 2026-11-30 by dumping CE3):
//   sw 222 → "???"; var 1101 = 1 → MOVING DAY; sw 1057 → ONE DAY LEFT (or "???" on maps
//   356 / 380); sw 1222 → ONE DAY LEFT; sw 1112 → TWO DAYS LEFT; sw 995 → THREE DAYS LEFT;
//   else PROLOGUE. Shown through XX_BLUE.Chapter_Names, like the save menu (translated).
omorids.CHAPTER_KEYS = { "???": "unknown", "MOVING DAY": "moving_day", "ONE DAY LEFT...": "one_day_left",
    "TWO DAYS LEFT...": "two_days_left", "THREE DAYS LEFT...": "three_days_left", "PROLOGUE": "prologue" };
omorids.liveChapter = () => {
    const sw = (id) => $gameSwitches.value(id);
    if (sw(222)) return "???";
    if ($gameVariables.value(1101) === 1) return "MOVING DAY";
    if (sw(1057)) return [356, 380].includes($gameMap.mapId()) ? "???" : "ONE DAY LEFT...";
    if (sw(1222)) return "ONE DAY LEFT...";
    if (sw(1112)) return "TWO DAYS LEFT...";
    if (sw(995)) return "THREE DAYS LEFT...";
    return "PROLOGUE";
};
// Time of day. Faraway's maps carry it in their editor name ("PLAYER'S HOUSE (SUNSET)",
// "HOBBEEZ (NIGHT)"); the streets don't (one map for day and sunset, under "FARAWAY TOWN
// (DAY + SUNSET)"), so: own suffix → a parent's (NIGHT) → the game's own flags, the ones its
// map events check: sw 464 "FA NIGHT", sw 159 "IS IT SUNSET".
omorids.farawayPhase = () => {
    let info = $dataMapInfos[$gameMap.mapId()];
    for (let depth = 0; info && depth < 4; depth++) {
        const m = /\((DAY|SUNSET|NIGHT)\)\s*$/.exec(info.name || "");
        if (m) return m[1];
        info = $dataMapInfos[info.parentId];
    }
    // The night scene's maps without a (NIGHT) name (FEAR OF HEIGHTS, where the FA NIGHT switch
    // is off: it said DAY; player, 2026-12-05).
    try { if (omorids.mapMood()) return "NIGHT"; } catch (e) {}
    if ($gameSwitches.value(464)) return "NIGHT";
    if ($gameSwitches.value(159)) return "SUNSET";
    return "DAY";
};
omorids.farawayDay = () => {
    if ($gameVariables.value(22) !== 2) return null;
    try {
        const raw = omorids.liveChapter();
        const names = LanguageManager.getMessageData("XX_BLUE.Chapter_Names") || {};
        return { chapter: names[omorids.CHAPTER_KEYS[raw]] || raw, phase: omorids.farawayPhase() };
    } catch (e) {
        return null;
    }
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
                const inBattle = typeof $gameParty !== "undefined" && $gameParty ? $gameParty.inBattle() : false;
                const state = {
                    scene: scene,
                    mapId: typeof $gameMap !== "undefined" && $gameMap ? $gameMap.mapId() : 0,
                    world: typeof $gameVariables !== "undefined" && $gameVariables ? $gameVariables.value(22) : 0,
                    inBattle: inBattle,
                    message: typeof $gameMessage !== "undefined" && $gameMessage ? $gameMessage.isBusy() : false,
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
                const vision = !inBattle && typeof $gameSwitches !== "undefined" && $gameSwitches && $gameSwitches.value(1129);
                if (vision && omorids.visionHold) {
                    Object.assign(state, omorids.visionHold);
                    state.vision = true;
                } else if (!inBattle && typeof $gameMap !== "undefined" && $gameMap && $gameMap.mapId() > 0) {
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

// 3n. Achievements (PLAN: Steam achievements). The list comes from Steam's own schema, cached by the app
//     (AchievementList.kt); icons are served from the app's cache at omorids-ach/<file>.
//     a) Re-unlocks: OMORI calls $gameSystem.unlockAchievement whenever a condition is met;
//        nwcompat only stays quiet for ids in its own save. With OPTIONS → ACHIEVEMENT POPUPS:
//        NEW ONLY, an id the Steam account already has is recorded silently (no popup).
//     b) Title screen: a 4th command, DEEDS, opens a panel over the title (like
//        OPTIONS does): count, a grid of icons, and the selected one's name + description.
//        Hidden ones (82 of 84 in OMORI) stay "???" until unlocked; the Thor's X (RPG Maker "shift") reveals them.
omorids.achievements = () => {
    try {
        const lang = (typeof LanguageManager !== "undefined" && LanguageManager._language) || "en";
        return JSON.parse(omoridsNative.achievements(String(lang)));
    } catch (e) {
        return { list: [] };
    }
};

nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-achievements",
    patch: () => {
        if (!window.omoridsNative || typeof Game_System === "undefined") return;

        // a) quiet re-unlocks
        const unlock = Game_System.prototype.unlockAchievement;
        Game_System.prototype.unlockAchievement = function (id, callback, errorcallback) {
            const saved = nwcompat.savedData && nwcompat.savedData.achievements;
            if (saved && saved[id] !== true && omorids.option("omoridsAchReshow") === 0) {
                const item = omorids.achievements().list.find((a) => a.id === id);
                if (item && item.steamAt > 0) {
                    saved[id] = true;
                    nwcompat.saveData();
                    console.log("omorids: " + id + " already on Steam, no popup");
                    if (callback) callback(id);
                    return;
                }
            }
            const wasNew = !!saved && saved[id] !== true;
            const r = unlock.call(this, id, callback, errorcallback);
            // A popup showed (new in this app): the 2nd screen gets a card too, with a buzz.
            if (wasNew && saved[id] === true) {
                const data = omorids.achievements();
                const item = data.list.find((a) => a.id === id) || { name: id, desc: "", icon: "" };
                omorids.deedUnlock = {
                    seq: (omorids.deedUnlock ? omorids.deedUnlock.seq : 0) + 1,
                    at: Date.now(),
                    name: item.name, desc: item.desc, icon: item.icon || "",
                    steam: !data.signedIn ? 2 : item.steamAt > 0 ? 1 : 0,
                };
                omorids.rumble(180, 200);
            }
            return r;
        };

        if (typeof Scene_OmoriTitleScreen === "undefined") return;
        const ICON = 64;
        const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
        const isUnlocked = (a) => a.steamAt > 0 || a.here;

        // --- windows ---
        function Window_OmoridsAchHeader() { this.initialize.apply(this, arguments); }
        Window_OmoridsAchHeader.prototype = Object.create(Window_Base.prototype);
        Window_OmoridsAchHeader.prototype.constructor = Window_OmoridsAchHeader;
        Window_OmoridsAchHeader.prototype.standardPadding = function () { return 8; };
        Window_OmoridsAchHeader.prototype.setData = function (data, reveal) {
            this.contents.clear();
            this.contents.fontSize = 26;
            const done = data.list.filter(isUnlocked).length;
            this.drawText("DEEDS", 8, -4, 300);
            this.contents.fontSize = 20;
            const hint = data.list.length === 0 ? "" : reveal ? "X: HIDE SECRETS" : "X: SHOW SECRETS";
            this.drawText(hint, 0, -2, this.contents.width - 120, "right");
            this.contents.fontSize = 26;
            this.drawText(data.list.length ? done + " / " + data.list.length : "", 0, -4, this.contents.width - 8, "right");
        };

        function Window_OmoridsAchGrid() { this.initialize.apply(this, arguments); }
        Window_OmoridsAchGrid.prototype = Object.create(Window_Selectable.prototype);
        Window_OmoridsAchGrid.prototype.constructor = Window_OmoridsAchGrid;
        Window_OmoridsAchGrid.prototype.initialize = function (x, y, w, h) {
            this._data = { list: [] };
            
            this.reveal = false;
            Window_Selectable.prototype.initialize.call(this, x, y, w, h);
        };
        Window_OmoridsAchGrid.prototype.maxCols = function () { return 8; };
        Window_OmoridsAchGrid.prototype.spacing = function () { return 0; };
        Window_OmoridsAchGrid.prototype.itemHeight = function () { return 72; };
        Window_OmoridsAchGrid.prototype.maxItems = function () { return this._data.list.length; };
        Window_OmoridsAchGrid.prototype.item = function () { return this._data.list[this.index()]; };
        Window_OmoridsAchGrid.prototype.setData = function (data) {
            this._data = data;
            this.refresh();
            this.select(0);
        };
        /**
         * Icon bitmaps, shared by the grid and the info box. Loaded with a plain Image: the game's
         * Bitmap.load would ask for the encrypted .rpgmvp version. Same origin (http://game/),
         * so the canvas stays drawable. onReady runs once the icon arrives.
         */
        const iconCache = {};
        const iconBitmap = (file, onReady) => {
            if (!file) return null;
            let e = iconCache[file];
            if (!e) {
                e = iconCache[file] = { bmp: null, waiting: [] };
                const img = new Image();
                img.onload = () => {
                    const bmp = new Bitmap(img.width, img.height);
                    bmp.context.drawImage(img, 0, 0);
                    bmp._setDirty();
                    e.bmp = bmp;
                    const w = e.waiting;
                    e.waiting = [];
                    w.forEach((f) => f());
                };
                img.onerror = () => { e.waiting = []; };
                img.src = "omorids-ach/" + file;
            }
            if (!e.bmp && onReady) e.waiting.push(onReady);
            return e.bmp;
        };
        const drawIcon = (win, a, x, y, size, onReady) => {
            const on = isUnlocked(a);
            const bmp = iconBitmap(on ? a.icon : (a.iconGray || a.icon), onReady);
            if (bmp) {
                win.contents.paintOpacity = on ? 255 : 170;
                win.contents.blt(bmp, 0, 0, bmp.width, bmp.height, x, y, size, size);
                win.contents.paintOpacity = 255;
            } else {
                win.contents.fillRect(x, y, size, size, on ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.15)");
            }
        };
        Window_OmoridsAchGrid.prototype.drawItem = function (index) {
            const a = this._data.list[index];
            if (!a) return;
            const r = this.itemRect(index);
            const x = r.x + Math.floor((r.width - ICON) / 2);
            const y = r.y + Math.floor((r.height - ICON) / 2);
            drawIcon(this, a, x, y, ICON, () => { if (this.contents) this.redrawItem(index); });
            if (index === this.index()) {
                // Our own selection frame (the window's cursor sat off-centre in OMORI's skin).
                const c = this.contents;
                c.fillRect(x - 4, y - 4, ICON + 8, 3, "#ffffff");
                c.fillRect(x - 4, y + ICON + 1, ICON + 8, 3, "#ffffff");
                c.fillRect(x - 4, y - 4, 3, ICON + 8, "#ffffff");
                c.fillRect(x + ICON + 1, y - 4, 3, ICON + 8, "#ffffff");
            }
        };
        Window_OmoridsAchGrid.prototype.updateCursor = function () { this.setCursorRect(0, 0, 0, 0); };
        Window_OmoridsAchGrid.prototype.select = function (index) {
            const prev = this.index();
            Window_Selectable.prototype.select.call(this, index);
            if (!this.contents) return;
            if (prev >= 0 && prev !== index) this.redrawItem(prev);
            if (index >= 0) this.redrawItem(index);
        };
        Window_OmoridsAchGrid.prototype.update = function () {
            Window_Selectable.prototype.update.call(this);
            if (this.active && Input.isTriggered("shift")) {
                this.reveal = !this.reveal;
                SoundManager.playCursor();
                if (this._onReveal) this._onReveal();
                this.updateHelp();
            }
        };
        Window_OmoridsAchGrid.prototype.updateHelp = function () {
            if (this._helpWindow) this._helpWindow.setItem(this.item(), this.reveal);
        };

        function Window_OmoridsAchInfo() { this.initialize.apply(this, arguments); }
        Window_OmoridsAchInfo.prototype = Object.create(Window_Base.prototype);
        Window_OmoridsAchInfo.prototype.constructor = Window_OmoridsAchInfo;
        Window_OmoridsAchInfo.prototype.standardPadding = function () { return 10; };
        Window_OmoridsAchInfo.prototype.setItem = function (a, reveal) {
            this.contents.clear();
            if (!a) {
                this.contents.fontSize = 22;
                this.drawText("Sign in with Steam in Omori Dual Space", 4, -4, this.contents.width);
                this.drawText("(its setup screen) to see the full list.", 4, 22, this.contents.width);
                return;
            }
            const on = isUnlocked(a);
            const secret = a.hidden && !on && !reveal;
            // The selected icon, large, on the left; text beside it.
            const big = this.contents.height;
            drawIcon(this, a, 0, 0, big, () => { if (this._item === a) this.setItem(a, this._reveal); });
            this._item = a;
            this._reveal = reveal;
            const tx = big + 12;
            this.contents.fontSize = 24;
            this.drawText(secret ? "???" : a.name, tx, -6, this.contents.width - tx - 220);
            this.contents.fontSize = 18;
            let status = "LOCKED";
            if (a.steamAt > 0) {
                const d = new Date(a.steamAt * 1000);
                status = "UNLOCKED " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
            } else if (a.here) {
                status = this._offline ? "UNLOCKED (SIGN IN TO SEND TO STEAM)" : "UNLOCKED (GOING TO STEAM)";
            }
            this.drawText(status, 0, -6, this.contents.width - 4, "right");
            this.contents.fontSize = 20;
            const text = secret ? "Hidden achievement." : a.desc;
            // word wrap, at most 2 lines
            const words = String(text || "").split(/\s+/);
            const lines = [];
            let line = "";
            const maxW = this.contents.width - tx - 4;
            for (const w of words) {
                const t = line ? line + " " + w : w;
                if (this.textWidth(t) > maxW && line) { lines.push(line); line = w; } else line = t;
            }
            if (line) lines.push(line);
            lines.slice(0, 3).forEach((l, i) => this.drawText(l, tx, 24 + i * 24, maxW));
        };

        /** The selected deed while the DEEDS panel is open, for the 2nd screen; else null. */
        omorids.deedView = () => {
            const s = SceneManager._scene;
            if (!s || !s._achPanel || s._achPanel._target !== 0 || !s._achGrid) return null;
            const a = s._achGrid.item();
            if (!a) return null;
            const on = isUnlocked(a);
            const secret = a.hidden && !on && !s._achGrid.reveal;
            let status = "LOCKED";
            if (a.steamAt > 0) {
                const d = new Date(a.steamAt * 1000);
                status = "UNLOCKED " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
            } else if (a.here) {
                status = s._achData && s._achData.offline ? "UNLOCKED (SIGN IN TO SEND TO STEAM)" : "UNLOCKED (GOING TO STEAM)";
            }
            return {
                name: secret ? "???" : a.name,
                desc: secret ? "Hidden achievement." : a.desc,
                icon: on ? a.icon : (a.iconGray || a.icon),
                status: status,
                unlocked: on,
            };
        };

        // --- app version under the game's version (player, 2026-12-06) ---
        const createVersionText = Scene_OmoriTitleScreen.prototype.createVersionText;
        Scene_OmoriTitleScreen.prototype.createVersionText = function () {
            createVersionText.call(this);
            const game = this._gameVersion;
            let v = "";
            try { v = window.omoridsNative ? omoridsNative.appVersion() : ""; } catch (e) { v = ""; }
            if (!game || !v) return;
            const b = new Bitmap(280, 32);
            b.fontSize = game.bitmap.fontSize;
            b.drawText("DUAL SPACE V" + v, 4, 4, b.width, 16, "left");
            this._omoridsAppVersion = new Sprite(b);
            this._omoridsAppVersion.position.set(game.x, game.y + Math.max(14, b.fontSize + 2));
            // Under the DEEDS panel (it slides over it from y 40); the game's own line stays on top.
            const panel = this._achHeader && this._achHeader.parent;
            const at = panel ? this.children.indexOf(panel) : -1;
            if (at >= 0) this.addChildAt(this._omoridsAppVersion, at);
            else this.addChild(this._omoridsAppVersion);
        };

        // --- title command ---
        const createCommands = Scene_OmoriTitleScreen.prototype.createTitleCommands;
        Scene_OmoriTitleScreen.prototype.createTitleCommands = function () {
            createCommands.call(this);
            // "DEEDS" (player's choice 2026-12-02): short enough for four commands at full size.
            const win = new Window_OmoTitleScreenBox("DEEDS");
            win.y = Graphics.height;
            this._titleCommands.push(win);
            this.addChild(win);
            // Re-space all commands so four fit in 640 px: each hand cursor sits 35 px left of its box.
            const gap = 44;
            const total = this._titleCommands.reduce((s, w) => s + w.width, 0) + gap * (this._titleCommands.length - 1);
            // Centred on the game (player, 2026-12-02); the first hand cursor still fits at x >= 36.
            let x = Math.max(36, Math.floor((Graphics.width - total) / 2));
            for (const w of this._titleCommands) { w.x = x; x += w.width + gap; }
            this._omoridsAchIndex = this._titleCommands.length - 1;
            this.omoridsCreateAchPanel();
        };

        Scene_OmoriTitleScreen.prototype.omoridsCreateAchPanel = function () {
            const p = new Sprite();
            p.y = -Graphics.height;
            p._target = p.y;
            const W = 620; // 640 wide, centred on a wide title (section 1h)
            // Below the title's version text and A/B hints (top ~36 px), which stay on top.
            const top = 40;
            const gridH = 36 + 72 * 3;
            this._achHeader = new Window_OmoridsAchHeader(10, top, W, 44);
            this._achGrid = new Window_OmoridsAchGrid(10, top + 46, W, gridH);
            const infoY = top + 46 + gridH + 2;
            this._achInfo = new Window_OmoridsAchInfo(10, infoY, W, Graphics.height - infoY - 6);
            this._achGrid.setHelpWindow(this._achInfo);
            this._achGrid.setHandler("cancel", this.omoridsCloseAch.bind(this));
            this._achGrid.setHandler("ok", () => this._achGrid.activate());
            this._achGrid._onReveal = () => this._achHeader.setData(this._achData, this._achGrid.reveal);
            this._achGrid.deactivate();
            p.addChild(this._achHeader);
            p.addChild(this._achGrid);
            p.addChild(this._achInfo);
            p.update = function () {
                Sprite.prototype.update.call(this);
                if (this.y !== this._target) {
                    const d = this._target - this.y;
                    this.y = Math.abs(d) < 2 ? this._target : this.y + d * 0.2;
                }
            };
            this._achPanel = p;
            this.addChild(p);
        };

        Scene_OmoriTitleScreen.prototype.omoridsSlideCommands = function (toY) {
            for (const obj of this._titleCommands) {
                const to = toY === null ? (Graphics.height - obj.height) - 22 : toY;
                const data = { obj: obj, properties: ["y"], from: { y: obj.y }, to: { y: to }, durations: { y: 15 } };
                data.easing = Object_Movement.easeOutCirc;
                this.move.startMove(data);
            }
        };

        Scene_OmoriTitleScreen.prototype.omoridsOpenAch = function () {
            this._commandActive = false;
            this._achData = omorids.achievements();
            this._achGrid.reveal = false;
            this._achHeader.setData(this._achData, false);
            this._achGrid.setData(this._achData);
            this._achInfo._offline = !!this._achData.offline;
            if (!this._achData.list.length) this._achInfo.setItem(null);
            this.omoridsSlideCommands(Graphics.height);
            this._achPanel._target = 0;
            this._achGrid.activate();
        };

        Scene_OmoriTitleScreen.prototype.omoridsCloseAch = function () {
            this._achGrid.deactivate();
            this._achPanel._target = -Graphics.height;
            this.omoridsSlideCommands(null);
            this._achCloseWait = 15;
        };

        const updateInput = Scene_OmoriTitleScreen.prototype.updateCommandInput;
        Scene_OmoriTitleScreen.prototype.updateCommandInput = function () {
            if (this._achCloseWait > 0 && --this._achCloseWait === 0) this._commandActive = true;
            if (this._commandActive && !this.move.isMoving() && this._commandIndex === this._omoridsAchIndex && Input.isTriggered("ok")) {
                AudioManager.playSe({ name: "SYS_select", pan: 0, pitch: 100, volume: 90 });
                this.omoridsOpenAch();
                return;
            }
            return updateInput.call(this);
        };
        console.log("omorids: achievements screen ready");
    },
});

// Title screen taps (TOUCH, player 0.6.53: "make the menu buttons tappable"). NEW GAME / CONTINUE /
// OPTIONS / DEEDS are four separate one-line boxes the scene moves between itself (_commandIndex,
// left / right, A). Same rule as the menus: the first tap points the hand at a box, a tap on the
// box it points at opens it, through the scene's own OK path (A pressed for that one call).
// Last in this file on purpose: omorids-ach wraps updateCommandInput for DEEDS, and this has to
// run outside it so that A also reaches DEEDS.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-touch-title",
    patch: () => {
        const TP = window.Scene_OmoriTitleScreen && Scene_OmoriTitleScreen.prototype;
        if (!TP || !TP.updateCommandInput) return;
        const cmdInput = TP.updateCommandInput;
        TP.updateCommandInput = function () {
            const busy = this.move && this.move.isMoving();
            if (omorids.touchOn && omorids.touchOn() && this._commandActive && !busy && TouchInput.isTriggered()) {
                const i = (this._titleCommands || []).findIndex((w) => w.worldVisible && w.isTouchedInsideFrame());
                if (i >= 0 && i !== this._commandIndex) {
                    this._commandIndex = i;
                    this.updateCommandWindowSelection();
                    SoundManager.playCursor();
                    return;
                }
                if (i >= 0) {
                    const isTriggered = Input.isTriggered;
                    Input.isTriggered = function (key) { return key === "ok" || isTriggered.apply(this, arguments); };
                    try { return cmdInput.apply(this, arguments); } finally { Input.isTriggered = isTriggered; }
                }
            }
            return cmdInput.apply(this, arguments);
        };
    },
});

// Save / load file screen taps (TOUCH, 0.6.55). The files (Window_OmoriFileInformation) aren't menu
// windows: the scene moves _saveIndex itself once SAVE or LOAD is picked (_canSelect). Tapping a
// file picks LOAD / SAVE (whichever the hand is on) and that file; a tap on the picked file is A
// (the game's own prompt follows); a tap beside the files goes back to SAVE / LOAD. Runs before
// the scene's windows update and uses the tap up, so the SAVE / LOAD box doesn't read a tap on a
// file as "outside, go back" (it did in 0.6.54: straight back to the title).
// 0.6.57 (player: "you should still be able to swipe in your saves list"): a drag scrolls the
// files with the finger; a tap only counts on release without a drag, so a swipe never picks.
// After a swipe the scene no longer pulls the picked file back into view (updatePlacement) until
// the hand moves again (a tap or up / down).
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-touch-files",
    patch: () => {
        if (!window.Scene_OmoriFile) return;
        const P = Scene_OmoriFile.prototype;
        const DRAG = 8; // game px before a touch counts as a swipe
        const MARGIN = 28; // the game's own top gap above FILE 1
        const fileAt = (scene, x, y) => (scene._fileWindows || []).findIndex((w) => {
            if (!w.worldVisible) return false;
            const p = w.worldTransform.applyInverse(new PIXI.Point(x, y));
            return p.x >= 0 && p.y >= 0 && p.x < w.width && p.y < w.height;
        });
        const scroll = (scene, dy) => {
            const ws = scene._fileWindows;
            if (!ws || !ws.length) return;
            const last = ws[ws.length - 1];
            const max = MARGIN - ws[0].y; // FILE 1 no lower than its start
            const min = Graphics.boxHeight - MARGIN - (last.y + last.height); // last file no higher
            if (min > max) return;
            const d = Math.max(min, Math.min(max, dy));
            if (!d) return;
            for (const w of ws) w.y += d;
            scene._omoridsScrolled = true;
        };
        const tap = (scene, i) => {
            const cmd = scene._commandWindow;
            if (scene._canSelect) {
                if (i < 0) {
                    SoundManager.playCancel();
                    scene.onSelectInputCancel();
                } else if (i !== scene._saveIndex) {
                    SoundManager.playCursor();
                    scene._saveIndex = i;
                    scene.updateSaveIndexCursor();
                } else {
                    scene.onSelectInputOk();
                }
            } else if (i >= 0 && cmd && cmd.active && cmd.isCurrentItemEnabled()) {
                cmd.processOk();
                scene._saveIndex = i;
                scene.updateSaveIndexCursor();
            }
        };
        const update = P.update;
        P.update = function () {
            const g = this._omoridsGesture;
            if (!(omorids.touchOn && omorids.touchOn())) {
                this._omoridsGesture = null;
            } else if (TouchInput.isTriggered()) {
                const i = fileAt(this, TouchInput.x, TouchInput.y);
                const cmd = this._commandWindow;
                if (this._canSelect || (i >= 0 && cmd && cmd.active)) {
                    TouchInput._triggered = false; // ours: the SAVE / LOAD box mustn't see it
                    this._omoridsGesture = { y0: TouchInput.y, y: TouchInput.y, file: i, dragged: false };
                }
            } else if (g) {
                if (TouchInput.isPressed()) {
                    if (!g.dragged && Math.abs(TouchInput.y - g.y0) > DRAG) g.dragged = true;
                    if (g.dragged) {
                        scroll(this, TouchInput.y - g.y);
                        g.y = TouchInput.y;
                    }
                } else {
                    this._omoridsGesture = null;
                    if (!g.dragged) tap(this, g.file);
                }
            }
            return update.apply(this, arguments);
        };
        const updatePlacement = P.updatePlacement;
        P.updatePlacement = function () {
            if (this._omoridsScrolled) return;
            return updatePlacement.apply(this, arguments);
        };
        const updateCursor = P.updateSaveIndexCursor;
        P.updateSaveIndexCursor = function () {
            this._omoridsScrolled = false;
            return updateCursor.apply(this, arguments);
        };
    },
});

// PIXELS option (player, 0.6.63). nwcompat's plugins_undo scales the 960×540 / 640×480 canvas
// freely and smooths it (no image-rendering: pixelated). SHARP scales it by a whole number of
// device pixels (2× on the Thor: 1920×1080 wide, 1280×960 in 4:3 with thin bars above and
// below) and turns pixelated back on, so every game pixel is a crisp 2×2 block. SMOOTH keeps
// nwcompat's look, but snaps a scale within 1% of a whole number to it (wide was 2.001×).
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-pixels",
    patch: () => {
        const sharp = () => omorids.option("omoridsPixels") === 1;
        const whole = (s, dpr) => {
            const d = s * dpr;
            if (d < 1) return s;
            if (sharp()) return Math.floor(d + 0.01) / dpr;
            if (Math.abs(d - Math.round(d)) < 0.01) return Math.round(d) / dpr;
            return s;
        };
        const freeScale = Graphics._updateRealScale;
        Graphics._updateRealScale = function () {
            freeScale.apply(this, arguments);
            if (!this._stretchEnabled) return;
            const s = Math.min(innerWidth / this._width, innerHeight / this._height);
            this._realScale = whole(s, window.devicePixelRatio || 1);
        };
        const center = Graphics._centerElement;
        Graphics._centerElement = function (el) {
            center.apply(this, arguments);
            if (el) el.style.imageRendering = sharp() ? "pixelated" : "";
        };
        // The sidebar band (curtains, clock) is the room beside a 4:3 picture: smaller in SHARP.
        const setBand = () => {
            const s = whole(Math.min(innerWidth / 640, innerHeight / 480), window.devicePixelRatio || 1);
            document.documentElement.style.setProperty("--omorids-band", Math.max(0, (innerWidth - 640 * s) / 2) + "px");
        };
        // A change applies at once (no restart): re-scale when the setting or the page size changes.
        let last = "";
        setInterval(() => {
            const key = sharp() + "|" + innerWidth + "|" + innerHeight + "|" + window.devicePixelRatio;
            if (key === last) return;
            last = key;
            try { setBand(); Graphics._updateAllElements(); } catch (e) {}
        }, 250);
        omorids.pixelsSharp = sharp;
    },
});

// L2 camera zoom (player, 0.6.65): 1× → 1.5× → 2× → 1×, on maps only. Like R2's fast forward
// it's app state: 1× at every start.
// Pixel-perfect (player: "keep the pixel perfect in mind"): the map layers are drawn at 1× into
// a texture as the game would draw them, and that texture is scaled up with NEAREST. At 2× that
// is 4 screen pixels per game pixel. 1.5× is 3 screen pixels per game pixel, which the
// 960×540 canvas can't hold (it would be 1.5 canvas pixels): in SHARP the renderer then draws
// at the screen's own resolution (2), with NEAREST on every texture so menus and text look the
// same as before. SMOOTH just scales.
// What zooms: the map layers (_baseSprite: tiles and characters; reflections, weather, fog) and
// the darkness around the player in dark rooms (moved to match). What doesn't: pictures, videos,
// windows, text boxes. Back to 1× by itself while the camera isn't on the player (event scrolls,
// screen zoom), a picture is up (cutscene art and room lighting are drawn for the 1× view), or
// the game builds atmosphere (omorids.atmosphere: cutscenes, the night scene, fear effects).
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-zoom",
    patch: () => {
        const LEVELS = [1, 1.5, 2];
        const LABELS = ["ZOOM X1", "ZOOM X1.5", "ZOOM X2"];
        let index = 0;
        let z = 1; // shown zoom, eases towards the wanted level

        // Short label at the top of the game when L2 is pressed.
        const label = document.createElement("div");
        Object.assign(label.style, {
            position: "fixed", left: "0", right: "0", top: "4vh", textAlign: "center",
            pointerEvents: "none", color: "#fff", fontFamily: "OMORI_GAME2, GameFont, sans-serif",
            fontSize: "5.5vh", textShadow: "0 0 4px #000, 0 2px 3px #000", opacity: "0",
            transition: "opacity 250ms ease-out",
        });
        document.body.appendChild(label);
        let labelTimer = 0;
        // A FILL room (4:3 ROOMS, built wide by omorids-widescreen) is never below 1.5×: there L2
        // goes FILL → 2× → FILL.
        const fillOn = () => !!omorids.fillMap && omorids.isWide() && SceneManager._scene instanceof Scene_Map;
        const level = () => (fillOn() ? Math.max(1.5, LEVELS[index]) : LEVELS[index]);
        omorids.cycleZoom = () => {
            // Not while the zoom is held at 1× (player, 2026-12-23: CATTAIL FIELD's lighting_overlay
            // kept it at 1× but L2 still showed the label) or off a map: nothing changes, no label.
            const scene = SceneManager._scene;
            if (!(scene instanceof Scene_Map) || !scene._spriteset || held(scene._spriteset)) return;
            index = (index + 1) % LEVELS.length;
            if (fillOn() && index === 1) index = 2;
            label.textContent = fillOn() && index === 0 ? "ZOOM FILL" : LABELS[index];
            // Something in the game resets this div's z-index to 0 (seen live, 0.6.65), which puts
            // it behind the canvas.
            label.style.setProperty("z-index", "6", "important");
            label.style.opacity = "1";
            clearTimeout(labelTimer);
            labelTimer = setTimeout(() => { label.style.opacity = "0"; }, 1100);
            try { SoundManager.playCursor(); } catch (e) {}
        };
        omorids.zoomLevel = level;

        const held = (ss) => {
            if ($gameMap.isScrolling() || $gameMap._scrollTarget || $gameMap.camNorm === false) return true;
            if ($gameScreen.zoomScale() !== 1) return true;
            if (ss._videosContainer && ss._videosContainer.children.length) return true;
            return omorids.zoomPictureUp() || omorids.atmosphere();
        };
        /** The children of the spriteset drawn in map space, bottom to top (contiguous). */
        const mapLayers = (ss) => [ss._baseSprite, ss._reflectSurfaceSprite, ss._weather, ss._mapFogContainer].filter(Boolean);

        const view = { x: 0, y: 0, w: 0, h: 0 };
        // Called after the spriteset's own update: picks the zoom and the part of the 1× view to show.
        const update = (ss) => {
            const want = held(ss) ? 1 : level();
            // A new map starts at its own zoom (a FILL room didn't zoom in from 1× on entering).
            if (!ss._omoridsZoomSeen) { ss._omoridsZoomSeen = true; z = want; }
            z += (want - z) * 0.2;
            if (Math.abs(want - z) < 0.01) z = want;
            const W = Graphics.width, H = Graphics.height;
            const vw = W / z, vh = H / z;
            // Centre on the player, kept inside the map and the 1× view.
            const tw = $gameMap.tileWidth(), th = $gameMap.tileHeight();
            let left = 0, top = 0, right = W, bottom = H;
            if (!$gameMap.isLoopHorizontal()) {
                left = Math.max(0, -$gameMap.displayX() * tw);
                right = Math.min(W, left + $gameMap.width() * tw);
            }
            if (!$gameMap.isLoopVertical()) {
                top = Math.max(0, -$gameMap.displayY() * th);
                bottom = Math.min(H, top + $gameMap.height() * th);
            }
            const fit = (c, lo, hi, size) => hi - lo <= size ? (lo + hi) / 2 : Math.min(hi - size / 2, Math.max(lo + size / 2, c));
            const cx = fit($gamePlayer.screenX(), left, right, vw);
            const cy = fit($gamePlayer.screenY() - th / 2, top, bottom, vh);
            // Whole game pixels, inside the texture.
            view.w = vw; view.h = vh;
            view.x = Math.max(0, Math.min(Math.floor(W - vw), Math.round(cx - vw / 2)));
            view.y = Math.max(0, Math.min(Math.floor(H - vh), Math.round(cy - vh / 2)));
            ss._omoridsZoomOn = z !== 1;
            // Darkness around the player (dark rooms): moved and scaled with the map.
            const amb = ss._ambienceLightOverlaySprite;
            if (amb && amb.bitmap) {
                if (z !== 1) {
                    amb.x = (amb.x - view.x) * z;
                    amb.y = (amb.y - view.y) * z;
                }
                amb.scale.set(z, z);
            }
        };
        const spritesetUpdate = Spriteset_Map.prototype.update;
        Spriteset_Map.prototype.update = function () {
            spritesetUpdate.apply(this, arguments);
            try { update(this); } catch (e) { this._omoridsZoomOn = false; }
        };

        // Renderer resolution: the screen's own scale while SHARP shows a zoom that isn't whole.
        const nearestAll = (o) => {
            const bt = o.texture && o.texture.baseTexture;
            if (bt && bt.scaleMode !== PIXI.SCALE_MODES.NEAREST) bt.scaleMode = PIXI.SCALE_MODES.NEAREST;
            if (o.children) for (const c of o.children) nearestAll(c);
        };
        let nearestFrame = 0;
        const setResolution = (scene, r) => {
            const rd = Graphics._renderer;
            if (!rd) return;
            if (r > 1) {
                PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST;
                if (rd.resolution !== r || ++nearestFrame % 20 === 0) nearestAll(scene);
            }
            if (rd.resolution === r) return;
            // New textures smooth again at 1× (ones made NEAREST meanwhile look the same at 1:1).
            if (r === 1) PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.LINEAR;
            rd.resolution = r;
            rd.resize(Graphics._width, Graphics._height);
        };

        // OMORI keeps six effect filters on the whole spriteset (blur, zoom blur, bloom...; read
        // live, 0.6.66), always running. A filter draws what's under it into a texture at its own
        // resolution, 1 by default: at renderer resolution 2 the zoomed map was drawn at 640×480
        // there and stretched 2×, rows of 2 and 4 screen pixels again. They follow the renderer.
        const filterResolution = (scene, ss, r) => {
            PIXI.settings.FILTER_RESOLUTION = r;
            for (const o of [scene, ss]) {
                for (const f of o.filters || []) if (f && f.resolution !== r) f.resolution = r;
            }
        };

        const renderScene = SceneManager.renderScene;
        SceneManager.renderScene = function () {
            const scene = this._scene;
            const ss = scene instanceof Scene_Map && this.isCurrentSceneStarted() ? scene._spriteset : null;
            let res = 1;
            try {
                if (ss && ss._omoridsZoomOn) {
                    const sharp = omorids.pixelsSharp && omorids.pixelsSharp();
                    const dev = Math.max(1, Math.round(Graphics._realScale * (window.devicePixelRatio || 1)));
                    if (sharp && !Number.isInteger(level())) res = dev;
                    drawZoomed(ss, sharp);
                } else if (ss && ss._omoridsZoomSprite && ss._omoridsZoomSprite.visible) {
                    ss._omoridsZoomSprite.visible = false;
                    for (const l of mapLayers(ss)) l.renderable = true;
                }
                setResolution(scene, res);
                if (ss) filterResolution(scene, ss, res);
            } catch (e) {}
            return renderScene.apply(this, arguments);
        };

        // The map layers at 1× into a texture, shown as one quad scaled by z.
        // Own shader, not a Sprite (player, 0.6.66: "crunchy" lines at 1.5×): PIXI's fragment
        // shaders run at mediump, 10 bits on the Thor's GPU (read live), so a texture coordinate
        // across a 640-960 px texture is off by up to ~0.3 px. At 3 screen pixels per game pixel
        // the samples sit 1/6 px from a pixel's edge, so some picked the neighbour: rows of 2 and
        // 4 screen pixels instead of 3. Here the maths is highp and SHARP snaps every sample to
        // the centre of its game pixel.
        const VERT = "precision highp float;\n" +
            "attribute vec2 aVertexPosition; attribute vec2 aTextureCoord;\n" +
            "uniform mat3 translationMatrix; uniform mat3 projectionMatrix;\n" +
            "varying highp vec2 vUv;\n" +
            "void main() { gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0); vUv = aTextureCoord; }";
        const FRAG = "precision highp float;\n" +
            "varying highp vec2 vUv; uniform sampler2D uSampler;\n" +
            "uniform highp vec4 uFrame; uniform highp vec2 uSize; uniform float uSnap;\n" +
            "void main() {\n" +
            "  highp vec2 t = uFrame.xy + vUv * uFrame.zw;\n" +
            "  if (uSnap > 0.5) t = floor(t) + 0.5;\n" +
            "  gl_FragColor = texture2D(uSampler, t / uSize);\n" +
            "}";
        const makeQuad = (rt, W, H) => {
            const geo = new PIXI.Geometry()
                .addAttribute("aVertexPosition", [0, 0, W, 0, W, H, 0, H], 2)
                .addAttribute("aTextureCoord", [0, 0, 1, 0, 1, 1, 0, 1], 2)
                .addIndex([0, 1, 2, 0, 2, 3]);
            const shader = PIXI.Shader.from(VERT, FRAG, {
                uSampler: rt, uFrame: new Float32Array([0, 0, W, H]), uSize: new Float32Array([W, H]), uSnap: 1,
            });
            return new PIXI.Mesh(geo, shader);
        };
        const drawZoomed = (ss, sharp) => {
            const W = Graphics.width, H = Graphics.height;
            const mode = sharp ? PIXI.SCALE_MODES.NEAREST : PIXI.SCALE_MODES.LINEAR;
            let rt = ss._omoridsZoomRT;
            if (!rt || rt.width !== W || rt.height !== H) {
                if (rt) rt.destroy(true);
                rt = ss._omoridsZoomRT = PIXI.RenderTexture.create({ width: W, height: H, resolution: 1, scaleMode: mode });
                const old = ss._omoridsZoomSprite;
                const quad = ss._omoridsZoomSprite = makeQuad(rt, W, H);
                if (old) {
                    ss.addChildAt(quad, ss.children.indexOf(old));
                    ss.removeChild(old);
                    old.destroy();
                } else {
                    const layers = mapLayers(ss);
                    ss.addChildAt(quad, ss.children.indexOf(layers[layers.length - 1]) + 1);
                }
            }
            if (rt.baseTexture.scaleMode !== mode) {
                rt.baseTexture.scaleMode = mode;
                rt.baseTexture.update();
            }
            const layers = mapLayers(ss);
            const sp = ss._omoridsZoomSprite;
            sp.visible = false;
            const rd = Graphics._renderer;
            let clear = true;
            // Hidden from the stage with renderable, so the game's own visible stays its own.
            for (const l of layers) {
                l.renderable = true;
                if (l.visible) {
                    rd.render(l, { renderTexture: rt, clear });
                    clear = false;
                }
                l.renderable = false;
            }
            if (clear) rd.render(new PIXI.Container(), { renderTexture: rt, clear: true });
            const u = sp.shader.uniforms;
            u.uFrame[0] = view.x; u.uFrame[1] = view.y; u.uFrame[2] = view.w; u.uFrame[3] = view.h;
            u.uSnap = sharp ? 1 : 0;
            sp.visible = true;
        };
    },
});
