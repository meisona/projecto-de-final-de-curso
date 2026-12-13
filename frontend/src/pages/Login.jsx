import { Link, useLocation } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import FormLogin from '../components/FormLogin';

// Portal do estudante: número de estudante + senha
function Login() {
  const location = useLocation();
  // Depois de activar a conta, o número de estudante vem preenchido
  const matricula = location.state?.matricula || '';

  return (
    <AuthShell titulo="Portal do Estudante" subtitulo="Entre com o seu número de estudante e a sua senha.">
      <FormLogin identificadorInicial={matricula} />
      <p className="mt-6 text-center text-sm text-gray-600">
        Ainda não tem conta?{' '}
        <Link to="/registro" className="font-semibold text-primary-700 hover:underline">
          Saiba como obter acesso
        </Link>
      </p>
    </AuthShell>
  );
}

export default Login;
