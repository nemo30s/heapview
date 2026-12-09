import type { ComponentProps } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import "../../styles/global.css";
import ProgramEditor from "./ProgramEditor.svelte";

const text = "v.push_back(3);\nv.pop_back();";

async function editor(props: Partial<ComponentProps<typeof ProgramEditor>> = {}) {
  const onedit = vi.fn<(text: string) => void>();
  const onrun = vi.fn<(text: string) => void>();
  const screen = await render(ProgramEditor, {
    declaration: "std::vector<int> v;",
    text,
    running: { from: 16, to: 29 },
    onedit,
    onrun,
    ...props,
  });
  const marked = (name: string) =>
    [...screen.container.querySelectorAll(`.${name}`)].map((e) => e.textContent).join("");
  return { screen, onedit, onrun, marked };
}

describe("program editor", () => {
  it("shows the declaration as line 1 and marks the running call", async () => {
    const { screen, marked } = await editor();
    await expect.poll(() => marked("hv-current")).toBe("v.pop_back();");
    expect(screen.container.querySelector(".cm-line")?.textContent).toBe("std::vector<int> v;");
    const declaration = await editor({ running: "declaration" });
    await expect.poll(() => declaration.marked("hv-current")).toBe("std::vector<int> v;");
  });

  it("underlines an error and says what is wrong", async () => {
    const { screen, marked } = await editor({
      error: { message: "v.pop is not a call this model has.", at: { from: 16, to: 21 } },
    });
    await expect.poll(() => marked("hv-error")).toBe("v.pop");
    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent("v.pop is not a call this model has.");
  });

  it("reports edits, hides the stale highlight, and runs on Ctrl or Cmd + Enter", async () => {
    const { screen, onedit, onrun, marked } = await editor();
    const box = screen.getByRole("textbox", { name: "Your program" });
    await box.click();
    await userEvent.keyboard("{End}x");
    expect(onedit).toHaveBeenCalled();
    await expect.poll(() => marked("hv-current")).toBe("");
    await expect.element(screen.getByText(/Edited: press Run/)).toBeInTheDocument();
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await userEvent.keyboard("{Meta>}{Enter}{/Meta}");
    expect(onrun).toHaveBeenCalledWith(expect.stringContaining("x"));
  });
});
