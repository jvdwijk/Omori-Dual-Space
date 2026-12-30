// Omori Dual Space patches, part 12 of 22: Battle commands on the 2nd screen.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
omorids.commandsOnSecondScreen = () => omorids.option("omoridsBattleCommands") === 1 && omorids.companionBattleVisible && omorids.oneScreen !== 2;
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
