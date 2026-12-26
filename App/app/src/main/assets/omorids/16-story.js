// Omori Dual Space patches, part 16 of 21: Scene pictures and story scenes.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// ── 3l. Story scenes: a quiet 2nd screen ─────────────────────────────────────
// OMORI's dialogue files are named by kind: story scenes come from "NN_cutscenes_*" files
// ("01_cutscenes_neighbors", "02_cutscenes_lostball"…), NPC chatter from "*_npc_dialogue_*",
// flavour from "*_flavor_text" etc. Every line goes through the ShowMessage plugin command
// (Text_Language_Processor.js → Game_Interpreter.commandShowLanguageMessage). Only lines from
// the main map event (or a common event it calls) count; parallel events don't. Per run of the
// main event (reset when it starts a new event) we count the lines it actually showed:
//   - CUTSCENE: a line from a cutscenes file (31 files, 01_cutscenes_neighbors …
//     29_cutscenes_basilsplea). Straight away when the event started by itself / by touch
//     (autorun, player/event touch, common events); from the 3rd line when the player started
//     it with A (some cutscene files have one-liners, e.g. inspecting a door).
//   - LONG DIALOGUE: any other dialogue, from its 3rd line (party banter, MARI, side quests,
//     the photo memories `basils_finalmemories`…). 7,871 of 9,535 non-cutscene event pages
//     have 1–2 lines: those stay on the normal screen.
// It lasts while that event runs, plus a short grace so a map change mid-scene doesn't flash.
omorids.STORY_FILE = /cutscene/i;
omorids.STORY_GRACE_MS = 1500;
omorids.LONG_LINES = 3;
omorids.runSeq = 0;
omorids.run = { id: 0, lines: 0, expected: 0, cut: 0, selfStarted: true };
// Look-ahead, so a long conversation is known at its first line (not only at its 3rd): when a
// line shows, the game has already taken its branches, so count the lines still certain to
// come in the block it's in and after it (same or lower indent; a branch only taken sometimes
// sits at a deeper indent and doesn't count), plus those of common events called on that path.
omorids.isMessageCommand = (c) => c && c.code === 356 && /^ShowMessage /.test(c.parameters[0]);
omorids.countAhead = (list, from, depth) => {
    if (!list || depth > 5) return 0;
    let min = list[from - 1] ? list[from - 1].indent : (list[from] ? list[from].indent : 0);
    let n = 0;
    for (let j = from; j < list.length; j++) {
        const c = list[j];
        if (c.indent < min) min = c.indent;
        if (c.indent !== min) continue;
        if (c.code === 115) break; // Exit Event Processing
        if (omorids.isMessageCommand(c)) n++;
        else if (c.code === 117 && $dataCommonEvents[c.parameters[0]]) n += omorids.countAhead($dataCommonEvents[c.parameters[0]].list, 0, depth + 1);
    }
    return n;
};
/** Lines certain to follow the one showing now, along the main event and its called events. */
omorids.linesAhead = () => {
    let n = 0;
    let i = $gameMap._interpreter;
    for (let d = 0; i && d < 20; d++) {
        n += omorids.countAhead(i._list, i._index + 1, 0);
        i = i._childInterpreter;
    }
    return n;
};
omorids.storyKindNow = 0; // 0 none, 1 cutscene, 2 long dialogue (of the running event)
omorids.storyLastKind = 0;
omorids.storyEndedAt = 0;
omorids.inMainEvent = (interp) => {
    let i = typeof $gameMap !== "undefined" && $gameMap ? $gameMap._interpreter : null;
    for (let depth = 0; i && depth < 20; depth++) {
        if (i === interp) return true;
        i = i._childInterpreter;
    }
    return false;
};
omorids.classifyRun = () => {
    const r = omorids.run;
    const n = Math.max(r.lines, r.expected);
    if (r.cut > 0 && (r.selfStarted || n >= omorids.LONG_LINES)) return 1;
    if (n >= omorids.LONG_LINES) return 2;
    return 0;
};
/**
 * A video playing (ysp.VideoPlayer: the cutscene videos, e.g. "whitespace_something.webm" after
 * OMORI's STAB in White Space; 129 uses over the maps, almost all as id 1). Videos have no
 * dialogue lines, so the line count never saw them (player, 2026-12-03).
 */
