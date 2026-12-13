/**
 * Propinas criadas ao registar o estudante e botão "Gerar propinas" do administrador.
 */
const { api, pool, repor, auth, tokenAdmin, tokenTesouraria, criarAluno } = require('../helpers');
const { planoDePropinas, anoLectivoDe } = require('../../services/propinas');

beforeAll(repor);
afterAll(() => pool.end());

const propinasDe = async (alunoId) =>
  (await pool.query('SELECT mes, ano_letivo, valor, data_vencimento, status FROM propinas WHERE aluno_id = ? ORDER BY ano_letivo, mes', [alunoId]))[0];

let admin;
beforeAll(async () => {
  admin = await tokenAdmin();
});

describe('Ao registar um estudante', () => {
  test('cria as propinas do ano lectivo, do mês actual até Julho, com o valor do curso', async () => {
    const [[curso]] = await pool.query('SELECT id, valor_propina FROM cursos WHERE id = 3');
    const res = await api()
      .post('/api/admin/estudantes')
      .set(auth(admin))
      .send({
        nome: 'Gestao Estudante',
        email: 'gestao.estudante@aluno.ispeka.ao',
        bi: '007770001LA001',
        curso_id: curso.id,
        periodo: 'noite'
      });
    expect(res.status).toBe(201);

    const hoje = new Date();
    const mes = hoje.getMonth() + 1;
    const esperado = planoDePropinas({ anoInicio: anoLectivoDe(hoje), desde: mes === 8 || mes === 9 ? 10 : mes, hoje });
    expect(res.body.propinas_criadas).toBe(esperado.length);

    const criadas = await propinasDe(res.body.aluno.id);
    expect(criadas.map((p) => `${p.mes}/${p.ano_letivo}`)).toEqual(esperado.map((p) => `${p.mes}/${p.ano}`));
    expect(criadas.every((p) => Number(p.valor) === Number(curso.valor_propina) && p.status === 'pendente')).toBe(true);
  });

  test('o estudante vê-as em "Minhas propinas" depois de activar a conta', async () => {
    const aluno = await criarAluno({ curso_id: 3 });
    // (a ajuda dos testes não apaga as propinas: devem estar lá)
    const res = await api().get('/api/pagamentos/minhas-propinas').set(auth(aluno.token));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe('Botão "Gerar propinas"', () => {
  const URL = '/api/admin/propinas/gerar';
  let semPropinas;

  beforeAll(async () => {
    // Estudante antigo, sem nenhuma propina (como os registados antes desta funcionalidade)
    semPropinas = await criarAluno({ curso_id: 4 });
    await pool.query('DELETE FROM propinas WHERE aluno_id = ?', [semPropinas.alunoId]);
  });

  test('simular mostra o que seria criado, sem criar nada', async () => {
    const res = await api().post(URL).set(auth(admin)).send({ ano_inicio: 2030, curso_id: 4, simular: true });
    expect(res.status).toBe(200);
    expect(res.body.ano_lectivo).toBe('2030/2031');
    expect(res.body.meses).toHaveLength(10);
    expect(res.body.meses[0]).toBe('Outubro 2030');
    expect(res.body.a_criar).toBe(res.body.alunos * 10);
    expect(await propinasDe(semPropinas.alunoId)).toHaveLength(0);
  });

  test('gera as propinas do curso e não repete ao gerar outra vez', async () => {
    const primeira = await api().post(URL).set(auth(admin)).send({ ano_inicio: 2030, curso_id: 4 });
    expect(primeira.status).toBe(201);
    expect(primeira.body.criadas).toBe(primeira.body.alunos * 10);

    const lista = await propinasDe(semPropinas.alunoId);
    expect(lista).toHaveLength(10);
    const [[curso]] = await pool.query('SELECT valor_propina FROM cursos WHERE id = 4');
    expect(Number(lista[0].valor)).toBe(Number(curso.valor_propina));

    const segunda = await api().post(URL).set(auth(admin)).send({ ano_inicio: 2030, curso_id: 4 });
    expect(segunda.body.criadas).toBe(0);
    expect(segunda.body.ja_existiam).toBe(primeira.body.alunos * 10);
  });

  test('só os meses escolhidos, e só o curso escolhido', async () => {
    const outro = await criarAluno({ curso_id: 5 });
    await pool.query('DELETE FROM propinas WHERE aluno_id = ?', [outro.alunoId]);
    const res = await api().post(URL).set(auth(admin)).send({ ano_inicio: 2031, desde: 1, ate: 3, curso_id: 5 });
    expect(res.body.meses).toEqual(['Janeiro 2032', 'Fevereiro 2032', 'Março 2032']);
    expect((await propinasDe(outro.alunoId)).map((p) => p.mes)).toEqual([1, 2, 3]);
    expect((await propinasDe(semPropinas.alunoId)).filter((p) => p.ano_letivo === 2032)).toHaveLength(0);
  });

  test('sem curso: gera para todos os estudantes', async () => {
    const res = await api().post(URL).set(auth(admin)).send({ ano_inicio: 2035, desde: 10, ate: 10, simular: true });
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM alunos WHERE curso_id IS NOT NULL');
    expect(res.body.alunos).toBe(n);
  });

  test.each([
    [{ ano_inicio: 'abc' }, 400],
    [{ ano_inicio: 2030, desde: 8 }, 400],
    [{ ano_inicio: 2030, desde: 5, ate: 11 }, 400],
    [{ ano_inicio: 2030, curso_id: 9999 }, 404]
  ])('dados inválidos %j → %i', async (corpo, status) => {
    const res = await api().post(URL).set(auth(admin)).send(corpo);
    expect(res.status).toBe(status);
    expect(res.body.message).toBeTruthy();
  });

  test('só o administrador pode gerar', async () => {
    const tes = await tokenTesouraria();
    expect((await api().post(URL).set(auth(tes)).send({ ano_inicio: 2030 })).status).toBe(403);
  });
});
