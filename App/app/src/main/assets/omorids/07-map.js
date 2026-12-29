// Omori Dual Space patches, part 7 of 22: Area map with fog of war, rooms.
// index.html loads every part in order; they share the global `omorids` (defined in 01-input.js).

// 3. Traveling screen data.
//
// 3a. Area map with fog of war. Walkability comes from the game's own $gameMap.isPassable
//     (works with OMORI's Tiled collision maps). Only tiles that have been on screen are
//     revealed, so secret paths aren't spoiled. "Seen" is stored per map inside
//     $gameSystem, i.e. in the player's own save file (the desktop game ignores it).
omorids.SEEN_KEY = "_omoridsSeen";
omorids.mapCache = { id: 0, w: 0, h: 0, passable: null, seen: null, dirty: false, lastPush: 0, rooms: null, roomBoxes: [], room: -1 };

/**
 * True while the map data can be trusted to belong to $gameMap.mapId(). During a transfer
 * Scene_Map has already loaded the NEW $dataMap while mapId() still names the old map, so
 * width/height/passability are the new map's: reading then wrote a blank fog grid of the new
 * size over the old map's entry (player, 2026-12-04: "maps reset between days").
 */
omorids.mapReady = () =>
    SceneManager._scene instanceof Scene_Map && !$gamePlayer.isTransferring() &&
    DataManager.isMapLoaded() && !!$dataMap;

omorids.loadMap = () => {
    const c = omorids.mapCache;
    const id = $gameMap.mapId();
    if (!omorids.mapReady()) return c.id === id ? c : null;
    const w = $gameMap.width();
    const h = $gameMap.height();
    if (c.id === id && c.w === w && c.h === h) return c;
    c.id = id; c.w = w; c.h = h;
    c.passable = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if ([2, 4, 6, 8].some((d) => $gameMap.isPassable(x, y, d))) c.passable[y * w + x] = 1;
        }
    }
    const all = $gameSystem[omorids.SEEN_KEY] || ($gameSystem[omorids.SEEN_KEY] = {});
    const stored = all[id];
    c.seen = new Uint8Array(w * h);
    if (typeof stored === "string" && stored.length === w * h) {
        for (let i = 0; i < stored.length; i++) c.seen[i] = stored.charCodeAt(i) === 49 ? 1 : 0;
    }
    omorids.updateFull(c);
    omorids.findRooms(c);
    c.room = -1;
    c.passY = undefined; // walkable y range, for the stairs depth (3o)
    c.dirty = true;
    return c;
};

// Rooms: some maps put every room of a building side by side in empty space (PLAYER'S HOME
// (NIGHT), map 78: 8 rooms on 90x80). Walkable tiles within ROOM_GAP of each other form one
// room; a map with 2+ rooms shows only the room the player is in (player, 2026-12-04). Open
// maps checked live come out as one room (FOREST PLAYGROUND, PATH TO BASIL I/II, ORANGE OASIS,
// and four big open maps later in the game).
omorids.ROOM_GAP = 3;
omorids.ROOM_MARGIN = 2;
omorids.ROOM_MIN = 20;
omorids.ROOM_SIDE = 4;
/**
 * The rooms are copies of one place, stacked (a Faraway street: day, sunset and night under each
 * other on one map; player, 2026-12-29: "why is this not widescreen?"). `real` = the rooms'
 * walkable extents and tile counts. Copies: same columns, same height, about the same number
 * of tiles, and COPY_GAP+ rows between them, more than the wide view shows past the player
 * (8.5 rows each way), so another copy never comes into view.
 */
