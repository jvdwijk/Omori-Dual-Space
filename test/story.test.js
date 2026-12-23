// Story and battle helpers that only read data: line counting (16-story.js) and emotions
// (06-state.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

const line = (indent = 0) => ({ code: 356, indent, parameters: ["ShowMessage test.line"] });
const cmd = (code, indent = 0, parameters = []) => ({ code, indent, parameters });

test("only ShowMessage plugin commands count as lines", () => {
    const { omorids } = load();
    assert.equal(omorids.isMessageCommand(line()), true);
    assert.equal(omorids.isMessageCommand(cmd(356, 0, ["ShowPicture x"])), false);
    assert.equal(omorids.isMessageCommand(cmd(101)), false);
    assert.ok(!omorids.isMessageCommand(undefined));
});

test("lines ahead: the same level only, up to Exit Event Processing", () => {
    const ctx = load();
    set(ctx, { $dataCommonEvents: [] });
    const list = [
        line(), line(),
        cmd(111, 0), line(1), cmd(0, 1), // a branch: its line may not play
        cmd(115, 0), // exit
        line(), // never reached
    ];
    assert.equal(ctx.omorids.countAhead(list, 0, 0), 2);
});

test("lines ahead include a called common event's lines", () => {
    const ctx = load();
    set(ctx, { $dataCommonEvents: [null, { list: [line(), line(), line()] }] });
    assert.equal(ctx.omorids.countAhead([line(), cmd(117, 0, [1]), line()], 0, 0), 5);
    // Missing common events and deep chains don't throw or loop.
    assert.equal(ctx.omorids.countAhead([cmd(117, 0, [9])], 0, 0), 0);
    assert.equal(ctx.omorids.countAhead([line()], 0, 6), 0);
});

test("emotions: tiers per family, and a boss's own copy reads as the plain emotion", () => {
    const ctx = load();
    const states = [];
    states[7] = { name: "ECSTATIC" };
    states[122] = { name: "BOSS ECSTATIC" };
    set(ctx, { $dataStates: states });
    const plain = ctx.omorids.emotionOf({ _states: [3, 7] });
    assert.deepEqual({ ...plain }, { id: 7, name: "ECSTATIC", family: "happy", tier: 2 });
    const boss = ctx.omorids.emotionOf({ _states: [122] });
    assert.deepEqual({ ...boss }, { id: 122, name: "ECSTATIC", family: "happy", tier: 2 });
    assert.equal(ctx.omorids.emotionOf({ _states: [1, 2] }), null);
});

/**
 * A context for storyKind(): an event running or not, a clock the test moves, and optionally
 * the main interpreter's list. `run` is what the line counter saw in the running event.
 */
function storyCtx() {
    const ctx = load();
    const clock = { t: 10000 }; // performance.now() is never 0 in a real page
    const game = { running: false };
    set(ctx, {
        performance: { now: () => clock.t },
        $gameMap: { isEventRunning: () => game.running, _interpreter: null },
        $gameScreen: { _pictures: [] },
    });
    const run = (r) => Object.assign(ctx.omorids.run, { lines: 0, expected: 0, cut: 0, selfStarted: true }, r);
    return { ctx, clock, game, run, kind: () => ctx.omorids.storyKind() };
}

test("storyKind: nothing running is no story", () => {
    const { kind } = storyCtx();
    assert.equal(kind(), 0);
});

test("storyKind: a long conversation is long dialogue, short chatter isn't", () => {
    const { game, run, kind, ctx } = storyCtx();
    game.running = true;
    run({ lines: ctx.omorids.LONG_LINES - 1 });
    assert.equal(kind(), 0);
    run({ lines: ctx.omorids.LONG_LINES });
    assert.equal(kind(), 2);
    run({ lines: 1, expected: ctx.omorids.LONG_LINES }); // lines certain to follow count too
    assert.equal(kind(), 2);
});

test("storyKind: cutscene lines count at once when the event started by itself", () => {
    const { game, run, kind, ctx } = storyCtx();
    game.running = true;
    run({ lines: 1, cut: 1, selfStarted: true });
    assert.equal(kind(), 1);
    // Started by the player with A (inspecting something): only from the 3rd line.
    const other = storyCtx();
    other.game.running = true;
    other.run({ lines: 1, cut: 1, selfStarted: false });
    assert.equal(other.kind(), 0);
    other.run({ lines: ctx.omorids.LONG_LINES, cut: 1, selfStarted: false });
    assert.equal(other.kind(), 1);
});

test("storyKind: a scene keeps its kind into the next event of the chain, and for a short grace after", () => {
    const { game, run, kind, clock, ctx } = storyCtx();
    game.running = true;
    run({ lines: 1, cut: 1 });
    assert.equal(kind(), 1);
    run({ lines: 0 }); // the next event in the chain, no lines yet
    assert.equal(kind(), 1);
    game.running = false;
    assert.equal(kind(), 1); // the grace starts now
    clock.t += ctx.omorids.STORY_GRACE_MS - 1;
    assert.equal(kind(), 1);
    clock.t += 2;
    assert.equal(kind(), 0);
    assert.equal(kind(), 0); // and stays off
});

test("storyKind: the stab and wake-up common events are cutscenes, even without lines", () => {
    const { ctx, kind } = storyCtx();
    const stab = [{ code: 0, indent: 0, parameters: [] }];
    set(ctx, { $dataCommonEvents: [null, { name: "★ Stab Function", list: stab }, { name: "Other", list: [] }] });
    ctx.$gameMap._interpreter = { isRunning: () => true, _list: stab, _childInterpreter: null };
    assert.equal(kind(), 1);
});

test("storyKind: a playing video is a cutscene, a paused or ended one isn't", () => {
    const { ctx, kind } = storyCtx();
    const source = { paused: false, ended: false };
    set(ctx, { ysp: { VideoPlayer: { getVideoById: (id) => (id === 1 ? { texture: { baseTexture: { resource: { source } } } } : null) } } });
    assert.equal(kind(), 1);
    const later = storyCtx();
    set(later.ctx, { ysp: { VideoPlayer: { getVideoById: () => ({ texture: { baseTexture: { resource: { source: { paused: true } } } } }) } } });
    assert.equal(later.kind(), 0);
});

test("every emotion state is a known family with tier 1 to 3", () => {
    const { omorids } = load();
    for (const [id, [family, tier]] of Object.entries(omorids.EMOTIONS)) {
        assert.ok(["happy", "sad", "angry", "afraid"].includes(family), id);
        assert.ok([1, 2, 3].includes(tier), id);
    }
});
