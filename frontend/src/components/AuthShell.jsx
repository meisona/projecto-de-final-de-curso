import { IconeCarteira, IconeCartao, IconeRecibo, IconeGraficoCircular, IconeSeguranca, IconeLista } from './Icones';

const VANTAGENS_INTERNO = [
  { icon: IconeGraficoCircular, titulo: 'Painel da tesouraria', texto: 'Saldos, carregamentos e pagamentos do dia.' },
  { icon: IconeLista, titulo: 'Movimentos e carteiras', texto: 'Extractos de todos os estudantes.' },
  { icon: IconeSeguranca, titulo: 'Acesso reservado', texto: 'Apenas para pessoal autorizado.' }
];

const VANTAGENS = [
  { icon: IconeCarteira, titulo: 'Carteira digital', texto: 'Carregue o saldo e pague quando quiser.' },
  { icon: IconeCartao, titulo: 'Propinas em dia', texto: 'Pague um ou vários meses de uma só vez.' },
  { icon: IconeRecibo, titulo: 'Recibos em PDF', texto: 'Descarregue os seus recibos a qualquer momento.' }
];

/**
 * Enquadramento dos ecrãs de entrada e registo:
 * painel da marca à esquerda (ecrãs grandes) e formulário à direita.
 */
function AuthShell({ titulo, subtitulo, children, largura = 'max-w-md', variante = 'estudante' }) {
  const interno = variante === 'interno';
  const vantagens = interno ? VANTAGENS_INTERNO : VANTAGENS;
  return (
    <div className="min-h-screen flex bg-sand-50">
      {/* Painel da marca (só em ecrãs grandes) */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-1/2 relative overflow-hidden bg-gradient-to-br from-primary-800 via-primary-900 to-primary-950 text-white">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-primary-700/30" aria-hidden="true" />
        <div className="absolute -left-32 bottom-0 w-[28rem] h-[28rem] rounded-full bg-primary-600/10" aria-hidden="true" />

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 w-full">
          <div className="flex items-center gap-4">
            <div className="bg-white rounded-2xl p-2 shadow-lg">
              <img src="/logo-ispeka.png" alt="Logótipo ISPEKA" className="h-16 w-16 object-contain" />
            </div>
            <div>
              <p className="text-2xl font-extrabold tracking-wide">ISPEKA</p>
              <p className="text-sm text-primary-200">Instituto Superior Politécnico Kalandula de Angola</p>
            </div>
          </div>

          <div className="max-w-md">
            <div className="h-1 w-16 rounded-full bg-accent-500 mb-6" />
            <h2 className="text-3xl xl:text-4xl font-bold leading-tight">
              {interno ? 'Área Administrativa' : 'Portal do Estudante'}
            </h2>
            <p className="mt-4 text-primary-100">
              {interno
                ? 'Gestão financeira das propinas e das carteiras digitais.'
                : 'Gestão simples e segura das suas propinas, da carteira digital aos recibos.'}
            </p>

            <ul className="mt-10 space-y-5">
              {vantagens.map((v) => (
                <li key={v.titulo} className="flex gap-4">
                  <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 text-accent-300 shrink-0">
                    <v.icon size={20} />
                  </span>
                  <div>
                    <p className="font-semibold">{v.titulo}</p>
                    <p className="text-sm text-primary-200">{v.texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-primary-300">
            © {new Date().getFullYear()} Instituto Superior Politécnico Kalandula de Angola
            <br />
            Ícones:{' '}
            <a href="https://www.flaticon.com/uicons" target="_blank" rel="noreferrer" className="hover:text-white hover:underline">
              UIcons by Flaticon
            </a>
          </p>
        </div>
      </aside>

      {/* Formulário */}
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:px-8">
        <div className={`w-full ${largura}`}>
          {/* Marca no telemóvel/tablet */}
          <div className="lg:hidden text-center mb-8">
            <img src="/logo-ispeka.png" alt="Logótipo ISPEKA" className="h-24 w-24 mx-auto object-contain" />
            <p className="mt-3 text-sm text-gray-500">Instituto Superior Politécnico Kalandula de Angola</p>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{titulo}</h1>
            {subtitulo && <p className="mt-2 text-gray-500">{subtitulo}</p>}
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}

export default AuthShell;
