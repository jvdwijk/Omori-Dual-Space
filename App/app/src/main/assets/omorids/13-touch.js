// Omori Dual Space patches, part 13 of 20: TOUCH on the top screen: targets, menus, chain taps.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
