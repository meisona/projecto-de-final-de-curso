/**
 * Recibo de pagamento de propina em PDF.
 *
 * O recibo é sempre gerado a partir da base de dados (nunca de valores enviados
 * pelo frontend) e só para pagamentos confirmados.
 *
 *  - Um pagamento  -> recibo simples (REC-AAAA-000123)
 *  - Vários        -> recibo agrupado com uma linha por propina (REC-AAAA-AG-XXXXXX)
 *  - Emitido pela tesouraria -> marcado como 2ª via, com o nome de quem emitiu
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const pool = require('../config/database');

const INSTITUICAO = {
  sigla: 'ISPEKA',
  nome: 'Instituto Superior Politécnico Kalandula de Angola',
  subtitulo: 'Sistema de Pagamento de Propinas'
};

const METODOS = {
  multicaixa: 'Multicaixa Express',
  transferencia: 'Transferência Bancária',
  deposito: 'Depósito Bancário',
  express: 'Pagamento Express',
  carteira: 'Carteira Digital'
};

const PERIODOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

// Cores do logótipo do ISPEKA (iguais ao tema do frontend)
const COR = {
  marca: '#3e753e', // verde das folhas de louro
  primaria: '#2a502b', // verde-escuro para títulos e total
  acento: '#f04a0a', // laranja da faixa "ISPEKA"
  texto: '#1f2937',
  suave: '#6b7280',
  linha: '#e5e7eb',
  fundo: '#f1f7f0'
};

const LOGO = path.join(__dirname, '..', 'assets', 'logo-ispeka.png');
const TEM_LOGO = fs.existsSync(LOGO);

// Faixa verde + laranja da marca
const faixaMarca = (doc, y, largura = doc.page.width, x = 0) => {
  doc.rect(x, y, largura, 4).fill(COR.marca);
  doc.rect(x, y, Math.round(largura * 0.28), 4).fill(COR.acento);
};

// ---------------------------------------------------------------------------
// Formatação
// ---------------------------------------------------------------------------
// 6750 -> "6 750,00 Kz" (formatação manual: o pt-PT não agrupa números de 4 dígitos)
const kz = (valor) => {
  const [inteiro, decimal] = Math.abs(Number(valor || 0)).toFixed(2).split('.');
  const agrupado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${Number(valor) < 0 ? '-' : ''}${agrupado},${decimal} Kz`;
};

const dataHora = (d) => {
  if (!d) return '-';
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${x.getFullYear()} ${p(x.getHours())}:${p(x.getMinutes())}`;
};

const numeroRecibo = (pagamento) =>
  `REC-${new Date(pagamento.data_pagamento || Date.now()).getFullYear()}-${String(pagamento.id).padStart(6, '0')}`;

// ---------------------------------------------------------------------------
// Valor por extenso (português) — ex.: 51750 -> "cinquenta e um mil, setecentos e cinquenta kwanzas"
// ---------------------------------------------------------------------------
const UNIDADES = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezasseis', 'dezassete', 'dezoito', 'dezanove'];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos',
  'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

const ate999 = (n) => {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const partes = [];
  const c = Math.floor(n / 100);
  const resto = n % 100;
  if (c) partes.push(CENTENAS[c]);
  if (resto < 20) {
    if (resto) partes.push(UNIDADES[resto]);
  } else {
    const d = Math.floor(resto / 10);
    const u = resto % 10;
    partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
  }
  return partes.join(' e ');
};

const inteiroPorExtenso = (n) => {
  if (n === 0) return 'zero';
  const grupos = [
    { valor: Math.floor(n / 1e9) % 1000, um: 'mil milhões', varios: 'mil milhões' },
    { valor: Math.floor(n / 1e6) % 1000, um: 'um milhão', varios: 'milhões' },
    { valor: Math.floor(n / 1e3) % 1000, um: 'mil', varios: 'mil' },
    { valor: n % 1000, um: null, varios: null }
  ];
  const textos = [];
  grupos.forEach((g, i) => {
    if (!g.valor) return;
    let t;
    if (g.um === null) t = ate999(g.valor);
    else if (g.valor === 1) t = g.um === 'mil milhões' ? 'mil milhões' : g.um;
    else t = `${ate999(g.valor)} ${g.varios}`;
    textos.push({ t, valor: g.valor, ultimo: i === grupos.length - 1 });
  });
  // Liga o último grupo com "e" quando é < 100 ou centena exacta; caso contrário só com espaço
  return textos.reduce((acc, g, i) => {
    if (i === 0) return g.t;
    const usaE = i === textos.length - 1 && (g.valor < 100 || g.valor % 100 === 0);
    return `${acc}${usaE ? ' e ' : ' '}${g.t}`;
  }, '');
};

const valorPorExtenso = (valor) => {
  const centimosTotal = Math.round(Number(valor || 0) * 100);
  const inteiro = Math.floor(centimosTotal / 100);
  const centimos = centimosTotal % 100;
  const partes = [];
  if (inteiro > 0 || centimos === 0) {
    let k = `${inteiroPorExtenso(inteiro)} ${inteiro === 1 ? 'kwanza' : 'kwanzas'}`;
    if (inteiro >= 1e6 && inteiro % 1e6 === 0) k = k.replace(/ kwanzas$/, ' de kwanzas');
    partes.push(k);
  }
  if (centimos) partes.push(`${inteiroPorExtenso(centimos)} ${centimos === 1 ? 'cêntimo' : 'cêntimos'}`);
  const texto = partes.join(' e ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

// ---------------------------------------------------------------------------
// Dados
// ---------------------------------------------------------------------------
const MAX_PAGAMENTOS_POR_RECIBO = 50;

class ErroRecibo extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Converte "1,2,3" (ou um número) numa lista de ids válidos. */
const lerIds = (valor) => {
  const ids = [...new Set(
    String(valor ?? '')
      .split(',')
      .map((v) => parseInt(v, 10))
      .filter((v) => Number.isInteger(v) && v > 0)
  )];
  if (ids.length === 0) throw new ErroRecibo(400, 'Indique pelo menos um pagamento');
  if (ids.length > MAX_PAGAMENTOS_POR_RECIBO) {
    throw new ErroRecibo(400, `Um recibo pode ter no máximo ${MAX_PAGAMENTOS_POR_RECIBO} pagamentos`);
  }
  return ids;
};

