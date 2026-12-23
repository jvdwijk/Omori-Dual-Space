// Omori Dual Space patches, part 19 of 20: TOUCH on the title screen and the save list.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
