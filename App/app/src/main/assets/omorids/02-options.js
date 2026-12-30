// Omori Dual Space patches, part 2 of 22: Our OPTIONS entries (EXTRAS tab) and idle activity.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
        def: 1, // ON since 0.7.32 (player, 2026-12-30)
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
        def: 1, // WORLD since 0.7.32 (player, 2026-12-30), BLUR before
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
        // DIM WHEN IDLE is about the 2nd screen: not on a device with one screen.
        const SYS = () => omorids.OPTIONS.filter((o) => o.tab === "system" && !o.hidden && !(omorids.oneScreen && o.key === "omoridsDimIdle"));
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
