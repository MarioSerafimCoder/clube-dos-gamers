import { type Page } from "@playwright/test";

export async function openCreate(
  page: Page,
  activate: () => Promise<unknown> = () => page.getByRole("button", { name: "Criar", exact: true }).click(),
  files: string[] = [],
) {
  const chooser = page.waitForEvent("filechooser");
  await activate();
  await (await chooser).setFiles(files);
  return page.getByRole("dialog", { name: "Nova publicação" });
}
