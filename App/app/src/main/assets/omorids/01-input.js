// Omori Dual Space patches, part 1 of 22: Controller, data cache fix, game loop and fast-forward.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
//    map's events. Found 2026-12-07: map 151's conveyor (ev5, "CallEvent 2, Page 2"
//    = teleport to map 142) ran another map's event 2 instead (teleport to map 150),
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
/**
 * A held button repeats after keyRepeatWait updates (24 = 0.4 s), then every keyRepeatInterval
 * (6 = 0.1 s). Fast-forward runs more updates per second, so at X4 a normal 0.1 s press already
 * counted as a repeat: menus skipped rows and answers got picked by accident (player,
 * 2026-12-29). Both scale with the speed, which keeps them the same in real time.
 */
omorids.repeatBase = null;
omorids.applyRepeat = (speed) => {
    if (typeof Input === "undefined" || typeof TouchInput === "undefined") return;
    const b = omorids.repeatBase || (omorids.repeatBase = {
        iw: Input.keyRepeatWait, ii: Input.keyRepeatInterval,
        tw: TouchInput.keyRepeatWait, ti: TouchInput.keyRepeatInterval,
    });
    Input.keyRepeatWait = Math.round(b.iw * speed);
    Input.keyRepeatInterval = Math.max(1, Math.round(b.ii * speed));
    TouchInput.keyRepeatWait = Math.round(b.tw * speed);
    TouchInput.keyRepeatInterval = Math.max(1, Math.round(b.ti * speed));
};
/** `toggle` > 1 means R2 fast-forward is on (from the native side). */
omorids.applySpeed = (toggle) => {
    let speed = toggle > 1 ? omorids.FAST_SPEEDS[omorids.fastIndex()] : 1;
    const scene = SceneManager._scene;
    if (scene && omorids.SPEED_LOCKED_SCENES.includes(scene.constructor.name)) speed = 1;
    try {
        if (typeof $gameSwitches !== "undefined" && $gameSwitches && _TDS_.MapQTE &&
            $gameSwitches.value(_TDS_.MapQTE.params.activeQTESwitchID)) speed = 1;
    } catch (e) {}
    if (speed !== omorids.appliedSpeed) omorids.applyRepeat(speed);
    omorids.appliedSpeed = speed;
    if (speed !== omorids.reportedSpeed) {
        omorids.reportedSpeed = speed;
        if (window.omoridsNative) omoridsNative.speedApplied(speed);
    }
};
