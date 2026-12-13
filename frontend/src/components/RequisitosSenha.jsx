import { IconeVisto } from './Icones';

// Requisitos da senha (iguais aos do servidor: services/validacao.js)
export const requisitosSenha = (senha, confirmar) => [
  { ok: senha.length >= 8, texto: 'Pelo menos 8 caracteres' },
  { ok: /[A-Za-z]/.test(senha) && /[0-9]/.test(senha), texto: 'Letras e números' },
  { ok: senha.length > 0 && senha === confirmar, texto: 'As duas senhas coincidem' }
];

export const senhaValida = (senha, confirmar) => requisitosSenha(senha, confirmar).every((r) => r.ok);

/** Lista de requisitos que ficam verdes à medida que são cumpridos. */
function RequisitosSenha({ senha, confirmar, colunas = 3 }) {
  return (
    <ul className={`grid grid-cols-1 ${colunas === 3 ? 'sm:grid-cols-3' : ''} gap-2 text-xs`} aria-live="polite">
      {requisitosSenha(senha, confirmar).map((r) => (
        <li key={r.texto} className={`flex items-center gap-1.5 ${r.ok ? 'text-primary-700' : 'text-gray-400'}`}>
          {r.ok ? <IconeVisto /> : <span className="w-3 h-3 rounded-full border border-current" />}
          {r.texto}
        </li>
      ))}
    </ul>
  );
}

export default RequisitosSenha;
