import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';
import { IconeCalendario, IconeAviso, IconeVisto, IconeFechar } from './Icones';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];
// Ano lectivo do ISPEKA: Outubro a Julho
const MESES_LECTIVOS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7];
const campoCls =
  'w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-primary-500 outline-none';

const anoLectivoActual = (hoje = new Date()) => {
  const mes = hoje.getMonth() + 1;
  return mes >= 10 || mes > 7 ? hoje.getFullYear() : hoje.getFullYear() - 1;
};
const anoDoMes = (anoInicio, mes) => (mes >= 10 ? anoInicio : anoInicio + 1);

/**
 * "Gerar propinas": cria as propinas em falta de um ano lectivo para todos os estudantes
 * (ou de um curso). Primeiro mostra o que vai criar; só depois de confirmar é que cria.
 */
function GerarPropinas({ onGeradas }) {
  const hoje = new Date();
  const actual = anoLectivoActual(hoje);
  const mesHoje = hoje.getMonth() + 1;

  const [aberto, setAberto] = useState(false);
  const [cursos, setCursos] = useState([]);
  const [anoInicio, setAnoInicio] = useState(actual);
  const [desde, setDesde] = useState(MESES_LECTIVOS.includes(mesHoje) ? mesHoje : 10);
  const [ate, setAte] = useState(7);
  const [cursoId, setCursoId] = useState('');
  const [previa, setPrevia] = useState(null);
  const [aTrabalhar, setATrabalhar] = useState(false);

  useEffect(() => {
    if (aberto && cursos.length === 0) api.get('/cursos').then((r) => setCursos(r.data)).catch(() => {});
  }, [aberto, cursos.length]);

  // Qualquer alteração aos filtros invalida a pré-visualização
  useEffect(() => setPrevia(null), [anoInicio, desde, ate, cursoId]);

  const corpo = () => ({ ano_inicio: anoInicio, desde, ate, curso_id: cursoId || undefined });

  const preVisualizar = async () => {
    if (MESES_LECTIVOS.indexOf(ate) < MESES_LECTIVOS.indexOf(desde)) {
      toast.error('O mês final tem de ser depois do mês inicial');
      return;
    }
    setATrabalhar(true);
    try {
      const { data } = await api.post('/admin/propinas/gerar', { ...corpo(), simular: true });
      setPrevia(data);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Erro ao calcular');
    } finally {
      setATrabalhar(false);
    }
  };

  const gerar = async () => {
    setATrabalhar(true);
    try {
      const { data } = await api.post('/admin/propinas/gerar', corpo());
      toast.success(`${data.criadas} propina(s) criada(s) para ${data.alunos} estudante(s)`);
      setPrevia(null);
      onGeradas?.(anoDoMes(anoInicio, desde));
    } catch (e) {
      toast.error(e.response?.data?.message || 'Erro ao gerar as propinas');
    } finally {
      setATrabalhar(false);
    }
  };

  // Meses já vencidos ficam logo em atraso (com multa): avisar antes de gerar
  const inicioEscolhido = new Date(anoDoMes(anoInicio, desde), desde - 1, 10);
  const geraMesesPassados = inicioEscolhido < new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  if (!aberto) {
    return (
      <div className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="section-title">Gerar propinas</h2>
          <p className="text-sm text-gray-500">
            Cria as propinas em falta de um ano lectivo (Outubro a Julho) para os estudantes. Nunca repete propinas.
          </p>
        </div>
        <button type="button" onClick={() => setAberto(true)} className="btn-primary text-sm">
          <IconeCalendario /> Gerar propinas
        </button>
      </div>
    );
  }

  return (
    <div className="card space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">Gerar propinas</h2>
          <p className="text-sm text-gray-500">Valor de cada curso, vencimento ao dia 10. As que já existem ficam como estão.</p>
        </div>
        <button type="button" onClick={() => setAberto(false)} className="text-gray-400 hover:text-gray-600" aria-label="Fechar">
          <IconeFechar />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="g-ano" className="block text-xs font-medium text-gray-600 mb-1">Ano lectivo</label>
          <select id="g-ano" value={anoInicio} onChange={(e) => setAnoInicio(Number(e.target.value))} className={campoCls}>
            {[actual - 1, actual, actual + 1].map((a) => (
              <option key={a} value={a}>
                {a}/{a + 1}{a === actual ? ' (actual)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="g-desde" className="block text-xs font-medium text-gray-600 mb-1">De</label>
          <select id="g-desde" value={desde} onChange={(e) => setDesde(Number(e.target.value))} className={campoCls}>
            {MESES_LECTIVOS.map((m) => (
              <option key={m} value={m}>{MESES[m - 1]} {anoDoMes(anoInicio, m)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="g-ate" className="block text-xs font-medium text-gray-600 mb-1">Até</label>
          <select id="g-ate" value={ate} onChange={(e) => setAte(Number(e.target.value))} className={campoCls}>
            {MESES_LECTIVOS.map((m) => (
              <option key={m} value={m}>{MESES[m - 1]} {anoDoMes(anoInicio, m)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="g-curso" className="block text-xs font-medium text-gray-600 mb-1">Curso</label>
          <select id="g-curso" value={cursoId} onChange={(e) => setCursoId(e.target.value)} className={campoCls}>
            <option value="">Todos os cursos</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
        </div>
      </div>

      {geraMesesPassados && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <IconeAviso className="mt-0.5 shrink-0" />
          Inclui meses que já passaram: essas propinas ficam logo em atraso, com multa de 15%.
        </p>
      )}

      {previa && (
        <div className="rounded-lg border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900 space-y-1" role="status">
          <p className="font-semibold">
            {previa.a_criar > 0
              ? `Vai criar ${previa.a_criar} propina(s) para ${previa.alunos} estudante(s).`
              : 'Não há propinas a criar: já existem todas.'}
          </p>
          <p>
            Ano lectivo {previa.ano_lectivo}: {previa.meses[0]}
            {previa.meses.length > 1 ? ` a ${previa.meses[previa.meses.length - 1]}` : ''} ({previa.meses.length} mês/meses).
          </p>
          {previa.ja_existiam > 0 && <p className="text-primary-700">{previa.ja_existiam} já existiam e ficam como estão.</p>}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2 sm:justify-end">
        {!previa ? (
          <button type="button" onClick={preVisualizar} disabled={aTrabalhar} className="btn-primary text-sm disabled:opacity-60">
            {aTrabalhar ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <IconeCalendario />}
            Ver o que vai ser criado
          </button>
        ) : (
          <>
            <button type="button" onClick={() => setPrevia(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50">
              Alterar
            </button>
            <button type="button" onClick={gerar} disabled={aTrabalhar || previa.a_criar === 0} className="btn-primary text-sm disabled:opacity-60">
              {aTrabalhar ? <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <IconeVisto />}
              Confirmar e gerar {previa.a_criar > 0 ? previa.a_criar : ''} propina(s)
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default GerarPropinas;
