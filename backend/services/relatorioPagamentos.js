/**
 * Relatório mensal de pagamentos de propinas (Tesouraria).
 *
 * Conta os pagamentos CONFIRMADOS cuja data de pagamento cai no mês escolhido
 * (é o dinheiro efectivamente recebido nesse mês), com filtro opcional por curso.
 * Exporta em Excel (.xlsx) e em PDF, com a marca do ISPEKA.
 */
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const pool = require('../config/database');
const { numeroRecibo, marca } = require('./recibo');

const { INSTITUICAO, METODOS, PERIODOS, MESES, COR, LOGO, TEM_LOGO, faixaMarca, kz, dataHora } = marca;

class ErroRelatorio extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// O Excel não tem fuso horário: grava-se a hora local "tal como é" para não aparecer deslocada
const dataParaExcel = (d) => {
  if (!d) return null;
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000);
};

const centimos = (v) => Math.round(Number(v || 0) * 100);
const deCentimos = (c) => c / 100;

/** Valida e normaliza os filtros recebidos da query string. */
const lerFiltros = ({ ano, mes, curso_id: cursoId } = {}) => {
  const a = Number(ano);
  const m = Number(mes);
  if (!Number.isInteger(a) || a < 2000 || a > 2100) throw new ErroRelatorio(400, 'Ano inválido');
  if (!Number.isInteger(m) || m < 1 || m > 12) throw new ErroRelatorio(400, 'Mês inválido (1 a 12)');

  let curso = null;
  if (cursoId !== undefined && cursoId !== '' && cursoId !== 'todos') {
    curso = Number(cursoId);
    if (!Number.isInteger(curso) || curso < 1) throw new ErroRelatorio(400, 'Curso inválido');
  }
  return { ano: a, mes: m, cursoId: curso };
};

/**
 * Dados do relatório: linhas (um pagamento por linha), resumo por curso e totais.
 */
const obterRelatorio = async (query) => {
  const { ano, mes, cursoId } = lerFiltros(query);

  let curso = null;
  if (cursoId) {
    const [[c]] = await pool.query('SELECT id, nome FROM cursos WHERE id = ?', [cursoId]);
    if (!c) throw new ErroRelatorio(404, 'Curso não encontrado');
    curso = c;
  }

  // Intervalo [1º dia do mês, 1º dia do mês seguinte) — usa o índice da data
  const p2 = (n) => String(n).padStart(2, '0');
  const inicio = `${ano}-${p2(mes)}-01 00:00:00`;
  const fim = mes === 12 ? `${ano + 1}-01-01 00:00:00` : `${ano}-${p2(mes + 1)}-01 00:00:00`;

  const params = [inicio, fim];
  let filtroCurso = '';
  if (cursoId) {
    filtroCurso = ' AND a.curso_id = ?';
    params.push(cursoId);
  }

  const [rows] = await pool.query(
    `SELECT pg.id, pg.valor, pg.metodo_pagamento, pg.referencia, pg.data_pagamento,
            p.descricao, p.mes AS mes_ref, p.ano_letivo, p.multa,
            a.id AS aluno_id, a.numero_matricula, a.periodo,
            u.nome AS aluno_nome, c.id AS curso_id, COALESCE(c.nome, 'Sem curso') AS curso_nome
       FROM pagamentos pg
       JOIN propinas p ON p.id = pg.propina_id
       JOIN alunos a ON a.id = p.aluno_id
       JOIN usuarios u ON u.id = a.usuario_id
       LEFT JOIN cursos c ON c.id = a.curso_id
      WHERE pg.status = 'confirmado'
        AND pg.data_pagamento >= ? AND pg.data_pagamento < ?${filtroCurso}
      ORDER BY curso_nome, pg.data_pagamento, pg.id`,
    params
  );

  const linhas = rows.map((r) => {
    const totalC = centimos(r.valor);
    const multaC = Math.min(centimos(r.multa), totalC);
    return {
      id: r.id,
      recibo: numeroRecibo(r),
      data_pagamento: r.data_pagamento,
      aluno_id: r.aluno_id,
      aluno_nome: r.aluno_nome,
      numero_matricula: r.numero_matricula,
      curso_id: r.curso_id,
      curso_nome: r.curso_nome,
      periodo: PERIODOS[r.periodo] || '',
      propina: r.descricao,
      mes_referencia: `${MESES[r.mes_ref - 1] || r.mes_ref}/${r.ano_letivo}`,
      metodo: METODOS[r.metodo_pagamento] || r.metodo_pagamento,
      referencia: r.referencia || '',
      valor_propina: deCentimos(totalC - multaC),
      multa: deCentimos(multaC),
      total: deCentimos(totalC)
    };
  });

  // Resumo por curso (somas em cêntimos para evitar erros de arredondamento)
  const porCurso = new Map();
  for (const l of linhas) {
    const chave = l.curso_nome;
    if (!porCurso.has(chave)) {
      porCurso.set(chave, { curso: chave, pagamentos: 0, alunos: new Set(), propinaC: 0, multaC: 0, totalC: 0 });
    }
    const g = porCurso.get(chave);
    g.pagamentos += 1;
    g.alunos.add(l.aluno_id);
    g.propinaC += centimos(l.valor_propina);
    g.multaC += centimos(l.multa);
    g.totalC += centimos(l.total);
  }
  const resumo = [...porCurso.values()].map((g) => ({
    curso: g.curso,
    pagamentos: g.pagamentos,
    alunos: g.alunos.size,
    valor_propina: deCentimos(g.propinaC),
    multa: deCentimos(g.multaC),
    total: deCentimos(g.totalC)
  }));

  const soma = (campo) => deCentimos(linhas.reduce((s, l) => s + centimos(l[campo]), 0));
  const totais = {
    pagamentos: linhas.length,
    alunos: new Set(linhas.map((l) => l.aluno_id)).size,
    valor_propina: soma('valor_propina'),
    multa: soma('multa'),
    total: soma('total')
  };

  return {
    ano,
    mes,
    mes_nome: MESES[mes - 1],
    curso: curso ? curso.nome : null,
    curso_id: curso ? curso.id : null,
    linhas,
    resumo,
    totais
  };
};

