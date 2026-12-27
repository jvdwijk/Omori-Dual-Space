// Omori Dual Space patches, part 21 of 22: Faraway Town errands.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 3k. ERRANDS. Faraway has no quest log (MARI's tracker, CE 63, only logs Headspace quests),
//     but every errand has "Q- …" switches the game turns on step by step (found by scanning
//     every map and common event, 2026-12-26). Like MARI's advice, each errand shows one line
//     that changes with the step reached (player, 2026-12-26). Lines are the game's own, read
//     from its text files at runtime ("file.message_N", the giver asking and thanking), or a
//     short hint of ours for the steps in between, where the game's line says little.
//     An errand only appears once its first switch is on; nothing ahead of the player shows.
//
//     steps: the errand's switches in story order (the first one starts it); end: the switch
//     that finishes it (0: the last step is the end). lines[i]: what to show once steps[i] is
//     the furthest step reached; done: the line once finished. map: where the giver is.
//     closes: a later day that takes the errand away (MISSED if it comes first): a switch
//     number (missed unless finished by then), or [switch, stepSwitch] for a part that has to
//     be reached by then (the TV REMOTE's three days). Found by a second scan: the giver's
//     page that finishes the errand gets replaced by a higher page with that day's switch.
//     Day switches: 1010 night 1, 1023 day 2, 1029 day 2 (BASIL's scream), 1033 night 2.
omorids.ERRANDS = [
    { id: "lostlucas", title: "LOST LUCAS", map: 45, steps: [106, 107], end: 108, closes: [1029],
        lines: ["sidequest_farawaytown_lostlucas.message_1", "Found LUCAS. Back to the ARTIST's house."],
        done: "sidequest_farawaytown_lostlucas.message_5" },
    { id: "bringangel", title: "BRING ANGEL HOME", map: 49, steps: [103, 105, 109], end: 104,
        lines: ["sidequest_farawaytown_bringangel.message_1", "ANGEL is heading home.", "Back to the ARTIST."],
        done: "sidequest_farawaytown_bringangel.message_29" },
    { id: "medication", title: "MEDICATION", map: 22, steps: [113, 114], end: 115, closes: [1010],
        lines: ["sidequest_farawaytown_medication.message_8", "Got the medicine. Back to the YELLOW BUN GRANNY."],
        done: "sidequest_farawaytown_medication.message_22" },
    { id: "shears", title: "MISSING SHEARS", map: 22, steps: [122, 123], end: 124, closes: [1010],
        lines: ["sidequest_farawaytown_missingshears.message_5", "Found the GARDEN SHEARS. Back to the RED-GLASSES LADY."],
        done: "sidequest_farawaytown_missingshears.message_7" },
    { id: "fixpipe", title: "THE LEAKY PIPE", map: 59, steps: [116, 117, 118, 120, 119], end: 121,
        lines: ["sidequest_farawaytown_fixpipe.message_8", "The leak won. He'll try again tomorrow.",
            "sidequest_farawaytown_fixpipe.message_18", "The leak won again. Maybe tomorrow.",
            "sidequest_farawaytown_fixpipe.message_43"],
        done: "sidequest_farawaytown_fixpipe.message_66" },
    { id: "remote", title: "THE TV REMOTE", map: 16, steps: [131, 132, 133, 134, 135, 136, 137, 138], end: 139, closes: [[1010, 133], [1059, 136]],
        lines: ["sidequest_farawaytown_wherestheremote.message_3", "Found the TV REMOTE. Back to the couch.",
            "sidequest_farawaytown_wherestheremote.message_8", "sidequest_farawaytown_wherestheremote.message_12",
            "Found the TV REMOTE again. Back to the couch.", "sidequest_farawaytown_wherestheremote.message_15",
            "sidequest_farawaytown_wherestheremote.message_18", "Found the TV REMOTE. Back to the couch."],
        done: "sidequest_farawaytown_wherestheremote.message_23" },
    { id: "lamp", title: "THE NEW LAMP", map: 45, steps: [129, 128], end: 130, closes: [1033],
        lines: ["sidequest_farawaytown_pickupfurniture.message_1", "Got the lamp. Back to the FASHIONABLE MOM."],
        done: "sidequest_farawaytown_pickupfurniture.message_17" },
    { id: "tutorbrent", title: "MATH TUTOR", map: 23, steps: [126, 127], end: 269, closes: [1023],
        lines: ["sidequest_farawaytown_tutorbrent.message_1", "Lesson done. Time to get paid."],
        done: "sidequest_farawaytown_tutorbrent.message_36" },
    { id: "tutorjoy", title: "LANGUAGE TUTOR", map: 25, steps: [125], end: 270, closes: [1023],
        lines: ["sidequest_farawaytown_tutorjoy.message_1"],
        done: "sidequest_farawaytown_tutorjoy.message_31" },
    { id: "pie", title: "THE PIE", map: 16, steps: [143, 144], end: 145, closes: [1023],
        lines: ["The ALL-AMERICAN MOM has a pie in the oven.", "Took the pie out of the oven."],
        done: "Pie saved." },
    { id: "meat", title: "FORGOT THE MEAT", map: 63, steps: [146, 147], end: 148,
        lines: ["sidequest_farawaytown_forgotmeat.message_3", "Got the MEAT. Back to KEL'S DAD."],
        done: "sidequest_farawaytown_forgotmeat.message_9" },
    { id: "game", title: "A BIRTHDAY GAME", map: 58, steps: [149, 150], end: 151, closes: [1010],
        lines: ["sidequest_farawaytown_birthdaygift1.message_4", "Picked a game. Back to the WRINKLY FOREHEAD man."],
        done: "sidequest_farawaytown_birthdaygift1.message_14" },
    { id: "ring", title: "RING IN THE SINK", map: 34, steps: [152, 153], end: 154, closes: [1010],
        lines: ["sidequest_farawaytown_ringinthesink.message_11", "Found the WEDDING RING. Give it back."],
        done: "sidequest_farawaytown_ringinthesink.message_15" },
    { id: "chocolate", title: "ANNIVERSARY GIFT", map: 61, steps: [261], end: 263, closes: [1033],
        lines: ["sidequest_farawaytown_anniversarychoco.message_4"],
        done: "sidequest_farawaytown_anniversarychoco.message_13" },
    { id: "lunch", title: "THE LUNCHBOX", map: 25, steps: [252, 253], end: 254,
        lines: ["Deliver the LUNCHBOX.", "Delivered. Back to the THICK EYEBROWS man."],
        done: "sidequest_farawaytown_michaelslunch.message_19" },
    // One switch each: they start and finish in one go, so they only show as done.
    { id: "jesse", title: "OFF THE CHAIR", map: 47, steps: [140], end: 0, lines: [], done: "sidequest_farawaytown_birthdaygift2.message_26" },
    { id: "paint", title: "PICKING PAINT", map: 59, steps: [141], end: 0, lines: [], done: "sidequest_farawaytown_pickingpaint.message_25" },
    { id: "hobo", title: "THE SMELLY HOBO", map: 63, steps: [142], end: 0, lines: [], done: "sidequest_farawaytown_smellyhobo.message_8" },
    { id: "cooking", title: "COOKING", map: 33, steps: [157], end: 0, lines: [], done: "sidequest_farawaytown_cooking.message_21" },
    { id: "seashell", title: "A SEASHELL", map: 16, steps: [158], end: 0, lines: [], done: "sidequest_farawaytown_seashells.message_31" },
    { id: "highscore", title: "HIGH SCORE", map: 57, steps: [255], end: 0, lines: [], done: "sidequest_farawaytown_ginohighscore.message_10" },
    { id: "pizza", title: "ANNIVERSARY DINNER", map: 57, steps: [258], end: 0, lines: [], done: "sidequest_farawaytown_anniversarypizza.message_26" },
    { id: "brentpark", title: "A DAY OFF FOR BRENT", map: 23, steps: [110], end: 0, lines: [], done: "sidequest_farawaytown_sneakingoutbrent.message_9" },
    { id: "joypark", title: "A DAY OFF FOR JOY", map: 25, steps: [271], end: 0, lines: [], done: "sidequest_farawaytown_sneakingoutjoy.message_9" },
];