/**
 * Junta os dados de um recibo com um ou mais pagamentos.
 * Com `usuarioId` (aluno) só aceita pagamentos desse aluno; sem ele (tesouraria) aceita qualquer aluno.
 */
const obterDadosRecibo = async (idsBrutos, { usuarioId = null } = {}) => {
  const ids = lerIds(idsBrutos);
  const params = [ids];
  let filtroAluno = '';
  if (usuarioId !== null) {
    filtroAluno = ' AND a.usuario_id = ?';
    params.push(usuarioId);
  }

  const [rows] = await pool.query(
    `SELECT pg.id, pg.valor, pg.metodo_pagamento, pg.referencia, pg.data_pagamento, pg.status,
            p.descricao, p.mes, p.ano_letivo, p.multa, p.data_vencimento,
            a.id AS aluno_id, a.numero_matricula, a.bi, a.periodo, u.nome AS aluno_nome, u.email,
            c.nome AS curso_nome, m.lote
     FROM pagamentos pg
     JOIN propinas p ON p.id = pg.propina_id
     JOIN alunos a ON a.id = p.aluno_id
     JOIN usuarios u ON u.id = a.usuario_id
     LEFT JOIN cursos c ON c.id = a.curso_id
     LEFT JOIN movimentos_carteira m ON m.pagamento_id = pg.id
     WHERE pg.id IN (?)${filtroAluno}
     ORDER BY p.ano_letivo, p.mes, pg.id`,
    params
  );

  if (rows.length !== ids.length) {
    throw new ErroRecibo(404, ids.length === 1 ? 'Pagamento não encontrado' : 'Um ou mais pagamentos não foram encontrados');
  }
  if (rows.some((r) => r.status !== 'confirmado')) {
    throw new ErroRecibo(400, 'Só é possível emitir recibo de pagamentos confirmados');
  }
  if (new Set(rows.map((r) => r.aluno_id)).size > 1) {
    throw new ErroRecibo(400, 'Todos os pagamentos de um recibo têm de ser do mesmo aluno');
  }

  const itens = rows.map((r) => {
    const multa = Number(r.multa || 0);
    const total = Number(r.valor);
    return { ...r, numero: numeroRecibo(r), multa, total, propina: Math.round((total - multa) * 100) / 100 };
  });

  const datas = itens.map((i) => new Date(i.data_pagamento || 0).getTime());
  const ultima = new Date(Math.max(...datas));
  const ordenados = [...ids].sort((x, y) => x - y);
  const numero =
    itens.length === 1
      ? itens[0].numero
      : `REC-${ultima.getFullYear()}-AG-${crypto.createHash('sha1').update(ordenados.join(',')).digest('hex').slice(0, 6).toUpperCase()}`;

  const a = itens[0];
  return {
    numero,
    agrupado: itens.length > 1,
    aluno: {
      nome: a.aluno_nome,
      matricula: a.numero_matricula,
      bi: a.bi,
      email: a.email,
      curso: a.curso_nome,
      periodo: PERIODOS[a.periodo] || null
    },
    itens,
    lotes: [...new Set(itens.map((i) => i.lote).filter(Boolean))],
    total: Math.round(itens.reduce((s, i) => s + i.total * 100, 0)) / 100,
    primeiraData: new Date(Math.min(...datas)),
    ultimaData: ultima
  };
};

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------
const data = (d) => dataHora(d).split(' ')[0];

