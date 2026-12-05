import { describe, expect, it } from "vitest";
import { clampStep, createPlayer, type PlayerState, update } from "./player";

const player = (step = 0): PlayerState => createPlayer(5, step, [2, 4]);

describe("step model", () => {
  it("clamps steps into 0..count", () => {
    expect(clampStep(-3, 5)).toBe(0);
    expect(clampStep(9, 5)).toBe(5);
    expect(clampStep(2.7, 5)).toBe(2);
    expect(clampStep(Number.NaN, 5)).toBe(0);
    expect(createPlayer(5, 99).step).toBe(5);
  });

  it("steps, scrubs and jumps, pausing playback", () => {
    const playing = { ...player(3), playing: true };
    expect(update(playing, { type: "forward" })).toMatchObject({ step: 4, playing: false });
    expect(update(player(3), { type: "back" }).step).toBe(2);
    expect(update(player(0), { type: "back" }).step).toBe(0);
    expect(update(player(5), { type: "forward" }).step).toBe(5);
    expect(update(player(3), { type: "first" }).step).toBe(0);
    expect(update(player(3), { type: "last" }).step).toBe(5);
    expect(update(player(1), { type: "seek", step: 4 }).step).toBe(4);
    expect(update(playing, { type: "seek", step: 4 }).playing).toBe(false);
  });

  it("jumps to the next interesting step, or the end when there is none", () => {
    expect(update(player(0), { type: "interesting" }).step).toBe(2);
    expect(update(player(2), { type: "interesting" }).step).toBe(4);
    expect(update(player(4), { type: "interesting" }).step).toBe(5);
  });

  it("plays one step per tick and stops at the end", () => {
    let state = update(player(3), { type: "toggle" });
    expect(state.playing).toBe(true);
    state = update(state, { type: "tick" });
    expect(state).toMatchObject({ step: 4, playing: true });
    state = update(state, { type: "tick" });
    expect(state).toMatchObject({ step: 5, playing: false });
    expect(update(state, { type: "tick" })).toBe(state);
  });

  it("starts over when played from the end and pauses on a second toggle", () => {
    const started = update(player(5), { type: "toggle" });
    expect(started).toMatchObject({ step: 0, playing: true });
    expect(update(started, { type: "toggle" })).toMatchObject({ step: 0, playing: false });
  });

  it("changes speed without moving", () => {
    expect(update(player(3), { type: "speed", speed: 2 })).toMatchObject({ step: 3, speed: 2 });
  });
});