/**
 * Where an errand stands, from a switch reader: null (not started: not shown), or
 * {step, done, missed}. step = index of the furthest step switch that is on.
 */
omorids.errandState = (e, sw) => {
    let step = -1;
    e.steps.forEach((id, i) => { if (sw(id)) step = i; });
    const done = e.end ? sw(e.end) : step === e.steps.length - 1;
    if (step < 0 && !done) return null;
    const last = e.end || e.steps[e.steps.length - 1];
    const missed = !done && (e.closes || []).some((c) => (Array.isArray(c) ? sw(c[0]) && !sw(c[1]) : sw(c) && !sw(last)));
    return { step: Math.max(step, 0), done: done, missed: missed };
};

/** A line: the game's own text for a "file.message_N" key, else our hint as it is. */
omorids.errandLine = (line) => {
    if (!/\.message_\d+$/.test(line)) return line;
    const data = (typeof LanguageManager !== "undefined" && LanguageManager.getMessageData(line)) || null;
    // Without the name box: the game puts the speaker last, which read "...PLAZA.KEL:".
    return data ? omorids.cleanText(data.text, false) : "";
};

/** "-- BASIL STREET", "ARTIST'S HOUSE (DAY)" → "BASIL STREET", "ARTIST'S HOUSE". */
omorids.errandPlace = (mapId) => {
    const info = typeof $dataMapInfos !== "undefined" && $dataMapInfos[mapId];
    // The player's own house (day / night maps) is HOME, as on TOWN; PLAYER STREET stays a street.
    if (info && /^[-\s]*PLAYER'S\s/.test(info.name || "")) return "HOME";
    return info ? String(info.name || "").replace(/^[-\s]+/, "").replace(/\s*\((DAY|SUNSET|NIGHT)\)\s*$/i, "").trim() : "";
};

/** The giver's spot on the TOWN map as [place, house], or null (22-town.js loads after this). */
omorids.errandTown = (mapId) => {
    const w = omorids.townWhere && omorids.townWhere(mapId);
    return w ? [w.place, w.house] : null;
};

// 3l. MAIN STORY. Faraway has no objective text, but the game turns on a "DayN FA - …" switch
//     as each story step happens (found by scanning every map and common event, 2026-12-27),
//     and the cutscene that turns it on ends with a friend saying where to go next. So the
//     ERRANDS tab can show the current goal in that friend's own words, read from the game's
//     text files at runtime, and a star on the TOWN map where it is (player, 2026-12-27).
//     Nothing ahead of the player shows: a goal only counts once its cutscene is over, so the
//     line on screen is one the game has already said.
//
//     STORY is in story order. start: switches that are all on once the goal has been given
//     (a number), or a self switch ([map, event, letter]). The current goal is the last one
//     started on today's day; it goes when the next one starts, or when it is finished: end
//     (any of these switches on) or endMaps (you've been there since, kept in the save).
//     notOn: maps where it doesn't count yet (its line comes as you leave them). alts: a later
//     line (and spot) once that switch is on, first match wins. map 0: no star (the line
//     doesn't say where). Day 3 runs on its own "Day 3 …" switches. Nights and the last
//     day have no rows: nothing shows there.
omorids.STORY = [
    { day: 1, start: [[13, 18, "A"]], end: [996], line: "09_cutscenes_hobbeez.message_15", map: 58 },
    // Inside HOBBEEZ: its entrance scene (event 36) and taking the gift off the shelf (event 4)
    // set only self switches; buying it at the counter turns on 996 (player, 2026-12-27).
    { day: 1, start: [[58, 36, "A"]], end: [996], line: "09_cutscenes_hobbeez.message_56", map: 58 },
    { day: 1, start: [[58, 4, "A"]], end: [996], line: "09_cutscenes_hobbeez.message_77", map: 58 },
    { day: 1, start: [997], notOn: [58, 68], line: "10_cutscenes_fakeknifefight.message_2", map: 63 },
    { day: 1, start: [998], line: "10_cutscenes_fakeknifefight.message_110", map: 46 },
    { day: 1, start: [999], line: "11_cutscenes_stolenalbum_pt1.message_19", map: 63 },
    { day: 1, start: [1000], line: "11_cutscenes_stolenalbum_pt1.message_93", map: 55 },
    { day: 1, start: [1001], line: "11_cutscenes_stolenalbum_pt1.message_167", map: 61 },
    { day: 1, start: [1002], line: "12_cutscenes_stolenalbum_pt2.message_22", map: 55 },
    { day: 1, start: [1003], line: "12_cutscenes_stolenalbum_pt2.message_96", map: 40, endMaps: [40, 43, 85, 41, 42, 44] },
    // Sunsets (third scan, 2026-12-27): only steps whose line names the next place.
    { day: 1, start: [1005], line: "13_cutscenes_dinneratbasils.message_22", map: 50, endMaps: [50] },
    { day: 2, start: [1023], line: "17_cutscenes_pollysworry.message_2", map: 55,
        alts: [{ when: 343, line: "17_cutscenes_pollysworry.message_64", map: 57 }, { when: 342, line: "17_cutscenes_pollysworry.message_63", map: 56 }] },
    { day: 2, start: [342, 343], line: "17_cutscenes_pollysworry.message_62", map: 15 },
    { day: 2, start: [1026], end: [1027], line: "17_cutscenes_pollysworry.message_105", map: 15 },
    { day: 2, start: [1028], end: [1029], line: "17_cutscenes_pollysworry.message_149", map: 0 },
    { day: 2, start: [1031], end: [1032], line: "18_cutscenes_secretlake.message_111", map: 50 },
    { day: 2, start: [1032], line: "18_cutscenes_secretlake.message_173", map: 78, endMaps: [78] },
    // Day 3 has no "Day3FA" chain past breakfast: its steps are the "Day 3 …" switches 683-688
    // (second scan, 2026-12-27; map 982 is a debug map and was left out).
    { day: 3, start: [683], line: "26_cutscenes_aubrey.message_19", map: 31 },
    { day: 3, start: [684], line: "26_cutscenes_aubrey.message_55", map: 35 },
    { day: 3, start: [685], line: "26_cutscenes_aubrey.message_143", map: 45 },
    { day: 3, start: [687], end: [688], line: "27_cutscenes_treehouse.message_50", map: 0 },
    // 693 is set again on arriving in BASIL STREET; 705 / 694 come with the talk there.
    { day: 3, start: [693], line: "faraway_something_about_basil.message_48", map: 45, endMaps: [50],
        alts: [{ when: 705, line: "28_cutscenes_helpbasil.message_6", map: 50 }, { when: 694, line: "28_cutscenes_helpbasil.message_6", map: 50 }] },
];
// Goals finished by going somewhere, kept in the save by their line (row numbers move when
// rows are added). Saves from 0.7.14-0.7.22 kept row numbers under the old key, and only one
// row had endMaps then: that row's line.
omorids.STORY_DONE_KEY = "_omoridsStoryDoneLines";
omorids.STORY_DONE_OLD = "_omoridsStoryDone";
omorids.storyDone = () => {
    const sys = $gameSystem;
    if (!sys[omorids.STORY_DONE_KEY]) {
        const old = sys[omorids.STORY_DONE_OLD];
        const row = omorids.STORY.find((g) => g.line === "12_cutscenes_stolenalbum_pt2.message_96");
        sys[omorids.STORY_DONE_KEY] = old && Object.keys(old).length && row ? { [row.line]: 1 } : {};
    }
    return sys[omorids.STORY_DONE_KEY];
};

/**
 * The current goal as {i, line, map}, or null. Pure, for the tests: sw(id) and self([map, ev, ch])
 * read the game, done[line] = finished by visiting one of its endMaps.
 */
omorids.storyStep = (day, mapId, sw, self, done) => {
    const on = (s) => (Array.isArray(s) ? self(s) : sw(s));
    let cur = -1;
    omorids.STORY.forEach((g, i) => {
        if (g.day === day && g.start.every(on) && !(g.notOn || []).includes(mapId)) cur = i;
    });
    if (cur < 0) return null;
    const g = omorids.STORY[cur];
    if ((g.end || []).some(sw) || (done && done[g.line])) return null;
    const alt = (g.alts || []).find((a) => sw(a.when));
    return { i: cur, line: alt ? alt.line : g.line, map: alt ? alt.map : g.map };
};

omorids.storyHeld = { sys: null, value: null };
/** The goal row for ERRANDS, or null. Held while an event runs, so it never runs ahead of a cutscene. */
omorids.storyRow = () => {
    const held = omorids.storyHeld;
    if ($gameMap.isEventRunning()) return held.sys === $gameSystem ? held.value : null;
    const day = (omorids.farawayDay() || {}).day || 0;
    const done = omorids.storyDone();
    const step = omorids.storyStep(day, $gameMap.mapId(),
        (id) => $gameSwitches.value(id), (k) => $gameSelfSwitches.value(k), done);
    const g = step && omorids.STORY[step.i];
    if (g && g.endMaps && g.endMaps.includes($gameMap.mapId())) {
        $gameSystem[omorids.STORY_DONE_KEY] = Object.assign({}, done, { [g.line]: 1 });
        held.sys = $gameSystem;
        held.value = null;
        return null;
    }
    const sig = step ? step.i + step.line : "";
    if (held.sys !== $gameSystem || held.sig !== sig) {
        held.sys = $gameSystem;
        held.sig = sig;
        held.value = step ? {
            id: "main",
            name: "TODAY",
            place: step.map ? omorids.errandPlace(step.map) : "",
            state: "open",
            text: omorids.errandLine(step.line),
            town: step.map ? omorids.errandTown(step.map) : null,
            main: true,
        } : null;
    }
    return held.value;
};

omorids.errandCache = { sig: null, value: [] };
/** The errands to show, in Faraway only: today's goal, then open, missed, done. */
omorids.errands = () => {
    if ($gameVariables.value(22) !== 2) return [];
    const main = omorids.storyRow();
    const rest = omorids.sideErrands();
    return main ? [main].concat(rest) : rest;
};

/** The side errands: open first, then missed, then done. */
omorids.sideErrands = () => {
    const sw = (id) => $gameSwitches.value(id);
    const rows = [];
    for (const e of omorids.ERRANDS) {
        const st = omorids.errandState(e, sw);
        if (st) rows.push({ e: e, st: st });
    }
    const sig = rows.map((r) => r.e.id + r.st.step + (r.st.done ? "d" : "") + (r.st.missed ? "m" : "")).join(",");
    if (sig === omorids.errandCache.sig) return omorids.errandCache.value;
    const rank = (st) => (st.done ? 2 : st.missed ? 1 : 0);
    omorids.errandCache.value = rows
        .sort((a, b) => rank(a.st) - rank(b.st))
        .map(({ e, st }) => ({
            id: e.id,
            name: e.title,
            place: omorids.errandPlace(e.map),
            state: st.done ? "done" : st.missed ? "missed" : "open",
            text: omorids.errandLine(st.done ? e.done : e.lines[st.step] || ""),
            // Where its pin goes on the TOWN map (22-town.js): [place, house], house 0 = outside.
            town: omorids.errandTown(e.map),
        }));
    omorids.errandCache.sig = sig;
    return omorids.errandCache.value;
};
