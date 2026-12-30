// Omori Dual Space patches, part 11 of 22: FOE FACTS!, dialogue backlog, clams.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
omorids.clamsOnSecondScreen = () => omorids.option("omoridsClams") === 1 && !omorids.oneScreen;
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
