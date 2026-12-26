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
    return data ? omorids.cleanText(data.text) : "";
};

/** "-- BASIL STREET", "ARTIST'S HOUSE (DAY)" → "BASIL STREET", "ARTIST'S HOUSE". */
omorids.errandPlace = (mapId) => {
    const info = typeof $dataMapInfos !== "undefined" && $dataMapInfos[mapId];
    return info ? String(info.name || "").replace(/^[-\s]+/, "").replace(/\s*\((DAY|SUNSET|NIGHT)\)\s*$/i, "").trim() : "";
};

/** The giver's spot on the TOWN map as [place, house], or null (22-town.js loads after this). */
omorids.errandTown = (mapId) => {
    const w = omorids.townWhere && omorids.townWhere(mapId);
    return w ? [w.place, w.house] : null;
};

omorids.errandCache = { sig: null, value: [] };
/** The errands to show, in Faraway only: open first, then missed, then done. */
omorids.errands = () => {
    if ($gameVariables.value(22) !== 2) return [];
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
