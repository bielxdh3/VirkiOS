const actionPattern = /generate|create|convert|calculate|run|process|start|apply|encode|decode|translate|format|compress|merge|split|search|check|transcribe|rotate|resize|change|call api|add bars|pad|gerar|criar|converter|calcular|executar|processar|iniciar|aplicar|codificar|decodificar|traduzir|formatar|compactar|juntar|dividir|buscar|verificar|transcrever|redimensionar/i;
const additionalCatalogOperationPattern = /loop|trim|extract|fade|reverse|normalize|flip|spin|roll|random|burn|embed|rename|mute|stabilize|watermark|render|remove background|adjust|find|make(?: the)? chart|parse|download|baixar|ask the resolvers|send dns query/i;
const nonActionPattern = /choose|select file|browse|upload file|pick file|remove file|remove upload|delete file|close|cancel|\bback\b|favorite|login|sign in|escolher arquivo|selecionar arquivo|procurar|enviar arquivo|fechar|cancelar|voltar|entrar/i;

export function isSmokeActionName(name: string): boolean {
  return (actionPattern.test(name) || additionalCatalogOperationPattern.test(name)) && !nonActionPattern.test(name);
}

export async function clickSmokeAction(
  page: { keyboard: { press(key: string): Promise<void> } },
  action: { click(options: { timeout: number; noWaitAfter: true }): Promise<void> },
): Promise<void> {
  await page.keyboard.press('Escape');
  await action.click({ timeout: 3_000, noWaitAfter: true });
}
