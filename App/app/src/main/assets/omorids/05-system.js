// Omori Dual Space patches, part 5 of 20: Last frame while loading, 20 save slots, quitting.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
