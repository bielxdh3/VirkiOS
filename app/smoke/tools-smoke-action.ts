const actionPattern = /generate|create|convert|calculate|run|process|start|apply|save|write|encode|decode|encrypt|decrypt|connect|confirm|translate|format|compress|merge|split|search|lookup|check|\btest\b|\bplay\b|transcribe|rotate|resize|change|call api|add bars|pad|gerar|criar|converter|calcular|executar|processar|iniciar|aplicar|codificar|decodificar|traduzir|formatar|compactar|juntar|dividir|buscar|verificar|transcrever|redimensionar/i;
const additionalCatalogOperationPattern = /loop|trim|extract|expand|fade|reverse|normalize|flip|spin|draw|refresh|roll dice|reroll|random|burn|embed|rename|mute|stabilize|watermark|render|remove background|remove duplicates?|deduplicate|obfuscate|repeat|chunk|insert|swap|truncate|ping|adjust|find|update|make(?: the)? chart|parse|download|add options?|baixar|ask the resolvers|send dns query|query dns|get geo location info/i;
const nonActionPattern = /choose|select file|browse|upload file|pick file|remove file|remove upload|delete file|close|cancel|\bback\b|favorite|login|sign in|escolher arquivo|selecionar arquivo|procurar|enviar arquivo|fechar|cancelar|voltar|entrar/i;

export function isSmokeActionName(name: string): boolean {
  return (actionPattern.test(name) || additionalCatalogOperationPattern.test(name)) && !nonActionPattern.test(name);
}

export async function firstSmokeConfirmationButton<T extends {
  getAttribute(name: string): Promise<string | null>;
  innerText(): Promise<string>;
}>(buttons: { count(): Promise<number>; nth(index: number): T }): Promise<T | undefined> {
  for (let index = 0; index < await buttons.count(); index += 1) {
    const button = buttons.nth(index);
    const ariaLabel = await button.getAttribute('aria-label') ?? '';
    const text = await button.innerText().catch(() => '');
    const name = `${ariaLabel} ${text}`.replace(/\s+/g, ' ').trim();
    if (/\bconfirm\b/i.test(name) && !nonActionPattern.test(name)) return button;
  }
  return undefined;
}

export async function firstSmokeActionButton<T extends {
  getAttribute(name: string): Promise<string | null>;
  innerText(): Promise<string>;
}>(buttons: { count(): Promise<number>; nth(index: number): T }): Promise<T | undefined> {
  let firstPrimaryAction: T | undefined;
  let firstAdditionalAction: T | undefined;
  for (let index = 0; index < await buttons.count(); index += 1) {
    const button = buttons.nth(index);
    const testHook = await button.getAttribute('data-test');
    if (testHook === 'run') return button;
    const ariaLabel = await button.getAttribute('aria-label') ?? '';
    const text = await button.innerText().catch(() => '');
    const name = `${ariaLabel} ${text}`.replace(/\s+/g, ' ').trim();
    if (!firstPrimaryAction && actionPattern.test(name) && !nonActionPattern.test(name)) firstPrimaryAction = button;
    if (!firstAdditionalAction && additionalCatalogOperationPattern.test(name) && !nonActionPattern.test(name)) {
      firstAdditionalAction = button;
    }
  }
  return firstPrimaryAction ?? firstAdditionalAction;
}

export async function firstSmokeDownloadButton<T extends {
  getAttribute(name: string): Promise<string | null>;
  innerText(): Promise<string>;
}>(buttons: { count(): Promise<number>; nth(index: number): T }): Promise<T | undefined> {
  for (let index = 0; index < await buttons.count(); index += 1) {
    const button = buttons.nth(index);
    const ariaLabel = await button.getAttribute('aria-label') ?? '';
    const text = await button.innerText().catch(() => '');
    const name = `${ariaLabel} ${text}`.replace(/\s+/g, ' ').trim();
    if (/download|baixar/i.test(name) && !nonActionPattern.test(name)) return button;
  }
  return undefined;
}

export async function clickSmokeAction(
  page: { keyboard: { press(key: string): Promise<void> } },
  action: {
    getAttribute?(name: string): Promise<string | null>;
    innerText?(): Promise<string>;
    click(options: { timeout: number; noWaitAfter: true }): Promise<void>;
  },
): Promise<void> {
  const ariaLabel = action.getAttribute ? await action.getAttribute('aria-label') ?? '' : '';
  const text = action.innerText ? await action.innerText().catch(() => '') : '';
  const name = `${ariaLabel} ${text}`.replace(/\s+/g, ' ').trim();
  if (!/\bconfirm\b/i.test(name)) await page.keyboard.press('Escape');
  await action.click({ timeout: 3_000, noWaitAfter: true });
}