omorids.COPY_GAP = 18;
omorids.stackedCopies = (real) => {
    if (real.length < 2) return false;
    const rows = [...real].sort((p, q) => p.box[1] - q.box[1]);
    const a = rows[0];
    return rows.every((r, i) => {
        const near = (k) => Math.abs(r.box[k] - a.box[k]) <= 1;
        if (!near(0) || !near(2)) return false;
        if (Math.abs((r.box[3] - r.box[1]) - (a.box[3] - a.box[1])) > 1) return false;
        if (Math.abs(r.size - a.size) > a.size * 0.1) return false;
        return i === 0 || r.box[1] - rows[i - 1].box[3] - 1 >= omorids.COPY_GAP;
    });
};
omorids.findRooms = (c) => {
    const w = c.w, h = c.h, R = omorids.ROOM_GAP;
    const lab = new Int16Array(w * h).fill(-1);
    const boxes = [];
    const raw = []; // walkable extent per room, without the margin
    for (let i = 0; i < w * h; i++) {
        if (!c.passable[i] || lab[i] >= 0) continue;
        const n = boxes.length;
        const b = [w, h, 0, 0];
        const q = [i];
        lab[i] = n;
        while (q.length) {
            const j = q.pop();
            const x = j % w, y = (j / w) | 0;
            if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
            for (let yy = Math.max(0, y - R); yy <= Math.min(h - 1, y + R); yy++) {
                for (let xx = Math.max(0, x - R); xx <= Math.min(w - 1, x + R); xx++) {
                    const k = yy * w + xx;
                    if (c.passable[k] && lab[k] < 0) { lab[k] = n; q.push(k); }
                }
            }
        }
        const m = omorids.ROOM_MARGIN;
        raw.push(b);
        boxes.push([Math.max(0, b[0] - m), Math.max(0, b[1] - m), Math.min(w - 1, b[2] + m), Math.min(h - 1, b[3] + m)]);
    }
    // Only real rooms count: PINWHEEL FOREST EAST (map 99, 87x50) has an 11-tile strip cut off
    // at its left edge next to the open forest (1035 tiles), which made it "2 rooms" and kept it
    // 4:3 (player, 2026-12-05). A map with at most one room of ROOM_MIN+ tiles is one open map.
    // Thin strips don't count either, however long: CATTAIL FIELD (map 119, 99x55) has its whole
    // bottom row walkable, cut off by tall grass, 99 tiles in one line (player, 2026-12-06). A room
    // needs ROOM_SIDE+ tiles both ways.
    const size = new Array(boxes.length).fill(0);
    for (let i = 0; i < w * h; i++) if (lab[i] >= 0) size[lab[i]]++;
    const S = omorids.ROOM_SIDE;
    const real = raw.map((box, r) => ({ box, size: size[r] })).filter((r) => r.size >= omorids.ROOM_MIN &&
        r.box[2] - r.box[0] + 1 >= S && r.box[3] - r.box[1] + 1 >= S);
    c.rooms = real.length > 1 ? lab : null;
    c.copies = omorids.stackedCopies(real);
    c.roomBoxes = boxes;
    // Walkable width of the biggest piece (mapCanBeWide: maps a tile or two short of the wide view).
    let big = -1;
    size.forEach((n, r) => { if (big < 0 || n > size[big]) big = r; });
    c.mainRoomW = big < 0 ? 0 : raw[big][2] - raw[big][0] + 1;
};

/** The room the player is in (nearest walkable tile's room if standing elsewhere), -1 = whole map. */
omorids.playerRoom = (c) => {
    if (!c.rooms) return -1;
    const px = $gamePlayer.x, py = $gamePlayer.y;
    for (let r = 0; r <= 4; r++) {
        for (let y = py - r; y <= py + r; y++) {
            for (let x = px - r; x <= px + r; x++) {
                if (x < 0 || y < 0 || x >= c.w || y >= c.h) continue;
                const l = c.rooms[y * c.w + x];
                if (l >= 0) return l;
            }
        }
    }
    return c.room; // between rooms (a transfer animation): keep the last one
};

/** [x0, y0, x1, y1] of what the 2nd screen shows: the player's room, or the whole map. */
omorids.viewBox = (c) => (c.room >= 0 && c.roomBoxes[c.room]) || [0, 0, c.w - 1, c.h - 1];

// Once almost every walkable tile has been seen, reveal the rest (wall/void corners the
// camera never reaches; FOREST PLAYGROUND: 782/782 walkable seen but only 86% of all tiles).
// Display only: the stored "seen" string stays the truth.
omorids.AUTO_REVEAL = 0.95;
omorids.updateFull = (c) => {
    let walk = 0, seen = 0;
    for (let i = 0; i < c.seen.length; i++) {
        if (c.passable[i]) { walk++; seen += c.seen[i]; }
    }
    c.full = walk > 0 && seen >= walk * omorids.AUTO_REVEAL;
};
omorids.isSeen = (c, i) => c.full || c.seen[i] === 1;

