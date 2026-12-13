import { useEffect, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificacoesSino from './NotificacoesSino';
import {
  IconeInicio, IconeCartao, IconeRelogio, IconeUtilizador, IconeSair, IconeMenu, IconeFechar, IconeCalendario,
  IconeCarteira, IconeLista, IconeGraficoCircular, IconeAplicacoes, IconeRecibo, IconeRelatorio, IconeUtilizadores, IconeSeguranca
} from './Icones';

const PERFIS = {
  aluno: 'Estudante',
  admin: 'Administrador',
  tesoureiro: 'Tesouraria'
};

// Menus agrupados por secção, conforme o perfil
const MENUS = {
  aluno: [
    { titulo: 'Principal', itens: [{ path: '/', icon: IconeInicio, label: 'Dashboard', exact: true }] },
    {
      titulo: 'Finanças',
      itens: [
        { path: '/carteira', icon: IconeCarteira, label: 'Minha Carteira' },
        { path: '/propinas', icon: IconeCartao, label: 'Minhas Propinas' },
        { path: '/historico', icon: IconeRelogio, label: 'Histórico e Recibos' }
      ]
    },
    { titulo: 'Conta', itens: [{ path: '/perfil', icon: IconeUtilizador, label: 'Meu Perfil' }] }
  ],
  admin: [
    {
      titulo: 'Administração',
      itens: [
        { path: '/admin', icon: IconeAplicacoes, label: 'Dashboard', exact: true },
        { path: '/admin/estudantes', icon: IconeUtilizadores, label: 'Estudantes' },
        { path: '/admin/funcionarios', icon: IconeSeguranca, label: 'Funcionários' },
        { path: '/admin/pagamentos', icon: IconeRecibo, label: 'Pagamentos' },
        { path: '/admin/propinas', icon: IconeCalendario, label: 'Gerir Propinas' }
      ]
    },
    {
      titulo: 'Tesouraria',
      itens: [
        { path: '/tesouraria', icon: IconeGraficoCircular, label: 'Painel', exact: true },
        { path: '/tesouraria/movimentos', icon: IconeLista, label: 'Movimentos' },
        { path: '/tesouraria/carteiras', icon: IconeCarteira, label: 'Carteiras' },
        { path: '/tesouraria/relatorios', icon: IconeRelatorio, label: 'Relatórios' }
      ]
    }
  ],
  tesoureiro: [
    {
      titulo: 'Tesouraria',
      itens: [
        { path: '/tesouraria', icon: IconeGraficoCircular, label: 'Painel', exact: true },
        { path: '/tesouraria/movimentos', icon: IconeLista, label: 'Movimentos' },
        { path: '/tesouraria/carteiras', icon: IconeCarteira, label: 'Carteiras' },
        { path: '/tesouraria/relatorios', icon: IconeRelatorio, label: 'Relatórios' }
      ]
    }
  ]
};

const iniciais = (nome = '') =>
  nome
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

const hojeExtenso = () => {
  const t = new Date().toLocaleDateString('pt-AO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const menu = MENUS[user?.tipo] || MENUS.aluno;

  // Fechar o menu ao mudar de página (telemóvel)
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Bloquear o scroll da página com o menu aberto e fechar com Esc
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : '';
    const onKey = (e) => e.key === 'Escape' && setSidebarOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen flex">
      {/* Fundo escuro no telemóvel quando o menu está aberto */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-900/50 backdrop-blur-[1px] z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Barra lateral */}
      <aside
        className={`fixed lg:sticky top-0 inset-y-0 left-0 z-40 w-72 lg:w-64 h-screen shrink-0
          flex flex-col bg-gradient-to-b from-primary-800 to-primary-950 text-white
          transform transition-transform duration-300 ease-in-out
          ${sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}`}
        aria-label="Menu principal"
      >
        {/* Marca */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-4">
          <div className="bg-white rounded-xl p-1 shadow-sm shrink-0">
            <img src="/logo-ispeka.png" alt="Logótipo ISPEKA" className="h-11 w-11 object-contain" />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-extrabold tracking-wide leading-tight">ISPEKA</p>
            <p className="text-[11px] leading-tight text-primary-200">
              Instituto Superior Politécnico Kalandula de Angola
            </p>
          </div>
          <button
            className="lg:hidden ml-auto p-2 -mr-2 rounded-lg text-primary-100 hover:bg-white/10"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
          >
            <IconeFechar size={22} />
          </button>
        </div>

        <div className="mx-5 h-1 rounded-full bg-gradient-to-r from-accent-500 via-accent-400 to-transparent" />

        {/* Navegação */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          {menu.map((grupo) => (
            <div key={grupo.titulo}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-primary-300/80">
                {grupo.titulo}
              </p>
              <ul className="space-y-1">
                {grupo.itens.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.exact}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                        ${isActive ? 'bg-white/10 text-white' : 'text-primary-100 hover:bg-white/5 hover:text-white'}`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent-500" />
                          )}
                          <item.icon
                            size={18}
                            className={isActive ? 'text-accent-300' : 'text-primary-300 group-hover:text-primary-100'}
                          />
                          <span>{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Utilizador */}
        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-accent-500 flex items-center justify-center font-bold text-sm shrink-0">
              {iniciais(user?.nome)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{user?.nome}</p>
              <p className="text-xs text-primary-200 truncate">{PERFIS[user?.tipo] || user?.tipo}</p>
            </div>
            <button
              onClick={logout}
              className="p-2 rounded-lg text-primary-200 hover:text-white hover:bg-white/10 transition-colors"
              title="Terminar sessão"
              aria-label="Terminar sessão"
            >
              <IconeSair size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Conteúdo */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-gray-200">
          <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center gap-3">
            <button
              className="lg:hidden p-2 -ml-2 rounded-lg text-gray-600 hover:bg-gray-100"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
            >
              <IconeMenu size={22} />
            </button>

            {/* Marca compacta no telemóvel */}
            <div className="flex items-center gap-2 lg:hidden">
              <img src="/logo-ispeka.png" alt="" className="h-8 w-8 object-contain" />
              <span className="font-extrabold text-primary-800 tracking-wide">ISPEKA</span>
            </div>

            <p className="hidden lg:block text-sm text-gray-500">{hojeExtenso()}</p>

            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {/* Sino: avisa a tesouraria dos pagamentos feitos pelos estudantes */}
              {user?.tipo === 'tesoureiro' && <NotificacoesSino />}
              <span className="hidden sm:inline-flex badge-success">{PERFIS[user?.tipo] || user?.tipo}</span>
              <div className="hidden md:block text-right leading-tight">
                <p className="text-sm font-semibold text-gray-900">{user?.nome}</p>
                <p className="text-xs text-gray-500">{user?.email}</p>
              </div>
              <div className="w-9 h-9 rounded-full bg-primary-700 text-white flex items-center justify-center text-sm font-bold">
                {iniciais(user?.nome)}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <Outlet />
        </main>

        <footer className="border-t border-gray-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row gap-1 sm:justify-between text-xs text-gray-500">
            <span>© {new Date().getFullYear()} Instituto Superior Politécnico Kalandula de Angola</span>
            <span>
              Sistema de Pagamento de Propinas · Ícones:{' '}
              <a href="https://www.flaticon.com/uicons" target="_blank" rel="noreferrer" className="hover:text-primary-700 underline-offset-2 hover:underline">
                UIcons by Flaticon
              </a>
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default Layout;