omorids.videoPlaying = () => {
    try {
        const vp = window.ysp && ysp.VideoPlayer;
        if (!vp || !vp.getVideoById) return false;
        for (const id of [1, 2, 3, "video"]) {
            const v = vp.getVideoById(id);
            const src = v && v.texture && v.texture.baseTexture && v.texture.baseTexture.resource && v.texture.baseTexture.resource.source;
            if (src && !src.paused && !src.ended) return true;
        }
    } catch (e) {}
    return false;
};
/**
 * A scene told in pictures: a full-screen picture the running event put up itself. Many scenes
 * have no dialogue (or 1–3 lines), so the line count never saw them: the wake-ups after a STAB
 * (omori_wakeup_night/day, cut into 640x480 frames), before-bed scenes, Kel at the door, the
 * night living room with MARI at the window, horror pictures, BREAK interludes… (scan of all
 * 609 events that show pictures, 2026-12-04).
 * Not counted:
 * - map-wide layers: overlays/gradients/lighting ("lighting_overlay" is framed 640x480 too and up
 *   the whole time on PLAYER'S HOME (NIGHT)), parallax / ambience backgrounds, other blend modes;
 * - plain black/white fade screens and borders (transitions, not scenes);
 * - battle transitions (the encounter effect has its own handling);
 * - look-at views, where the map stays (player's call, 2026-12-04): mirrors, telescope /
 *   binocular / panorama views, area logos, drawings, signs, notes, photos, the laptop, the
 *   White Space door and lightbulb.
 * Only a picture shown during the current run counts (omorids.run.id), so a picture left up
 * from earlier never turns a later conversation into a scene.
 */
// breaktime_frame: the thin white border round the screen while playing cards with friends
// (NEIGHBOUR'S ROOM): a layer, stretched to the screen edges (player, 2026-12-05: a framed,
// dimmed 4:3 box in 0.5.32).
omorids.LAYER_PICTURE = /overlay|gradient|lighting|parallax|^!|^SW_(Ambience|Wide|BG|Thorns)|^pluto_(platform|party)|raintown_sky|(black|white)_screen|border|^breaktime_frame$|^bt_|^battle_|^release_(energy|stress)/i;
omorids.LOOK_PICTURE = /mirror|^view_|^area_logos$|^pictures_(fa|dw)_extra$|^DW_(bad_drawing|butt_certificate|cool_doodle|pluto_wanted|sw_quest_for_hearts|tvgirl_list)$|^dw_free_jobs$|^SW_Tier_List$|^(ancient_code|emotions_guide|recipe_for_disaster|pessis_thing|pessis_thing_no_bg|black_key)$|^family_photo_|^ws_(door|laptop)|^hangman_laptop$|^lightbulbs$/i;
omorids.scenePicture = (p) => {
    if (!p || !p._name || p.opacity() <= 0 || p.blendMode() !== 0) return false;
    if (p._omoridsRun !== omorids.run.id) return false;
    if (omorids.LAYER_PICTURE.test(p._name) || omorids.LOOK_PICTURE.test(p._name)) return false;
    const b = ImageManager.loadPicture(p._name);
    if (!b || !b.isReady()) return false;
    const f = p._frameData && p._frameData.frames && p._frameData.frames[0];
    const w = (f ? f.width : b.width) * Math.abs(p.scaleX()) / 100;
    const h = (f ? f.height : b.height) * Math.abs(p.scaleY()) / 100;
    return w >= 600 && h >= 440;
};
omorids.scenePicturePlaying = () => {
    try {
        if (typeof $gameScreen === "undefined" || !$gameScreen || !$gameMap.isEventRunning()) return false;
        return $gameScreen._pictures.some(omorids.scenePicture);
    } catch (e) {}
    return false;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-scene-pictures",
    patch: () => {
        // Which run put each picture up (-1 = none: shown while no blocking event ran).
        const show = Game_Screen.prototype.showPicture;
        Game_Screen.prototype.showPicture = function (pictureId) {
            const r = show.apply(this, arguments);
            try {
                const p = this.picture(pictureId);
                if (p) p._omoridsRun = $gameMap && $gameMap.isEventRunning() ? omorids.run.id : -1;
            } catch (e) {}
            return r;
        };
    },
});
/**
 * The STAB sequence is common events with no dialogue: CE34 "★ Stab Function" runs the stab
 * sprite animation (CE174), full-screen picture slides ("-- Slide: Looking at Photos" /
 * "Floating Sheets"), "★ Stab: Days Left", then "★ Wake: Night/Day" (player, 2026-12-04: the
 * part before the name input). Any of these anywhere in the main event chain = a cutscene.
 */
