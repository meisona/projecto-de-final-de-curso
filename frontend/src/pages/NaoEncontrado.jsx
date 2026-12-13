import { Link, useLocation } from 'react-router-dom';
import { IconeVoltar, IconeInicio } from '../components/Icones';

// Página 404: qualquer endereço que não exista na aplicação
function NaoEncontrado() {
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen flex items-center justify-center bg-sand-50 px-4 py-10">
      <div className="w-full max-w-md text-center">
        <div className="inline-flex rounded-2xl bg-white p-2 shadow-card">
          <img src="/logo-ispeka.png" alt="Logótipo ISPEKA" className="h-20 w-20 object-contain" />
        </div>

        <p className="mt-8 text-7xl font-extrabold tracking-tight text-primary-700 tabular">404</p>
        <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-accent-500" />

        <h1 className="mt-6 text-2xl font-bold text-gray-900">Página não encontrada</h1>
        <p className="mt-2 text-gray-500">
          O endereço <span className="font-mono text-sm text-gray-700 break-all">{pathname}</span> não existe ou foi
          removido.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-2 justify-center">
          <button type="button" onClick={() => window.history.back()} className="btn-outline">
            <IconeVoltar /> Voltar
          </button>
          <Link to="/" className="btn-primary">
            <IconeInicio /> Ir para o início
          </Link>
        </div>

        <p className="mt-10 text-xs text-gray-400">Instituto Superior Politécnico Kalandula de Angola</p>
      </div>
    </div>
  );
}

export default NaoEncontrado;