const nomeFicheiro = (rel, extensao) => {
  const curso = rel.curso
    ? `-${rel.curso.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}`
    : '-todos-os-cursos';
  return `pagamentos-${rel.ano}-${String(rel.mes).padStart(2, '0')}${curso}.${extensao}`;
};

const tituloRelatorio = (rel) => `Pagamentos de propinas — ${rel.mes_nome} de ${rel.ano}`;
const descricaoCurso = (rel) => (rel.curso ? `Curso: ${rel.curso}` : 'Todos os cursos');

// ---------------------------------------------------------------------------
// Excel (.xlsx)
// ---------------------------------------------------------------------------
const FORMATO_KZ = '#,##0.00 "Kz"';
const VERDE = 'FF3E753E';
const VERDE_ESCURO = 'FF2A502B';
const LARANJA = 'FFF04A0A';
const FUNDO = 'FFF1F7F0';

const gerarExcel = async (rel, { emitidoPor } = {}) => {
  const livro = new ExcelJS.Workbook();
  livro.creator = INSTITUICAO.sigla;
  livro.title = tituloRelatorio(rel);
  livro.created = new Date();

  const cabecalho = (folha, colunas) => {
    folha.mergeCells(1, 1, 1, colunas);
    folha.getCell(1, 1).value = `${INSTITUICAO.sigla} — ${INSTITUICAO.nome}`;
    folha.getCell(1, 1).font = { bold: true, size: 14, color: { argb: VERDE_ESCURO } };
    folha.mergeCells(2, 1, 2, colunas);
    folha.getCell(2, 1).value = `${tituloRelatorio(rel)} · ${descricaoCurso(rel)}`;
    folha.getCell(2, 1).font = { bold: true, size: 12, color: { argb: LARANJA } };
    folha.mergeCells(3, 1, 3, colunas);
    folha.getCell(3, 1).value = `Emitido em ${dataHora(new Date())}${emitidoPor ? ` por ${emitidoPor}` : ''}`;
    folha.getCell(3, 1).font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
  };

  const estiloTitulos = (linha) => {
    linha.eachCell((celula) => {
      celula.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
      celula.alignment = { vertical: 'middle', wrapText: true };
      celula.border = { bottom: { style: 'thin', color: { argb: VERDE_ESCURO } } };
    });
    linha.height = 22;
  };

  const estiloTotal = (linha) => {
    linha.eachCell((celula) => {
      celula.font = { bold: true, color: { argb: VERDE_ESCURO } };
      celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FUNDO } };
      celula.border = { top: { style: 'thin', color: { argb: VERDE } } };
    });
  };

  // ---- Folha 1: pagamentos
  const folha = livro.addWorksheet('Pagamentos', { views: [{ state: 'frozen', ySplit: 5 }] });
  const colunas = [
    { titulo: 'Data do pagamento', chave: 'data', largura: 18 },
    { titulo: 'Nº do recibo', chave: 'recibo', largura: 18 },
    { titulo: 'Nº de estudante', chave: 'matricula', largura: 17 },
    { titulo: 'Estudante', chave: 'aluno', largura: 26 },
    { titulo: 'Curso', chave: 'curso', largura: 26 },
    { titulo: 'Período', chave: 'periodo', largura: 10 },
    { titulo: 'Propina (mês)', chave: 'mes', largura: 16 },
    { titulo: 'Método', chave: 'metodo', largura: 18 },
    { titulo: 'Referência', chave: 'referencia', largura: 24 },
    { titulo: 'Propina', chave: 'propina', largura: 15, kz: true },
    { titulo: 'Multa', chave: 'multa', largura: 13, kz: true },
    { titulo: 'Total pago', chave: 'total', largura: 16, kz: true }
  ];
  cabecalho(folha, colunas.length);
  folha.columns = colunas.map((c) => ({ key: c.chave, width: c.largura }));
  const titulos = folha.getRow(5);
  colunas.forEach((c, i) => { titulos.getCell(i + 1).value = c.titulo; });
  estiloTitulos(titulos);

  rel.linhas.forEach((l) => {
    folha.addRow({
      data: dataParaExcel(l.data_pagamento),
      recibo: l.recibo,
      matricula: l.numero_matricula,
      aluno: l.aluno_nome,
      curso: l.curso_nome,
      periodo: l.periodo,
      mes: l.mes_referencia,
      metodo: l.metodo,
      referencia: l.referencia,
      propina: l.valor_propina,
      multa: l.multa,
      total: l.total
    });
  });
  folha.getColumn('data').numFmt = 'dd/mm/yyyy hh:mm';
  colunas.filter((c) => c.kz).forEach((c) => { folha.getColumn(c.chave).numFmt = FORMATO_KZ; });

  if (rel.linhas.length) {
    folha.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5 + rel.linhas.length, column: colunas.length } };
    // Totais com fórmulas, para continuarem certos se a tesouraria filtrar ou editar
    const primeira = 6;
    const ultima = 5 + rel.linhas.length;
    const total = folha.addRow({ data: `TOTAL (${rel.linhas.length} pagamentos)` });
    ['propina', 'multa', 'total'].forEach((chave) => {
      const letra = folha.getColumn(chave).letter;
      total.getCell(chave).value = {
        formula: `SUM(${letra}${primeira}:${letra}${ultima})`,
        result: rel.totais[chave === 'propina' ? 'valor_propina' : chave]
      };
    });
    estiloTotal(total);
  } else {
    folha.addRow({ data: 'Sem pagamentos neste mês.' });
  }

  // ---- Folha 2: resumo por curso
  const resumo = livro.addWorksheet('Resumo por curso');
  const colunasResumo = [
    { titulo: 'Curso', chave: 'curso', largura: 32 },
    { titulo: 'Pagamentos', chave: 'pagamentos', largura: 13 },
    { titulo: 'Estudantes', chave: 'alunos', largura: 12 },
    { titulo: 'Propinas', chave: 'propina', largura: 17, kz: true },
    { titulo: 'Multas', chave: 'multa', largura: 15, kz: true },
    { titulo: 'Total recebido', chave: 'total', largura: 18, kz: true }
  ];
  cabecalho(resumo, colunasResumo.length);
  resumo.columns = colunasResumo.map((c) => ({ key: c.chave, width: c.largura }));
  const titulosResumo = resumo.getRow(5);
  colunasResumo.forEach((c, i) => { titulosResumo.getCell(i + 1).value = c.titulo; });
  estiloTitulos(titulosResumo);
  rel.resumo.forEach((g) =>
    resumo.addRow({ curso: g.curso, pagamentos: g.pagamentos, alunos: g.alunos, propina: g.valor_propina, multa: g.multa, total: g.total })
  );
  const totalResumo = resumo.addRow({
    curso: 'TOTAL',
    pagamentos: rel.totais.pagamentos,
    alunos: rel.totais.alunos,
    propina: rel.totais.valor_propina,
    multa: rel.totais.multa,
    total: rel.totais.total
  });
  estiloTotal(totalResumo);
  colunasResumo.filter((c) => c.kz).forEach((c) => { resumo.getColumn(c.chave).numFmt = FORMATO_KZ; });

  return livro.xlsx.writeBuffer();
};

