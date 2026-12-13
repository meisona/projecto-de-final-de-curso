import api from './api';

/**
 * Descarrega o recibo (PDF) de um ou vários pagamentos.
 *  - descarregarRecibo(12)                         -> recibo simples (aluno)
 *  - descarregarRecibo([12, 13, 14])               -> recibo agrupado (aluno)
 *  - descarregarRecibo([12, 13], { tesouraria: true }) -> 2ª via emitida pela tesouraria
 */
export async function descarregarRecibo(pagamentoIds, { tesouraria = false } = {}) {
  const ids = (Array.isArray(pagamentoIds) ? pagamentoIds : [pagamentoIds]).join(',');
  const url = tesouraria ? `/tesouraria/recibo?ids=${ids}` : `/pagamentos/recibo?ids=${ids}`;

  try {
    const res = await api.get(url, { responseType: 'blob' });

    const disposicao = res.headers['content-disposition'] || '';
    const nome = /filename="?([^"]+)"?/.exec(disposicao)?.[1] || 'recibo.pdf';

    const ficheiro = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = ficheiro;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(ficheiro), 1000);
  } catch (error) {
    // Com responseType 'blob', a mensagem de erro do servidor vem dentro de um Blob
    let mensagem = 'Erro ao descarregar o recibo';
    const dados = error.response?.data;
    if (dados instanceof Blob) {
      try {
        mensagem = JSON.parse(await dados.text()).message || mensagem;
      } catch {
        /* resposta não é JSON */
      }
    }
    throw new Error(mensagem);
  }
}
