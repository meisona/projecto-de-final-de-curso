/**
 * Relatório mensal de pagamentos da tesouraria (JSON, Excel e PDF), com filtro por curso.
 */
const ExcelJS = require('exceljs');
const { api, pool, repor, criarAluno, criarPropina, carregar, auth, tokenAluno, tokenTesouraria } = require('../helpers');

beforeAll(repor);
afterAll(() => pool.end());

const URL = '/api/tesouraria/relatorios/pagamentos';

// Recebe o corpo binário (xlsx/pdf) como Buffer
const binario = (res, callback) => {
  const partes = [];
  res.on('data', (p) => partes.push(p));
  res.on('end', () => callback(null, Buffer.concat(partes)));
};

const pagar = async (aluno, propinas) => {
  await carregar(aluno.token, 500000);
  const res = await api().post('/api/carteira/pagar').set(auth(aluno.token)).send({ propina_ids: propinas });
  expect(res.status).toBe(201);
};

describe('Relatório mensal de pagamentos', () => {
  let tes;
  let ano;
  let mes;
  let cursoA;
  let cursoB;

  beforeAll(async () => {
    tes = await tokenTesouraria();
    // Mês "actual" segundo a base de dados (é ela que grava a data do pagamento)
    const [[agora]] = await pool.query('SELECT YEAR(NOW()) AS ano, MONTH(NOW()) AS mes');
    ({ ano, mes } = agora);

    const [cursos] = await pool.query('SELECT id, nome FROM cursos ORDER BY id LIMIT 2');
    [cursoA, cursoB] = cursos;

    // Curso A: 2 propinas, uma delas em atraso (multa de 15% sobre 40 000 = 6 000)
    const ana = await criarAluno({ nome: 'Ana Relatorio', curso_id: cursoA.id });
    await pagar(ana, [
      await criarPropina(ana.alunoId, { valor: 40000, vencimento: '2020-01-10', mes: 1, ano: 2020 }),
      await criarPropina(ana.alunoId, { valor: 40000, mes: 2, ano: 2099 })
    ]);
    // Curso B: 1 propina
    const bento = await criarAluno({ nome: 'Bento Relatorio', curso_id: cursoB.id });
    await pagar(bento, [await criarPropina(bento.alunoId, { valor: 30000, mes: 3, ano: 2099 })]);
  });

  test('todos os cursos: totais e resumo por curso', async () => {
    const res = await api().get(`${URL}?ano=${ano}&mes=${mes}`).set(auth(tes));
    expect(res.status).toBe(200);
    expect(res.body.curso).toBeNull();
    expect(res.body.totais).toEqual({ pagamentos: 3, alunos: 2, valor_propina: 110000, multa: 6000, total: 116000 });

    const porCurso = Object.fromEntries(res.body.resumo.map((g) => [g.curso, g]));
    expect(porCurso[cursoA.nome]).toMatchObject({ pagamentos: 2, alunos: 1, multa: 6000, total: 86000 });
    expect(porCurso[cursoB.nome]).toMatchObject({ pagamentos: 1, alunos: 1, multa: 0, total: 30000 });

    const linha = res.body.linhas.find((l) => l.multa > 0);
    expect(linha).toMatchObject({ valor_propina: 40000, multa: 6000, total: 46000, metodo: 'Carteira Digital' });
    expect(linha.recibo).toMatch(/^REC-\d{4}-\d{6}$/);
  });

  test('filtro por curso devolve só os pagamentos desse curso', async () => {
    const res = await api().get(`${URL}?ano=${ano}&mes=${mes}&curso_id=${cursoB.id}`).set(auth(tes));
    expect(res.status).toBe(200);
    expect(res.body.curso).toBe(cursoB.nome);
    expect(res.body.linhas).toHaveLength(1);
    expect(res.body.linhas[0].aluno_nome).toBe('Bento Relatorio');
    expect(res.body.totais.total).toBe(30000);
  });

  test('conta pela data do pagamento: limites do mês e mudança de ano', async () => {
    const [[pg]] = await pool.query(
      `SELECT pg.id FROM pagamentos pg JOIN propinas p ON p.id = pg.propina_id JOIN alunos a ON a.id = p.aluno_id
        JOIN usuarios u ON u.id = a.usuario_id WHERE u.nome = 'Bento Relatorio'`
    );
    const total = async (a, m) => (await api().get(`${URL}?ano=${a}&mes=${m}`).set(auth(tes))).body.totais.pagamentos;

    await pool.query('UPDATE pagamentos SET data_pagamento = ? WHERE id = ?', ['2025-12-31 23:59:59', pg.id]);
    expect(await total(2025, 12)).toBe(1);
    expect(await total(2026, 1)).toBe(0);

    await pool.query('UPDATE pagamentos SET data_pagamento = ? WHERE id = ?', ['2026-01-01 00:00:00', pg.id]);
    expect(await total(2025, 12)).toBe(0);
    expect(await total(2026, 1)).toBe(1);

    await pool.query('UPDATE pagamentos SET data_pagamento = NOW() WHERE id = ?', [pg.id]);
  });

  test('pagamentos não confirmados ficam de fora', async () => {
    const [[pg]] = await pool.query("SELECT id FROM pagamentos WHERE status = 'confirmado' ORDER BY id DESC LIMIT 1");
    await pool.query("UPDATE pagamentos SET status = 'pendente' WHERE id = ?", [pg.id]);
    const res = await api().get(`${URL}?ano=${ano}&mes=${mes}`).set(auth(tes));
    expect(res.body.totais.pagamentos).toBe(2);
    await pool.query("UPDATE pagamentos SET status = 'confirmado' WHERE id = ?", [pg.id]);
  });

  test('exporta em Excel com as folhas, as linhas e os totais certos', async () => {
    const res = await api()
      .get(`${URL}?ano=${ano}&mes=${mes}&formato=xlsx`)
      .set(auth(tes))
      .buffer(true)
      .parse(binario);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toContain(`pagamentos-${ano}-${String(mes).padStart(2, '0')}-todos-os-cursos.xlsx`);

    const livro = new ExcelJS.Workbook();
    await livro.xlsx.load(res.body);
    expect(livro.worksheets.map((f) => f.name)).toEqual(['Pagamentos', 'Resumo por curso']);

    const folha = livro.getWorksheet('Pagamentos');
    expect(folha.getRow(5).getCell(1).value).toBe('Data do pagamento');
    const linhaTotal = folha.getRow(6 + 3);
    expect(String(linhaTotal.getCell(1).value)).toContain('TOTAL (3 pagamentos)');
    expect(linhaTotal.getCell(12).value).toMatchObject({ formula: 'SUM(L6:L8)', result: 116000 });

    const resumo = livro.getWorksheet('Resumo por curso');
    const ultima = resumo.getRow(resumo.rowCount);
    expect(ultima.getCell(1).value).toBe('TOTAL');
    expect(ultima.getCell(6).value).toBe(116000);
  });

  test('exporta em PDF com o nome do curso no ficheiro', async () => {
    const res = await api()
      .get(`${URL}?ano=${ano}&mes=${mes}&curso_id=${cursoA.id}&formato=pdf`)
      .set(auth(tes))
      .buffer(true)
      .parse(binario);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(res.headers['content-disposition']).toMatch(/pagamentos-\d{4}-\d{2}-[a-z0-9-]+\.pdf/);
    expect(res.headers['content-disposition']).not.toContain('todos-os-cursos');
  });

  test('mês sem pagamentos devolve relatório vazio (e PDF válido)', async () => {
    const vazio = await api().get(`${URL}?ano=2001&mes=1`).set(auth(tes));
    expect(vazio.body.totais).toEqual({ pagamentos: 0, alunos: 0, valor_propina: 0, multa: 0, total: 0 });
    const pdf = await api().get(`${URL}?ano=2001&mes=1&formato=pdf`).set(auth(tes)).buffer(true).parse(binario);
    expect(pdf.status).toBe(200);
  });

  test.each([
    ['ano=2026&mes=13', 400],
    ['ano=2026&mes=0', 400],
    ['ano=abc&mes=1', 400],
    ['mes=1', 400],
    ['ano=2026&mes=1&curso_id=x', 400],
    ['ano=2026&mes=1&curso_id=99999', 404],
    ['ano=2026&mes=1&formato=docx', 400]
  ])('filtros inválidos (%s) → %i', async (query, status) => {
    const res = await api().get(`${URL}?${query}`).set(auth(tes));
    expect(res.status).toBe(status);
    expect(res.body.message).toBeTruthy();
  });

  test('o estudante não tem acesso ao relatório', async () => {
    const aluno = await tokenAluno();
    expect((await api().get(`${URL}?ano=${ano}&mes=${mes}`).set(auth(aluno))).status).toBe(403);
    expect((await api().get(`${URL}?ano=${ano}&mes=${mes}`)).status).toBe(401);
  });
});