omorids.sceneLists = null;
omorids.sceneEventRunning = () => {
    try {
        if (!omorids.sceneLists) {
            if (typeof $dataCommonEvents === "undefined" || !$dataCommonEvents) return false;
            omorids.sceneLists = new Set($dataCommonEvents
                .filter((c) => c && /^★ (Stab Function|Stab:|Wake:)|^-- Slide:/.test(c.name))
                .map((c) => c.list));
        }
        let i = $gameMap._interpreter;
        for (let d = 0; i && d < 20; d++) {
            if (i.isRunning() && omorids.sceneLists.has(i._list)) return true;
            i = i._childInterpreter;
        }
    } catch (e) {}
    return false;
};
// BREAK TIME at a picnic (cooler → CE399): the friends' chat comes from "breaktime_chatter",
// shown by the map's parallel "BreakCam" event (map 145, EV15 page 1), not the
// main event, so the line count never saw it (player, 2026-12-06: "most picnic conversations are
// 5+ lines" but kept the map). Any line from that file is a long dialogue from its first line,
// while its message is open and for the grace period after.
omorids.BREAK_FILE = /^breaktime_chatter$/i;
omorids.breakChatAt = 0;
omorids.breakChatKind = () => {
    if (!omorids.breakChatAt) return 0;
    if (typeof $gameMessage !== "undefined" && $gameMessage && $gameMessage.isBusy()) omorids.breakChatAt = performance.now();
    if (performance.now() - omorids.breakChatAt < omorids.STORY_GRACE_MS) return 2;
    omorids.breakChatAt = 0;
    return 0;
};
/** 0 none, 1 cutscene, 2 long dialogue — while the event runs, then for the grace period. */
omorids.storyKind = () => {
    if (typeof $gameMap === "undefined" || !$gameMap) return 0;
    if (omorids.breakChatKind()) return 2;
    if (omorids.videoPlaying() || omorids.sceneEventRunning()) {
        omorids.storyLastKind = 1;
        omorids.storyEndedAt = 0;
        return 1;
    }
    if ($gameMap.isEventRunning()) {
        // The line count first, so a long conversation over a picture keeps its running dialogue.
        const k = omorids.classifyRun() || (omorids.scenePicturePlaying() ? 1 : 0);
        if (k) { omorids.storyLastKind = k; omorids.storyEndedAt = 0; return k; }
        // A scene is often a chain of events: the next one starts with 0 lines and only counts
        // once its lines show, so the map flashed in between (outside BASIL's house, player
        // 2026-12-03). While events keep running without a break, the scene keeps its kind.
        if (omorids.storyLastKind && omorids.run.lines === 0) return omorids.storyLastKind;
        if (omorids.storyLastKind === 1) return 1;
        return 0;
    }
    if (omorids.storyLastKind && !omorids.storyEndedAt) omorids.storyEndedAt = performance.now();
    if (omorids.storyEndedAt && performance.now() - omorids.storyEndedAt < omorids.STORY_GRACE_MS) return omorids.storyLastKind;
    omorids.storyLastKind = 0;
    omorids.storyEndedAt = 0;
    return 0;
};
/** The game is building atmosphere (player, 2026-12-23: "when the game is trying to build
 *  atmosphere (cutscenes, spooky parts, etc) we might want to put the zoom level back to
 *  default"): a cutscene (storyKind 1: story lines, scenes told in pictures, videos, STAB /
 *  wake scenes; the 2nd screen's quiet logo goes by the same), the night scene and FEAR OF
 *  HEIGHTS (mapMood), OMORI alone at night (spook), or a fear effect over the map. The L2 zoom
 *  steps back to 1× and a FILL room goes back to its 4:3 box meanwhile. */
omorids.atmosphere = () => {
    try {
        if (omorids.storyKind() === 1) return true;
        if (omorids.mapMood() || omorids.spook()) return true;
        return $gameScreen._pictures.some((p) => p && p._name && p.opacity() > 0 && omorids.FEAR_PICTURE.test(p._name));
    } catch (e) {
        return false;
    }
};
/** What the 2nd screen shows for it, after the options: 0 normal, 1 logo, 2 dialogue. */
omorids.storyView = (kind) => {
    if (kind === 1) return [1, 2, 0][omorids.option("omoridsStoryScenes")];
    if (kind === 2) return omorids.option("omoridsLongDialogue") === 0 ? 2 : 0;
    return 0;
};
nwcompat.patches.push({
    stage: "onload",
    target: "omori",
    name: "omorids-story-scenes",
    patch: () => {
        // A new event on the main interpreter = a new run. Started by itself = not action button:
        // map event trigger 1–3 (touch / autorun) or no map event (autorun/reserved common event).
        const setup = Game_Interpreter.prototype.setup;
        Game_Interpreter.prototype.setup = function (list, eventId) {
            if (typeof $gameMap !== "undefined" && $gameMap && this === $gameMap._interpreter) {
                let self = true;
                try {
                    const ev = eventId > 0 ? $gameMap.event(eventId) : null;
                    const page = ev && ev.page && ev.page();
                    if (page) self = page.trigger !== 0;
                } catch (e) {}
                omorids.run = { id: ++omorids.runSeq, lines: 0, expected: 0, cut: 0, selfStarted: self };
            }
            return setup.apply(this, arguments);
        };
        const show = Game_Interpreter.prototype.commandShowLanguageMessage;
        if (!show) return;
        Game_Interpreter.prototype.commandShowLanguageMessage = function (code) {
            try {
                if (omorids.BREAK_FILE.test(String(code || "").split(".")[0])) omorids.breakChatAt = performance.now();
                if (omorids.inMainEvent(this)) {
                    const r = omorids.run;
                    r.lines++;
                    if (omorids.STORY_FILE.test(String(code || "").split(".")[0])) r.cut++;
                    r.expected = Math.max(r.expected, r.lines + omorids.linesAhead());
                }
            } catch (e) {}
            return show.apply(this, arguments);
        };
        // A loaded save or a new game never starts inside a scene.
        const load = DataManager.loadGame;
        DataManager.loadGame = function () {
            omorids.run = { id: ++omorids.runSeq, lines: 0, expected: 0, cut: 0, selfStarted: true };
            omorids.storyLastKind = 0;
            omorids.storyEndedAt = 0;
            return load.apply(this, arguments);
        };
    },
});

