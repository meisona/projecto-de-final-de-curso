import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { IconeNotificacao, IconeVisto, IconeCartao } from './Icones';
import api from '../services/api';

const INTERVALO_MS = 20000; // verificar pagamentos novos a cada 20 segundos

const haQuanto = (data) => {
  const seg = Math.max(0, Math.round((Date.now() - new Date(data).getTime()) / 1000));
  if (seg < 60) return 'agora mesmo';
  const min = Math.round(seg / 60);
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(data).toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

/**
 * Sino de notificações da tesouraria: avisa quando um estudante paga propinas.
 * Verifica periodicamente (polling) e mostra um aviso quando chega um pagamento novo.
 */
function NotificacoesSino() {
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [naoLidas, setNaoLidas] = useState(0);
  const [lista, setLista] = useState([]);
  const [aCarregar, setACarregar] = useState(false);
  const ultimaVista = useRef(null); // id da notificação mais recente já conhecida
  const caixa = useRef(null);

  const abrirMovimentos = useCallback(
    (lote) => navigate(`/tesouraria/movimentos?q=${encodeURIComponent(lote)}`),
    [navigate]
  );

  // Verificação periódica: contagem + aviso de pagamentos novos
  const verificar = useCallback(async () => {
    try {
      const { data } = await api.get('/tesouraria/notificacoes/contagem');
      setNaoLidas(data.nao_lidas);

      if (ultimaVista.current === null) {
        ultimaVista.current = data.ultima_id; // primeira vez: não avisar do que já existia
        return;
      }
      if (data.ultima_id > ultimaVista.current) {
        const novas = (await api.get(`/tesouraria/notificacoes?desde=${ultimaVista.current}&limite=5`)).data.dados;
        ultimaVista.current = data.ultima_id;
        novas
          .slice(0, 3)
          .reverse()
          .forEach((n) =>
            toast.info(
              <div>
                <p className="font-semibold">{n.titulo}</p>
                <p className="text-xs">{n.mensagem}</p>
              </div>,
              { icon: <IconeCartao />, onClick: () => n.lote && abrirMovimentos(n.lote) }
            )
          );
        if (novas.length > 3) toast.info(`E mais ${novas.length - 3} pagamento(s) novo(s).`);
        if (aberto) setLista((actual) => [...novas, ...actual].slice(0, 10));
      }
    } catch {
      /* falhas de rede: tenta outra vez na próxima verificação */
    }
  }, [aberto, abrirMovimentos]);

  useEffect(() => {
    verificar();
    const t = setInterval(() => document.visibilityState === 'visible' && verificar(), INTERVALO_MS);
    const aoVoltar = () => document.visibilityState === 'visible' && verificar();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [verificar]);

  // Fechar ao clicar fora ou com Esc
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => caixa.current && !caixa.current.contains(e.target) && setAberto(false);
    const esc = (e) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  const alternar = async () => {
    const abrir = !aberto;
    setAberto(abrir);
    if (!abrir) return;
    setACarregar(true);
    try {
      const { data } = await api.get('/tesouraria/notificacoes?limite=10');
      setLista(data.dados);
      setNaoLidas(data.nao_lidas);
      ultimaVista.current = Math.max(ultimaVista.current || 0, data.ultima_id);
    } finally {
      setACarregar(false);
    }
  };

  const abrirNotificacao = async (n) => {
    setAberto(false);
    if (!n.lida) {
      setLista((l) => l.map((x) => (x.id === n.id ? { ...x, lida: true } : x)));
      const { data } = await api.post(`/tesouraria/notificacoes/${n.id}/lida`);
      setNaoLidas(data.nao_lidas);
    }
    if (n.lote) abrirMovimentos(n.lote);
  };

  const marcarTodas = async () => {
    const { data } = await api.post('/tesouraria/notificacoes/lidas');
    setNaoLidas(data.nao_lidas);
    setLista((l) => l.map((x) => ({ ...x, lida: true })));
  };

  return (
    <div className="relative" ref={caixa}>
      <button
        type="button"
        onClick={alternar}
        className="relative p-2 rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
        aria-label={naoLidas ? `Notificações: ${naoLidas} por ler` : 'Notificações'}
        aria-expanded={aberto}
        aria-haspopup="true"
      >
        <IconeNotificacao size={20} />
        {naoLidas > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-accent-500 text-white text-[10px] font-bold leading-[1.15rem] text-center ring-2 ring-white tabular">
            {naoLidas > 9 ? '9+' : naoLidas}
          </span>
        )}
      </button>

      {aberto && (
        <div
          className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-16 sm:top-full sm:mt-2 sm:w-96 z-50 rounded-xl border border-gray-200 bg-white shadow-xl overflow-hidden"
          role="dialog"
          aria-label="Notificações"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b">
            <div>
              <p className="font-semibold text-gray-900">Notificações</p>
              <p className="text-xs text-gray-500">
                {naoLidas ? `${naoLidas} pagamento(s) por ver` : 'Está tudo visto'}
              </p>
            </div>
            {naoLidas > 0 && (
              <button onClick={marcarTodas} className="text-xs font-semibold text-primary-700 hover:underline flex items-center gap-1">
                <IconeVisto /> Marcar todas como lidas
              </button>
            )}
          </div>

          <ul className="max-h-[70vh] sm:max-h-96 overflow-y-auto divide-y">
            {aCarregar && lista.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-gray-500">A carregar…</li>
            )}
            {!aCarregar && lista.length === 0 && (
              <li className="px-4 py-10 text-center text-sm text-gray-500">
                <IconeNotificacao className="mx-auto mb-2 text-2xl text-gray-300" />
                Sem pagamentos nos últimos 30 dias.
              </li>
            )}
            {lista.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => abrirNotificacao(n)}
                  className={`w-full text-left flex gap-3 px-4 py-3 hover:bg-gray-50 transition-colors ${n.lida ? '' : 'bg-primary-50/60'}`}
                >
                  <span
                    className={`mt-0.5 flex items-center justify-center w-9 h-9 rounded-full shrink-0 ${
                      n.lida ? 'bg-gray-100 text-gray-500' : 'bg-accent-50 text-accent-600'
                    }`}
                  >
                    <IconeCartao />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.lida ? 'text-gray-700' : 'font-semibold text-gray-900'}`}>
                      {n.titulo}
                    </span>
                    <span className="block text-xs text-gray-500 truncate">{n.mensagem}</span>
                    <span className="block text-[11px] text-gray-400 mt-0.5">{haQuanto(n.criado_em)}</span>
                  </span>
                  {!n.lida && <span className="mt-2 w-2 h-2 rounded-full bg-accent-500 shrink-0" aria-label="Por ler" />}
                </button>
              </li>
            ))}
          </ul>

          <button
            onClick={() => {
              setAberto(false);
              navigate('/tesouraria/movimentos?categoria=pagamento_propina');
            }}
            className="w-full px-4 py-2.5 border-t text-sm font-medium text-primary-700 hover:bg-gray-50"
          >
            Ver todos os pagamentos
          </button>
        </div>
      )}
    </div>
  );
}

export default NotificacoesSino;
