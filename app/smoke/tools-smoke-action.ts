const actionPattern = /generate|create|convert|calculate|run|process|start|apply|encode|decode|translate|format|compress|merge|split|search|check|transcribe|rotate|resize|change|call api|add bars|pad|gerar|criar|converter|calcular|executar|processar|iniciar|aplicar|codificar|decodificar|traduzir|formatar|compactar|juntar|dividir|buscar|verificar|transcrever|redimensionar/i;
const nonActionPattern = /choose|select file|browse|upload file|pick file|close|cancel|back|favorite|login|sign in|escolher arquivo|selecionar arquivo|procurar|enviar arquivo|fechar|cancelar|voltar|entrar/i;

export function isSmokeActionName(name: string): boolean {
  return actionPattern.test(name) && !nonActionPattern.test(name);
}
