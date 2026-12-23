const actionPattern = /generate|create|convert|calculate|run|process|start|apply|save|write|encode|decode|encrypt|decrypt|connect|confirm|translate|format|compress|merge|collate|split|search|lookup|check|\btest\b|\bplay\b|transcribe|rotate|resize|change|call api|add bars|pad|gerar|criar|converter|calcular|executar|processar|iniciar|aplicar|codificar|decodificar|traduzir|formatar|compactar|juntar|dividir|buscar|verificar|transcrever|redimensionar/i;
const additionalCatalogOperationPattern = /loop|trim|extract|expand|fade|reverse|normalize|flip|spin|draw|refresh|roll dice|reroll|random|burn|embed|rename|mute|stabilize|watermark|render|remove background|remove duplicates?|deduplicate|obfuscate|repeat|chunk|insert|swap|truncate|ping|adjust|find|update|make(?: the)? chart|parse|download|add options?|baixar|export|ask the resolvers|send dns query|query dns|get geo location info/i;
const nonActionPattern = /auto-detect|search tools|choose|select file|browse|upload file|pick file|remove file|remove upload|delete file|apply to all|aplicar a todos|close|cancel|\bback\b|favorite|login|sign in|escolher arquivo|selecionar arquivo|procurar|enviar arquivo|fechar|cancelar|voltar|entrar/i;

export function isSmokeActionName(name: string): boolean {
  return (actionPattern.test(name) || additionalCatalogOperationPattern.test(name)) && !nonActionPattern.test(name);
}

// BentoPDF leaves a success dialog over the page after an import. Error dialogs stay, they are evidence.
export function closeSmokeSuccessDialogs(): void {
  for (const dialog of document.querySelectorAll('#modal-container .modal-overlay')) {
    if (/^(?:success|sucesso|(?:json|csv) loaded)$/i.test(dialog.querySelector('h3')?.textContent?.trim() ?? '')) dialog.querySelector('button')?.click();
  }
}

// Add Stamps shows Save before its viewer can export; an early click only raises an alert.
export function isSmokeStampExporterReady(): boolean {
  const viewer = document.querySelector('iframe')?.contentWindow as
    | (Window & { pdfjsAnnotationExtensionInstance?: { exportPdf?: unknown } })
    | null | undefined;
  return typeof viewer?.pdfjsAnnotationExtensionInstance?.exportPdf === 'function';
}

// c-button marks its disabled state with a class only, so [disabled] alone still matches it.
export const smokeEnabledButtonSelector = 'button:not([disabled]):not(.c-button.disabled)';

type ReadOptions = { timeout: number };

type SmokeButton = {
  getAttribute(name: string, options?: ReadOptions): Promise<string | null>;
  innerText(options?: ReadOptions): Promise<string>;
};

// A button list can shrink while it is read (a button disables once work starts). An untimed read of the
// vanished entry waits forever, so each read is short and a vanished button simply has no name.
export const smokeButtonReadTimeoutMs = 1_000;

// Actions sit near the top of a tool. Result tables can hold thousands of copy buttons, too many to read one by one.
const maxButtonsRead = 100;

async function buttonCount(buttons: { count(): Promise<number> }): Promise<number> {
  return Math.min(await buttons.count(), maxButtonsRead);
}

async function smokeButtonAttribute(button: Partial<SmokeButton>, name: string): Promise<string | null> {
  return await button.getAttribute?.(name, { timeout: smokeButtonReadTimeoutMs }).catch(() => null) ?? null;
}

export async function smokeButtonName(button: Partial<SmokeButton>): Promise<string> {
  const ariaLabel = await smokeButtonAttribute(button, 'aria-label') ?? '';
  const text = await button.innerText?.({ timeout: smokeButtonReadTimeoutMs }).catch(() => '') ?? '';
  return `${ariaLabel} ${text}`.replace(/\s+/g, ' ').trim();
}

// A date picker has its own Confirm, which detaches while the panel closes and is not the tool's action.
export async function firstSmokeConfirmationButton<T extends SmokeButton & { evaluate?(read: (element: Element) => boolean, arg?: undefined, options?: ReadOptions): Promise<boolean> }>(buttons: { count(): Promise<number>; nth(index: number): T }): Promise<T | undefined> {
  for (let index = 0, count = await buttonCount(buttons); index < count; index += 1) {
    const button = buttons.nth(index);
    const name = await smokeButtonName(button);
    if (!/\bconfirm\b/i.test(name) || nonActionPattern.test(name)) continue;
    const inDatePicker = await button.evaluate?.(
      element => element.closest('.n-date-panel') !== null,
      undefined,
      { timeout: smokeButtonReadTimeoutMs },
    ).catch(() => true);
    if (!inDatePicker) return button;
  }
  return undefined;
}

export async function firstSmokeActionButton<T extends SmokeButton>(buttons: { count(): Promise<number>; nth(index: number): T }): Promise<T | undefined> {
  let firstPrimaryAction: T | undefined;
  let firstAdditionalAction: T | undefined;
  for (let index = 0, count = await buttonCount(buttons); index < count; index += 1) {
    const button = buttons.nth(index);
    const testHook = await smokeButtonAttribute(button, 'data-test');
    if (testHook === 'run') return button;
    // The portal's offline download saves the tool itself, it never runs it.
    if (testHook === 'download-button') continue;
    const name = await smokeButtonName(button);
    if (!firstPrimaryAction && actionPattern.test(name) && !nonActionPattern.test(name)) firstPrimaryAction = button;
    if (!firstAdditionalAction && additionalCatalogOperationPattern.test(name) && !nonActionPattern.test(name)) {
      firstAdditionalAction = button;
    }
  }
  return firstPrimaryAction ?? firstAdditionalAction;
}

export async function firstSmokeDownloadButton<T extends SmokeButton>(buttons: { count(): Promise<number>; nth(index: number): T }): Promise<T | undefined> {
  for (let index = 0, count = await buttonCount(buttons); index < count; index += 1) {
    const button = buttons.nth(index);
    if (await smokeButtonAttribute(button, 'data-test') === 'download-button') continue;
    const name = await smokeButtonName(button);
    if (/download|baixar/i.test(name) && !nonActionPattern.test(name)) return button;
  }
  return undefined;
}

export async function clickSmokeAction(
  page: { keyboard: { press(key: string): Promise<void> } },
  action: Partial<SmokeButton> & {
    click(options: { timeout: number; noWaitAfter: true }): Promise<void>;
  },
): Promise<void> {
  const name = await smokeButtonName(action);
  if (!/\bconfirm\b/i.test(name)) await page.keyboard.press('Escape');
  await action.click({ timeout: 3_000, noWaitAfter: true });
}
