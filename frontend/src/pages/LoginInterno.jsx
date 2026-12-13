import AuthShell from '../components/AuthShell';
import FormLogin from '../components/FormLogin';

// Login da tesouraria e da administração (e-mail + senha).
// Rota própria (/acesso-interno), sem ligações a partir do portal do estudante.
function LoginInterno() {
  return (
    <AuthShell
      variante="interno"
      titulo="Área Administrativa"
      subtitulo="Acesso reservado à tesouraria e à administração."
    >
      <FormLogin interno />
    </AuthShell>
  );
}

export default LoginInterno;