// ── 3j. Faraway day card ─────────────────────────────────────────────────────
// The save menu's chapter (var 23, "THREE DAYS LEFT...") is only written by the save common
// event (CE3 "★ Picnic Save") right before saving, so it lags behind the story between saves.
// Same decision tree as CE3, evaluated live (checked 2026-11-30 by dumping CE3):
//   sw 222 → "???"; var 1101 = 1 → MOVING DAY; sw 1057 → ONE DAY LEFT (or "???" on maps
//   356 / 380); sw 1222 → ONE DAY LEFT; sw 1112 → TWO DAYS LEFT; sw 995 → THREE DAYS LEFT;
//   else PROLOGUE. Shown through XX_BLUE.Chapter_Names, like the save menu (translated).
omorids.CHAPTER_KEYS = { "???": "unknown", "MOVING DAY": "moving_day", "ONE DAY LEFT...": "one_day_left",
    "TWO DAYS LEFT...": "two_days_left", "THREE DAYS LEFT...": "three_days_left", "PROLOGUE": "prologue" };
omorids.liveChapter = () => {
    const sw = (id) => $gameSwitches.value(id);
    if (sw(222)) return "???";
    if ($gameVariables.value(1101) === 1) return "MOVING DAY";
    if (sw(1057)) return [356, 380].includes($gameMap.mapId()) ? "???" : "ONE DAY LEFT...";
    if (sw(1222)) return "ONE DAY LEFT...";
    if (sw(1112)) return "TWO DAYS LEFT...";
    if (sw(995)) return "THREE DAYS LEFT...";
    return "PROLOGUE";
};
// Time of day. Faraway's maps carry it in their editor name ("PLAYER'S HOUSE (SUNSET)",
// "HOBBEEZ (NIGHT)"); the streets don't (one map for day and sunset, under "FARAWAY TOWN
// (DAY + SUNSET)"), so: own suffix → a parent's (NIGHT) → the game's own flags, the ones its
// map events check: sw 464 "FA NIGHT", sw 159 "IS IT SUNSET".
omorids.farawayPhase = () => {
    let info = $dataMapInfos[$gameMap.mapId()];
    for (let depth = 0; info && depth < 4; depth++) {
        const m = /\((DAY|SUNSET|NIGHT)\)\s*$/.exec(info.name || "");
        if (m) return m[1];
        info = $dataMapInfos[info.parentId];
    }
    // The night scene's maps without a (NIGHT) name (FEAR OF HEIGHTS, where the FA NIGHT switch
    // is off: it said DAY; player, 2026-12-05).
    try { if (omorids.mapMood()) return "NIGHT"; } catch (e) {}
    if ($gameSwitches.value(464)) return "NIGHT";
    if ($gameSwitches.value(159)) return "SUNSET";
    return "DAY";
};
// Which of the last days it is, for the calendar on the day card: THREE DAYS LEFT = 1 …
// MOVING DAY = 4; 0 (no calendar) for the prologue and "???".
omorids.DAY_NUMBERS = { "THREE DAYS LEFT...": 1, "TWO DAYS LEFT...": 2, "ONE DAY LEFT...": 3, "MOVING DAY": 4 };
omorids.farawayDay = () => {
    if ($gameVariables.value(22) !== 2) return null;
    try {
        const raw = omorids.liveChapter();
        const names = LanguageManager.getMessageData("XX_BLUE.Chapter_Names") || {};
        return { chapter: names[omorids.CHAPTER_KEYS[raw]] || raw, phase: omorids.farawayPhase(), day: omorids.DAY_NUMBERS[raw] || 0 };
    } catch (e) {
        return null;
    }
};
