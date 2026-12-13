import { Link } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import { IconeCurso, IconeEmail, IconeCadeado, IconeEntrar } from '../components/Icones';

/**
 * As contas de estudante já não são criadas aqui: é a secretaria do ISPEKA que regista
 * cada estudante (com o número de estudante oficial). O estudante só activa a conta pelo
 * link que recebe por e-mail. Esta página explica isso a quem chegar ao endereço antigo.
 */
const PASSOS = [
  { Icone: IconeCurso, titulo: 'A secretaria regista-o', texto: 'Com o seu número de estudante, curso e e-mail.' },
  { Icone: IconeEmail, titulo: 'Recebe um e-mail de activação', texto: 'Com o seu número de estudante e um link pessoal.' },
  { Icone: IconeCadeado, titulo: 'Escolhe a sua senha', texto: 'Ao abrir o link. Ninguém mais a conhece.' },
  { Icone: IconeEntrar, titulo: 'Entra no portal', texto: 'Com o número de estudante e a senha que escolheu.' }
];

function Registro() {
  return (
    <AuthShell
      titulo="Como obter acesso"
      subtitulo="As contas do Portal do Estudante são criadas pela secretaria do ISPEKA."
    >
      <div className="card space-y-5">
        <ol className="space-y-4">
          {PASSOS.map(({ Icone, titulo, texto }, i) => (
            <li key={titulo} className="flex items-start gap-3">
              <span className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-primary-50 text-primary-700 text-lg shrink-0">
                <Icone />
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-accent-500 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white">
                  {i + 1}
                </span>
              </span>
              <span className="pt-0.5">
                <span className="block font-semibold text-gray-900">{titulo}</span>
                <span className="block text-sm text-gray-600">{texto}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="rounded-lg bg-sand-50 border border-sand-200 p-3 text-sm text-gray-700">
          Não recebeu o e-mail ou o link expirou? Use{' '}
          <Link to="/recuperar-senha" className="font-semibold text-primary-700 hover:underline">
            Esqueceu a senha?
          </Link>{' '}
          com o seu número de estudante para receber um novo link. Se continuar sem acesso, contacte a secretaria.
        </div>

        <Link to="/login" className="btn-primary w-full py-3">
          Ir para o Portal do Estudante
        </Link>
      </div>
    </AuthShell>
  );
}

export default Registro;
