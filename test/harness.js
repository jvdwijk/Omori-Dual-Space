// Loads our patch files (App/app/src/main/assets/omorids/) into a fresh Node vm context, in the
// order index.html lists them, with just enough of a browser for the top level to run. The game
// itself (RPG Maker, OMORI's plugins) is not loaded: tests stub the few globals a helper reads.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ASSETS = path.join(__dirname, "..", "App", "app", "src", "main", "assets");

/** The part files, in the order index.html loads them. */
function partFiles() {
    const html = fs.readFileSync(path.join(ASSETS, "index.html"), "utf8");
    return [...html.matchAll(/<script[^>]*src="(omorids\/[^"]+\.js)"/g)].map((m) => m[1]);
}

/** A DOM element stand-in: accepts anything the top level does to one. */
function fakeElement() {
    const el = {
        style: {},
        dataset: {},
        children: [],
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild(c) { this.children.push(c); return c; },
        insertBefore(c) { this.children.push(c); return c; },
        removeChild(c) { return c; },
        remove() {},
        setAttribute() {},
        getAttribute: () => null,
        addEventListener() {},
        removeEventListener() {},
        getContext: () => null,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
        querySelector: () => null,
        querySelectorAll: () => [],
    };
    return el;
}

/**
 * Runs every part file in one context and returns it. `globals` are set first (stubs for game
 * objects such as $gameMap); the page's own `omorids` object is `ctx.omorids`.
 */
function load(globals = {}) {
    const document = {
        createElement: () => fakeElement(),
        createElementNS: () => fakeElement(),
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
        body: fakeElement(),
        head: fakeElement(),
        documentElement: fakeElement(),
    };
    const ctx = {
        console,
        document,
        navigator: { userAgent: "node", getGamepads: () => [] },
        location: { href: "http://game/index.html", search: "" },
        performance: { now: () => 0 },
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: () => 0,
        clearInterval() {},
        requestAnimationFrame: () => 0,
        addEventListener() {},
        removeEventListener() {},
        devicePixelRatio: 1,
        innerWidth: 1920,
        innerHeight: 1080,
        nwcompat: { patches: [] },
        ...globals,
    };
    ctx.window = ctx;
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    for (const rel of partFiles()) {
        const file = path.join(ASSETS, rel);
        vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
    }
    // Top-level const/let live in the context's script scope, not on the global object.
    ctx.omorids = vm.runInContext("omorids", ctx);
    return ctx;
}

/** Sets or replaces globals in a loaded context (e.g. a new $gameMap for the next case). */
function set(ctx, globals) {
    Object.assign(ctx, globals);
}

let nextMapId = 1000;

/**
 * A loaded map, drawn as text: "." walkable, anything else not. Sets the game objects the map
 * helpers read ($gameMap, $dataMap, $gamePlayer, the scene...). Every call is a new map id, so
 * omorids.loadMap() never answers from the previous case's cache.
 *   rows     the map, one string per row (all the same length)
 *   name     the map's name in $dataMapInfos (the night moods go by name)
 *   player   [x, y], default the first walkable tile
 *   pictures [{ name, opacity }] shown by $gameScreen
 *   config   ConfigManager values (our options)
 *   parallax $dataMap's parallax fields, e.g. { parallaxName: "sky", parallaxSx: 1 }
 */
function gameMap(ctx, { rows, name = "TEST MAP", player, pictures = [], config = {}, parallax = {} }) {
    const id = nextMapId++;
    const h = rows.length, w = rows[0].length;
    const walk = (x, y) => rows[y][x] === ".";
    if (!player) {
        const i = rows.join("").indexOf(".");
        player = [i % w, Math.floor(i / w)];
    }
    class Scene_Map {}
    set(ctx, {
        Scene_Map,
        SceneManager: { _scene: new Scene_Map() },
        DataManager: { isMapLoaded: () => true },
        $dataMap: { ...parallax },
        $dataMapInfos: { [id]: { name } },
        $gameMap: {
            mapId: () => id,
            width: () => w,
            height: () => h,
            isPassable: (x, y) => walk(x, y),
            isEventRunning: () => false,
        },
        $gamePlayer: { x: player[0], y: player[1], isTransferring: () => false },
        $gameSystem: {},
        $gameSwitches: { value: () => false },
        $gameVariables: { value: () => 1 },
        $gameParty: { members: () => [] },
        $gameScreen: { _pictures: pictures.map((p) => ({ _name: p.name, opacity: () => (p.opacity === undefined ? 255 : p.opacity) })) },
        ConfigManager: { ...config },
    });
    return id;
}

/** `rows` of `w` × `h`, all walkable. */
function openRows(w, h) {
    return Array.from({ length: h }, () => ".".repeat(w));
}

module.exports = { ASSETS, partFiles, load, set, gameMap, openRows };