// ---------------------------------------------------------------------------
// PDF (A4 horizontal)
// ---------------------------------------------------------------------------
const gerarPdf = (rel, destino, { emitidoPor } = {}) => {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 40,
    bufferPages: true,
    info: { Title: tituloRelatorio(rel), Author: INSTITUICAO.nome }
  });
  doc.pipe(destino);

  const esq = 40;
  const largura = doc.page.width - 80;
  const dir = esq + largura;
  const limite = doc.page.height - 70;

  // ---- Cabeçalho (só na 1ª página)
  faixaMarca(doc, 0);
  const textoX = TEM_LOGO ? esq + 62 : esq;
  if (TEM_LOGO) doc.image(LOGO, esq, 20, { fit: [52, 50], align: 'center', valign: 'center' });
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(18).text(INSTITUICAO.sigla, textoX, 24);
  doc.fillColor(COR.texto).font('Helvetica').fontSize(8.5).text(INSTITUICAO.nome, textoX, 46, { width: 260 });
  doc.fillColor(COR.suave).text('Tesouraria', textoX, 58, { width: 260 });

  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(15)
    .text('RELATÓRIO MENSAL DE PAGAMENTOS', esq, 24, { width: largura, align: 'right' });
  doc.fillColor(COR.acento).font('Helvetica-Bold').fontSize(11)
    .text(`${rel.mes_nome} de ${rel.ano} · ${descricaoCurso(rel)}`, esq, 45, { width: largura, align: 'right' });
  doc.fillColor(COR.suave).font('Helvetica').fontSize(8.5)
    .text(`Emitido em ${dataHora(new Date())}${emitidoPor ? ` por ${emitidoPor}` : ''}`, esq, 62, { width: largura, align: 'right' });
  doc.moveTo(esq, 82).lineTo(dir, 82).strokeColor(COR.linha).lineWidth(1).stroke();

  let y = 94;

  // ---- Indicadores
  const caixas = [
    ['Total recebido', kz(rel.totais.total)],
    ['Pagamentos', String(rel.totais.pagamentos)],
    ['Estudantes', String(rel.totais.alunos)],
    ['Multas incluídas', kz(rel.totais.multa)]
  ];
  const lc = (largura - 3 * 10) / 4;
  caixas.forEach(([rotulo, valor], i) => {
    const x = esq + i * (lc + 10);
    doc.roundedRect(x, y, lc, 44, 6).fill(i === 0 ? COR.fundo : '#f9fafb');
    doc.fillColor(COR.suave).font('Helvetica').fontSize(8).text(rotulo, x + 10, y + 8, { width: lc - 20 });
    doc.fillColor(i === 0 ? COR.primaria : COR.texto).font('Helvetica-Bold').fontSize(13).text(valor, x + 10, y + 21, { width: lc - 20 });
  });
  y += 60;

  // ---- Tabela genérica com cabeçalho repetido em cada página
  const tabela = (titulo, colunas, linhas, linhaTotal) => {
    const alturaLinha = 18;
    const desenharTitulos = () => {
      doc.rect(esq, y, largura, 20).fill(COR.marca);
      let x = esq;
      colunas.forEach((c) => {
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8)
          .text(c.titulo, x + 4, y + 6, { width: c.w - 8, align: c.dir ? 'right' : 'left', lineBreak: false });
        x += c.w;
      });
      y += 20;
    };
    const novaPagina = () => {
      doc.addPage();
      faixaMarca(doc, 0);
      y = 30;
      desenharTitulos();
    };

    if (y + 60 > limite) { doc.addPage(); faixaMarca(doc, 0); y = 30; }
    doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(10.5).text(titulo, esq, y);
    y += 16;
    desenharTitulos();

    linhas.forEach((linha, i) => {
      if (y + alturaLinha > limite) novaPagina();
      if (i % 2 === 1) doc.rect(esq, y, largura, alturaLinha).fill('#f9fafb');
      let x = esq;
      colunas.forEach((c) => {
        doc.fillColor(COR.texto).font('Helvetica').fontSize(7.8)
          .text(String(linha[c.chave] ?? ''), x + 4, y + 5, { width: c.w - 8, height: 10, align: c.dir ? 'right' : 'left', ellipsis: true });
        x += c.w;
      });
      y += alturaLinha;
    });

    if (linhaTotal) {
      if (y + 22 > limite) novaPagina();
      doc.rect(esq, y, largura, 22).fill(COR.fundo);
      doc.moveTo(esq, y).lineTo(dir, y).strokeColor(COR.marca).lineWidth(1).stroke();
      let x = esq;
      colunas.forEach((c) => {
        doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(8.2)
          .text(String(linhaTotal[c.chave] ?? ''), x + 4, y + 7, { width: c.w - 8, align: c.dir ? 'right' : 'left', lineBreak: false });
        x += c.w;
      });
      y += 22;
    }
    y += 18;
  };

  const pr = largura / 100;
  if (rel.linhas.length === 0) {
    doc.fillColor(COR.suave).font('Helvetica').fontSize(10)
      .text('Não há pagamentos confirmados neste mês para o filtro escolhido.', esq, y + 20, { width: largura, align: 'center' });
  }

  // ---- Resumo por curso
  if (rel.linhas.length) tabela(
    'RESUMO POR CURSO',
    [
      { titulo: 'Curso', chave: 'curso', w: pr * 36 },
      { titulo: 'Pagamentos', chave: 'pagamentos', w: pr * 11, dir: true },
      { titulo: 'Estudantes', chave: 'alunos', w: pr * 11, dir: true },
      { titulo: 'Propinas', chave: 'propina', w: pr * 14, dir: true },
      { titulo: 'Multas', chave: 'multa', w: pr * 12, dir: true },
      { titulo: 'Total recebido', chave: 'total', w: pr * 16, dir: true }
    ],
    rel.resumo.map((g) => ({ ...g, propina: kz(g.valor_propina), multa: kz(g.multa), total: kz(g.total) })),
    rel.resumo.length
      ? { curso: 'TOTAL', pagamentos: rel.totais.pagamentos, alunos: rel.totais.alunos, propina: kz(rel.totais.valor_propina), multa: kz(rel.totais.multa), total: kz(rel.totais.total) }
      : null
  );

  // ---- Detalhe
  if (rel.linhas.length) {
    tabela(
      'PAGAMENTOS DO MÊS',
      [
        { titulo: 'Data', chave: 'data', w: pr * 9.5 },
        { titulo: 'Recibo', chave: 'recibo', w: pr * 10.5 },
        { titulo: 'Nº estudante', chave: 'matricula', w: pr * 9.5 },
        { titulo: 'Estudante', chave: 'aluno', w: pr * 17 },
        { titulo: 'Curso', chave: 'curso', w: pr * 15 },
        { titulo: 'Propina', chave: 'mes', w: pr * 8.5 },
        { titulo: 'Método', chave: 'metodo', w: pr * 12 },
        { titulo: 'Multa', chave: 'multa', w: pr * 8, dir: true },
        { titulo: 'Total pago', chave: 'total', w: pr * 10, dir: true }
      ],
      rel.linhas.map((l) => ({
        data: dataHora(l.data_pagamento),
        recibo: l.recibo,
        matricula: l.numero_matricula,
        aluno: l.aluno_nome,
        curso: l.curso_nome,
        mes: l.mes_referencia,
        metodo: l.metodo,
        multa: l.multa ? kz(l.multa) : '-',
        total: kz(l.total)
      })),
      { data: 'TOTAL', multa: kz(rel.totais.multa), total: kz(rel.totais.total) }
    );
  }

  // ---- Rodapé em todas as páginas
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    const margem = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const ry = doc.page.height - 44;
    doc.moveTo(esq, ry).lineTo(dir, ry).strokeColor(COR.linha).lineWidth(1).stroke();
    doc.fillColor(COR.suave).font('Helvetica').fontSize(7.5)
      .text(
        `${INSTITUICAO.sigla} · ${INSTITUICAO.subtitulo} · ${tituloRelatorio(rel)} · ${descricaoCurso(rel)}`,
        esq, ry + 8, { width: largura * 0.75, lineBreak: false }
      )
      .text(`Página ${i + 1} de ${paginas.count}`, esq, ry + 8, { width: largura, align: 'right' });
    faixaMarca(doc, doc.page.height - 4);
    doc.page.margins.bottom = margem;
  }

  doc.end();
};

module.exports = { obterRelatorio, gerarExcel, gerarPdf, nomeFicheiro, ErroRelatorio, lerFiltros };
