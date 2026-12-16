import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: true,
  removeNSPrefix: true,
  trimValues: false,
  parseTagValue: false,
});

function achatarTextoXml(valor: unknown): string | null {
  if (valor == null || valor === false) return null;
  if (typeof valor === 'string') {
    const s = valor.trim();
    return s || null;
  }
  if (typeof valor === 'number' || typeof valor === 'boolean') {
    return String(valor);
  }
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const s = achatarTextoXml(item);
      if (s) return s;
    }
    return null;
  }
  if (typeof valor === 'object') {
    const o = valor as Record<string, unknown>;
    for (const key of ['string', '#text', '_', '__text', 'text', 'value', 'base64']) {
      const s = achatarTextoXml(o[key]);
      if (s) return s;
    }
  }
  return null;
}

function limparFoto(texto: string): string {
  let s = texto.trim();
  if (/^(https?:|blob:)/i.test(s)) return s;

  const idxData = s.indexOf('base64,');
  if (idxData >= 0) s = s.slice(idxData + 'base64,'.length);

  s = s
    .replace(/&#x?[0-9a-fA-F]+;/g, '')
    .replace(/&(amp|lt|gt|quot|apos);/g, '')
    .replace(/\s/g, '');

  if (/^(0x)?[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0) {
    const hex = s.replace(/^0x/i, '');
    if (/^(ffd8ff|89504e47|47494638|424d)/i.test(hex)) {
      return Buffer.from(hex, 'hex').toString('base64');
    }
  }
  return s;
}

function somenteDigitos(valor: unknown): string | null {
  if (valor == null || valor === false || valor === '') return null;
  const digits = String(valor).replace(/\D/g, '');
  return digits || null;
}

export function normalizarCpf(valor: unknown): string | null {
  const digits = somenteDigitos(valor);
  if (!digits) return null;
  return digits.length <= 11 ? digits.padStart(11, '0') : digits;
}

function textoCampo(dados: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = dados[key];
    if (value == null || value === '') continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return '';
}

export function pessoaNaoEncontrada(dados: unknown): boolean {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return true;
  const o = dados as Record<string, unknown>;
  const msg = textoCampo(o, 'MsgRetorno', 'msgRetorno').toLowerCase();
  if (msg.includes('não encontrado') || msg.includes('nao encontrado')) {
    return true;
  }
  const nome = textoCampo(o, 'NoCidadao', 'noCidadao');
  const cpf = somenteDigitos(o.CPF ?? o.cpf);
  const rg = textoCampo(o, 'RG', 'rg');
  return !nome && !cpf && !rg;
}

function normalizarDadosCivil(dados: unknown): unknown {
  if (Array.isArray(dados)) return dados.map(normalizarDadosCivil);
  if (!dados || typeof dados !== 'object') return dados;

  const out: Record<string, unknown> = {
    ...(dados as Record<string, unknown>),
  };

  for (const [chave, valor] of Object.entries(out)) {
    if (/foto|imagem|image/i.test(chave)) {
      const texto = achatarTextoXml(valor);
      if (texto) out[chave] = limparFoto(texto);
    } else if (/^(cpf)$/i.test(chave)) {
      const cpf = normalizarCpf(valor);
      if (cpf) out[chave] = cpf;
    } else if (/^(rg)$/i.test(chave) && valor != null && valor !== '') {
      out[chave] = String(valor).trim();
    } else if (valor && typeof valor === 'object') {
      out[chave] = normalizarDadosCivil(valor);
    }
  }

  return out;
}

export function extrairDadosCivil(xml: string): Record<string, unknown> {
  const parsed = parser.parse(xml);

  const envelope = parsed?.Envelope ?? parsed?.['soap:Envelope'];
  const body = envelope?.Body ?? envelope?.['soap:Body'];
  const result =
    body?.BuscarProcessadosResponse?.BuscarProcessadosResult ??
    body?.consultarCPFResponse?.consultarCPFResult ??
    body?.consultarRGResponse?.consultarRGResult ??
    body?.consultarNomeResponse?.consultarNomeResult;

  let dados = result?.dadosCivil ?? result?.DadosCivil ?? result;

  if (typeof dados === 'string' && dados.includes('<')) {
    const interno = parser.parse(dados);
    dados =
      interno?.dadosCivil ??
      interno?.DadosCivil ??
      interno?.Envelope?.Body?.dadosCivil ??
      interno;
  }

  if (dados == null || dados === '' || dados === false) {
    throw new Error('Não foi possível encontrar pessoa com os dados informados.');
  }

  const normalizado = normalizarDadosCivil(dados);
  if (pessoaNaoEncontrada(normalizado)) {
    throw new Error('Não foi possível encontrar pessoa com os dados informados.');
  }

  return normalizado as Record<string, unknown>;
}
