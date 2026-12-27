// Omori Dual Space patches, part 22 of 22: the TOWN map of Faraway Town.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 3m. TOWN. Faraway is split into many small maps (each street, the crossroads, the park, the
//     church, every house, each in a day, sunset and night version), so the room map never
//     shows how the town fits together. TOWN is a zoomed-out level of the MAP tab: the streets
//     as roads, each house a small box on its street (player, 2026-12-26: tap a house for who
//     lives there). Layout: the street exits, found by scanning every Faraway map (2026-12-26).
//     The app draws it at fixed spots (TownPanel.kt); this part says what's been visited.
//
//     Spoilers: a place shows only once you've been there (the room map's "seen" store has it),
//     and a house's name only once you've been inside. Names come from the game's map list at
//     runtime, never from this file.
//
//     places: place id (the map the app positions it by) → every map that counts as being
//     there. houses: per place, its houses in door order along the street, each as every map
//     that counts as being inside (day, sunset, night, rooms under it).
omorids.TOWN = {
    places: {
        13: [13], 22: [22], 31: [31], 45: [45],
        75: [75, 76, 320],
        40: [40, 43, 85, 41, 42, 44],
        63: [63, 73, 83, 64, 74, 84],
        55: [55, 65, 81],
    },
    houses: {
        13: [[14, 18, 78, 391, 393, 450], [15, 19, 79], [16, 20], [17, 21]],
        22: [[23, 27], [24, 28], [25, 29], [26, 30]],
        31: [[32, 36], [33, 37], [34, 38], [35, 39]],
        45: [[46, 50, 80], [47, 51], [48, 52], [49, 53]],
        // The pharmacy (62/72) only opens off OTHERMART (56/66), so it counts as that shop.
        55: [[58, 68, 82], [57, 67], [56, 66, 62, 72], [59, 69], [60, 70], [61, 71]],
    },
};

/** A map-list name as a short label: "-- CHURCH (DAY)" → "CHURCH". */
omorids.townName = (mapId) => {
    const info = typeof $dataMapInfos !== "undefined" && $dataMapInfos[mapId];
    return String((info && info.name) || "")
        .replace(/^[-\s]+/, "")
        .replace(/\s*\((DAY|SUNSET|NIGHT|MORNING)\)\s*$/i, "")
        .trim().toUpperCase();
};

/** A house's label: whose it is ("KIM", "KEL & HERO"), "HOME" for the player's own. */
omorids.houseName = (mapId) => {
    const n = omorids.townName(mapId);
    if (/^PLAYER/.test(n)) return "HOME";
    return n.replace(/('S)?\s+(HOUSE|HOME)$/, "").replace(/\s+AND\s+/g, " & ").trim();
};

/** Where the player is: { place, house } (house = index + 1, 0 outside), or null outside town. */
omorids.townWhere = (mapId) => {
    const T = omorids.TOWN;
    for (const p in T.places) if (T.places[p].includes(mapId)) return { place: +p, house: 0 };
    for (const p in T.houses) {
        const k = T.houses[p].findIndex((ids) => ids.includes(mapId));
        if (k >= 0) return { place: +p, house: k + 1 };
    }
    return null;
};

omorids.townCache = { sig: "", value: null };

/**
 * The TOWN map for the app, or null outside Faraway Town:
 * { here, house, places: [{ id, name, houses: [{ name, seen }] }] }, visited places only
 * (plus the one you're in). An unvisited house is sent without a name.
 */
omorids.town = () => {
    const mapId = $gameMap.mapId();
    const where = omorids.townWhere(mapId);
    if (!where) return null;
    const seen = (typeof $gameSystem !== "undefined" && $gameSystem[omorids.SEEN_KEY]) || {};
    const sig = mapId + ":" + Object.keys(seen).length;
    if (omorids.townCache.sig === sig) return omorids.townCache.value;
    const been = (ids) => ids.some((id) => seen[id] !== undefined || id === mapId);
    const T = omorids.TOWN;
    const places = [];
    for (const p in T.places) {
        const houses = (T.houses[p] || []).map((ids) => {
            const inside = been(ids);
            return { name: inside ? omorids.houseName(ids[0]) : "", seen: inside };
        });
        if (!been(T.places[p]) && +p !== where.place && !houses.some((h) => h.seen)) continue;
        places.push({ id: +p, name: omorids.townName(+p), houses });
    }
    const value = { here: where.place, house: where.house, places };
    omorids.townCache = { sig, value };
    return value;
};

// Exit signs on the room map (player, 2026-12-27): where a road or door leads to another TOWN
// place. Faraway's exits are scripts that put the target map in variable 9 (see the audit
// note above), or a plain Transfer Player. Houses don't get signs (every door would), only
// other places; a place not visited yet gets an arrow without its name.

/** The map an event page sends you to, or 0. */
omorids.exitTarget = (page) => {
    for (const c of (page && page.list) || []) {
        if (c.code === 201 && c.parameters[0] === 0) return c.parameters[1];
        if (c.code === 355 || c.code === 655) {
            const m = /\$gameVariables\.setValue\(\s*9\s*,\s*(\d+)\s*\)/.exec(String(c.parameters[0]));
            if (m) return +m[1];
        }
    }
    return 0;
};

omorids.exitCache = { sig: "", value: [] };
/** Exit signs [x, y, name] in the room map's tiles (cropped like the markers), seen tiles only. */
omorids.exits = () => {
    const c = omorids.mapCache;
    const mapId = $gameMap.mapId();
    if (!c.seen || c.id !== mapId) return [];
    const here = omorids.townWhere(mapId);
    if (!here || here.house) return [];
    const seen = (typeof $gameSystem !== "undefined" && $gameSystem[omorids.SEEN_KEY]) || {};
    let seenTiles = 0;
    for (let i = 0; i < c.seen.length; i++) seenTiles += c.seen[i];
    const sig = mapId + ":" + c.room + ":" + Object.keys(seen).length + ":" + seenTiles;
    if (omorids.exitCache.sig === sig) return omorids.exitCache.value;
    const [x0, y0, x1, y1] = omorids.viewBox(c);
    const groups = new Map();
    for (const e of $gameMap.events()) {
        if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1 || !omorids.isSeen(c, e.y * c.w + e.x)) continue;
        const w = omorids.townWhere(omorids.exitTarget(e.page()));
        if (!w || w.house || w.place === here.place) continue;
        const g = groups.get(w.place) || [];
        g.push([e.x - x0, e.y - y0]);
        groups.set(w.place, g);
    }
    const value = [];
    for (const [place, tiles] of groups) {
        const been = omorids.TOWN.places[place].some((id) => seen[id] !== undefined);
        const x = Math.round(tiles.reduce((a, t) => a + t[0], 0) / tiles.length);
        const y = Math.round(tiles.reduce((a, t) => a + t[1], 0) / tiles.length);
        value.push([x, y, been ? omorids.townName(place) : ""]);
    }
    omorids.exitCache = { sig, value };
    return value;
};
