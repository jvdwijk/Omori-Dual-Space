// Omori Dual Space patches, part 8 of 22: Quests and MARI's quest lines.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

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
    // Line breaks first: OMORI's converter swallows <br>, which glued "them?<br>They" into
    // "them?They" (errand lines, 2026-12-26).
    let s = String(t || "").replace(/<brl?>/gi, " ");
    try {
        s = omorids.dollarText(s);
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
// also quest B's start switch → B replaces A (the two story quests, MAIN_QUESTS: switch 981).
// Until MARI logs B, the 2nd screen shows A once, marked UPDATED, instead of both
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
// are the story quests, both named "BASIL" (the game's own quest ids; the second replaces the first).
omorids.MAIN_QUESTS = ["BasilHouse", "Missing"];

omorids.questCache = { sig: null, value: [] };
omorids.quests = () => {
    const list = $gameParty._questList || [];
    const world = SceneManager.currentWorldIndex ? SceneManager.currentWorldIndex() : 1;
    const showUnlogged = omorids.option("omoridsUnloggedQuests") === 1;
    // Pending = start switch ON but not logged by MARI yet (only when the option says SHOW).
    // Not pending either: a quest that a logged one replaced (MARI logged the second story quest;
    // the first one's start switch stays ON after its removeQuest, so it showed as a second BASIL quest).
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
