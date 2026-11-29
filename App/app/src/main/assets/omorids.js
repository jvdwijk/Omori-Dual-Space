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
omorids.fastIndex = () => {
    const i = typeof ConfigManager !== "undefined" ? ConfigManager.omoridsFastForward : undefined;
    return i >= 0 && i < omorids.FAST_SPEEDS.length ? i : omorids.FAST_DEFAULT;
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

// 1e. Our own entry in the game's OPTIONS → GENERAL list: "FAST FORWARD (R2)".
//     Stored in the game's own config.rpgsave as `omoridsFastForward` (the desktop game
//     ignores unknown keys). Wraps nwcompat's makeOptionsList/processOptionCommand (which
//     hide the resolution/fullscreen entries), so our entry is appended after theirs and
//     handled before their index shifting runs.
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-options",
    patch: () => {
        ConfigManager.omoridsFastForward = omorids.FAST_DEFAULT;

        const makeData = ConfigManager.makeData;
        ConfigManager.makeData = function () {
            const config = makeData.apply(this, arguments);
            config.omoridsFastForward = this.omoridsFastForward;
            return config;
        };
        const applyData = ConfigManager.applyData;
        ConfigManager.applyData = function (config) {
            applyData.apply(this, arguments);
            const i = config ? config.omoridsFastForward : undefined;
            this.omoridsFastForward = i >= 0 && i < omorids.FAST_SPEEDS.length ? i : omorids.FAST_DEFAULT;
        };
        const restoreDefaults = ConfigManager.restoreDefaultConfig;
        ConfigManager.restoreDefaultConfig = function () {
            restoreDefaults.apply(this, arguments);
            this.omoridsFastForward = omorids.FAST_DEFAULT;
        };

        const W = Window_OmoMenuOptionsGeneral.prototype;
        const makeOptionsList = W.makeOptionsList;
        W.makeOptionsList = function () {
            makeOptionsList.apply(this, arguments);
            this._optionsList.push({
                header: "FAST FORWARD (R2):",
                options: omorids.FAST_LABELS.slice(),
                helpText: "Game speed while fast-forward is on. Press R2 to toggle it.",
                spacing: 80,
                index: omorids.fastIndex(),
                omorids: "fastForward",
            });
        };
        const processOptionCommand = W.processOptionCommand;
        W.processOptionCommand = function () {
            const data = this._optionsList[this.index()];
            if (data && data.omorids === "fastForward") {
                ConfigManager.omoridsFastForward = data.index; // saved when the menu closes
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
