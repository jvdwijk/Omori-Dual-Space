// Omori Dual Space patches, part 18 of 20: Achievements (DEEDS).
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
