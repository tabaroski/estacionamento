/** Dígito verificador dos cartões (Luhn): pega número digitado errado antes de enviar. */
export function luhnValido(digitos: string): boolean {
  if (!/^\d{13,19}$/.test(digitos)) return false;
  let soma = 0;
  for (let i = 0; i < digitos.length; i++) {
    let d = Number(digitos[digitos.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    soma += d;
  }
  return soma % 10 === 0;
}

/** Validade MM/AA ainda não vencida (vale até o fim do mês). */
export function validadeOk(texto: string, hoje = new Date()): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(texto);
  if (!m) return false;
  const mes = Number(m[1]);
  const ano = 2000 + Number(m[2]);
  if (mes < 1 || mes > 12) return false;
  return ano > hoje.getFullYear() || (ano === hoje.getFullYear() && mes >= hoje.getMonth() + 1);
}

/** "8,00" ou "8" → 800. Vazio ou inválido → null. */
export function lerReais(texto: string): number | null {
  const limpo = texto.trim().replace(/\s|R\$/g, '').replace(/\./g, '').replace(',', '.');
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