/** Reveal what's on screen right now. */
omorids.revealScreen = (c) => {
    if (!omorids.mapReady()) return;
    const x0 = Math.max(0, Math.floor($gameMap.displayX()));
    const y0 = Math.max(0, Math.floor($gameMap.displayY()));
    const x1 = Math.min(c.w, x0 + Math.ceil($gameMap.screenTileX()) + 1);
    const y1 = Math.min(c.h, y0 + Math.ceil($gameMap.screenTileY()) + 1);
    let changed = false;
    for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
            const i = y * c.w + x;
            if (!c.seen[i]) { c.seen[i] = 1; changed = true; }
        }
    }
    if (changed) {
        let s = "";
        for (let i = 0; i < c.seen.length; i++) s += c.seen[i] ? "1" : "0";
        $gameSystem[omorids.SEEN_KEY][c.id] = s;
        omorids.updateFull(c);
        c.dirty = true;
    }
};

/** Rows: ' ' = not seen yet, '#' = blocked, '.' = walkable. Pushed only when it changes. */
omorids.pushMapIfChanged = () => {
    const c = omorids.loadMap();
    if (!c) return;
    omorids.revealScreen(c);
    if (omorids.mapReady()) {
        const room = omorids.playerRoom(c);
        if (room !== c.room) { c.room = room; c.dirty = true; c.lastPush = 0; }
    }
    const now = performance.now();
    if (!c.dirty || now - c.lastPush < 500) return;
    c.dirty = false;
    c.lastPush = now;
    const [x0, y0, x1, y1] = omorids.viewBox(c);
    const rows = [];
    for (let y = y0; y <= y1; y++) {
        let r = "";
        for (let x = x0; x <= x1; x++) {
            const i = y * c.w + x;
            r += !omorids.isSeen(c, i) ? " " : c.passable[i] ? "." : "#";
        }
        rows.push(r);
    }
    omoridsNative.pushMap(JSON.stringify({
        id: c.id, room: c.room, name: omorids.mapTitle(), w: x1 - x0 + 1, h: y1 - y0 + 1, rows: rows,
    }));
};

/**
 * What kind of map marker an event is, or null for none. OMORI's own naming conventions
 * (checked on FOREST PLAYGROUND): exits are invisible "MAP TELEPORT" events (they move the
 * player via plugin commands, not code 201), the save spot is "Picnic Save", shops are
 * "… SHOP", NPC sprite sheets mostly carry "NPC" (plus the party's own sheets).
 * Faraway Town (the real world) names its sheets after the town instead: "FA_Residents1",
 * "$fa_old_lady". Its things carry a "!" or say what they are ("FA_TV", "$FA_swings"); checked
 * against every sheet in the game's maps. Pets and cats ("fa_pets", "fa_cats") get a paw.
 */
omorids.PERSON_SHEET = /NPC|_(MARI|AUBREY|KEL|HERO|BASIL|OMORI|SUNNY)\b/i;
omorids.TOWN_SHEET = /^[!$]*FA_/i;
omorids.PET_SHEET = /^[!$]*FA_(PETS|CATS)/i;
omorids.THING_SHEET = /OBJ|SWING|DOOR|SIGN|DEV_|TEST|CURTAIN|TREE\b|JUKEBOX|FLOWER|SCOOTER|_TV\b|_CARS?\b|_EN_\d/i;
omorids.markerKind = (e) => {
    const name = (e.event() && e.event().name) || "";
    const page = e.page();
    if (/TELEPORT|TRANSFER/i.test(name) || (page && page.list.some((c) => c.code === 201))) return "exit";
    if (/\bSAVE\b/i.test(name)) return "save";
    if (/\bSHOP\b/i.test(name)) return "shop";
    const sheet = e.characterName();
    if (!sheet || e.opacity() === 0) return null;
    if (omorids.PERSON_SHEET.test(sheet)) return "npc";
    if (omorids.PET_SHEET.test(sheet)) return "pet";
    // "!" marks an object sheet in RPG Maker (drawn without the character offset).
    if (!/^\$*!/.test(sheet) && omorids.TOWN_SHEET.test(sheet) && !omorids.THING_SHEET.test(sheet)) return "npc";
    return "obj";
};