const gerarReciboPdf = (recibo, destino, { emitidoPor = null } = {}) => {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    bufferPages: true,
    info: { Title: `Recibo ${recibo.numero}`, Author: INSTITUICAO.nome }
  });
  doc.pipe(destino);

  const esq = 50;
  const largura = doc.page.width - 100;
  const dir = esq + largura;
  const limite = doc.page.height - 130; // abaixo disto fica o rodapé

  // ---- Cabeçalho: faixa da marca, logótipo, instituição e número do recibo
  faixaMarca(doc, 0);
  const textoX = TEM_LOGO ? esq + 74 : esq;
  if (TEM_LOGO) doc.image(LOGO, esq, 26, { fit: [64, 62], align: 'center', valign: 'center' });
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(22).text(INSTITUICAO.sigla, textoX, 34);
  doc.fillColor(COR.texto).font('Helvetica').fontSize(9).text(INSTITUICAO.nome, textoX, 61, { width: 250 });
  doc.fillColor(COR.suave).fontSize(9).text(INSTITUICAO.subtitulo, textoX, 74, { width: 250 });

  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(18)
    .text(recibo.agrupado ? 'RECIBO AGRUPADO' : 'RECIBO', esq, 34, { width: largura, align: 'right' });
  doc.fillColor(COR.texto).font('Helvetica-Bold').fontSize(10)
    .text(`Nº ${recibo.numero}`, esq, 60, { width: largura, align: 'right' });
  doc.fillColor(COR.suave).font('Helvetica').fontSize(9)
    .text(`Emitido em ${dataHora(new Date())}`, esq, 75, { width: largura, align: 'right' });

  doc.moveTo(esq, 104).lineTo(dir, 104).strokeColor(COR.linha).lineWidth(1).stroke();

  let y = 120;
  if (emitidoPor) {
    doc.rect(esq, y, largura, 24).fill('#fef3c7');
    doc.fillColor('#92400e').font('Helvetica-Bold').fontSize(9)
      .text(`2ª VIA — emitida pela Tesouraria (${emitidoPor})`, esq + 10, y + 8, { width: largura - 20 });
    y += 38;
  } else {
    y += 10;
  }

  // ---- Estudante
  const campo = (rotulo, valor, x, yy, w = 240) => {
    doc.fillColor(COR.suave).font('Helvetica').fontSize(9).text(rotulo, x, yy, { width: w });
    doc.fillColor(COR.texto).font('Helvetica-Bold').fontSize(11).text(valor || '-', x, yy + 12, { width: w });
  };
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(11).text('DADOS DO ESTUDANTE', esq, y);
  y += 20;
  campo('Nome', recibo.aluno.nome, esq, y);
  campo('Nº de matrícula', recibo.aluno.matricula, esq + 260, y);
  y += 38;
  campo('Curso', recibo.aluno.periodo ? `${recibo.aluno.curso} (${recibo.aluno.periodo})` : recibo.aluno.curso, esq, y);
  campo('Bilhete de identidade', recibo.aluno.bi, esq + 260, y);
  y += 50;

  // ---- Tabela
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(11)
    .text(recibo.agrupado ? `PROPINAS PAGAS (${recibo.itens.length})` : 'DETALHE DO PAGAMENTO', esq, y);
  y += 20;

  const col = {
    desc: { x: esq + 8, w: 172 },
    ref: { x: esq + 185, w: 82 },
    propina: { x: esq + 270, w: 72 },
    multa: { x: esq + 346, w: 66 },
    total: { x: esq + 416, w: largura - 424 }
  };

  const cabecalhoTabela = () => {
    doc.rect(esq, y, largura, 22).fill(COR.fundo);
    doc.fillColor(COR.texto).font('Helvetica-Bold').fontSize(9)
      .text('Descrição', col.desc.x, y + 7, { width: col.desc.w })
      .text('Referente a', col.ref.x, y + 7, { width: col.ref.w })
      .text('Propina', col.propina.x, y + 7, { width: col.propina.w, align: 'right' })
      .text('Multa', col.multa.x, y + 7, { width: col.multa.w, align: 'right' })
      .text('Total', col.total.x, y + 7, { width: col.total.w, align: 'right' });
    y += 22;
  };

  const novaPagina = () => {
    doc.addPage();
    y = 50;
  };

  cabecalhoTabela();

  for (const item of recibo.itens) {
    const detalhe = recibo.agrupado
      ? `${item.numero} · ${data(item.data_pagamento)} · ${METODOS[item.metodo_pagamento] || item.metodo_pagamento}\nRef: ${item.referencia || '-'}`
      : `Ref: ${item.referencia || '-'}`;

    doc.font('Helvetica').fontSize(9.5);
    const hDesc = doc.heightOfString(item.descricao, { width: col.desc.w });
    doc.fontSize(7.5);
    const hDet = doc.heightOfString(detalhe, { width: col.desc.w });
    const altura = Math.max(hDesc + hDet + 14, 30);

    if (y + altura > limite) {
      novaPagina();
      cabecalhoTabela();
    }

    doc.fillColor(COR.texto).font('Helvetica').fontSize(9.5)
      .text(item.descricao, col.desc.x, y + 6, { width: col.desc.w })
      .text(`${MESES[item.mes - 1]} ${item.ano_letivo}`, col.ref.x, y + 6, { width: col.ref.w })
      .text(kz(item.propina), col.propina.x, y + 6, { width: col.propina.w, align: 'right' });
    doc.fillColor(item.multa > 0 ? '#b91c1c' : COR.suave)
      .text(item.multa > 0 ? kz(item.multa) : '-', col.multa.x, y + 6, { width: col.multa.w, align: 'right' });
    doc.fillColor(COR.texto).font('Helvetica-Bold')
      .text(kz(item.total), col.total.x, y + 6, { width: col.total.w, align: 'right' });
    doc.fillColor(COR.suave).font('Helvetica').fontSize(7.5)
      .text(detalhe, col.desc.x, y + 8 + hDesc, { width: col.desc.w });

    y += altura;
    doc.moveTo(esq, y).lineTo(dir, y).strokeColor(COR.linha).lineWidth(1).stroke();
  }

  // ---- Total
  if (y + 90 > limite) novaPagina();
  y += 10;
  doc.rect(esq + largura / 2, y, largura / 2, 34).fill(COR.primaria);
  doc.rect(esq + largura / 2, y, 4, 34).fill(COR.acento);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(12)
    .text('TOTAL PAGO', esq + largura / 2 + 12, y + 11)
    .text(kz(recibo.total), esq, y + 11, { width: largura - 12, align: 'right' });
  y += 46;
  doc.fillColor(COR.suave).font('Helvetica-Oblique').fontSize(9)
    .text(`Valor por extenso: ${valorPorExtenso(recibo.total)}.`, esq, y, { width: largura });
  y = doc.y + 25;

  // ---- Informação do pagamento
  if (y + 130 > limite) novaPagina();
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(11).text('INFORMAÇÃO DO PAGAMENTO', esq, y);
  y += 20;

  if (!recibo.agrupado) {
    const i = recibo.itens[0];
    campo('Método', METODOS[i.metodo_pagamento] || i.metodo_pagamento, esq, y);
    campo('Data e hora', dataHora(i.data_pagamento), esq + 260, y);
    y += 38;
    campo('Referência da transacção', i.referencia, esq, y);
    campo('Vencimento da propina', data(i.data_vencimento), esq + 260, y);
    if (i.lote) {
      y += 38;
      campo('Lote (pagamento agrupado)', i.lote, esq, y);
    }
  } else {
    const metodos = [...new Set(recibo.itens.map((i) => METODOS[i.metodo_pagamento] || i.metodo_pagamento))];
    const periodo =
      data(recibo.primeiraData) === data(recibo.ultimaData)
        ? dataHora(recibo.ultimaData)
        : `${data(recibo.primeiraData)} a ${data(recibo.ultimaData)}`;
    campo('Nº de propinas', String(recibo.itens.length), esq, y);
    campo('Data do(s) pagamento(s)', periodo, esq + 260, y);
    y += 38;
    campo('Método(s)', metodos.join(', '), esq, y);
    campo('Lote(s)', recibo.lotes.length ? recibo.lotes.join(', ') : '-', esq + 260, y);
  }
  y += 38;
  doc.fillColor(COR.suave).font('Helvetica').fontSize(9).text('Estado', esq, y);
  doc.roundedRect(esq, y + 13, 58, 18, 9).fill(COR.fundo);
  doc.roundedRect(esq, y + 13, 58, 18, 9).lineWidth(1).strokeColor('#bcd9b6').stroke();
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(9).text('PAGO', esq, y + 18, { width: 58, align: 'center' });

  // ---- Rodapé em todas as páginas
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    const margemOriginal = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const rodapeY = doc.page.height - 100;
    doc.moveTo(esq, rodapeY).lineTo(dir, rodapeY).strokeColor(COR.linha).lineWidth(1).stroke();
    doc.fillColor(COR.suave).font('Helvetica').fontSize(8)
      .text(
        'Documento gerado automaticamente pelo Sistema de Pagamento de Propinas do ISPEKA. ' +
          'Este recibo comprova o pagamento das propinas indicadas e não carece de assinatura.',
        esq, rodapeY + 10, { width: largura, align: 'center' }
      )
      .text(
        `${recibo.numero} · ${recibo.aluno.email}${paginas.count > 1 ? ` · Página ${i + 1} de ${paginas.count}` : ''}`,
        esq, rodapeY + 36, { width: largura, align: 'center' }
      );
    faixaMarca(doc, doc.page.height - 4);
    doc.page.margins.bottom = margemOriginal;
  }

  doc.end();
};

/**
 * Envia o recibo como PDF na resposta HTTP.
 * Trata os erros de validação (404/400) e devolve JSON nesses casos.
 */
const enviarRecibo = async (res, ids, opcoes = {}) => {
  try {
    const recibo = await obterDadosRecibo(ids, opcoes);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="recibo-${recibo.numero}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    gerarReciboPdf(recibo, res, { emitidoPor: opcoes.emitidoPor || null });
  } catch (error) {
    if (error instanceof ErroRecibo) return res.status(error.status).json({ message: error.message });
    console.error(error);
    if (!res.headersSent) res.status(500).json({ message: 'Erro ao gerar o recibo' });
  }
};

// Marca e formatação partilhadas com outros documentos (ex.: relatório mensal da tesouraria)
const marca = { INSTITUICAO, METODOS, PERIODOS, MESES, COR, LOGO, TEM_LOGO, faixaMarca, kz, dataHora };

module.exports = { obterDadosRecibo, gerarReciboPdf, enviarRecibo, numeroRecibo, valorPorExtenso, ErroRecibo, marca };
