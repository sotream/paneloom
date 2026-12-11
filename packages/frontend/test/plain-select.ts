import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Choose a row of a plain Select (the custom menu): open it by its trigger, click the row. */
export async function pick(user: UserEvent, trigger: HTMLElement, option: string | RegExp) {
  await user.click(trigger);
  await user.click(await screen.findByRole("option", { name: option }));
}

/** The texts of the rows of a plain Select, read with the menu open and closed again. */
export async function optionTexts(user: UserEvent, trigger: HTMLElement): Promise<string[]> {
  await user.click(trigger);
  const texts = within(await screen.findByRole("listbox")).getAllByRole("option").map((o) => o.textContent ?? "");
  await user.keyboard("{Escape}");
  return texts;
}
