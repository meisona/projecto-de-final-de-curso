import api from './api';

/**
 * Descarrega um ficheiro (PDF, Excel, …) de uma rota da API que exige sessão.
 * O nome vem do cabeçalho Content-Disposition enviado pelo servidor.
 */
export async function descarregarFicheiro(url, nomePadrao = 'ficheiro') {
  try {
    const res = await api.get(url, { responseType: 'blob' });
    const disposicao = res.headers['content-disposition'] || '';
    const nome = /filename="?([^"]+)"?/.exec(disposicao)?.[1] || nomePadrao;

    const endereco = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = endereco;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(endereco), 1000);
    return nome;
  } catch (error) {
    // Com responseType 'blob', a mensagem de erro do servidor vem dentro de um Blob
    let mensagem = 'Erro ao descarregar o ficheiro';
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
