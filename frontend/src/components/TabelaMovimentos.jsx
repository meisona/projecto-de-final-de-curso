import { IconeReciboPdf } from './Icones';
import { IconeMovimento, MetodoComIcone } from './IconeMovimento';
import { formatCurrency, formatDateTime, CATEGORIAS } from '../utils/formato';

/**
 * Tabela de movimentos da carteira, usada nas páginas da tesouraria.
 * `mostrarAluno` acrescenta as colunas do aluno (lista geral de movimentos).
 * `onRecibo(pagamentoId)` mostra um botão de recibo nos pagamentos de propina.
 */
function TabelaMovimentos({
  movimentos,
  mostrarAluno = true,
  onAbrirAluno,
  onRecibo,
  aDescarregar,
  vazio = 'Sem movimentos.'
}) {
  if (!movimentos || movimentos.length === 0) {
    return <div className="text-center py-10 text-gray-500">{vazio}</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[56rem]">
        <thead className="bg-gray-50 border-b">
          <tr className="text-left text-gray-600">
            <th className="py-3 px-4 font-semibold">Data</th>
            {mostrarAluno && <th className="py-3 px-4 font-semibold">Aluno</th>}
            <th className="py-3 px-4 font-semibold">Operação</th>
            <th className="py-3 px-4 font-semibold">Método</th>
            <th className="py-3 px-4 font-semibold">Referência</th>
            <th className="py-3 px-4 font-semibold text-right">Valor</th>
            <th className="py-3 px-4 font-semibold text-right">Saldo após</th>
            {onRecibo && <th className="py-3 px-2"></th>}
          </tr>
        </thead>
        <tbody>
          {movimentos.map((m) => {
            const credito = m.tipo === 'credito';
            return (
              <tr key={m.id} className="border-b hover:bg-gray-50">
                <td className="py-3 px-4 whitespace-nowrap text-gray-600 text-xs">{formatDateTime(m.criado_em)}</td>
                {mostrarAluno && (
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onAbrirAluno && onAbrirAluno(m.aluno_id)}
                      className={`text-left ${onAbrirAluno ? 'hover:text-primary-500 hover:underline' : ''}`}
                    >
                      <span className="font-medium text-gray-800 block">{m.aluno_nome}</span>
                      <span className="text-xs text-gray-500">{m.numero_matricula}</span>
                    </button>
                  </td>
                )}
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    <IconeMovimento movimento={m} />
                    <div className="min-w-[13rem]">
                      <span className="block text-gray-800">{CATEGORIAS[m.categoria] || m.categoria}</span>
                      <span className="text-xs text-gray-500">{m.descricao}</span>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <MetodoComIcone metodo={m.metodo} />
                </td>
                <td className="py-3 px-4">
                  <span className="font-mono text-xs text-gray-700 whitespace-nowrap">{m.referencia}</span>
                  {m.lote && <span className="block font-mono text-xs text-gray-400 whitespace-nowrap">{m.lote}</span>}
                </td>
                <td className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${credito ? 'text-green-600' : 'text-red-600'}`}>
                  {credito ? '+' : '−'} {formatCurrency(m.valor)}
                </td>
                <td className="py-3 px-4 text-right text-gray-700 whitespace-nowrap">
                  {formatCurrency(m.saldo_posterior)}
                </td>
                {onRecibo && (
                  <td className="py-3 px-2 text-right">
                    {m.pagamento_id ? (
                      <button
                        type="button"
                        onClick={() => onRecibo(m.pagamento_id)}
                        disabled={aDescarregar === m.pagamento_id}
                        title="Descarregar recibo em PDF (2ª via)"
                        aria-label="Descarregar recibo em PDF"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-accent-600 hover:bg-accent-50 ring-1 ring-inset ring-transparent hover:ring-accent-200 disabled:opacity-40 transition-colors"
                      >
                        {aDescarregar === m.pagamento_id ? (
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-500"></div>
                        ) : (
                          <IconeReciboPdf size={18} />
                        )}
                      </button>
                    ) : null}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default TabelaMovimentos;
