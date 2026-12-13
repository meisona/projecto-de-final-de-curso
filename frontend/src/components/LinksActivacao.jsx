import { toast } from 'react-toastify';
import { IconeAviso, IconeFechar } from './Icones';

const copiar = async (texto) => {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success('Link copiado');
  } catch {
    toast.info('Seleccione o link e copie-o manualmente');
  }
};

/** Caixa com links de activação — só aparece quando o servidor de e-mail não está configurado. */
function LinksActivacao({ links, onFechar }) {
  if (!links?.length) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-3" role="status">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-start gap-2">
          <IconeAviso className="mt-0.5 shrink-0" />
          <span>
            <strong>E-mail não configurado (modo de demonstração).</strong> Entregue o link de activação a cada pessoa.
            Com o SMTP configurado, o link segue automaticamente por e-mail e não aparece aqui.
          </span>
        </p>
        <button type="button" onClick={onFechar} className="text-amber-700 hover:text-amber-900" aria-label="Fechar">
          <IconeFechar />
        </button>
      </div>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.link} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg bg-white/70 px-3 py-2">
            <span className="font-medium text-gray-800 sm:w-56 shrink-0">
              {l.numero && <span className="font-mono">{l.numero} · </span>}
              {l.nome}
            </span>
            <code className="flex-1 min-w-0 truncate text-xs text-gray-600">{l.link}</code>
            <button type="button" onClick={() => copiar(l.link)} className="text-xs font-semibold text-primary-700 hover:underline shrink-0">
              Copiar link
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}


export default LinksActivacao;