/** Whether an event sits on the map's outer edge, where scenes park actors that are off stage. */
omorids.isParked = (e, c) => e.x === 0 || e.y === 0 || e.x === c.w - 1 || e.y === c.h - 1;

/**
 * The name the game itself shows when this person talks: the name box of the first line on
 * their current page that isn't one of the party ("SMELLY HOBO", "APPLE GUY"). Event names
 * have no spaces ("SMELLYHOBO1D"; player, 2026-12-26), so this comes first. "" when the page
 * says nothing. Cached per event and page.
 */
omorids.PARTY_NAMES = /^(SUNNY|OMORI|KEL|HERO|AUBREY|BASIL|MARI)$/i;
omorids.speakerCache = new Map();
omorids.speakerName = (e) => {
    const page = e.page();
    const says = page && page.list.filter(c => c.code === 356 && /^ShowMessage /.test(c.parameters[0]));
    if (!says || !says.length) return "";
    let name = "", key = "";
    try {
        key = $gameMap.mapId() + ":" + e.eventId() + ":" + e._pageIndex;
        if (omorids.speakerCache.has(key)) return omorids.speakerCache.get(key);
        omorids.textWindow = omorids.textWindow || Object.create(Window_Base.prototype);
        for (const c of says) {
            const data = LanguageManager.getMessageData(String(c.parameters[0]).slice(12).trim());
            if (!data) continue;
            const t = Window_Base.prototype.convertEscapeCharacters.call(omorids.textWindow, String(data.text).replace(/<brl?>/gi, " "));
            const m = /\x1bn<([^>]*)>/i.exec(t);
            if (m && m[1].trim() && !omorids.PARTY_NAMES.test(m[1].trim())) { name = m[1].trim().toUpperCase(); break; }
        }
    } catch (err) {}
    if (key) omorids.speakerCache.set(key, name);
    return name;
};

/**
 * Tap label for a marker, or "" for none: the name the game shows when they talk
 * (omorids.speakerName), else the event name, the developers' label:
 * "HAPPY (16)" → "HAPPY"; generic ones ("EV028") get no label. Faraway names carry the day and
 * time they're used on: "KimsMom1D_2" (day 1, daytime), "SALLY2S" (day 2, sunset),
 * "ADRIANALLDAYS" → "KIMS MOM", "SALLY", "ADRIAN".
 */
omorids.markerLabel = (e, kind) => {
    if (kind === "save") return "SAVE";
    if (kind !== "npc" && kind !== "pet" && kind !== "shop") return "";
    if (kind !== "shop") {
        const said = omorids.speakerName(e);
        if (said) return said;
    }
    const name = String((e.event() && e.event().name) || "").replace(/\s*\([^)]*\)\s*$/, "").trim()
        .replace(/^FA_/i, "")
        .replace(/(\d+[DS][A-Z_\d]*|ALLDAYS)$/i, "")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/_/g, " ").trim().toUpperCase();
    return /^(EV\d+|)$/i.test(name) ? "" : name;
};

/** Markers [x, y, kind, label, eventId] on tiles the player has seen. Exits aren't drawn. */
omorids.markers = () => {
    const c = omorids.mapCache;
    if (!c.seen || c.id !== $gameMap.mapId()) return [];
    const [x0, y0, x1, y1] = omorids.viewBox(c);
    const out = [];
    for (const e of $gameMap.events()) {
        if (e.isTransparent() || omorids.isParked(e, c) || !omorids.isSeen(c, e.y * c.w + e.x)) continue;
        if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;
        const k = omorids.markerKind(e);
        if (k && k !== "exit") out.push([e.x - x0, e.y - y0, k, omorids.markerLabel(e, k), e.eventId()]);
    }
    return out;
};
